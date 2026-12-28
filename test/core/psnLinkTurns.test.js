'use strict';

// The PlayStation link pass of the whole library and the one of a game just opened, asked at once.

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const { makeTempDir } = require('../helpers/tempDir');

const appDir = path.join(__dirname, '..', '..', 'app');
const handlers = new Map();
const load = Module._load;
Module._load = function withFakeElectron(request, ...rest) {
  if (request !== 'electron') return load.call(this, request, ...rest);
  return { app: { getAppPath: () => appDir }, ipcMain: { handle: (channel, fn) => handlers.set(channel, fn), on() {} }, BrowserWindow: class {}, session: {}, shell: {} };
};
const accounts = require(path.join(appDir, 'electron', 'accounts.js'));
Module._load = load;
accounts.register({
  userData: makeTempDir('aw-psn-turns-'),
  debug: { log() {} },
  t: (_key, english) => english,
  appSecret: () => 'ab'.repeat(32),
  getConfig: () => ({ achievement: { lang: 'french' } }),
  getMainWindow: () => null,
});

const realFetch = globalThis.fetch;
after(() => (globalThis.fetch = realFetch));
let asked = 0;
let answer = null;
globalThis.fetch = () => {
  asked += 1;
  return new Promise((resolve) => (answer = () => resolve({ ok: false, status: 404, headers: new Map(), json: async () => null, text: async () => '' })));
};
const tick = () => new Promise((resolve) => setTimeout(resolve, 20));
const link = (game, request) => handlers.get('psn:link-games')({ sender: null }, [game], request);
// Answers every request until the promise given is settled.
async function answeredUntil(promise) {
  let settled = false;
  promise.finally(() => (settled = true));
  while (!settled) {
    if (answer) answer();
    answer = null;
    await tick();
  }
  return promise;
}

const FOREIGN = { appid: '480', name: 'Sharks', lang: 'french', achievements: [{ name: 'A', displayName: 'Hunter', description: 'Kill 50 sharks with the harpoon.' }] };
const FRENCH = { appid: '481', name: 'Requins', lang: 'french', achievements: [{ name: 'A', displayName: 'Chasseur', description: 'Tuez tous les requins avec le harpon.' }] };

test('a game opened in the player\'s language asks nothing of the network', async () => {
  assert.equal((await link(FRENCH, { textsOnly: true })).started, true);
  await accounts.trophyLinksSettled();
  assert.equal(asked, 0);
});

test('the library pass waits for the opened game instead of being dropped', { timeout: 20000 }, async () => {
  assert.equal((await link(FOREIGN, { textsOnly: true })).started, true);
  // The lookup is held open: the runner's own limit ends a test where none is ever asked.
  while (!answer) await tick();
  const library = link(FRENCH, {});
  assert.equal((await link(FRENCH, {})).started, false, 'a second library pass is not queued');
  assert.equal((await answeredUntil(library)).started, true);
  await answeredUntil(accounts.trophyLinksSettled());
  assert.equal((await link(FRENCH, {})).started, true, 'the next scan may ask again');
  await answeredUntil(accounts.trophyLinksSettled());
});
