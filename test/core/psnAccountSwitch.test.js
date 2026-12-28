'use strict';

// Two PlayStation accounts one after the other, through the channels the Settings card calls, against
// a stubbed Electron and Sony: each one only ever sees its own trophies.

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { makeTempDir } = require('../helpers/tempDir');

const appDir = path.join(__dirname, '..', '..', 'app');
const userData = makeTempDir('aw-psn-switch-');
const handlers = new Map();
const sent = [];
const load = Module._load;
Module._load = function withFakeElectron(request, ...rest) {
  if (request !== 'electron') return load.call(this, request, ...rest);
  return { app: { getAppPath: () => appDir }, ipcMain: { handle: (channel, fn) => handlers.set(channel, fn), on() {} }, BrowserWindow: class {}, session: {}, shell: {} };
};
const accounts = require(path.join(appDir, 'electron', 'accounts.js'));
Module._load = load;
accounts.register({
  userData,
  debug: { log() {} },
  t: (_key, english) => english,
  appSecret: () => 'ab'.repeat(32),
  getConfig: () => null,
  getMainWindow: () => ({ isDestroyed: () => false, webContents: { send: (channel) => sent.push(channel) } }),
});
const psnLibrary = require(path.join(appDir, 'parser', 'psnLibrary.js'));

const ANNA = { code: 'v3.ANNA', number: '1111111111111111111', name: 'Anna', npsso: 'a'.repeat(64) };
const BEN = { code: 'v3.BEN', number: '2222222222222222222', name: 'Ben', npsso: 'b'.repeat(64) };
let sonyKnowsNames = true;
const realFetch = globalThis.fetch;
after(() => (globalThis.fetch = realFetch));
globalThis.fetch = async (input, init = {}) => {
  const url = String(input);
  const headers = init.headers || {};
  const said = `${headers.Cookie || ''}${headers.Authorization || ''}${init.body || ''}`;
  const who = [ANNA, BEN].find((account) => [account.npsso, account.name, account.code].some((mark) => said.includes(mark)));
  const answer = (body, extra = {}) => ({ ok: true, status: 200, headers: new Map(), json: async () => body, ...extra });
  if (url.includes('/authorize?')) return answer(null, { ok: false, status: 302, headers: new Map([['location', `x://redirect/?code=${who.code}`]]) });
  if (url.endsWith('/token')) return answer({ access_token: `${who.name}-access`, refresh_token: `${who.name}-refresh`, expires_in: 3600, refresh_token_expires_in: 5184000 });
  if (url.includes('/trophyTitles')) return answer({ trophyTitles: [] });
  if (url.endsWith('/trophySummary')) return sonyKnowsNames ? answer({ accountId: who.number }) : answer(null, { ok: false, status: 503 });
  if (url.endsWith('/profiles')) return answer({ onlineId: who.name });
  return answer({}); // the played and purchased lists, empty
};

const call = (channel, ...args) => handlers.get(channel)({ sender: null }, ...args);
const games = () => psnLibrary.listCachedTitles();

test('the lists of a sign-in Sony never named are not given to the next account', async () => {
  psnLibrary.setUserDataPath(userData);
  sonyKnowsNames = false;
  await call('psn:login-npsso', ANNA.npsso);
  const old = path.join(psnLibrary.cacheRoot(), 'NPWR99999_00');
  psnLibrary.writeJson(path.join(old, 'schema.json'), { listId: 'NPWR99999_00', name: 'Old', achievement: { list: [{ name: '0' }] }, meta: {} });
  sonyKnowsNames = true;
  await call('psn:login-npsso', BEN.npsso);
  assert.equal((await call('psn:import')).ok, true);
  assert.deepEqual(games(), []);
  await call('psn:logout');
  fs.rmSync(psnLibrary.cacheRoot(), { recursive: true, force: true });
  sent.length = 0;
});

test('a second account starts empty, and the first one finds its games again without a new download', async () => {
  psnLibrary.setUserDataPath(userData);
  assert.equal((await call('psn:login-npsso', ANNA.npsso)).ok, true);
  // What a version that did not sign the lists yet had saved.
  const file = (name) => path.join(psnLibrary.cacheRoot(), 'NPWR11111_00', name);
  psnLibrary.writeJson(file('schema.json'), { listId: 'NPWR11111_00', name: 'Astro', achievement: { list: [{ name: '0' }] }, meta: {} });
  psnLibrary.writeJson(file('state.json'), { 0: { earned: true, earned_time: 1700000000 } });

  assert.equal((await call('psn:login-npsso', BEN.npsso)).ok, true);
  assert.equal((await call('psn:import')).ok, true);
  assert.deepEqual(games(), []);
  assert.deepEqual(sent.splice(0), ['psn:library-changed']);

  await call('psn:logout');
  await call('psn:login-npsso', ANNA.npsso);
  assert.equal((await call('psn:import')).ok, true);
  assert.deepEqual(games(), ['psn-NPWR11111_00']);
  assert.deepEqual(sent.splice(0), ['psn:library-changed']);

  sonyKnowsNames = false;
  await call('psn:login-npsso', BEN.npsso);
  assert.equal((await call('psn:import')).ok, false, 'nothing is imported for an account Sony did not name');
  assert.deepEqual(games(), ['psn-NPWR11111_00']);
});
