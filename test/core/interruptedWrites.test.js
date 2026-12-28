'use strict';

// A full disk or a crash in the middle of a write left half a file: the theme, the preset or the
// picture was lost. The new content has to land whole or leave the old one alone.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Module = require('node:module');
const { mainProcessSource } = require('../helpers/mainProcessSource');
const { makeTempDir } = require('../helpers/tempDir');

const app = path.join(__dirname, '..', '..', 'app');
const util = (name) => require(path.join(app, 'util', name));

function whileDiskFull(t, change) {
  const realWrite = fs.writeFileSync;
  const full = t.mock.method(fs, 'writeFileSync', (target, data, ...rest) => {
    realWrite(target, data.slice(0, 5), ...rest);
    throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' });
  });
  try {
    change();
  } catch (err) {
    assert.match(String(err.message), /ENOSPC/);
  } finally {
    full.mock.restore();
  }
}

function put(root, rel, content) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

test('the custom theme keeps its last saved state', (t) => {
  const themeLayers = util('themeLayers.js');
  const root = makeTempDir('aw-interrupted-');
  const theme = themeLayers.defaultCustomTheme();
  theme.bg.color = '#101820';
  themeLayers.saveCustomTheme(root, theme, 'Mine');

  whileDiskFull(t, () => themeLayers.saveCustomTheme(root, themeLayers.defaultCustomTheme(), 'Other'));

  assert.equal(themeLayers.loadCustomTheme(root).bg.color, '#101820');
  assert.equal(themeLayers.loadCustomThemeName(root), 'Mine');
});

test('an imported theme stays installed', (t) => {
  const themePackage = util('themePackage.js');
  const root = makeTempDir('aw-interrupted-');
  const theme = util('themeLayers.js').defaultCustomTheme();
  assert.equal(themePackage.saveThemeAs({ userDataPath: root, name: 'Aurora', theme, appVersion: '3.0.0' }).ok, true);

  whileDiskFull(t, () => themePackage.saveInstalledTheme(root, 'Aurora', theme));

  assert.deepEqual(themePackage.listInstalledThemes(root).map((entry) => entry.name), ['Aurora']);
});

test('the avatar stays the one chosen before', (t) => {
  const root = makeTempDir('aw-interrupted-');
  const realLoad = Module._load;
  Module._load = function (request, ...rest) {
    return request === 'electron' ? { ipcRenderer: { sendSync: () => root } } : realLoad.call(this, request, ...rest);
  };
  delete require.cache[path.join(app, 'util', 'avatarStore.js')];
  const avatarStore = util('avatarStore.js');
  Module._load = realLoad;
  delete require.cache[path.join(app, 'util', 'avatarStore.js')];
  avatarStore.setAvatar('data:image/png;base64,AAAA');

  whileDiskFull(t, () => avatarStore.setAvatar('data:image/png;base64,BBBB'));

  assert.equal(avatarStore.getAvatar(), 'data:image/png;base64,AAAA');
});

test('the list of emulator restore points is still readable', (t) => {
  const root = makeTempDir('aw-interrupted-');
  put(root, 'backups/gbe/Game A/backup.json', '{}');
  const index = put(root, 'cfg/gbe-backups.db', JSON.stringify([{ appid: '1', backupDir: path.join(root, 'old', 'Game A') }]));

  whileDiskFull(t, () => util('migrateUserData.js').retargetBackupIndex(root, { log() {} }));

  assert.equal(JSON.parse(fs.readFileSync(index, 'utf8')).length, 1);
});

test('a cover picked again after a failed copy is the whole picture', (t) => {
  const root = makeTempDir('aw-interrupted-');
  const picture = put(root, 'picked.png', 'a whole picture');
  const store = util('imageOverrideStore.js').createImageOverrideStore({ fileName: 'covers.db', folder: 'covers' });
  store.setStoreFile(path.join(root, 'cfg', 'covers.db'));

  whileDiskFull(t, () => store.persist('10', picture, root));
  store.persist('10', picture, root);

  const copies = fs.readdirSync(path.join(root, 'covers')).map((name) => fs.readFileSync(path.join(root, 'covers', name), 'utf8'));
  assert.deepEqual(copies, ['a whole picture']);
});

test('a game logo cut while the disk is full is cut again, whole', (t) => {
  const root = makeTempDir('aw-interrupted-');
  // Enough of a PNG for its size to be read: 200x400.
  const header = Buffer.alloc(33);
  Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(header);
  header.writeUInt32BE(200, 16);
  header.writeUInt32BE(400, 20);
  const poster = put(root, 'poster.png', header);
  const image = { isEmpty: () => false, crop: () => image, resize: () => image, toPNG: () => Buffer.from('a whole square') };
  const cut = () => util('squareLogo.js').makeSquareLogo(poster, '10', { userDataRoot: root, nativeImage: { createFromPath: () => image } });

  whileDiskFull(t, () => assert.equal(cut(), null));

  assert.equal(fs.readFileSync(cut(), 'utf8'), 'a whole square');
});

test('a package exported over an earlier one is whole, or the earlier one stays', (t) => {
  const { exportPreset, readPackage } = util('presetPackage.js');
  const { exportTheme, readThemePackage } = util('themePackage.js');
  const root = makeTempDir('aw-interrupted-');
  put(root, 'Mine/index.html', '<html lang="en"></html>');
  const preset = path.join(root, 'mine.awpreset');
  const theme = path.join(root, 'mine.awtheme');
  const exports = [
    () => exportPreset({ presetDir: path.join(root, 'Mine'), name: 'Mine', destination: preset }),
    () => exportTheme({ theme: util('themeLayers.js').defaultCustomTheme(), name: 'Mine', destination: theme }),
  ];
  for (const run of exports) assert.equal(run().ok, true);

  // adm-zip wrote through writeSync and never looked at how much of it had gone in.
  const realWriteSync = fs.writeSync;
  const short = t.mock.method(fs, 'writeSync', (fd, data) => realWriteSync(fd, data, 0, 5, 0));
  whileDiskFull(t, () => {
    for (const run of exports) assert.equal(run().ok, false, 'a failed export is said to have worked');
  });
  short.mock.restore();

  assert.equal(readPackage(preset).ok, true);
  assert.equal(readThemePackage(theme).ok, true);
  assert.deepEqual(fs.readdirSync(root).sort(), ['Mine', 'mine.awpreset', 'mine.awtheme']);
});

test('a sound cut short by a full disk is not left for the next import', (t) => {
  const { installSideFile } = util('presetPackage.js');
  const root = makeTempDir('aw-interrupted-');

  whileDiskFull(t, () => installSideFile(root, 'chime.wav', Buffer.from('a whole sound')));

  assert.deepEqual(fs.readdirSync(root), []);
  assert.equal(installSideFile(root, 'chime.wav', Buffer.from('a whole sound')).name, 'chime.wav');
});

// The main process does not load outside Electron: the functions are lifted out and run here.
function lift(names, context) {
  const source = mainProcessSource();
  const code = names.map((name) => {
    const start = source.indexOf(`function ${name}(`);
    assert.ok(start >= 0, `${name} not found`);
    return source.slice(start, source.indexOf('\n}\n', start) + 2);
  });
  const { writeFileAtomicSync, readFileRetrySync } = util('replaceFile.js');
  const sandbox = vm.createContext({ fs, path, JSON, Object, debug: { log() {} }, writeFileAtomicSync, readFileRetrySync, ...context });
  vm.runInContext(code.join('\n'), sandbox);
  return sandbox;
}

function presetWriter(root) {
  return lift(['stalePresetAssets', 'filesNoLongerNamed', 'writeCustomPreset', 'staleLayerAssets', 'writeLayeredPreset'], {
    usersPresetsDir: () => root,
    customPresetNumbers: (values) => values,
    unlinkForce: util('replaceFile.js').unlinkForce,
    presetLayer: {
      LAYER_FILE: 'layer.json',
      normalizeLayer: (request) => request,
      layerAssets: (layer) => ({ fontFile: '', logoImage: layer.options.logoImage, canvasImages: [], canvasFonts: [] }),
      layerOptions: (layer) => layer.options,
    },
    layerBaseFolder: () => root,
    presetAssets: { canvasFiles: () => [], canvasFonts: () => [] },
    PRESET_OPTIONS_FILE: 'preset.json',
    copyPresetImage() {},
    copyPresetAsset() {},
    userPresetFontsDir: () => root,
    userPresetImagesDir: () => root,
    buildCustomPresetHtml: () => '<html lang="en"></html>',
    buildCustomPresetCss: () => 'body { color: red }',
    invalidateNotificationPresetFolders() {},
  });
}

test('a save the disk refuses leaves a preset its pictures', (t) => {
  const root = makeTempDir('aw-interrupted-');
  const main = presetWriter(root);
  main.writeCustomPreset('Mine', { bgImage: 'forest.png' });
  main.writeLayeredPreset('Layered', { base: 'Xbox', options: { logoImage: 'me.png' } });
  const pictures = [put(root, 'Mine/forest.png', 'picture'), put(root, 'Layered/me.png', 'logo')];

  whileDiskFull(t, () => main.writeCustomPreset('Mine', { bgImage: 'lake.png' }));
  whileDiskFull(t, () => main.writeLayeredPreset('Layered', { base: 'Xbox', options: { logoImage: '' } }));
  for (const picture of pictures) assert.ok(fs.existsSync(picture), `${path.basename(picture)} is gone`);

  main.writeCustomPreset('Mine', { bgImage: 'lake.png' });
  main.writeLayeredPreset('Layered', { base: 'Xbox', options: { logoImage: '' } });
  for (const picture of pictures) assert.ok(!fs.existsSync(picture), `${path.basename(picture)} stays with the preset`);
});

test('a first save the disk stops half way can still be saved again or deleted', (t) => {
  const root = makeTempDir('aw-interrupted-');
  const main = presetWriter(root);
  const realWrite = fs.writeFileSync;
  const full = t.mock.method(fs, 'writeFileSync', (target, ...rest) => {
    if (String(target).includes('style.css')) throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' });
    realWrite(target, ...rest);
  });

  assert.throws(() => main.writeCustomPreset('Mine', { color: 'red' }), /ENOSPC/);
  full.mock.restore();

  // Without this file the app takes it for a hand-made preset: listed, but neither saved over nor deleted.
  assert.ok(fs.existsSync(path.join(root, 'Mine', 'preset.json')));
});

test('a preset saved again keeps its design', (t) => {
  const root = makeTempDir('aw-interrupted-');
  const main = presetWriter(root);
  main.writeCustomPreset('Mine', { color: 'red' });

  whileDiskFull(t, () => main.writeCustomPreset('Mine', { color: 'blue' }));

  assert.equal(fs.readFileSync(path.join(root, 'Mine', 'index.html'), 'utf8'), '<html lang="en"></html>');
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'Mine', 'preset.json'), 'utf8')).color, 'red');
});

test('moving a notification keeps the places saved for the other presets', (t) => {
  const root = makeTempDir('aw-interrupted-');
  const main = lift(['overlayBoundsFile', 'readOverlayBounds', 'writeOverlayBounds'], { userData: root });
  main.writeOverlayBounds({ presets: { Mine: { x: 0.5, y: 0.5 } } });

  whileDiskFull(t, () => main.writeOverlayBounds({ inGame: { x: 1 } }));

  assert.equal(main.readOverlayBounds().presets.Mine.x, 0.5);
});

test('the icon of an executable extracted while the disk is full is extracted again, whole', (t) => {
  const root = makeTempDir('aw-interrupted-');
  const exe = put(root, 'Game.exe', 'MZ');
  const main = lift(['fetchExecutableIcon'], {
    userData: root,
    EXECUTABLE_ICON_NAME: 'executable-icon.png',
    dataLayout: util('dataLayout.js'),
    require: (id) => (id.endsWith('exeIcon.js') ? { extractIcon: () => ({ format: 'png', data: Buffer.from('a whole icon'), width: 256, height: 256 }) } : util(path.basename(id))),
  });

  whileDiskFull(t, () => assert.equal(main.fetchExecutableIcon(exe, '10'), null));

  assert.equal(fs.readFileSync(main.fetchExecutableIcon(exe, '10').path, 'utf8'), 'a whole icon');
});
