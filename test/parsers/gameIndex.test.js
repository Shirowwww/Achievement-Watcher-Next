'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const tmp = makeTempDir('aw-gameindex-');
const userData = path.join(tmp, 'userData');
fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });

// Required before the data folder is known on purpose: the folder is resolved on each use.
const gameIndex = require('../../app/parser/gameIndex.js');
process.env.AW_USER_DATA = userData;
const { clearSafeCaches } = require('../../app/util/clearableCaches.js');

function readRows() {
  const file = path.join(userData, 'cfg', 'gameIndex.json');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

test('a metadata-only seed keeps the executable the generic seed already detected', () => {
  gameIndex.upsert({
    appid: 'uplay-971',
    name: 'Far Cry 4',
    binary: 'FarCry4.exe',
    icon: 'hash',
    source: 'Ubisoft Connect',
  });
  gameIndex.upsert({
    appid: 'uplay-971',
    name: 'Far Cry 4',
    binary: '',
    icon: 'hash',
    source: 'Ubisoft Connect',
    steamappid: '220240',
    uplayId: '971',
  });

  const row = readRows().find((g) => g.appid === 'uplay-971');
  assert.equal(row.binary, 'FarCry4.exe');
  assert.equal(row.steamappid, '220240');
  assert.equal(row.uplayId, '971');
});

test('an unchanged upsert does not rewrite the index file', () => {
  const file = path.join(userData, 'cfg', 'gameIndex.json');
  const before = fs.statSync(file).mtimeNs;
  gameIndex.upsert({
    appid: 'uplay-971',
    name: 'Far Cry 4',
    binary: 'FarCry4.exe',
    icon: 'hash',
    source: 'Ubisoft Connect',
    steamappid: '220240',
    uplayId: '971',
  });
  assert.equal(fs.statSync(file).mtimeNs, before);
});

test('a real binary change still updates the entry', () => {
  gameIndex.upsert({ appid: 'uplay-971', name: 'Far Cry 4', binary: 'FarCry4New.exe' });
  const row = readRows().find((g) => g.appid === 'uplay-971');
  assert.equal(row.binary, 'FarCry4New.exe');
});

test('clearing disposable caches keeps the last-known game identity', async () => {
  gameIndex.upsert({ appid: '480', name: 'Spacewar', binary: 'spacewar.exe' });
  fs.mkdirSync(path.join(userData, 'steam_cache', 'schema', 'english'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'steam_cache', 'schema', 'english', '480.db'), JSON.stringify({ name: 'Spacewar' }));

  await clearSafeCaches(userData);

  assert.equal(fs.existsSync(path.join(userData, 'steam_cache')), false);
  assert.equal(gameIndex.getName('480'), 'Spacewar');
});

test('an offline restart reads the persisted identity without metadata caches', () => {
  gameIndex.upsert({ appid: '620', name: 'Portal 2', binary: 'portal2.exe' });
  assert.equal(fs.existsSync(path.join(userData, 'steam_cache')), false, 'metadata remains offline');

  const modulePath = require.resolve('../../app/parser/gameIndex.js');
  delete require.cache[modulePath];
  const restartedGameIndex = require(modulePath);

  assert.equal(restartedGameIndex.getName('620'), 'Portal 2');
});

test('weak refresh names cannot replace a known title, but later metadata enrichment can', () => {
  gameIndex.upsert({ appid: '730', name: 'Counter-Strike 2', binary: 'cs2.exe' });
  const file = path.join(userData, 'cfg', 'gameIndex.json');
  const beforeWeakRefresh = fs.readFileSync(file, 'utf8');

  gameIndex.upsert({ appid: '730', name: '730', binary: 'cs2.exe' });
  gameIndex.upsert({ appid: '730', name: 'cs2', binary: 'cs2.exe' });
  gameIndex.upsert({ appid: '730', name: 'cs2.exe', binary: 'cs2.exe' });
  assert.equal(gameIndex.getName('730'), 'Counter-Strike 2');
  assert.equal(fs.readFileSync(file, 'utf8'), beforeWeakRefresh, 'weak identities do not rewrite the shared index');

  gameIndex.upsert({ appid: '730', name: 'Counter-Strike 2 - Anniversary Edition', binary: 'cs2.exe' });
  assert.equal(gameIndex.getName('730'), 'Counter-Strike 2 - Anniversary Edition');
});

test('reconcile clears the losing duplicate binary but keeps its identity row', () => {
  gameIndex.upsert({ appid: '1551360', name: 'Forza Horizon 5', binary: 'forzahorizon6.exe' });
  gameIndex.upsert({ appid: '2440510', name: 'Forza Horizon 6', binary: 'forzahorizon6.exe' });

  const cleared = gameIndex.reconcile([
    { appid: '1551360', name: 'Forza Horizon 5' },
    { appid: '2440510', name: 'Forza Horizon 6' },
  ]);
  assert.equal(cleared, 1);

  const winner = readRows().find((g) => g.appid === '2440510');
  const loser = readRows().find((g) => g.appid === '1551360');
  assert.equal(winner.binary, 'forzahorizon6.exe');
  assert.equal(loser.binary, '', 'the losing claim is cleared, not the entry');
  assert.equal(gameIndex.getName('1551360'), 'Forza Horizon 5', 'identity survives for offline rebuilds');
  assert.equal(gameIndex.reconcile([]), 0, 'a second pass has nothing left to clear');
});

test('reconcile clears a binary the detector now refuses, keeping the game row', () => {
  // AC Mirage was timed on DLSSTweaksConfig.exe, left in its folder after an uninstall.
  gameIndex.upsert({ appid: 'uplay-6100', name: "Assassin's Creed Mirage", binary: 'DLSSTweaksConfig.exe' });
  assert.ok(gameIndex.reconcile([{ appid: 'uplay-6100', name: "Assassin's Creed Mirage" }]) >= 1);
  const row = readRows().find((g) => g.appid === 'uplay-6100');
  assert.equal(row.binary, '');
  assert.equal(gameIndex.getName('uplay-6100'), "Assassin's Creed Mirage");
});

test('#259: reconcile clears an emulator seeded as a game, not a game that bundles one', () => {
  gameIndex.upsert({ appid: 'local-aaaa1111', name: 'Ryujinx', binary: 'Ryujinx.Ava.exe', source: 'Unconfigured' });
  gameIndex.upsert({ appid: 'local-bbbb2222', name: 'Bayonetta 2', binary: 'Cemu.exe', source: 'Unconfigured' });
  gameIndex.reconcile([{ appid: 'local-aaaa1111', name: 'Ryujinx' }, { appid: 'local-bbbb2222', name: 'Bayonetta 2' }]);
  assert.equal(readRows().find((g) => g.appid === 'local-aaaa1111').binary, '');
  assert.equal(readRows().find((g) => g.appid === 'local-bbbb2222').binary, 'Cemu.exe');
});

test('reconcile keeps a binary the user picked even when the detector would refuse its name', () => {
  gameIndex.upsert({ appid: 'manual-crash', name: 'Crash Bandicoot N. Sane Trilogy', binary: 'CrashBandicootNSaneTrilogy.exe', source: 'Manual' });
  gameIndex.reconcile([{ appid: 'manual-crash', name: 'Crash Bandicoot N. Sane Trilogy' }]);
  assert.equal(readRows().find((g) => g.appid === 'manual-crash').binary, 'CrashBandicootNSaneTrilogy.exe');
});

test('a losing binary claim is refused at seed time instead of churning through reconcile', () => {
  assert.equal(gameIndex.binaryClaimedByBetterMatch('1551360', 'Forza Horizon 5', 'forzahorizon6.exe'), true);
  assert.equal(gameIndex.binaryClaimedByBetterMatch('2440510', 'Forza Horizon 6', 'forzahorizon6.exe'), false, 'the current claimant keeps its own binary');
  assert.equal(gameIndex.binaryClaimedByBetterMatch('999', 'Some Game', 'unclaimed.exe'), false);
});

test('a scan batch persists many changed rows with one whole-index write', () => {
  const originalWrite = fs.writeFileSync;
  let indexWrites = 0;
  fs.writeFileSync = function countedWrite(file) {
    // The index is written whole to a temporary beside it, then renamed over it.
    if (path.basename(String(file)).startsWith('gameIndex.json')) indexWrites += 1;
    return originalWrite.apply(this, arguments);
  };
  try {
    gameIndex.beginBatch();
    for (let i = 0; i < 100; i++) {
      gameIndex.upsert({ appid: `batch-${i}`, name: `Batch Game ${i}`, binary: `batch-${i}.exe` });
    }
    assert.equal(indexWrites, 0, 'the index stays in memory while the scan is active');
    gameIndex.endBatch();
  } finally {
    fs.writeFileSync = originalWrite;
    gameIndex.endBatch();
  }
  assert.equal(indexWrites, 1);
  assert.equal(gameIndex.getName('batch-99'), 'Batch Game 99');
});

/*
  A "local-…" row is the placeholder an earlier scan wrote for an install it could not identify. Once
  the same folder resolves to a real Steam AppID the two carry the same title, so name similarity is
  a tie - and a tie used to leave the binary with the placeholder, which is how an identified game
  ended up with no binary at all and therefore no playtime and no live process match.
*/
test('an identified game takes its binary back from an unidentified placeholder', () => {
  gameIndex.upsert({ appid: 'local-53306f63', name: 'ZOMBI', binary: 'ZOMBI.exe', source: 'Unconfigured' });
  gameIndex.upsert({ appid: '339230', name: 'ZOMBI', binary: '', source: 'GBE Fork' });

  assert.equal(
    gameIndex.binaryClaimedByBetterMatch('339230', 'ZOMBI', 'ZOMBI.exe'),
    false,
    'the real AppID may claim the binary despite the identical name score'
  );

  gameIndex.upsert({ appid: '339230', name: 'ZOMBI', binary: 'ZOMBI.exe', source: 'GBE Fork' });
  const cleared = gameIndex.reconcile([
    { appid: '339230', name: 'ZOMBI' },
    { appid: 'local-53306f63', name: 'ZOMBI' },
  ]);
  assert.equal(cleared, 1);
  const rows = readRows();
  assert.equal(rows.find((r) => r.appid === '339230').binary, 'ZOMBI.exe');
  assert.equal(rows.find((r) => r.appid === 'local-53306f63').binary, '', 'the placeholder keeps its row, not the binary');
});

/*
  Issue #61: "The Lost Crown" (291710) and "Prince of Persia The Lost Crown" (2751000) both ship
  TheLostCrown.exe. Name similarity alone hands the file to the game with the shorter title, so the
  installed one lost its binary and its playtime went to a game that was never on the disk.
*/
test('a stale row loses a shared binary to the game the library actually has', () => {
  gameIndex.upsert({ appid: '291710', name: 'The Lost Crown', binary: 'TheLostCrown.exe' });
  assert.equal(
    gameIndex.binaryClaimedByBetterMatch('2751000', 'Prince of Persia The Lost Crown', 'TheLostCrown.exe', 'D:\\Games\\PoP\\TheLostCrown.exe'),
    false,
    'found on disk in its own folder: the claim is written even though the rival name matches better'
  );
  gameIndex.upsert({
    appid: '2751000',
    name: 'Prince of Persia The Lost Crown',
    binary: 'TheLostCrown.exe',
    exePath: 'D:\\Games\\PoP\\TheLostCrown.exe',
  });

  const cleared = gameIndex.reconcile([{ appid: '2751000', name: 'Prince of Persia The Lost Crown' }]);
  assert.equal(cleared, 1);
  const rows = readRows();
  assert.equal(rows.find((r) => r.appid === '2751000').binary, 'TheLostCrown.exe');
  assert.equal(rows.find((r) => r.appid === '2751000').exePath, 'D:\\Games\\PoP\\TheLostCrown.exe', 'the install path is persisted for the Watchdog');
  assert.equal(rows.find((r) => r.appid === '291710').binary, '', 'the row that is not in the library keeps its identity but not the file');
});

test('two installed games can keep one executable name when they live in different folders', () => {
  gameIndex.upsert({
    appid: '291710',
    name: 'The Lost Crown',
    binary: 'TheLostCrown.exe',
    exePath: 'C:\\Games\\The Lost Crown\\TheLostCrown.exe',
  });
  assert.equal(
    gameIndex.binaryClaimedByBetterMatch('2751000', 'Prince of Persia The Lost Crown', 'TheLostCrown.exe', 'D:\\Games\\PoP\\TheLostCrown.exe'),
    false
  );
  assert.equal(
    gameIndex.binaryClaimedByBetterMatch('2751000', 'Prince of Persia The Lost Crown', 'TheLostCrown.exe', 'c:/games/the lost crown/TheLostCrown.exe'),
    true,
    'the same file under another appid is one install, settled by name'
  );
  const cleared = gameIndex.reconcile([
    { appid: '291710', name: 'The Lost Crown' },
    { appid: '2751000', name: 'Prince of Persia The Lost Crown' },
  ]);
  assert.equal(cleared, 0, 'distinct folders: nothing to clear, the Watchdog matches by path');
  assert.equal(readRows().find((r) => r.appid === '291710').binary, 'TheLostCrown.exe');
  assert.equal(readRows().find((r) => r.appid === '2751000').binary, 'TheLostCrown.exe');
});

test('a name-only seed yields to a rival found on disk, and names decide when nobody has a path', () => {
  assert.equal(
    gameIndex.binaryClaimedByBetterMatch('7777', 'The Lost Crown Remastered', 'TheLostCrown.exe'),
    true,
    'no path of its own against a row with one: the guess stays out'
  );
  gameIndex.upsert({ appid: '1551360', name: 'Forza Horizon 5', binary: 'forzahorizon5.exe' });
  assert.equal(gameIndex.binaryClaimedByBetterMatch('8888', 'Forza Horizon 5 Deluxe', 'forzahorizon5.exe'), true);
  assert.equal(gameIndex.binaryClaimedByBetterMatch('1551360', 'Forza Horizon 5', 'forzahorizon5.exe', 'D:\\FH5\\forzahorizon5.exe'), false);
});

test('reconcile settles rows sharing one folder by name and leaves the other folder alone', () => {
  gameIndex.upsert({
    appid: 'local-aaaa',
    name: 'Prince of Persia The Lost Crown',
    binary: 'TheLostCrown.exe',
    exePath: 'D:\\Games\\PoP\\TheLostCrown.exe',
    source: 'Unconfigured',
  });
  const cleared = gameIndex.reconcile([
    { appid: '2751000', name: 'Prince of Persia The Lost Crown' },
    { appid: 'local-aaaa', name: 'Prince of Persia The Lost Crown' },
    { appid: '291710', name: 'The Lost Crown' },
  ]);
  assert.equal(cleared, 1);
  assert.equal(readRows().find((r) => r.appid === 'local-aaaa').binary, '', 'the placeholder in the same folder hands the file over');
  assert.equal(readRows().find((r) => r.appid === '2751000').binary, 'TheLostCrown.exe');
  assert.equal(readRows().find((r) => r.appid === '291710').binary, 'TheLostCrown.exe', 'the other folder is untouched');
});

test('configuredExe reads the launch executable recorded for an appid, and follows edits', () => {
  const file = path.join(userData, 'cfg', 'exeList.db');
  fs.writeFileSync(file, JSON.stringify([{ appid: 'c4763f23', exe: 'C:\\Games\\Alan Wake 2\\AlanWake2.exe', args: '-epicapp=x' }]));
  assert.equal(gameIndex.configuredExe('c4763f23'), 'C:\\Games\\Alan Wake 2\\AlanWake2.exe');
  assert.equal(gameIndex.configuredExe('missing'), '');

  fs.writeFileSync(file, JSON.stringify([{ appid: 'c4763f23', exe: 'D:\\Moved\\AlanWake2.exe', args: '' }, { appid: 'x' }]));
  const later = new Date(Date.now() + 5000);
  fs.utimesSync(file, later, later);
  assert.equal(gameIndex.configuredExe('c4763f23'), 'D:\\Moved\\AlanWake2.exe');
  fs.rmSync(file, { force: true });
});

test('a write that dies half way leaves the index as it was, with no temporary behind', () => {
  gameIndex.upsert({ appid: 'atomic-1', name: 'Atomic One', binary: 'atomic1.exe' });
  const file = path.join(userData, 'cfg', 'gameIndex.json');
  const before = fs.readFileSync(file, 'utf8');

  const originalRename = fs.renameSync;
  fs.renameSync = () => {
    throw Object.assign(new Error('disk gone'), { code: 'EIO' });
  };
  try {
    gameIndex.upsert({ appid: 'atomic-2', name: 'Atomic Two', binary: 'atomic2.exe' });
  } finally {
    fs.renameSync = originalRename;
  }

  assert.equal(fs.readFileSync(file, 'utf8'), before, 'the previous index is untouched');
  assert.deepEqual(fs.readdirSync(path.dirname(file)).filter((name) => name.endsWith('.tmp')), []);
});

test('games sharing one launcher keep the exe the user picked, through a scan seed and a reconcile', () => {
  const dir = 'D:\\Games\\Uncharted';
  const file = path.join(userData, 'cfg', 'exeList.db');
  fs.writeFileSync(file, JSON.stringify([{ appid: 'ps4-b', exe: `${dir}\\Uncharted.exe`, args: '', picked: true }]));
  const later = new Date(Date.now() + 9000);
  fs.utimesSync(file, later, later);
  const ids = ['ps4-a', 'ps4-b', 'ps4-c'];
  for (const appid of ids) gameIndex.remove(appid);
  for (const appid of ids) gameIndex.upsert({ appid, name: `Uncharted ${appid}`, binary: 'Uncharted.exe', exePath: `${dir}\\Uncharted.exe`, source: 'Unconfigured' });

  assert.equal(gameIndex.isPickedExe('ps4-b'), true);
  assert.equal(gameIndex.isPickedExe('ps4-a'), false);
  assert.equal(gameIndex.binaryClaimedByBetterMatch('ps4-b', 'Uncharted 3', 'Uncharted.exe', `${dir}\\Uncharted.exe`), false, 'the picked game is never turned away');
  assert.equal(gameIndex.binaryClaimedByBetterMatch('ps4-c', 'Uncharted', 'Uncharted.exe', `${dir}\\Uncharted.exe`), true, 'an automatic game does not take it from the picked one');

  gameIndex.reconcile(ids.map((appid) => ({ appid, name: `Uncharted ${appid}` })));
  const rows = readRows();
  assert.equal(rows.find((r) => r.appid === 'ps4-b').binary, 'Uncharted.exe', 'the picked game keeps its binary');
  assert.equal(rows.find((r) => r.appid === 'ps4-b').exePath, `${dir}\\Uncharted.exe`);
  fs.rmSync(file, { force: true });
});

test('a game the Watchdog adds during a scan survives the end of the scan', () => {
  const file = path.join(userData, 'cfg', 'gameIndex.json');
  gameIndex.beginBatch();
  gameIndex.upsert({ appid: 'scan-new', name: 'Found By The Scan', binary: 'scan.exe' });
  gameIndex.upsert({ appid: 'scan-gone', name: 'Removed By The Scan', binary: 'gone.exe' });
  const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
  const known = rows[0].appid;
  // The other process writes its own row meanwhile.
  fs.writeFileSync(file, JSON.stringify([...rows, { appid: 'watchdog-new', name: 'Started Meanwhile', binary: 'live.exe' }]));
  gameIndex.remove(known);
  gameIndex.endBatch();
  const ids = JSON.parse(fs.readFileSync(file, 'utf8')).map((row) => row.appid);
  assert.ok(ids.includes('watchdog-new'));
  assert.ok(ids.includes('scan-new'));
  assert.ok(!ids.includes(known), 'a row the scan removed stays removed');
});
