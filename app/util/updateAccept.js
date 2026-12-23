'use strict';

/*
  An offer can wait hours for its answer, and an old nightly leaves GitHub in the meantime: accepting
  it then downloaded a file that answered 404 (#301).
*/

const OFFER_FRESH_MS = 10 * 60 * 1000;

/**
 * The update to download for an accepted offer: a fresh check's when the offer has waited, else its own.
 * @param {{ info: object, checkedAt: number, check: () => Promise<object|undefined>, log?: (message: string) => void, now?: number }} input
 */
async function latestForAcceptedOffer({ info, checkedAt, check, log = () => {}, now = Date.now() }) {
  if (now - checkedAt < OFFER_FRESH_MS) return info;
  try {
    const result = await check();
    if (!result || !result.isUpdateAvailable || !result.updateInfo) return info;
    if (result.updateInfo.version !== info.version) log(`${info.version} was replaced by ${result.updateInfo.version} while the offer waited`);
    return result.updateInfo;
  } catch (err) {
    log(`could not refresh the accepted offer: ${String((err && err.message) || err).split('\n', 1)[0]}`);
    return info;
  }
}

module.exports = { OFFER_FRESH_MS, latestForAcceptedOffer };
