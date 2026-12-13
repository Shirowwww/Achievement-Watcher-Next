'use strict';

/*
  The XLiveLessNess watcher also follows games on the xlive-steamworks bridge: what achievements.bin
  holds at start stays silent, the bridge's next write is announced under the xlive-steamworks label,
  and a storage folder that does not exist yet is waited for (real file system events).
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-xlswwatch-'));
const saved = { AW_USER_DATA: process.env.AW_USER_DATA, LOCALAPPDATA: process.env.LOCALAPPDATA };
process.env.AW_USER_DATA = path.join(temp, 'userData');
process.env.LOCALAPPDATA = path.join(temp, 'LocalAppData');
require('../util/userData.js').resetCache();

const xllnWatch = require(path.join(__dirname, '..', 'console', 'xllnWatch.js'));
const { makeBridgeFolder, bridgeState, SAMPLE_TITLE_ID_HEX } = require(path.join(__dirname, '..', '..', 'test', 'helpers', 'xlln.js'));

const userDirDb = path.join(process.env.AW_USER_DATA, 'cfg', 'userdir.db');

test.after(() => {
  xllnWatch.stop();
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(temp, { recursive: true, force: true });
});

function context() {
  const sent = [];
  return {
    sent,
    options: {
      achievement: { lang: 'english' },
      achievement_source: { xlln: true },
      notification: { notify: true, rumble: false },
      notification_transport: { mode: 'toast', websocket: false, winRT: true, balloon: false },
      notification_toast: { customToastAudio: '0', groupToast: false },
    },
    notify: async (payload) => {
      sent.push(payload);
    },
  };
}

function scene(name) {
  xllnWatch.stop();
  // Both scenes share one title: each starts without the baseline the other left.
  const { consoleBaselineDir } = require(path.join(__dirname, '..', '..', 'app', 'util', 'dataLayout.js'));
  fs.rmSync(consoleBaselineDir(process.env.AW_USER_DATA), { recursive: true, force: true });
  const library = path.join(temp, name);
  const game = makeBridgeFolder(library, 'Bridge Game');
  fs.mkdirSync(path.dirname(userDirDb), { recursive: true });
  fs.writeFileSync(userDirDb, JSON.stringify([{ path: library, enabled: true }]));
  return { game, state: path.join(game, 'xlive-storage', 'xlive', 'achievements.bin') };
}

function save(file, records) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bridgeState(records));
}

async function waitFor(check, timeoutMs = 8000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs && !check()) await new Promise((resolve) => setTimeout(resolve, 50));
  return check();
}

test('started with unlocks on disk it stays silent, then announces the next one under its label', async () => {
  const { state } = scene('live');
  save(state, [[1, 1765400000]]);
  const ctx = context();
  await xllnWatch.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 300));
    save(state, [[1, 1765400000], [2, 1765400500]]);
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the new record is announced');
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(ctx.sent.length, 1, 'the unlock present at start is not replayed');
    assert.equal(ctx.sent[0].source, 'xlive-steamworks');
    assert.equal(ctx.sent[0].appid, `xlln-${SAMPLE_TITLE_ID_HEX}`);
    assert.equal(ctx.sent[0].achievementDisplayName, 'Secret Ending');
    assert.equal(ctx.sent[0].time, 1765400500);
  } finally {
    xllnWatch.stop();
  }
});

test('a bridge that has never saved is waited for until its storage folder appears', async () => {
  const { state } = scene('fresh');
  const ctx = context();
  await xllnWatch.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 300));
    // The first write creates the folder; the watcher then takes over the storage folder itself.
    save(state, [[1, 1765400000]]);
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the first unlock ever written is announced');
    assert.deepEqual(ctx.sent.map((payload) => [payload.source, payload.achievementName]), [['xlive-steamworks', '1']]);
  } finally {
    xllnWatch.stop();
  }
});
