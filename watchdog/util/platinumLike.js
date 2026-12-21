'use strict';

/*
  The Watchdog's door to the shared platinum rule (app/util/platinumLike.js): the achievement page
  labels the same achievement the notifier pops as the platinum. Only the English schema read from
  the cache is the Watchdog's own.
*/

const fs = require('fs');
const path = require('path');
const { userDataDir } = require('./userData.js');
const debug = require('./log.js');
const { sharedAppModulePath } = require('./sharedAppModule.js');
const shared = require(sharedAppModulePath('util/platinumLike.js'));

function cachedEnglishList(appid) {
  try {
    const english = JSON.parse(fs.readFileSync(path.join(userDataDir(), 'steam_cache', 'schema', 'english', `${appid}.db`), 'utf8'));
    return english && english.achievement && english.achievement.list;
  } catch (err) {
    // No English copy is the usual case; a damaged one is worth a line, and either way the list
    // in the user's language is read instead.
    if (err && err.code !== 'ENOENT') debug.warn(`[platinum] English schema of ${appid} unreadable: ${err.message || err}`);
    return null;
  }
}

function platinumLikeForGame(game, lang, rates = new Map(), twinName = null) {
  return shared.platinumNameOf(game, { lang, rates, englishList: cachedEnglishList, twinName });
}

/**
 * The one fresh unlock that brings a save-file game to 100% as its collect-all achievement, or null.
 * @param {object} game the Watchdog game ({ appid, steamappid, achievement: { list } })
 * @param {object[]} fresh the schema entries this read unlocks
 * @param {string} lang the schema's language
 */
function finalCollectAllName(game, fresh, lang) {
  const list = (game && game.achievement && game.achievement.list) || [];
  const appid = String((game && (game.steamappid || game.appid)) || '');
  const englishList = lang !== 'english' && /^\d+$/.test(appid) ? cachedEnglishList(appid) || [] : [];
  const englishOf = (name) => englishList.find((entry) => entry && String(entry.name) === String(name)) || null;
  const found = (fresh || []).filter((entry) => shared.isFinalCollectAll(entry, list, { completesGame: true, english: englishOf(entry.name) }));
  return found.length === 1 ? String(found[0].name) : null;
}

module.exports = {
  looksLikePlatinum: shared.looksLikePlatinum,
  platinumLikeName: shared.platinumLikeName,
  platinumLikeForGame,
  finalCollectAllName,
};
