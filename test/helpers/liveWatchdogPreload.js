'use strict';

/*
  Loaded with -r before watchdog.js by liveWatchdog.js: no instance lock, pipe or port shared with an
  installed AW Next, no real registry, no network.
*/

require('./offline.js');
const Module = require('node:module');

const load = Module._load;
const registry = {
  regQueryIntegerValue: () => null,
  regWriteDwordValue: () => {},
  regQueryStringValue: () => null,
  regQueryStringValueAndExpand: (hive, key, name) => (name === 'Personal' ? process.env.AW_TEST_DOCUMENTS : null),
  regListAllSubkeys: () => [],
  regListAllValues: () => [],
  regKeyExists: () => false,
};

class NoLock {
  lock() {
    return Promise.resolve();
  }
  unlock() {}
}

Module._load = function (request, ...rest) {
  if (request === 'single-instance') return NoLock;
  const loaded = load.call(this, request, ...rest);
  if (/[\\/]regodit\.js$/.test(request)) return { loadRegodit: async () => registry };
  if (/[\\/]installCompression\.js$/.test(request)) return { compressInstallation: async () => null };
  if (/[\\/]watchdogPipe\.js$/.test(request)) return { ...loaded, WATCHDOG_PORT: 0, watchdogPipePath: () => process.env.AW_TEST_PIPE };
  return loaded;
};
