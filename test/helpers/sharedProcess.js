'use strict';

/*
  Runs several test files one after the other in this process, for test/run.js: starting a process
  per file cost more than most files' tests. Each file is one test whose subtests are the file's own
  (node 24 waits for them), and starts from the same state a fresh process would give it: its modules
  are loaded again, and everything it patched or set is put back afterwards.
*/

const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');

const REPO = path.join(__dirname, '..', '..');

// The built-ins the tests stub, patch or mock. Loaded here so the first snapshot is the real thing.
const PATCHED = [
  'assert', 'child_process', 'crypto', 'dgram', 'dns', 'fs', 'http', 'https', 'module', 'net', 'os', 'path', 'timers', 'tls', 'url', 'util', 'zlib',
].map((name) => require(`node:${name}`));
PATCHED.push(PATCHED[5].promises, require('node:timers/promises'), console, process, process.stdout, process.stderr, globalThis);

// Values that move on their own, or that writing back would break.
const VOLATILE = new Set(['_exiting', '_events', '_eventsCount', '_maxListeners', 'exitCode', 'env', 'title', 'debugPort', '_writableState', '_readableState', '_pendingData', '_pendingEncoding', 'connecting', '_handle']);

function descriptorsOf(target) {
  const found = new Map();
  for (const key of Reflect.ownKeys(target)) {
    if (!VOLATILE.has(key)) found.set(key, Object.getOwnPropertyDescriptor(target, key));
  }
  return found;
}

function putBack(target, before) {
  for (const key of Reflect.ownKeys(target)) {
    if (VOLATILE.has(key) || before.has(key)) continue;
    // A built-in loaded lazily (globalThis.crypto, process.binding...) may refuse; it is not a patch.
    Reflect.deleteProperty(target, key);
  }
  for (const [key, descriptor] of before) {
    const now = Object.getOwnPropertyDescriptor(target, key);
    if (now && now.value === descriptor.value && now.get === descriptor.get && now.set === descriptor.set) continue;
    if (now && !now.configurable && !now.writable) continue;
    Reflect.defineProperty(target, key, descriptor);
  }
}

// Packages stay loaded between files (most of the load time, and a native addon loads once), unless
// a test replaced the entry or its exports.
const packages = new Map();

function forgetModules(kept) {
  for (const [file, entry] of Object.entries(require.cache)) {
    if (kept.has(file)) continue;
    const genuine = file.includes(`${path.sep}node_modules${path.sep}`) && entry instanceof Module && entry.loaded;
    if (genuine && !packages.has(file)) packages.set(file, entry.exports);
    if (!genuine || packages.get(file) !== entry.exports) delete require.cache[file];
  }
}

function snapshot() {
  const env = { ...process.env };
  const cwd = process.cwd();
  const patched = PATCHED.map((target) => [target, descriptorsOf(target)]);
  const kept = new Set(Object.keys(require.cache));
  return function restore() {
    test.mock.reset();
    test.mock.timers.reset();
    for (const [target, before] of patched) putBack(target, before);
    for (const name of Object.keys(process.env)) if (!(name in env)) delete process.env[name];
    for (const [name, value] of Object.entries(env)) if (process.env[name] !== value) process.env[name] = value;
    if (process.cwd() !== cwd) process.chdir(cwd);
    forgetModules(kept);
  };
}

module.exports = function runFiles(files) {
  process.setMaxListeners(0);
  // One browser per set of launch flags for the whole process, found there by helpers/chromium.js.
  const browsers = new Map();
  globalThis[Symbol.for('aw.test.browsers')] = browsers;
  const restore = snapshot();
  // A test may wait on nothing but an unref'd timer: without this the loop would end under it.
  const alive = setInterval(() => {}, 60000);
  // All registered at once: with --test-force-exit the process ends as soon as none is left waiting.
  for (const file of files) {
    test(path.relative(REPO, file), (t) => {
      restore();
      // Without a hook to wait for, the first subtest would start before the file is fully loaded.
      t.before(() => {});
      require(file);
    });
  }
  test.after(async () => {
    restore();
    await Promise.all([...browsers.values()].map(async (launched) => (await launched).shutDown()));
    clearInterval(alive);
  });
};
