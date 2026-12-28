'use strict';

/*
  The GOG account's main-process handlers against a stubbed Electron: a scan asks GOG nothing while
  no account is connected, an expired session is renewed once before an import, signing out wipes
  the session, the cached library and the sign-in window's storage, and the window stays on GOG.
  Every request goes to a mocked fetch.
*/

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const appDir = path.join(__dirname, '..', '..', 'app');
process.env.AW_SECRET = 'ef'.repeat(32);
const gogAuth = require(path.join(appDir, 'util', 'gogAuth.js'));
const library = require(path.join(appDir, 'parser', 'gogAccount.js'));

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gog-ipc-'));
after(() => fs.rmSync(userData, { recursive: true, force: true }));

const handlers = new Map();
const opened = [];
const sent = [];
let storageCleared = 0;
let userAgentSet = 0;
const windows = [];
const { EventEmitter } = require('node:events');
// A sign-in window that loads nothing and stays open until it is destroyed.
class FakeWindow extends EventEmitter {
  constructor() {
    super();
    this.webContents = Object.assign(new EventEmitter(), { setWindowOpenHandler() {} });
    windows.push(this);
  }
  isDestroyed() {
    return this.destroyed === true;
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.emit('closed');
  }
  loadURL() {
    return new Promise(() => {});
  }
  focus() {}
  show() {}
}
const fakeSession = { setUserAgent: () => userAgentSet++, setPermissionRequestHandler() {}, on() {}, clearStorageData: async () => storageCleared++ };
const originalLoad = Module._load;
Module._load = function withFakeElectron(request, parent, isMain) {
  if (request !== 'electron') return originalLoad.call(this, request, parent, isMain);
  return {
    app: { getAppPath: () => appDir },
    ipcMain: { handle: (channel, fn) => handlers.set(channel, fn), on() {} },
    BrowserWindow: FakeWindow,
    session: { fromPartition: () => fakeSession },
    shell: { openExternal: async (url) => opened.push(url) },
  };
};
const gogAccount = require(path.join(appDir, 'electron', 'gogAccount.js'));
Module._load = originalLoad;
const mainWindow = { isDestroyed: () => false, webContents: { send: (channel) => sent.push(channel) } };
gogAccount.register({ userData, debug: { log() {} }, t: (_k, en) => en, getConfig: () => null, getMainWindow: () => mainWindow });

const USER = '48628349957132247';
const options = { userDataDir: userData };

async function withFetch(fake, fn) {
  const realFetch = global.fetch;
  global.fetch = fake;
  try {
    return await fn();
  } finally {
    global.fetch = realFetch;
  }
}

test('a scan asks GOG nothing while no account is connected', async () => {
  let asked = 0;
  const res = await withFetch(
    async () => {
      asked += 1;
      throw new Error('no network in tests');
    },
    () => handlers.get('gog:account-refresh')(null, {})
  );
  assert.deepEqual(res, { ok: true, skipped: true });
  assert.equal(asked, 0);
});

test('an expired session is renewed once, kept sealed, then the library is imported', async () => {
  gogAuth.writeState(options, { kind: 'aw', userId: USER, accessToken: 'o'.repeat(40), refreshToken: 'p'.repeat(40), expiresAt: 0, displayName: 'Tester' });
  const urls = [];
  const fake = async (url) => {
    urls.push(String(url));
    const json = (body, status = 200) => ({ status, ok: status < 400, json: async () => body, headers: { get: () => null } });
    if (String(url).startsWith('https://auth.gog.com/token')) return json({ access_token: 'n'.repeat(40), refresh_token: 'q'.repeat(40), user_id: USER, expires_in: 3600 });
    if (String(url).includes('galaxy-library.gog.com')) return json({ items: [{ platform_id: 'gog', external_id: '111' }] });
    if (String(url).includes('gameplay.gog.com/clients/111/')) return json({ total_count: 1, items: [{ achievement_key: 'a', name: 'A', date_unlocked: '2026-01-02T03:04:05+0000' }] });
    if (String(url).includes('api.gog.com/products/111')) return json({ title: 'Game One' });
    return json(null, 404);
  };
  const res = await withFetch(fake, () => handlers.get('gog:import')({ sender: { isDestroyed: () => false, send() {} } }));
  assert.equal(res.ok, true, JSON.stringify(res));
  assert.deepEqual({ owned: res.result.owned, games: res.result.games }, { owned: 1, games: 1 });
  assert.equal(urls.filter((u) => u.startsWith('https://auth.gog.com/token')).length, 1);
  assert.equal(gogAuth.readState(options).accessToken, 'n'.repeat(40));
  assert.equal(fs.readFileSync(path.join(userData, 'cfg', 'gog-auth.json'), 'utf8').includes('n'.repeat(40)), false);
  assert.equal(library.readLibrary(userData).games[0].name, 'Game One');
});

test('a refused renewal asks for a reconnect instead of signing out', async () => {
  gogAuth.writeState(options, { kind: 'aw', userId: USER, accessToken: 'o'.repeat(40), refreshToken: 'p'.repeat(40), expiresAt: 0, displayName: 'Tester' });
  const fake = async () => ({ status: 400, ok: false, json: async () => ({}) });
  const res = await withFetch(fake, () => handlers.get('gog:import')({ sender: null }));
  assert.deepEqual(res, { ok: false, error: 'gog-reconnect' });
  assert.equal((await handlers.get('gog:status')()).needsReconnect, true);
});

test('signing out wipes the session, the cached library and the sign-in window storage', async () => {
  gogAuth.writeState(options, { kind: 'aw', userId: USER, accessToken: 'o'.repeat(40), refreshToken: 'p'.repeat(40), expiresAt: Date.now() + 3600e3 });
  library.writeLibrary(userData, { version: 1, userId: USER, locale: 'en-US', fetchedAt: Date.now(), owned: 0, games: [] });
  assert.equal((await handlers.get('gog:status')()).connected, true);

  assert.deepEqual(await handlers.get('gog:logout')(), { ok: true });

  assert.equal(fs.existsSync(path.join(userData, 'cfg', 'gog-auth.json')), false);
  assert.equal(fs.existsSync(library.libraryDir(userData)), false);
  assert.equal(storageCleared > 0, true);
  assert.equal(sent.includes('gog:library-changed'), true);
  assert.equal((await handlers.get('gog:status')()).connected, false);
});

test('the sign-in window keeps Electron’s own user agent, the one GOG’s Cloudflare check lets through', async () => {
  await handlers.get('gog:logout')();
  assert.equal(userAgentSet, 0);
});

test('the browser sign-in opens GOG’s page outside and takes the pasted address', async () => {
  assert.deepEqual(await handlers.get('gog:browser-login')(), { ok: true });
  assert.match(opened.at(-1), /^https:\/\/auth\.gog\.com\/auth\?client_id=46899977096215655&/);

  let asked = 0;
  const refused = await withFetch(
    async () => {
      asked += 1;
      throw new Error('no network in tests');
    },
    () => handlers.get('gog:submit-code')(null, 'https://evil.example/on_login_success?code=AbC_def-1234567890xyz')
  );
  assert.deepEqual(refused, { ok: false, error: 'gog-bad-code' });
  assert.equal(asked, 0, 'a stray paste never reaches GOG');

  const urls = [];
  const fake = async (url) => {
    urls.push(String(url));
    const json = (body) => ({ status: 200, ok: true, json: async () => body });
    if (String(url).startsWith('https://auth.gog.com/token')) return json({ access_token: 'n'.repeat(40), refresh_token: 'q'.repeat(40), user_id: USER, expires_in: 3600 });
    return json({ username: 'Browser User' });
  };
  const res = await withFetch(fake, () => handlers.get('gog:submit-code')(null, 'embed.gog.com/on_login_success?origin=client&code=AbC_def-1234567890xyz'));
  assert.deepEqual(res, { ok: true, displayName: 'Browser User' });
  const exchange = new URL(urls[0]);
  assert.equal(exchange.searchParams.get('grant_type'), 'authorization_code');
  assert.equal(exchange.searchParams.get('code'), 'AbC_def-1234567890xyz');
  assert.equal(exchange.searchParams.get('redirect_uri'), 'https://embed.gog.com/on_login_success?origin=client');
  assert.equal(gogAuth.status(options).connected, true);
  await handlers.get('gog:logout')();
});

test('the sign-in window stays on GOG and its identity providers', () => {
  const { allowedInWindow } = gogAccount._internal;
  assert.equal(allowedInWindow('https://login.gog.com/login'), true);
  assert.equal(allowedInWindow('https://auth.gog.com/auth?client_id=1'), true);
  assert.equal(allowedInWindow('https://accounts.google.com/o/oauth2'), true);
  assert.equal(allowedInWindow('https://evil.example/gog.com'), false);
  assert.equal(allowedInWindow('http://login.gog.com/login'), false);
});

test('the importer never sends the account token off GOG’s API hosts', async () => {
  const { importClient } = gogAccount._internal;
  let asked = 0;
  const res = await withFetch(
    async () => {
      asked += 1;
      return { status: 200, ok: true, json: async () => ({}) };
    },
    () => importClient({ galaxyToken: 'a'.repeat(40), refreshToken: 'r'.repeat(40) }).get('https://evil.example/steal', { auth: 'galaxy' })
  );
  assert.deepEqual(res, { ok: false, error: 'gog-bad-host' });
  assert.equal(asked, 0);
});

test('a second click while the sign-in window is still being prepared opens no second window', async () => {
  const first = handlers.get('gog:login')();
  const second = await Promise.race([handlers.get('gog:login')(), new Promise((resolve) => setTimeout(resolve, 200, 'a second window'))]);

  assert.deepEqual(second, { ok: false, error: 'login-already-open' });
  assert.equal(windows.length, 1);

  windows[0].destroy();
  assert.deepEqual(await first, { ok: false, error: 'window-closed' });
  const again = handlers.get('gog:login')();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(windows.length, 2, 'closing it lets the next click open one');
  windows[1].destroy();
  await again;
});
