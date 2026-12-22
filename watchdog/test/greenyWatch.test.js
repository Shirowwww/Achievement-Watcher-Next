'use strict';

// Greeny's unlock files, one per game: a new line is announced once with the list's words and the
// credit, one already met when the game opened is not, and a file cut short re-announces nothing.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-greenywatch-'));
process.env.AW_USER_DATA = path.join(temp, 'userdata');
process.on('exit', () => fs.rmSync(temp, { recursive: true, force: true }));

const { writeInfo, writeUnlocked } = require('../../test/helpers/greeny.js');
const greenyWatch = require('../console/greenyWatch.js');
const { seed, handleChange } = greenyWatch._internal;

const TITLE = '01007EF00011E000';
const T0 = 1766300000;

const ctx = (calls, lang = 'english') => ({
  options: {
    achievement: { lang },
    achievement_source: { trophynx: true },
    notification: { notify: true, rumble: false },
    notification_transport: { mode: 'toast', websocket: false, winRT: true, balloon: false },
    notification_toast: { customToastAudio: '0', groupToast: false },
  },
  notify: async (payload) => calls.push(payload),
});

function sdCard(name) {
  const root = path.join(temp, name);
  const dataDir = path.join(root, 'config', 'greeny');
  writeInfo(dataDir, TITLE);
  return { root, dataDir };
}

test('a new unlock is announced once, in the player language', async () => {
  const { dataDir } = sdCard('new');
  writeUnlocked(dataDir, TITLE, [['first_shrine', T0]]);
  seed(dataDir);
  const file = writeUnlocked(dataDir, TITLE, [['first_shrine', T0], ['all_towers', T0 + 30]]);
  const calls = [];
  await handleChange(dataDir, file, ctx(calls));
  await handleChange(dataDir, file, ctx(calls));
  assert.deepEqual(
    calls.map((c) => [c.source, c.appid, c.gameDisplayName, c.achievementDisplayName, c.achievementDescription, c.trophyGrade, c.time]),
    [['Greeny', `greeny-${TITLE}`, 'Aventura Inventada', 'Every tower', 'Activate 15 towers', 'silver', T0 + 30]]
  );
  const spanish = [];
  await handleChange(dataDir, writeUnlocked(dataDir, TITLE, [['first_shrine', T0], ['all_towers', T0 + 30], ['solo_es', T0 + 40]]), ctx(spanish, 'spanish'));
  assert.deepEqual(spanish.map((c) => c.achievementDisplayName), ['Solo en español']);
});

test('an unlock already met when the game opened (verified 0) stays quiet', async () => {
  const { dataDir } = sdCard('met');
  writeUnlocked(dataDir, TITLE, []);
  seed(dataDir);
  const calls = [];
  await handleChange(dataDir, writeUnlocked(dataDir, TITLE, [['first_shrine', T0, 0], ['all_towers', T0 + 1]]), ctx(calls));
  assert.deepEqual(calls.map((c) => c.achievementName), ['all_towers']);
});

test('a file cut short or emptied, then whole again, announces only what is new', async () => {
  const { dataDir } = sdCard('cut');
  const known = [['first_shrine', T0], ['all_towers', T0 + 1]];
  const file = writeUnlocked(dataDir, TITLE, known);
  seed(dataDir);
  const calls = [];
  for (const text of ['first_shrine|17', '']) {
    fs.writeFileSync(file, text);
    await handleChange(dataDir, file, ctx(calls));
  }
  await handleChange(dataDir, writeUnlocked(dataDir, TITLE, [...known, ['solo_es', T0 + 9]]), ctx(calls));
  assert.deepEqual(calls.map((c) => c.achievementName), ['solo_es']);
});

test('the running watcher announces a line Greeny or a sync tool adds to the card', async () => {
  const { root, dataDir } = sdCard('live');
  writeUnlocked(dataDir, TITLE, [['first_shrine', T0]]);
  fs.mkdirSync(path.join(process.env.AW_USER_DATA, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(process.env.AW_USER_DATA, 'cfg', 'userdir.db'), JSON.stringify([{ path: root, enabled: true }]));
  const calls = [];
  try {
    await greenyWatch.start(ctx(calls));
    await new Promise((resolve) => setTimeout(resolve, 400));
    writeUnlocked(dataDir, TITLE, [['first_shrine', T0], ['all_towers', T0 + 5]]);
    for (const end = Date.now() + 8000; Date.now() < end && calls.length === 0; ) await new Promise((resolve) => setTimeout(resolve, 50));
  } finally {
    greenyWatch.stop();
  }
  assert.deepEqual(calls.map((c) => [c.appid, c.achievementName]), [[`greeny-${TITLE}`, 'all_towers']]);
});
