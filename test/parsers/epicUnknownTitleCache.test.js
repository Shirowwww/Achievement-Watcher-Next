'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { makeTempDir } = require('../helpers/tempDir');

const epicIdentity = require('../../app/util/epicIdentity.js');
const { setRelay } = require('../../app/util/ipcInvoke.js');
const request = require('../../app/node_modules/request-zero');
const epic = require('../../app/parser/epic.js');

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
