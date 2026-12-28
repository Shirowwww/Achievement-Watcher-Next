'use strict';

/*
  What every account's sign-in window does whatever the store behind it, against a stubbed Electron:
  a load replaced by another navigation leaves it open, a page that cannot be reached closes it, and
  closing it while the sign-in is being traded gives the result of that trade.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const { EventEmitter } = require('node:events');
const { makeTempDir } = require('../helpers/tempDir');

const appDir = path.join(__dirname, '..', '..', 'app');
const userData = makeTempDir('aw-sign-in-');

const handlers = new Map();
const windows = [];
// A sign-in window whose page load the test settles itself.
class FakeWindow extends EventEmitter {
  constructor(options) {
    super();
    this.options = options;
    this.webContents = Object.assign(new EventEmitter(), { setWindowOpenHandler: (answer) => (this.answerPopup = answer), getURL: () => this.url || '', isDestroyed: () => this.isDestroyed(), session: fakeSession });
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
  close() {
    this.destroy();
  }
  loadURL() {
    return new Promise((_resolve, reject) => {
      this.failLoad = (code) => reject(Object.assign(new Error(`${code} loading the page`), { code }));
    });
  }
  focus() {
    this.focused = (this.focused || 0) + 1;
  }
  show() {
    this.shown = true;
  }
}
const done = { cleared: 0, agents: 0, openedOutside: [] };
const fakeSession = {
  setUserAgent: () => done.agents++,
  setPermissionRequestHandler() {},
  on() {},
  clearStorageData: async () => void done.cleared++,
  cookies: { get: async () => [], set: async () => {} },
  fetch: async () => {
    throw new Error('no network in tests');
  },
};
const originalLoad = Module._load;
Module._load = function withFakeElectron(request, parent, isMain) {
  if (request !== 'electron') return originalLoad.call(this, request, parent, isMain);
  return {
    app: { getAppPath: () => appDir },
    ipcMain: { handle: (channel, fn) => handlers.set(channel, fn), on() {} },
    BrowserWindow: FakeWindow,
    session: { fromPartition: () => fakeSession },
    shell: { openExternal: async (url) => void done.openedOutside.push(url) },
  };
};
const accountModules = ['accounts.js', 'eaAccount.js', 'rockstarAccount.js'].map((name) => require(path.join(appDir, 'electron', name)));
Module._load = originalLoad;
const context = { userData, debug: { log() {} }, t: (_k, en) => en, appSecret: () => 'ab'.repeat(32), getConfig: () => null, getMainWindow: () => null };
for (const account of accountModules) account.register(context);

const tick = () => new Promise((resolve) => setImmediate(resolve));

// Starts a sign-in and gives its window once it is open.
async function openSignIn(channel) {
  const before = windows.length;
  const answer = handlers.get(channel)({});
  while (windows.length === before) await tick();
  return { answer, win: windows.at(-1) };
}

const CHANNELS = ['epic:login', 'steam:login', 'xbox-pc:login', 'psn:login', 'gog:login', 'ubisoft:login', 'ea:login', 'rockstar:login'];

for (const channel of CHANNELS) {
  test(`${channel}: a click before the page has finished loading keeps the window open`, async () => {
    const { answer, win } = await openSignIn(channel);
    win.failLoad('ERR_ABORTED');
    await tick();
    const stayedOpen = !win.isDestroyed();
    win.destroy();
    await answer;

    assert.equal(stayedOpen, true);
    assert.equal(win.shown, true, 'and it can be seen, so it can be closed');
  });

  test(`${channel}: a page that cannot be reached closes the window with the reason`, async () => {
    const { answer, win } = await openSignIn(channel);
    win.failLoad('ERR_INTERNET_DISCONNECTED');
    const result = await answer;

    assert.equal(result.ok, false);
    assert.match(result.error, /ERR_INTERNET_DISCONNECTED/);
    assert.equal(win.isDestroyed(), true);
  });
}

const util = (name) => require(path.join(appDir, 'util', name));
const jsonAnswer = (body) => ({ ok: true, status: 200, json: async () => body });
const cookie = (name, value) => (fakeSession.cookies.get = async () => [{ name, value, domain: '.example' }]);
const PLAYER = '0f1e2d3c-4b5a-4968-8776-655443322110';

/*
  How each account reaches its trade: `ready` prepares the signed-in page and `report` tells the app
  about it. The trade itself is the call that waits on `gate`.
*/
const TRADES = {
  'psn:login': {
    ready(stub, gate) {
      cookie('npsso', 'Ab3'.repeat(21) + 'Z');
      stub(util('psnAuth.js'), 'signIn', () => gate.then(() => ({ ok: true })));
    },
  },
  'gog:login': {
    ready(stub, gate) {
      stub(util('gogAuth.js'), 'exchangeCode', () => gate.then(() => ({ ok: true, token: { userId: '1', accessToken: 'a' } })));
      stub(util('gogAuth.js'), 'apiRequest', async () => ({ ok: false }));
      stub(util('gogAuth.js'), 'writeState', () => {});
    },
    report: (win) => win.webContents.emit('will-redirect', { preventDefault() {} }, 'https://embed.gog.com/on_login_success?origin=client&code=synthetic-code'),
  },
  'xbox-pc:login': {
    ready(stub, gate) {
      stub(require(path.join(appDir, 'parser', 'xboxPc.js')), 'extractXboxDirectAuthResult', () => ({ code: 'synthetic' }));
      stub(require(path.join(appDir, 'parser', 'xboxPc.js')), 'completeXboxDirectAuthentication', () => gate.then(() => ({ gamertag: 'Tester', xuid: '1' })));
    },
  },
  'epic:login': {
    ready(stub, gate) {
      stub(fakeSession, 'fetch', async () => jsonAnswer({ authorizationCode: 'synthetic' }));
      stub(util('epicAuth.js'), 'authenticateEpicWithCode', () => gate.then(() => ({ account_id: 'a'.repeat(32) })));
    },
  },
  'steam:login': {
    ready(stub, gate) {
      cookie('steamLoginSecure', '76561190000000000%7C%7Csynthetic');
      stub(util('steamAuth.js'), 'steamIdFromLoginCookie', () => '76561190000000000');
      stub(util('steamAuth.js'), 'siteCall', () => gate);
      stub(util('steamAuth.js'), 'fetchPersona', async () => 'Tester');
      stub(util('steamAuth.js'), 'saveSessionEncrypted', async () => {});
    },
  },
  'ubisoft:login': {
    ready(stub, gate, win) {
      win.url = 'https://connect.ubisoft.com/sdk.html';
      win.webContents.executeJavaScriptInIsolatedWorld = async () => ({});
      const session = { ticket: 'x'.repeat(40), sessionId: PLAYER, userId: PLAYER, expiresAt: Date.now() + 3600e3 };
      stub(util('ubisoftAuth.js'), 'sessionFromStorage', () => session);
      stub(util('ubisoftAuth.js'), 'openSession', () => gate.then(() => ({ ok: true, session, state: session })));
      stub(util('ubisoftAuth.js'), 'writeState', () => {});
    },
  },
  'ea:login': {
    ready(stub, gate) {
      cookie('sid', 'synthetic');
      stub(util('eaAuth.js'), 'keepCookies', (list) => list);
      stub(util('eaAuth.js'), 'mintToken', async () => ({ token: 'a', expiresAt: Date.now() + 3600e3 }));
      stub(util('eaAuth.js'), 'graphql', () => gate.then(() => ({ ok: true, data: { me: { player: { psd: '1', displayName: 'Tester' } } } })));
      stub(util('eaAuth.js'), 'writeState', () => {});
    },
  },
  'rockstar:login': {
    ready(stub, gate) {
      stub(util('rockstarAuth.js'), 'bearerFromCookies', () => 'a.b.c');
      stub(util('rockstarAuth.js'), 'jwtExpiry', () => Date.now() + 300e3);
      stub(fakeSession, 'fetch', () => gate.then(() => jsonAnswer({ accounts: [{ rockstarAccount: { rockstarId: '1', displayName: 'Tester' } }] })));
      stub(util('rockstarAuth.js'), 'writeState', () => {});
    },
  },
};

for (const channel of CHANNELS) {
  test(`${channel}: closing the window while the account is being connected does not say it was cancelled`, async (t) => {
    const realCookies = fakeSession.cookies.get;
    t.after(() => (fakeSession.cookies.get = realCookies));
    const { ready, report = (win) => win.webContents.emit('did-navigate', {}, win.url) } = TRADES[channel];
    let trade;
    const gate = new Promise((resolve) => (trade = resolve));
    const { answer, win } = await openSignIn(channel);
    ready((target, name, fake) => t.mock.method(target, name, fake), gate, win);
    report(win);
    for (let i = 0; i < 5; i += 1) await tick();

    win.destroy();
    const again = await handlers.get(channel)({});
    trade(new Uint8Array());
    const result = await answer;

    assert.equal(again.error, 'login-already-open', 'no second window meanwhile');
    assert.equal(result.ok, true, JSON.stringify(result));
  });
}

// What each store says when asked: first that it is out of reach, then as a trade usually goes.
const OUTAGES = {
  'ubisoft:login': (stub) => stub('ubisoftAuth.js', 'openSession', async () => ({ ok: false, error: 'ubisoft-unreachable' })),
  'ea:login': (stub) => stub('eaAuth.js', 'graphql', async () => ({ ok: false, error: 'ea-unreachable' })),
};
for (const [channel, outage] of Object.entries(OUTAGES)) {
  test(`${channel}: a sign-in traded while the store was out of reach is traded again a little later`, async (t) => {
    const realCookies = fakeSession.cookies.get;
    t.after(() => (fakeSession.cookies.get = realCookies));
    const settle = async () => {
      for (let i = 0; i < 5; i += 1) await tick();
    };
    const { answer, win } = await openSignIn(channel);
    TRADES[channel].ready((target, name, fake) => t.mock.method(target, name, fake), Promise.resolve(), win);
    let asked = 0;
    outage((name, method, down) => {
      const works = util(name)[method];
      t.mock.method(util(name), method, (...args) => (++asked === 1 ? down() : works(...args)));
    });
    const report = () => win.webContents.emit('did-navigate', {}, win.url);

    report();
    await settle();
    report();
    await settle();
    const askedAtOnce = asked;
    const now = Date.now();
    t.mock.method(Date, 'now', () => now + 11000);
    report();
    await settle();
    win.destroy();

    assert.equal(askedAtOnce, 1, 'not on every poll');
    assert.equal((await answer).ok, true);
  });
}

const RENEWALS = [
  { page: 'an outage page', status: 503, asksToReconnect: false },
  { page: 'no page at all in time', status: 0, asksToReconnect: false },
  { page: 'its sign-in page', status: 200, asksToReconnect: true },
];
for (const { page, status, asksToReconnect } of RENEWALS) {
  test(`rockstar: a renewal that gets ${page} ${asksToReconnect ? 'asks' : 'does not ask'} to sign in again`, async (t) => {
    const saved = { rockstarId: '1', cookies: [] };
    const written = [];
    const auth = util('rockstarAuth.js');
    t.mock.method(auth, 'readState', () => saved);
    t.mock.method(auth, 'writeState', (_options, state) => written.push(state));
    t.mock.method(auth, 'bearerFromCookies', () => '');
    t.mock.method(auth, 'awardedUrl', () => 'https://scapi.rockstargames.com/synthetic');
    const before = windows.length;
    const answer = handlers.get('rockstar:awarded')({}, { title: 'gta5', platform: 'pc' });
    while (windows.length === before) await tick();

    if (status) windows.at(-1).webContents.emit('did-navigate', {}, 'https://signin.rockstargames.com/', status);
    const now = Date.now();
    t.mock.method(Date, 'now', () => now + 30000);
    await answer;

    assert.deepEqual(written.map((state) => state.needsReconnect), asksToReconnect ? [true] : []);
  });
}

const SANDBOXED = { nodeIntegration: false, contextIsolation: true, sandbox: true };
const LOCKED = { ...SANDBOXED, webviewTag: false };
const EPIC_PREFS = { nodeIntegration: false, contextIsolation: true, partition: 'persist:epic-login' };
const XBOX_PREFS = { nodeIntegration: false, contextIsolation: true };
// What each store's window is and does on its own. `popup` is what a popup opens with, on top of its parent.
const WINDOWS = {
  'epic:login': { size: [520, 760], prefs: EPIC_PREFS, popup: { width: 520, height: 760, webPreferences: EPIC_PREFS } },
  'steam:login': { size: [900, 800], prefs: { nodeIntegration: false, contextIsolation: true, session: fakeSession }, shownAtOnce: true, popup: null, closed: 'login-cancelled' },
  'xbox-pc:login': { size: [560, 760], prefs: XBOX_PREFS, popup: { webPreferences: XBOX_PREFS } },
  'psn:login': { size: [560, 780], prefs: { ...SANDBOXED, partition: 'psn-login' }, clears: { after: 1 } },
  'gog:login': { size: [520, 760], prefs: { ...LOCKED, partition: 'gog-login' }, clears: { before: 1, after: 1 }, timesOut: true },
  'ubisoft:login': { size: [520, 760], prefs: { ...LOCKED, partition: 'ubisoft-login' }, clears: { before: 1, after: 1 }, timesOut: true },
  'ea:login': { size: [560, 780], prefs: { ...SANDBOXED, partition: 'ea-login' }, clears: { before: 1 } },
  'rockstar:login': { size: [560, 780], prefs: { ...SANDBOXED, partition: 'rockstar-login' }, clears: { before: 1 } },
};
const HOME = { 'gog:login': 'https://login.gog.com/', 'ubisoft:login': 'https://connect.ubisoft.com/' };

for (const [channel, own] of Object.entries(WINDOWS)) {
  test(`${channel}: its window keeps its own size, session, popups and way of being closed`, async () => {
    const cleared = done.cleared;
    const { answer, win } = await openSignIn(channel);
    const clearedBefore = done.cleared - cleared;
    const { width, height, webPreferences, autoHideMenuBar, show, title } = win.options;
    const popup = win.answerPopup ? win.answerPopup({ url: HOME[channel] || 'https://example.com/' }) : null;
    let titleKept = false;
    win.emit('page-title-updated', { preventDefault: () => (titleKept = true) });
    win.emit('ready-to-show');
    const again = await handlers.get(channel)({});
    win.destroy();

    assert.deepEqual([width, height], own.size);
    assert.deepEqual(webPreferences, own.prefs);
    assert.equal(autoHideMenuBar, true);
    assert.match(title, /^Connect /);
    assert.equal(titleKept, true);
    assert.equal(show, own.shownAtOnce ? undefined : false);
    assert.equal(win.shown === true, !own.shownAtOnce);
    assert.deepEqual(popup, own.popup === null ? null : { action: 'allow', overrideBrowserWindowOptions: { parent: win, autoHideMenuBar: true, webPreferences: own.prefs, ...own.popup } });
    assert.deepEqual(again, { ok: false, error: 'login-already-open' });
    assert.ok(win.focused >= 1, 'asking again brings the open window forward');
    assert.deepEqual(await answer, { ok: false, error: own.closed || 'window-closed' });
    assert.equal(clearedBefore, own.clears?.before || 0);
    assert.equal(done.cleared - cleared - clearedBefore, own.clears?.after || 0);
  });

  test(`${channel}: a sign-in left alone ${own.timesOut ? 'gives up after ten minutes' : 'waits for the user'}`, async (t) => {
    const { mock } = t;
    mock.timers.enable({ apis: ['setTimeout'] });
    const { answer, win } = await openSignIn(channel);
    mock.timers.tick(10 * 60 * 1000 - 1);
    const openBefore = !win.isDestroyed();
    mock.timers.tick(1);
    const closed = win.isDestroyed();
    win.destroy();

    assert.equal(openBefore, true);
    assert.equal(closed, own.timesOut === true);
    if (own.timesOut) assert.deepEqual(await answer, { ok: false, error: 'login-timeout' });
  });
}

const settle = async () => {
  for (let i = 0; i < 8; i += 1) await tick();
};
const keepCookies = (t) => {
  const real = fakeSession.cookies.get;
  t.after(() => (fakeSession.cookies.get = real));
};

// How often each window looks again by itself, for a sign-in that ends without moving the page.
const POLLS = { 'steam:login': 2000, 'xbox-pc:login': 400, 'psn:login': 1000, 'ubisoft:login': 1500, 'ea:login': 2000, 'rockstar:login': 1000 };
for (const [channel, every] of Object.entries(POLLS)) {
  test(`${channel}: a sign-in that moves no page is seen within ${every} ms`, async (t) => {
    keepCookies(t);
    t.mock.timers.enable({ apis: ['setInterval'] });
    const { answer, win } = await openSignIn(channel);
    TRADES[channel].ready((target, name, fake) => t.mock.method(target, name, fake), Promise.resolve(new Uint8Array()), win);
    t.mock.timers.tick(every - 1);
    await settle();
    const before = win.isDestroyed();
    t.mock.timers.tick(1);

    assert.equal((await answer).ok, true);
    assert.equal(before, false);
  });
}

for (const channel of ['epic:login', 'xbox-pc:login']) {
  test(`${channel}: a sign-in that ends in a popup connects the account`, async (t) => {
    const { answer, win } = await openSignIn(channel);
    TRADES[channel].ready((target, name, fake) => t.mock.method(target, name, fake), Promise.resolve(), win);
    const popup = new FakeWindow({});
    win.webContents.emit('did-create-window', popup);
    popup.webContents.emit('did-navigate', {}, 'https://example.com/');

    assert.equal((await answer).ok, true);
  });
}

// A trade the store refuses: some windows wait for another try, the others close with the reason.
const REFUSALS = {
  'psn:login': { closes: true },
  'gog:login': { closes: true },
  'xbox-pc:login': { closes: true },
  'epic:login': {},
  'steam:login': {},
  'ea:login': {},
  'rockstar:login': {},
  'ubisoft:login': {},
};
for (const [channel, { closes = false }] of Object.entries(REFUSALS)) {
  test(`${channel}: a refused sign-in ${closes ? 'closes the window with the reason' : 'leaves the window for another try'}`, async (t) => {
    keepCookies(t);
    const { ready, report = (win) => win.webContents.emit('did-navigate', {}, win.url) } = TRADES[channel];
    const { answer, win } = await openSignIn(channel);
    ready((target, name, fake) => t.mock.method(target, name, fake), Promise.reject(new Error('synthetic-refusal')), win);
    report(win);
    await settle();
    const closed = win.isDestroyed();
    win.destroy();
    const result = await answer;

    assert.equal(closed, closes);
    assert.equal(result.error, closes ? 'synthetic-refusal' : WINDOWS[channel].closed || 'window-closed');
  });
}

// The account ends up connected whatever the page did meanwhile, so the window must not say it failed.
for (const channel of CHANNELS) {
  for (const accepted of [true, false]) {
    test(`${channel}: when the page fails to load during a trade the store ${accepted ? 'accepts, the account is connected' : 'refuses, the window closes'}`, async (t) => {
      keepCookies(t);
      const { ready, report = (win) => win.webContents.emit('did-navigate', {}, win.url) } = TRADES[channel];
      let trade;
      const gate = new Promise((resolve) => (trade = resolve));
      const { answer, win } = await openSignIn(channel);
      ready((target, name, fake) => t.mock.method(target, name, fake), gate, win);
      report(win);
      await settle();
      win.failLoad('ERR_CONNECTION_REFUSED');
      await settle();
      trade(accepted ? new Uint8Array() : Promise.reject(new Error('synthetic-refusal')));
      const result = await answer;

      assert.equal(result.ok, accepted, JSON.stringify(result));
      assert.equal(win.isDestroyed(), true);
      if (!accepted) assert.match(result.error, REFUSALS[channel].closes ? /synthetic-refusal/ : /ERR_CONNECTION_REFUSED/);
    });
  }
}

for (const [channel, home] of Object.entries(HOME)) {
  test(`${channel}: a page elsewhere never loads in the window, and a link to it opens in the browser`, async () => {
    const { answer, win } = await openSignIn(channel);
    const go = (event, url) => {
      let stopped = false;
      win.webContents.emit(event, { preventDefault: () => (stopped = true) }, url);
      return stopped;
    };
    done.openedOutside.length = 0;
    const seen = {
      home: go('will-navigate', home),
      link: go('will-navigate', 'https://example.com/link'),
      redirect: go('will-redirect', 'https://example.com/redirect'),
      insecure: go('will-navigate', 'http://example.com/'),
      popup: win.answerPopup({ url: 'https://example.com/popup' }),
    };
    win.destroy();
    await answer;

    assert.deepEqual(seen, { home: false, link: true, redirect: true, insecure: true, popup: { action: 'deny' } });
    assert.deepEqual(done.openedOutside, ['https://example.com/link', 'https://example.com/popup']);
  });
}
