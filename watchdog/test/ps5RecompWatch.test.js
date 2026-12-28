'use strict';

/*
  The PS5 Recomp watcher reads through the app's own parser, so what is checked here is the wiring:
  it watches the folder the library reads, what is unlocked at start stays silent, a new line in
  AnyPS5's unlock file is announced with its name, grade and date, and a port whose _trophy folder
  does not exist yet is followed until its first unlock (real events, the file renamed into place).
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ps5recompwatch-'));
const realUserData = process.env.AW_USER_DATA;
process.env.AW_USER_DATA = path.join(temp, 'userData');
require('../util/userData.js').resetCache();

const watcher = require(path.join(__dirname, '..', 'console', 'ps5RecompWatch.js'));
const appParser = require(path.join(__dirname, '..', '..', 'app', 'parser', 'ps5Recomp.js'));
const fixture = require(path.join(__dirname, '..', '..', 'test', 'helpers', 'ps5Recomp.js'));
const { discover, groupsOf, handleChange, seedBaseline } = watcher._internal;

const userDirDb = path.join(process.env.AW_USER_DATA, 'cfg', 'userdir.db');

test.after(() => {
  watcher.stop();
  if (realUserData === undefined) delete process.env.AW_USER_DATA;
  else process.env.AW_USER_DATA = realUserData;
  fs.rmSync(temp, { recursive: true, force: true });
});

function context(enabled = true) {
  const sent = [];
  return {
    sent,
    options: {
      achievement: { lang: 'english' },
      achievement_source: { ps5recomp: enabled },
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

// AnyPS5 writes <file>.tmp, then renames it over the record.
function renameUnlocks(run, unlocks) {
  const file = path.join(run, '_trophy', `${fixture.USER_ID}_0.txt`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const lines = Object.entries(unlocks).map(([id, seconds]) => `${id} ${fixture.unixToTick(seconds)}\n`);
  fs.writeFileSync(`${file}.tmp`, lines.join(''));
  fs.renameSync(`${file}.tmp`, file);
}

test('the watcher watches the folder the library reads, and a port found twice once', () => {
  const library = path.join(temp, 'agree');
  const root = path.join(library, 'PlayroomNative');
  const run = fixture.makePlayroom(root);
  const configFile = path.join(temp, 'agree.db');
  fs.writeFileSync(configFile, JSON.stringify([{ path: library, enabled: true }, root]));
  const records = discover(configFile);
  assert.equal(records.length, 1);
  assert.equal(records[0].appid, appParser.scan(library)[0].appid);
  assert.deepEqual(groupsOf(records).flatMap((group) => group.folders.map((folder) => folder.dir)), [path.join(run, '_trophy')]);
});

test('what is unlocked at start is silent, a new line is announced with its date', async () => {
  const run = fixture.makePlayroom(path.join(temp, 'lines', 'PlayroomNative'), { unlocks: { 1: 1793000000 } });
  const [record] = discover(writeDb([run]));
  const ctx = context();
  seedBaseline(record);
  await handleChange(record, ctx);
  assert.equal(ctx.sent.length, 0, 'the unlock present at start is not replayed');

  renameUnlocks(run, { 1: 1793000000, 2: 1793000500, 77: 1793000600 });
  await handleChange(record, ctx);
  assert.equal(ctx.sent.length, 1, 'trophy 77 is not on the list and is not announced');
  assert.equal(ctx.sent[0].achievementDisplayName, 'Secret Room');
  assert.equal(ctx.sent[0].gameDisplayName, "ASTRO's PLAYROOM");
  assert.equal(ctx.sent[0].source, 'PS5 Recomp');
  assert.equal(ctx.sent[0].appid, fixture.APPID);
  assert.equal(ctx.sent[0].trophyGrade, 'gold');
  assert.equal(ctx.sent[0].time, 1793000500);
});

test('a port with no _trophy folder yet is followed until its first unlock file', async () => {
  const run = fixture.makePlayroom(path.join(temp, 'live', 'PlayroomNative'));
  writeDb([run]);
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 300));
    renameUnlocks(run, { 1: 1793000900 });
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the first unlock written after start is announced');
    assert.equal(ctx.sent[0].achievementDisplayName, 'First Steps');
    assert.equal(ctx.sent[0].trophyGrade, 'bronze');
    await new Promise((resolve) => setTimeout(resolve, 300));
    renameUnlocks(run, { 1: 1793000900, 0: 1793001000 });
    assert.ok(await waitFor(() => ctx.sent.length > 1), 'a later rewrite of the now watched file is announced too');
    assert.equal(ctx.sent[1].trophyGrade, 'platinum');
    assert.equal(ctx.sent.length, 2, 'the first one is not replayed');
  } finally {
    watcher.stop();
  }
});

test('the source switched off watches nothing', async () => {
  const run = fixture.makePlayroom(path.join(temp, 'off', 'PlayroomNative'), { unlocks: { 1: 1793000000 } });
  writeDb([run]);
  await watcher.start(context(false));
  assert.equal(watcher._internal.watcherCount(), 0);
  watcher.stop();
});

test('a KytyPS5 unlock file caught cut keeps what was seen, so nothing is announced twice', async () => {
  const { engine } = fixture.makeKytyPort(path.join(temp, 'cut', 'Port'), path.join(temp, 'cut', 'Dump'));
  const [record] = discover(writeDb([path.join(temp, 'cut', 'Port')]));
  const file = path.join(engine, '_Trophies', fixture.TITLE_ID, 'trophies_1000_0.json');
  const ctx = context();
  seedBaseline(record);
  const whole = fs.readFileSync(file);
  for (const broken of ['', whole.subarray(0, whole.length / 2)]) {
    fs.writeFileSync(file, broken);
    await handleChange(record, ctx, file);
    fs.writeFileSync(file, whole);
    await handleChange(record, ctx, file);
    assert.deepEqual(ctx.sent, []);
  }
});
