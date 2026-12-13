'use strict';

// A launcher's settings JSON caught mid-save: read again, the last good copy standing in, never "none".
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { readSettledJson, forgetSettledJson } = require('../../app/util/settledJson.js');
const config = require('../../app/parser/ps4RecompConfig.js');

function tempFile(t, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-settled-'));
  t.after(() => {
    forgetSettledJson();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return path.join(dir, name);
}

test('an empty or cut settings file keeps the last good copy of that file', (t) => {
  const file = tempFile(t, 'settings.json');
  fs.writeFileSync(file, JSON.stringify({ game_dir: 'D:/Games/Dump' }));
  assert.deepEqual(readSettledJson(file), { game_dir: 'D:/Games/Dump' });
  fs.writeFileSync(file, '');
  assert.deepEqual(readSettledJson(file, { waitMs: 1 }), { game_dir: 'D:/Games/Dump' });
  fs.writeFileSync(file, '{"game_dir": "D:/Ga');
  assert.deepEqual(readSettledJson(file, { waitMs: 1 }), { game_dir: 'D:/Games/Dump' });
});

test('a file read whole after a half-written moment wins over the remembered copy', (t) => {
  const file = tempFile(t, 'settings.json');
  fs.writeFileSync(file, JSON.stringify({ game_dir: 'old' }));
  readSettledJson(file);
  fs.writeFileSync(file, JSON.stringify({ game_dir: 'new' }));
  assert.deepEqual(readSettledJson(file), { game_dir: 'new' });
});

test('a removed file forgets its copy, and a file never read whole gives nothing', (t) => {
  const file = tempFile(t, 'settings.json');
  fs.writeFileSync(file, JSON.stringify({ a: 1 }));
  readSettledJson(file);
  fs.rmSync(file);
  assert.equal(readSettledJson(file), null);
  fs.writeFileSync(file, '{');
  assert.equal(readSettledJson(file, { waitMs: 1 }), null);
});

test('the remembered copy cannot be changed through a value handed out', (t) => {
  const file = tempFile(t, 'settings.json');
  fs.writeFileSync(file, JSON.stringify({ list: [1] }));
  readSettledJson(file).list.push(2);
  fs.writeFileSync(file, '');
  assert.deepEqual(readSettledJson(file, { waitMs: 1 }), { list: [1] });
});

test('every launcher JSON reader keeps its folders through a save in progress', (t) => {
  const file = tempFile(t, 'launcher_settings.json');
  fs.writeFileSync(file, JSON.stringify({ launcher: { game_dir: 'D:/Dump' } }));
  assert.equal(config.readConfig(file).game_dir, 'D:/Dump');
  fs.writeFileSync(file, '');
  assert.equal(config.readConfig(file).game_dir, 'D:/Dump');
});

test('a file broken for longer than a save takes says nothing', (t) => {
  const file = tempFile(t, 'settings.json');
  fs.writeFileSync(file, JSON.stringify({ a: 1 }));
  readSettledJson(file);
  fs.writeFileSync(file, '{');
  const past = new Date(Date.now() - 5 * 60 * 1000);
  fs.utimesSync(file, past, past);
  assert.equal(readSettledJson(file, { waitMs: 1 }), null);
});
