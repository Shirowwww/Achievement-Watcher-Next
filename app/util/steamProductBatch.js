'use strict';

/*
  Product info for one game at a time, asked of Steam in batches. The anonymous connection answers a
  thousand appids as fast as one, but goes silent after some fifty requests in a row: a scan that asked
  per game lost product info a few seconds in and fell back to the store, one game at a time.
*/
const BATCH_WINDOW_MS = 15;
const MAX_BATCH = 500;
// Long enough for the scan that warmed it, short enough that a name fixed on Steam is read again.
const KEEP_MS = 10 * 60 * 1000;

function createProductInfoBatch({ fetchProducts, windowMs = BATCH_WINDOW_MS, maxBatch = MAX_BATCH, keepMs = KEEP_MS, now = Date.now }) {
  // appid -> { at, answer } where answer is a promise of { apps } holding that appid only, or of null.
  const known = new Map();
  let open = null;

  // Only `common` is kept: the depots of a whole library weigh tens of megabytes.
  function onlyCommon(products, appid) {
    if (!products) return null;
    const common = products.apps?.[appid]?.appinfo?.common;
    return { apps: common ? { [appid]: { appinfo: { common } } } : {} };
  }

  function forgetOld() {
    for (const [appid, entry] of known) if (now() - entry.at >= keepMs) known.delete(appid);
  }

  function startBatch() {
    const batch = { ids: [], answer: null };
    batch.answer = new Promise((resolve) => {
      batch.send = () => {
        if (open === batch) open = null;
        clearTimeout(batch.timer);
        Promise.resolve()
          .then(() => fetchProducts(batch.ids))
          .catch(() => null)
          .then(resolve);
      };
    });
    batch.timer = setTimeout(batch.send, windowMs);
    return batch;
  }

  // Resolves to { apps } for this appid, empty when Steam does not know it, null when Steam did not answer.
  function ask(rawAppid) {
    const appid = Number(rawAppid);
    const kept = known.get(appid);
    if (kept && now() - kept.at < keepMs) return kept.answer;
    forgetOld();
    if (!open) open = startBatch();
    const batch = open;
    batch.ids.push(appid);
    const entry = { at: now(), answer: batch.answer.then((products) => onlyCommon(products, appid)) };
    known.set(appid, entry);
    // No answer is not an answer about the game: the next ask goes out again.
    entry.answer.then((answer) => {
      if (answer === null && known.get(appid) === entry) known.delete(appid);
    });
    if (batch.ids.length >= maxBatch) batch.send();
    return entry.answer;
  }

  return {
    ask,
    warm(appids) {
      for (const appid of appids) ask(appid);
    },
    clear() {
      known.clear();
    },
  };
}

module.exports = { createProductInfoBatch };
