'use strict';

/*
  The Xbox sign-in window reads one single-use code, seen by several navigation events and by a poll.
  Microsoft takes it once: a second exchange is refused, and the refusal used to win over the first.
*/

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const { EventEmitter } = require('node:events');

const appDir = path.join(__dirname, '..', '..', 'app');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-xbox-login-'));
after(() => fs.rmSync(userData, { recursive: true, force: true }));

const handlers = new Map();
const windows = [];
class FakeContents extends EventEmitter {
  url = 'about:blank';
  getURL = () => this.url;
  isDestroyed = () => false;
  setWindowOpenHandler() {}
}
class FakeWindow extends EventEmitter {
  constructor() {
    super();
    this.webContents = new FakeContents();
    windows.push(this);
  }
  isDestroyed = () => false;
  destroy() {}
  loadURL = async (url) => {
    this.loaded = url;
  };
}
const originalLoad = Module._load;
Module._load = function withFakeElectron(request, parent, isMain) {
  if (request !== 'electron') return originalLoad.call(this, request, parent, isMain);
  return {
    app: { getAppPath: () => appDir },
    ipcMain: { handle: (channel, fn) => handlers.set(channel, fn), on() {} },
    BrowserWindow: FakeWindow,
    session: {},
  };
};
const accounts = require(path.join(appDir, 'electron', 'accounts.js'));
Module._load = originalLoad;
accounts.register({ userData, debug: { log() {} }, t: (_k, en) => en, appSecret: () => '', getConfig: () => null, getMainWindow: () => null });

test('the sign-in code is exchanged once, however many times the window reports it', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const xboxPc = require(path.join(appDir, 'parser', 'xboxPc.js'));
  const real = xboxPc.completeXboxDirectAuthentication;
  after(() => {
    xboxPc.completeXboxDirectAuthentication = real;
  });
  let exchanges = 0;
  let answer;
  xboxPc.completeXboxDirectAuthentication = async () => {
    exchanges += 1;
    if (exchanges > 1) throw new Error('invalid_grant');
    return new Promise((resolve) => (answer = resolve));
  };

  const signingIn = handlers.get('xbox-pc:login')({});
  const { webContents, loaded } = windows[0];
  const callback = new URL(xboxPc.XBOX_PC_REDIRECT_URI);
  callback.searchParams.set('code', 'synthetic');
  callback.searchParams.set('state', new URL(loaded).searchParams.get('state'));
  webContents.url = callback.toString();
  webContents.emit('will-redirect', {}, webContents.url);
  webContents.emit('did-navigate');
  t.mock.timers.tick(1000); // the URL poll sees the callback again while the exchange is pending
  answer({ gamertag: 'Tester', xuid: '1' });

  assert.deepEqual(await signingIn, { ok: true, gamertag: 'Tester', xuid: '1' });
  assert.equal(exchanges, 1);
});
