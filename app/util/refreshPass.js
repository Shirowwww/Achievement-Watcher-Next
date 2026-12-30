'use strict';

/*
  One rhythm for the work that goes to the network or rescans the whole library on its own, so it
  stops landing in the middle of a scan or a game (#269). Manual actions never go through here.
  Rules: docs/architecture.md, "The refresh pass".
*/

const fs = require('fs');
const path = require('path');
const { youngerThan } = require('./cacheFreshness.js');

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const FIRST_DELAY_MS = MINUTE_MS;
const EVERY_MS = 6 * HOUR_MS;
// After a game or a window opening: long enough for the exit shuffle or the first paint to settle.
const CATCH_UP_DELAY_MS = 30 * 1000;
// A held pass looks again this often, and past the ceiling runs anyway: a background process taken
// for a game (Wallpaper Engine, DSX) must not suspend it for good.
const HOLD_RECHECK_MS = HOUR_MS;
const MAX_HOLD_MS = 12 * HOUR_MS;
// Timers fire a little late or early; a step stamped by the previous pass is still due.
const DUE_TOLERANCE_MS = MINUTE_MS;

const errorText = (err) => String((err && (err.code || err.message)) || err).split('\n')[0];

/*
  steps: [{ name, run({ reason }), everyMs?, when?() }], run in this order. `everyMs` is the step's
  own freshness (the pass interval by default); `when` is an extra condition read at pass time.
  State is { completedAt, steps: { <name>: <start of the pass it last succeeded in> } }.
*/
function createRefreshPass({
  steps,
  now = Date.now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
  isGameRunning = () => false,
  readState = () => null,
  writeState = () => {},
  log = () => {},
  firstDelayMs = FIRST_DELAY_MS,
  everyMs = EVERY_MS,
  catchUpDelayMs = CATCH_UP_DELAY_MS,
  holdRecheckMs = HOLD_RECHECK_MS,
  maxHoldMs = MAX_HOLD_MS,
} = {}) {
  let timer = null;
  let timerAt = 0;
  let running = null;
  let startedAt = 0;
  let heldSince = 0;
  let state = null;

  function currentState() {
    if (state) return state;
    const saved = readState();
    state = {
      completedAt: Number(saved && saved.completedAt) || 0,
      steps: saved && saved.steps && typeof saved.steps === 'object' ? { ...saved.steps } : {},
    };
    return state;
  }

  function saveState() {
    try {
      writeState({ completedAt: state.completedAt, steps: { ...state.steps } });
    } catch (err) {
      log(`[refresh-pass] state not saved: ${errorText(err)}`);
    }
  }

  function arm(delayMs, reason) {
    if (timer) clearTimer(timer);
    const delay = Math.max(0, Math.round(delayMs));
    timerAt = now() + delay;
    timer = setTimer(() => {
      timer = null;
      timerAt = 0;
      run(reason).catch((err) => log(`[refresh-pass] ${reason}: ${errorText(err)}`));
    }, delay);
    if (timer && typeof timer.unref === 'function') timer.unref();
  }

  const overdue = () => {
    const { completedAt } = currentState();
    return heldSince > 0 || !(completedAt > 0) || !youngerThan(now() - completedAt, everyMs - DUE_TOLERANCE_MS);
  };

  function isDue(step, at) {
    const last = Number(currentState().steps[step.name]) || 0;
    const fresh = last > 0 && youngerThan(at - last, (step.everyMs || everyMs) - DUE_TOLERANCE_MS);
    if (fresh) return false;
    return typeof step.when === 'function' ? step.when() !== false : true;
  }

  // Never before the first minute after start, so the window's own first paint comes first.
  function catchUp(reason) {
    if (running || isGameRunning()) return false;
    const delay = Math.max(catchUpDelayMs, startedAt + firstDelayMs - now());
    // A timer already past its time was slept through: it is replaced, not trusted.
    if (timer && timerAt > now() && timerAt <= now() + delay) return false;
    arm(delay, reason);
    return true;
  }

  function hold(reason) {
    if (!heldSince) heldSince = now();
    log(`[refresh-pass] ${reason}: held, a game is running`);
    arm(holdRecheckMs, 'held');
  }

  async function execute(reason, forced) {
    const passStart = now();
    const current = currentState();
    const parts = [];
    const notDue = [];
    let interrupted = false;
    for (const step of steps) {
      if (!isDue(step, passStart)) {
        notDue.push(step.name);
        continue;
      }
      // A game that starts mid-pass stops it; the steps already done keep their stamp.
      if (isGameRunning() && !forced) {
        interrupted = true;
        break;
      }
      const stepStart = now();
      try {
        await step.run({ reason });
        current.steps[step.name] = passStart;
        parts.push(`${step.name} ${now() - stepStart} ms`);
      } catch (err) {
        parts.push(`${step.name} failed after ${now() - stepStart} ms (${errorText(err)})`);
      }
    }
    const summary = `${parts.join(', ') || 'nothing due'}${notDue.length > 0 ? ` (not due: ${notDue.join(', ')})` : ''}`;
    if (interrupted) {
      saveState();
      log(`[refresh-pass] ${reason}: ${summary}; stopped, a game started`);
      hold('game-started');
      return;
    }
    current.completedAt = now();
    heldSince = 0;
    saveState();
    log(`[refresh-pass] ${reason}: ${summary}`);
    arm(everyMs, 'scheduled');
  }

  function run(reason) {
    if (running) return running;
    if (timer) clearTimer(timer);
    timer = null;
    timerAt = 0;
    const forced = isGameRunning();
    if (forced) {
      if (!(heldSince > 0 && now() - heldSince >= maxHoldMs)) {
        hold(reason);
        return Promise.resolve();
      }
      log(`[refresh-pass] ${reason}: held for ${Math.round((now() - heldSince) / HOUR_MS)} h, running anyway`);
    }
    running = execute(reason, forced).finally(() => {
      running = null;
    });
    return running;
  }

  // Arms the first pass: a minute after start, or when the last one is due if that is later.
  function start() {
    startedAt = now();
    const { completedAt } = currentState();
    if (overdue()) arm(firstDelayMs, 'startup');
    else arm(Math.max(firstDelayMs, completedAt + everyMs - now()), 'scheduled');
  }

  return {
    start,
    run,
    // The last game exited: a pass it held back, or one now overdue, runs shortly.
    noteGameEnded: () => (heldSince > 0 || overdue() ? catchUp('game-ended') : false),
    // The window opened: an overdue pass, or a step due since (the library), runs in the background.
    noteWindowOpened: () => (overdue() || steps.some((step) => isDue(step, now())) ? catchUp('window-opened') : false),
    stop() {
      if (timer) clearTimer(timer);
      timer = null;
      timerAt = 0;
    },
    isRunning: () => running !== null,
    nextRunAt: () => timerAt,
  };
}

// Runs `tasks` (functions returning promises) `limit` at a time; every one runs, whatever fails.
async function runLimited(tasks, limit = 2) {
  const results = Array.from({ length: tasks.length });
  let next = 0;
  const worker = async () => {
    while (next < tasks.length) {
      const index = next++;
      try {
        results[index] = { ok: true, value: await tasks[index]() };
      } catch (error) {
        results[index] = { ok: false, error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), tasks.length) }, worker));
  return results;
}

// The last pass and step times, kept under cache/ so a restart does not run a pass again.
function fileState(userDataPath) {
  const file = path.join(userDataPath, 'cache', 'refresh-pass.json');
  return {
    read() {
      try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
      } catch {
        return null;
      }
    },
    write(value) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(`${file}.tmp`, JSON.stringify(value));
      fs.renameSync(`${file}.tmp`, file);
    },
  };
}

module.exports = { createRefreshPass, runLimited, fileState, FIRST_DELAY_MS, EVERY_MS, CATCH_UP_DELAY_MS, MAX_HOLD_MS };
