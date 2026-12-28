'use strict';

/*
  A store is declared once (util/storeAccounts.js). What still names its own file or its own channels
  is checked against that table, so a new store missing from it shows up here.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { makeTempDir } = require('../helpers/tempDir');

const appDir = path.join(__dirname, '..', '..', 'app');
const util = (name) => require(path.join(appDir, 'util', name));
const { STORE_ACCOUNTS } = util('storeAccounts.js');

const handlers = new Map();
const originalLoad = Module._load;
Module._load = function withFakeElectron(request, parent, isMain) {
  if (request !== 'electron') return originalLoad.call(this, request, parent, isMain);
  return { app: { getAppPath: () => appDir }, ipcMain: { handle: (channel, fn) => handlers.set(channel, fn), on() {} }, BrowserWindow: class {}, session: {}, shell: {} };
};
const accounts = require(path.join(appDir, 'electron', 'accounts.js'));
Module._load = originalLoad;

test('every sign-in file a store writes is the one the table names', () => {
  const profile = makeTempDir('aw-store-accounts-');
  const own = {
    steam: util('steamAuth.js').resolveSteamSessionFile(profile),
    ea: util('eaAuth.js').authFile(profile),
    rockstar: util('rockstarAuth.js').authFile(profile),
    ubisoft: util('ubisoftAuth.js').authFile(profile),
    gog: util('gogAuth.js').authFile(profile),
  };
  for (const [id, file] of Object.entries(own)) {
    const { file: declared } = STORE_ACCOUNTS.find((account) => account.id === id);
    assert.equal(path.relative(profile, file).split(path.sep).join('/'), declared);
  }
  const sources = { epic: 'util/epicAuth.js', psn: 'util/psnAuth.js', xbox: 'parser/xboxPcCore.js', retroachievements: 'parser/retroAchievements.js' };
  for (const [id, source] of Object.entries(sources)) {
    const { file } = STORE_ACCOUNTS.find((account) => account.id === id);
    assert.ok(fs.readFileSync(path.join(appDir, source), 'utf8').includes(`'${path.basename(file)}'`), `${source} writes ${file}`);
  }
  assert.equal(STORE_ACCOUNTS.length, Object.keys(own).length + Object.keys(sources).length);
});

test('no sign-in file ever travels in a profile backup', () => {
  const { classify } = util('profileInventory.js');
  for (const { file } of STORE_ACCOUNTS) assert.deepEqual(classify(file), { include: false, rule: null, reason: 'secret' }, file);
});

test('each account answers for its state, and the refresh pass follows those that need it', () => {
  for (const id of ['epic:auth-status', 'steam:auth-status', 'xbox-pc:status', 'retroachievements:status', 'psn:status', 'rockstar:status', 'ea:status', 'ubisoft:status', 'gog:status']) {
    assert.equal(handlers.has(id), true, id);
  }
  assert.deepEqual(accounts.backgroundRefreshes().map(([id]) => id), ['psn', 'xbox', 'retroachievements', 'ea']);
  for (const [, refresh] of accounts.backgroundRefreshes()) assert.equal(typeof refresh, 'function');
});
