'use strict';

/*
  A file another program holds open is replaced in two renames, so for an instant it is not there.
  Whoever read it then took that for a first use and wrote an empty list over the user's own.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { makeTempDir } = require('../helpers/tempDir');

const userData = makeTempDir('aw-list-replace-');
process.env.AW_USER_DATA = userData;
fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
const { readJsonStoreSync } = require('../../app/util/replaceFile.js');

// The file aside, as in the middle of a replace; a thread puts it back while this one waits.
async function whileReplaced(file, read) {
  const aside = `${file}.aw-replaced-999.1`;
  const gate = new Int32Array(new SharedArrayBuffer(4));
  const worker = new Worker(
    `const { workerData } = require('node:worker_threads'); Atomics.wait(workerData.gate, 0, 0); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30);
     require('node:fs').renameSync(workerData.aside, workerData.file);`,
    { eval: true, workerData: { gate, aside, file } }
  );
  await new Promise((resolve) => worker.once('online', resolve));
  const done = new Promise((resolve) => worker.once('exit', resolve));
  fs.renameSync(file, aside);
  Atomics.store(gate, 0, 1);
  Atomics.notify(gate, 0);
  const found = await read();
  await done;
  return found;
}

for (const [name, file] of [['libraryDirs', 'librarydirs.db'], ['userDir', 'userdir.db']]) {
  test(`${name}: a list being replaced is read, never emptied`, async () => {
    const lists = require(`../../app/parser/${name}.js`);
    await lists.setUserDataPath(userData);
    const target = path.join(userData, 'cfg', file);
    fs.writeFileSync(target, JSON.stringify([{ path: path.join(userData, 'Games'), origin: 'manual', enabled: true }]));
    const entries = await whileReplaced(target, () => lists.getEntries());
    assert.equal(entries.length, 1);
    assert.equal(JSON.parse(fs.readFileSync(target, 'utf8')).length, 1);
  });
}

test('a store being replaced is not taken for one that was never written', async () => {
  const target = path.join(userData, 'cfg', 'store.json');
  fs.writeFileSync(target, '{"kept":true}');
  assert.deepEqual(await whileReplaced(target, () => readJsonStoreSync(target)), { kept: true });
});

test('the Watchdog adds a game to an index being replaced, never to an empty one', async () => {
  require('../../watchdog/util/userData.js').resetCache();
  const { addToGameIndex } = require('../../watchdog/playtime/monitor.js');
  const target = path.join(userData, 'cfg', 'gameIndex.json');
  fs.writeFileSync(target, JSON.stringify([{ appid: '10', name: 'Kept', binary: 'kept.exe' }]));
  await whileReplaced(target, () => addToGameIndex({ appid: '20', name: 'Added', binary: 'added.exe' }));
  assert.deepEqual(JSON.parse(fs.readFileSync(target, 'utf8')).map((game) => game.appid), ['10', '20']);
});

test('games added by hand and hidden games are read through a replace', async () => {
  const manualGames = require('../../app/parser/manualGames.js');
  manualGames.setUserDataPath(userData);
  const games = path.join(userData, 'cfg', 'manualGames.json');
  fs.writeFileSync(games, JSON.stringify([{ id: 'manual-1', title: 'By hand', exe: path.join(userData, 'game.exe') }]));
  assert.equal((await whileReplaced(games, () => manualGames.list())).length, 1);

  const hidden = require('../../app/parser/blacklist.js');
  hidden.initDebug({ isDev: false, userDataPath: userData });
  const exclusions = path.join(userData, 'cfg', 'exclusion.db');
  fs.writeFileSync(exclusions, '["10"]');
  await whileReplaced(exclusions, () => hidden.add('20'));
  assert.deepEqual(JSON.parse(fs.readFileSync(exclusions, 'utf8')).map(String), ['10', '20']);
});

test('a list that was never written still reads as empty, at once', async () => {
  const lists = require('../../app/parser/libraryDirs.js');
  const fresh = makeTempDir('aw-list-fresh-');
  await lists.setUserDataPath(fresh);
  assert.deepEqual(await lists.getEntries(), []);
});
