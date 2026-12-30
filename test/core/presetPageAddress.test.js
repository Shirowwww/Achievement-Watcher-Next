'use strict';

// A preset is named by its author: "100%Achievement" holds what an address reads as an escape.

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url');
const { test } = require('node:test');
const Module = require('node:module');
const { makeTempDir } = require('../helpers/tempDir.js');

const file = path.join(__dirname, '..', '..', 'app', 'electron', 'presetInsets.js');
const opened = [];

// Electron's loadFile builds its address with url.format, which leaves "%" as it is.
class FakeWindow {
  constructor() {
    this.webContents = Object.assign(new EventEmitter(), { setAudioMuted() {}, setZoomFactor() {}, send() {}, capturePage: async () => null });
  }
  async loadFile(page) {
    return this.loadURL(url.format({ protocol: 'file', slashes: true, pathname: page }));
  }
  async loadURL(address) {
    opened.push(url.fileURLToPath(address));
    setImmediate(() => this.webContents.emit('did-finish-load'));
  }
  isDestroyed() {
    return false;
  }
  destroy() {}
}

test('a preset whose name holds a percent sign opens its own page', async () => {
  const load = Module._load;
  Module._load = (request, ...rest) => (request === 'electron' ? { BrowserWindow: FakeWindow } : load(request, ...rest));
  let createPresetInsets;
  try {
    ({ createPresetInsets } = require(file));
  } finally {
    Module._load = load;
  }
  const dir = makeTempDir('aw-preset-name-');
  const insets = createPresetInsets({ cacheFile: path.join(dir, 'insets.json'), preloadPath: '', imagePath: '', dimensions: () => ({ width: 10, height: 10 }), prepare: async () => {}, log() {} });
  for (const name of ['Plain', '100%Achievement', '50%20off', 'a#b é']) {
    const folder = path.join(dir, name);
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder, 'index.html'), '');
    await insets.measureText(folder, null, {}, { settleMs: 0, insets: {} });
    assert.equal(opened.at(-1), path.join(folder, 'index.html'));
  }
});
