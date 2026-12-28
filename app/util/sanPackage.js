'use strict';

/*
  Theme packages made for Steam Achievement Notifier that bring cards of their own: an archive (or
  the folder it unpacks to) holding modules, each with `themes/*.san` and `presets/<id>/index.html`
  + `styles.css`, the pictures, fonts and sounds the themes name in a shared folder, and scripts
  that patch SAN. AW Next takes the themes, the cards and the files they use, checked like any
  .san (sanImport.js), and never reads the scripts: the page side they add is layoutView.js.
*/

const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const sanImport = require('./sanImport.js');
const sanTheme = require('./sanTheme.js');
const sanEngine = require('./sanEngine/index.js');
const sanRuntime = require('./sanEngine/runtime.js');
const engine = require('./sanEngine/engine.js');
const packageLayout = require('./sanEngine/packageLayout.js');
const { fontKind, imageKind } = require('./presetSchema.js');
const { safePackagePath, isInside } = require('./presetPackage.js');
const { toCardUnits, withoutFontFaces } = require('./sanEngine/cardCss.js');

const { SAN_LIMITS } = sanImport;
// A theme inside a package is a few kilobytes of JSON; a few pictures at most.
const NESTED_LIMITS = { bytes: 4 * 1024 * 1024, entries: 64 };
const MAX_DEPTH = 8;
const LAYOUT_ENTRY_RE = /(?:^|\/)presets\/([^/]+)\/(index\.html|styles\.css)$/i;
// What may be read at all; anything else is listed and left unread.
const READ_EXT_RE = /\.(?:san|html|css|png|jpe?g|gif|webp|bmp|svg|ttf|otf|woff2?|wav|mp3|ogg|flac|m4a|aac)$/i;
const SCRIPT_EXT_RE = /\.(?:js|mjs|cjs|ps1|psm1|bat|cmd|vbs|wsf|sh|exe|dll|msi|com|scr|lnk|reg|asar)$/i;
const LAYOUT_FILE_PREFIX = 'san-layout-';
const DEFAULT_DIMS = { width: 300, height: 50, offset: 20 };

function fail(error, extra = {}) {
  return { ok: false, error, ...extra };
}

function text(value) {
  return typeof value === 'string' ? value : value == null ? '' : String(value);
}

// ---- reading the archive or the folder ---------------------------------------------------------

/*
  Every entry of a package as { path, size, read }, checked before anything is read: no name that
  leaves the package, no duplicate, every size and the total under SAN's limits. `skipped` lists
  what is never read; `scripts` the programs among them.
*/
function collect(list) {
  const entries = [];
  const skipped = [];
  const scripts = [];
  const seen = new Set();
  let total = 0;
  for (const item of list) {
    const raw = text(item.path).replace(/\\/g, '/');
    const clean = safePackagePath(raw);
    if (!clean || clean !== raw) return fail('unsafe-path', { path: raw });
    if (seen.has(clean.toLowerCase())) return fail('duplicate-entry');
    seen.add(clean.toLowerCase());
    if (item.size > SAN_LIMITS.fileBytes) return fail('asset-too-large', { path: clean });
    total += item.size;
    if (total > SAN_LIMITS.totalBytes) return fail('theme-too-large');
    if (READ_EXT_RE.test(clean)) entries.push({ path: clean, size: item.size, read: item.read });
    else if (SCRIPT_EXT_RE.test(clean)) scripts.push(clean);
    else skipped.push(clean);
  }
  return { ok: true, entries, skipped, scripts };
}

function zipList(file) {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return fail('unreadable-theme');
  }
  if (!stat.isFile()) return fail('unreadable-theme');
  if (stat.size > SAN_LIMITS.packageBytes) return fail('theme-too-large');
  let entries;
  try {
    entries = new AdmZip(file).getEntries();
  } catch (err) {
    return fail(/duplicate entry/i.test(err.message || '') ? 'duplicate-entry' : 'unreadable-theme');
  }
  if (entries.length > SAN_LIMITS.entries) return fail('too-many-files');
  const list = entries.filter((entry) => !entry.isDirectory).map((entry) => ({ path: entry.entryName, size: entry.header.size, read: () => sanImport.entryData(entry) }));
  return collect(list);
}

// A folder the user picked, walked without following links and only as deep as a package goes.
function folderList(root) {
  const list = [];
  let count = 0;
  let tooMany = false;
  const walk = (dir, rel, depth) => {
    if (depth > MAX_DEPTH || tooMany) return;
    let names;
    try {
      names = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of names) {
      const full = path.join(dir, entry.name);
      if (!isInside(root, full) || entry.isSymbolicLink()) continue;
      const relPath = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(full, relPath, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      if ((count += 1) > SAN_LIMITS.entries) {
        tooMany = true;
        return;
      }
      let size = 0;
      try {
        size = fs.statSync(full).size;
      } catch {
        continue;
      }
      list.push({ path: relPath, size, read: () => fs.readFileSync(full) });
    }
  };
  walk(root, '', 0);
  if (tooMany) return fail('too-many-files');
  return collect(list);
}

// A .san inside the package: its usertheme.json, and any picture, font or sound under assets/.
function readNestedSan(entry) {
  if (entry.size > NESTED_LIMITS.bytes) return fail('theme-too-large');
  let inner;
  try {
    inner = new AdmZip(entry.read()).getEntries();
  } catch {
    return fail('unreadable-theme');
  }
  if (inner.length > NESTED_LIMITS.entries) return fail('too-many-files');
  let manifest = null;
  const files = [];
  let total = 0;
  for (const one of inner) {
    if (one.isDirectory) continue;
    const raw = text(one.entryName).replace(/\\/g, '/');
    total += one.header.size;
    if (one.header.size > SAN_LIMITS.fileBytes || total > NESTED_LIMITS.bytes * 4) return fail('theme-too-large');
    if (raw === 'usertheme.json') {
      if (one.header.size > SAN_LIMITS.manifestBytes) return fail('invalid-theme');
      manifest = one;
      continue;
    }
    const clean = safePackagePath(raw);
    const name = clean ? clean.slice(clean.lastIndexOf('/') + 1) : '';
    if (clean && clean.startsWith('assets/') && sanImport.isCarriedFile(name)) files.push({ name, size: one.header.size, read: () => sanImport.entryData(one) });
  }
  if (!manifest) return fail('missing-theme-manifest');
  let parsed;
  try {
    parsed = sanImport.parseUserTheme(sanImport.entryData(manifest).toString('utf8'));
  } catch (err) {
    return fail(err.message);
  }
  return parsed.ok ? { ok: true, theme: parsed.theme, files } : parsed;
}

// ---- what a package holds ----------------------------------------------------------------------

function typeOf(theme, file) {
  const fromFolder = sanImport.SAN_TYPE_SUFFIX.exec(text(theme.userthemedir));
  if (fromFolder) return fromFolder[1];
  const fromName = /_(main|semi|rare|plat)\.san$/i.exec(file);
  return fromName ? fromName[1].toLowerCase() : 'main';
}

function presetIdOf(customisation) {
  return text(customisation && customisation.preset).trim().toLowerCase();
}

/*
  The package read into its parts: themes grouped by module and label (one AW Next preset each,
  its states from the files' type suffixes), the cards by id, and every picture, font and sound by
  lower-case name, each with where it lies. `only` keeps the module a picked card file sits in.
*/
function parsePackage(listed, { only = '' } = {}) {
  const files = new Map();
  const folders = new Map();
  const layouts = new Map();
  const groups = new Map();
  const refused = [];
  const sans = [];
  const keep = (map, key, record) => map.set(key, [...(map.get(key) || []), record]);
  for (const entry of listed.entries) {
    const parts = entry.path.split('/');
    const name = parts[parts.length - 1];
    const layout = LAYOUT_ENTRY_RE.exec(entry.path);
    if (layout) {
      const id = layout[1].toLowerCase();
      const module = parts.length > 3 ? parts[parts.length - 4] : '';
      const key = `${module}\n${id}`;
      if (!layouts.has(key)) layouts.set(key, { id, module });
      layouts.get(key)[layout[2].toLowerCase() === 'index.html' ? 'html' : 'css'] = entry;
      continue;
    }
    if (/\.san$/i.test(name)) {
      sans.push(entry);
      continue;
    }
    if (!sanImport.isCarriedFile(name)) continue;
    const record = { name, path: entry.path, size: entry.size, read: entry.read };
    keep(files, name.toLowerCase(), record);
    if (parts.length > 1 && sanTheme.assetAccepts('sound', name)) keep(folders, parts[parts.length - 2].toLowerCase(), record);
  }
  for (const entry of sans) {
    const parts = entry.path.split('/');
    const module = parts.length > 2 ? parts[parts.length - 3] : parts.length > 1 ? parts[0] : '';
    if (only && module.toLowerCase() !== only.toLowerCase()) continue;
    const nested = readNestedSan(entry);
    if (!nested.ok) {
      refused.push({ name: entry.path, code: nested.error });
      continue;
    }
    for (const record of nested.files) keep(files, record.name.toLowerCase(), { ...record, path: `${entry.path}/${record.name}` });
    const label = text(nested.theme.label).trim().slice(0, 80) || parts[parts.length - 1].replace(/_(main|semi|rare|plat)\.san$/i, '');
    const id = `${module}/${label}`;
    if (!groups.has(id)) groups.set(id, { id, module, label, root: parts.slice(0, -2).join('/'), themes: {}, sources: {}, version: text(nested.theme.version) });
    const group = groups.get(id);
    const type = typeOf(nested.theme, parts[parts.length - 1]);
    if (group.themes[type]) continue;
    group.themes[type] = nested.theme;
    group.sources[type] = entry.path;
  }
  return { files, folders, layouts, groups, refused, scripts: listed.scripts, skipped: listed.skipped };
}

const isUnder = (record, folder) => record.path.startsWith(`${folder}/`);

// The file a group means by a name: what its state's own .san holds, else its other states, else its
// module's shared files, else any file of that name.
function fileOf(parsed, group, name, type) {
  const found = parsed.files.get(name.toLowerCase()) || [];
  const homes = [group.sources[type], ...Object.values(group.sources), group.root].filter(Boolean);
  for (const home of homes) {
    const own = found.find((record) => isUnder(record, home));
    if (own) return own;
  }
  return found[0] || null;
}

function soundFolderOf(parsed, group, name) {
  const found = parsed.folders.get(name.toLowerCase()) || [];
  const own = group.root ? found.filter((record) => isUnder(record, group.root)) : [];
  return own.length ? own : found;
}

// The card files for an id: the module's own first, else any module's.
function layoutFor(parsed, module, id) {
  const own = parsed.layouts.get(`${module}\n${id}`);
  if (own && own.html && own.css) return own;
  for (const entry of parsed.layouts.values()) if (entry.id === id && entry.html && entry.css) return entry;
  return null;
}

function cardsOf(group) {
  const ids = new Set();
  for (const theme of Object.values(group.themes)) {
    const id = presetIdOf(theme.customisation);
    if (packageLayout.LAYOUT_ID_RE.test(id)) ids.add(id);
  }
  return [...ids];
}

function describe(parsed, group) {
  const cards = cardsOf(group);
  return {
    id: group.id,
    module: group.module,
    label: group.label,
    types: engine.TYPES.filter((type) => group.themes[type]),
    cards,
    brought: cards.filter((id) => layoutFor(parsed, group.module, id)),
  };
}

function readSource(file) {
  if (path.basename(file).toLowerCase() === 'index.html') {
    // A card's own index.html in an unpacked package: the package is a few folders up.
    const presetDir = path.dirname(path.resolve(file));
    const moduleDir = path.dirname(path.dirname(presetDir));
    if (path.basename(path.dirname(presetDir)).toLowerCase() !== 'presets') return fail('not-a-package');
    const listed = folderList(path.dirname(moduleDir));
    if (listed.ok) return { ok: true, listed, only: path.basename(moduleDir) };
    // Cards at the top of the package: the folder above is the user's own, and may hold anything.
    const alone = folderList(moduleDir);
    return alone.ok ? { ok: true, listed: alone, only: '' } : listed;
  }
  const listed = zipList(file);
  return listed.ok ? { ok: true, listed, only: '' } : listed;
}

/*
  True when a file is such a package rather than one .san: an archive with no usertheme.json at its
  top but themes or cards inside, or a card's index.html.
*/
function isLayoutPackage(file) {
  if (path.basename(text(file)).toLowerCase() === 'index.html') return true;
  try {
    const names = new AdmZip(file).getEntries().map((entry) => text(entry.entryName).replace(/\\/g, '/'));
    if (names.includes('usertheme.json')) return false;
    return names.some((name) => /\.san$/i.test(name) || LAYOUT_ENTRY_RE.test(name));
  } catch {
    return false;
  }
}

// What the picker shows: one entry per theme the package holds, and what it leaves unread.
function listPackage(file) {
  const source = readSource(file);
  if (!source.ok) return source;
  const parsed = parsePackage(source.listed, { only: source.only });
  const groups = [...parsed.groups.values()].map((group) => describe(parsed, group));
  if (!groups.length) return fail('no-theme-in-package', { scripts: parsed.scripts.length });
  return { ok: true, groups, scripts: parsed.scripts.length, skipped: parsed.skipped.length, refused: parsed.refused };
}

// ---- installing ----------------------------------------------------------------------------------

/*
  A picture or font a card's stylesheet names, checked by its bytes and stored under a name of its
  own in the preset. Answers the stored name, or '' when it is missing or not what it claims.
*/
function cardFileStore(find, report) {
  const stored = new Map();
  const files = [];
  // Letters a file name or a checked url() cannot keep become "_", so two names can end up alike.
  const freeName = (name) => {
    const ext = path.extname(name);
    let free = name;
    for (let i = 2; files.some((file) => file.name.toLowerCase() === free.toLowerCase()); i += 1) free = `${name.slice(0, -ext.length)}-${i}${ext}`;
    return free;
  };
  const fileFor = (base, kind) => {
    const key = `${kind}:${base.toLowerCase()}`;
    if (stored.has(key)) return stored.get(key);
    const record = find(base);
    let name = '';
    if (record && record.size <= SAN_LIMITS.fileBytes && sanTheme.assetAccepts(kind, record.name)) {
      const data = record.read();
      const ext = sanTheme.extensionOf(record.name);
      const valid = kind === 'font' ? Boolean(fontKind(data)) : ext === '.svg' ? sanTheme.isSafeSvg(data) : imageMatches(imageKind(data), ext);
      if (valid) {
        name = freeName(`${LAYOUT_FILE_PREFIX}${sanImport.safeFileName(record.name).replace(/[()]/g, '_')}`);
        files.push({ name, data });
      } else report.push({ name: record.name, code: 'asset-rejected' });
    }
    stored.set(key, name);
    return name;
  };
  return { fileFor, files };
}

function imageMatches(kind, ext) {
  if (!kind) return false;
  return kind === 'jpeg' ? ext === '.jpg' || ext === '.jpeg' : `.${kind}` === ext;
}

// The Xbox Series X adapter's laurels: the package's own when they are GIFs, else AW Next's copies.
function laurels(find, files) {
  const pick = (packageName, bundledName, key) => {
    const record = find(packageName);
    let data = record && record.size <= sanRuntime.LIMITS.assetBytes ? record.read() : null;
    if (!data || imageKind(data) !== 'gif') data = sanRuntime.bundledRecord(bundledName).read();
    const name = `${LAYOUT_FILE_PREFIX}${key}.gif`;
    files.push({ name, data });
    return `assets/${name}`;
  };
  return { rareLaurel: pick('xbox_laurel_rare.gif', 'xbox_laurel_rare.gif', 'rare-laurel'), platinumLaurel: pick('xbox_laurel_mythic.gif', 'xbox_laurel_mythic.gif', 'platinum-laurel') };
}

/*
  The cards a group brings as preset files and the theme's `sanLayouts` block, or null. Each card
  is rebuilt and checked (packageLayout.js); one refused is reported and SAN's card of that name,
  or its default one, draws instead.
*/
function cardsToInstall(parsed, group, skip, report) {
  const find = (name) => fileOf(parsed, group, name);
  const store = cardFileStore(find, report);
  const block = {};
  const files = [];
  for (const id of cardsOf(group)) {
    const entry = id === skip ? null : layoutFor(parsed, group.module, id);
    if (!entry) continue;
    const html = packageLayout.cleanLayoutHtml(entry.html.read().toString('utf8'));
    const adapted = packageLayout.adaptPackageCss(entry.css.read().toString('utf8'), store.fileFor);
    const css = adapted.css && packageLayout.layoutCss(adapted.css, (name) => adapted.files.includes(name));
    if (!html || !css) {
      report.push({ name: `${id}/${html ? 'styles.css' : 'index.html'}`, code: 'asset-rejected' });
      continue;
    }
    const htmlName = `${LAYOUT_FILE_PREFIX}${id}.html`;
    const cssName = `${LAYOUT_FILE_PREFIX}${id}.css`;
    files.push({ name: htmlName, data: Buffer.from(html.html, 'utf8') }, { name: cssName, data: Buffer.from(adapted.css, 'utf8') });
    const xbox = id === sanRuntime.XBOX_PRESET;
    const dims = xbox ? sanRuntime.XBOX_DIMENSIONS : html.dims || DEFAULT_DIMS;
    block[id] = { html: `assets/${htmlName}`, styles: `assets/${cssName}`, width: dims.width, height: dims.height, offset: dims.offset };
    if (xbox) Object.assign(block[id], { adapter: sanRuntime.XBOX_ADAPTER, paintPadding: sanRuntime.XBOX_PAINT_PADDING, assets: laurels(find, files) });
  }
  if (!Object.keys(block).length) return null;
  const needed = new Set(files.map((file) => file.name));
  return { block, files: [...files, ...store.files.filter((file) => !needed.has(file.name))] };
}

function installGroup(parsed, group, opts) {
  const main = group.themes.main || Object.values(group.themes)[0];
  const lookupFile = (value, kind, type) => {
    const base = sanTheme.baseName(value);
    return fileOf(parsed, group, base, type) || (opts.sanImagesDir && base ? sanImport.diskRecord(path.join(opts.sanImagesDir, base)) : null);
  };
  const lookupFolder = (value) => soundFolderOf(parsed, group, sanTheme.baseName(value));
  // The original Xbox Series X theme keeps the runtime AW Next already has for it.
  const inspected = sanRuntime.inspect({ theme: main, manifest: null, files: new Map(), lookupFile });
  const runtime = inspected.status === 'ready' ? inspected : null;
  const refused = [];
  const layouts = cardsToInstall(parsed, group, runtime ? runtime.runtime.preset : '', refused);
  const themes = {};
  for (const [type, theme] of Object.entries(group.themes)) themes[type] = theme.customisation;
  const out = sanImport.installPreset({
    name: group.label,
    themes,
    settings: sanImport.SAN_DEFAULT_SETTINGS,
    origin: { name: group.label, version: group.version, module: group.module },
    lookupFile,
    lookupFolder,
    rejected: refused,
    runtime,
    layouts,
    presetsDir: opts.presetsDir,
    soundsDir: opts.soundsDir,
    appVersion: opts.appVersion,
    duplicate: 'auto',
    reservedNames: opts.reservedNames || [],
    takenNames: opts.takenNames || [],
  });
  if (out.ok) out.report.brought = Object.keys((layouts && layouts.block) || {});
  return out;
}

/*
  Installs the themes picked (`groups`: ids from listPackage) as one preset each. A re-import
  refreshes what an earlier one made, as importing SAN's settings does; one failing does not stop
  the others.
*/
function installPackage({ file, groups = [], presetsDir, soundsDir, appVersion = '', reservedNames = [], takenNames = [], sanImagesDir = sanImport.findSanImages() }) {
  const source = readSource(file);
  if (!source.ok) return source;
  const parsed = parsePackage(source.listed, { only: source.only });
  const wanted = new Set((Array.isArray(groups) ? groups : []).map(text));
  const picked = [...parsed.groups.values()].filter((group) => wanted.has(group.id));
  if (!picked.length) return fail('nothing-to-import');
  const installed = [];
  const failed = [];
  for (const group of picked) {
    let out;
    try {
      out = installGroup(parsed, group, { presetsDir, soundsDir, appVersion, reservedNames, takenNames, sanImagesDir });
    } catch (err) {
      out = fail(String(err.message || err));
    }
    if (out.ok) installed.push(out);
    else failed.push({ name: group.label, error: out.error });
  }
  return { ok: installed.length > 0, installed, failed, scripts: parsed.scripts.length, error: installed.length ? '' : failed[0].error };
}

/*
  The card a theme names when an earlier package import brought it: the newest preset holding that
  card lends its files. `lookupFile` also finds the pictures that preset kept, since a theme alone
  from such a package carries none of its own. null when no preset has the card.
*/
function borrowedLayout(presetsDir, id) {
  if (!packageLayout.LAYOUT_ID_RE.test(text(id)) || !presetsDir) return null;
  let names = [];
  try {
    names = fs.readdirSync(presetsDir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'));
  } catch {
    return null;
  }
  const candidates = [];
  for (const entry of names.slice(0, 500)) {
    const dir = path.join(presetsDir, entry.name);
    let theme = null;
    try {
      theme = sanEngine.readEmbeddedTheme(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'));
    } catch {}
    const layouts = theme && packageLayout.cleanLayouts(theme.sanLayouts, (file) => fs.existsSync(path.join(dir, 'assets', file)));
    if (layouts && layouts[id]) candidates.push({ dir, entry: layouts[id], time: fs.statSync(dir).mtimeMs });
  }
  if (!candidates.length) return null;
  const { dir, entry } = candidates.sort((a, b) => b.time - a.time)[0];
  const assets = path.join(dir, 'assets');
  const own = [entry.html, entry.styles, ...Object.values(entry.assets || {})].map((value) => value.slice('assets/'.length));
  const css = fs.readFileSync(path.join(assets, own[1]), 'utf8');
  for (const match of css.matchAll(/url\("assets\/([^"]+)"\)/g)) own.push(match[1]);
  const files = [...new Set(own)].filter((name) => fs.existsSync(path.join(assets, name))).map((name) => ({ name, data: fs.readFileSync(path.join(assets, name)) }));
  const lookupFile = (value) => {
    const base = sanImport.safeFileName(sanTheme.baseName(value) || 'x');
    const full = path.join(assets, base);
    return isInside(assets, full) ? sanImport.diskRecord(full) : null;
  };
  return { layouts: { block: { [id]: entry }, files }, lookupFile, from: path.basename(dir) };
}

// ---- SAN's custom files --------------------------------------------------------------------------

const CUSTOM_FILES_LIMIT = 500;
const CARD_FILE_BYTES = 1024 * 1024;

function cardRecord(file) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > CARD_FILE_BYTES) return null;
    return { name: path.basename(file), size: stat.size, read: () => fs.readFileSync(file) };
  } catch {
    return null;
  }
}

// The pictures and fonts a custom card may name, by lower-case basename as in a package.
function customFilesAssets(customFilesDir) {
  const files = new Map();
  for (const folder of ['img', 'fonts']) {
    let names = [];
    try {
      names = fs.readdirSync(path.join(customFilesDir, folder));
    } catch {
      continue;
    }
    for (const name of names.slice(0, CUSTOM_FILES_LIMIT)) {
      const record = sanImport.diskRecord(path.join(customFilesDir, folder, name));
      if (record && !files.has(name.toLowerCase())) files.set(name.toLowerCase(), [record]);
    }
  }
  return files;
}

// A card as SAN ships it, so the copy SAN makes of its own cards does not replace AW Next's.
function sameAsStock(id, css, html) {
  const flat = (value) => value.replace(/\s+/g, ' ').trim();
  const cssKey = (value) => flat(toCardUnits(withoutFontFaces(value.replace(/\/\*[\s\S]*?\*\//g, ''))).replace(/url\([^)]*\)/g, 'url()'));
  const htmlKey = (value) => flat(value.replace(/\s+src="[^"]*"/g, ''));
  try {
    const own = (ext) => fs.readFileSync(path.join(__dirname, 'sanEngine', 'layouts', `${id}.${ext}`), 'utf8');
    return cssKey(own('css')) === cssKey(css) && htmlKey(own('html')) === htmlKey(html);
  } catch {
    return false;
  }
}

/*
  The cards SAN draws from its custom files (customfiles/notify/presets/<id>) when they are on,
  which is where a theme pack's patcher puts its own: built like a package's cards, or null. A card
  left as SAN ships it stays AW Next's own.
*/
function customFilesLayouts(customFilesDir, ids, report = []) {
  if (!customFilesDir) return null;
  const layouts = new Map();
  for (const id of new Set(ids.map((value) => text(value).trim().toLowerCase()))) {
    if (!packageLayout.LAYOUT_ID_RE.test(id)) continue;
    const dir = path.join(customFilesDir, 'notify', 'presets', id);
    const html = cardRecord(path.join(dir, 'index.html'));
    const css = cardRecord(path.join(dir, 'styles.css'));
    if (!html || !css || sameAsStock(id, css.read().toString('utf8'), html.read().toString('utf8'))) continue;
    layouts.set(`\n${id}`, { id, module: '', html, css });
  }
  if (!layouts.size) return null;
  const parsed = { files: customFilesAssets(customFilesDir), layouts };
  const themes = Object.fromEntries([...layouts.values()].map((entry) => [entry.id, { customisation: { preset: entry.id } }]));
  return cardsToInstall(parsed, { module: '', themes, sources: {} }, '', report);
}

module.exports = {
  NESTED_LIMITS,
  customFilesLayouts,
  isLayoutPackage,
  listPackage,
  installPackage,
  borrowedLayout,
  parsePackage,
  collect,
};
