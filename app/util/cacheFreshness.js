'use strict';

/*
  A scan that runs on its own (a window opening, a new install) serves cached network data even past
  its lifetime: refreshing it is the refresh pass's job (util/refreshPass.js), so the scan never waits
  on the network for something it has a copy of. Where nothing is cached, it still fetches. The mode
  follows the scan's async calls; outside one, every lifetime applies as before.
*/

const { AsyncLocalStorage } = require('node:async_hooks');

const scanMode = new AsyncLocalStorage();

// Runs `fn` with expired cached copies kept (`keepExpired` true) or refreshed when due.
function run(keepExpired, fn) {
  return scanMode.run({ keepExpired: keepExpired === true }, fn);
}

function keepsExpired() {
  const mode = scanMode.getStore();
  return !!(mode && mode.keepExpired);
}

// Whether a cached copy `ageMs` old is served as it is; only call it when a copy exists.
function isFresh(ageMs, ttlMs) {
  return ageMs < ttlMs || keepsExpired();
}

module.exports = { run, keepsExpired, isFresh };
