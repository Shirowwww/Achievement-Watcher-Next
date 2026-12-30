'use strict';

require('../helpers/offline.js');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const epicOfficial = require('../../app/parser/epicOfficial.js');

/*
  Fortnite (sandbox "fn") answers HTTP 200 with every field null: no achievements, no error. The
  resolver used to cache only non-empty schemas, so the empty answer was requeried every scan. Now
  an answered-but-empty result is cached like any other; only a transport failure still retries.
*/

function sandboxResponse(record) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ data: { Achievement: { productAchievementsRecordBySandbox: record } } }),
  };
}

function withStubbedFetch(handler, run) {
  const original = globalThis.fetch;
  globalThis.fetch = handler;
  return Promise.resolve()
    .then(run)
    .finally(() => {
      globalThis.fetch = original;
    });
}

function sandboxRoot() {
  const dir = makeTempDir('aw-epic-empty-');
  epicOfficial.setUserDataPath(dir);
  return dir;
}

test('an answered-but-empty sandbox is cached, so it is asked once and not once per scan', async () => {
  const root = sandboxRoot();
  let calls = 0;
  // Exactly the shape Epic returns for "fn": a record, but nothing in it.
  const empty = { productId: null, sandboxId: null, totalAchievements: null, achievements: null };
  await withStubbedFetch(
    async () => {
      calls++;
      return sandboxResponse(empty);
    },
    async () => {
      assert.equal(await epicOfficial._internal.resolveSchema('fn', 'english'), null);
      assert.equal(calls, 1);
      assert.equal(await epicOfficial._internal.resolveSchema('fn', 'english'), null);
      assert.equal(await epicOfficial._internal.resolveSchema('fn', 'english'), null);
      assert.equal(calls, 1, 'the empty answer must be served from cache');
    }
  );

  const cached = fs.readdirSync(path.join(root, 'steam_cache', 'epicOfficial'));
  assert.equal(cached.length, 1, 'the empty answer must be written to disk');
});

test('an unreachable Epic is not cached, so the next scan retries', async () => {
  sandboxRoot();
  let calls = 0;
  await withStubbedFetch(
    async () => {
      calls++;
      throw new Error('getaddrinfo ENOTFOUND api.epicgames.dev');
    },
    async () => {
      assert.equal(await epicOfficial._internal.resolveSchema('offline-sandbox', 'english'), null);
      assert.equal(await epicOfficial._internal.resolveSchema('offline-sandbox', 'english'), null);
      assert.equal(calls, 2, 'a network failure is not an answer and must be retried');
    }
  );
});

test('an empty answer never erases a schema that resolved earlier', async () => {
  const root = sandboxRoot();
  const populated = {
    productId: 'product-1',
    sandboxId: 'sb',
    achievements: [{ achievement: { name: 'ACH_1', unlockedDisplayName: 'First', hidden: false } }],
  };
  let record = populated;
  await withStubbedFetch(
    async () => sandboxResponse(record),
    async () => {
      const first = await epicOfficial._internal.resolveSchema('sb', 'english');
      assert.equal(first.list.length, 1);

      // Age the cache past its TTL so the next call really refetches, then answer empty - an Epic
      // hiccup must not be able to replace a schema that is known to exist.
      const cacheFile = path.join(root, 'steam_cache', 'epicOfficial', 'sb_en.json');
      assert.ok(fs.existsSync(cacheFile), cacheFile);
      const expired = new Date(Date.now() - 48 * 60 * 60 * 1000);
      fs.utimesSync(cacheFile, expired, expired);

      record = { productId: null, sandboxId: null, achievements: null };
      const second = await epicOfficial._internal.resolveSchema('sb', 'english');
      assert.equal(second.list.length, 1, 'the previously resolved schema must survive');
    }
  );
});

test('a community list served while Epic could not answer is not kept without its product id', async (t) => {
  // A copy of its own: the tests above already count against the pause after repeated failures.
  delete require.cache[require.resolve('../../app/parser/epicOfficial.js')];
  const epic = require('../../app/parser/epicOfficial.js');
  const root = makeTempDir('aw-epic-shared-');
  epic.setUserDataPath(root);
  const gamesInfosDatas = require('../../app/util/gamesInfosDatas.js');
  const listed = [{ AchievementId: 'ACH_1', UnlockedDisplayName: { default: 'First' } }];
  t.mock.method(gamesInfosDatas, 'readJson', async (file) => (file === 'epic-games-index.json' ? [{ Name: 'Game', Namespace: 'shared', ApplicationId: 'App' }] : listed));
  t.mock.method(gamesInfosDatas, 'exists', async () => false);
  const cacheFile = path.join(root, 'steam_cache', 'epicOfficial', 'shared_en.json');
  let online = false;
  await withStubbedFetch(
    async () => {
      if (!online) throw new Error('getaddrinfo ENOTFOUND api.epicgames.dev');
      return sandboxResponse({ productId: 'product-1', achievements: [{ achievement: { name: 'ACH_1', unlockedDisplayName: 'First' } }] });
    },
    async () => {
      const offline = await epic._internal.resolveSchema('shared', 'english');
      assert.deepEqual([offline.productId, offline.list.length, offline.unanswered], ['', 1, true]);

      // What an earlier version kept for the day, once expired: still no product id to rely on.
      fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
      fs.writeFileSync(cacheFile, JSON.stringify({ productId: '', list: offline.list }));
      const expired = new Date(Date.now() - 48 * 60 * 60 * 1000);
      fs.utimesSync(cacheFile, expired, expired);
      assert.equal((await epic._internal.resolveSchema('shared', 'english')).unanswered, true);

      online = true;
      assert.equal((await epic._internal.resolveSchema('shared', 'english')).productId, 'product-1', 'asked again as soon as Epic answers');
    }
  );
});
