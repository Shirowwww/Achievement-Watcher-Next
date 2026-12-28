'use strict';

/*
  A scan that runs on its own (a window opening, a new install) serves cached network data even past
  its lifetime: refreshing it is the refresh pass's job (util/refreshPass.js), so the scan never waits
  on the network for something it has a copy of. Where nothing is cached, it still fetches. The mode
  follows the scan's async calls; outside one, every lifetime applies as before.
*/

/*
  In a window Blink keeps its own object where Node 24's AsyncLocalStorage keeps its store, and a
  read that follows a click then kills the renderer. Scans run in the scan host, so a window only
  counts its fallback ones; a read beside them shares their mode, and a refreshing scan wins.
*/
function createWindowScanMode() {
  const active = new Set();
  return {
    run(mode, fn) {
      const scan = { mode };
      const end = () => active.delete(scan);
      active.add(scan);
      let result;
      try {
        result = fn();
      } catch (err) {
        end();
        throw err;
      }
      if (result && typeof result.then === 'function') return Promise.resolve(result).finally(end);
      end();
      return result;
    },
    getStore() {
      const modes = [...active].map((scan) => scan.mode);
      return modes.find((mode) => !mode.keepExpired) || modes[0];
    },
  };
}

const scanMode = process.type === 'renderer' ? createWindowScanMode() : new (require('node:async_hooks').AsyncLocalStorage)();

// Runs `fn` with expired cached copies kept (`keepExpired` true) or refreshed when due.
function run(keepExpired, fn) {
  return scanMode.run({ keepExpired: keepExpired === true }, fn);
}

function keepsExpired() {
  const mode = scanMode.getStore();
  return !!(mode && mode.keepExpired);
}

// A date in the future (the PC's clock was ahead that day) is no date: what it stamps is due again.
const CLOCK_SLACK_MS = 5 * 60 * 1000;
const youngerThan = (ageMs, ttlMs) => ageMs >= -CLOCK_SLACK_MS && ageMs < ttlMs;

// Whether a cached copy `ageMs` old is served as it is; only call it when a copy exists.
function isFresh(ageMs, ttlMs) {
  return youngerThan(ageMs, ttlMs) || keepsExpired();
}

module.exports = { run, youngerThan, keepsExpired, isFresh };
