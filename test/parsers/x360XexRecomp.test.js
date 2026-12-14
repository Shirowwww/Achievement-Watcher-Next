'use strict';

// Xbox 360 games on the XEXRecomp runtime (#270): hdd\achievements.bin beside the exe, its title
// found from the game's files, and the same file relocked and reset. Fixtures are synthetic.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const x360 = require('../../app/parser/x360Recomp.js');
const portFinder = require('../../app/parser/portFinder.js');
const targets = require('../../app/util/achievementResetTargets.js');
const achievementReset = require('../../app/parser/achievementReset.js');
const manualUnlock = require('../../app/parser/manualUnlock.js');
const relock = require('../../app/parser/achievementRelock.js');
const { buildXex } = require('../helpers/xex.js');

const SAINTS_ROW = '545107D1';
const SOURCE = 'Xbox 360 Recomp';
// 2026-12-07 as the runtime writes it, and an hour later.
const UNLOCKED_AT = 0x6b16c970;
const LATER = UNLOCKED_AT + 3600;

// A scan records where it saw each default.xex: never in the real profile.
const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-xexrecomp-data-'));
x360.setDataRoot(dataRoot);
test.after(() => {
  x360.setDataRoot('');
  fs.rmSync(dataRoot, { recursive: true, force: true });
});

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-xexrecomp-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

// Records as XEXRecomp's Save() writes them: u32 id, four unused bytes, u64 unix seconds.
function records(list) {
  const buffer = Buffer.alloc(list.length * 16);
  list.forEach(([id, seconds], index) => {
    buffer.writeUInt32LE(id, index * 16);
    buffer.writeBigUInt64LE(BigInt(seconds), index * 16 + 8);
  });
  return buffer;
}

// An install as the runtime lays it out: the exe, hdd\achievements.bin and, once saved, a Content folder.
function install(root, { name = 'SaintsRow', unlocks = [[37, UNLOCKED_AT], [38, LATER]], content = true } = {}) {
  const game = path.join(root, name);
  write(path.join(game, `${name}.exe`), 'MZ');
  write(path.join(game, 'hdd', 'achievements.bin'), records(unlocks));
  write(path.join(game, 'hdd', 'profile.bin'), Buffer.alloc(8));
  if (content) write(path.join(game, 'hdd', 'hdd', 'Content', 'E000000000000001', SAINTS_ROW, '00000001', 'Save 1', 'game.dat'), 'save');
  return game;
}

test('the records give each unlocked id its real date', () => {
  const unlocked = x360.parseXexRecompBin(records([[37, UNLOCKED_AT], [38, LATER], [9999, UNLOCKED_AT]]));
  assert.deepEqual([...unlocked], [[37, UNLOCKED_AT], [38, LATER], [9999, UNLOCKED_AT]], 'an id the list may not know is kept for the schema to judge');
  assert.equal(x360.parseXexRecompBin(Buffer.alloc(0)).size, 0, 'an in-game reset leaves an empty file');
  assert.deepEqual([...x360.parseXexRecompBin(records([[5, 0]]))], [[5, 0]], 'an impossible time is no date, still an unlock');
});

test('a truncated file is refused rather than read as fewer unlocks', () => {
  const torn = records([[37, UNLOCKED_AT], [38, LATER]]).subarray(0, 24);
  assert.throws(() => x360.parseXexRecompBin(torn), /not whole records/);
});

test('a repeated id keeps its earliest time', () => {
  assert.deepEqual([...x360.parseXexRecompBin(records([[37, LATER], [37, UNLOCKED_AT]]))], [[37, UNLOCKED_AT]]);
});

test('an install is found by its hdd folder and named by the save folders the runtime made', (t) => {
  const root = tempDir(t);
  const game = install(path.join(root, 'Games'));

  const [record] = x360.scan(path.join(root, 'Games'));
  assert.equal(record.appid, `x360-${SAINTS_ROW}`);
  assert.equal(record.source, SOURCE);
  assert.equal(record.data.format, 'xexrecomp');
  assert.equal(record.data.path, path.join(game, 'hdd', 'achievements.bin'));
  assert.equal(record.data.gameDir, game);
  assert.equal(record.data.exe, path.join(game, 'SaintsRow.exe'));
  assert.deepEqual(x360.getAchievements(record.data), [
    { id: '37', achieved: true, earned_time: UNLOCKED_AT },
    { id: '38', achieved: true, earned_time: LATER },
  ]);
  assert.equal(x360.scan(game)[0].appid, `x360-${SAINTS_ROW}`, 'the install folder itself, as Smart Find adds it');
});

test("the game's own default.xex names the title first and is its schema", (t) => {
  const root = tempDir(t);
  const game = install(path.join(root, 'Games'), { content: false });
  const xexFile = write(path.join(game, 'assets', 'default.xex'), buildXex({ spa: Buffer.alloc(32), titleId: 0x4d5307e6 }));

  const [record] = x360.scan(path.join(root, 'Games'));
  assert.equal(record.appid, 'x360-4D5307E6');
  assert.equal(record.data.xex, xexFile);
});

test('without saves or an extracted xex, the boot line of the newest log names the title', (t) => {
  const root = tempDir(t);
  const game = install(path.join(root, 'Games'), { content: false });
  const old = write(path.join(game, 'logs', 'saintsrow_001.log'), 'boot: title 11111111, base 82000000\n');
  fs.utimesSync(old, new Date(2026, 0, 1), new Date(2026, 0, 1));
  write(path.join(game, 'logs', 'saintsrow_002.log'), `files: game: is assets\nboot: title ${SAINTS_ROW}, base 82000000, entry 82000000, 4 sections\n`);

  assert.deepEqual(x360.scan(path.join(root, 'Games')).map((record) => record.appid), [`x360-${SAINTS_ROW}`]);
});

test('an hdd folder with nothing naming its title, or no exe beside it, is not a game', (t) => {
  const root = tempDir(t);
  install(path.join(root, 'Unnamed'), { content: false });
  write(path.join(root, 'Loose', 'hdd', 'achievements.bin'), records([[1, UNLOCKED_AT]]));
  write(path.join(root, 'Loose', 'hdd', 'hdd', 'Content', 'E000000000000001', SAINTS_ROW, '00000001', 'x'), 'x');

  assert.deepEqual(x360.scan(path.join(root, 'Unnamed')), []);
  assert.deepEqual(x360.scan(path.join(root, 'Loose')), []);
});

test('a game library points Smart Find and the port scan at the install', () => {
  assert.equal(portFinder.portFolderOf('Saints Row/hdd/achievements.bin'), 'Saints Row');
  assert.ok(portFinder.GLOBS.includes('**/hdd/achievements.bin'));
});

test('a reset deletes achievements.bin, which the runtime reads as nothing earned', () => {
  assert.equal(targets.resetActionFor('achievements.bin', SOURCE, 'C:/Games/SaintsRow/hdd'), targets.ACTION.DELETE);
});

test('a relock drops the record of that id and nothing else, and can be undone', (t) => {
  const profile = tempDir(t);
  achievementReset.setUserDataPath(profile);
  manualUnlock.setUserDataPath(profile);
  const game = install(path.join(profile, 'Games'));
  const file = path.join(game, 'hdd', 'achievements.bin');
  const original = fs.readFileSync(file);

  const plan = relock.plan({ appid: `x360-${SAINTS_ROW}`, source: SOURCE, dataPaths: [{ source: SOURCE, path: file }] }, '37', { gameRunning: false });
  assert.equal(plan.refusal, null, JSON.stringify(plan.refusal));
  const result = relock.run(plan, { gameRunning: false });
  assert.deepEqual(result.errors, []);
  assert.deepEqual([...x360.parseXexRecompBin(fs.readFileSync(file))], [[38, LATER]]);

  assert.deepEqual(achievementReset.restore(`x360-${SAINTS_ROW}`, result.backupId).errors, []);
  assert.deepEqual(fs.readFileSync(file), original);
});

// Tekken 6's layout before its first unlock: the boot made hdd\hdd, cache0 and cache1, not achievements.bin.
const TEKKEN_6 = '4E4D07FC';
function bootedInstall(root, { name = 'tekken6-xexrecomp', saves = true, boot = true } = {}) {
  const game = path.join(root, name);
  write(path.join(game, 'tekken6.exe'), 'MZ');
  write(path.join(game, 'logs', 'tekken6_001.log'), 'files: game: is assets\n');
  if (boot) for (const folder of ['hdd', 'cache0', 'cache1']) fs.mkdirSync(path.join(game, 'hdd', folder), { recursive: true });
  if (saves) write(path.join(game, 'hdd', 'hdd', 'Content', 'E000000000000001', TEKKEN_6, '00000001', 'Save', 'game.dat'), 'save');
  return game;
}

// The title's list as dbox.tools gave it, cached so no test reaches the network.
function cacheSchema(titleId, ids) {
  const cache = path.join(dataRoot, 'steam_cache', 'x360recomp');
  write(path.join(cache, `${titleId}.json`), JSON.stringify({
    fetchedAt: Date.now(),
    name: 'Tekken 6',
    achievements: ids.map((id) => ({ achievement_id: id, gamerscore: 10, localizations: [{ locale: { identifier: 'en_US' }, name: `Name ${id}`, description: 'd' }] })),
  }));
  write(path.join(cache, `title-${titleId}.json`), JSON.stringify({ name: 'Tekken 6', marketName: '' }));
  for (const id of ids) write(path.join(dataRoot, 'icon_cache', 'x360recomp', titleId, `${id}.png`), 'png');
  for (const file of ['boxartlg.jpg', 'background.jpg', 'tile.png']) write(path.join(dataRoot, 'icon_cache', 'x360recomp', titleId, 'art', file), 'img');
}

test('a booted install is listed with its whole list and nothing unlocked, then reads its first unlock', async (t) => {
  const root = tempDir(t);
  const game = bootedInstall(path.join(root, 'games'));
  const file = path.join(game, 'hdd', 'achievements.bin');
  cacheSchema(TEKKEN_6, [1, 2, 3]);

  const [record] = x360.scan(path.join(root, 'games'));
  assert.equal(record.appid, `x360-${TEKKEN_6}`);
  assert.equal(record.data.format, 'xexrecomp');
  assert.equal(record.data.pending, true);
  assert.equal(record.data.path, file, 'the file the runtime will write is recorded');
  assert.equal(record.data.exe, path.join(game, 'tekken6.exe'));
  assert.deepEqual(x360.getAchievements(record.data), []);
  const schema = await x360.getGameData(record.data, 'english');
  assert.deepEqual(schema.achievement.list.map((entry) => String(entry.name)), ['1', '2', '3']);

  write(file, records([[2, UNLOCKED_AT]]));
  const [after] = x360.scan(path.join(root, 'games'));
  assert.equal(after.data.pending, undefined);
  assert.deepEqual(x360.getAchievements(after.data), [{ id: '2', achieved: true, earned_time: UNLOCKED_AT }]);
});

test('a booted install without saves is named by its assets/default.xex', (t) => {
  const root = tempDir(t);
  const game = bootedInstall(path.join(root, 'games'), { saves: false });
  const xexFile = write(path.join(game, 'assets', 'default.xex'), buildXex({ spa: Buffer.alloc(32), titleId: 0x4e4d07fc }));

  const [record] = x360.scan(path.join(root, 'games'));
  assert.equal(record.appid, `x360-${TEKKEN_6}`);
  assert.equal(record.data.pending, true);
  assert.equal(record.data.xex, xexFile);
  assert.equal(portFinder.portFolderOf('tekken6-xexrecomp/assets/default.xex'), 'tekken6-xexrecomp', 'Smart Find reaches it before any unlock');
});

test('without achievements.bin, an hdd folder the runtime did not boot, or nothing naming the title, is not a game', (t) => {
  const root = tempDir(t);
  bootedInstall(path.join(root, 'Unnamed'), { saves: false });
  const other = bootedInstall(path.join(root, 'NotBooted'), { boot: false, saves: false });
  write(path.join(other, 'hdd', 'settings.cfg'), 'x');
  write(path.join(other, 'assets', 'default.xex'), buildXex({ spa: Buffer.alloc(32), titleId: 0x4e4d07fc }));
  const loose = path.join(root, 'Loose');
  for (const folder of ['cache0', 'cache1']) fs.mkdirSync(path.join(loose, 'hdd', folder), { recursive: true });
  write(path.join(loose, 'hdd', 'hdd', 'Content', 'E000000000000001', TEKKEN_6, '00000001', 'x'), 'x');

  assert.deepEqual(x360.scan(path.join(root, 'Unnamed')), []);
  assert.deepEqual(x360.scan(path.join(root, 'NotBooted')), []);
  assert.deepEqual(x360.scan(loose), [], 'no exe beside it');
});
