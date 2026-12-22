'use strict';

// TrophyNX on a modded Switch, read off its SD card or a copy of it. Every file here is synthetic.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { makeTempDir } = require('../helpers/tempDir');

// The icon cache lives under the user data folder: never the real one.
process.env.AW_USER_DATA = makeTempDir('aw-trophynx-data-');
const { USER, write, writeStore, writeSnapshot, rgbaPicture, writeIcon } = require('../helpers/trophynx');
const trophynx = require('../../app/parser/trophynx.js');
const { SOURCE_READERS, achievementDataFiles } = require('../../app/parser/achievements.js')._internal;
const { classifySources } = require('../../app/util/achievementResetTargets.js');
const { isInstalled } = require('../../app/parser/installState.js');
const identity = require('../../app/util/sourceIdentity.js');
const { portGameCounts } = require('../../app/util/portSources.js');
const { platformGroupOf } = require('../../app/util/platformGroups.js');
const { steamAppidOf } = require('../../app/util/platformId.js');
const { LINUX_ONLY } = require('../helpers/winePrefix');

trophynx._setCacheRoot(makeTempDir('aw-trophynx-icons-'));

const BOTW = '01007EF00011E000';
// Super Mario Odyssey: a title id with no letter in it.
const ODYSSEY = '0100000000010000';
const { platinumEarnedAt } = require('../../app/util/trophyStats.js');
const T0 = 1766300000;

function card(root, { dataPath = ['switch', 'TrophyNX'] } = {}) {
  const dataDir = path.join(root, ...dataPath);
  writeSnapshot(dataDir, BOTW, 'The Legend of Zelda: Breath of the Wild', [
    { id: 'rise_and_shine', name: 'Rise and Shine', desc: 'Wake up in the Shrine of Resurrection' },
    { id: 'shrines_120', name: 'Shrine Master', desc: 'Clear every shrine', tier: 'gold', points: 50, progress: true, target: 120, value: 37 },
    { id: 'ganon', name: 'Calamity Ended', desc: 'Defeat Calamity Ganon', hidden: true, tier: 'platinum', points: 100 },
  ]);
  writeSnapshot(dataDir, ODYSSEY, 'Super Mario Odyssey', [{ id: 'moons_100', name: '100 Moons', desc: 'Collect 100 Power Moons' }]);
  writeStore(dataDir, { [`${BOTW}/rise_and_shine`]: T0, [`${ODYSSEY}/moons_100`]: T0 + 60, 'global/games_5': T0 + 120 });
  writeIcon(dataDir, BOTW);
  return dataDir;
}

test('the data folder is found from the SD card, its switch folder, itself and an emulator SD folder', () => {
  const root = makeTempDir('aw-trophynx-layouts-');
  const sd = card(path.join(root, 'sd'));
  assert.deepEqual(trophynx.findDataDirs(path.join(root, 'sd')), [sd]);
  assert.deepEqual(trophynx.findDataDirs(path.join(root, 'sd', 'switch')), [sd]);
  assert.deepEqual(trophynx.findDataDirs(sd), [sd]);
  const ryujinx = card(path.join(root, 'Ryujinx'), { dataPath: ['sdcard', 'switch', 'TrophyNX'] });
  assert.deepEqual(trophynx.findDataDirs(path.join(root, 'Ryujinx')), [ryujinx]);
  const eden = card(path.join(root, 'eden'), { dataPath: ['user', 'sdmc', 'switch', 'TrophyNX'] });
  assert.deepEqual(trophynx.findDataDirs(path.join(root, 'eden')), [eden]);
  // Before 0.9.0 the folder was switch/SwitchAchievements, which the live module still reads until the app moves it.
  const legacy = card(path.join(root, 'old'), { dataPath: ['switch', 'SwitchAchievements'] });
  assert.deepEqual(trophynx.findDataDirs(path.join(root, 'old')), [legacy]);
});

test('a folder without TrophyNX data is not claimed', () => {
  const root = makeTempDir('aw-trophynx-none-');
  fs.mkdirSync(path.join(root, 'switch', 'TrophyNX', 'lang'), { recursive: true });
  write(path.join(root, 'switch', 'TrophyNX', 'theme.txt'), 'new\n');
  write(path.join(root, 'switch', 'TrophyNX', 'overlay', 'module_status.json'), '{"limited":false}\n');
  assert.deepEqual(trophynx.findDataDirs(root), []);
  assert.deepEqual(trophynx.scan(root), []);
});

test('each game with a list is one record, namespaced so a title id never reads as a Steam appid', () => {
  const root = makeTempDir('aw-trophynx-scan-');
  const dataDir = card(root);
  const records = trophynx.scan(root).sort((a, b) => a.appid.localeCompare(b.appid));
  assert.deepEqual(
    records.map((r) => [r.appid, r.source, r.data.type, r.data.titleId]),
    [
      [`switch-${ODYSSEY}`, 'TrophyNX', 'trophynx', ODYSSEY],
      [`switch-${BOTW}`, 'TrophyNX', 'trophynx', BOTW],
    ]
  );
  assert.equal(records[0].data.path, path.join(dataDir, 'unlocks', `${USER}.json`));
  assert.equal(steamAppidOf({ appid: records[0].appid, source: 'TrophyNX' }), '', 'an all-digit title id asks Steam nothing');
});

test('the schema comes from the list TrophyNX wrote, with the game icon turned into a PNG', async () => {
  const root = makeTempDir('aw-trophynx-schema-');
  const dataDir = card(root);
  write(path.join(dataDir, 'cache', 'art', BOTW, 'ganon.rgba'), rgbaPicture(2, 2, [0, 0, 255]));
  const game = await trophynx.getGameData({ dataDir, titleId: BOTW });
  assert.equal(game.name, 'The Legend of Zelda: Breath of the Wild');
  assert.equal(game.appid, `switch-${BOTW}`);
  assert.equal(game.achievement.total, 3);
  assert.deepEqual(
    game.achievement.list.map((a) => [a.name, a.displayName, a.hidden]),
    [
      ['rise_and_shine', 'Rise and Shine', 0],
      ['shrines_120', 'Shrine Master', 0],
      ['ganon', 'Calamity Ended', 1],
    ]
  );
  const iconFile = game.img.icon.slice('file:///'.length);
  const png = fs.readFileSync(iconFile);
  assert.deepEqual([...png.subarray(1, 4)], [0x50, 0x4e, 0x47]);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [3, 2]);
  const idat = png.subarray(png.indexOf('IDAT') + 4, png.length - 16);
  assert.deepEqual([...zlib.inflateSync(idat).subarray(0, 5)], [0, 200, 30, 40, 255], 'rows kept as RGBA');
  assert.equal(game.achievement.list[0].icon, game.img.icon, 'an achievement without art shows the game icon');
  assert.notEqual(game.achievement.list[2].icon, game.img.icon, 'its own art when it has some');
});

test('a damaged or oversized picture gives no icon rather than a broken one', () => {
  assert.equal(trophynx.rgbaToPng(Buffer.from('TNXI')), null);
  assert.equal(trophynx.rgbaToPng(rgbaPicture(3, 2).subarray(0, 30)), null);
  const huge = Buffer.alloc(16);
  huge.write('TNXI', 0, 'latin1');
  huge.writeUInt32LE(4096, 8);
  huge.writeUInt32LE(4096, 12);
  assert.equal(trophynx.rgbaToPng(huge), null);
});

test('unlocks keep TrophyNX dates, the earliest of every user, and progress of locked ones', async () => {
  const root = makeTempDir('aw-trophynx-unlocks-');
  const dataDir = card(root);
  writeStore(dataDir, { [`${BOTW}/rise_and_shine`]: T0 - 500, [`${BOTW}/ganon`]: T0 + 9 }, 'fedcba98765432100011223344556677');
  // The live module's progress, newer than the list's 37.
  write(path.join(dataDir, 'overlay', `${BOTW}.live.json`), '{"shrines_120":42}\n');
  const unlocks = await trophynx.getAchievements({ dataDir, titleId: BOTW });
  assert.deepEqual(unlocks, [
    { id: 'rise_and_shine', achieved: true, earned_time: T0 - 500 },
    { id: 'shrines_120', achieved: false, earned_time: 0, CurProgress: 42, MaxProgress: 120 },
    { id: 'ganon', achieved: true, earned_time: T0 + 9 },
  ]);
});

test('values that are not unlock times, and keys that are not a game id, are skipped', () => {
  const root = makeTempDir('aw-trophynx-invalid-');
  const file = write(
    path.join(root, 'unlocks', `${USER}.json`),
    JSON.stringify({ [`${BOTW}/a`]: T0, [`${BOTW}/b`]: 'soon', [`${BOTW}/c`]: -4, [`${BOTW}/d`]: 1.5, 'global/e': T0, 'ZZZZ/f': T0, [`${BOTW}/${'x'.repeat(300)}`]: T0 })
  );
  assert.deepEqual([...trophynx.readStore(file).keys()], [`${BOTW}/a`]);
  write(file, '{ "01007EF00011E000/a": 17');
  assert.equal(trophynx.readStore(file), null, 'a half-written store is not read as empty');
  write(file, '[1, 2]');
  assert.equal(trophynx.readStore(file), null);
});

test('a list whose title id disagrees with its file name is refused', () => {
  const root = makeTempDir('aw-trophynx-snapshot-');
  const file = write(path.join(root, 'overlay', `${BOTW}.json`), JSON.stringify({ title_id: ODYSSEY, name: 'x', achievements: [{ id: 'a' }] }));
  assert.equal(trophynx.readSnapshot(file), null);
  write(file, JSON.stringify({ title_id: BOTW, name: 'x', achievements: [{ id: 'a' }, { id: 'a' }, { id: 7 }, null, { id: '' }] }));
  assert.deepEqual(trophynx.readSnapshot(file).list.map((entry) => entry.id), ['a']);
});

test('the library reads the source through its own reader, and watches the list for the reuse check', async () => {
  const root = makeTempDir('aw-trophynx-reader-');
  const dataDir = card(root);
  const record = trophynx.scan(root).find((r) => r.data.titleId === BOTW);
  const game = await SOURCE_READERS.trophynx.schema(record, { lang: 'german' });
  assert.equal(game.achievement.total, 3);
  const unlocks = await SOURCE_READERS.trophynx.unlocks(record, { game });
  assert.equal(unlocks.filter((u) => u.achieved).length, 1);
  assert.equal(SOURCE_READERS.trophynx.fullArtFallback, true, 'covers come from SteamGridDB by name');
  const files = achievementDataFiles([record]);
  assert.ok(files.includes(path.join(dataDir, 'unlocks', `${USER}.json`)));
  assert.ok(files.includes(path.join(dataDir, 'overlay', `${BOTW}.json`)));
});

test('the list carries the medal of each achievement, the one its popup is painted in', async () => {
  const root = makeTempDir('aw-trophynx-medals-');
  const dataDir = path.join(root, 'switch', 'TrophyNX');
  writeSnapshot(dataDir, BOTW, 'Zelda', [
    { id: 'own', name: 'own', tier: 'silver', points: 100 },
    { id: 'p10', name: 'p10', tier: undefined, points: 10 },
    { id: 'p25', name: 'p25', tier: undefined, points: 25 },
    { id: 'p50', name: 'p50', tier: undefined, points: 50 },
    { id: 'none', name: 'none', tier: undefined, points: undefined },
    { id: 'top', name: 'top', tier: 'platinum' },
    { id: 'p100', name: 'p100', tier: undefined, points: 100 },
  ]);
  const game = await trophynx.getGameData({ dataDir, titleId: BOTW });
  assert.deepEqual(game.achievement.list.map((entry) => entry.type), ['S', 'B', 'S', 'G', undefined, 'G', 'G']);
  assert.deepEqual([...trophynx.tiersOf({ dataDir, titleId: BOTW }).values()], ['silver', 'bronze', 'silver', 'gold', '', 'platinum', 'platinum']);
});

test("TrophyNX's platinum medals never make a game completed: a list can hold several", async () => {
  const root = makeTempDir('aw-trophynx-platinum-');
  const dataDir = path.join(root, 'switch', 'TrophyNX');
  writeSnapshot(dataDir, BOTW, 'Zelda', [
    { id: 'shrines', name: 'Every shrine', tier: 'platinum', points: 100 },
    { id: 'koroks', name: 'Every Korok', tier: 'platinum', points: 100 },
    { id: 'wake', name: 'Wake up', tier: 'bronze', points: 5 },
  ]);
  const game = await trophynx.getGameData({ dataDir, titleId: BOTW });
  const earned = (names) => ({
    ...game,
    achievement: { ...game.achievement, unlocked: names.length, list: game.achievement.list.map((entry) => (names.includes(entry.name) ? { ...entry, Achieved: true, UnlockTime: T0 } : entry)) },
  });
  assert.equal(platinumEarnedAt(earned(['shrines'])), null, 'one platinum medal is not the game');
  assert.equal(platinumEarnedAt(earned(['shrines', 'koroks', 'wake'])), T0, 'the whole list is');
});

test('a TrophyNX game is a Nintendo console game: never launched, reset, or asked of Steam', () => {
  assert.equal(identity.libraryBadgeOf('TrophyNX'), 'nintendo');
  assert.equal(identity.isLaunchable('TrophyNX'), false);
  assert.equal(identity.rarityPolicyOf('TrophyNX'), 'cache-only');
  assert.equal(platformGroupOf('nintendo', 'TrophyNX').key, 'nintendo');
  assert.equal(isInstalled({ dataType: 'trophynx' }), true);
  assert.equal(portGameCounts([{ appid: `switch-${BOTW}`, source: 'TrophyNX' }]).trophynx, 1);
  const { resettable, blocked } = classifySources([{ source: 'TrophyNX', path: 'E:\\switch\\TrophyNX\\unlocks\\u.json' }]);
  assert.deepEqual(resettable, []);
  assert.equal(blocked.length, 1);
});

test('Settings accepts an SD card as a folder', async () => {
  const userDir = require('../../app/parser/userDir.js');
  const root = makeTempDir('aw-trophynx-diagnose-');
  const dataDir = card(root);
  fs.mkdirSync(path.join(root, 'Nintendo', 'Contents'), { recursive: true });
  fs.mkdirSync(path.join(root, 'atmosphere', 'contents', '420000000000AC01'), { recursive: true });
  const verdict = await userDir.diagnose(root);
  assert.equal(verdict.accepted, true);
  assert.equal(verdict.evidence.emulator, 'trophynx');
  assert.deepEqual(verdict.evidence.roots, [dataDir]);
});

// A card copied to a case-sensitive disk keeps whatever case the copy gave it.
test('folder names match whatever their case on a case-sensitive Linux disk', LINUX_ONLY, () => {
  const root = makeTempDir('aw-trophynx-linux-');
  const dataDir = card(path.join(root, 'run', 'media', 'user', 'SWITCH SD'), { dataPath: ['Switch', 'trophynx'] });
  write(path.join(dataDir, 'unlocks', 'README.txt'), 'not a store');
  assert.deepEqual(trophynx.findDataDirs(path.join(root, 'run', 'media', 'user', 'SWITCH SD')), [dataDir]);
  assert.equal(trophynx.scan(path.join(root, 'run', 'media', 'user', 'SWITCH SD')).length, 2);
});
