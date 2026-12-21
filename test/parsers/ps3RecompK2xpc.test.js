'use strict';

/*
  Killzone 2 PC recomp, K2XPC (#307): unlocks as "<id> <unix seconds>" text in
  <port>/userdata/dev_hdd0/home/<user>/trophy/<set>.txt, the list on the disc copy the player puts
  anywhere under "UPDATE AND GAME DATA HERE". The port's layout is rebuilt here; nothing is real.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const fixture = require('../helpers/ps3Recomp.js');

const appDir = path.join(__dirname, '..', '..', 'app');
const parser = require(path.join(appDir, 'parser', 'ps3Recomp.js'));
const portFinder = require(path.join(appDir, 'parser', 'portFinder.js'));
const achievementReset = require(path.join(appDir, 'parser', 'achievementReset.js'));

parser.setDataRoot(makeTempDir('aw-k2xpc-data-'));
const SET = fixture.K2XPC_SET;
const UNLOCKS = { [`${SET}.txt`]: '1 1797858057\n' };

function port(options) {
  const library = makeTempDir('aw-k2xpc-');
  const root = path.join(library, 'K2XPC');
  return { library, root, ...fixture.makeK2xpcPort(root, { files: UNLOCKS, ...options }) };
}

test('the port is one game, its list from the disc copy under UPDATE AND GAME DATA HERE', async () => {
  const { library, root, trophies, disc } = port();
  const [record, ...others] = parser.scan(library);
  assert.equal(others.length, 0);
  assert.equal(record.appid, `ps3recomp-${SET}`);
  assert.equal(record.source, 'PS3 Recomp');
  assert.equal(record.data.installRoot, root);
  assert.equal(record.data.gameRoot, disc);
  assert.equal(record.data.progressFile, path.join(trophies, `${SET}.txt`));
  assert.equal(record.data.exe, path.join(root, 'K2XPC.exe'));
  assert.equal(parser.isPortFolder(root), true);
  const data = await parser.getGameData(record.data, 'english');
  assert.equal(data.name, 'Killzone 2');
  assert.deepEqual(parser.getAchievements(record.data), [{ id: '1', achieved: true, earned_time: 1797858057 }]);
});

test('the disc copy may sit four folders down, whatever the folders are called', () => {
  const { library } = port({ discIn: ['UPDATE AND GAME DATA HERE', 'a', 'b', 'Killzone 2 BCES00081'] });
  assert.equal(parser.scan(library).length, 1);
});

test('k2xpc.cfg may send the player to a folder of their own', () => {
  const library = makeTempDir('aw-k2xpc-cfg-');
  const root = path.join(library, 'K2XPC');
  const elsewhere = path.join(library, 'games', 'Killzone 2');
  fixture.makeK2xpcPort(root, { files: UNLOCKS, discIn: ['..', 'games', 'Killzone 2'] });
  fs.writeFileSync(path.join(root, 'k2xpc.cfg'), `scan_folder ${path.join(library, 'games')}\nbuild_threads 2\n`);
  assert.equal(parser.scan(library).length, 1);
  assert.ok(fs.existsSync(elsewhere));
});

test('a cut file is being written, a new line shows on the next read', () => {
  const { library, trophies } = port();
  const { data } = parser.scan(library)[0];
  fs.writeFileSync(path.join(trophies, `${SET}.txt`), '1 1797858057\n2 17978');
  assert.equal(parser.readUnlocks(data).unstable, true);
  fs.writeFileSync(path.join(trophies, `${SET}.txt`), '1 1797858057\n2 1797858100\n');
  assert.deepEqual(parser.getAchievements(data).map((unlock) => unlock.id), ['1', '2']);
});

test('without its disc copy the port is still its folder, with no game to list', () => {
  const { library, root } = port({ discIn: ['somewhere', 'else'] });
  fs.rmSync(path.join(root, 'somewhere'), { recursive: true });
  assert.deepEqual(parser.scan(library), []);
  assert.equal(parser.isPortFolder(root), true);
});

test('Smart Find takes the port folder from the unlock file, five levels up', () => {
  assert.equal(portFinder.portFolderOf(`Games/K2XPC/userdata/dev_hdd0/home/00000001/trophy/${SET}.txt`), 'Games/K2XPC');
  assert.equal(portFinder.portFolderOf('Games/K2XPC/userdata/dev_hdd0/home/00000001/trophy/notes.txt'), null);
});

test("a reset deletes the game's own file", () => {
  const profile = makeTempDir('aw-k2xpc-reset-');
  achievementReset.setUserDataPath(profile);
  const { library, trophies } = port();
  const record = parser.scan(library)[0];
  const game = { appid: record.appid, name: record.appid, source: 'PS3 Recomp', dataPath: record.data.path, dataPaths: [{ source: 'PS3 Recomp', path: record.data.path }] };
  const plan = achievementReset.plan(game, { library: [game] });
  assert.deepEqual(plan.blocked, []);
  assert.deepEqual(plan.files.map((entry) => entry.path), [path.join(trophies, `${SET}.txt`)]);
});
