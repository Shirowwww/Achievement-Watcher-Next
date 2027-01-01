'use strict';

/*
  The PS3 Recomp watcher reads through the app's own parser, so what is checked here is the wiring:
  it watches the very folder the library reads, what is unlocked at start stays silent, a new
  unlock is announced with its name and grade, a half-written or broken file announces nothing,
  and a port whose trophies folder does not exist yet is followed until it does (real events).
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { shortDelays } = require('../../test/helpers/shortDelays.js');

// The product's pauses (node-watch's flush, the two stable samples, the reset confirmation), shortened.
test.after(shortDelays({ 200: 20, 120: 20, 1000: 100 }));

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ps3recompwatch-'));
const realUserData = process.env.AW_USER_DATA;
process.env.AW_USER_DATA = path.join(temp, 'userData');
require('../util/userData.js').resetCache();

const watcher = require(path.join(__dirname, '..', 'console', 'ps3RecompWatch.js'));
const appParser = require(path.join(__dirname, '..', '..', 'app', 'parser', 'ps3Recomp.js'));
const fixture = require(path.join(__dirname, '..', '..', 'test', 'helpers', 'ps3Recomp.js'));
const { discover, watchedFolders, groupsOf, handleChange, seedBaseline } = watcher._internal;

const userDirDb = path.join(process.env.AW_USER_DATA, 'cfg', 'userdir.db');

test.after(() => {
  watcher.stop();
  if (realUserData === undefined) delete process.env.AW_USER_DATA;
  else process.env.AW_USER_DATA = realUserData;
  fs.rmSync(temp, { recursive: true, force: true });
});

function context() {
  const sent = [];
  return {
    sent,
    options: {
      achievement: { lang: 'english' },
      achievement_source: { ps3recomp: true },
      notification: { notify: true, rumble: false },
      notification_transport: { mode: 'toast', websocket: false, winRT: true, balloon: false },
      notification_toast: { customToastAudio: '0', groupToast: false },
    },
    notify: async (payload) => {
      sent.push(payload);
    },
  };
}

function writeDb(paths) {
  fs.mkdirSync(path.dirname(userDirDb), { recursive: true });
  fs.writeFileSync(userDirDb, JSON.stringify(paths.map((p) => ({ path: p, enabled: true }))));
  return userDirDb;
}

async function waitFor(check, timeoutMs = 8000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (check()) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return check();
}

const progressOf = (root) => path.join(root, 'gamedata', 'trophies', 'NPWR00104.json');

test('the watcher watches the folder the library reads, and a port found twice once', () => {
  const library = path.join(temp, 'agree');
  const root = path.join(library, 'Odyssey');
  fixture.makePort(root);
  const configFile = path.join(temp, 'agree.db');
  fs.writeFileSync(configFile, JSON.stringify([{ path: library, enabled: true }, root, { path: path.join(temp, 'off'), enabled: false }]));
  assert.equal(watchedFolders(configFile).length, 2);
  const records = discover(configFile);
  assert.equal(records.length, 1);
  const [library_] = appParser.scan(library);
  assert.equal(records[0].appid, library_.appid);
  assert.deepEqual(groupsOf(records).flatMap((group) => group.folders.map((folder) => folder.dir)), [path.dirname(library_.data.progressFile)]);
  assert.deepEqual(discover(path.join(temp, 'absent.db')), [], 'a missing folder list is empty, never an error');
});

test('what is unlocked at start is silent, a new unlock is announced, a broken file announces nothing', async () => {
  const root = path.join(temp, 'lines', 'Odyssey');
  fixture.makePort(root);
  fixture.writeUnlocks(progressOf(root), [{ id: 1, timestamp: 1793000000 }]);
  const [record] = discover(writeDb([root]));
  const ctx = context();
  seedBaseline(record);
  await handleChange(record, ctx);
  assert.equal(ctx.sent.length, 0, 'the unlock present at start is not replayed');

  fixture.write(progressOf(root), '{"trophies": [ { "id": 1, "timest');
  await handleChange(record, ctx);
  fixture.write(progressOf(root), 'garbage');
  await handleChange(record, ctx);
  assert.equal(ctx.sent.length, 0, 'a file being rewritten is neither an unlock nor a relock');

  fixture.writeUnlocks(progressOf(root), [{ id: 1, timestamp: 1793000000 }, { id: 2, timestamp: 1793000500 }, { id: 77, timestamp: 1793000600 }]);
  await handleChange(record, ctx);
  assert.equal(ctx.sent.length, 1, 'trophy 77 is not on the list and is not announced');
  assert.equal(ctx.sent[0].achievementDisplayName, 'Secret Ending');
  assert.equal(ctx.sent[0].gameDisplayName, fixture.TITLE);
  assert.equal(ctx.sent[0].source, 'PS3 Recomp');
  assert.equal(ctx.sent[0].trophyGrade, 'gold');
  assert.equal(ctx.sent[0].time, 1793000500);
  assert.ok(ctx.sent[0].icon && fs.existsSync(ctx.sent[0].icon), 'the icon is a local file');
});

test('a port with no trophies folder yet is followed until its first unlock file', async () => {
  const root = path.join(temp, 'live', 'Odyssey');
  fixture.makePort(root);
  writeDb([root]);
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.mkdirSync(path.join(root, 'gamedata', 'trophies'), { recursive: true });
    await new Promise((resolve) => setTimeout(resolve, 100));
    fixture.writeUnlocks(progressOf(root), [{ id: 1, timestamp: 1793000900 }]);
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the first unlock written after start is announced');
    assert.equal(ctx.sent[0].achievementDisplayName, 'First Step');
    assert.equal(ctx.sent[0].trophyGrade, 'bronze');
    fixture.writeUnlocks(progressOf(root), [{ id: 1, timestamp: 1793000900 }, { id: 0, timestamp: 1793001000 }]);
    assert.ok(await waitFor(() => ctx.sent.length > 1), 'a later rewrite of the now watched file is announced too');
    assert.equal(ctx.sent[1].trophyGrade, 'platinum');
  } finally {
    watcher.stop();
  }
});

test("a RACiT set's trophies.txt is watched where it is installed, a new line announced (#210)", async () => {
  const root = path.join(temp, 'racit', 'RACiT');
  const dir = fixture.makeInstalledSet(root, { unlocks: [[1, 1795094976]] });
  writeDb([root]);
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    fixture.writeInstalledUnlocks(dir, [[1, 1795094976], [2, 1795095428]]);
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the unlock written after start is announced');
    assert.equal(ctx.sent.length, 1, 'the unlock present at start is not replayed');
    assert.equal(ctx.sent[0].achievementDisplayName, 'Secret Ending');
    assert.equal(ctx.sent[0].trophyGrade, 'gold');
    assert.equal(ctx.sent[0].time, 1795095428);
  } finally {
    watcher.stop();
  }
});

test('a RecompLauncher port on a disc image is followed in <data>/user/trophies, a new tick row announced', async () => {
  const root = path.join(temp, 'launcher', 'Odyssey');
  const port = fixture.makeLauncherPort(root, { disc: 'iso' });
  writeDb([root]);
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.mkdirSync(port.trophies, { recursive: true });
    await new Promise((resolve) => setTimeout(resolve, 100));
    fixture.writeTicks(port.progressFile, [[2, 1795100000]]);
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the first unlock written after start is announced');
    assert.equal(ctx.sent[0].achievementDisplayName, 'Secret Ending');
    assert.equal(ctx.sent[0].time, 1795100000);
    fixture.writeTicks(port.progressFile, [[2, 1795100000], [1, 1795100060]]);
    assert.ok(await waitFor(() => ctx.sent.length > 1), 'a trophy added to the json later is announced too');
    assert.equal(ctx.sent.length, 2, 'the first one is not replayed');
    assert.equal(ctx.sent[1].achievementDisplayName, 'First Step');
    assert.equal(ctx.sent[1].trophyGrade, 'bronze');
  } finally {
    watcher.stop();
  }
});

test("Puppeteer: Recompiled (#328) is followed in the gamedata beside its saves, from its first unlock", async () => {
  const root = path.join(temp, 'puppeteer', 'Puppeteer');
  const port = fixture.makePuppeteerPort(root);
  writeDb([root]);
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    fixture.writeUnlocks(port.progressFile, [{ id: 2, timestamp: 1798780685 }]);
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the folder did not exist when the watch began');
    assert.equal(ctx.sent.length, 1);
    assert.equal(ctx.sent[0].achievementDisplayName, 'Secret Ending');
    assert.equal(ctx.sent[0].time, 1798780685);
  } finally {
    watcher.stop();
  }
});

test('a set beside its unlock json (God of War: Ascension, #263) is watched, a new unlock announced', async () => {
  const root = path.join(temp, 'ascension', 'ascension');
  const trophies = path.join(root, 'gamedata', 'trophies');
  const dir = path.join(trophies, 'NPWR00802_00');
  const source = path.join(__dirname, '..', '..', 'test', 'fixtures', 'ps3recomp-ascension');
  for (const file of ['TROPCONF.SFM', 'TROP.SFM']) fixture.write(path.join(dir, file), fs.readFileSync(path.join(source, file)));
  const json = path.join(trophies, 'NPWR00802.json');
  fixture.writeUnlocks(json, [{ id: 2, timestamp: 1796543194 }]);
  writeDb([root]);
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    fixture.writeUnlocks(json, [{ id: 2, timestamp: 1796543194 }, { id: 3, timestamp: 1796543810 }]);
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the unlock written after start is announced');
    assert.equal(ctx.sent.length, 1, 'the unlock present at start is not replayed');
    assert.equal(ctx.sent[0].gameDisplayName, 'God of War: Ascension');
    assert.equal(ctx.sent[0].time, 1796543810);
  } finally {
    watcher.stop();
  }
});

test("a port's game/gamedata JSON beside its RPCS3-style copy (inFAMOUS 2, #280) is watched, a new unlock announced", async () => {
  const root = path.join(temp, 'infamous', 'port');
  const { trophies } = fixture.makeGamedataCopy(path.join(root, 'game', 'gamedata'), { unlocks: [[1, 1797090920]] });
  const json = path.join(trophies, 'NPWR00104.json');
  writeDb([root]);
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    fixture.writeUnlocks(json, [{ id: 1, timestamp: 1797090920 }, { id: 2, timestamp: 1797091000 }]);
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the unlock written after start is announced');
    assert.equal(ctx.sent.length, 1, 'the unlock present at start is not replayed');
    assert.equal(ctx.sent[0].achievementDisplayName, 'Secret Ending');
    assert.equal(ctx.sent[0].time, 1797091000);
  } finally {
    watcher.stop();
  }
});

test("a collection port's userdata/trophies/<set>.txt (God of War Collection PC, #297) is watched per game, a new line announced", async () => {
  const library = path.join(temp, 'gowc');
  const discPath = path.join(library, 'discs', 'GoWC');
  fixture.makeCollectionDisc(discPath);
  const reporter = path.join(__dirname, '..', '..', 'test', 'fixtures', 'ps3recomp-gowc');
  const read = (set) => fs.readFileSync(path.join(reporter, `${set}.txt`));
  const root = path.join(library, 'GoWC');
  const trophies = fixture.makeUserdataPort(root, { disc: discPath, files: { 'NPWR00950_00.txt': read('NPWR00950_00'), 'NPWR00951_00.txt': read('NPWR00951_00') } });
  writeDb([library]);
  const records = discover();
  assert.equal(records.length, 2);
  assert.deepEqual(groupsOf(records).flatMap((group) => group.folders.map((folder) => folder.dir)), [trophies], 'one watch serves both games');
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    // As the port saves: beside the file, then renamed over it.
    const file = path.join(trophies, 'NPWR00951_00.txt');
    fs.writeFileSync(`${file}.new`, Buffer.concat([read('NPWR00951_00'), Buffer.from('12 1797490000\n')]));
    fs.renameSync(`${file}.new`, file);
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the unlock written after start is announced');
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(ctx.sent.length, 1, 'neither game replays what it held at start');
    assert.equal(ctx.sent[0].appid, 'ps3recomp-NPWR00951_00');
    assert.equal(ctx.sent[0].gameDisplayName, 'God of War II');
    assert.equal(ctx.sent[0].achievementDisplayName, 'Trophy 12');
    assert.equal(ctx.sent[0].time, 1797490000);
  } finally {
    watcher.stop();
  }
});

test("K2XPC's userdata/dev_hdd0/home/<user>/trophy/<set>.txt (Killzone 2, #307) is watched, a new line announced", async () => {
  const root = path.join(temp, 'k2xpc', 'K2XPC');
  const { trophies } = fixture.makeK2xpcPort(root, { files: { [`${fixture.K2XPC_SET}.txt`]: '1 1797858057\n' } });
  writeDb([path.dirname(root)]);
  const records = discover();
  assert.equal(records.length, 1);
  assert.deepEqual(groupsOf(records).flatMap((group) => group.folders.map((folder) => folder.dir)), [trophies]);
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    const file = path.join(trophies, `${fixture.K2XPC_SET}.txt`);
    fs.writeFileSync(`${file}.new`, '1 1797858057\n2 1797858100\n');
    fs.renameSync(`${file}.new`, file);
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the unlock written after start is announced');
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(ctx.sent.length, 1, 'what the file held at start is not replayed');
    assert.equal(ctx.sent[0].appid, `ps3recomp-${fixture.K2XPC_SET}`);
    assert.equal(ctx.sent[0].gameDisplayName, 'Killzone 2');
    assert.equal(ctx.sent[0].time, 1797858100);
  } finally {
    watcher.stop();
  }
});

test('the source switched off watches nothing', async () => {
  const ctx = context();
  ctx.options.achievement_source.ps3recomp = false;
  await watcher.start(ctx);
  assert.equal(watcher._internal.watcherCount(), 0);
  watcher.stop();
});
