'use strict';

// #269: network work and full rescans ran on a score of independent timers and landed in the middle
// of scans. They now share one pass, driven here by a fake clock.

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createRefreshPass, runLimited, fileState, EVERY_MS } = require('../../app/util/refreshPass.js');

const T0 = Date.UTC(2026, 11, 7, 9, 0, 0);
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

const settle = async () => {
  for (let i = 0; i < 10; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

function fakeClock(start = T0) {
  let current = start;
  let nextId = 0;
  const timers = new Map();
  return {
    now: () => current,
    setTimer(fn, ms) {
      const handle = { id: ++nextId, at: current + ms, fn };
      timers.set(handle.id, handle);
      return handle;
    },
    clearTimer(handle) {
      if (handle) timers.delete(handle.id);
    },
    // Moves time forward, firing every timer due on the way.
    async advance(ms) {
      const end = current + ms;
      for (;;) {
        const due = [...timers.values()].filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        current = due.at;
        timers.delete(due.id);
        due.fn();
        await settle();
      }
      current = end;
      await settle();
    },
    // Time passing with no timer firing, as across a sleep.
    jump(ms) {
      current += ms;
    },
  };
}

function harness({ saved = null, steps, gameRunning = false } = {}) {
  const clock = fakeClock();
  const runs = [];
  const lines = [];
  let stored = saved;
  let playing = gameRunning;
  const step = (name, extra = {}) => ({
    name,
    run: async () => {
      runs.push({ name, at: clock.now() - T0 });
      if (extra.fail) throw new Error(`${name} is down`);
    },
    ...extra,
  });
  const pass = createRefreshPass({
    steps: (steps || [{ name: 'updates' }, { name: 'accounts' }]).map((s) => (s.run ? s : step(s.name, s))),
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
    isGameRunning: () => playing,
    readState: () => stored,
    writeState: (value) => {
      stored = value;
    },
    log: (line) => lines.push(line),
  });
  return {
    clock,
    pass,
    runs,
    lines,
    names: () => runs.map((r) => r.name),
    state: () => stored,
    setPlaying: (value) => {
      playing = value;
    },
  };
}

test('the first pass runs about a minute after start, not before', async () => {
  const h = harness();
  h.pass.start();
  await h.clock.advance(59 * SECOND);
  assert.deepEqual(h.runs, []);
  await h.clock.advance(SECOND);
  assert.deepEqual(h.names(), ['updates', 'accounts']);
  assert.equal(h.runs[0].at, MINUTE);
});

test('then a pass every six hours, each logged on one line with its steps and their time', async () => {
  const h = harness();
  h.pass.start();
  await h.clock.advance(MINUTE);
  await h.clock.advance(6 * HOUR - SECOND);
  assert.equal(h.runs.length, 2, 'nothing before the six hours are up');
  await h.clock.advance(SECOND);
  assert.equal(h.runs.length, 4);
  assert.equal(h.runs[2].at, MINUTE + 6 * HOUR);
  assert.match(h.lines[0], /^\[refresh-pass\] startup: updates \d+ ms, accounts \d+ ms$/);
  assert.match(h.lines[1], /^\[refresh-pass\] scheduled: updates \d+ ms, accounts \d+ ms$/);
});

test('a pass is held while a game runs and catches up shortly after it ends', async () => {
  const h = harness({ gameRunning: true });
  h.pass.start();
  await h.clock.advance(3 * HOUR);
  assert.deepEqual(h.runs, [], 'nothing runs during the game');
  assert.match(h.lines[0], /startup: held, a game is running/);
  h.setPlaying(false);
  assert.equal(h.pass.noteGameEnded(), true);
  await h.clock.advance(29 * SECOND);
  assert.deepEqual(h.runs, []);
  await h.clock.advance(SECOND);
  assert.deepEqual(h.names(), ['updates', 'accounts']);
  assert.match(h.lines.at(-1), /^\[refresh-pass\] game-ended: /);
  assert.equal(h.pass.noteGameEnded(), false, 'a game ending after a fresh pass fires nothing');
});

test('a game that ends with no pass held back or overdue fires nothing', async () => {
  const h = harness();
  h.pass.start();
  await h.clock.advance(MINUTE);
  h.setPlaying(true);
  await h.clock.advance(HOUR);
  h.setPlaying(false);
  assert.equal(h.pass.noteGameEnded(), false);
  await h.clock.advance(HOUR);
  assert.equal(h.runs.length, 2);
});

test('a game that starts mid-pass stops it, and the catch-up runs only what was left', async () => {
  let h = null;
  h = harness({
    steps: [
      {
        name: 'updates',
        run: async () => {
          h.runs.push({ name: 'updates' });
          h.setPlaying(true);
        },
      },
      { name: 'library' },
    ],
  });
  h.pass.start();
  await h.clock.advance(MINUTE);
  assert.deepEqual(h.names(), ['updates']);
  assert.match(h.lines[0], /stopped, a game started/);
  h.setPlaying(false);
  h.pass.noteGameEnded();
  await h.clock.advance(30 * SECOND);
  assert.deepEqual(h.names(), ['updates', 'library']);
  assert.match(h.lines.at(-1), /game-ended: library \d+ ms \(not due: updates\)/);
});

test('an overdue pass catches up in the background when the window opens', async () => {
  const h = harness();
  h.pass.start();
  await h.clock.advance(MINUTE);
  h.clock.jump(9 * HOUR); // the PC slept through the 6-hour timer
  assert.equal(h.pass.noteWindowOpened(), true);
  await h.clock.advance(30 * SECOND);
  assert.equal(h.runs.length, 4);
  assert.match(h.lines.at(-1), /^\[refresh-pass\] window-opened: /);
});

test('opening the window when nothing is due fires nothing', async () => {
  const h = harness();
  h.pass.start();
  await h.clock.advance(MINUTE);
  await h.clock.advance(HOUR);
  assert.equal(h.pass.noteWindowOpened(), false);
  await h.clock.advance(HOUR);
  assert.equal(h.runs.length, 2);
});

test('a restart soon after a pass does not run it again, it waits for the six hours', async () => {
  const h = harness({ saved: { completedAt: T0 - 10 * MINUTE, steps: { updates: T0 - 11 * MINUTE, accounts: T0 - 11 * MINUTE } } });
  h.pass.start();
  await h.clock.advance(5 * HOUR);
  assert.deepEqual(h.runs, []);
  assert.equal(h.pass.noteWindowOpened(), false);
  await h.clock.advance(50 * MINUTE);
  assert.equal(h.runs.length, 2);
  assert.equal(h.runs[0].at, 6 * HOUR - 10 * MINUTE);
});

test('a restart long after the last pass runs one a minute after start', async () => {
  const h = harness({ saved: { completedAt: T0 - 7 * HOUR, steps: {} } });
  h.pass.start();
  await h.clock.advance(MINUTE);
  assert.equal(h.runs.length, 2);
  assert.ok(h.state().completedAt >= T0 + MINUTE, 'the completed pass is stored');
});

test('the window opening in the first minute does not bring the first pass forward', async () => {
  const h = harness();
  h.pass.start();
  await h.clock.advance(5 * SECOND);
  h.pass.noteWindowOpened();
  await h.clock.advance(50 * SECOND);
  assert.deepEqual(h.runs, []);
  await h.clock.advance(5 * SECOND);
  assert.equal(h.runs.length, 2);
});

test('only the steps that are due run: each keeps its own freshness', async () => {
  let libraryWanted = false;
  const h = harness({ steps: [{ name: 'updates' }, { name: 'tools', everyMs: 24 * HOUR }, { name: 'library', when: () => libraryWanted }] });
  h.pass.start();
  await h.clock.advance(MINUTE);
  assert.deepEqual(h.names(), ['updates', 'tools']);
  assert.match(h.lines[0], /\(not due: library\)$/);
  await h.clock.advance(6 * HOUR);
  assert.deepEqual(h.names(), ['updates', 'tools', 'updates'], 'a day-long step is not rerun six hours later');
  // A step that becomes due between passes is caught up when the window opens.
  libraryWanted = true;
  await h.clock.advance(HOUR);
  assert.equal(h.pass.noteWindowOpened(), true);
  await h.clock.advance(30 * SECOND);
  assert.deepEqual(h.names().slice(3), ['library']);
});

test('a failing step does not stop the others and is tried again at the next pass', async () => {
  let down = true;
  const h = harness({
    steps: [
      {
        name: 'accounts',
        run: async () => {
          h.runs.push({ name: 'accounts' });
          if (down) throw new Error('psn is down');
        },
      },
      { name: 'library' },
    ],
  });
  h.pass.start();
  await h.clock.advance(MINUTE);
  assert.deepEqual(h.names(), ['accounts', 'library']);
  assert.match(h.lines[0], /accounts failed after \d+ ms \(psn is down\), library \d+ ms$/);
  assert.equal(h.state().steps.accounts, undefined, 'a failed step is not stamped');
  down = false;
  await h.clock.advance(6 * HOUR);
  assert.deepEqual(h.names(), ['accounts', 'library', 'accounts', 'library']);
});

test('a process mistaken for a game cannot hold the pass for good', async () => {
  const h = harness({ gameRunning: true });
  h.pass.start();
  await h.clock.advance(11 * HOUR);
  assert.deepEqual(h.runs, []);
  await h.clock.advance(2 * HOUR);
  assert.equal(h.runs.length, 2);
  assert.ok(h.lines.some((line) => /held for 12 h, running anyway/.test(line)));
});

test('a job the user starts by hand does not wait behind a pass in progress', async () => {
  let release = null;
  let jobCalls = 0;
  const job = async () => {
    jobCalls += 1;
  };
  const h = harness({
    steps: [
      { name: 'library', run: () => new Promise((resolve) => (release = resolve)) },
      { name: 'updates', run: job },
    ],
  });
  h.pass.start();
  await h.clock.advance(MINUTE);
  assert.ok(h.pass.isRunning(), 'the pass is in its slow first step');
  await job(); // the Settings button calls the job itself, not the pass
  assert.equal(jobCalls, 1);
  release();
  await settle();
  assert.equal(jobCalls, 2);
  assert.equal(h.pass.isRunning(), false);
});

test('a pass asked for while one runs joins it', async () => {
  let release = null;
  let calls = 0;
  const h = harness({ steps: [{ name: 'library', run: () => ((calls += 1), new Promise((resolve) => (release = resolve))) }] });
  const first = h.pass.run('manual-test');
  const second = h.pass.run('manual-test');
  assert.equal(first, second);
  release();
  await first;
  assert.equal(calls, 1);
});

test('runLimited keeps at most `limit` jobs in flight and runs every one whatever fails', async () => {
  let inFlight = 0;
  let peak = 0;
  const job = (fail) => async () => {
    inFlight += 1;
    peak = Math.max(peak, inFlight);
    await settle();
    inFlight -= 1;
    if (fail) throw new Error('nope');
    return 'ok';
  };
  const results = await runLimited([job(false), job(true), job(false), job(false), job(true)], 2);
  assert.equal(peak, 2);
  assert.deepEqual(
    results.map((r) => r.ok),
    [true, false, true, true, false]
  );
});

test('the stored state survives a restart and a corrupt file reads as none', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-refresh-pass-'));
  try {
    const store = fileState(dir);
    assert.equal(store.read(), null);
    store.write({ completedAt: T0, steps: { updates: T0 } });
    assert.deepEqual(fileState(dir).read(), { completedAt: T0, steps: { updates: T0 } });
    fs.writeFileSync(path.join(dir, 'cache', 'refresh-pass.json'), '{not json');
    assert.equal(fileState(dir).read(), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the pass interval is six hours', () => {
  assert.equal(EVERY_MS, 6 * HOUR);
});

test('stamps written while the PC clock was ahead do not stop the pass until that date', async () => {
  const ahead = T0 + 400 * 24 * HOUR;
  const h = harness({ saved: { completedAt: ahead, steps: { updates: ahead, accounts: ahead } } });
  h.pass.start();
  await h.clock.advance(MINUTE);
  assert.deepEqual(h.names(), ['updates', 'accounts']);
  assert.ok(h.state().completedAt <= h.clock.now());
});
