'use strict';

// What was stamped while the PC's clock was ahead must not stay as it is until that date.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const Module = require('node:module');
const { makeTempDir } = require('../helpers/tempDir.js');

const appDir = path.join(__dirname, '..', '..', 'app');
const util = (name) => require(path.join(appDir, 'util', name));
const NOW = Date.now();
const AHEAD = NOW + 400 * 24 * 60 * 60 * 1000;

test('a missing cover is looked for again', () => {
  const file = path.join(makeTempDir('aw-clock-'), 'misses.json');
  const { createCoverMissStore } = util('coverRecovery.js');
  createCoverMissStore({ file, now: () => AHEAD }).add('portrait:1');
  assert.equal(createCoverMissStore({ file, now: () => NOW }).has('portrait:1'), false);
});

test('an Epic id nothing named is looked up again', async () => {
  const cacheFile = path.join(makeTempDir('aw-clock-'), 'cache', 'epic.json');
  const { resolveEpicTitle } = util('epicTitle.js');
  const identity = (displayName) => ({ resolveEpicArtifactIdentity: async () => (displayName ? { displayName } : null), resolveEpicNamespaceName: async () => '' });
  assert.equal(await resolveEpicTitle('Kinglet', { cacheFile, now: () => AHEAD, identity: identity('') }), '');
  assert.equal(await resolveEpicTitle('Kinglet', { cacheFile, now: () => NOW, identity: identity('Civilization VI') }), 'Civilization VI');
});

test('the extensions are checked for a newer release again', async () => {
  const steamPath = makeTempDir('aw-clock-');
  const plugin = path.join(steamPath, 'millennium', 'plugins', 'aw-next');
  fs.mkdirSync(plugin, { recursive: true });
  fs.writeFileSync(path.join(plugin, 'plugin.json'), JSON.stringify({ name: 'aw-next', version: '0.1.0' }));
  let asked = 0;
  await util('extensionUpdate.js').updateExtensions({ env: { steamPath }, fetchRelease: async () => ((asked += 1), { assets: [] }), now: () => NOW, readCheckedAt: () => AHEAD });
  assert.equal(asked, 1);
});

test('a translated title is asked for again', () => {
  const gameTitle = util('gameTitle.js');
  gameTitle.setUserDataPath(makeTempDir('aw-clock-'));
  gameTitle.storeLocalizedTitles({ 1687950: {} }, AHEAD);
  assert.deepEqual(gameTitle.staleLocalizedAppids([{ appid: '1687950', source: 'Steam (Player)' }], NOW), ['1687950']);
});

test('a cached achievement list is compared with Steam again', async () => {
  const filePath = path.join(makeTempDir('aw-clock-'), '620.db');
  const list = [{ name: 'A', displayName: 'One', description: '.', hidden: 0 }];
  fs.writeFileSync(filePath, JSON.stringify({ name: 'Portal 2', appid: '620', achievement: { total: 1, list }, unknownCheckedAt: AHEAD }));
  let asked = 0;
  await util('achievementListRecheck.js').recheckCachedList({ filePath, list: [...list], fetchSchema: async () => ((asked += 1), list), now: NOW });
  assert.equal(asked, 1);
});

test('the game page reads the store again', async () => {
  const cacheDir = makeTempDir('aw-clock-');
  let asked = 0;
  const open = (now) =>
    util('gameDetailsService.js')
      .createGameDetailsService({
        cacheDir,
        now: () => now,
        getJson: async () => Promise.reject(Object.assign(new Error('HTTP 404'), { status: 404 })),
        fetchSteamStore: async () => ((asked += 1), { data: { name: 'Night Town', short_description: 'A city.' }, answered: true }),
      })
      .get({ appid: '100', source: 'Goldberg', name: 'Night Town' });
  await open(AHEAD);
  await open(NOW);
  assert.equal(asked, 2);
});

test('the daily PlayStation store lookups start over', async () => {
  const load = Module._load;
  Module._load = (request, ...rest) => (request === 'electron' ? { app: {}, ipcMain: { handle() {}, on() {} }, session: {} } : load(request, ...rest));
  let accounts;
  try {
    accounts = require(path.join(appDir, 'electron', 'accounts.js'));
  } finally {
    Module._load = load;
  }
  assert.deepEqual(accounts.storeQuota({ since: AHEAD, used: 30, pausedUntil: AHEAD }, NOW), { since: NOW, used: 0, pausedUntil: 0 });
  assert.deepEqual(accounts.storeQuota({ since: NOW - 1000, used: 4, pausedUntil: NOW + 1000 }, NOW), { since: NOW - 1000, used: 4, pausedUntil: NOW + 1000 });
});
