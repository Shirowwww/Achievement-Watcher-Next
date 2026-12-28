'use strict';

// A full disk or a refused write while bringing a picture or a package in is said as such, not
// passed off as a bad file or as nothing at all.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const appDir = path.join(__dirname, '..', '..', 'app');
const read = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');
const between = (source, from, to) => {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start);
  assert.ok(start !== -1 && end > start, `${from} was found`);
  return source.slice(start, end);
};
const t = (key) => key;
const writeFailureText = (...args) => require(path.join(appDir, 'util', 'writeFailure.js')).writeFailureText(...args);
const FULL = 'ENOSPC: no space left on device, write';

test('only a full disk or a refused write is called a write failure', () => {
  for (const code of ['ENOSPC', 'EACCES', 'EPERM', 'EROFS', 'EDQUOT']) assert.equal(writeFailureText(`${code}: nope`, t), 'file-write-failed', code);
  for (const other of ['not-an-image', 'invalid-manifest', '', undefined]) assert.equal(writeFailureText(other, t), '');
});

function presetLibraryHandler(channel, root, picked) {
  const handlers = {};
  const electron = {
    app: { on() {} },
    ipcMain: { handle: (name, run) => (handlers[name] = run), on() {} },
    dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [picked] }) },
  };
  const load = Module._load;
  Module._load = (request, ...rest) => (request === 'electron' ? electron : load.call(Module, request, ...rest));
  const file = path.join(appDir, 'electron', 'presetLibrary.js');
  try {
    delete require.cache[file];
    require(file).register({ debug: { log() {} }, t, userPresetImagesDir: () => path.join(root, 'images'), userSoundsDir: () => path.join(root, 'sounds') });
  } finally {
    Module._load = load;
  }
  return handlers[channel];
}

for (const [channel, file] of [['import-preset-image', 'wall.png'], ['import-sound', 'ding.wav']]) {
  test(`${channel} answers with the name it kept, or the reason nothing was`, async (context) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-write-'));
    context.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const picked = path.join(root, file);
    fs.writeFileSync(picked, 'x');
    const handler = presetLibraryHandler(channel, root, picked);
    assert.deepEqual(await handler(), { ok: true, name: file });
    fs.writeFileSync(picked, 'y');
    context.mock.method(fs, 'copyFileSync', () => {
      throw new Error(FULL);
    });
    assert.deepEqual(await handler(), { ok: false, error: FULL });
  });
}

test('a theme import on a full disk does not call the file invalid', () => {
  const source = between(read('ui/settings.js'), 'function themeErrorText(', '// What Export and Publish package, or null');
  const themeErrorText = new Function('t', 'writeFailureText', `${source}\nreturn themeErrorText;`)(t, writeFailureText);
  assert.equal(themeErrorText({ error: FULL }), 'file-write-failed');
  assert.match(themeErrorText({ error: 'invalid-manifest' }), /^import-theme-invalid/);
});

test('a preset import on a full disk does not call the file invalid', () => {
  const source = between(read('ui/presetDesigner.js'), 'function importErrorText(', '// What Export and Publish package: an imported');
  const importErrorText = new Function('t', 'writeFailureText', `${source}\nreturn importErrorText;`)(t, writeFailureText);
  assert.equal(importErrorText({ error: FULL }), 'file-write-failed');
  assert.match(importErrorText({ error: 'invalid-manifest' }), /^import-preset-invalid/);
});

test('a logo or a font that cannot be written is not reported as unusable', () => {
  const source = between(read('ui/presetDesigner.js'), 'function refusalText(', "$('#btn-import-preset-font')");
  const refusalText = new Function('t', 'writeFailureText', `${source}\nreturn refusalText;`)(t, writeFailureText);
  assert.equal(refusalText('logo', FULL), 'file-write-failed');
  assert.equal(refusalText('font', 'not-a-font'), 'preset-font-refused');
});

test('a theme picture that cannot be written says so in the editor', async () => {
  const source = between(read('ui/settings.js'), "$('#theme-customizer-layers').on('click', '.theme-layer-image'", "$('#theme-customizer-layers').on('click', '.theme-layer-clear-image'");
  const said = [];
  let click;
  const $ = () => ({ on: (type, selector, run) => (click = run), closest: () => ({ data: () => 'bg' }) });
  const scope = {
    $,
    t,
    writeFailureText,
    ipcRenderer: { invoke: async () => ({ ok: false, error: FULL }) },
    setThemeSaveStatus: (text, kind) => said.push([text, kind]),
    debug: { log() {} },
  };
  new Function(...Object.keys(scope), source)(...Object.values(scope));
  await click.call({});
  assert.deepEqual(said, [['file-write-failed', 'error']]);
});
