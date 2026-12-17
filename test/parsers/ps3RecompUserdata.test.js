'use strict';

/*
  God of War Collection PC (#297): one port, two games. Each game saves its unlocks as text in
  <port>/userdata/trophies/<set>.txt, and the lists stay on the disc copy gowc.ini names. The two
  unlock files are the reporter's own, byte for byte (Latin-1 title line); the disc is synthetic.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { LINUX_ONLY } = require('../helpers/winePrefix.js');
const fixture = require('../helpers/ps3Recomp.js');

const appDir = path.join(__dirname, '..', '..', 'app');
const parser = require(path.join(appDir, 'parser', 'ps3Recomp.js'));
const portFinder = require(path.join(appDir, 'parser', 'portFinder.js'));
const achievementReset = require(path.join(appDir, 'parser', 'achievementReset.js'));
const relock = require(path.join(appDir, 'parser', 'achievementRelock.js'));
const manualUnlock = require(path.join(appDir, 'parser', 'manualUnlock.js'));

parser.setDataRoot(makeTempDir('aw-gowc-data-'));
const FIXTURES = path.join(__dirname, '..', 'fixtures', 'ps3recomp-gowc');
const GOW1 = 'NPWR00950_00';
const GOW2 = 'NPWR00951_00';
const reporterFile = (set) => fs.readFileSync(path.join(FIXTURES, `${set}.txt`));
const BOTH = { [`${GOW1}.txt`]: reporterFile(GOW1), [`${GOW2}.txt`]: reporterFile(GOW2) };

// <library>/GoWC with gowc.ini naming <library>/discs/<name>, the reporter's two files in userdata/trophies.
function collectionPort({ disc = 'God of War Collection', files = BOTH, ini = true } = {}) {
  const library = makeTempDir('aw-gowc-');
  const discPath = path.join(library, 'discs', disc);
  fixture.makeCollectionDisc(discPath);
  const root = path.join(library, 'GoWC');
  const trophies = fixture.makeUserdataPort(root, { disc: ini ? discPath : '', files });
  return { library, root, trophies, discPath };
}

const byAppid = (records) => new Map(records.map((record) => [record.appid, record.data]));

test("the reporter's port is two games, each with its own list, unlocked count and unlock time", async () => {
  const { library, root, trophies } = collectionPort();
  const records = parser.scan(library);
  assert.deepEqual(records.map((record) => [record.appid, record.source]).sort(), [
    [`ps3recomp-${GOW1}`, 'PS3 Recomp'],
    [`ps3recomp-${GOW2}`, 'PS3 Recomp'],
  ]);
  const games = byAppid(records);
  const gow1 = games.get(`ps3recomp-${GOW1}`);
  const gow2 = games.get(`ps3recomp-${GOW2}`);
  assert.equal(gow1.installRoot, root);
  assert.equal(gow1.progressFile, path.join(trophies, `${GOW1}.txt`));
  assert.equal(gow1.path, gow1.progressFile, 'a reset of one game reaches its own file only');
  assert.equal(gow2.progressFile, path.join(trophies, `${GOW2}.txt`));
  assert.equal(parser.isPortFolder(root), true);

  const [data1, data2] = await Promise.all([parser.getGameData(gow1, 'english'), parser.getGameData(gow2, 'english')]);
  assert.equal(data1.name, 'God of War');
  assert.equal(data2.name, 'God of War II');
  assert.equal(data1.achievement.total, 36);
  assert.equal(data2.achievement.total, 35);
  assert.equal(data1.npCommId, GOW1);
  assert.equal(data1.achievement.list.find((entry) => entry.name === '18').displayName, 'Trophy 18');

  assert.deepEqual(parser.getAchievements(gow1), [{ id: '18', achieved: true, earned_time: 1797484239 }]);
  assert.deepEqual(parser.getAchievements(gow2), [{ id: '9', achieved: true, earned_time: 1797487871 }]);
});

test('the disc copy may be a decrypted .iso named relative to the port', () => {
  const library = makeTempDir('aw-gowc-iso-');
  const root = path.join(library, 'GoWC');
  fixture.makeCollectionDisc(path.join(root, 'BCUS98229.iso'));
  fixture.makeUserdataPort(root, { disc: 'BCUS98229.iso', files: BOTH });
  const games = byAppid(parser.scan(library));
  assert.equal(games.size, 2);
  const gow2 = games.get(`ps3recomp-${GOW2}`);
  assert.equal(gow2.trophyFile, path.join(root, 'BCUS98229.iso'));
  assert.deepEqual(parser.getAchievements(gow2).map((unlock) => unlock.id), ['9']);
});

test('without gowc.ini, a disc copy straight beside the exes is the one read', () => {
  const library = makeTempDir('aw-gowc-beside-');
  const root = path.join(library, 'GoWC');
  fixture.makeCollectionDisc(path.join(root, 'BCUS98229'));
  fixture.makeUserdataPort(root, { files: BOTH });
  assert.equal(parser.scan(library).length, 2);
});

test('a port without its disc copy is still its folder, with no game to list', () => {
  const library = makeTempDir('aw-gowc-nodisc-');
  const root = path.join(library, 'GoWC');
  fixture.makeUserdataPort(root, { disc: path.join(library, 'gone'), files: BOTH });
  assert.deepEqual(parser.scan(library), []);
  assert.equal(parser.isPortFolder(root), true, 'not offered as an unconfigured game');
});

test('the second game is listed before its first unlock, which shows on the next read', () => {
  const { library, trophies } = collectionPort({ files: { [`${GOW1}.txt`]: reporterFile(GOW1) } });
  const gow2 = byAppid(parser.scan(library)).get(`ps3recomp-${GOW2}`);
  assert.deepEqual(parser.getAchievements(gow2), []);
  fs.writeFileSync(path.join(trophies, `${GOW2}.txt`), reporterFile(GOW2));
  assert.deepEqual(parser.getAchievements(gow2).map((unlock) => [unlock.id, unlock.earned_time]), [['9', 1797487871]]);
});

test('a file cut short is being written; a title line alone is nothing unlocked', () => {
  const { library, trophies } = collectionPort();
  const gow1 = byAppid(parser.scan(library)).get(`ps3recomp-${GOW1}`);
  fs.writeFileSync(path.join(trophies, `${GOW1}.txt`), '# God of War Collection PC: God of War Trophies unlocked (trophy id, unix time)\n18 17974');
  assert.equal(parser.readUnlocks(gow1).unstable, true);
  fs.writeFileSync(path.join(trophies, `${GOW1}.txt`), '# God of War Collection PC: God of War Trophies unlocked (trophy id, unix time)\n');
  assert.deepEqual(parser.readUnlocks(gow1), { unlocked: new Map(), unstable: false });
});

test('Smart Find takes the port folder from its unlock files, two levels up', () => {
  assert.equal(portFinder.portFolderOf(`Games/GoWC/userdata/trophies/${GOW1}.txt`), 'Games/GoWC');
  assert.equal(portFinder.portFolderOf('Games/GoWC/userdata/trophies/notes.txt'), null);
  const { root } = collectionPort();
  assert.equal(portFinder.looksLikePort(fs.readdirSync(root, { withFileTypes: true })), true);
  assert.ok(parser.isProgressName(`${GOW2}.txt`), 'the Watchdog reacts to its files');
});

function libraryGame(record) {
  return { appid: record.appid, name: record.appid, source: 'PS3 Recomp', dataPath: record.data.path, dataPaths: [{ source: 'PS3 Recomp', path: record.data.path }] };
}

test("a relock rewrites only that game's file, its Latin-1 title line kept byte for byte", (t) => {
  const profile = makeTempDir('aw-gowc-relock-');
  achievementReset.setUserDataPath(profile);
  manualUnlock.setUserDataPath(profile);
  t.after(() => fs.rmSync(profile, { recursive: true, force: true }));
  const { library, trophies } = collectionPort();
  const records = parser.scan(library);
  const gow1 = libraryGame(records.find((record) => record.appid === `ps3recomp-${GOW1}`));
  const plan = relock.plan(gow1, '18', { gameRunning: false, library: records.map(libraryGame) });
  assert.equal(plan.refusal || null, null, JSON.stringify(plan.refusal));
  assert.deepEqual(relock.run(plan, { gameRunning: false }).errors, []);
  const before = reporterFile(GOW1);
  const titleLine = before.subarray(0, before.indexOf(0x0a) + 1);
  assert.deepEqual(fs.readFileSync(path.join(trophies, `${GOW1}.txt`)), titleLine);
  assert.deepEqual(fs.readFileSync(path.join(trophies, `${GOW2}.txt`)), reporterFile(GOW2), 'the other game is untouched');
});

test("a reset deletes only that game's file, and restore puts it back", (t) => {
  const profile = makeTempDir('aw-gowc-reset-');
  achievementReset.setUserDataPath(profile);
  t.after(() => fs.rmSync(profile, { recursive: true, force: true }));
  const { library, trophies } = collectionPort();
  const records = parser.scan(library);
  const gow2 = libraryGame(records.find((record) => record.appid === `ps3recomp-${GOW2}`));
  const plan = achievementReset.plan(gow2, { library: records.map(libraryGame) });
  assert.deepEqual(plan.blocked, []);
  assert.deepEqual(plan.files.map((entry) => entry.path), [path.join(trophies, `${GOW2}.txt`)]);
  const result = achievementReset.run(plan);
  assert.deepEqual(result.errors, []);
  assert.equal(fs.existsSync(path.join(trophies, `${GOW2}.txt`)), false);
  assert.equal(fs.existsSync(path.join(trophies, `${GOW1}.txt`)), true);
  achievementReset.restore(gow2.appid, result.backupId);
  assert.deepEqual(fs.readFileSync(path.join(trophies, `${GOW2}.txt`)), reporterFile(GOW2));
});

test("on Linux, gowc.ini's Wine Z: path is the disc copy at the Linux path", LINUX_ONLY, () => {
  const library = makeTempDir('aw-gowc-linux-');
  const discPath = path.join(library, 'discs', 'GoWC');
  fixture.makeCollectionDisc(discPath);
  const root = path.join(library, 'game');
  fixture.makeUserdataPort(root, { disc: `Z:${discPath.split('/').join('\\')}`, files: BOTH });
  assert.equal(parser.scan(library).length, 2);
});
