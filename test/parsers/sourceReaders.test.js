'use strict';

/*
  What each record type says of itself in achievements.js SOURCE_READERS. A flag decides merges, art,
  the "installed only" filter and what is remembered, so a type that gains or loses one shows here.
*/

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const { previewWatchedFolder } = require('../../app/parser/achievements.js');
const { SOURCE_READERS, achievementDataFiles, menuOnlyDataFolders, mergeWatchedFolders, portRecordOwning } = require('../../app/parser/achievements.js')._internal;

const FLAGS = {
  official: ['epicOfficial', 'gogAccount', 'gogOfficial', 'rockstarOfficial', 'steamAPI', 'ubisoftOfficial', 'xboxPc'],
  accountLibrary: ['epicOfficial', 'xboxPc'],
  nativeNumericId: ['ea', 'x360profile', 'x360recomp', 'xenia'],
  borrowsCategories: ['ea', 'epicOfficial', 'gogAccount', 'gogOfficial', 'gogUniverseLan', 'lumaplay', 'runeUplay', 'ubisoftOfficial', 'uplay', 'xboxPc'],
  // shadps4 and kytyps5 are left out: a trophy folder without its game is no install.
  alwaysInstalled: ['greeny', 'psnLibrary', 'retroAchievements', 'rpcs3', 'socialclub', 'switchEmu', 'trophynx', 'x360profile', 'xenia'],
  manualAdopts: ['file', 'reg'],
  readAgain: ['cached', 'ea', 'manual', 'psnLibrary', 'retroAchievements'],
  trophynxList: ['switchEmu', 'trophynx'],
  firstCopyWins: ['ps3recomp', 'ps5recomp'],
};

for (const [flag, types] of Object.entries(FLAGS)) {
  test(`${flag} is set on the record types it was meant for`, () => {
    assert.deepEqual(Object.keys(SOURCE_READERS).filter((type) => SOURCE_READERS[type][flag]).sort(), types);
  });
}

test('each account that lists more than a card is compared under its own prefix', () => {
  const prefixes = Object.entries(SOURCE_READERS).filter(([, reader]) => reader.accountList).map(([type, reader]) => [type, reader.accountList.prefix]);
  assert.deepEqual(Object.fromEntries(prefixes), { ea: 'ea', epicOfficial: 'epic', xboxPc: 'xbox' });
});

test('a recompiled game claims its own folders, so none is listed again as an unknown install', () => {
  const claimed = (type, data) => SOURCE_READERS[type].claimedDirs({ data: { type, ...data } }).filter(Boolean);
  assert.deepEqual(claimed('meritline', { gameDir: 'g', claimedDirs: ['a', 'b'] }), ['g', 'a', 'b']);
  assert.deepEqual(claimed('meritline', { gameDir: 'g' }), ['g']);
  assert.deepEqual(claimed('recomplauncher', { installRoot: 'i' }), ['i']);
  assert.deepEqual(claimed('x360recomp', { gameDir: 'g' }), ['g']);
  assert.deepEqual(claimed('shadps4', { installRoot: 'i' }), ['i']);
  assert.deepEqual(claimed('shadps4', {}), []);
  assert.deepEqual(claimed('ps4recomp', { installRoot: 'i', dumpDir: 'd' }), ['i', 'd']);
  assert.deepEqual(claimed('ps3recomp', { installRoot: 'i', gameRoot: 'g' }), ['i', 'g']);
  assert.deepEqual(claimed('ps5recomp', { installRoot: 'i', stores: [{ root: 's' }] }), ['i', 's']);
});

test('an executable picked inside a port belongs to that port, never to an emulator', () => {
  const root = path.resolve('port');
  const exe = path.join(root, 'bin', 'game.exe');
  for (const [type, field] of [['ps4recomp', 'installRoot'], ['ps3recomp', 'installRoot'], ['ps5recomp', 'installRoot'], ['recomplauncher', 'installRoot'], ['x360recomp', 'gameDir'], ['pcports', 'root']]) {
    const record = { appid: type, data: { type, [field]: root } };
    assert.equal(portRecordOwning([record], exe), record, type);
    assert.equal(portRecordOwning([record], path.resolve('other', 'game.exe')), null, type);
  }
  assert.equal(portRecordOwning([{ appid: 'CUSA', data: { type: 'shadps4', installRoot: root } }, { appid: 'x' }], exe), null);
});

test('a legit Steam game is watched through the stats file Steam keeps for the account', () => {
  const data = { type: 'steamAPI', cachePath: 'stats', userID: { user: '42' } };
  const file = path.join('stats', 'UserGameStats_42_400.bin');
  assert.ok(achievementDataFiles([{ appid: '400', data }]).includes(file));
  assert.ok(achievementDataFiles([{ appid: '400', _sources: [{ data }] }]).includes(file), 'a source without its own id takes the game\'s');
  assert.ok(!achievementDataFiles([{ appid: '400', data: { type: 'steamAPI', cachePath: 'stats' } }]).some((name) => name.endsWith('.bin')));
});

test('a shared store is only ever offered by the right-click menu', () => {
  assert.deepEqual(menuOnlyDataFolders({ data: { type: 'meritline', dataDir: 'm' } }), [{ source: 'Meritline', path: 'm' }]);
  assert.deepEqual(menuOnlyDataFolders({ data: { type: 'meritline' } }), []);
  assert.deepEqual(menuOnlyDataFolders({ data: { type: 'file', path: 'p' } }), []);
  assert.deepEqual(menuOnlyDataFolders(null), []);
});

test('a PS3 or PS5 port in two watched folders is the first one', () => {
  const game = (type, from) => ({ appid: 'same', data: { type, from } });
  for (const type of ['ps3recomp', 'ps5recomp']) assert.deepEqual(mergeWatchedFolders([], [[game(type, 1)], [game(type, 2)]]).map((g) => g.data.from), [1]);
  assert.equal(mergeWatchedFolders([], [[game('rpcs3', 1)], [game('rpcs3', 2)]]).length, 2);
});

// Every folder reader replaced by one that only says it was asked, for one preview of an empty folder.
async function readersAsked(source) {
  const asked = [];
  const saved = Object.entries(SOURCE_READERS).map(([type, reader]) => [type, { ...reader }]);
  for (const [type, reader] of Object.entries(SOURCE_READERS)) {
    if (reader.claimFolder) reader.claimFolder = () => (asked.push(type), []);
    if (reader.portsIn) reader.portsIn = () => (asked.push(type), []);
  }
  try {
    await previewWatchedFolder(path.join(__dirname, 'no-such-folder'), source);
  } finally {
    for (const [type, reader] of saved) Object.assign(SOURCE_READERS[type], reader);
  }
  return asked;
}

const PORTS_OFF = { x360recomp: false, ps3recomp: false, ps5recomp: false };

test('a watched folder is tried by the readers whose switch is on, in a fixed order', async () => {
  assert.deepEqual(await readersAsked(PORTS_OFF), []);
  for (const [key, types] of Object.entries({
    rpcs3: ['rpcs3'], shadps4: ['shadps4'], kytyps5: ['kytyps5'], xenia: ['xenia', 'x360profile'], trophynx: ['trophynx'], xlln: ['xlln'],
    markerpatch: ['markerpatch', 'protoachievements'], madnesspatch: ['madnesspatch'], pcports: ['pcports'], ps4recomp: ['ps4recomp'],
  })) assert.deepEqual(await readersAsked({ ...PORTS_OFF, [key]: true }), types, key);
  const all = { rpcs3: true, shadps4: true, kytyps5: true, xenia: true, trophynx: true, xlln: true, markerpatch: true, madnesspatch: true, pcports: true, ps4recomp: true };
  assert.deepEqual(await readersAsked(all), [
    'rpcs3', 'shadps4', 'kytyps5', 'xenia', 'x360profile', 'trophynx', 'xlln', 'markerpatch', 'madnesspatch', 'protoachievements', 'pcports',
    'x360recomp', 'ps4recomp', 'ps3recomp', 'ps5recomp',
  ]);
});

test('an unset switch leaves the Xbox 360, PS3 and PS5 ports on, and the PS4 ones off', async () => {
  assert.deepEqual(await readersAsked({}), ['x360recomp', 'ps3recomp', 'ps5recomp']);
});
