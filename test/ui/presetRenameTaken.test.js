'use strict';

// Renaming a preset onto a name already in use, a built-in one included, is refused like saving is.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const library = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'presetLibrary.js'), 'utf8');
const start = library.indexOf("ipcMain.handle('rename-custom-preset'");
const handlerSource = library.slice(start, library.indexOf('\n});', start) + 4);

// "Mine" is the user's preset, "Shirow" ships with the app.
function renamer(context) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-rename-'));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const users = path.join(root, 'users');
  fs.mkdirSync(path.join(users, 'Mine'), { recursive: true });
  const bundled = new Map([['Shirow', path.join(root, 'bundled', 'Shirow')]]);
  const scope = {
    ipcMain: { handle: (channel, run) => (scope.run = run) },
    path,
    fs,
    sanitizePresetName: (name) => String(name || ''),
    PREVIEW_PRESET_NAME: '.preview',
    usersPresetsDir: () => users,
    managedPresetMarker: () => 'aw-preset.json',
    findNotificationPresetFolder: (name) => (fs.existsSync(path.join(users, name)) ? path.join(users, name) : bundled.get(name) || null),
    gamePreset: { renamePreset() {} },
    movePresetAnchor() {},
    invalidateNotificationPresetFolders() {},
    debug: { log() {} },
  };
  new Function(...Object.keys(scope), handlerSource)(...Object.values(scope));
  return { users, rename: (from, to) => scope.run({}, { from, to }) };
}

test('a preset cannot be renamed to the name of a built-in one', async (context) => {
  const { users, rename } = renamer(context);
  assert.deepEqual(await rename('Mine', 'Shirow'), { ok: false, error: 'name-taken' });
  assert.ok(fs.existsSync(path.join(users, 'Mine')));
});

test('a free name, or the same name in another case, is still allowed', async (context) => {
  const { rename } = renamer(context);
  assert.equal((await rename('Mine', 'mine')).ok, true);
  assert.equal((await rename('mine', 'Other')).ok, true);
});

test('the designer words a taken name like Create does', async () => {
  const designer = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'ui', 'presetDesigner.js'), 'utf8');
  const from = designer.indexOf("$('#btn-rename-preset').click(");
  const source = designer.slice(from, designer.indexOf("$('#btn-delete-preset').click(", from));
  const said = [];
  let click;
  const element = (selector) => {
    const api = { click: (run) => (click = run), val: () => (selector === '#pd-load' ? 'Mine' : 'Shirow'), css: () => api, attr: () => 'fail', trigger: () => api };
    return api;
  };
  const scope = {
    $: element,
    ipcRenderer: { invoke: async () => ({ ok: false, error: 'name-taken' }) },
    t: (key) => key,
    setPresetStatus: (text) => said.push(text),
    flushSanEdits() {},
    debug: { log() {} },
  };
  new Function(...Object.keys(scope), source)(...Object.values(scope));
  await click.call({});
  assert.deepEqual(said, ['import-preset-duplicate-message']);
});
