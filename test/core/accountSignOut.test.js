'use strict';

/*
  A disconnect holds: EA or Rockstar must not write the sign-in again when a request still running
  comes back, and Epic's window must not find its cookies and connect the same account at once. The
  real ipcMain handlers run against a stubbed Electron, with an in-memory cookie jar and no network.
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
const eaAuth = require(path.join(appDir, 'util', 'eaAuth.js'));
const rockstarAuth = require(path.join(appDir, 'util', 'rockstarAuth.js'));

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-sign-out-'));
after(() => fs.rmSync(userData, { recursive: true, force: true }));
const options = { userDataDir: userData };

const handlers = new Map();
let sessionFetch = async () => ({ ok: false, status: 500 });

function fakeSession() {
  let jar = [];
  return {
    setUserAgent() {},
    fetch: (url, init) => sessionFetch(String(url), init),
    clearStorageData: async () => {
      jar = [];
    },
    cookies: {
      get: async () => jar.slice(),
      set: async ({ url, ...cookie }) => {
        jar.push({ ...cookie, domain: cookie.domain || new URL(url).hostname });
      },
    },
  };
}
const sessions = new Map();
const electron = {
  app: { getAppPath: () => appDir },
  ipcMain: { handle: (channel, fn) => handlers.set(channel, fn), on() {} },
  BrowserWindow: function BrowserWindow() {
    this.webContents = { on() {} };
    this.loadURL = async () => {};
    this.isDestroyed = () => false;
    this.destroy = () => {};
  },
  session: {
    fromPartition: (name) => {
      if (!sessions.has(name)) sessions.set(name, fakeSession());
      return sessions.get(name);
    },
  },
};
const originalLoad = Module._load;
Module._load = function withFakeElectron(request, parent, isMain) {
  return request === 'electron' ? electron : originalLoad.call(this, request, parent, isMain);
};
const eaAccount = require(path.join(appDir, 'electron', 'eaAccount.js'));
const rockstarAccount = require(path.join(appDir, 'electron', 'rockstarAccount.js'));
const accounts = require(path.join(appDir, 'electron', 'accounts.js'));
Module._load = originalLoad;
for (const account of [eaAccount, rockstarAccount, accounts]) {
  account.register({ userData, debug: { log() {} }, t: (_k, en) => en, appSecret: () => 'synthetic', getConfig: () => null, getMainWindow: () => null });
}

const call = (channel, ...args) => handlers.get(channel)({ sender: { isDestroyed: () => false, send() {} } }, ...args);
const answer = (body) => ({ ok: true, status: 200, json: async () => body });

test('an EA import still running does not sign the account back in after a disconnect', async () => {
  const realFetch = global.fetch;
  after(() => {
    global.fetch = realFetch;
  });
  eaAuth.writeState(options, { psd: '1000000001', displayName: 'Tester', cookies: [{ name: 'sid', value: 'x', domain: '.ea.com', path: '/' }] });
  sessionFetch = async () => answer({ access_token: 'synthetic', expires_in: '3600' });
  let signedOut = false;
  // The account leaves while the first page of its library is on its way.
  global.fetch = async (_url, init) => {
    const { query } = JSON.parse(init.body);
    if (!signedOut) {
      signedOut = true;
      assert.deepEqual(await call('ea:logout'), { ok: true });
    }
    if (query.includes('ownedGameProducts')) return answer({ data: { me: { ownedGameProducts: { next: null, items: [{ originOfferId: 'OFB-EAST:1', product: { name: 'Game', gameSlug: 'game' } }] } } } });
    return answer({ data: { legacyOffers: [], me: { recentGames: { items: [] } } } });
  };

  const result = await call('ea:import');

  assert.equal(signedOut, true);
  assert.deepEqual(await call('ea:status'), { connected: false });
  assert.equal(fs.existsSync(eaAuth.authFile(userData)), false, 'nothing is written back');
  assert.deepEqual(result, { ok: false, error: 'ea-not-connected' });
});

test('a Rockstar renewal still running does not sign the account back in after a disconnect', async () => {
  const bearer = (value) => ({ name: 'BearerToken', value, domain: 'socialclub.rockstargames.com', path: '/' });
  const jwt = (secondsLeft) => `x.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + secondsLeft })).toString('base64url')}.x`;
  rockstarAuth.writeState(options, { rockstarId: '1', displayName: 'Tester', cookies: [bearer(jwt(-60))] });
  sessionFetch = async (url) => {
    if (!url.startsWith(rockstarAuth.REFRESH_URL)) return answer({});
    assert.deepEqual(await call('rockstar:logout'), { ok: true });
    await sessions.get('rockstar-login').cookies.set({ url: 'https://socialclub.rockstargames.com/', ...bearer(jwt(3600)) });
    return answer({});
  };

  await call('rockstar:awarded', { title: 'gta5', platform: 'pc' });

  assert.deepEqual(await call('rockstar:status'), { connected: false });
  assert.equal(fs.existsSync(rockstarAuth.authFile(userData)), false, 'nothing is written back');
});

test('Rockstar unlocks are kept for a scan offline, for that account only, until it is disconnected', async () => {
  const jwt = `x.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.x`;
  const signIn = async (rockstarId) => {
    rockstarAuth.writeState(options, { rockstarId, displayName: 'Tester', cookies: [{ name: 'sid', value: 'x', domain: '.rockstargames.com', path: '/' }] });
    await electron.session.fromPartition('rockstar-login').cookies.set({ url: 'https://socialclub.rockstargames.com/', name: 'BearerToken', value: jwt });
  };
  const ask = () => call('rockstar:awarded', { title: 'gtav', platform: 'pc' });
  const online = async () => answer({ awardedAchievements: { 4: { achieved: true, dateAchieved: '2026-01-01T00:00:00Z' } } });
  const offline = async () => {
    throw new Error('offline');
  };
  await signIn('1');
  sessionFetch = online;
  assert.deepEqual(await ask(), { ok: true, awarded: { 4: 1767225600 } });
  sessionFetch = offline;
  assert.deepEqual(await ask(), { ok: true, awarded: { 4: 1767225600 } });

  await signIn('2');
  assert.equal((await ask()).ok, false, "never another account's");

  await signIn('1');
  assert.deepEqual(await call('rockstar:logout'), { ok: true });
  await signIn('1');
  assert.equal((await ask()).ok, false, 'forgotten with the account');
  await call('rockstar:logout');
});

test('disconnecting Epic also forgets the sign-in its window keeps on disk', async () => {
  const { cookies } = electron.session.fromPartition('persist:epic-login');
  await cookies.set({ url: 'https://www.epicgames.com/', name: 'EPIC_SSO', value: 'synthetic' });

  assert.deepEqual(await call('epic:logout'), { ok: true });

  assert.deepEqual(await cookies.get({}), []);
});
