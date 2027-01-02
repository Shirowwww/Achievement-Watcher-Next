'use strict';

/*
  The PS4 Recomp watcher reads through the app's own parser, so what is checked here is the wiring:
  which folders are searched, that what is unlocked at start stays silent, that a new log line is
  announced with its name and grade, and that a port whose user folder does not exist yet is
  followed until its first log appears (real file system events, no stubbed watcher).
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { shortDelays } = require('../../test/helpers/shortDelays.js');

// The product's pauses (node-watch's flush, the two stable samples, the reset confirmation), shortened.
test.after(shortDelays({ 200: 20, 120: 20, 1000: 100 }));

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ps4recompwatch-'));
const realUserData = process.env.AW_USER_DATA;
const realAppData = process.env.APPDATA;
process.env.AW_USER_DATA = path.join(temp, 'userData');
process.env.APPDATA = path.join(temp, 'AppData');
require('../util/userData.js').resetCache();

const watcher = require(path.join(__dirname, '..', 'console', 'ps4RecompWatch.js'));
const fixture = require(path.join(__dirname, '..', '..', 'test', 'helpers', 'ps4Recomp.js'));
const { watchedFolders, groupsOf, handleChange, seedBaseline } = watcher._internal;
const discover = (configFile) => groupsOf(watcher._internal.discover(configFile));

const userDirDb = path.join(process.env.AW_USER_DATA, 'cfg', 'userdir.db');

test.after(() => {
  watcher.stop();
  if (realUserData === undefined) delete process.env.AW_USER_DATA;
  else process.env.AW_USER_DATA = realUserData;
  if (realAppData === undefined) delete process.env.APPDATA;
  else process.env.APPDATA = realAppData;
  fs.rmSync(temp, { recursive: true, force: true });
});

function context() {
  const sent = [];
  return {
    sent,
    options: {
      achievement: { lang: 'english' },
      achievement_source: { ps4recomp: true },
      notification: { notify: true, rumble: false },
      notification_transport: { mode: 'toast', websocket: false, winRT: true, balloon: false },
      notification_toast: { customToastAudio: '0', groupToast: false },
    },
    notify: async (payload) => {
      sent.push(payload);
    },
  };
}

// A Bloodborne port with its dump inside, logs in <port>/user.
function makeBloodborne(name) {
  const root = fixture.makePort(path.join(temp, name, 'Bloodborne'), 'bloodborne');
  fixture.makeGameDump(path.join(root, 'Game'));
  return root;
}

async function waitFor(check, timeoutMs = 8000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (check()) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return check();
}

test('only the enabled folders are searched, a port found twice is watched once', () => {
  const root = makeBloodborne('folders');
  const configFile = path.join(temp, 'folders.db');
  fs.writeFileSync(configFile, JSON.stringify([{ path: root, enabled: true }, path.join(temp, 'folders'), { path: path.join(temp, 'off'), enabled: false }]));
  assert.equal(watchedFolders(configFile).length, 2);
  const groups = discover(configFile);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].records.length, 1);
  assert.equal(groups[0].userDir, path.join(root, 'user'));
  assert.deepEqual(discover(path.join(temp, 'absent.db')), [], 'a missing folder list is empty, never an error');
});

test('what is unlocked at start is silent, a new line is announced with its grade', async () => {
  const root = makeBloodborne('lines');
  const log = fixture.write(path.join(root, 'user', 'trophies.log'), '1 1700000000\n');
  const [group] = discover(writeDb([root]));
  const [record] = group.records;
  const ctx = context();

  seedBaseline(record);
  await handleChange(record, ctx);
  assert.equal(ctx.sent.length, 0, 'the unlock present at start is not replayed');

  fs.appendFileSync(log, '2 1700000500\n0 17000');
  await handleChange(record, ctx);
  assert.equal(ctx.sent.length, 1, 'the unfinished line waits for its newline');
  assert.equal(ctx.sent[0].achievementDisplayName, 'Yharnam Sunrise');
  assert.equal(ctx.sent[0].gameDisplayName, 'Bloodborne');
  assert.equal(ctx.sent[0].source, 'PS4 Recomp');
  assert.equal(ctx.sent[0].trophyGrade, 'gold');
  assert.equal(ctx.sent[0].time, 1700000500);
  assert.ok(ctx.sent[0].icon && fs.existsSync(ctx.sent[0].icon), 'the icon is a local file');

  fs.appendFileSync(log, '00\n');
  fixture.write(path.join(root, 'user', 'last_run.log'), 'Runtime: trophy 2 unlocked\n');
  await handleChange(record, ctx);
  assert.deepEqual(ctx.sent.map((p) => p.trophyGrade), ['gold', 'platinum'], 'the same trophy in both logs is announced once');
});

// The fixtures share one NP id, and the unlock journal is kept per NP id: each test starts without one.
function writeDb(paths) {
  fs.rmSync(path.join(process.env.AW_USER_DATA, 'cache', 'ps4recomp'), { recursive: true, force: true });
  fs.mkdirSync(path.dirname(userDirDb), { recursive: true });
  fs.writeFileSync(userDirDb, JSON.stringify(paths.map((p) => ({ path: p, enabled: true }))));
  return userDirDb;
}

test('a port with no user folder yet is followed until its first trophies.log line', async () => {
  const root = makeBloodborne('live');
  writeDb([root]);
  const ctx = context();
  await watcher.start(ctx);
  try {
    // Give the parent watcher a moment to be armed before the folder appears.
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.mkdirSync(path.join(root, 'user'));
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.writeFileSync(path.join(root, 'user', 'trophies.log'), '1 1700000900\n');
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the first unlock written after start is announced');
    assert.equal(ctx.sent[0].achievementDisplayName, 'Hunter');
    assert.equal(ctx.sent[0].trophyGrade, 'bronze');

    fs.appendFileSync(path.join(root, 'user', 'trophies.log'), '2 1700001000\n');
    assert.ok(await waitFor(() => ctx.sent.length > 1), 'a later line in the now watched folder is announced too');
    assert.equal(ctx.sent[1].achievementDisplayName, 'Yharnam Sunrise');
  } finally {
    watcher.stop();
  }
});

test('a port writing its own trophy list is announced from unlocked.txt', async () => {
  const root = path.join(temp, 'tsv', 'CTR');
  const list = fixture.makeTrophyList(path.join(root, 'user'), { unlocked: '21 1792472145\r\n' });
  writeDb([root]);
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.appendFileSync(path.join(list, 'unlocked.txt'), '43 1792472177\r\n');
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'a new unlocked.txt line is announced');
    assert.equal(ctx.sent.length, 1, 'the unlock present at start is not replayed');
    assert.equal(ctx.sent[0].achievementDisplayName, 'Get off me!');
    assert.equal(ctx.sent[0].gameDisplayName, 'Crash Team Racing Nitro-Fueled');
    assert.equal(ctx.sent[0].trophyGrade, 'bronze');
    assert.equal(ctx.sent[0].time, 1792472177);
  } finally {
    watcher.stop();
  }
});

// #138: the folder appears with the first trophy ever earned, and each game has its own file.
test('the Nathan Drake Collection port is followed until its first trophyNN.txt line', async () => {
  const root = fixture.makeCollectionPort(path.join(temp, 'ndc', 'Uncharted-windows'));
  writeDb([root]);
  const groups = discover(userDirDb);
  assert.equal(groups.length, 1, 'the three games share one watched folder');
  assert.equal(groups[0].records.length, 3);
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const trophyDir = path.join(root, 'analysis', 'uncharted-user', 'trophy');
    fs.mkdirSync(trophyDir);
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.writeFileSync(path.join(trophyDir, 'trophy02.txt'), '1 1792644204\r\n');
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the first unlock written after start is announced');
    assert.equal(ctx.sent[0].gameDisplayName, 'Uncharted 2', 'by the game whose list file grew');
    assert.equal(ctx.sent[0].achievementDisplayName, 'Hunter');
    assert.equal(ctx.sent[0].time, 1792644204);

    fs.appendFileSync(path.join(trophyDir, 'trophy02.txt'), '2 1792645166\r\n');
    assert.ok(await waitFor(() => ctx.sent.length > 1), 'a later line is announced too');
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.deepEqual(ctx.sent.map((p) => [p.gameDisplayName, p.achievementName]), [['Uncharted 2', '1'], ['Uncharted 2', '2']], 'the other two games stay silent');
  } finally {
    watcher.stop();
  }
});

// Dragon's Crown Pro writes a snapshot per profile in user/trophy/<NP id>, a folder made on the first unlock.
test('a native port is followed until its first progress snapshot', async () => {
  const root = path.join(temp, 'dcp', 'Dragons Crown Pro');
  fixture.write(path.join(root, 'game', 'image', 'CUSA10454-1.01', 'boot.bin'), 'boot');
  fixture.write(path.join(root, 'trophy.key'), fixture.TEST_KEY);
  fixture.makeGameDump(path.join(root, 'game', 'prepared', 'CUSA10454-1.01'));
  writeDb([root]);
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const snapshots = path.join(root, 'user', 'trophy', fixture.NPCOMMID);
    fs.mkdirSync(snapshots, { recursive: true });
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.writeFileSync(path.join(snapshots, 'progress_user1.txt'), `DCP-TROPHIES 1\nnpcommid ${fixture.NPCOMMID}\nunlocked 2 1792512300\n`);
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the snapshot written after start is announced');
    assert.equal(ctx.sent[0].achievementDisplayName, 'Yharnam Sunrise');
    assert.equal(ctx.sent[0].time, 1792512300);
  } finally {
    watcher.stop();
  }
});

// bbport's runtime (Supermedo's Uncharted 0.3.15) writes <user>/trophy/<NP id>.log once a game earns its first trophy.
test('a port is followed until its first unlock in trophy/<NP id>.log', async () => {
  const root = makeBloodborne('nplog');
  fs.mkdirSync(path.join(root, 'user'), { recursive: true });
  writeDb([root]);
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const trophyDir = path.join(root, 'user', 'trophy');
    fs.mkdirSync(trophyDir, { recursive: true });
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.writeFileSync(path.join(trophyDir, `${fixture.NPCOMMID}.log`), '2 1792512300\n');
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the unlock written after start is announced');
    assert.equal(ctx.sent[0].achievementDisplayName, 'Yharnam Sunrise');
    assert.equal(ctx.sent[0].time, 1792512300);
  } finally {
    watcher.stop();
  }
});

// #266: Mevlock's launcher names a folder per game outside the port; the runtime appends to <user>/trophy/<NP id>.log.
test('an Uncharted game in a folder of its own is announced from its NP id log', async () => {
  const base = path.join(temp, 'mevlock', 'Games');
  const u1 = fixture.makeGameDump(path.join(base, 'Uncharted - Drakes Fortune', 'Game'), { titleId: 'CUSA02320', title: 'Uncharted 1', sets: [{ slot: 1, npcommid: 'NPWR09798_00', title: 'Uncharted 1' }] });
  const root = fixture.makePort(path.join(base, 'uncharted-windows'), 'uncharted');
  fixture.write(path.join(root, 'launcher_settings.json'), JSON.stringify({ game_dir: '', game_dir_u1: u1 }));
  const log = fixture.write(path.join(root, 'user', 'trophy', 'NPWR09798_00.log'), '5 1796340921\n');
  writeDb([root]);
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.appendFileSync(log, '1 1796344173\n');
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the unlock written after start is announced');
    assert.equal(ctx.sent.length, 1, 'the unlock already there at start stays silent');
    assert.equal(ctx.sent[0].appid, 'ps4recomp-NPWR09798_00');
    assert.equal(ctx.sent[0].achievementDisplayName, 'Hunter');
    assert.equal(ctx.sent[0].time, 1796344173);
  } finally {
    watcher.stop();
  }
});

// #266 again: a copy of the port in each game's folder, listed first, must not take the game from the copy played.
test('an Uncharted unlock is announced from the copy played when copies of the port are listed first', async () => {
  const base = path.join(temp, 'copies', 'Games');
  const u1 = fixture.makeGameDump(path.join(base, 'Uncharted - Drakes Fortune', 'Game'), { titleId: 'CUSA02320', title: 'Uncharted 1', sets: [{ slot: 1, npcommid: 'NPWR09798_00', title: 'Uncharted 1' }] });
  const copy = fixture.makePort(path.join(base, 'Uncharted - Drakes Fortune', 'Launcher'), 'uncharted');
  const root = fixture.makePort(path.join(base, 'uncharted-windows'), 'uncharted');
  fixture.settingsFile(process.env.APPDATA, 'uncharted-launcher', { game_dir_u1: u1 });
  const log = fixture.write(path.join(root, 'user', 'trophy', 'NPWR09798_00.log'), '5 1796340921\n');
  writeDb([copy, root]);
  const [group] = discover(userDirDb);
  assert.equal(group.records[0].data.installRoot, root, 'the copy whose log holds the unlocks');
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.appendFileSync(log, '1 1796344173\n');
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the unlock written after start is announced');
    assert.equal(ctx.sent.length, 1);
    assert.equal(ctx.sent[0].appid, 'ps4recomp-NPWR09798_00');
  } finally {
    watcher.stop();
    fs.rmSync(path.join(process.env.APPDATA, 'uncharted-launcher'), { recursive: true, force: true });
  }
});

// HayatoG's launchers start a new out/logs/run-<date>.log per session.
test('a new session log of a native port is announced, the old ones stay silent', async () => {
  const root = path.join(temp, 'tlg', 'port');
  const dump = fixture.makeGameDump(path.join(temp, 'tlg', 'game'));
  fixture.write(path.join(root, 'trophy.key'), fixture.TEST_KEY);
  fixture.write(path.join(root, 'out', 'boot-linked.bin'), 'linked');
  fixture.write(path.join(root, 'launcher', 'tlg_run.py'), "return base / 'tlg-launcher' / 'settings.json'\n");
  fixture.write(path.join(process.env.APPDATA, 'tlg-launcher', 'settings.json'), JSON.stringify({ game_dir: dump }));
  fixture.write(path.join(root, 'out', 'logs', 'run-20261020-101010.log'), 'Runtime: trophy 1 unlocked\n');
  writeDb([root]);
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.writeFileSync(path.join(root, 'out', 'logs', 'run-20261021-101010.log'), 'boot\nTrophies: trophy 2 unlocked\n');
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the unlock of the new session is announced');
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.deepEqual(ctx.sent.map((p) => p.achievementDisplayName), ['Yharnam Sunrise']);
  } finally {
    watcher.stop();
  }
});

// GOW3rehooked (#249) writes trophies.txt.<pid>.tmp, then renames it over _rehooked_/saves/trophies.txt.
test('a GOW3rehooked game is followed until its trophies.txt names a new trophy', async () => {
  const root = path.join(temp, 'rehooked', 'God of War III');
  fixture.makeGameDump(root);
  fixture.write(path.join(root, 'trophy.key'), fixture.TEST_KEY);
  fixture.write(path.join(root, 'eboot.bin'), 'elf');
  fs.mkdirSync(path.join(root, '_rehooked_', 'settings'), { recursive: true });
  writeDb([root]);
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const saves = path.join(root, '_rehooked_', 'saves');
    fs.mkdirSync(saves, { recursive: true });
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.writeFileSync(path.join(saves, 'trophies.txt.1234.tmp'), '2\n');
    fs.renameSync(path.join(saves, 'trophies.txt.1234.tmp'), path.join(saves, 'trophies.txt'));
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the trophy written after start is announced');
    assert.equal(ctx.sent[0].achievementDisplayName, 'Yharnam Sunrise');
    assert.ok(Math.abs(ctx.sent[0].time - Date.now() / 1000) < 60, 'no time in the file: the time it was seen');
  } finally {
    watcher.stop();
  }
});

test('a port set up by paths.ini is followed until its trophies.dat gains a trophy (#329)', async () => {
  const root = path.join(temp, 'setup', 'Resogun');
  const dump = fixture.makeGameDump(path.join(temp, 'setup', 'Dumps', 'CUSA00038'));
  fixture.write(path.join(root, 'trophy.key'), fixture.TEST_KEY);
  fixture.write(path.join(root, 'resogun.exe'), 'MZ');
  fixture.write(path.join(root, 'resogun-setup.exe'), 'MZ');
  fixture.write(path.join(root, 'paths.ini'), `[paths]\r\ngame=${dump}\r\n`);
  const record = (bits) => Buffer.from([bits, ...Array(15).fill(0)]);
  fixture.write(path.join(root, 'save', 'trophies.dat'), record(0b010));
  writeDb([root]);
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.writeFileSync(path.join(root, 'save', 'trophies.dat'), record(0b110));
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the trophy won after start is announced');
    assert.deepEqual(ctx.sent.map((sent) => sent.achievementDisplayName), ['Yharnam Sunrise'], 'the one already won stays silent');
  } finally {
    watcher.stop();
  }
});

test('the source switch turns the watcher off', async () => {
  const root = makeBloodborne('off');
  writeDb([root]);
  const ctx = context();
  ctx.options.achievement_source.ps4recomp = false;
  await watcher.start(ctx);
  fixture.write(path.join(root, 'user', 'trophies.log'), '1 1700000000\n');
  await new Promise((resolve) => setTimeout(resolve, 150));
  watcher.stop();
  assert.equal(ctx.sent.length, 0);
});

// The reported layout after a move: Jogos/Bloodborne holds bloodborne-pc and DATA/Bloodborne, the
// launcher's settings still name the dump on the old drive.
function makeMovedBloodborne(name) {
  const oldGroup = path.join(temp, name, 'C', 'Games', 'Bloodborne');
  fixture.makePort(path.join(oldGroup, 'bloodborne-pc'), 'bloodborne');
  fixture.write(path.join(process.env.APPDATA, 'bbport-launcher', 'settings.json'), JSON.stringify({ game_dir: fixture.makeGameDump(path.join(oldGroup, 'DATA', 'Bloodborne')) }));
  const library = path.join(temp, name, 'E', 'Jogos');
  fs.mkdirSync(library, { recursive: true });
  fs.renameSync(oldGroup, path.join(library, 'Bloodborne'));
  return { library, root: path.join(library, 'Bloodborne', 'bloodborne-pc') };
}

test('a port moved into a game library container, or known by its picked launcher, is watched at its new place', () => {
  const { library, root } = makeMovedBloodborne('moved');
  const db = writeDb([]);
  const libraryDb = path.join(path.dirname(db), 'librarydirs.db');
  const exeList = path.join(path.dirname(db), 'exeList.db');
  try {
    fs.writeFileSync(libraryDb, JSON.stringify([{ path: library, enabled: true }]));
    const [fromLibrary] = discover(db);
    assert.equal(fromLibrary && fromLibrary.userDir, path.join(root, 'user'), 'found one level down in the library');
    assert.equal(fromLibrary.records[0].data.dumpDir, path.join(library, 'Bloodborne', 'DATA', 'Bloodborne'));

    fs.rmSync(libraryDb);
    fs.writeFileSync(exeList, JSON.stringify([{ appid: 'local-df0d10c3', exe: path.join(root, 'Bloodborne.exe'), args: '' }]));
    const [fromPicked] = discover(db);
    assert.equal(fromPicked && fromPicked.userDir, path.join(root, 'user'), 'found through the launcher picked for a local entry');
  } finally {
    fs.rmSync(libraryDb, { force: true });
    fs.rmSync(exeList, { force: true });
    fs.rmSync(path.join(process.env.APPDATA, 'bbport-launcher'), { recursive: true, force: true });
  }
});

// EVAC creates user-data/<game>/<profile>/... with the first unlock of a profile.
test('an EVAC PS4 game is followed until its first unlocks.bin record, its Xbox neighbour ignored', async () => {
  const root = fixture.makeEvacCollection(path.join(temp, 'evac', 'EVAC'), { games: [{ id: 'kz2', backend: 'ps4', name: 'Killzone' }, { id: 'halo3', backend: 'xbox360' }] });
  writeDb([root]);
  const groups = discover(userDirDb);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].records[0].data.port, 'evac');
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const file = fixture.evacUnlockFile(root, 'kz2', 'default');
    fixture.write(file, fixture.evacUnlocks([[1, 1792644204]]));
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the first record written after start is announced');
    assert.deepEqual(ctx.sent.map((p) => [p.achievementDisplayName, p.time]), [['Hunter', 1792644204]]);

    fs.writeFileSync(file, fixture.evacUnlocks([[1, 1792644204], [2, 1792645166]]));
    assert.ok(await waitFor(() => ctx.sent.length > 1), 'the next record is announced too');
    assert.equal(ctx.sent[1].achievementDisplayName, 'Yharnam Sunrise');
  } finally {
    watcher.stop();
  }
});

// Lantern Engine marks a trophy recovered from an old save "own-save": imported, never announced.
test('a Lantern own-save row and its platinum stay silent, a row earned in play is announced', async () => {
  const root = path.join(temp, 'lantern', 'Lantern');
  const game = fixture.makeGameDump(path.join(temp, 'lantern', 'CUSA03173'), { titleId: 'CUSA03173' });
  fixture.makeLanternPackage(root, { appData: process.env.APPDATA, settings: { game_dir: game } });
  try {
    const log = fixture.write(path.join(root, 'user', 'trophies.log'), '');
    const [group] = discover(writeDb([root]));
    const [record] = group.records;
    const ctx = context();
    seedBaseline(record);

    fs.appendFileSync(log, '1 1700000100 own-save\n0 1700000100\n');
    await handleChange(record, ctx);
    assert.equal(ctx.sent.length, 0, 'a recovered trophy is not a new unlock');

    fs.appendFileSync(log, '2 1700000500 unlocked\n');
    await handleChange(record, ctx);
    assert.deepEqual(ctx.sent.map((p) => [p.achievementDisplayName, p.time]), [['Yharnam Sunrise', 1700000500]]);
  } finally {
    fs.rmSync(path.join(process.env.APPDATA, 'Lantern Engine'), { recursive: true, force: true });
  }
});
