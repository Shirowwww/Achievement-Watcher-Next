'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const childProcess = require('node:child_process');
const { makeTempDir } = require('../helpers/tempDir');

const appDir = path.join(__dirname, '..', '..', 'app');
const { steppedIndex } = require(path.join(appDir, 'util', 'selectStep.js'));
const settings = require(path.join(appDir, 'settings.js'));

// The Xbox PC source select: None, Installed (Windows only), Owned, Owned + consoles.
const option = (attrs = []) => ({ hasAttribute: (name) => attrs.includes(name) });
const xboxOptions = [option(), option(['data-windows-only']), option(), option()];

test('on Windows the Settings arrows step through every option as before', () => {
  for (let from = -1; from < xboxOptions.length; from += 1) {
    const oldNext = (from + 1) % xboxOptions.length;
    const oldPrevious = (from <= 0 ? xboxOptions.length : from) - 1;
    assert.equal(steppedIndex(xboxOptions, from, 1, 'win32'), oldNext, `next from ${from}`);
    assert.equal(steppedIndex(xboxOptions, from, -1, 'win32'), oldPrevious, `previous from ${from}`);
  }
});

test('on Linux the Settings arrows skip the Windows-only Installed option', () => {
  assert.equal(steppedIndex(xboxOptions, 0, 1, 'linux'), 2);
  assert.equal(steppedIndex(xboxOptions, 2, -1, 'linux'), 0);
  assert.equal(steppedIndex(xboxOptions, 3, 1, 'linux'), 0);
  assert.equal(steppedIndex([option(), option(['data-linux-only'])], 0, 1, 'win32'), 0, 'a Linux-only option is skipped on Windows');
});

test('a saved Installed Xbox source stays Installed on Windows', { skip: process.platform !== 'win32' && 'Windows-only' }, () => {
  assert.equal(Number(settings.normalize({ achievement_source: { xboxPc: 1 } }).achievement_source.xboxPc), 1);
});

test('a saved Installed Xbox source reads as Owned on Linux', { skip: process.platform !== 'linux' && 'Linux-only' }, () => {
  assert.equal(Number(settings.normalize({ achievement_source: { xboxPc: 1 } }).achievement_source.xboxPc), 2);
  assert.equal(Number(settings.normalize({ achievement_source: { xboxPc: 3 } }).achievement_source.xboxPc), 3);
});

// Loads xboxPc.js afresh with execFile recorded, so a PowerShell call would show up.
function xboxPcWithSpawnSpy() {
  const spawned = [];
  const realExecFile = childProcess.execFile;
  childProcess.execFile = (file, args, options, callback) => {
    spawned.push(file);
    callback(new Error('blocked by the test'), '');
  };
  const modulePath = require.resolve(path.join(appDir, 'parser', 'xboxPc.js'));
  delete require.cache[modulePath];
  try {
    return { xboxPc: require(modulePath), spawned };
  } finally {
    childProcess.execFile = realExecFile;
    delete require.cache[modulePath];
  }
}

const XBOX_AUTH = { xuid: '2535000000000000', uhs: '1234567890', xstsToken: 'token', xstsExpiresAt: Date.now() + 3600000 };

async function importWithFakeNetwork(xboxPc) {
  const dir = makeTempDir('aw-xbox-off-windows-');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('titleHistory')) {
      const titles = [{ titleId: '1000', name: 'Game', devices: ['PC'], achievement: { currentAchievements: 1, totalAchievements: 2 } }];
      return { ok: true, status: 200, json: async () => ({ titles }) };
    }
    return { ok: true, status: 200, json: async () => ({ achievements: [{ id: '1', name: 'First', progression: { state: 'Achieved' } }] }) };
  };
  try {
    xboxPc.setUserDataPath(dir);
    return await xboxPc.importLibrary({ auth: XBOX_AUTH });
  } finally {
    globalThis.fetch = realFetch;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function withPlatform(platform, run) {
  const real = Object.getOwnPropertyDescriptor(process, 'platform');
  Object.defineProperty(process, 'platform', { ...real, value: platform });
  return Promise.resolve()
    .then(run)
    .finally(() => Object.defineProperty(process, 'platform', real));
}

test('off Windows the Xbox import reads only Xbox Network and starts no process', async () => {
  const { xboxPc, spawned } = xboxPcWithSpawnSpy();
  const result = await withPlatform('linux', () => importWithFakeNetwork(xboxPc));
  assert.deepEqual(spawned, [], 'no PowerShell, no Windows tool');
  assert.equal(result.installedDetected, 0);
  assert.equal(result.created, 1);
});

test('on Linux the Xbox import works with no Windows tool', { skip: process.platform !== 'linux' && 'Linux-only' }, async () => {
  const { xboxPc, spawned } = xboxPcWithSpawnSpy();
  assert.deepEqual(xboxPc.listXboxGamesRoots(), []);
  const result = await importWithFakeNetwork(xboxPc);
  assert.deepEqual(spawned, []);
  assert.equal(result.created, 1);
});

test('on Windows the Xbox import still asks for the Microsoft Store packages', { skip: process.platform !== 'win32' && 'Windows-only' }, async () => {
  const { xboxPc, spawned } = xboxPcWithSpawnSpy();
  await importWithFakeNetwork(xboxPc);
  assert.deepEqual(spawned, ['powershell.exe']);
});

test('the Xbox library refreshes in the background on every system', () => {
  const source = fs.readFileSync(path.join(appDir, 'electron', 'accounts.js'), 'utf8');
  const body = source.slice(source.indexOf('async function refreshXboxInBackground'), source.indexOf('const CONFIG_SETTLE_MS'));
  assert.ok(body.length > 0, 'refreshXboxInBackground is where the test expects it');
  assert.doesNotMatch(body, /process\.platform/);
});

test('the dropdown panel leaves out an option hidden on this system, keeping the other indexes', () => {
  const menu = fs.readFileSync(path.join(appDir, 'ui', 'selectMenu.js'), 'utf8');
  assert.match(menu, /platform !== 'win32' && option\.hasAttribute\('data-windows-only'\)/);
  assert.match(menu, /hidden: !shownHere\(option\)/);
  assert.match(menu, /disabled: !shownHere\(option\) \|\|/);
  assert.match(menu, /if \(item\.hidden\) continue;/);
});
