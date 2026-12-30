'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createProductInfoBatch } = require('../../app/util/steamProductBatch.js');

const product = (name) => ({ appinfo: { common: { name }, depots: { 1: 'large' } } });

function steamKnowing(products) {
  const requests = [];
  const fetchProducts = async (ids) => {
    requests.push([...ids]);
    return products === null ? null : { apps: Object.fromEntries(ids.filter((id) => products[id]).map((id) => [id, products[id]])) };
  };
  return { requests, fetchProducts };
}

test('a whole library is asked in one request and each game reads its own answer', async () => {
  const steam = steamKnowing({ 10: product('Counter-Strike'), 20: product('Team Fortress') });
  const batch = createProductInfoBatch({ fetchProducts: steam.fetchProducts, windowMs: 1 });
  batch.warm([10, 20, 30]);
  assert.deepEqual(await batch.ask('10'), { apps: { 10: { appinfo: { common: { name: 'Counter-Strike' } } } } }, 'the depots are not kept');
  assert.equal((await batch.ask(20)).apps[20].appinfo.common.name, 'Team Fortress');
  assert.deepEqual(await batch.ask(30), { apps: {} }, 'an appid Steam does not know is an answer');
  assert.deepEqual(steam.requests, [[10, 20, 30]]);
});

test('no answer is not remembered, whether Steam said nothing or the request failed', async () => {
  let calls = 0;
  const batch = createProductInfoBatch({
    windowMs: 1,
    fetchProducts: async () => {
      calls += 1;
      if (calls === 1) return null;
      if (calls === 2) throw new Error('connection lost');
      return { apps: { 10: product('Counter-Strike') } };
    },
  });
  assert.equal(await batch.ask(10), null);
  assert.equal(await batch.ask(10), null);
  assert.equal((await batch.ask(10)).apps[10].appinfo.common.name, 'Counter-Strike');
});

test('a library past the batch size goes out in several requests', async () => {
  const steam = steamKnowing({});
  const batch = createProductInfoBatch({ fetchProducts: steam.fetchProducts, windowMs: 1, maxBatch: 2 });
  await Promise.all([1, 2, 3, 4, 5].map((appid) => batch.ask(appid)));
  assert.deepEqual(steam.requests, [[1, 2], [3, 4], [5]]);
});

test('an answer is asked again once it is old or the caches are cleared', async () => {
  let clock = 0;
  const steam = steamKnowing({ 10: product('Counter-Strike') });
  const batch = createProductInfoBatch({ fetchProducts: steam.fetchProducts, windowMs: 1, keepMs: 1000, now: () => clock });
  await batch.ask(10);
  clock = 999;
  await batch.ask(10);
  assert.equal(steam.requests.length, 1);
  clock = 1000;
  await batch.ask(10);
  assert.equal(steam.requests.length, 2);
  batch.clear();
  await batch.ask(10);
  assert.equal(steam.requests.length, 3);
});
