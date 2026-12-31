'use strict';

// The owned library is one catalog question per game: one Epic did not answer is not a game the
// account lost, and must not stay missing until the cache expires.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const epicOfficial = require('../../app/parser/epicOfficial.js');
const cacheFreshness = require('../../app/util/cacheFreshness.js');

const reply = (status, body) => ({ status, ok: status < 400, json: async () => body });
const ASSETS = ['a', 'b'].map((id) => ({ namespace: `ns-${id}`, catalogItemId: `item-${id}`, appName: id }));
const catalogItem = (id) => ({ [`item-${id}`]: { title: `Game ${id}`, categories: [{ path: 'games' }] } });

function epic(t, down) {
  const real = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = real;
  });
  globalThis.fetch = async (url) => {
    if (String(url).includes('/assets/')) return reply(200, ASSETS);
    const id = String(url).includes('ns-a') ? 'a' : 'b';
    return down.has(id) ? reply(429, {}) : reply(200, catalogItem(id));
  };
}

const titles = async () => (await epicOfficial.scanOwned()).map((game) => game.name).sort();

test('a game the catalog did not answer for is asked again on the next scan', async (t) => {
  epicOfficial.initDebug({ isDev: false, userDataPath: makeTempDir('aw-epic-owned-') });
  const down = new Set(['b']);
  epic(t, down);
  assert.deepEqual(await titles(), ['Game a']);

  down.clear();

  assert.deepEqual(await titles(), ['Game a', 'Game b']);
});

test('the opening scan shows what is known without waiting on Epic for the rest', async (t) => {
  epicOfficial.initDebug({ isDev: false, userDataPath: makeTempDir('aw-epic-owned-') });
  epic(t, new Set(['b']));
  await titles();
  const asked = t.mock.method(globalThis, 'fetch', async () => reply(429, {}));
  assert.deepEqual(await cacheFreshness.run(true, titles), ['Game a']);
  assert.equal(asked.mock.callCount(), 0);
});

// Both games known, and a cache old enough for the next scan to ask again.
async function knownLibrary(t, down) {
  const userData = makeTempDir('aw-epic-owned-');
  epicOfficial.initDebug({ isDev: false, userDataPath: userData });
  epic(t, down);
  await titles();
  const file = path.join(userData, 'steam_cache', 'epicOfficial', 'owned-library.json');
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), fetchedAt: 1 }));
}

test('a throttled refresh keeps the games already known', async (t) => {
  const down = new Set();
  await knownLibrary(t, down);

  down.add('a').add('b');

  assert.deepEqual(await titles(), ['Game a', 'Game b']);
});

test('a sign-in page in place of the owned list keeps the games already known', async (t) => {
  await knownLibrary(t, new Set());
  t.mock.method(globalThis, 'fetch', async () => ({ status: 200, ok: true, json: async () => JSON.parse('<html>') }));

  assert.deepEqual(await titles(), ['Game a', 'Game b']);
});
