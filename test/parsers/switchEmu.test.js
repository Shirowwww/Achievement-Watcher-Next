'use strict';

// Switch games on PC emulators scored with TrophyNX's lists. Every save, index and list is synthetic.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

// The data folder, the profile folders and the home folder all point into temporary folders.
process.env.AW_USER_DATA = makeTempDir('aw-switchemu-data-');
const { HOLLOW, ODYSSEY, USER, write, imkvdb, ryujinx, ryujinxSaveDir, hollowSave, hollowList, publish, fakeFetch } = require('../helpers/switchEmu');
const saves = require('../../app/parser/switchEmuSaves.js');
const lists = require('../../app/parser/switchEmuLists.js');
const rules = require('../../app/parser/switchEmuRules.js');
const switchEmu = require('../../app/parser/switchEmu.js');
const { SOURCE_READERS, achievementDataFiles, consolidateDiscoveryList, readRecordUnlocks } = require('../../app/parser/achievements.js')._internal;
const identity = require('../../app/util/sourceIdentity.js');
const { classifySources } = require('../../app/util/achievementResetTargets.js');
const { isInstalled } = require('../../app/parser/installState.js');
const { portGameCounts } = require('../../app/util/portSources.js');
const { LINUX_ONLY } = require('../helpers/winePrefix');

const T0 = 1766300000;
const UUID = '0123456789abcdef0123456789abcdef';

// A PC of its own for each test: profile folders, home, lists copy and kept unlocks.
function freshPc() {
  const home = makeTempDir('aw-switchemu-pc-');
  process.env.APPDATA = path.join(home, 'AppData', 'Roaming');
  if (process.platform !== 'win32') {
    process.env.HOME = home;
    process.env.XDG_DATA_HOME = path.join(home, '.local', 'share');
    process.env.XDG_CONFIG_HOME = path.join(home, '.config');
  }
  lists._setCacheDir(path.join(home, 'aw', 'lists'));
  rules._setStoreDir(path.join(home, 'aw', 'unlocks'));
  return { home, appData: process.env.APPDATA };
}

async function withLists(defs = [hollowList()]) {
  await lists.refresh({ fetchImpl: fakeFetch(publish(defs)) });
}

const titlesOf = (byTitle) => Object.fromEntries([...byTitle].map(([titleId, found]) => [titleId, found.map((save) => save.profile).sort()]));

test("Ryujinx's save index names each save's game, profile and folder number", () => {
  const buf = imkvdb([
    { staticId: 0x8000000000000030n, saveId: 0x8000000000000030n },
    { staticId: 0x8000000000001040n, saveId: 0x8000000000001040n },
    { titleId: HOLLOW, saveId: 1, user: [1n, 0n] },
    { titleId: HOLLOW, saveId: 2, user: [2n, 0n] },
    { titleId: ODYSSEY, saveId: 3, kind: 3, user: [0n, 0n] },
    { titleId: '0100000000001000', saveId: 4 },
    { titleId: HOLLOW, saveId: 5, space: 0 },
  ]);
  // The account save sits where Ludonimbus found it in a real index: title id, user, kind, space.
  assert.deepEqual([...buf.subarray(0x130, 0x140)], [0x00, 0x80, 0xd4, 0x07, 0x30, 0x63, 0x00, 0x01, 1, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual([buf[0x150], buf[0x188]], [1, 1]);
  assert.deepEqual(saves.parseImkvdb(buf), [
    { titleId: HOLLOW, kind: 1, profile: '00000000000000010000000000000000', saveId: '0000000000000001' },
    { titleId: HOLLOW, kind: 1, profile: '00000000000000020000000000000000', saveId: '0000000000000002' },
    { titleId: ODYSSEY, kind: 3, profile: 'device', saveId: '0000000000000003' },
  ]);
});

test('a damaged index is refused rather than half read', () => {
  const good = imkvdb([{ titleId: HOLLOW, saveId: 1 }]);
  const huge = Buffer.from(good);
  huge.writeUInt32LE(0xffffffff, 8);
  assert.equal(saves.parseImkvdb(huge), null);
  const badTag = Buffer.from(good);
  badTag.write('IMEX', 12, 'latin1');
  assert.equal(saves.parseImkvdb(badTag), null);
  assert.equal(saves.parseImkvdb(Buffer.from('IMKV')), null);
  assert.equal(saves.parseImkvdb(Buffer.from('nothing like an index')), null);
});

test('a Ryujinx folder lists every profile and the device save, and reads ExtraData0 without an index', () => {
  const { appData } = freshPc();
  const root = ryujinx(path.join(appData, 'Ryujinx'), [
    { titleId: HOLLOW, saveId: 1, user: [1n, 0n] },
    { titleId: HOLLOW, saveId: 2, user: [2n, 0n] },
    { titleId: ODYSSEY, saveId: 3, kind: 3, user: [0n, 0n] },
  ]);
  const expected = { [HOLLOW]: ['00000000000000010000000000000000', '00000000000000020000000000000000'], [ODYSSEY]: ['device'] };
  const found = saves.findSaves();
  assert.deepEqual(titlesOf(found), expected);
  assert.equal(found.get(ODYSSEY)[0].dir, ryujinxSaveDir(root, 3));
  fs.rmSync(path.join(root, 'bis', 'system'), { recursive: true });
  assert.deepEqual(titlesOf(saves.findSaves()), expected);
});

test("the yuzu family: the old layout, Eden's newer one, and a NAND folder moved in the settings", () => {
  const { appData, home } = freshPc();
  const eden = path.join(appData, 'eden', 'nand', 'user', 'save');
  write(path.join(eden, '0000000000000000', USER, HOLLOW, 'user1.dat'), '{}');
  write(path.join(eden, '0000000000000000', '0'.repeat(32), ODYSSEY, 'File0.bin'), 'x');
  write(path.join(eden, 'account', UUID, HOLLOW, '0', 'user1.dat'), '{}');
  write(path.join(eden, 'device', ODYSSEY, '0', 'File0.bin'), 'x');
  const moved = path.join(home, 'Switch NAND');
  write(path.join(appData, 'citron', 'config', 'qt-config.ini'), `[Data%20Storage]\nnand_directory\\default=false\nnand_directory=${moved.split(path.sep).join('/')}/\n`);
  write(path.join(moved, 'user', 'save', '0000000000000000', USER, HOLLOW, 'user2.dat'), '{}');
  const found = saves.findSaves();
  assert.deepEqual(titlesOf(found), { [HOLLOW]: [USER, USER, UUID].sort(), [ODYSSEY]: ['device', 'device'] });
  assert.ok(found.get(HOLLOW).some((save) => save.dir === path.join(eden, 'account', UUID, HOLLOW, '0')));
  assert.ok(found.get(HOLLOW).some((save) => save.dir === path.join(moved, 'user', 'save', '0000000000000000', USER, HOLLOW)));
  assert.equal(saves.iniValue('[UI]\nnand_directory=no\n[Data Storage]\nnand_directory=\n', ['Data Storage'], 'nand_directory'), '');
});

test('a save Eden linked to the Ryujinx one is one save, read once', () => {
  const { appData } = freshPc();
  const root = ryujinx(path.join(appData, 'Ryujinx'), [{ titleId: HOLLOW, saveId: 1 }]);
  write(path.join(ryujinxSaveDir(root, 1), 'user1.dat'), hollowSave({ hasCharm: true }));
  const edenUser = path.join(appData, 'eden', 'nand', 'user', 'save', '0000000000000000', USER);
  fs.mkdirSync(edenUser, { recursive: true });
  fs.symlinkSync(ryujinxSaveDir(root, 1), path.join(edenUser, HOLLOW), process.platform === 'win32' ? 'junction' : 'dir');
  const found = saves.findSaves();
  assert.equal(found.get(HOLLOW).length, 1);
});

test('a portable install in a watched folder is found beside its program', () => {
  const { home } = freshPc();
  const games = path.join(home, 'Emulators');
  ryujinx(path.join(games, 'Ryujinx', 'portable'), [{ titleId: HOLLOW, saveId: 1 }]);
  write(path.join(games, 'eden', 'user', 'nand', 'user', 'save', '0000000000000000', USER, ODYSSEY, 'File0.bin'), 'x');
  const emulators = saves.findEmulators([games]);
  assert.deepEqual(emulators.map((e) => [e.family, e.dir]).sort(), [
    ['ryujinx', path.join(games, 'Ryujinx', 'portable')],
    ['yuzu', path.join(games, 'eden', 'user')],
  ]);
  assert.deepEqual(Object.keys(titlesOf(saves.findSaves([games]))).sort(), [ODYSSEY, HOLLOW].sort());
});

test('Ryubing installed as a Flatpak is found in its sandbox', LINUX_ONLY, () => {
  const { home } = freshPc();
  ryujinx(path.join(home, '.var', 'app', 'io.github.ryubing.Ryujinx', 'config', 'Ryujinx'), [{ titleId: HOLLOW, saveId: 1 }]);
  write(path.join(home, '.local', 'share', 'eden', 'nand', 'user', 'save', 'device', ODYSSEY, '0', 'File0.bin'), 'x');
  assert.deepEqual(Object.keys(titlesOf(saves.findSaves())).sort(), [ODYSSEY, HOLLOW].sort());
});

test('lists are downloaded once a day, checked one by one, and kept for offline use', async () => {
  const { home } = freshPc();
  const keyed = hollowList({ title_id: '0100A0001234E000', reader: 'es3', key_file: 'game.txt' });
  const unknown = hollowList({ title_id: '0100A0001234F000', reader: 'newformat' });
  const newer = hollowList({ title_id: '0100A00012350000' });
  const tampered = hollowList({ title_id: '0100A00012351000' });
  const wrongOffsets = hollowList({ title_id: '0100A00012352000', close_scan: false });
  const published = publish([hollowList(), keyed, unknown, newer, tampered, wrongOffsets], { meta: { '0100A00012350000.json': { min_app: '9.0.0' } } });
  published.bundle.files['0100A00012351000.json'] += ' ';
  const asked = [];
  const day = 24 * 60 * 60 * 1000;
  await lists.refresh({ fetchImpl: fakeFetch(published, asked), now: () => T0 * 1000 });
  assert.deepEqual(Object.keys(lists.allLists()), [HOLLOW]);
  assert.deepEqual(asked, [lists.INDEX_URL, lists.BUNDLE_URL]);
  await lists.refresh({ fetchImpl: fakeFetch(published, asked), now: () => T0 * 1000 + day / 2 });
  assert.equal(asked.length, 2, 'not asked again within a day');
  await lists.refresh({ fetchImpl: fakeFetch(published, asked), now: () => T0 * 1000 + 2 * day });
  assert.deepEqual(asked.slice(2), [lists.INDEX_URL], 'the same revision: no bundle download');
  const offline = async () => {
    throw new Error('getaddrinfo ENOTFOUND raw.githubusercontent.com');
  };
  await lists.refresh({ fetchImpl: offline, now: () => T0 * 1000 + 5 * day });
  assert.equal(lists.listFor(HOLLOW).name, 'Hollow Knight', 'offline, the copy answers');
  assert.ok(lists.cacheFile().startsWith(home));
  fs.writeFileSync(lists.cacheFile(), '{"rev": 1, "lists": ');
  assert.deepEqual(lists.allLists(), {}, 'a damaged copy reads as none');
});

test('a bundle of another revision than lists.json changes nothing', async () => {
  freshPc();
  await withLists();
  const next = publish([hollowList({ name: 'Renamed' })], { rev: 2 });
  next.bundle.rev = 3;
  await lists.refresh({ fetchImpl: fakeFetch(next), now: () => Date.now() + 3 * 24 * 60 * 60 * 1000 });
  assert.equal(lists.listFor(HOLLOW).name, 'Hollow Knight');
});

test("TrophyNX's engine unlocks exactly what a Hollow Knight-style save holds, and nothing on an empty save", () => {
  const { home } = freshPc();
  const def = hollowList();
  const played = write(path.join(home, 'save', 'user1.dat'), hollowSave({ hasCharm: true, charmsOwned: 3, falseKnightDefeated: true }));
  const { scores } = rules.scoreTitle(def, [path.dirname(played)], 0);
  assert.deepEqual([...scores].filter(([, r]) => r.met).map(([id]) => id), ['charm_first', 'boss_false_knight']);
  assert.deepEqual(scores.get('charm_20'), { met: false, value: 3, target: 20 });
  assert.equal(scores.has('t_launch'), false, 'launch rules stay locked: no emulator counts launches');
  const empty = path.join(home, 'empty');
  fs.mkdirSync(empty);
  assert.equal([...rules.scoreTitle(def, [empty], 0).scores.values()].filter((r) => r.met).length, 0);
  write(path.join(home, 'blank', 'user1.dat'), hollowSave({}));
  assert.equal([...rules.scoreTitle(def, [path.join(home, 'blank')], 0).scores.values()].filter((r) => r.met).length, 0);
});

test('play time comes from Ryujinx and Eden, and unlocks the hour rules', () => {
  const { appData } = freshPc();
  assert.equal(saves.timespanSeconds('1.02:03:04.5000000'), 93784);
  assert.equal(saves.timespanSeconds('00:59:59'), 3599);
  assert.equal(saves.timespanSeconds('-00:01:00'), 0);
  const root = ryujinx(path.join(appData, 'Ryujinx'), [{ titleId: HOLLOW, saveId: 1 }]);
  write(path.join(root, 'games', HOLLOW.toLowerCase(), 'gui', 'metadata.json'), JSON.stringify({ title: 'Hollow Knight', timespan_played: '00:30:00' }));
  const record = Buffer.alloc(32);
  record.writeBigUInt64LE(BigInt(`0x${ODYSSEY}`), 0);
  record.writeBigUInt64LE(60n, 8);
  record.writeBigUInt64LE(BigInt(`0x${HOLLOW}`), 16);
  record.writeBigUInt64LE(3700n, 24);
  write(path.join(appData, 'eden', 'play_time', 'playtime.bin'), record);
  fs.mkdirSync(path.join(appData, 'eden', 'nand'), { recursive: true });
  const emulators = saves.findEmulators();
  assert.equal(saves.playtimeSeconds(HOLLOW, emulators), 3700, 'the most any emulator counted');
  const { scores } = rules.scoreTitle(hollowList(), [], saves.playtimeSeconds(HOLLOW, emulators));
  assert.deepEqual(scores.get('t_hours_1'), { met: true, value: 1, target: 1 });
});

test('an unlock is kept for good, dated when first seen, when the save goes back or disappears', async () => {
  const { appData } = freshPc();
  await withLists();
  const root = ryujinx(path.join(appData, 'Ryujinx'), [{ titleId: HOLLOW, saveId: 1 }]);
  const file = write(path.join(ryujinxSaveDir(root, 1), 'user1.dat'), hollowSave({ hasCharm: true, charmsOwned: 4, grub2: true }));
  fs.utimesSync(file, T0, T0);
  const [record] = switchEmu.scan();
  assert.deepEqual([record.appid, record.source, record.data.type], [`switch-${HOLLOW}`, 'Switch emulator', 'switchEmu']);
  const expected = [
    { id: 'charm_first', achieved: true, earned_time: T0 },
    { id: 'grubs_10', achieved: false, earned_time: 0, CurProgress: 1, MaxProgress: 3 },
  ];
  assert.deepEqual(await switchEmu.getAchievements(record.data), expected);
  write(file, hollowSave({ hasCharm: false, grub2: true }));
  assert.deepEqual(await switchEmu.getAchievements(record.data), expected, 'a save that went back keeps the unlock');
  fs.rmSync(path.join(root, 'bis'), { recursive: true });
  const [kept] = switchEmu.scan();
  assert.deepEqual(kept.data.saveDirs, [], 'the game stays in the library without its save');
  assert.deepEqual((await switchEmu.getAchievements(kept.data)).filter((u) => u.achieved), [expected[0]]);
});

test('the library reads the source through its own reader, merged with a TrophyNX card of the same game', async () => {
  const { appData, home } = freshPc();
  await withLists();
  const root = ryujinx(path.join(appData, 'Ryujinx'), [{ titleId: HOLLOW, saveId: 1 }]);
  const file = write(path.join(ryujinxSaveDir(root, 1), 'user1.dat'), hollowSave({ hasCharm: true }));
  const [record] = switchEmu.scan();
  const game = await SOURCE_READERS.switchEmu.schema(record, { lang: 'french' });
  assert.deepEqual([game.name, game.appid, game.system, game.achievement.total], ['Hollow Knight', `switch-${HOLLOW}`, 'switch', 6]);
  assert.equal(SOURCE_READERS.switchEmu.fullArtFallback, true, 'covers come from SteamGridDB by name');
  assert.ok(achievementDataFiles([record]).includes(path.resolve(file)), 'a save written again is seen by the reuse check');

  const card = { appid: `switch-${HOLLOW}`, source: 'TrophyNX', data: { type: 'trophynx', dataDir: path.join(home, 'sd', 'switch', 'TrophyNX'), titleId: HOLLOW } };
  const merged = consolidateDiscoveryList([card, record]);
  assert.equal(merged.length, 1, 'one entry for a game played on a console and on an emulator');
  const emulatorSide = merged[0]._sources.find((source) => source.source === 'Switch emulator');
  const read = await readRecordUnlocks('trophynx', emulatorSide, game, { achievement: { lang: 'english' } }, {});
  assert.deepEqual(read.filter((u) => u.achieved).map((u) => u.id), ['charm_first'], 'read by its own reader on the card');
});

test('a Switch emulator game is a Nintendo console game: never launched, reset, or asked of Steam', () => {
  assert.equal(identity.libraryBadgeOf('Switch emulator'), 'nintendo');
  assert.equal(identity.isLaunchable('Switch emulator'), false);
  assert.equal(isInstalled({ dataType: 'switchEmu' }), true);
  assert.equal(portGameCounts([{ appid: `switch-${HOLLOW}`, source: 'Switch emulator' }]).switchEmu, 1);
  const { resettable, blocked } = classifySources([{ source: 'Switch emulator', path: 'C:\\Users\\x\\AppData\\Roaming\\Ryujinx\\bis\\user\\save\\0000000000000001\\0' }]);
  assert.deepEqual(resettable, []);
  assert.equal(blocked.length, 1);
});
