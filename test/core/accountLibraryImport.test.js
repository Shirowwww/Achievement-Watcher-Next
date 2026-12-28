'use strict';

/*
  The Ubisoft and GOG libraries follow one set of rules: what a click and a scan each ask, when the
  cached copy is kept, and whose library a finished import may write. Real ipcMain handlers, stubbed
  Electron, a stubbed importer and no network.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const { makeTempDir } = require('../helpers/tempDir');

const appDir = path.join(__dirname, '..', '..', 'app');
const userData = makeTempDir('aw-library-import-');
const handlers = new Map();
const sent = [];
const originalLoad = Module._load;
Module._load = function withFakeElectron(request, parent, isMain) {
  if (request !== 'electron') return originalLoad.call(this, request, parent, isMain);
  return { app: { getAppPath: () => appDir }, ipcMain: { handle: (channel, fn) => handlers.set(channel, fn), on() {} }, BrowserWindow: class {}, session: {}, shell: {} };
};
const accounts = { ubisoft: require(path.join(appDir, 'electron', 'ubisoftAccount.js')), gog: require(path.join(appDir, 'electron', 'gogAccount.js')) };
Module._load = originalLoad;
const mainWindow = { isDestroyed: () => false, webContents: { send: (channel) => sent.push(channel) } };
for (const account of Object.values(accounts)) account.register({ userData, debug: { log() {} }, t: (_k, en) => en, getConfig: () => ({ achievement: { lang: 'english' } }), getMainWindow: () => mainWindow });

const HOUR = 60 * 60 * 1000;
const sender = () => {
  const progress = [];
  return { progress, isDestroyed: () => false, send: (channel, p) => progress.push([channel, p]) };
};

// A connected account and an importer the test answers for.
function connected(t, store, importLibrary) {
  const auth = require(path.join(appDir, 'util', `${store}Auth.js`));
  const library = require(path.join(appDir, 'parser', `${store}Account.js`));
  const world = { state: { kind: 'aw', userId: '1', accessToken: 'a' }, cached: null, written: [], states: [], asked: 0 };
  const stub = (target, name, fake) => t.mock.method(target, name, fake);
  stub(auth, 'readState', () => world.state);
  stub(auth, 'writeState', (_options, state) => world.states.push(state));
  stub(auth, 'isUsable', () => true);
  stub(library, 'readLibrary', () => world.cached);
  stub(library, 'writeLibrary', (_dir, result) => world.written.push(result));
  stub(library, 'libraryDigest', (lib) => (lib ? JSON.stringify(lib.games) : ''));
  stub(library, 'localeFor', () => 'en-US');
  stub(library, 'importLibrary', (options) => {
    world.asked += 1;
    return importLibrary(options, world);
  });
  sent.length = 0;
  return world;
}
const LIBRARY = { owned: 2, games: ['one'] };

for (const store of ['ubisoft', 'gog']) {
  const click = (from = sender()) => handlers.get(`${store}:import`)({ sender: from });
  const scan = (options) => handlers.get(`${store}:account-refresh`)({}, options);

  test(`${store}: a click imports with progress, and a second one joins it`, async (t) => {
    const world = connected(t, store, async ({ onProgress }) => {
      onProgress({ done: 1 });
      return LIBRARY;
    });
    const from = sender();
    const [first, second] = await Promise.all([click(from), click()]);

    const expected = { ok: true, result: { owned: 2, games: 1, changed: true } };
    assert.deepEqual([first, second], [expected, expected]);
    assert.equal(world.asked, 1);
    assert.deepEqual(world.written, [LIBRARY]);
    assert.deepEqual(from.progress, [[`${store}:import-progress`, { done: 1 }]]);
    assert.deepEqual(sent, [], 'the page that clicked already knows');
  });

  test(`${store}: a scan imports again only a copy that is old, in another language or of another account`, async (t) => {
    const world = connected(t, store, async () => LIBRARY);
    const copy = (over) => ({ userId: '1', locale: 'en-US', games: [], fetchedAt: Date.now() - HOUR, ...over });
    const cases = [
      [copy(), {}, false],
      [copy({ fetchedAt: Date.now() - 7 * HOUR }), {}, true],
      [copy({ fetchedAt: Date.now() - 7 * HOUR }), { keepExpired: true }, false],
      [copy({ locale: 'fr-FR' }), { keepExpired: true }, true],
      [copy({ userId: '2' }), { keepExpired: true }, true],
      [null, { keepExpired: true }, true],
    ];
    for (const [cached, options, imports] of cases) {
      world.cached = cached;
      world.asked = 0;
      sent.length = 0;
      const res = await scan(options);
      assert.equal(res.ok, true);
      assert.equal(res.skipped === true, !imports);
      assert.equal(world.asked, imports ? 1 : 0);
      assert.deepEqual(sent, imports ? [`${store}:library-changed`] : []);
    }
  });

  test(`${store}: a scan says nothing when the library did not change`, async (t) => {
    const world = connected(t, store, async () => LIBRARY);
    world.cached = { userId: '1', locale: 'en-US', games: ['one'], fetchedAt: 0 };
    const res = await scan();
    assert.deepEqual(res, { ok: true, result: { owned: 2, games: 1, changed: false } });
    assert.deepEqual(sent, []);
  });

  test(`${store}: a library fetched for an account that left is not written`, async (t) => {
    const world = connected(t, store, async (_options, w) => {
      w.state = { kind: 'aw', userId: '2' };
      return LIBRARY;
    });
    assert.deepEqual(await click(), { ok: false, error: `${store}-not-connected` });
    assert.deepEqual(world.written, []);
  });

  test(`${store}: no account, or one to reconnect, is said on a click and skipped by a scan`, async (t) => {
    const world = connected(t, store, async () => LIBRARY);
    world.state = null;
    assert.deepEqual([await click(), await scan()], [{ ok: false, error: `${store}-not-connected` }, { ok: true, skipped: true }]);
    world.state = { kind: 'aw', userId: '1', needsReconnect: true };
    assert.deepEqual([await click(), await scan()], [{ ok: false, error: `${store}-reconnect` }, { ok: true, skipped: true }]);
    assert.equal(world.asked, 0);
  });
}

test('gog: a library GOG refuses to give marks the account to reconnect', async (t) => {
  const world = connected(t, 'gog', async () => {
    throw Object.assign(new Error('gog-reconnect'), { code: 'gog-reconnect' });
  });
  assert.deepEqual(await handlers.get('gog:import')({ sender: sender() }), { ok: false, error: 'gog-reconnect' });
  assert.equal(world.states.at(-1).needsReconnect, true);
});
