'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const appDir = path.join(__dirname, '..', '..', 'app');
const epicAuth = require('../../app/util/epicAuth.js');
const { setRelay } = require('../../app/util/ipcInvoke.js');
const epicOfficial = require('../../app/parser/epicOfficial.js');

const SECRET = 'synthetic';
const root = makeTempDir('aw-epic-signed-out-');
const { answerEpicAccount } = loadAccounts();

// The main process's side, with a stand-in for Electron.
function loadAccounts() {
  const electron = { app: { getAppPath: () => appDir }, ipcMain: { handle() {}, on() {} }, BrowserWindow: class {}, session: {} };
  const load = Module._load;
  Module._load = (request, ...rest) => (request === 'electron' ? electron : load(request, ...rest));
  try {
    const accounts = require(path.join(appDir, 'electron', 'accounts.js'));
    accounts.register({ userData: root, debug: { log() {} }, t: (key, text) => text, appSecret: () => SECRET, getConfig: () => null, getMainWindow: () => null });
    return accounts;
  } finally {
    Module._load = load;
  }
}

/*
  The owned list outlives the sign-in, with games Epic had not answered for yet. Asking for them without
  a working account was counted as Epic being down, and the public lists went unread for 10 minutes.
*/
const saved = (token) => epicAuth.saveEpicTokensEncrypted(path.join(root, 'epic_tokens.enc'), token, SECRET);
for (const [state, prepare] of [
  ['signed out', () => epicAuth.clearEpicTokens({ userDataDir: root })],
  ['whose sign-in Epic no longer accepts', () => saved({ access_token: 'old', refresh_token: 'old', account_id: 'a'.repeat(32), expires_in: -10 })],
  ['whose sign-in cannot be renewed', () => saved({ access_token: 'old', account_id: 'a'.repeat(32), expires_in: -10 })],
]) {
  test(`an account ${state} does not stop the public achievement lists`, async (t) => {
    epicOfficial.setUserDataPath(root);
    const cache = path.join(root, 'steam_cache', 'epicOfficial', 'owned-library.json');
    const unanswered = ['a', 'b', 'c', 'd'].map((name) => ({ namespace: `ns-${name}`, catalogItemId: `item-${name}`, appName: name }));
    fs.mkdirSync(path.dirname(cache), { recursive: true });
    fs.writeFileSync(cache, JSON.stringify({ fetchedAt: Date.now(), games: [], unanswered }));
    await prepare();
    const asked = [];
    t.mock.method(globalThis, 'fetch', async (url) => {
      if (/oauth\/token/.test(url)) return { ok: false, status: 400, json: async () => ({ errorMessage: 'invalid_grant' }) };
      asked.push(new URL(url).host);
      return { ok: true, status: 200, headers: new Headers(), json: async () => ({ data: { Achievement: {} } }) };
    });
    setRelay({ invoke: async (channel, request) => (channel === 'epic:fetch-json' ? (await answerEpicAccount({ request })).epicAccountAnswer.result : null), send() {} });
    t.after(() => setRelay(null));

    await epicOfficial.scanOwned();
    assert.equal(await epicOfficial._internal.fetchEpicAchievementSchemaBySandbox('installed-game'), null, 'Epic answers: no achievements');
    assert.deepEqual(asked, ['launcher.store.epicgames.com']);
  });
}
