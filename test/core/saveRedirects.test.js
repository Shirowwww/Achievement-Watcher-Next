'use strict';

// cfg/saveRedirects.json hands the Watchdog the save folders GBE installs redirect to, which it
// cannot find on its own because it never reads steam_settings.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const saveRedirects = require('../../app/util/saveRedirects.js');

function sandbox(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-redirects-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const settingsA = path.join(dir, 'GameA', 'steam_settings');
  const settingsB = path.join(dir, 'GameB', 'steam_settings');
  fs.mkdirSync(settingsA, { recursive: true });
  fs.mkdirSync(settingsB, { recursive: true });
  return { file: saveRedirects.redirectsFile(dir), settingsA, settingsB, dir };
}

test('a scan records each redirect and the Watchdog reads the folders back', (t) => {
  const { file, settingsA, settingsB, dir } = sandbox(t);
  const savesA = path.join(dir, 'GameA', 'saves');
  assert.equal(saveRedirects.update(file, new Map([[settingsA, savesA], [settingsB, '']])), true);
  assert.deepEqual(saveRedirects.roots(file), [savesA]);
  assert.equal(saveRedirects.update(file, new Map([[settingsA, savesA]])), false, 'no change, no write');
});

test('a scoped scan keeps the games it did not see, and a removed redirect is dropped', (t) => {
  const { file, settingsA, settingsB, dir } = sandbox(t);
  const savesA = path.join(dir, 'GameA', 'saves');
  const savesB = path.join(dir, 'GameB', 'saves');
  saveRedirects.update(file, new Map([[settingsA, savesA], [settingsB, savesB]]));
  saveRedirects.update(file, new Map([[settingsB, savesB]]));
  assert.deepEqual(saveRedirects.roots(file).sort(), [savesA, savesB].sort());
  saveRedirects.update(file, new Map([[settingsA, '']]));
  assert.deepEqual(saveRedirects.roots(file), [savesB]);
});

test('an uninstalled game stops being watched', (t) => {
  const { file, settingsA, dir } = sandbox(t);
  saveRedirects.update(file, new Map([[settingsA, path.join(dir, 'GameA', 'saves')]]));
  fs.rmSync(path.dirname(settingsA), { recursive: true, force: true });
  saveRedirects.update(file, new Map());
  assert.deepEqual(saveRedirects.roots(file), []);
});

test('a missing or broken file means no redirect', (t) => {
  const { file } = sandbox(t);
  assert.deepEqual(saveRedirects.roots(file), []);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '{not json');
  assert.deepEqual(saveRedirects.roots(file), []);
});

/*
  #247: a scene-emulator install the library scan resolves (an ALI213 loader without steam_settings)
  is recorded with its save folder and appid, keyed by its game folder, so the Watchdog watches it.
  The Watchdog reloads on the file's stamp, so a scan that changes nothing must not write.
*/
function sceneGame(dir) {
  const game = path.join(dir, 'Resident Evil 6');
  fs.mkdirSync(game);
  return { game, scene: { dir: path.join(game, 'Profile', 'Player', 'Stats'), appid: '221040', source: 'ALI213' } };
}

test('a scene install is recorded with its appid, apart from the GBE folders', (t) => {
  const { file, settingsA, dir } = sandbox(t);
  const { game, scene } = sceneGame(dir);
  const savesA = path.join(dir, 'GameA', 'saves');
  saveRedirects.update(file, new Map([[settingsA, savesA]]));
  assert.equal(saveRedirects.update(file, new Map([[game, scene]])), true);
  assert.deepEqual(saveRedirects.sceneSaves(file), [scene]);
  assert.deepEqual(saveRedirects.roots(file), [savesA], 'a scene folder is not GSE-shaped');
});

test('the file is rewritten, so the Watchdog reloads, only when the scene set changes', (t) => {
  const { file, dir } = sandbox(t);
  const { game, scene } = sceneGame(dir);
  assert.equal(saveRedirects.update(file, new Map([[game, scene]])), true, 'a new install writes');
  assert.equal(saveRedirects.update(file, new Map([[game, { ...scene }]])), false, 'the same install again does not');
  const moved = { ...scene, dir: path.join(game, 'Profile', 'Stats') };
  assert.equal(saveRedirects.update(file, new Map([[game, moved]])), true, 'a moved folder writes');
  assert.equal(saveRedirects.update(file, new Map([[game, '']])), true, 'an install no longer scene-served is dropped');
  assert.deepEqual(saveRedirects.sceneSaves(file), []);
});

test('an uninstalled scene game stops being watched', (t) => {
  const { file, dir } = sandbox(t);
  const { game, scene } = sceneGame(dir);
  saveRedirects.update(file, new Map([[game, scene]]));
  fs.rmSync(game, { recursive: true, force: true });
  saveRedirects.update(file, new Map());
  assert.deepEqual(saveRedirects.sceneSaves(file), []);
});

test('a scene entry without an absolute folder or an appid is ignored', (t) => {
  const { file } = sandbox(t);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const entries = { a: { dir: 'relative', appid: '1' }, b: { dir: path.resolve(path.sep, 'x'), appid: '' }, c: 42 };
  fs.writeFileSync(file, JSON.stringify(entries));
  assert.deepEqual(saveRedirects.sceneSaves(file), []);
  assert.deepEqual(saveRedirects.roots(file), []);
});
