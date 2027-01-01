'use strict';

/*
  A Switch emulator writes a game's save again: what the game held when watching began stays
  quiet, what it earned since is announced once with its list's words, and a save first seen with
  many unlocks was copied in, not played. Every save and list here is synthetic.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { shortDelays } = require('../../test/helpers/shortDelays.js');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-switchemuwatch-'));
process.env.AW_USER_DATA = path.join(temp, 'userdata');
process.env.APPDATA = path.join(temp, 'AppData', 'Roaming');
if (process.platform !== 'win32') {
  process.env.HOME = temp;
  process.env.XDG_DATA_HOME = path.join(temp, '.local', 'share');
  process.env.XDG_CONFIG_HOME = path.join(temp, '.config');
}
process.on('exit', () => fs.rmSync(temp, { recursive: true, force: true }));

const { HOLLOW, ODYSSEY, USER, write, ryujinx, ryujinxSaveDir, ryujinxMetadata, hollowSave, hollowList, publish, fakeFetch } = require('../../test/helpers/switchEmu.js');
const lists = require('../../app/parser/switchEmuLists.js');
const switchEmuWatch = require('../console/switchEmuWatch.js');
const { withCompletionPopup } = require('../util/completionPopup.js');
const { discover, seed, handleRecord, flush } = switchEmuWatch._internal;

const ctx = (calls, sources = { switchEmu: true }) => ({
  options: {
    achievement: { lang: 'english' },
    achievement_source: sources,
    notification: { notify: true, rumble: false },
    notification_transport: { mode: 'toast', websocket: false, winRT: true, balloon: false },
    notification_toast: { customToastAudio: '0', groupToast: false },
  },
  notify: async (payload) => calls.push(payload),
});

// Odyssey's list here has twelve flags, enough for a save copied in whole.
const manyFlags = {
  title_id: ODYSSEY,
  name: 'Super Mario Odyssey',
  reader: 'json',
  save_files: ['save.json'],
  achievements: Array.from({ length: 12 }, (_, i) => ({ id: `moon_${i}`, name: `Moon ${i}`, points: 5, rule: { type: 'flag', path: `moons/m${i}`, target: 1 } })),
};

// A game first played on an emulator installed while the Watchdog runs, then by a second profile.
const LATE = '0100A00012340000';
const lateList = {
  title_id: LATE,
  name: 'Late Game',
  reader: 'json',
  save_files: ['save.json'],
  achievements: ['a', 'b', 'c'].map((flag) => ({ id: `flag_${flag}`, name: `Flag ${flag}`, points: 5, rule: { type: 'flag', path: `flags/${flag}`, target: 1 } })),
};

// A game a second profile brings an old save of: many unlocks at once are not new play.
const SHARED = '0100A00056780000';
const sharedList = {
  title_id: SHARED,
  name: 'Shared Game',
  reader: 'json',
  save_files: ['save.json'],
  achievements: Array.from({ length: 12 }, (_, i) => ({ id: `star_${i}`, name: `Star ${i}`, points: 5, rule: { type: 'flag', path: `stars/s${i}`, target: 1 } })),
};

// Games whose lists reach the app after the Watchdog started: an old save then, a first play.
const OLD_SAVE = '0100A0009ABC0000';
const FIRST_PLAY = '0100A000DEF00000';
const flagList = (titleId, name) => ({
  title_id: titleId,
  name,
  reader: 'json',
  save_files: ['save.json'],
  achievements: ['a', 'b', 'c'].map((flag) => ({ id: `flag_${flag}`, name: `Flag ${flag}`, points: 5, rule: { type: 'flag', path: `flags/${flag}`, target: 1 } })),
});

const root = ryujinx(path.join(process.env.APPDATA, 'Ryujinx'), [{ titleId: HOLLOW, saveId: 1 }]);
const saveFile = path.join(ryujinxSaveDir(root, 1), 'user1.dat');
const config = path.join(temp, 'userdir.db');
fs.writeFileSync(config, '[]');

test.before(async () => {
  await lists.refresh({ fetchImpl: fakeFetch(publish([hollowList(), manyFlags, lateList, sharedList, flagList(OLD_SAVE, 'Old Save'), flagList(FIRST_PLAY, 'First Play')])) });
});

// The save settle (1.5 s in the product) is shortened; the quiet waits below stay well past it.
const restoreDelays = shortDelays({ 200: 20, 120: 20, 1500: 100 });
test.after(restoreDelays);

const byId = (calls) => calls.map((c) => c.achievementName);

test('what a save held when watching began is quiet; an unlock earned after is announced once', async () => {
  write(saveFile, hollowSave({ hasCharm: true }));
  const [record] = discover(config);
  assert.equal(record.appid, `switch-${HOLLOW}`);
  const calls = [];
  seed(record);
  await handleRecord(record, ctx(calls));
  assert.deepEqual(calls, [], 'no backlog on the first look');

  write(saveFile, hollowSave({ hasCharm: true, falseKnightDefeated: true }));
  await handleRecord(record, ctx(calls));
  assert.deepEqual(
    calls.map((c) => [c.source, c.appid, c.gameDisplayName, c.achievementName, c.achievementDisplayName, c.trophyGrade]),
    [['Switch emulator', `switch-${HOLLOW}`, 'Hollow Knight', 'boss_false_knight', 'Armour Without a Knight', 'gold']]
  );
  assert.deepEqual([calls[0].completion.unlocked, calls[0].completion.total], [2, 6]);

  const again = [];
  await handleRecord(record, ctx(again));
  assert.deepEqual(again, [], 'the same save read twice announces nothing');
});

test('a game first seen with many unlocks was copied in: baselined, not announced', async () => {
  const saveRoot = path.join(process.env.APPDATA, 'eden', 'nand', 'user', 'save', 'device', ODYSSEY, '0');
  const moons = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`m${i}`, 1]));
  write(path.join(saveRoot, 'save.json'), JSON.stringify({ moons }));
  const record = discover(config).find((r) => r.data.titleId === ODYSSEY);
  const calls = [];
  await handleRecord(record, ctx(calls));
  assert.deepEqual(calls, []);
  write(path.join(saveRoot, 'save.json'), JSON.stringify({ moons: { ...moons, m11: 1 } }));
  await handleRecord(record, ctx(calls));
  assert.deepEqual(byId(calls), ['moon_11'], 'only what came after the copy');
});

function edenPlaytime(seconds) {
  const record = Buffer.alloc(16);
  record.writeBigUInt64LE(BigInt(`0x${HOLLOW}`), 0);
  record.writeBigUInt64LE(BigInt(seconds), 8);
  write(path.join(process.env.APPDATA, 'eden', 'play_time', 'playtime.bin'), record);
}

test("Eden's play time is announced when it passes an hour mark, not each time it is rewritten", async () => {
  edenPlaytime(3500);
  const record = discover(config).find((r) => r.data.titleId === HOLLOW);
  seed(record);
  const calls = [];
  edenPlaytime(3530);
  await flush([], true, ctx(calls));
  assert.deepEqual(calls, []);
  edenPlaytime(3610);
  await flush([], true, ctx(calls));
  assert.deepEqual(byId(calls), ['t_hours_1']);
});

async function waitFor(condition, ms = 10000) {
  const end = Date.now() + ms;
  while (Date.now() < end && !condition()) await new Promise((resolve) => setTimeout(resolve, 50));
}

test('the running watcher announces a save the emulator writes, and only that', async () => {
  const calls = [];
  try {
    await switchEmuWatch.start(ctx(calls));
    await new Promise((resolve) => setTimeout(resolve, 180));
    assert.deepEqual(calls, [], 'starting announces nothing already earned');
    write(saveFile, hollowSave({ hasCharm: true, falseKnightDefeated: true, charmsOwned: 20 }));
    await waitFor(() => calls.length > 0);
    await new Promise((resolve) => setTimeout(resolve, 100));
  } finally {
    switchEmuWatch.stop();
  }
  assert.deepEqual(byId(calls), ['charm_20']);
});

test('the watcher stays off when its switch is off', async () => {
  const calls = [];
  await switchEmuWatch.start(ctx(calls, { switchEmu: false }));
  write(saveFile, hollowSave({ hasCharm: true, falseKnightDefeated: true, charmsOwned: 20, grub1: 1, grub2: 1, grub3: 1 }));
  await new Promise((resolve) => setTimeout(resolve, 180));
  switchEmuWatch.stop();
  assert.deepEqual(calls, []);
});

const citronSave = (user) => path.join(process.env.APPDATA, 'citron', 'nand', 'user', 'save', '0000000000000000', user, LATE, 'save.json');
const OTHER_USER = '00000000000000020000000000000000';

test('an emulator installed after the Watchdog started is watched, and its unlock carries the game progress', async () => {
  const calls = [];
  const base = ctx(calls);
  const withProgress = { ...base, notify: withCompletionPopup(async (payload) => void calls.push(payload), () => base.options) };
  assert.equal(fs.existsSync(path.join(process.env.APPDATA, 'citron')), false);
  try {
    await switchEmuWatch.start(withProgress);
    await new Promise((resolve) => setTimeout(resolve, 150));
    write(citronSave(USER), JSON.stringify({ flags: { a: 1 } }));
    await waitFor(() => calls.length > 0);
    await new Promise((resolve) => setTimeout(resolve, 100));
  } finally {
    switchEmuWatch.stop();
  }
  assert.deepEqual(byId(calls), ['flag_a']);
  assert.deepEqual(calls[0].gameProgress, { unlocked: 1, total: 3 }, 'the enlarged popup gets its bar');
});

test("a second profile's unlocks are its own: announced when it plays, never mixed into the first one's", async () => {
  const first = discover(config).find((r) => r.data.titleId === LATE);
  seed(first);
  const calls = [];
  write(citronSave(OTHER_USER), JSON.stringify({ flags: { a: 1, b: 1 } }));
  await handleRecord(discover(config).find((r) => r.data.titleId === LATE), ctx(calls));
  assert.deepEqual(byId(calls).sort(), ['flag_a', 'flag_b'], 'the second profile earned both on its own save');

  const back = [];
  write(citronSave(USER), JSON.stringify({ flags: { a: 1 } }));
  await handleRecord(discover(config).find((r) => r.data.titleId === LATE), ctx(back));
  assert.deepEqual(back, [], 'the first profile plays again: nothing of the second one is announced');
});

test("each start Ryujinx writes is a launch, and the fifth one unlocks the launch rule live", async () => {
  const record = discover(config).find((r) => r.data.titleId === HOLLOW);
  ryujinxMetadata(root, HOLLOW, { lastPlayed: Date.now() - 10 * 24 * 3600 * 1000 });
  seed(record);
  await handleRecord(record, ctx([]));
  const calls = [];
  for (let launch = 1; launch <= 5; launch++) {
    ryujinxMetadata(root, HOLLOW, { lastPlayed: Date.now() + launch * 60 * 1000 });
    await flush([], true, ctx(calls));
    if (launch === 4) assert.deepEqual(calls, [], 'four launches are not five');
  }
  assert.deepEqual(byId(calls), ['t_launch']);
});

test("a second profile's old save with many unlocks is baselined, not announced", async () => {
  const sharedSave = (user) => path.join(process.env.APPDATA, 'citron', 'nand', 'user', 'save', '0000000000000000', user, SHARED, 'save.json');
  const stars = (count) => JSON.stringify({ stars: Object.fromEntries(Array.from({ length: count }, (_, i) => [`s${i}`, 1])) });
  write(sharedSave(USER), stars(1));
  seed(discover(config).find((r) => r.data.titleId === SHARED));
  const calls = [];
  await new Promise((resolve) => setTimeout(resolve, 20));
  write(sharedSave(OTHER_USER), stars(12));
  await handleRecord(discover(config).find((r) => r.data.titleId === SHARED), ctx(calls));
  assert.deepEqual(calls, []);
});

const edenDeviceSave = (titleId) => path.join(process.env.APPDATA, 'eden', 'nand', 'user', 'save', 'device', titleId, '0', 'save.json');

// Dates a save and its folders months back, as on a PC where nothing was played for a while.
function age(file) {
  const old = new Date(Date.now() - 90 * 24 * 3600 * 1000);
  for (let at = file; at !== path.dirname(path.dirname(path.dirname(file))); at = path.dirname(at)) fs.utimesSync(at, old, old);
}

test('an old save first seen after the Watchdog started is baselined quietly, then its new unlocks are announced', async () => {
  const file = edenDeviceSave(OLD_SAVE);
  write(file, JSON.stringify({ flags: { a: 1, b: 1 } }));
  age(file);
  const calls = [];
  await flush([path.dirname(file)], false, ctx(calls));
  assert.deepEqual(calls, [], 'reading an old save is not play');

  write(file, JSON.stringify({ flags: { a: 1, b: 1, c: 1 } }));
  await flush([file], false, ctx(calls));
  assert.deepEqual(byId(calls), ['flag_c']);
});

test('a game first played while the Watchdog runs, before it was ever seeded, is still announced', async () => {
  const file = edenDeviceSave(FIRST_PLAY);
  write(file, JSON.stringify({ flags: { a: 1, b: 1 } }));
  const calls = [];
  await flush([file], false, ctx(calls));
  assert.deepEqual(byId(calls).sort(), ['flag_a', 'flag_b']);
});

test('a game reset from the library announces its unlocks again, except the ones its save never lost', async () => {
  const reset = require('../../app/parser/achievementReset.js');
  const switchEmu = require('../../app/parser/switchEmu.js');
  reset.setUserDataPath(process.env.AW_USER_DATA);
  const record = discover(config).find((entry) => entry.data.titleId === HOLLOW);
  const plan = reset.plan({ appid: record.appid, source: record.source });
  assert.equal(plan.supported, true);
  assert.equal(plan.switchRecord.baselines.length, 1);
  assert.equal(reset.run(plan).ok, true);
  write(saveFile, hollowSave({ hasCharm: true }));
  await switchEmu.getAchievements(record.data);
  const calls = [];
  await handleRecord(record, ctx(calls));
  assert.deepEqual(calls, []);
  write(saveFile, hollowSave({ hasCharm: true, falseKnightDefeated: true }));
  await handleRecord(record, ctx(calls));
  assert.deepEqual(byId(calls), ['boss_false_knight']);
});
