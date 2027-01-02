'use strict';

/*
  The presets Settings makes and shares: the designer's own (create, layer, preview, rename, delete)
  and everything it can do with a portable package: exporting and importing an .awpreset,
  importing a .san theme, the .awtheme export/preview/import/save flows, and the images and sounds a
  preset or a theme brings with it. Every one of them is an ipcMain handler and nothing else in the
  main process calls into this file, which is what makes it a leaf worth keeping out of init.js.

  It reaches back into init.js only through the context register() is given: the config and the
  overlay window change while the app runs, so those arrive as getters rather than as values read
  once at startup.
*/

const { app, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { lazyRequire } = require('../util/lazyRequire.js');
const { writeFileAtomicSync, unlinkForce, removeTreeForce } = require('../util/replaceFile.js');
const notificationSounds = require('../util/notificationSounds.js');
const userThemes = require('../util/userThemes.js');
const themeLayers = require('../util/themeLayers.js');
const themeImages = require('../util/themeImages.js');
const themeBlur = require('../util/themeBlur.js');
const themePackage = lazyRequire(path.join(__dirname, '../util/themePackage.js'));
const presetPackage = lazyRequire(path.join(__dirname, '../util/presetPackage.js'));
const presetSchema = require('../util/presetSchema.js');
const { PREVIEW_PRESET_NAME } = require('../util/notificationPreset.js');
const { gameIndexFile, iconCacheDir } = require('../util/dataLayout.js');
const sanImport = lazyRequire(path.join(__dirname, '../util/sanImport.js'));
const sanPackage = lazyRequire(path.join(__dirname, '../util/sanPackage.js'));
const sanEngine = lazyRequire(path.join(__dirname, '../util/sanEngine/index.js'));
const RarityTiers = require('../util/rarityTiers.js');
const presetAssets = presetSchema;
const presetLayer = require('../util/presetLayer.js');
const customPreset = require('../util/customPreset.js');
// PRESET_OPTIONS_FILE keeps the builder's own options beside the generated files. Without it a preset is
// write-only: the CSS can be read back but the eight slider/colour values that produced it cannot,
// so tweaking a preset meant rebuilding it from memory. Purely additive - the notification engine
// never reads this file, and a preset that predates it simply cannot be re-opened.
const { buildCustomPresetCss, buildCustomPresetHtml, customPresetNumbers, sanitizePresetName, PRESET_OPTIONS_FILE } = customPreset;
const gamePreset = require('../util/gamePreset.js');

let userData = '';
let debug = null;
let t = null;
let getConfig = () => null;
let getOverlayWindow = () => null;
let isOverlayVisible = () => false;
let currentThemePayload = () => ({});
let usersPresetsDir = () => '';
let bundledPresetRoots = () => [];
let userSoundsDir = () => '';
// init.js keeps the index of preset folders, which every popup reads.
let notificationPresetIndex = () => new Map();
let refreshNotificationPresetFolders = () => new Map();
let findNotificationPresetFolder = () => null;
let invalidateNotificationPresetFolders = () => {};
let layerBaseFolder = () => null;
let getPresetDimensions = () => ({ width: 400, height: 200 });
let movePresetAnchor = () => {};
let resolveSquareGameLogo = async () => null;

/*
  Called once from init.js, before any window exists. The handlers below are registered when this
  file is required and read the bindings above through their closure, so they always see the values
  init.js holds now rather than a copy taken at startup - which is what lets the config and the
  overlay window keep changing under them.
*/
function register(context) {
  ({
    userData,
    debug,
    t,
    getConfig,
    getOverlayWindow,
    isOverlayVisible,
    currentThemePayload,
    usersPresetsDir,
    bundledPresetRoots,
    userSoundsDir,
    notificationPresetIndex,
    refreshNotificationPresetFolders,
    findNotificationPresetFolder,
    invalidateNotificationPresetFolders,
    layerBaseFolder,
    getPresetDimensions,
    movePresetAnchor,
    resolveSquareGameLogo,
  } = context);
}

module.exports = { register };

/*
  Pictures a preset can use as its background, in one shared folder rather than per preset.

  Same shape as the sounds folder above and for the same reason: the designer can only offer what it
  can list. Writing a preset COPIES the chosen picture into the preset's own folder, so the preset
  itself stays self-contained and an .awpreset carries the image with it.
*/
function userPresetImagesDir() {
  return path.join(userData, 'presets', 'images');
}
// Font files the designer can offer, kept beside the pictures for the same reason.
function userPresetFontsDir() {
  return path.join(userData, 'presets', 'fonts');
}

// List available preset names (Default Presets + Users Presets) for the settings dropdown.
ipcMain.handle('list-presets', async () => {
  const out = [...refreshNotificationPresetFolders().keys()].filter((name) => name !== PREVIEW_PRESET_NAME);
  out.sort((a, b) => a.localeCompare(b));
  return out;
});

/*
  Put the preset's background picture beside its stylesheet.

  The generated CSS names it as a bare filename relative to style.css, so the file has to be there.
  It is taken from the shared images folder, or left alone when the preset already carries it, which
  is what lets an imported preset be re-saved without its background having to exist twice.
*/
function copyPresetImage(dir, name) {
  if (!name) return;
  const destination = path.join(dir, name);
  try {
    if (fs.existsSync(destination)) return;
    const source = path.join(userPresetImagesDir(), name);
    if (!fs.existsSync(source)) return;
    fs.copyFileSync(source, destination);
  } catch (err) {
    debug.log('[custom-preset] background image not copied: ' + (err.message || err));
  }
}

/*
  The font and the logo follow the same rule as the background picture, with one more step: the
  bytes are checked again here, because the name in the options file is not proof of what the file is.
*/
function copyPresetAsset(dir, name, sourceDir, check, label) {
  if (!name) return;
  try {
    const destination = path.join(dir, name);
    const source = path.join(sourceDir, name);
    if (fs.existsSync(destination) || !fs.existsSync(source)) return;
    const verdict = check(name, fs.readFileSync(source));
    if (!verdict.ok) {
      debug.log(`[custom-preset] ${label} not copied: ${verdict.error}`);
      return;
    }
    fs.copyFileSync(source, destination);
  } catch (err) {
    debug.log(`[custom-preset] ${label} not copied: ` + (err.message || err));
  }
}

// A font or logo the previous save carried and this one no longer names would otherwise stay in the
// preset forever, and travel with every export of it. Listed before the save, removed once it is done.
function stalePresetAssets(dir, next) {
  try {
    const previous = JSON.parse(fs.readFileSync(path.join(dir, PRESET_OPTIONS_FILE), 'utf8'));
    const assetNames = (values) => ['bgImage', 'fontFile', 'logoImage'].map((key) => values[key]).concat(presetAssets.canvasFiles(values.canvas), presetAssets.canvasFonts(values.canvas));
    return filesNoLongerNamed(dir, assetNames(previous), assetNames(next));
  } catch {
    return [];
  }
}

function filesNoLongerNamed(dir, before, after) {
  const kept = new Set(after.map((name) => String(name).toLowerCase()));
  return before
    .filter((old) => typeof old === 'string' && old && !kept.has(old.toLowerCase()))
    .map((old) => path.join(dir, old))
    .filter((target) => path.dirname(path.resolve(target)) === path.resolve(dir));
}

function writeCustomPreset(name, opts) {
  const dir = path.join(usersPresetsDir(), name);
  const values = customPresetNumbers(opts);
  fs.mkdirSync(dir, { recursive: true });
  const stale = stalePresetAssets(dir, values);
  fs.rmSync(path.join(dir, presetLayer.LAYER_FILE), { force: true });
  copyPresetImage(dir, values.bgImage);
  copyPresetAsset(dir, values.fontFile, userPresetFontsDir(), presetAssets.checkFont, 'font');
  copyPresetAsset(dir, values.logoImage, userPresetImagesDir(), presetAssets.checkLogo, 'logo');
  for (const file of presetAssets.canvasFiles(values.canvas)) copyPresetAsset(dir, file, userPresetImagesDir(), presetAssets.checkLogo, 'picture');
  for (const file of presetAssets.canvasFonts(values.canvas)) copyPresetAsset(dir, file, userPresetFontsDir(), presetAssets.checkFont, 'font');
  // First, as it marks the preset as the builder's: a save cut short can be done again or deleted.
  writeFileAtomicSync(path.join(dir, PRESET_OPTIONS_FILE), JSON.stringify({ name, ...values }, null, 2));
  writeFileAtomicSync(path.join(dir, 'index.html'), buildCustomPresetHtml(opts));
  writeFileAtomicSync(path.join(dir, 'style.css'), buildCustomPresetCss(opts));
  stale.forEach(unlinkForce);
  invalidateNotificationPresetFolders();
  return dir;
}

ipcMain.handle('create-custom-preset', async (event, opts = {}) => {
  try {
    const name = sanitizePresetName(opts.name);
    if (!name) return { ok: false, error: 'invalid-name' };
    if (name === PREVIEW_PRESET_NAME) return { ok: false, error: 'reserved-name' };
    // A design of the builder's own, or a layered one, is rewritten; an imported or SAN theme, a
    // bundled or a hand-made preset of that name is not the builder's to write over.
    const marker = managedPresetMarker(name);
    if (marker === customPreset.PRESET_PACKAGE_FILE || (!marker && findNotificationPresetFolder(name))) return { ok: false, error: 'name-taken' };
    const existed = fs.existsSync(path.join(usersPresetsDir(), name, 'index.html'));
    debug.log('[custom-preset] wrote ' + writeCustomPreset(name, opts));
    return { ok: true, name, replaced: existed };
  } catch (err) {
    debug.log('[custom-preset] failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

/*
  Presets the app put in "Users Presets" itself, i.e. the ones it may list and delete: generated by
  the builder (options file) or installed from a package (manifest). A preset dropped in that folder
  by hand still carries neither marker and stays untouchable, as it always has.
*/
// Read from customPreset, which exports both: touching presetPackage here would load it (and its zip
// library) on every start, for a constant.
const PRESET_MARKERS = [PRESET_OPTIONS_FILE, customPreset.PRESET_PACKAGE_FILE, presetLayer.LAYER_FILE];
const managedPresetMarker = (name) => PRESET_MARKERS.find((file) => fs.existsSync(path.join(usersPresetsDir(), name, file))) || '';

// `editable` is what the builder can load back into its controls; an imported preset without
// builder options behind it is listed for export and deletion only.
ipcMain.handle('list-custom-presets', async () => {
  try {
    return fs
      .readdirSync(usersPresetsDir())
      .filter((name) => name !== PREVIEW_PRESET_NAME && managedPresetMarker(name))
      .sort((a, b) => a.localeCompare(b))
      .map((name) => {
        const marker = managedPresetMarker(name);
        return { name, editable: marker === PRESET_OPTIONS_FILE || marker === presetLayer.LAYER_FILE, layered: marker === presetLayer.LAYER_FILE };
      });
  } catch {
    return [];
  }
});

/*
  Load one managed preset back into the builder. `editable` is false for an imported preset with no
  builder options behind it - its look lives in files a slider cannot reproduce, so the builder shows
  it for export and deletion only rather than loading meaningless defaults over the user's controls.
  null when the preset is not one of ours at all.
*/
ipcMain.handle('read-custom-preset', async (event, name) => {
  const safe = sanitizePresetName(name);
  if (!safe || !managedPresetMarker(safe)) return null;
  if (managedPresetMarker(safe) === presetLayer.LAYER_FILE) return readLayeredPreset(safe);
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(usersPresetsDir(), safe, PRESET_OPTIONS_FILE), 'utf8'));
    return { name: safe, editable: true, ...customPresetNumbers(parsed) };
  } catch {
    // A gallery preset on the shared card is customised the way a bundled one is: as a layer over it.
    notificationPresetIndex();
    return { name: safe, editable: false, base: layerBaseFolder(safe) === path.join(usersPresetsDir(), safe) };
  }
});

/*
  Layered presets (util/presetLayer.js): a preset plus a few overrides, stored as aw-layer.json and
  the font/logo it names. A base runs the shared engine: a bundled preset, or one installed from the
  gallery, which the folder scan has given the current engine first.
*/
const layerBaseNames = async () => {
  notificationPresetIndex();
  return presetLayer.layerBaseNamesAsync(usersPresetsDir(), bundledPresetRoots()[0]);
};

ipcMain.handle('list-layer-bases', async () => layerBaseNames());

// The bundled presets that draw their card with their own script, named so the designer can say why
// they are missing from the bases.
ipcMain.handle('list-fixed-presets', async () => {
  const bases = new Set(await layerBaseNames());
  const fixed = bundledPresetRoots().flatMap((root) => {
    try {
      return fs
        .readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !bases.has(entry.name) && fs.existsSync(path.join(root, entry.name, 'index.html')))
        .map((entry) => entry.name);
    } catch {
      return [];
    }
  });
  return [...new Set(fixed)].sort((a, b) => a.localeCompare(b));
});

// The base's own window size and stylesheet, which the designer needs to preview a layer over it.
ipcMain.handle('read-layer-base', async (event, name) => {
  const base = String(name || '');
  notificationPresetIndex();
  const folder = layerBaseFolder(base);
  if (!folder) return null;
  try {
    const dimensions = getPresetDimensions(folder);
    return { name: base, folder, width: dimensions.width, height: dimensions.height, css: fs.readFileSync(path.join(folder, 'style.css'), 'utf8') };
  } catch {
    return null;
  }
});

function readLayeredPreset(name) {
  try {
    const layer = presetLayer.normalizeLayer(JSON.parse(fs.readFileSync(path.join(usersPresetsDir(), name, presetLayer.LAYER_FILE), 'utf8')));
    return { name, editable: true, layered: true, base: layer.base, sections: layer.sections, ...layer.options };
  } catch {
    return { name, editable: false };
  }
}

function staleLayerAssets(dir, next) {
  try {
    const previous = presetLayer.layerAssets(JSON.parse(fs.readFileSync(path.join(dir, presetLayer.LAYER_FILE), 'utf8')));
    const assetNames = (assets) => [assets.fontFile, assets.logoImage, ...assets.canvasImages, ...assets.canvasFonts];
    return filesNoLongerNamed(dir, assetNames(previous), assetNames(next));
  } catch {
    return [];
  }
}

function writeLayeredPreset(name, request) {
  const layer = presetLayer.normalizeLayer(request);
  if (!layerBaseFolder(layer.base)) throw new Error('invalid-base');
  const dir = path.join(usersPresetsDir(), name);
  fs.mkdirSync(dir, { recursive: true });
  // The scratch preview folder is reused between a layered and an ordinary draft.
  for (const stale of ['index.html', 'style.css', PRESET_OPTIONS_FILE]) fs.rmSync(path.join(dir, stale), { force: true });
  const assets = presetLayer.layerAssets(layer);
  const outdated = staleLayerAssets(dir, assets);
  copyPresetAsset(dir, assets.fontFile, userPresetFontsDir(), presetAssets.checkFont, 'font');
  copyPresetAsset(dir, assets.logoImage, userPresetImagesDir(), presetAssets.checkLogo, 'logo');
  for (const file of assets.canvasImages) copyPresetAsset(dir, file, userPresetImagesDir(), presetAssets.checkLogo, 'picture');
  for (const file of assets.canvasFonts) copyPresetAsset(dir, file, userPresetFontsDir(), presetAssets.checkFont, 'font');
  const stored = { name, base: layer.base, sections: layer.sections, options: presetLayer.layerOptions(layer), ...(layer.card ? { card: layer.card } : {}) };
  writeFileAtomicSync(path.join(dir, presetLayer.LAYER_FILE), JSON.stringify(stored, null, 2));
  outdated.forEach(unlinkForce);
  invalidateNotificationPresetFolders();
  return dir;
}

ipcMain.handle('create-layered-preset', async (event, request = {}) => {
  try {
    const name = sanitizePresetName(request.name);
    if (!name) return { ok: false, error: 'invalid-name' };
    if (name === PREVIEW_PRESET_NAME) return { ok: false, error: 'reserved-name' };
    const marker = managedPresetMarker(name);
    // Saving over a preset the designer or an import made would swap its files for a layer.
    if (marker && marker !== presetLayer.LAYER_FILE) return { ok: false, error: 'name-taken' };
    if (!marker && findNotificationPresetFolder(name)) return { ok: false, error: 'name-taken' };
    const existed = marker === presetLayer.LAYER_FILE;
    debug.log('[custom-preset] wrote layer ' + writeLayeredPreset(name, request));
    return { ok: true, name, replaced: existed };
  } catch (err) {
    debug.log('[custom-preset] layer failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('preview-layered-preset', async (event, request = {}) => {
  try {
    writeLayeredPreset(PREVIEW_PRESET_NAME, request);
    return { ok: true, name: PREVIEW_PRESET_NAME };
  } catch (err) {
    debug.log('[custom-preset] layer preview failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('copy-preset-anchor', (event, request = {}) => {
  const from = sanitizePresetName(request.from);
  const to = sanitizePresetName(request.to);
  if (!from || !to || from === to) return false;
  movePresetAnchor(from, to, { copy: true });
  return true;
});

/*
  Delete a preset the app installed. Deliberately narrow: the folder must sit directly under
  "Users Presets" AND carry one of the app's own markers, so a bundled preset (or anything a user
  hand-authored in there) can never be removed through this channel. Without it the builder could
  only ever add to the preset list - a throwaway attempt had to be deleted from Explorer.
*/
ipcMain.handle('delete-custom-preset', async (event, name) => {
  const safe = sanitizePresetName(name);
  if (!safe || safe === PREVIEW_PRESET_NAME) return { ok: false, error: 'invalid-name' };
  const dir = path.join(usersPresetsDir(), safe);
  try {
    if (path.dirname(path.resolve(dir)) !== path.resolve(usersPresetsDir())) return { ok: false, error: 'outside-users-presets' };
    if (!managedPresetMarker(safe)) return { ok: false, error: 'not-generated-here' };
    // A background picture copied from a read-only file is read-only too.
    removeTreeForce(dir);
    gamePreset.removePreset(safe);
    movePresetAnchor(safe, '');
    invalidateNotificationPresetFolders();
    debug.log('[custom-preset] deleted ' + dir);
    return { ok: true, name: safe };
  } catch (err) {
    debug.log('[custom-preset] delete failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

/*
  Rename a preset the app installed. Same narrowness as deleting - the folder must sit directly under
  "Users Presets" and carry one of the app's own markers - plus the one thing a rename adds: the new
  name must be free, so a rename can never merge two presets or overwrite one.

  Only the folder moves. A preset's files never name the preset, so nothing inside has to be
  rewritten; what does have to follow is whichever notification setting pointed at the old name, and
  that is the renderer's job because it owns those menus.
*/
ipcMain.handle('rename-custom-preset', async (event, request = {}) => {
  const from = sanitizePresetName(request.from);
  const to = sanitizePresetName(request.to);
  if (!from || !to || from === PREVIEW_PRESET_NAME || to === PREVIEW_PRESET_NAME) return { ok: false, error: 'invalid-name' };
  if (from === to) return { ok: true, name: to };

  const source = path.join(usersPresetsDir(), from);
  const target = path.join(usersPresetsDir(), to);
  try {
    if (path.dirname(path.resolve(source)) !== path.resolve(usersPresetsDir())) return { ok: false, error: 'outside-users-presets' };
    if (path.dirname(path.resolve(target)) !== path.resolve(usersPresetsDir())) return { ok: false, error: 'outside-users-presets' };
    if (!managedPresetMarker(from)) return { ok: false, error: 'not-generated-here' };
    // Case-insensitive on Windows, so "Slate" to "slate" is the same folder and is allowed through.
    const holder = findNotificationPresetFolder(to) || (fs.existsSync(target) ? target : '');
    if (holder && holder.toLowerCase() !== source.toLowerCase()) return { ok: false, error: 'name-taken' };
    fs.renameSync(source, target);
    gamePreset.renamePreset(from, to);
    movePresetAnchor(from, to);
    invalidateNotificationPresetFolders();
    debug.log('[custom-preset] renamed ' + source + ' -> ' + target);
    return { ok: true, name: to, from };
  } catch (err) {
    debug.log('[custom-preset] rename failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

// Render the design currently in the builder without saving it: write the scratch preset and hand
// its reserved name back, so the caller fires an ordinary test notification through it. Previewing
// used to require creating the preset first, which filled the preset list with throwaway attempts.
ipcMain.handle('preview-custom-preset', async (event, opts = {}) => {
  try {
    writeCustomPreset(PREVIEW_PRESET_NAME, opts);
    return { ok: true, name: PREVIEW_PRESET_NAME };
  } catch (err) {
    debug.log('[custom-preset] preview failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

// Strict lookup for export: the preset folder must exist under that exact name. resolvePresetFolder
// is deliberately not reused, since its fallback to "Default" would silently export the wrong preset.
function findPresetFolder(name) {
  for (const root of [usersPresetsDir(), ...bundledPresetRoots()]) {
    const dir = path.join(root, name);
    if (fs.existsSync(path.join(dir, 'index.html'))) return dir;
  }
  return null;
}

/*
  `request` is either `{ name }` - export the preset of that name from disk - or `{ name, options }`,
  which exports the design currently in the builder, saved or not. The second form is what keeps a
  package matching what the user is looking at instead of some other preset that happened to be
  selected elsewhere.
*/
// What Export would write for a request, without a file dialog: `{ ok, name, write(destination) }`.
function presetExportPlan(request) {
  const asked = typeof request === 'string' ? { name: request } : request || {};
  const safe = sanitizePresetName(asked.name);
  if (!safe || safe === PREVIEW_PRESET_NAME) return { ok: false, error: 'invalid-name' };
  // A layer has no page of its own to package: it only exists on top of this install's bundled one.
  if (fs.existsSync(path.join(usersPresetsDir(), safe, presetLayer.LAYER_FILE))) return { ok: false, error: 'layered-not-exportable' };
  const draft = asked.options && typeof asked.options === 'object' ? customPresetNumbers(asked.options) : null;
  // The builder's scratch folder is a real preset folder, so a draft exports through exactly the
  // same path as a saved one; the package is named `safe`, never the reserved scratch name.
  const presetDir = draft ? writeCustomPreset(PREVIEW_PRESET_NAME, draft) : findPresetFolder(safe);
  if (!presetDir) return { ok: false, error: 'preset-not-found' };
  return { ok: true, name: safe, write: (destination) => writePresetPackage({ presetDir, safe, draft, destination }) };
}

function writePresetPackage({ presetDir, safe, draft, destination }) {
  // The builder options, when the preset came from the builder; a hand-authored preset exports
  // without them and simply stays uneditable on the other side, exactly as it is here.
  let options = draft;
  if (!options) {
    try {
      options = JSON.parse(fs.readFileSync(path.join(presetDir, PRESET_OPTIONS_FILE), 'utf8'));
    } catch {}
  }

  /*
    Metadata from the manifest of a preset that was itself imported, so passing one on keeps its
    description and credit. Credit is opt-in and only ever comes from the preset's own files:
    nothing about the machine or the Windows account is stamped into a package the user shares.
  */
  let meta = {};
  let previous = {};
  try {
    previous = JSON.parse(fs.readFileSync(path.join(presetDir, presetPackage.PRESET_PACKAGE_FILE), 'utf8')) || {};
    // Origin and an imported SAN theme's per-state sounds survive a re-share, like the credit.
    meta = {
      author: previous.author,
      description: previous.description,
      version: previous.version,
      tags: previous.tags,
      origin: previous.origin,
      sanSounds: previous.sanSounds,
      sanThresholds: previous.sanThresholds,
    };
  } catch {}
  if (!meta.author && options && typeof options.author === 'string') meta.author = options.author;

  /*
    The sound the preset asks for, falling back to the one currently selected so a preset with no
    opinion still records what it was designed against. It travels with the package only when the
    user imported it: a bundled sound is already on every install, so naming it in the manifest is
    enough and avoids redistributing it.
  */
  const ownSound = options ? options.sound : previous.sound;
  const soundName = String(ownSound || (getConfig()?.overlay?.notificationSound) || '');
  const userSound = soundName ? path.join(userSoundsDir(), soundName) : '';
  const sound = soundName ? { name: soundName, file: fs.existsSync(userSound) ? userSound : '' } : null;
  const extraSounds = [];
  for (const entry of Object.values(previous.sanSounds || {})) {
    for (const name of (entry && Array.isArray(entry.files) ? entry.files : []).filter((file) => typeof file === 'string')) {
      const file = path.join(userSoundsDir(), path.basename(name));
      if (fs.existsSync(file)) extraSounds.push({ name: path.basename(name), file });
    }
  }

  return presetPackage.exportPreset({
    presetDir,
    name: safe,
    destination,
    options,
    meta,
    sound,
    extraSounds,
    appVersion: app.getVersion(),
  });
}

ipcMain.handle('export-preset', async (event, request) => {
  try {
    const plan = presetExportPlan(request);
    if (!plan.ok) return plan;
    const res = await dialog.showSaveDialog({
      title: t('export-preset-title', 'Export preset', 'Exporter le preset'),
      defaultPath: plan.name + presetPackage.PRESET_PACKAGE_EXTENSION,
      filters: [{ name: t('preset-package', 'AW preset package', 'Paquet de preset AW'), extensions: ['awpreset'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    const out = plan.write(res.filePath);
    debug.log(`[preset-package] export ${plan.name}: ` + (out.ok ? out.file : out.error));
    return out;
  } catch (err) {
    debug.log('[preset-package] export failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

/*
  Import a package. Called twice for a name clash: the first call reports `duplicate` and changes
  nothing, then the renderer asks the user and calls back with the same `file` plus a policy.
*/
ipcMain.handle('import-preset', async (event, opts = {}) => {
  try {
    let file = typeof opts.file === 'string' ? opts.file : '';
    if (!file) {
      const res = await dialog.showOpenDialog({
        title: t('import-preset-title', 'Import preset', 'Importer un preset'),
        properties: ['openFile', 'dontAddToRecent'],
        filters: [{ name: t('preset-package', 'AW preset package', 'Paquet de preset AW'), extensions: ['awpreset'] }],
      });
      if (res.canceled || !res.filePaths || !res.filePaths.length) return { ok: false, canceled: true };
      file = res.filePaths[0];
    }

    const out = presetPackage.installPackage({
      file,
      presetsDir: usersPresetsDir(),
      soundsDir: userSoundsDir(),
      appVersion: app.getVersion(),
      duplicate: ['rename', 'replace'].includes(opts.duplicate) ? opts.duplicate : 'fail',
      reservedNames: [PREVIEW_PRESET_NAME],
      // A preset installed here wins over a bundled one of the same name, so importing "Shirow"
      // must ask rather than quietly hide the bundled Shirow behind a copy.
      takenNames: bundledPresetRoots().flatMap((root) => {
        try {
          return fs.readdirSync(root).filter((name) => fs.existsSync(path.join(root, name, 'index.html')));
        } catch {
          return [];
        }
      }),
    });
    if (out.ok) invalidateNotificationPresetFolders();
    debug.log('[preset-package] import ' + path.basename(file) + ': ' + (out.ok ? out.name : out.error));
    return { ...out, file };
  } catch (err) {
    debug.log('[preset-package] import failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

/*
  Importing Steam Achievement Notifier themes (format and safety rules in util/sanImport.js): the
  theme is kept whole and drawn by util/sanEngine as SAN draws it. This side drives the dialogs and
  names the folders; SAN itself is never needed once the preset exists.
*/
function bundledPresetNames() {
  return bundledPresetRoots().flatMap((root) => {
    try {
      return fs.readdirSync(root).filter((name) => fs.existsSync(path.join(root, name, 'index.html')));
    } catch {
      return [];
    }
  });
}

// The whole report goes to the log: a user asking later why a theme differs may have clicked past it.
function logSanImport(source, out) {
  const report = out.report || {};
  const assets = (report.assets || []).map((entry) => `${entry.name || '?'}=${entry.code}`).join(', ') || 'none';
  debug.log(
    `[san-import] ${source} -> ${out.name} (SAN ${report.sanVersion || '?'}, cards ${(report.layouts || []).join('/') || '?'}, ` +
      `states ${(report.types || []).join('/')}); kept ${report.kept || 0}; unknown ${(report.unknown || []).join(', ') || 'none'}; assets ${assets}`
  );
}

ipcMain.handle('import-san-theme', async (event, opts = {}) => {
  try {
    let file = typeof opts.file === 'string' ? opts.file : '';
    if (!file) {
      const res = await dialog.showOpenDialog({
        title: t('import-san-title', 'Import a Steam Achievement Notifier theme', 'Importer un theme Steam Achievement Notifier'),
        properties: ['openFile', 'dontAddToRecent'],
        // A .san file, the plain zip it is, or the usertheme.json inside a theme SAN already imported.
        // A card's index.html stands for the theme package it was unpacked from.
        filters: [{ name: t('san-theme', 'Steam Achievement Notifier theme', 'Theme Steam Achievement Notifier'), extensions: ['san', 'zip', 'json', 'html'] }],
      });
      if (res.canceled || !res.filePaths || !res.filePaths.length) return { ok: false, canceled: true };
      file = res.filePaths[0];
    }

    // A package of several themes with cards of their own: the designer asks which to import.
    if (sanPackage.isLayoutPackage(file)) {
      const listed = sanPackage.listPackage(file);
      debug.log(`[san-import] package ${path.basename(file)}: ${listed.ok ? listed.groups.length + ' themes, ' + listed.scripts + ' scripts left unread' : listed.error}`);
      return listed.ok ? { ok: false, package: true, file, groups: listed.groups, scripts: listed.scripts } : { ...listed, file };
    }

    const out = sanImport.installSanTheme({
      file,
      presetsDir: usersPresetsDir(),
      soundsDir: userSoundsDir(),
      appVersion: app.getVersion(),
      duplicate: ['rename', 'replace'].includes(opts.duplicate) ? opts.duplicate : 'fail',
      reservedNames: [PREVIEW_PRESET_NAME],
      takenNames: bundledPresetNames(),
    });
    if (out.ok) {
      invalidateNotificationPresetFolders();
      logSanImport(path.basename(file), out);
    } else {
      debug.log('[san-import] ' + path.basename(file) + ': ' + out.error);
    }
    return { ...out, file };
  } catch (err) {
    debug.log('[san-import] failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

// The themes picked from a package (`groups`: the ids the first step listed), one preset each.
ipcMain.handle('import-san-package', async (event, opts = {}) => {
  try {
    const file = typeof opts.file === 'string' ? opts.file : '';
    const groups = Array.isArray(opts.groups) ? opts.groups.filter((id) => typeof id === 'string') : [];
    if (!file || !groups.length) return { ok: false, error: 'nothing-to-import' };
    const out = sanPackage.installPackage({
      file,
      groups,
      presetsDir: usersPresetsDir(),
      soundsDir: userSoundsDir(),
      appVersion: app.getVersion(),
      reservedNames: [PREVIEW_PRESET_NAME],
      takenNames: bundledPresetNames(),
    });
    if (out.installed && out.installed.length) invalidateNotificationPresetFolders();
    for (const one of out.installed || []) logSanImport(path.basename(file), one);
    for (const miss of out.failed || []) debug.log(`[san-import] ${path.basename(file)}: "${miss.name}" ${miss.error}`);
    return {
      ok: out.ok,
      error: out.error,
      installed: (out.installed || []).map((one) => ({ name: one.name, report: one.report })),
      failed: out.failed || [],
      scripts: out.scripts || 0,
    };
  } catch (err) {
    debug.log('[san-import] package import failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

/*
  SAN's own settings on this computer: the four themes in use become one preset, every other saved
  theme its own. A re-import refreshes what an earlier one made and leaves every other preset alone.
*/
ipcMain.handle('import-san-setup', async () => {
  try {
    const configFile = sanImport.findSanConfig({ home: app.getPath('home') });
    if (!configFile) return { ok: false, error: 'san-not-found' };
    const out = sanImport.installSanSetup({
      configFile,
      presetsDir: usersPresetsDir(),
      soundsDir: userSoundsDir(),
      appVersion: app.getVersion(),
      reservedNames: [PREVIEW_PRESET_NAME],
      takenNames: bundledPresetNames(),
    });
    if (out.installed && out.installed.length) invalidateNotificationPresetFolders();
    for (const one of out.installed || []) logSanImport('SAN settings', one);
    for (const miss of out.failed || []) debug.log(`[san-import] SAN settings: "${miss.name}" ${miss.error}`);
    return {
      ok: out.ok,
      error: out.error,
      installed: (out.installed || []).map((one) => ({ name: one.name, report: one.report })),
      failed: out.failed || [],
    };
  } catch (err) {
    debug.log('[san-import] settings import failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

/*
  What AW Next adds over an imported SAN theme, edited from the designer: the tier its trophies are
  drawn in, and which other imported theme draws one AW Next state. Only the user's own presets.
*/
function sanPresetFolder(name) {
  const safe = sanitizePresetName(name);
  const folder = safe ? path.join(usersPresetsDir(), safe) : '';
  return folder && sanEngine.isSanPreset(folder) ? folder : '';
}

function sanPresetNames() {
  try {
    return fs
      .readdirSync(usersPresetsDir())
      .filter((name) => sanEngine.isSanPreset(path.join(usersPresetsDir(), name)))
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

ipcMain.handle('san-preset-settings', async (event, name) => {
  const folder = sanPresetFolder(name);
  const settings = folder ? sanEngine.awSettingsOf(folder) : null;
  if (!settings) return null;
  return { ...settings, sources: sanPresetNames().filter((other) => other !== path.basename(folder)) };
});

ipcMain.handle('san-preset-save', async (event, { name, tierPictures, states } = {}) => {
  try {
    const folder = sanPresetFolder(name);
    if (!folder) return { ok: false, error: 'not-san' };
    const sources = {};
    for (const [state, source] of Object.entries(states && typeof states === 'object' ? states : {})) {
      if (!sanEngine.AW_STATES.includes(state)) continue;
      const from = source ? sanPresetFolder(source) : '';
      if (source && (!from || from === folder)) return { ok: false, error: 'not-san' };
      sources[state] = from;
    }
    const out = sanEngine.updateAwSettings(folder, {
      tierPictures: sanEngine.TIER_PICTURES.includes(tierPictures) ? tierPictures : undefined,
      states: sources,
      mode: RarityTiers.normalizeMode(getConfig()?.achievement?.rarityMode),
    });
    if (out.ok) invalidateNotificationPresetFolders();
    debug.log(`[san-preset] ${path.basename(folder)} settings: ${out.ok ? 'saved' : out.error}`);
    return out;
  } catch (err) {
    debug.log('[san-preset] settings failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

// The page the designer shows the theme live with (see sanEngine.previewPage).
ipcMain.handle('san-preset-page', async (event, name) => {
  const folder = sanPresetFolder(name);
  try {
    return folder ? sanEngine.previewPage(folder) : null;
  } catch (err) {
    debug.log('[san-preset] preview page failed: ' + (err.message || err));
    return null;
  }
});

// The theme's own settings, as SAN offers them, for the designer to change.
ipcMain.handle('san-preset-look', async (event, name) => {
  const folder = sanPresetFolder(name);
  return folder ? sanEngine.lookOf(folder) : null;
});

// A font of the designer's folder, checked again before a preset gets a copy; null when unusable.
function readPresetFont(name) {
  const source = path.join(userPresetFontsDir(), name);
  if (!presetSchema.FONT_NAME_RE.test(name) || !fs.existsSync(source)) return null;
  const bytes = fs.readFileSync(source);
  const verdict = presetSchema.checkFont(name, bytes);
  if (!verdict.ok) debug.log(`[san-preset] ${name} not copied: ${verdict.error}`);
  return verdict.ok ? bytes : null;
}

// The same for a picture.
function readPresetPicture(name) {
  const source = path.join(userPresetImagesDir(), name);
  if (!presetSchema.ASSET_RE.test(name) || !fs.existsSync(source)) return null;
  const bytes = fs.readFileSync(source);
  const verdict = presetSchema.checkLogo(name, bytes);
  if (!verdict.ok) debug.log(`[san-preset] ${name} not copied: ${verdict.error}`);
  return verdict.ok ? bytes : null;
}

ipcMain.handle('san-preset-look-save', async (event, { name, type, changes, restore } = {}) => {
  try {
    const folder = sanPresetFolder(name);
    if (!folder) return { ok: false, error: 'not-san' };
    const out = restore === true ? sanEngine.restoreLook(folder) : sanEngine.updateLook(folder, { type, changes, readFont: readPresetFont, readPicture: readPresetPicture });
    if (out.ok) invalidateNotificationPresetFolders();
    else debug.log(`[san-preset] ${path.basename(folder)} look: ${out.error}`);
    return out;
  } catch (err) {
    debug.log('[san-preset] look failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

// The items added on top of a SAN card; their pictures and fonts come from the designer's folders.
ipcMain.handle('san-preset-canvas-save', async (event, { name, canvas } = {}) => {
  try {
    const folder = sanPresetFolder(name);
    if (!folder) return { ok: false, error: 'not-san' };
    const copyAsset = (file, target) => {
      const font = presetSchema.FONT_NAME_RE.test(file);
      const source = path.join(font ? userPresetFontsDir() : userPresetImagesDir(), file);
      if (!fs.existsSync(source)) return false;
      const bytes = fs.readFileSync(source);
      const verdict = (font ? presetSchema.checkFont : presetSchema.checkLogo)(file, bytes);
      if (!verdict.ok) {
        debug.log(`[san-preset] ${file} not copied: ${verdict.error}`);
        return false;
      }
      fs.writeFileSync(target, bytes);
      return true;
    };
    const out = sanEngine.updateCanvas(folder, canvas, { copyAsset });
    if (out.ok) invalidateNotificationPresetFolders();
    return out;
  } catch (err) {
    debug.log('[san-preset] items failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

// List available notification sound files for the overlay sound dropdown (bundled + user-imported).
/*
  Artwork for a notification test that is not tied to a game.

  A test used to show the generic achievement badge and the app's own icon, which is the one thing a
  preview must not do: the whole point of testing a preset is to judge how it frames real artwork,
  and a flat placeholder hides exactly the problems (contrast over a bright cover, a cropped icon)
  that the test exists to reveal. So it borrows a game from the library the user already has.

  Returns {} when nothing is cached yet - the caller keeps its placeholder in that case.
*/
ipcMain.handle('notification-sample-art', async () => {
  try {
    const coversDir = path.join(userData, 'covers');
    const covers = new Map();
    try {
      for (const file of fs.readdirSync(coversDir)) {
        if (!/\.(?:png|jpe?g|webp)$/i.test(file)) continue;
        // Covers are stored as `<appid>.<ext>` or, once a pick has been re-downloaded,
        // `<appid>-<digest>.<ext>`. Keying on the whole basename made every digest-suffixed file
        // invisible to this lookup, so a library full of covers could still answer "no artwork".
        const appid = file.replace(/\.[^.]+$/, '').replace(/-[a-f0-9]+$/i, '');
        if (!covers.has(appid)) covers.set(appid, path.join(coversDir, file));
      }
    } catch {}
    if (covers.size === 0) return {};

    /*
      Prefer a game the index can name. A preview that shows one game's cover while the line above it
      reads "Sample Game" is worse than either on its own, so the name and the artwork have to come
      from the same entry - and only the index has both.
    */
    let named = [];
    try {
      const index = JSON.parse(fs.readFileSync(gameIndexFile(userData), 'utf8'));
      named = Object.values(index).filter((game) => game && game.appid && game.name && covers.has(String(game.appid)));
    } catch {}

    const keys = [...covers.keys()];
    const pick = named.length
      ? named[Math.floor(Math.random() * named.length)]
      : { appid: keys[Math.floor(Math.random() * keys.length)], name: '' };
    const appid = String(pick.appid);
    const cover = covers.get(appid);
    // The wide header reads better as a preset background. The thumbnail goes through the shared
    // square-logo resolver rather than handing the raw 2:3 cover over: this sample feeds BOTH the
    // overlay preview and the Windows-notification test, so resolving it here is what keeps either
    // of them from framing artwork no real notification would show.
    const header = path.join(iconCacheDir(userData, appid), 'header.jpg');
    const image = fs.existsSync(header) ? header : cover;
    const icon = (await resolveSquareGameLogo(appid, pick.name || '', [cover, image]).catch(() => '')) || cover;
    return { appid, name: pick.name || '', icon, image };
  } catch {
    return {};
  }
});

/*
  The pictures the designer can offer as a preset background. Absolute paths come back too: the
  preview renders inside a srcdoc frame, where nothing resolves relative to a preset folder, so the
  renderer inlines the file it picked as a data URI.
*/
ipcMain.handle('list-preset-images', async () => {
  try {
    return fs
      .readdirSync(userPresetImagesDir())
      .filter((name) => presetSchema.ASSET_RE.test(name))
      .sort((a, b) => a.localeCompare(b))
      .map((name) => {
        const file = path.join(userPresetImagesDir(), name);
        // The size lets the logo menu leave out pictures too big to be a logo.
        return { name, file, size: fs.statSync(file).size };
      });
  } catch {
    return [];
  }
});

/*
  Copy a user-picked file into a shared designer folder after checking what it is. A file of the same
  name with other bytes lands beside it as "name (2)"; identical bytes are reused. Returns the name
  the preset will use, or the reason it was refused.
*/
function importIntoLibrary(source, dir, check) {
  const bytes = fs.readFileSync(source);
  const ext = path.extname(source);
  const stem = path.basename(source, ext);
  let name = stem + ext;
  const verdict = check(name, bytes);
  if (!verdict.ok) return verdict;
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 2; i < 100; i += 1) {
    const dest = path.join(dir, name);
    if (!fs.existsSync(dest)) {
      writeFileAtomicSync(dest, bytes);
      return { ok: true, name };
    }
    try {
      if (fs.readFileSync(dest).equals(bytes)) return { ok: true, name };
    } catch {}
    name = `${stem} (${i})${ext}`;
    if (!check(name, bytes).ok) return { ok: false, error: 'invalid-name' };
  }
  return { ok: false, error: 'name-taken' };
}

ipcMain.handle('list-preset-fonts', async () => {
  try {
    return fs
      .readdirSync(userPresetFontsDir())
      .filter((name) => presetAssets.FONT_NAME_RE.test(name))
      .sort((a, b) => a.localeCompare(b))
      .map((name) => ({ name, file: path.join(userPresetFontsDir(), name) }));
  } catch {
    return [];
  }
});

ipcMain.handle('import-preset-font', async () => {
  try {
    const res = await dialog.showOpenDialog({
      title: t('choose-preset-font', 'Choose a font file', 'Choisir un fichier de police'),
      properties: ['openFile', 'dontAddToRecent'],
      filters: [{ name: 'Fonts', extensions: presetAssets.FONT_EXTENSIONS }],
    });
    if (res.canceled || !res.filePaths || !res.filePaths.length) return { ok: false, canceled: true };
    const out = importIntoLibrary(res.filePaths[0], userPresetFontsDir(), presetAssets.checkFont);
    if (!out.ok) debug.log('[preset-font] refused: ' + out.error);
    return out;
  } catch (err) {
    debug.log('[preset-font] ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

// The same picture library as the background, with the limits of a logo. The free layout asks
// through here too, for a picture that may be an animated GIF.
ipcMain.handle('import-preset-logo', async (_event, purpose) => {
  try {
    const title =
      purpose === 'picture' ? t('choose-preset-picture', 'Choose a picture or a GIF', 'Choisir une image ou un GIF') : t('choose-preset-logo', 'Choose a logo', 'Choisir un logo');
    const res = await dialog.showOpenDialog({
      title,
      properties: ['openFile', 'dontAddToRecent'],
      filters: [{ name: 'Images', extensions: presetAssets.IMAGE_EXTENSIONS }],
    });
    if (res.canceled || !res.filePaths || !res.filePaths.length) return { ok: false, canceled: true };
    const out = importIntoLibrary(res.filePaths[0], userPresetImagesDir(), presetAssets.checkLogo);
    if (!out.ok) debug.log('[preset-logo] refused: ' + out.error);
    return out;
  } catch (err) {
    debug.log('[preset-logo] ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

// Copy a user-picked image into that folder and hand back the name the preset will use. Same
// no-clobber rule as import-sound: a different file of the same name lands beside it.
ipcMain.handle('import-preset-image', async () => {
  try {
    const res = await dialog.showOpenDialog({
      title: t('choose-preset-image', 'Choose a background image', 'Choisir une image de fond'),
      properties: ['openFile', 'dontAddToRecent'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'] }],
    });
    if (res.canceled || !res.filePaths || !res.filePaths.length) return { ok: false, canceled: true };
    const src = res.filePaths[0];
    const dir = userPresetImagesDir();
    fs.mkdirSync(dir, { recursive: true });
    const ext = path.extname(src);
    const stem = path.basename(src, ext);
    let base = stem + ext;
    if (!presetSchema.ASSET_RE.test(base)) return { ok: false, error: 'invalid-name' };
    let dest = path.join(dir, base);
    let i = 1;
    while (fs.existsSync(dest)) {
      try {
        if (fs.readFileSync(dest).equals(fs.readFileSync(src))) return { ok: true, name: base };
      } catch {}
      base = `${stem} (${i++})${ext}`;
      if (!presetSchema.ASSET_RE.test(base)) return { ok: false, error: 'invalid-name' };
      dest = path.join(dir, base);
    }
    fs.copyFileSync(src, dest);
    return { ok: true, name: base };
  } catch (err) {
    debug.log('[preset-image] ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('list-sounds', async () => {
  const set = new Set();
  for (const { name } of notificationSounds.listSoundFiles([path.join(__dirname, '../sounds'), userSoundsDir()])) set.add(name);
  return [...set].sort((a, b) => a.localeCompare(b));
});

// User themes: *.css from <userData>\themes (Settings > General > Theme).
ipcMain.handle('list-user-themes', async () =>
  userThemes.listUserThemes(userData).map((t) => ({ name: t.name, file: t.file, css: userThemes.readThemeFile(t.file) }))
);

// Resolve the active theme into CSS for the main window and the overlay.
ipcMain.handle('get-theme-payload', (event, name) => currentThemePayload(name));

// Persist the Custom theme (per-layer colors + optional images) and return the
// fresh payload so the renderer can re-apply it live.
// `intoDir` is where the generated copies are written; an imported theme keeps its own, inside its
// own folder, so deleting the theme takes them with it and an export never sees them. The work is
// in util/themeBlur.js because the gallery renderer has to produce exactly the same copies.
function prepareThemeBlurImages(theme, intoDir) {
  return themeBlur.prepareThemeBlurImages(theme, intoDir || themeLayers.themeImagesDir(userData), { log: (line) => debug.log(line) });
}

let customThemeSaves = 0;

/*
  `request` is either the bare layer model (what older callers sent) or `{ theme, name }`. The name
  is what the picker shows and what an export is called, so it travels with the model rather than
  through a channel of its own; leaving it out keeps whatever name is already on disk.
*/
ipcMain.handle('save-custom-theme', async (event, request) => {
  const turn = (customThemeSaves += 1);
  const asked = request && typeof request === 'object' && request.theme ? request : { theme: request };
  const clean = themeLayers.saveCustomTheme(userData, asked.theme, asked.name);
  await prepareThemeBlurImages(clean);
  // Persist generated blur paths, keeping the name. A blur is slow: an edit or a Cancel saved meanwhile stays.
  if (turn === customThemeSaves) themeLayers.saveCustomTheme(userData, clean);
  return { ...themeLayers.themePayload(userData, 'custom', clean, ''), customName: themeLayers.loadCustomThemeName(userData) };
});

/*
  The stylesheet for a theme that is being edited but not saved.

  Every theme is editable now, so the editor needs to show a draft over a built-in or over somebody
  else's theme without writing anything - this builds exactly what `save-custom-theme` would return
  and stores nothing. The blur and veil copies ARE generated, because they are derived from the
  image and the effect settings rather than from the theme: without them a layer set to blur would
  preview a sharp picture and the draft would lie about what saving it would look like. They land in
  the shared image folder, keyed by content, so a draft that is abandoned leaves a file the next
  theme using that picture reuses rather than a file nothing can account for.
*/
ipcMain.handle('preview-theme-model', async (event, theme) => {
  const clean = themeLayers.sanitizeCustomTheme(theme);
  const prepared = await prepareThemeBlurImages(clean);
  return themeLayers.themePayload(userData, 'custom', prepared, '');
});

// Pick a background image for one Custom-theme layer: copy the file into
// <userData>/theme-images (stable location, survives source-file moves) and
// return the stored absolute path. Returns null when the user cancels.
ipcMain.handle('pick-theme-image', async (event, layer) => {
  try {
    const allowed = themeLayers.IMAGE_LAYER_IDS.includes(layer) ? layer : null;
    if (!allowed) return { ok: false, error: 'invalid-layer' };
    const res = await dialog.showOpenDialog({
      title: t('choose-theme-image', 'Choose a background image', 'Choisir une image de fond'),
      properties: ['openFile', 'dontAddToRecent'],
      filters: [
        { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'] },
      ],
    });
    if (res.canceled || !res.filePaths || !res.filePaths.length) return { ok: false, canceled: true };
    const src = res.filePaths[0];
    // Throws what Save would refuse: the dialog filter does not stop a typed file name.
    themePackage.readImageAsset(src);
    const dir = themeLayers.themeImagesDir(userData);
    fs.mkdirSync(dir, { recursive: true });
    const ext = path.extname(src).toLowerCase() || '.png';
    const stem = path.basename(src, ext).replace(/[^a-z0-9-_]/gi, '_').slice(0, 48) || 'image';
    // Adopt any stored copy with identical bytes, no matter which layer imported it first. The old
    // check only compared against the name THIS layer would use, so one wallpaper applied to several
    // layers was stored once per layer.
    const shared = themeImages.findByContent(dir, src);
    if (shared) {
      debug.log(`[theme-image] ${layer} <- ${shared} (reused)`);
      return { ok: true, layer, file: shared };
    }
    let dest = path.join(dir, `${layer}-${stem}${ext}`);
    let i = 1;
    while (fs.existsSync(dest)) {
      dest = path.join(dir, `${layer}-${stem} (${i++})${ext}`);
    }
    fs.copyFileSync(src, dest);
    debug.log(`[theme-image] ${layer} <- ${dest}`);
    return { ok: true, layer, file: dest };
  } catch (err) {
    debug.log(`[theme-image] failed: ${err.message || err}`);
    return { ok: false, error: String(err.message || err) };
  }
});

/*
  Portable application themes (.awtheme): export, preview, import, delete. The format lives in
  util/themePackage.js; this side only resolves what "the current theme" means, drives the file
  dialogs and generates the blur copies an imported theme needs on this machine.
*/

// Names an import may not take because the dropdown already offers them: every built-in, plus
// whatever CSS themes are in <userData>\themes.
function takenThemeNames() {
  const names = Object.keys(themeLayers.BUILTIN_COLORS);
  try {
    for (const theme of userThemes.listUserThemes(userData)) names.push(theme.name);
  } catch {}
  return names;
}

// The layer model behind a stored theme value, or null when that value has no model - which is
// only ever a `user:` stylesheet, the one kind of theme this format deliberately cannot carry.
function themeModelFor(value) {
  const name = String(value || 'default');
  if (name === 'custom') {
    // The name the user gave it, so an export is called what the picker calls it rather than the
    // word "Custom" every custom theme would otherwise share.
    return { theme: themeLayers.loadCustomTheme(userData), base: 'custom', name: themeLayers.loadCustomThemeName(userData), meta: {} };
  }
  const pack = userThemes.parsePackValue(name);
  if (pack) {
    const installed = themePackage.readInstalledTheme(userData, pack);
    if (!installed) return null;
    const manifest = installed.manifest || {};
    return {
      theme: installed.theme,
      base: manifest.base || '',
      name: installed.name,
      // Credit survives a round trip, so passing on a theme somebody shared keeps their name on it.
      meta: { author: manifest.author, description: manifest.description, version: manifest.version, tags: manifest.tags },
    };
  }
  if (userThemes.parseValue(name)) return null;
  if (!Object.prototype.hasOwnProperty.call(themeLayers.BUILTIN_COLORS, name)) return null;
  return { theme: themePackage.themeFromBuiltin(name), base: name, meta: {} };
}

/*
  Export the theme a value names, under a name the caller gives. A built-in exports its palette, the
  Custom theme exports what the editor holds, and an imported theme re-exports as it stands.

  Nothing about this machine travels: util/themePackage.js copies each layer image in under a name
  built from the layer, and the manifest carries only what the user typed plus the app version.
*/
// What Export would write for a request, without a file dialog: `{ ok, name, write(destination) }`.
function themeExportPlan(request) {
  const asked = typeof request === 'string' ? { value: request } : request || {};
  const value = String(asked.value || (getConfig()?.general?.theme) || 'default');
  const model = themeModelFor(value);
  if (!model) {
    return { ok: false, error: userThemes.parseValue(value) ? 'css-theme-not-exportable' : 'theme-not-found' };
  }

  /*
    The theme's own name comes first, and the caller's fallback second: the Custom theme is called
    what the user typed into the editor, an imported one keeps the name it travelled under, and a
    built-in is named after its row in the picker. A custom theme with no name is not exported at
    all - the file would be called "Custom", which is every custom theme anyone has ever made.
  */
  const suggested = themePackage.sanitizeThemeName(model.name || asked.name || value.replace(/^pack:/i, ''));
  if (!suggested) return { ok: false, error: value === 'custom' ? 'theme-name-required' : 'invalid-name' };
  /*
    A theme may not travel under a name the picker already means something else by. It matters
    most for a built-in exported as itself: the file would install as "Nord" on somebody else's
    machine and shadow the Nord they already have. Renaming it is also the moment it stops being
    the built-in and becomes the exporter's own theme, which is what the manifest then says.
  */
  if (!userThemes.parsePackValue(value) && takenThemeNames().some((name) => name.toLowerCase() === suggested.toLowerCase())) {
    return { ok: false, error: 'reserved-name', name: suggested };
  }

  const meta = { ...model.meta };
  for (const field of ['author', 'description', 'version']) {
    if (typeof asked[field] === 'string' && asked[field].trim()) meta[field] = asked[field];
  }
  if (Array.isArray(asked.tags) && asked.tags.length) meta.tags = asked.tags;
  const write = (destination) =>
    themePackage.exportTheme({ theme: model.theme, name: suggested, destination, meta, base: model.base, appVersion: app.getVersion() });
  return { ok: true, name: suggested, write };
}

ipcMain.handle('export-theme', async (event, request) => {
  try {
    const plan = themeExportPlan(request);
    if (!plan.ok) return plan;
    const res = await dialog.showSaveDialog({
      title: t('export-theme-title', 'Export theme', 'Exporter le theme'),
      defaultPath: plan.name + themePackage.THEME_PACKAGE_EXTENSION,
      filters: [{ name: t('theme-package', 'AW theme package', 'Paquet de theme AW'), extensions: ['awtheme'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    const out = plan.write(res.filePath);
    debug.log(`[theme-package] export ${plan.name}: ` + (out.ok ? out.file : out.error));
    return out;
  } catch (err) {
    debug.log('[theme-package] export failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

/*
  Publish to the gallery: the package Export would write, built and read back here and sent from
  here (util/galleryPublish.js), only on the user's click. The renderer never gives an address.
*/
const galleryPublish = lazyRequire(path.join(__dirname, '../util/galleryPublish.js'));
function galleryPrepare(kind, planFor) {
  return async (_event, request) => {
    try {
      return await galleryPublish.preparePackage(kind, planFor(request), { appVersion: app.getVersion() });
    } catch (err) {
      debug.log(`[gallery] ${kind} prepare failed: ` + (err.message || err));
      return { ok: false, error: String(err.message || err) };
    }
  };
}

function gallerySubmit(kind, planFor) {
  return async (_event, request) => {
    const asked = request && typeof request === 'object' ? request : {};
    try {
      const answer = await galleryPublish.publishPackage(kind, planFor(asked.package), asked, { appVersion: app.getVersion() });
      debug.log(`[gallery] ${kind} submit: ` + (answer.ok ? answer.status : answer.error));
      return answer;
    } catch (err) {
      debug.log(`[gallery] ${kind} submit failed: ` + (err.message || err));
      return { ok: false, error: 'refused', message: String(err.message || err) };
    }
  };
}

ipcMain.handle('preset-gallery:prepare', galleryPrepare('preset', presetExportPlan));
ipcMain.handle('preset-gallery:submit', gallerySubmit('preset', presetExportPlan));
ipcMain.handle('theme-gallery:prepare', galleryPrepare('theme', themeExportPlan));
ipcMain.handle('theme-gallery:submit', gallerySubmit('theme', themeExportPlan));

/*
  What a package would install, without installing it.

  The assets are unpacked into a throwaway folder so the preview can paint the real images, and
  that folder is the only thing an unapproved package ever writes: nothing reaches theme storage
  until the user says apply. One preview exists at a time, and the previous one is removed when the
  next starts, so a user clicking through several files cannot leave a pile behind.
*/
let themePreview = null;

function discardThemePreview() {
  if (!themePreview) return;
  try {
    fs.rmSync(themePreview.dir, { recursive: true, force: true });
  } catch {}
  themePreview = null;
}

ipcMain.handle('preview-theme', async (event, opts = {}) => {
  try {
    let file = typeof opts.file === 'string' ? opts.file : '';
    if (!file) {
      const res = await dialog.showOpenDialog({
        title: t('import-theme-title', 'Import theme', 'Importer un theme'),
        properties: ['openFile', 'dontAddToRecent'],
        filters: [{ name: t('theme-package', 'AW theme package', 'Paquet de theme AW'), extensions: ['awtheme'] }],
      });
      if (res.canceled || !res.filePaths || !res.filePaths.length) return { ok: false, canceled: true };
      file = res.filePaths[0];
    }

    const read = themePackage.readThemePackage(file, { appVersion: app.getVersion() });
    if (!read.ok) {
      debug.log('[theme-package] preview ' + path.basename(file) + ': ' + read.error);
      return { ...read, file };
    }

    discardThemePreview();
    const dir = fs.mkdtempSync(path.join(app.getPath('temp'), 'aw-theme-preview-'));
    const assets = path.join(dir, themePackage.ASSETS_DIR);
    fs.mkdirSync(assets, { recursive: true });
    for (const asset of read.assets) fs.writeFileSync(path.join(assets, asset.name), asset.data);
    themePreview = { dir, file };

    /*
      The blur and veil copies, in the throwaway folder. Without them a layer with an effect would
      preview from its source image and the frame would show a sharp wallpaper for a theme the app
      is about to blur heavily - which is the one thing a preview must not do.
    */
    const previewTheme = await prepareThemeBlurImages(
      themePackage.resolveInstalled(read.theme, dir),
      path.join(dir, themePackage.THEME_DERIVED_DIR)
    );

    return {
      ok: true,
      file,
      manifest: read.manifest,
      theme: previewTheme,
      bytes: read.bytes,
      installed: themePackage.listInstalledThemes(userData).some((t2) => t2.name.toLowerCase() === read.manifest.name.toLowerCase()),
    };
  } catch (err) {
    debug.log('[theme-package] preview failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('discard-theme-preview', async () => {
  discardThemePreview();
  return { ok: true };
});

/*
  Install a package. Called twice for a name clash: the first call reports `duplicate` and changes
  nothing, then the renderer asks the user and calls back with the same `file` plus a policy - the
  same two-step an .awpreset import uses.
*/
ipcMain.handle('import-theme', async (event, opts = {}) => {
  try {
    let file = typeof opts.file === 'string' ? opts.file : '';
    if (!file) {
      const res = await dialog.showOpenDialog({
        title: t('import-theme-title', 'Import theme', 'Importer un theme'),
        properties: ['openFile', 'dontAddToRecent'],
        filters: [{ name: t('theme-package', 'AW theme package', 'Paquet de theme AW'), extensions: ['awtheme'] }],
      });
      if (res.canceled || !res.filePaths || !res.filePaths.length) return { ok: false, canceled: true };
      file = res.filePaths[0];
    }

    const out = themePackage.installThemePackage({
      file,
      userDataPath: userData,
      appVersion: app.getVersion(),
      duplicate: ['rename', 'replace'].includes(opts.duplicate) ? opts.duplicate : 'fail',
      takenNames: takenThemeNames(),
    });
    if (!out.ok) {
      debug.log('[theme-package] import ' + path.basename(file) + ': ' + out.error);
      return { ...out, file };
    }

    /*
      The blur and veil copies a layer effect needs are generated here, once, from the image that
      travelled - never shipped, since they depend on nothing else. They live inside the theme's own
      folder, so removing the theme removes them too.
    */
    const dir = path.join(themePackage.themePackDir(userData), out.name);
    const theme = await prepareThemeBlurImages(out.theme, path.join(dir, themePackage.THEME_DERIVED_DIR));
    const stored = themePackage.saveInstalledTheme(userData, out.name, theme) || theme;

    discardThemePreview();
    debug.log(`[theme-package] import ${path.basename(file)}: ${out.name} (${out.assets} asset(s))`);
    return { ...out, file, theme: stored, value: userThemes.packValue(out.name) };
  } catch (err) {
    debug.log('[theme-package] import failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

/*
  The layer model behind any theme the picker offers, so the editor can open on the one that is
  selected rather than only on the Custom slot. A `user:` stylesheet is the one kind with no model -
  it is CSS somebody wrote, not colours - and answers null, which is how the editor knows to stay shut.
*/
ipcMain.handle('get-theme-model', async (event, value) => {
  const model = themeModelFor(String(value || 'default'));
  if (!model) return null;
  return { theme: model.theme, name: model.name || '', base: model.base || '', meta: model.meta || {} };
});

/*
  Save what the editor is holding as a theme of the user's own.

  It lands in the same storage an imported .awtheme installs into, so a saved theme is listed,
  selected, exported and deleted by the code that already does those things. Called twice for a name
  that is taken: the first call reports `duplicate` and writes nothing, then the renderer asks and
  calls back with `overwrite` - the same two-step as an import, and the reason saving under a new
  name leaves the theme you started from untouched.
*/
ipcMain.handle('save-theme-as', async (event, request = {}) => {
  try {
    const out = themePackage.saveThemeAs({
      userDataPath: userData,
      name: request.name,
      theme: request.theme,
      base: request.base,
      meta: request.meta,
      overwrite: request.overwrite === true,
      appVersion: app.getVersion(),
      // A saved theme may not take a name the picker already means something else by.
      reservedNames: takenThemeNames(),
    });
    if (!out.ok) {
      debug.log(`[theme-package] save ${request.name}: ${out.error}`);
      return out;
    }

    // The blur and veil copies live inside the theme's own folder, so removing it removes them too.
    const dir = path.join(themePackage.themePackDir(userData), out.name);
    const theme = await prepareThemeBlurImages(out.theme, path.join(dir, themePackage.THEME_DERIVED_DIR));
    const stored = themePackage.saveInstalledTheme(userData, out.name, theme) || theme;

    debug.log(`[theme-package] save ${out.name}: ${out.replaced ? 'replaced' : 'created'} (${out.assets} asset(s))`);
    return { ...out, theme: stored, value: userThemes.packValue(out.name) };
  } catch (err) {
    debug.log('[theme-package] save failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

// Every imported theme, for the Theme dropdown and the manage list.
ipcMain.handle('list-installed-themes', async () =>
  themePackage.listInstalledThemes(userData).map((theme) => ({ ...theme, value: userThemes.packValue(theme.name) }))
);

// Remove one, with its assets and its generated copies. The caller is responsible for moving the
// selection off it first; a theme that is gone resolves to the built-in look, not to a blank window.
ipcMain.handle('delete-installed-theme', async (event, name) => {
  const out = themePackage.deleteInstalledTheme(userData, typeof name === 'string' ? name : (name && name.name) || '');
  debug.log('[theme-package] delete ' + String(name) + ': ' + (out.ok ? 'removed' : out.error));
  return out;
});

app.on('will-quit', discardThemePreview);

// The overlay window only exists while a game is running, and it is torn down and rebuilt behind
// this file's back, so it is asked for per send rather than held.
function liveOverlayWindow() {
  const win = getOverlayWindow();
  if (!isOverlayVisible() || !win || win.isDestroyed() || win.webContents.isDestroyed()) return null;
  return win;
}

// Forward a theme change (Settings > General, or the Custom theme editor) to an
// already-open in-game overlay so it recolors without reopening.
ipcMain.on('theme-changed', (event, name) => {
  const overlayWindow = liveOverlayWindow();
  if (!overlayWindow) return;
  try {
    overlayWindow.webContents.send('overlay-theme', currentThemePayload(name));
  } catch (err) {
    debug.log(`[overlay-theme] broadcast failed: ${err.message || err}`);
  }
});

/*
  The same, for a theme being edited but not saved. `theme-changed` names a theme the main process
  can look up; a draft exists only in the editor, so the renderer hands over the payload it was just
  given rather than a name nothing would resolve. Nothing here reads it back or stores it: it is one
  hop to the overlay so the window being designed and the popup over the game agree.
*/
ipcMain.on('theme-preview', (event, payload) => {
  const overlayWindow = liveOverlayWindow();
  if (!overlayWindow) return;
  if (!payload || typeof payload !== 'object' || typeof payload.overlayCss !== 'string') return;
  try {
    overlayWindow.webContents.send('overlay-theme', payload);
  } catch (err) {
    debug.log(`[overlay-theme] preview failed: ${err.message || err}`);
  }
});

// Import a custom notification sound: copy a user-picked audio file into <userData>/sounds and return
// its (possibly de-duplicated) name so the renderer can select it, or why it could not.
ipcMain.handle('import-sound', async () => {
  try {
    const res = await dialog.showOpenDialog({
      title: t('choose-a-notification-sound', 'Choose a notification sound', 'Choisir un son de notification'),
      properties: ['openFile', 'dontAddToRecent'],
      filters: [{ name: 'Audio', extensions: ['wav', 'mp3', 'ogg', 'flac', 'm4a', 'aac'] }],
    });
    if (res.canceled || !res.filePaths || !res.filePaths.length) return { ok: false, canceled: true };
    const src = res.filePaths[0];
    const dir = userSoundsDir();
    fs.mkdirSync(dir, { recursive: true });
    const ext = path.extname(src);
    const stem = path.basename(src, ext);
    let base = stem + ext;
    let dest = path.join(dir, base);
    // Don't clobber a different existing file of the same name - suffix " (n)".
    let i = 1;
    while (fs.existsSync(dest)) {
      try {
        if (fs.realpathSync(dest) === fs.realpathSync(src)) return { ok: true, name: base }; // same file already imported
      } catch {}
      base = `${stem} (${i++})${ext}`;
      dest = path.join(dir, base);
    }
    fs.copyFileSync(src, dest);
    return { ok: true, name: base };
  } catch (err) {
    debug.log('[import-sound] ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

// Only the sounds the user imported, so Settings can offer to delete the one it is on: a bundled
// sound comes back with the app, a user one is the only file a delete would really destroy.
ipcMain.handle('list-user-sounds', async () => {
  try {
    return fs
      .readdirSync(userSoundsDir())
      .filter((name) => notificationSounds.SOUND_EXT_RE.test(name))
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return []; // no sounds folder yet: nothing was ever imported
  }
});

// Delete one imported sound. The name is a bare filename inside <userData>/sounds and nothing else:
// a bundled sound, a path or a traversal must not resolve, or Settings becomes a file deleter.
ipcMain.handle('delete-sound', async (event, name) => {
  const base = typeof name === 'string' ? name : '';
  if (!base || base !== path.basename(base) || !notificationSounds.SOUND_EXT_RE.test(base)) return { ok: false };
  try {
    fs.unlinkSync(path.join(userSoundsDir(), base));
    debug.log('[delete-sound] removed ' + base);
    return { ok: true, name: base };
  } catch (err) {
    debug.log('[delete-sound] ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});
