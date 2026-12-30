'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { lookUpSteamProduct, createStoreBackfill, NOT_ASKED } = require('../../app/util/steamProductLookup.js');

const productInfoFor = (appid, common) => ({ apps: { [appid]: { appinfo: { common } } } });
const COMPLETE = { name: 'Hades', type: 'Game', header_image: { english: 'header.jpg' } };
const never = () => new Promise(() => {});
const STORE_PAGE = { data: { name: 'From the store', type: 'game' }, answered: true };

test('a game product info describes is not held by the one-at-a-time store', async () => {
  let asked = 0;
  let skipped = 0;
  const answer = await lookUpSteamProduct({
    appid: 1145360,
    askProductInfo: async () => productInfoFor(1145360, COMPLETE),
    askStore: () => {
      asked += 1;
      return never();
    },
    onStoreSkipped: () => (skipped += 1),
  });
  assert.equal(asked, 0);
  assert.equal(skipped, 1);
  assert.equal(answer.store, NOT_ASKED);
  assert.equal(answer.productInfo.apps[1145360].appinfo.common.name, 'Hades');
});

test('the store is waited for when product info leaves out the name, the type or the header', async () => {
  for (const missing of ['name', 'type', 'header_image']) {
    const { [missing]: _left, ...common } = COMPLETE;
    const answer = await lookUpSteamProduct({ appid: 7, askProductInfo: async () => productInfoFor(7, common), askStore: async () => STORE_PAGE });
    assert.equal(answer.store, STORE_PAGE, `without ${missing}`);
  }
  const nothing = await lookUpSteamProduct({ appid: 7, askProductInfo: async () => null, askStore: async () => STORE_PAGE });
  assert.deepEqual(nothing, { store: STORE_PAGE, productInfo: null });
});

test('a login that hangs lets the store be asked, and whichever completes the game first ends the wait', async () => {
  let answerProduct;
  const lookup = lookUpSteamProduct({
    appid: 7,
    askProductInfo: () => new Promise((resolve) => (answerProduct = resolve)),
    askStore: () => {
      setImmediate(() => answerProduct(productInfoFor(7, COMPLETE)));
      return never();
    },
    headStartMs: 1,
  });
  assert.equal((await lookup).store, NOT_ASKED);
});

test('the store pages left out are read one at a time, each game once', async () => {
  let inFlight = 0;
  let most = 0;
  const kept = [];
  const backfill = createStoreBackfill({
    askStore: async (appid) => {
      most = Math.max(most, ++inFlight);
      await new Promise(setImmediate);
      inFlight -= 1;
      return { data: { appid }, answered: true };
    },
    remember: async (appid) => kept.push(appid),
  });
  backfill.add(1);
  backfill.add(2);
  backfill.add(1);
  await backfill.add(3);
  assert.deepEqual(kept, ['1', '2', '3']);
  assert.equal(most, 1);
});

test('a store that refuses or cannot be reached is left alone until asked again', async () => {
  for (const failure of [async () => NOT_ASKED, async () => Promise.reject(new Error('offline'))]) {
    const asked = [];
    let refused = false;
    const backfill = createStoreBackfill({
      askStore: (appid) => {
        asked.push(appid);
        refused = true;
        return failure();
      },
      remember: () => assert.fail('nothing to keep'),
      isRefused: () => refused,
    });
    backfill.add(1);
    await backfill.add(2);
    assert.deepEqual(asked, ['1']);
    await backfill.add(2);
    assert.deepEqual(asked, ['1', '2']);
  }
});

test('a store that cannot be reached does not lose the game product info names', async () => {
  const { header_image: _left, ...named } = COMPLETE;
  const unreachable = async () => Promise.reject(new Error('fetch failed'));
  const partial = await lookUpSteamProduct({ appid: 7, askProductInfo: async () => productInfoFor(7, named), askStore: unreachable });
  assert.deepEqual(partial, { store: NOT_ASKED, productInfo: productInfoFor(7, named) });

  let answerProduct;
  const late = lookUpSteamProduct({
    appid: 7,
    askProductInfo: () => new Promise((resolve) => (answerProduct = resolve)),
    askStore: () => (setTimeout(() => answerProduct(productInfoFor(7, COMPLETE)), 5), unreachable()),
    headStartMs: 1,
  });
  assert.equal((await late).productInfo.apps[7].appinfo.common.name, 'Hades');

  const offline = lookUpSteamProduct({ appid: 7, askProductInfo: async () => null, askStore: unreachable });
  await assert.rejects(offline, /fetch failed/, 'nobody answered: still an outage');
});
