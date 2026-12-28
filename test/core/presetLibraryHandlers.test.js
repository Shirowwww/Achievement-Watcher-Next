'use strict';

/*
  The preset designer's channels (electron/presetLibrary.js), run on a real folder: what each one
  writes, refuses and leaves alone.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { makeTempDir } = require('../helpers/tempDir');

const appDir = path.join(__dirname, '..', '..', 'app');
const customPreset = require(path.join(appDir, 'util', 'customPreset.js'));
const presetLayer = require(path.join(appDir, 'util', 'presetLayer.js'));
const gamePreset = require(path.join(appDir, 'util', 'gamePreset.js'));
const { PREVIEW_PRESET_NAME } = require(path.join(appDir, 'util', 'notificationPreset.js'));
const BUNDLED = [path.join(appDir, 'presets', 'Default Presets'), path.join(appDir, 'presets', 'Users Presets')];

const handlers = new Map();
const load = Module._load;
Module._load = function withFakeElectron(request, ...rest) {
  if (request === 'electron') return { app: { getPath: () => '', on() {} }, dialog: {}, ipcMain: { handle: (channel, fn) => handlers.set(channel, fn), on() {} } };
  return load.call(this, request, ...rest);
};
const library = require(path.join(appDir, 'electron', 'presetLibrary.js'));
Module._load = load;

const ask = (channel, arg) => handlers.get(channel)({}, arg);

function profile() {
  const userData = makeTempDir('aw-preset-handlers-');
  const users = customPreset.generatedPresetsDir(userData);
  fs.mkdirSync(users, { recursive: true });
  gamePreset.setUserDataPath(userData);
  const moved = [];
  let folders = null;
  const refresh = () => {
    folders = new Map();
    for (const root of [users, ...BUNDLED]) {
      for (const name of fs.readdirSync(root)) if (!folders.has(name) && fs.existsSync(path.join(root, name, 'index.html'))) folders.set(name, path.join(root, name));
    }
    return folders;
  };
  const index = () => folders || refresh();
  library.register({
    userData,
    debug: { log() {} },
    t: (key) => key,
    getConfig: () => ({}),
    getOverlayWindow: () => null,
    isOverlayVisible: () => false,
    currentThemePayload: () => ({}),
    usersPresetsDir: () => users,
    bundledPresetRoots: () => BUNDLED,
    userSoundsDir: () => path.join(userData, 'sounds'),
    notificationPresetIndex: index,
    refreshNotificationPresetFolders: refresh,
    findNotificationPresetFolder: (name) => index().get(name) || null,
    invalidateNotificationPresetFolders: () => (folders = null),
    layerBaseFolder: (name) => presetLayer.layerBaseFolder(users, BUNDLED[0], name),
    getPresetDimensions: () => ({ width: 300, height: 90 }),
    movePresetAnchor: (...args) => moved.push(args),
    resolveSquareGameLogo: async () => null,
  });
  const exists = (...parts) => fs.existsSync(path.join(users, ...parts));
  return { userData, users, moved, exists };
}

test('a design is saved with its picture, listed, reopened and written over', async () => {
  const { userData, users, exists } = profile();
  const images = path.join(userData, 'presets', 'images');
  fs.mkdirSync(images, { recursive: true });
  fs.writeFileSync(path.join(images, 'forest.png'), 'a picture');
  assert.deepEqual(await ask('create-custom-preset', { name: 'Mine', bgImage: 'forest.png' }), { ok: true, name: 'Mine', replaced: false });
  assert.ok(['aw-preset.json', 'index.html', 'style.css', 'forest.png'].every((file) => exists('Mine', file)));
  assert.ok((await ask('list-presets')).includes('Mine'));
  assert.deepEqual(await ask('list-custom-presets'), [{ name: 'Mine', editable: true, layered: false }]);
  const read = await ask('read-custom-preset', 'Mine');
  assert.deepEqual([read.name, read.editable, read.bgImage], ['Mine', true, 'forest.png']);
  assert.deepEqual(await ask('create-custom-preset', { name: 'Mine' }), { ok: true, name: 'Mine', replaced: true });
  assert.equal(exists('Mine', 'forest.png'), false, 'a picture no longer named goes');
  assert.ok(fs.existsSync(path.join(users, 'Mine', 'index.html')));
});

test('names that are not the designer own are refused', async () => {
  const { users, exists } = profile();
  fs.mkdirSync(path.join(users, 'By hand'));
  fs.writeFileSync(path.join(users, 'By hand', 'index.html'), '<html lang="en"></html>');
  const [bundled] = fs.readdirSync(BUNDLED[0]);
  assert.equal((await ask('create-custom-preset', { name: '' })).error, 'invalid-name');
  assert.equal((await ask('create-custom-preset', { name: PREVIEW_PRESET_NAME })).ok, false);
  for (const name of ['By hand', bundled]) assert.equal((await ask('create-custom-preset', { name })).error, 'name-taken', name);
  assert.equal((await ask('delete-custom-preset', 'By hand')).error, 'not-generated-here');
  assert.equal((await ask('rename-custom-preset', { from: 'By hand', to: 'Other' })).error, 'not-generated-here');
  assert.equal(await ask('read-custom-preset', 'By hand'), null);
  assert.ok(exists('By hand', 'index.html'));
});

test('a rename and a delete take the per-game choice and the dragged spot along', async () => {
  const { moved, exists } = profile();
  await ask('create-custom-preset', { name: 'Old' });
  await ask('create-custom-preset', { name: 'Taken' });
  gamePreset.setSettings('10', { preset: 'Old' });
  assert.equal((await ask('rename-custom-preset', { from: 'Old', to: 'Taken' })).error, 'name-taken');
  assert.deepEqual(await ask('rename-custom-preset', { from: 'Old', to: 'New' }), { ok: true, name: 'New', from: 'Old' });
  assert.equal(gamePreset.getSettings('10').preset, 'New');
  assert.deepEqual(await ask('delete-custom-preset', 'New'), { ok: true, name: 'New' });
  assert.equal(exists('New'), false);
  assert.ok(!gamePreset.getSettings('10').preset);
  assert.equal(await ask('copy-preset-anchor', { from: 'Taken', to: 'Taken' }), false);
  assert.equal(await ask('copy-preset-anchor', { from: 'Taken', to: 'Copy' }), true);
  assert.deepEqual(moved, [['Old', 'New'], ['New', ''], ['Taken', 'Copy', { copy: true }]]);
});

test('a layer is kept as its overrides over a bundled preset', async () => {
  const { exists } = profile();
  const [base] = await ask('list-layer-bases');
  assert.ok(base);
  assert.ok(!(await ask('list-fixed-presets')).includes(base));
  assert.equal((await ask('read-layer-base', base)).width, 300);
  assert.equal(await ask('read-layer-base', 'Nowhere'), null);
  assert.deepEqual(await ask('create-layered-preset', { name: 'Layer', base, sections: {}, options: {} }), { ok: true, name: 'Layer', replaced: false });
  assert.ok(exists('Layer', presetLayer.LAYER_FILE) && !exists('Layer', 'index.html'));
  const read = await ask('read-custom-preset', 'Layer');
  assert.deepEqual([read.editable, read.layered, read.base], [true, true, base]);
  assert.deepEqual(await ask('create-layered-preset', { name: 'Lost', base: 'Nowhere' }), { ok: false, error: 'invalid-base' });
  await ask('create-custom-preset', { name: 'Mine' });
  assert.equal((await ask('create-layered-preset', { name: 'Mine', base })).error, 'name-taken');
});

test('a preview is written aside and never listed', async () => {
  const { exists } = profile();
  assert.deepEqual(await ask('preview-custom-preset', {}), { ok: true, name: PREVIEW_PRESET_NAME });
  assert.ok(exists(PREVIEW_PRESET_NAME, 'index.html'));
  const [base] = await ask('list-layer-bases');
  assert.deepEqual(await ask('preview-layered-preset', { base }), { ok: true, name: PREVIEW_PRESET_NAME });
  assert.equal(exists(PREVIEW_PRESET_NAME, 'index.html'), false, 'the ordinary draft makes room for the layer');
  assert.ok(!(await ask('list-presets')).includes(PREVIEW_PRESET_NAME));
  assert.deepEqual(await ask('list-custom-presets'), []);
});
