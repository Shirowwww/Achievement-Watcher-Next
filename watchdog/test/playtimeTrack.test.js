'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const Timer = require('../playtime/timer.js');
const TimeTrack = require('../playtime/track.js');

// regoditSafety.test.js pins the call shape; this file pins the behaviour: a session lands in the
// registry, accumulates instead of overwriting, and `last` is actually written - under the pinned
// koffi the async write segfaulted right after `total`, so `last` silently never arrived.
const APPID = '4294967000'; // outside the real Steam appid range, so it can never collide with user data
const KEY = 'Software/Achievement Watcher Next/Playtime/Steam/' + APPID;
const windowsOnly = process.platform !== 'win32' ? 'Windows-only' : false;

test('Timer reports the elapsed session in whole seconds', () => {
  const timer = new Timer();
  assert.equal(timer.played, 0, 'a running session has no recorded time yet');

  // Move the start back instead of waiting: the arithmetic is what matters, not real elapsed time.
  timer.startedAt -= 125_400_000_000n; // 125.4s
  timer.stop();
  assert.equal(timer.played, 125, 'truncated to whole seconds, never rounded up');

  const short = new Timer();
  short.startedAt -= 900_000_000n;
  short.stop();
  assert.equal(short.played, 0, 'a sub-second session is 0s, not a negative or a NaN');
});

// Windows keeps the counter behind process.hrtime going during sleep; Linux stops its own.
test('a night the PC spends asleep with the game open is not played time', { skip: windowsOnly }, (t) => {
  const timer = new Timer();
  const hrtime = process.hrtime.bigint;
  t.mock.method(process.hrtime, 'bigint', () => hrtime() + 8n * 3_600_000_000_000n);

  assert.equal(timer.elapsed(), 0);
});

// A session is saved while it runs, so a power cut loses a minute rather than the whole session;
// each checkpoint hands over only what was not written yet, and the final one only the remainder.
test('checkpoints hand over each played second exactly once', () => {
  const timer = new Timer();
  timer.startedAt -= 60_000_000_000n;
  assert.equal(timer.checkpoint(), 60, 'the first checkpoint saves the minute played so far');
  assert.equal(timer.checkpoint(), 0, 'nothing new was played since');

  timer.startedAt -= 45_000_000_000n;
  timer.stop();
  assert.equal(timer.played, 105, 'the whole session is still reported at the end');
  assert.equal(timer.checkpoint(), 45, 'the last write is only what the checkpoints missed');
  assert.equal(timer.checkpoint(), 0, 'a stopped session never counts twice');
});

// The registry counter is an unsigned DWORD, so a negative duration wraps it to a nonsense total.
// A session is therefore measured on the monotonic clock, which an NTP correction cannot move.
test('a clock change during a session cannot produce a negative duration', () => {
  const timer = new Timer();
  timer.start = new Date(timer.start.getTime() + 3_600_000); // the wall clock jumped an hour forward
  timer.stop();
  assert.ok(timer.played >= 0, 'the wall clock is not what measures a session');
  assert.ok(timer.played < 5, 'and the real elapsed time is what is recorded');
});

test('a finished session is added to the registry total, and stamps `last`', { skip: windowsOnly }, async (t) => {
  const regedit = await require('../util/regodit.js').loadRegodit();
  const read = (name) => +regedit.regQueryIntegerValue('HKCU', KEY, name) || 0;
  const cleanup = () => {
    try {
      regedit.regDeleteKeyIncludingSubkeys('HKCU', KEY);
    } catch {
      /* nothing was written */
    }
  };
  cleanup(); // a previous aborted run must not seed the baseline
  t.after(cleanup);

  assert.equal(read('total'), 0, 'the throwaway key starts clean');

  await TimeTrack(APPID, 120);
  assert.equal(read('total'), 120, 'the first session is stored');

  const last = read('last');
  assert.ok(last > 0, '`last` must reach the registry - a 0 here is the koffi segfault-after-total regression');
  assert.ok(Math.abs(Date.now() / 1000 - last) < 120, `\`last\` should be a current unix timestamp, got ${last}`);

  const first = read('first');
  assert.ok(Math.abs(last - 120 - first) <= 2, `\`first\` is when the first session began, got ${first} for a session saved at ${last}`);

  await TimeTrack(APPID, 45);
  assert.equal(read('total'), 165, 'a second session accumulates instead of overwriting');
  assert.equal(read('first'), first, 'a later session never moves the first launch');
});

test('the playtime key is namespaced to AW Next so a predecessor uninstall cannot wipe it', () => {
  const { PLAYTIME_REGISTRY_ROOT } = require(path.join(__dirname, '..', '..', 'app', 'util', 'dataLayout.js'));
  // issue #6: both predecessors' uninstallers remove their own "Achievement Watcher" tree.
  assert.equal(`${PLAYTIME_REGISTRY_ROOT}/`, KEY.slice(0, -APPID.length));
});
