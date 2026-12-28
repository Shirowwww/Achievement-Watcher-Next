'use strict';

// The theme picture picker takes only what Save and Export take: an SVG, or any file that is not a
// picture they can read, is refused at once.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const appDir = path.join(__dirname, '..', '..', 'app');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

function picker(context, fileName, content) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-pick-'));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const picked = path.join(root, fileName);
  fs.writeFileSync(picked, content);
  const handlers = {};
  const asked = [];
  const electron = {
    app: { on() {} },
    ipcMain: { handle: (channel, run) => (handlers[channel] = run), on() {} },
    dialog: { showOpenDialog: async (options) => (asked.push(options), { canceled: false, filePaths: [picked] }) },
  };
  const load = Module._load;
  Module._load = (request, ...rest) => (request === 'electron' ? electron : load.call(Module, request, ...rest));
  const file = path.join(appDir, 'electron', 'presetLibrary.js');
  try {
    delete require.cache[file];
    require(file).register({ userData: root, debug: { log() {} }, t: (key) => key });
  } finally {
    Module._load = load;
  }
  return { pick: () => handlers['pick-theme-image']({}, 'bg'), asked };
}

test('an SVG is not offered by the dialog and is refused when typed in anyway', async (context) => {
  const { pick, asked } = picker(context, 'wall.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
  assert.deepEqual(await pick(), { ok: false, error: 'not-an-image' });
  assert.ok(!asked[0].filters[0].extensions.includes('svg'));
});

test('a picture Save accepts is stored', async (context) => {
  const { pick } = picker(context, 'wall.png', PNG);
  const res = await pick();
  assert.equal(res.ok, true);
  assert.ok(fs.existsSync(res.file));
});

test('the editor says why a picture was refused', async () => {
  const settings = fs.readFileSync(path.join(appDir, 'ui', 'settings.js'), 'utf8');
  const start = settings.indexOf("$('#theme-customizer-layers').on('click', '.theme-layer-image'");
  const source = settings.slice(start, settings.indexOf("$('#theme-customizer-layers').on('click', '.theme-layer-clear-image'", start));
  const said = [];
  let click;
  const scope = {
    $: () => ({ on: (type, selector, run) => (click = run), closest: () => ({ data: () => 'bg' }) }),
    t: (key) => key,
    writeFailureText: () => '',
    ipcRenderer: { invoke: async () => ({ ok: false, error: 'not-an-image' }) },
    setThemeSaveStatus: (text) => said.push(text),
    debug: { log() {} },
  };
  new Function(...Object.keys(scope), source)(...Object.values(scope));
  await click.call({});
  assert.deepEqual(said, ['theme-image-refused']);
});
