'use strict';

// watchPresetWindow and the console addresses live in main-process files that need Electron: their own
// source is run here with stand-ins.

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { makeTempDir } = require('../helpers/tempDir.js');
const { whileLocked } = require('../helpers/failingFile');

const electronDir = path.join(__dirname, '..', '..', 'app', 'electron');
const between = (file, from, to) => {
  const source = fs.readFileSync(path.join(electronDir, file), 'utf8');
  const start = source.indexOf(from);
  assert.ok(start >= 0 && source.indexOf(to, start) > start, `${file} still holds ${from}`);
  return source.slice(start, source.indexOf(to, start));
};

test('a preset page that refuses to close is closed anyway, so the next popups show', () => {
  const watchPresetWindow = new Function('presetWebContentsIds', `${between('init.js', 'function watchPresetWindow(win) {', '\n// What every preset page gets')} return watchPresetWindow;`)(new Set());
  const win = new EventEmitter();
  win.webContents = Object.assign(new EventEmitter(), { id: 7, setWebRTCIPHandlingPolicy() {} });
  watchPresetWindow(win);
  let overruled = false;
  win.webContents.emit('will-prevent-unload', { preventDefault: () => (overruled = true) });
  assert.equal(overruled, true);
});

test('saving one console keeps the address of the other while its file is held', () => {
  const file = path.join(makeTempDir('aw-consoles-'), 'psnConsoles.json');
  const body = between('accounts.js', 'function savedConsoles(', '\nconst consoleRequest');
  const saveConsole = new Function('require', 'path', '__dirname', 'consolesFile', 'errorCode', 'debug', `${body} return saveConsole;`)(require, path, electronDir, () => file, (err) => err.code, { log() {} });
  const saved = () => JSON.parse(fs.readFileSync(file, 'utf8'));
  saveConsole('ps3', { host: '192.168.1.3' });
  whileLocked(file, () => saveConsole('ps4', { host: '192.168.1.4' }));
  assert.deepEqual(saved(), { ps3: { host: '192.168.1.3' } });
  saveConsole('ps4', { host: '192.168.1.4' });
  assert.deepEqual(saved(), { ps3: { host: '192.168.1.3' }, ps4: { host: '192.168.1.4' } });
});
