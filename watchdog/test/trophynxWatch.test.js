'use strict';

/*
  TrophyNX's unlock store is written again on the SD card or its synced copy: what it held when
  watching began stays quiet, what was earned since is announced once with its list's words, and a
  card copied in whole is a baseline, not a burst of popups.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-trophynxwatch-'));
process.env.AW_USER_DATA = path.join(temp, 'userdata');
process.on('exit', () => fs.rmSync(temp, { recursive: true, force: true }));

const { writeStore, writeSnapshot, writeIcon } = require('../../test/helpers/trophynx.js');
const trophynxWatch = require('../console/trophynxWatch.js');
const { discover, seed, handleChange, baselineKey } = trophynxWatch._internal;

const BOTW = '01007EF00011E000';
const ODYSSEY = '0100000000010000';
const T0 = 1766300000;

const ctx = (calls, sources = { trophynx: true }) => ({
  options: {
    achievement: { lang: 'english' },
    achievement_source: sources,
    notification: { notify: true, rumble: false },
    notification_transport: { mode: 'toast', websocket: false, winRT: true, balloon: false },
    notification_toast: { customToastAudio: '0', groupToast: false },
  },
  notify: async (payload) => calls.push(payload),
});

function sdCard(name) {
  const root = path.join(temp, name);
  const dataDir = path.join(root, 'switch', 'TrophyNX');
  writeSnapshot(dataDir, BOTW, 'Breath of the Wild', [
    { id: 'rise_and_shine', name: 'Rise and Shine', desc: 'Wake up' },
    { id: 'slate', name: 'Sheikah Slate', desc: 'Take the Sheikah Slate', tier: 'silver', points: 25 },
  ]);
  writeIcon(dataDir, BOTW);
  return { root, dataDir };
}

test('an unlock written after watching began is announced once, with the list words and the icon', async () => {
  const { root, dataDir } = sdCard('card');
  writeStore(dataDir, { [`${BOTW}/rise_and_shine`]: T0 });
  const config = path.join(temp, 'userdir.db');
  fs.writeFileSync(config, JSON.stringify([{ path: root, enabled: true }]));
  assert.deepEqual(discover(config), [dataDir]);
  seed(dataDir);

  const file = writeStore(dataDir, { [`${BOTW}/rise_and_shine`]: T0, [`${BOTW}/slate`]: T0 + 30 });
  const calls = [];
  await handleChange(dataDir, file, ctx(calls));
  assert.deepEqual(
    calls.map((c) => [c.source, c.appid, c.gameDisplayName, c.achievementName, c.achievementDisplayName, c.trophyGrade, c.time]),
    [['TrophyNX', `switch-${BOTW}`, 'Breath of the Wild', 'slate', 'Sheikah Slate', 'silver', T0 + 30]]
  );
  assert.ok(calls[0].icon && fs.existsSync(calls[0].icon), 'the icon is a PNG file on this PC');
  assert.deepEqual([calls[0].completion.unlocked, calls[0].completion.total], [2, 2]);

  const again = [];
  await handleChange(dataDir, file, ctx(again));
  assert.deepEqual(again, [], 'the same store read twice announces nothing');
});

test('a card first seen with many unlocks was copied in: baselined, not announced', async () => {
  const { dataDir } = sdCard('copied');
  const many = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`${BOTW}/old_${i}`, T0 + i]));
  const file = writeStore(dataDir, many);
  const calls = [];
  await handleChange(dataDir, file, ctx(calls));
  assert.deepEqual(calls, []);
  const next = writeStore(dataDir, { ...many, [`${BOTW}/slate`]: T0 + 99 });
  await handleChange(dataDir, next, ctx(calls));
  assert.deepEqual(calls.map((c) => c.achievementName), ['slate'], 'only what came after the copy');
});

test('an unlock of a game TrophyNX has not listed yet waits for its list', async () => {
  const { dataDir } = sdCard('owed');
  writeStore(dataDir, {});
  seed(dataDir);
  const file = writeStore(dataDir, { [`${ODYSSEY}/moons_100`]: T0 });
  const first = [];
  await handleChange(dataDir, file, ctx(first));
  assert.deepEqual(first, []);

  writeSnapshot(dataDir, ODYSSEY, 'Super Mario Odyssey', [{ id: 'moons_100', name: '100 Moons' }]);
  const second = [];
  await handleChange(dataDir, file, ctx(second));
  assert.deepEqual(second.map((c) => [c.appid, c.achievementDisplayName]), [[`switch-${ODYSSEY}`, '100 Moons']]);
});

test('a half-written store changes nothing, and is read once whole', async () => {
  const { dataDir } = sdCard('half');
  writeStore(dataDir, { [`${BOTW}/rise_and_shine`]: T0 });
  seed(dataDir);
  const file = path.join(dataDir, 'unlocks', fs.readdirSync(path.join(dataDir, 'unlocks'))[0]);
  fs.writeFileSync(file, `{\n  "${BOTW}/rise_and_shine": ${T0},\n  "${BOTW}/sla`);
  const calls = [];
  await handleChange(dataDir, file, ctx(calls));
  assert.deepEqual(calls, []);
  writeStore(dataDir, { [`${BOTW}/rise_and_shine`]: T0, [`${BOTW}/slate`]: T0 + 1 });
  await handleChange(dataDir, file, ctx(calls));
  assert.deepEqual(calls.map((c) => c.achievementName), ['slate']);
});

test('two copies of a card keep baselines of their own, with no folder name in the key', () => {
  const a = baselineKey(path.join(temp, 'a', 'switch', 'TrophyNX'));
  const b = baselineKey(path.join(temp, 'b', 'switch', 'TrophyNX'));
  assert.notEqual(a, b);
  assert.ok(!a.includes('TrophyNX'));
});

async function waitFor(condition, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end && !condition()) await new Promise((resolve) => setTimeout(resolve, 50));
}

test('the running watcher announces a store the Switch or a sync tool writes into the folder', async () => {
  const { root, dataDir } = sdCard('live');
  writeStore(dataDir, { [`${BOTW}/rise_and_shine`]: T0 });
  fs.mkdirSync(path.join(process.env.AW_USER_DATA, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(process.env.AW_USER_DATA, 'cfg', 'userdir.db'), JSON.stringify([{ path: root, enabled: true }]));
  const calls = [];
  try {
    await trophynxWatch.start(ctx(calls));
    await new Promise((resolve) => setTimeout(resolve, 400));
    writeStore(dataDir, { [`${BOTW}/rise_and_shine`]: T0, [`${BOTW}/slate`]: T0 + 5 });
    await waitFor(() => calls.length > 0);
  } finally {
    trophynxWatch.stop();
  }
  assert.deepEqual(calls.map((c) => [c.appid, c.achievementName]), [[`switch-${BOTW}`, 'slate']]);
});

test('the watcher stays off when its switch is off', async () => {
  const calls = [];
  await trophynxWatch.start(ctx(calls, { trophynx: false }));
  trophynxWatch.stop();
  assert.deepEqual(calls, []);
});
