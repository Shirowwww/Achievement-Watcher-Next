'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const Timer = require('../playtime/timer.js');
const { saveSessionProgress } = require('../playtime/monitor.js');

// A session is one Timer: from the game's first process to the exit of its last one (child
// processes and launch survivors join it). Every save hands the session's length so far along.
function playing(seconds) {
  const timer = new Timer();
  timer.startedAt -= BigInt(seconds) * 1_000_000_000n;
  return { appid: '400', pids: new Set([1]), timer };
}

function recorder() {
  const calls = [];
  const track = (appid, seconds, options) => {
    calls.push({ appid, seconds, ...options });
    return Promise.resolve();
  };
  return { calls, track };
}

test('a finished session records its whole length, saved in parts or not', async () => {
  const { calls, track } = recorder();
  const game = playing(60);
  await saveSessionProgress(game, track);
  assert.deepEqual(calls.at(-1), { appid: '400', seconds: 60, lastPlayed: 0, session: 60 }, 'a running session already has a length');

  game.timer.startedAt -= 45_000_000_000n;
  game.timer.stop();
  await saveSessionProgress(game, track);
  assert.deepEqual(calls.at(-1), { appid: '400', seconds: 45, lastPlayed: 0, session: 105 }, 'the last save adds the remainder, the length is the whole session');

  await saveSessionProgress(game, track);
  assert.equal(calls.length, 2, 'nothing new played: nothing written');
});

test('a second process of the same game stays in its session; a relaunch starts a new one', async () => {
  const { calls, track } = recorder();
  const game = playing(600);
  game.pids.add(2); // what the monitor does for a child process of a game already playing
  game.timer.stop();
  await saveSessionProgress(game, track);
  assert.equal(calls.at(-1).session, 600);

  const relaunch = playing(30);
  relaunch.timer.stop();
  await saveSessionProgress(relaunch, track);
  assert.equal(calls.at(-1).session, 30, 'the monitor has no merge window: a new process after the exit is a new session');
});

test('a user-set last played date still travels with the session', async () => {
  const { calls, track } = recorder();
  const game = Object.assign(playing(120), { lastPlayedPin: 1_700_000_000 });
  game.timer.stop();
  await saveSessionProgress(game, track);
  assert.deepEqual(calls.at(-1), { appid: '400', seconds: 120, lastPlayed: 1_700_000_000, session: 120 });
});

test('without a registry the session length lands in cfg/playtime.json', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-wd-session-'));
  const platform = Object.getOwnPropertyDescriptor(process, 'platform');
  const previousEnv = process.env.AW_USER_DATA;
  const { resetCache } = require('../util/userData.js');
  Object.defineProperty(process, 'platform', { value: 'linux' });
  process.env.AW_USER_DATA = dir;
  resetCache();
  t.after(() => {
    Object.defineProperty(process, 'platform', platform);
    if (previousEnv === undefined) delete process.env.AW_USER_DATA;
    else process.env.AW_USER_DATA = previousEnv;
    resetCache();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const TimeTrack = require('../playtime/track.js');
  await TimeTrack('400', 60, { session: 60 });
  await TimeTrack('400', 30, { session: 90 });
  const stored = JSON.parse(fs.readFileSync(path.join(dir, 'cfg', 'playtime.json'), 'utf8'))['400'];
  assert.equal(stored.total, 90);
  assert.equal(stored.session, 90);
});

test('on Windows the session length is a DWORD next to total and last', { skip: process.platform !== 'win32' && 'Windows-only' }, async (t) => {
  const APPID = '4294967001'; // outside the real Steam appid range
  const KEY = 'Software/Achievement Watcher Next/Playtime/Steam/' + APPID;
  const regedit = await require('../util/regodit.js').loadRegodit();
  const read = (name) => +regedit.regQueryIntegerValue('HKCU', KEY, name) || 0;
  const cleanup = () => {
    try {
      regedit.regDeleteKeyIncludingSubkeys('HKCU', KEY);
    } catch {
      /* nothing was written */
    }
  };
  cleanup();
  t.after(cleanup);

  const TimeTrack = require('../playtime/track.js');
  await TimeTrack(APPID, 60, { session: 60 });
  await TimeTrack(APPID, 45, { session: 105 });
  assert.equal(read('total'), 105);
  assert.equal(read('session'), 105);
  await TimeTrack(APPID, 10);
  assert.equal(read('session'), 105, 'a save without a length (an older caller) leaves it alone');
  await TimeTrack(APPID, 5, { session: 500 });
  assert.equal(read('session'), 120, 'never longer than the total');
});

test('a failed write gives its seconds back to the next save, once', async () => {
  const game = playing(60);
  let reject;
  const failing = saveSessionProgress(game, () => new Promise((_, no) => (reject = no)));
  game.timer.startedAt -= 10_000_000_000n;
  const { calls, track } = recorder();
  await saveSessionProgress(game, track);
  reject(new Error('registry busy'));
  await failing;
  await saveSessionProgress(game, track);
  assert.deepEqual(calls.map((call) => call.seconds), [10, 60]);
});
