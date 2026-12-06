'use strict';

/*
  The Ubisoft account's main-process handlers against a stubbed Electron: signing out wipes the
  stored session, the cached library and the sign-in window's storage, and a scan asks nothing
  of Ubisoft while no account is connected. Nothing reaches Ubisoft.
*/

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const appDir = path.join(__dirname, '..', '..', 'app');
// A synthetic installation key, so the session is sealed as the app would seal it.
process.env.AW_SECRET = 'ab'.repeat(32);
const ubisoftAuth = require(path.join(appDir, 'util', 'ubisoftAuth.js'));
const library = require(path.join(appDir, 'parser', 'ubisoftAccount.js'));

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ubisoft-ipc-'));
after(() => fs.rmSync(userData, { recursive: true, force: true }));

const handlers = new Map();
const sent = [];
let storageCleared = 0;
const fakeSession = { setUserAgent() {}, setPermissionRequestHandler() {}, on() {}, clearStorageData: async () => storageCleared++ };
const originalLoad = Module._load;
Module._load = function withFakeElectron(request, parent, isMain) {
  if (request !== 'electron') return originalLoad.call(this, request, parent, isMain);
  return {
    app: { getAppPath: () => appDir },
    ipcMain: { handle: (channel, fn) => handlers.set(channel, fn), on() {} },
    BrowserWindow: function BrowserWindow() {},
    session: { fromPartition: () => fakeSession },
    shell: { openExternal: async () => {} },
  };
};
const ubisoftAccount = require(path.join(appDir, 'electron', 'ubisoftAccount.js'));
Module._load = originalLoad;
const mainWindow = { isDestroyed: () => false, webContents: { send: (channel) => sent.push(channel) } };
ubisoftAccount.register({ userData, debug: { log() {} }, t: (_k, en) => en, getConfig: () => null, getMainWindow: () => mainWindow });

const USER = '0f1e2d3c-4b5a-4968-8776-655443322110';

test('a scan asks Ubisoft nothing while no account is connected', async () => {
  const realFetch = global.fetch;
  let asked = 0;
  global.fetch = async () => {
    asked += 1;
    throw new Error('no network in tests');
  };
  try {
    assert.deepEqual(await handlers.get('ubisoft:account-refresh')(), { ok: true, skipped: true });
  } finally {
    global.fetch = realFetch;
  }
  assert.equal(asked, 0);
});

test('signing out wipes the session, the cached library and the sign-in window storage', async () => {
  const options = { userDataDir: userData };
  ubisoftAuth.writeState(options, { userId: USER, displayName: 'Tester', ticket: 'x'.repeat(40), sessionId: USER, expiresAt: Date.now() + 3600e3 });
  library.writeLibrary(userData, { version: 1, userId: USER, locale: 'en-US', fetchedAt: Date.now(), owned: 0, games: [] });
  assert.equal((await handlers.get('ubisoft:status')()).connected, true);

  assert.deepEqual(await handlers.get('ubisoft:logout')(), { ok: true });

  assert.equal(fs.existsSync(path.join(userData, 'cfg', 'ubisoft-auth.json')), false);
  assert.equal(fs.existsSync(library.libraryDir(userData)), false);
  assert.equal(storageCleared > 0, true);
  assert.equal(sent.includes('ubisoft:library-changed'), true);
  assert.deepEqual(await handlers.get('ubisoft:status')(), { connected: false });
});

test('the sign-in window stays on Ubisoft and its identity providers', () => {
  const { allowedInWindow } = ubisoftAccount._internal;
  assert.equal(allowedInWindow('https://connect.ubisoft.com/login'), true);
  assert.equal(allowedInWindow('https://accounts.google.com/o/oauth2'), true);
  assert.equal(allowedInWindow('http://connect.ubisoft.com/login'), false);
  assert.equal(allowedInWindow('https://ubisoft.com.evil.example/'), false);
  assert.equal(allowedInWindow('https://example.com/'), false);
});
