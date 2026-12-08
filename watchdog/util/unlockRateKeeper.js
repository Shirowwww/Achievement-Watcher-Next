'use strict';

/*
  Keeps the rate an achievement had when it was earned (#208) for every unlock the Watchdog sees,
  popped or not: a stat achievement often reaches the save minutes after its counter crossed the
  threshold, too late to pop, and lost its rate with the popup (#273). An unlock that does not pop
  keeps one only when it happened while this Watchdog ran, so an old unlock never gets today's rate.
*/

const { sharedAppModulePath } = require('./sharedAppModule.js');
const { userDataDir } = require('./userData.js');
const unlockRarityStore = require(sharedAppModulePath('util/unlockRarity.js'));

const WATCHING_SINCE = Math.floor(Date.now() / 1000);

function unlockSecond(unlockTime) {
  const at = Number(unlockTime);
  return Number.isFinite(at) && at > 0 ? Math.floor(at) : Math.floor(Date.now() / 1000);
}

/**
 * @param {{appid: string|number, source?: string, name: string, rate: number|null, unlockTime?: number}} unlock
 * @param {{live?: boolean, since?: number, root?: string, warn?: (message: string) => void}} [opts]
 *   `live`: the unlock pops now; `since`: Unix seconds the Watchdog started watching.
 * @returns {boolean} whether a rate was recorded
 */
function keepUnlockRate({ appid, source, name, rate, unlockTime }, { live = false, since = WATCHING_SINCE, root, warn } = {}) {
  const at = unlockSecond(unlockTime);
  if (!live && at < since) return false;
  try {
    return unlockRarityStore.recordUnlockRarity({ appid, source, name, percent: rate, at, root: root || userDataDir() });
  } catch (err) {
    if (warn) warn(`[rarity] could not keep the unlock rate of ${name}: ${err && err.message ? err.message : err}`);
    return false;
  }
}

// The same for a live watcher's unlock payload (Xbox PC, RetroAchievements...), which always pops.
function keepPayloadRate(payload, opts = {}) {
  if (!payload) return false;
  const { appid, source, achievementName, unlockRate, time } = payload;
  return keepUnlockRate({ appid, source, name: achievementName, rate: unlockRate, unlockTime: time }, { ...opts, live: true });
}

module.exports = { keepUnlockRate, keepPayloadRate, WATCHING_SINCE };
