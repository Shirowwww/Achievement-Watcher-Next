'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { makeTempDir } = require('../helpers/tempDir');

const epicIdentity = require('../../app/util/epicIdentity.js');
const { setRelay } = require('../../app/util/ipcInvoke.js');
const request = require('../../app/node_modules/request-zero');
const epic = require('../../app/parser/epic.js');
const rememberedGames = require('../../app/parser/rememberedGames.js');
const cacheFreshness = require('../../app/util/cacheFreshness.js');
const { clearSafeCaches } = require('../../app/util/clearableCaches.js');

test('a game saved without its title gets it once Epic knows it, and stays listed until then', async (t) => {
  epic.setUserDataPath(makeTempDir('aw-epic-title-'));
  const offline = async () => {
    throw new Error('getaddrinfo ENOTFOUND');
  };
  t.mock.method(epicIdentity, 'resolveEpicArtifactIdentity', async () => null);
  t.mock.method(request, 'get', offline);
  const getJson = t.mock.method(request, 'getJson', async () => ({ achievements: [{ achievement: { name: 'ACH_1', unlockedDisplayName: 'First' } }] }));
  let lookup = async () => undefined;
  setRelay({ invoke: async (channel) => (channel === 'get-title-from-epic-id' ? lookup() : null), send() {} });
  t.after(() => setRelay(null));
  const read = () => epic.getGameData({ appID: 'Kinglet', lang: 'english' });

  assert.equal((await read()).name, 'Unknown game');
  getJson.mock.mockImplementation(offline);
  lookup = offline;
  assert.equal((await read()).achievement.total, 1);
  lookup = async () => 'Civilization VI';
  const named = await read();
  assert.equal(named.name, 'Civilization VI');
  assert.equal(named.achievement.total, 1);
  lookup = offline;
  assert.equal((await read()).name, 'Civilization VI');
});

test('a new game keeps its achievements when nobody can say its title', async (t) => {
  epic.setUserDataPath(makeTempDir('aw-epic-untitled-'));
  const refused = async () => {
    throw new Error('EGData item lookup unanswered');
  };
  t.mock.method(epicIdentity, 'resolveEpicArtifactIdentity', async () => null);
  t.mock.method(request, 'get', refused);
  t.mock.method(request, 'getJson', async () => ({ achievements: [{ achievement: { name: 'ACH_1', unlockedDisplayName: 'First' } }] }));
  setRelay({ invoke: async (channel) => (channel === 'get-title-from-epic-id' ? refused() : null), send() {} });
  t.after(() => setRelay(null));

  const game = await epic.getGameData({ appID: 'Untitled', lang: 'english' });
  assert.deepEqual([game.name, game.achievement.total], ['Unknown game', 1]);
});

test('a list kept through "Clear caches" is asked for again, and serves until Epic answers', async (t) => {
  const root = makeTempDir('aw-epic-kept-');
  epic.setUserDataPath(root);
  const named = (...names) => ({ achievements: names.map((name) => ({ achievement: { name, unlockedDisplayName: name } })) });
  t.mock.method(epicIdentity, 'resolveEpicArtifactIdentity', async () => null);
  const getJson = t.mock.method(request, 'getJson', async () => named('ACH_1'));
  setRelay({ invoke: async (channel) => ({ 'get-title-from-epic-id': 'Racer 6', 'get-steam-data': { achievements: [{ name: 'STEAM_1' }] } })[channel] || null, send() {} });
  let steamappid;
  t.after(() => setRelay(null));
  t.mock.method(request, 'get', async () => Promise.reject(new Error('offline')));
  const read = () => epic.getGameData({ appID: 'racer', lang: 'english', steamappid });
  const names = async () => (await read()).achievement.list.map((entry) => entry.name);

  assert.deepEqual(await names(), ['ACH_1']);
  rememberedGames.record(root, 'racer');
  await clearSafeCaches(root);
  getJson.mock.mockImplementation(async () => Promise.reject(new Error('offline')));
  assert.deepEqual(await names(), ['ACH_1']);
  steamappid = '480';
  assert.deepEqual(await names(), ['ACH_1'], 'the Steam list never stands in for it');
  steamappid = undefined;
  getJson.mock.mockImplementation(async () => named('ACH_1', 'ACH_NEW'));
  assert.deepEqual(await cacheFreshness.run(true, names), ['ACH_1'], 'the opening scan does not wait');
  assert.deepEqual(await names(), ['ACH_1', 'ACH_NEW']);
  const asked = getJson.mock.callCount();
  await read();
  assert.equal(getJson.mock.callCount(), asked, 'answered once, kept as before');
});
