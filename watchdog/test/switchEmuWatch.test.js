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

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-switchemuwatch-'));
process.env.AW_USER_DATA = path.join(temp, 'userdata');
process.env.APPDATA = path.join(temp, 'AppData', 'Roaming');
if (process.platform !== 'win32') {
  process.env.HOME = temp;
  process.env.XDG_DATA_HOME = path.join(temp, '.local', 'share');
  process.env.XDG_CONFIG_HOME = path.join(temp, '.config');
}
process.on('exit', () => fs.rmSync(temp, { recursive: true, force: true }));

const { HOLLOW, ODYSSEY, write, ryujinx, ryujinxSaveDir, hollowSave, hollowList, publish, fakeFetch } = require('../../test/helpers/switchEmu.js');
const lists = require('../../app/parser/switchEmuLists.js');
const switchEmuWatch = require('../console/switchEmuWatch.js');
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

const root = ryujinx(path.join(process.env.APPDATA, 'Ryujinx'), [{ titleId: HOLLOW, saveId: 1 }]);
const saveFile = path.join(ryujinxSaveDir(root, 1), 'user1.dat');
const config = path.join(temp, 'userdir.db');
fs.writeFileSync(config, '[]');

test.before(async () => {
  await lists.refresh({ fetchImpl: fakeFetch(publish([hollowList(), manyFlags])) });
});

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
    await new Promise((resolve) => setTimeout(resolve, 2500));
    assert.deepEqual(calls, [], 'starting announces nothing already earned');
    write(saveFile, hollowSave({ hasCharm: true, falseKnightDefeated: true, charmsOwned: 20 }));
    await waitFor(() => calls.length > 0);
    await new Promise((resolve) => setTimeout(resolve, 300));
  } finally {
    switchEmuWatch.stop();
  }
  assert.deepEqual(byId(calls), ['charm_20']);
});

test('the watcher stays off when its switch is off', async () => {
  const calls = [];
  await switchEmuWatch.start(ctx(calls, { switchEmu: false }));
  write(saveFile, hollowSave({ hasCharm: true, falseKnightDefeated: true, charmsOwned: 20, grub1: 1, grub2: 1, grub3: 1 }));
  await new Promise((resolve) => setTimeout(resolve, 2000));
  switchEmuWatch.stop();
  assert.deepEqual(calls, []);
});
