'use strict';

/*
  `registry-js` is a compiled addon, and a checkout whose install script never ran has no
  build/Release/registry.node. Before the reg.exe fallback existed, that turned every read into
  null/[]/false - the same answer as "this key is not on the machine" - so Steam accounts, Uplay,
  GreenLuma, playtime and the avatar all went quiet with nothing logged. Losing the binary must only
  cost speed, not answers: each case below runs through both backends and the two must agree.
*/

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const Module = require('node:module');
const { execFileSync } = require('node:child_process');

const appDir = path.join(__dirname, '..', '..', 'app');
const regPath = path.join(appDir, 'util', 'reg.js');

// Load reg.js twice: once normally, once with require('registry-js') forced to fail the same way a
// missing binary fails.
function loadReg({ breakNative }) {
  delete require.cache[require.resolve(regPath)];
  const originalResolve = Module._resolveFilename;
  if (breakNative) {
    Module._resolveFilename = function (request, ...rest) {
      if (request === 'registry-js') {
        const err = new Error("Cannot find module '../../build/Release/registry.node'");
        err.code = 'MODULE_NOT_FOUND';
        throw err;
      }
      return originalResolve.call(this, request, ...rest);
    };
  }
  try {
    return require(regPath);
  } finally {
    Module._resolveFilename = originalResolve;
  }
}

// reg.js resolves registry-js from app/, so probe from there rather than from this file.
const nativeAvailable = (() => {
  try {
    require(require.resolve('registry-js', { paths: [appDir] }));
    return true;
  } catch {
    return false;
  }
})();

const fallback = loadReg({ breakNative: true });

// A key we control, so the assertions do not depend on what happens to be installed on the machine.
// One key per process: two test runs on the same machine must not delete each other's.
const PROBE_KEY = `Software\\AchievementWatcherRegTest-${process.pid}`;
const PROBE_UNICODE = 'C:\\Users\\pipié\\Jeux\\Ünïcødé';

function seedProbeKey() {
  const add = (args) => execFileSync('reg.exe', args, { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  add(['add', `HKCU\\${PROBE_KEY}`, '/v', 'Text', '/t', 'REG_SZ', '/d', PROBE_UNICODE, '/f']);
  add(['add', `HKCU\\${PROBE_KEY}`, '/v', 'Number', '/t', 'REG_DWORD', '/d', '42', '/f']);
  add(['add', `HKCU\\${PROBE_KEY}\\Child`, '/f']);
}

function removeProbeKey(key = PROBE_KEY) {
  try {
    execFileSync('reg.exe', ['delete', `HKCU\\${key}`, '/f'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    /* already gone */
  }
}

// Every reg.exe call is a process, so the probe key is seeded once for the whole file.
test.before(() => {
  if (process.platform === 'win32') seedProbeKey();
});
test.after(() => {
  if (process.platform === 'win32') removeProbeKey();
});

test('the fallback reads values, subkeys and existence from a real key', (t) => {
  if (process.platform !== 'win32') return t.skip('Windows-only');

  // reg.exe prints in the OEM codepage: without forcing UTF-8, "pipié" comes back as "pipi?".
  assert.equal(fallback.readRegistryString('HKCU', PROBE_KEY, 'Text'), PROBE_UNICODE);
  assert.equal(fallback.readRegistryInteger('HKCU', PROBE_KEY, 'Number'), 42);
  assert.deepEqual(fallback.listRegistryAllSubkeys('HKCU', PROBE_KEY), ['Child']);
  assert.equal(fallback.regKeyExists('HKCU', PROBE_KEY), true);
  assert.deepEqual(fallback.ListRegistryAllValues('HKCU', PROBE_KEY).sort(), ['Number', 'Text']);
});

test('a missing key is reported as missing, not as an error', (t) => {
  if (process.platform !== 'win32') return t.skip('Windows-only');
  const absent = 'Software\\AchievementWatcherRegTest\\NoSuchKey';
  assert.equal(fallback.regKeyExists('HKCU', absent), false);
  assert.deepEqual(fallback.listRegistryAllSubkeys('HKCU', absent), []);
  assert.equal(fallback.readRegistryString('HKCU', absent, 'Whatever'), null);
});

test('the fallback writes values that read back', (t) => {
  if (process.platform !== 'win32') return t.skip('Windows-only');
  // A key of its own: the other cases list the probe key's values.
  const key = `${PROBE_KEY}-written`;
  t.after(() => removeProbeKey(key));

  fallback.writeRegistryString('HKCU', key, 'Written', 'hello world');
  fallback.writeRegistryDword('HKCU', key, 'WrittenNumber', 7);

  assert.equal(fallback.readRegistryString('HKCU', key, 'Written'), 'hello world');
  assert.equal(fallback.readRegistryInteger('HKCU', key, 'WrittenNumber'), 7);
});

test('both backends give the same answer, so a missing binary only costs speed', (t) => {
  if (process.platform !== 'win32') return t.skip('Windows-only');
  if (!nativeAvailable) return t.skip('registry-js binary not built in this checkout');

  const native = loadReg({ breakNative: false });
  const cases = [
    ['readRegistryString', 'HKCU', PROBE_KEY, 'Text'],
    ['readRegistryInteger', 'HKCU', PROBE_KEY, 'Number'],
    ['listRegistryAllSubkeys', 'HKCU', PROBE_KEY],
    ['ListRegistryAllValues', 'HKCU', PROBE_KEY],
    ['regKeyExists', 'HKCU', PROBE_KEY],
    ['regKeyExists', 'HKCU', `${PROBE_KEY}\\NoSuchKey`],
    ['readRegistryString', 'HKCU', PROBE_KEY, 'NoSuchValue'],
    // The real reason this file exists: no Steam path meant no accounts and no Steam games.
    ['readRegistryString', 'HKCU', 'Software/Valve/Steam', 'SteamPath'],
    ['listRegistryAllSubkeys', 'HKCU', 'Software/Valve/Steam/Users'],
  ];

  for (const [fn, ...args] of cases) {
    const sortIfArray = (v) => (Array.isArray(v) ? [...v].sort() : v);
    assert.deepEqual(
      sortIfArray(fallback[fn](...args)),
      sortIfArray(native[fn](...args)),
      `${fn}(${args.join(', ')}) must agree across backends`
    );
  }
});

test('off Windows a read finds nothing and a write is refused, with no reg.exe started', (t) => {
  if (process.platform === 'win32') return t.skip('Linux-only');
  const childProcess = require('node:child_process');
  const originalExecSync = childProcess.execSync;
  let started = 0;
  childProcess.execSync = (...args) => {
    started += 1;
    return originalExecSync(...args);
  };
  try {
    const reg = loadReg({ breakNative: true });
    assert.equal(reg.readRegistryString('HKCU', 'Software/Valve/Steam', 'SteamPath'), null);
    assert.equal(reg.readRegistryValue('HKCU', 'Software/Valve/Steam', 'SteamPath'), null);
    assert.deepEqual(reg.listRegistryAllSubkeys('HKCU', 'Software/Valve/Steam/Users'), []);
    assert.equal(reg.regKeyExists('HKCU', 'Software/Valve/Steam'), false);
    assert.throws(() => reg.writeRegistryDword('HKCU', 'Software/AchievementWatcherRegTest', 'Number', 1), /No Windows registry/);
    assert.equal(started, 0, 'every answer came without a shell');
  } finally {
    childProcess.execSync = originalExecSync;
  }
});

// registry-js leaves a hole for a value whose type it does not decode (REG_BINARY among them), so
// one such value in a key made every lookup in it throw on `.name` (Steam's ActiveProcess, 3.12.5).
test('a value registry-js cannot decode does not break the other reads of its key', (t) => {
  if (process.platform !== 'win32') return t.skip('Windows-only');
  const nativePath = require.resolve('registry-js', { paths: [appDir] });
  const original = require.cache[nativePath];
  const values = [undefined, { name: 'pid', type: 'REG_DWORD', data: 42 }, null, { name: 'SteamPath', type: 'REG_SZ', data: 'c:/steam' }];
  require.cache[nativePath] = {
    id: nativePath,
    filename: nativePath,
    loaded: true,
    exports: { HKEY: { HKEY_CURRENT_USER: 'HKCU' }, enumerateValuesSafe: () => values, enumerateKeysSafe: () => [] },
  };
  try {
    const reg = loadReg({ breakNative: false });
    const key = 'Software/Valve/Steam/ActiveProcess';
    assert.equal(reg.readRegistryInteger('HKCU', key, 'pid'), 42);
    assert.equal(reg.readRegistryInteger('HKCU', key, 'missing'), null);
    assert.equal(reg.readRegistryString('HKCU', key, 'SteamPath'), 'c:/steam');
    assert.deepEqual(reg.ListRegistryAllValues('HKCU', key), ['pid', 'SteamPath']);
  } finally {
    if (original) require.cache[nativePath] = original;
    else delete require.cache[nativePath];
    delete require.cache[require.resolve(regPath)];
  }
});
