'use strict';

/*
  Who is waited for when a game's Steam identity is looked up. Product info answers in about 100 ms
  for many games at once; the store takes one request at a time (init.js, steamGates), so a scan that
  waited for both read its games one by one, about 0.6 s each: a minute for a first library of 100.
  The store is only waited for when product info leaves something out.
*/
const { resolveSteamMetadata } = require('./steamMetadata.js');

// A login that hangs must not hold a game the store can name on its own.
const STORE_HEAD_START_MS = 2500;
const NOT_ASKED = { data: null, answered: false };

// The store's own address for a page background, the same for every appid; it is what appdetails returns.
function storePageBackground(appid) {
  return `https://store.akamai.steamstatic.com/images/storepagebackground/app/${appid}`;
}

function appInfoOf(productInfo, appid) {
  const apps = productInfo?.apps || {};
  return apps[appid]?.appinfo || apps[0]?.appinfo;
}

// Everything the store would add besides the background, whose address is known.
function isComplete(appInfo) {
  const { name, productType, header } = resolveSteamMetadata({ appInfo });
  return Boolean(name && productType && header);
}

/*
  Answers { store, productInfo }. `store` is NOT_ASKED when product info was enough; `onStoreSkipped`
  then lets the caller read the store page later, off the scan's path.
*/
async function lookUpSteamProduct({ appid, askProductInfo, askStore, onStoreSkipped = () => {}, headStartMs = STORE_HEAD_START_MS }) {
  const product = askProductInfo();
  let timer;
  const headStart = new Promise((resolve) => {
    timer = setTimeout(resolve, headStartMs, null);
  });
  const early = await Promise.race([product, headStart]).finally(() => clearTimeout(timer));
  if (isComplete(appInfoOf(early, appid))) {
    onStoreSkipped();
    return { store: NOT_ASKED, productInfo: early };
  }
  let unreachable = null;
  const store = askStore().catch((err) => {
    unreachable = err;
    return NOT_ASKED;
  });
  // A store this network cannot reach only fails the lookup when product info did not answer either.
  const both = Promise.all([store, product]).then(([storeAnswer, productInfo]) => {
    if (unreachable && productInfo === null) throw unreachable;
    return { store: storeAnswer, productInfo };
  });
  // The store request is on its way, but a late complete product info still ends the wait.
  const late = product.then((productInfo) => (isComplete(appInfoOf(productInfo, appid)) ? { store: NOT_ASKED, productInfo } : both));
  return Promise.race([both, late]);
}

/*
  Reads the store pages the scan did not wait for, one at a time, so a game page opened meanwhile
  waits behind one request and not the whole library. Stops at the first refusal: what is left is
  read when its game page opens, as it always was.
*/
function createStoreBackfill({ askStore, remember, isRefused = () => false }) {
  const seen = new Set();
  const waiting = [];
  let running = null;

  async function drain() {
    while (waiting.length > 0) {
      const appid = waiting.shift();
      const answer = await askStore(appid).catch(() => null);
      if (answer?.data) await remember(appid, answer.data);
      if (answer === null || isRefused()) {
        for (const left of waiting.splice(0)) seen.delete(left);
      }
    }
    running = null;
  }

  return {
    add(appid) {
      const key = String(appid);
      if (seen.has(key)) return running;
      seen.add(key);
      waiting.push(key);
      if (!running) running = drain();
      return running;
    },
  };
}

module.exports = { lookUpSteamProduct, createStoreBackfill, storePageBackground, appInfoOf, NOT_ASKED };
