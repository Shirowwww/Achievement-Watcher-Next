'use strict';

/*
  The EA account's games and achievements, read from EA's GraphQL service (the one the EA app and
  ea.com use) and kept per game beside the EA app log's cache, as steam_cache/ea/<masterTitleId>/
  account.json, which parser/ea.js lays over the log. It covers games the EA app never logs, such
  as Dead Space (2023). `gql(query, variables)` is the main process's authenticated request
  (electron/eaAccount.js): this file holds no token and does no I/O beyond the cache.

  Ids: an owned offer (Origin.OFR.50.0004532) has a legacy offer record giving its master title
  id (198402) and its achievement set (50563_198402_50844, the name the EA app logs); the set's
  middle number is the master title id the log reader keys games on.
*/

const ea = require('./ea.js');
const { localeFor } = require('../util/eaAuth.js');

const OWNED_PAGE = 100;
const MAX_OWNED_PAGES = 50;
const OFFERS_PER_REQUEST = 50;
const SLUGS_PER_REQUEST = 100;
const SETS_PER_REQUEST = 10;
const MAX_ACHIEVEMENTS = 2000;
const MAX_TEXT = 1000;
const SET_ID = /^\d{1,12}_\d{1,12}_\d{1,12}$/;
const MASTER_TITLE_ID = /^\d{1,12}$/;
const OFFER_ID = /^[\w.:-]{1,64}$/;
const ACHIEVEMENT_NUMBER = /^\d{1,9}$/;
const ACHIEVEMENT_ID = /^[\w.-]{1,64}$/;

const OWNED_QUERY = `query owned($locale: Locale!, $limit: Int!, $next: String) {
  me { ownedGameProducts(locale: $locale, entitlementEnabled: true, storefronts: [EA], type: [DIGITAL_FULL_GAME, PACKAGED_FULL_GAME], platforms: [PC], paging: { limit: $limit, next: $next }) {
    next items { originOfferId product { name gameSlug baseItem { gameType title } } }
  } }
}`;
const OFFERS_QUERY = `query offers($offerIds: [String!]!) {
  legacyOffers(offerIds: $offerIds, locale: "DEFAULT") { offerId: id displayName primaryMasterTitleId achievementSetOverride }
}`;
const RECENT_QUERY = `query played($gameSlugs: [String!]!) {
  me { recentGames(gameSlugs: $gameSlugs, paging: { limit: 100 }) { items { gameSlug lastSessionEndDate totalPlayTimeSeconds } } }
}`;
const ACHIEVEMENT_FIELDS = 'id achievements { id cacheKey name description howTo awardCount date isHidden }';
const SETS_QUERY = `query sets($achievementSetIds: [String!]!, $playerPsd: String!, $locale: Locale!) {
  achievements(achievementSetIds: $achievementSetIds, playerPsd: $playerPsd, showHidden: true, locale: $locale) { ${ACHIEVEMENT_FIELDS} }
}`;
const OFFER_SETS_QUERY = `query offerSets($offerId: String!, $playerPsd: String!, $locale: Locale!) {
  achievements(offerId: $offerId, playerPsd: $playerPsd, showHidden: true, locale: $locale) { ${ACHIEVEMENT_FIELDS} }
}`;

function failure(code) {
  return Object.assign(new Error(code), { code });
}

async function ask(gql, query, variables) {
  const res = await gql(query, variables);
  if (!res || !res.ok) throw failure((res && res.error) || 'ea-unreachable');
  return res.data || {};
}

const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
const text = (value) => String(value || '').trim().slice(0, MAX_TEXT);

// The base games the account owns: [{ offerId, name, slug }].
async function ownedGames(gql) {
  const out = [];
  let next = null;
  for (let page = 0; page < MAX_OWNED_PAGES; page += 1) {
    const data = await ask(gql, OWNED_QUERY, { locale: 'DEFAULT', limit: OWNED_PAGE, next });
    const owned = (data.me && data.me.ownedGameProducts) || {};
    for (const item of Array.isArray(owned.items) ? owned.items : []) {
      const product = (item && item.product) || {};
      const offerId = String((item && item.originOfferId) || '');
      if (!OFFER_ID.test(offerId) || (product.baseItem && product.baseItem.gameType !== 'BASE_GAME')) continue;
      out.push({ offerId, name: text((product.baseItem && product.baseItem.title) || product.name), slug: String(product.gameSlug || '') });
    }
    // A repeated cursor would loop for good.
    if (!owned.next || owned.next === next) break;
    next = owned.next;
  }
  return out;
}

// offerId -> { masterTitleId, setId, displayName } from the public catalog records.
async function offerDetails(gql, offerIds) {
  const out = new Map();
  for (const batch of chunks(offerIds, OFFERS_PER_REQUEST)) {
    const data = await ask(gql, OFFERS_QUERY, { offerIds: batch });
    for (const offer of Array.isArray(data.legacyOffers) ? data.legacyOffers : []) {
      if (!offer || !OFFER_ID.test(String(offer.offerId || ''))) continue;
      const setId = String(offer.achievementSetOverride || '');
      out.set(String(offer.offerId), {
        masterTitleId: MASTER_TITLE_ID.test(String(offer.primaryMasterTitleId || '')) ? String(offer.primaryMasterTitleId) : '',
        setId: SET_ID.test(setId) ? setId : '',
        displayName: text(offer.displayName),
      });
    }
  }
  return out;
}

// The slugs of the games the account has played at all.
async function playedSlugs(gql, slugs) {
  const out = new Set();
  for (const batch of chunks(slugs, SLUGS_PER_REQUEST)) {
    const data = await ask(gql, RECENT_QUERY, { gameSlugs: batch });
    const items = (data.me && data.me.recentGames && data.me.recentGames.items) || [];
    for (const item of Array.isArray(items) ? items : []) {
      const played = Number(item && item.totalPlayTimeSeconds) > 0 || Date.parse(String((item && item.lastSessionEndDate) || '')) > 0;
      if (played) out.add(String(item.gameSlug));
    }
  }
  return out;
}

/*
  The number the EA app logs for an achievement ("7"), from whichever form EA answers: a bare
  number, "<set>-<number>", or the same behind "achieve:". Anything else is kept as given when it
  is a plain id, and dropped when it is not.
*/
function achievementKey(achievement, setId) {
  for (const raw of [achievement && achievement.id, achievement && achievement.cacheKey]) {
    const value = String(raw || '').replace(/^achieve:/i, '');
    if (ACHIEVEMENT_NUMBER.test(value)) return value;
    const tail = value.match(/-(\d{1,9})$/);
    if (tail && (!setId || value.startsWith(`${setId}-`))) return tail[1];
  }
  const id = String((achievement && achievement.id) || '');
  return ACHIEVEMENT_ID.test(id) && !id.includes('..') ? id : '';
}

// One set as the cache keeps it, or null when it is not a set the log reader could name.
function readSet(set) {
  const setId = String((set && set.id) || '');
  if (!SET_ID.test(setId) || !Array.isArray(set.achievements)) return null;
  const achievements = [];
  const unlocked = {};
  for (const entry of set.achievements.slice(0, MAX_ACHIEVEMENTS)) {
    const id = achievementKey(entry, setId);
    if (!id || achievements.some((a) => a.id === id)) continue;
    achievements.push({ id, name: text(entry.name), description: text(entry.description), howTo: text(entry.howTo), imageId: `${setId}-${id}`, achievementSet: setId, hidden: entry.isHidden === true });
    // A locked achievement carries the time of the request as its date: only an unlock keeps one.
    if (Number(entry.awardCount) > 0) {
      const ms = Date.parse(String(entry.date || ''));
      unlocked[id] = Number.isFinite(ms) && ms > 0 ? ms : 0;
    }
  }
  return achievements.length ? { setId, masterTitleId: ea.parseEaContentIdFromAchievementSet(setId), achievements, unlocked } : null;
}

/*
  Imports the account's EA games. A game is kept when the account played it or unlocked something
  in it, or when it was kept before: an owned game never started stays out of the library. An
  error from EA stops the import with its code ('ea-reconnect', 'ea-unreachable', 'ea-refused');
  what earlier imports wrote stays.
*/
async function importLibrary({ gql, playerPsd, lang = 'english', onProgress = null, onSwitched = null, now = Date.now } = {}) {
  if (typeof gql !== 'function' || !/^\d{1,20}$/.test(String(playerPsd || ''))) throw failure('ea-not-connected');
  if (ea.useAccount(playerPsd)) onSwitched?.();
  const progress = (step, current, total) => onProgress && onProgress({ step, current, total });
  const locale = localeFor(lang);

  progress('owned', 0, 0);
  const owned = await ownedGames(gql);
  const details = await offerDetails(gql, [...new Set(owned.map((g) => g.offerId))]);
  const played = await playedSlugs(gql, [...new Set(owned.map((g) => g.slug).filter(Boolean))]);

  // One entry per achievement set: several editions share one.
  const bySet = new Map();
  const withoutSet = [];
  for (const game of owned) {
    const offer = details.get(game.offerId) || {};
    if (offer.setId) {
      if (!bySet.has(offer.setId)) bySet.set(offer.setId, { ...game, ...offer, played: played.has(game.slug) });
      else if (played.has(game.slug)) bySet.get(offer.setId).played = true;
    } else if (played.has(game.slug)) withoutSet.push({ ...game, ...offer, played: true });
  }

  const sets = [];
  const setIds = [...bySet.keys()];
  let done = 0;
  for (const batch of chunks(setIds, SETS_PER_REQUEST)) {
    const data = await ask(gql, SETS_QUERY, { achievementSetIds: batch, playerPsd: String(playerPsd), locale });
    for (const set of Array.isArray(data.achievements) ? data.achievements : []) sets.push({ set, game: bySet.get(String((set && set.id) || '')) });
    done += batch.length;
    progress('achievements', done, setIds.length + withoutSet.length);
  }
  for (const game of withoutSet) {
    const data = await ask(gql, OFFER_SETS_QUERY, { offerId: game.offerId, playerPsd: String(playerPsd), locale });
    for (const set of Array.isArray(data.achievements) ? data.achievements : []) sets.push({ set, game });
    done += 1;
    progress('achievements', done, setIds.length + withoutSet.length);
  }

  if (!ea.holdsAccount(playerPsd)) throw failure('ea-not-connected');
  const result = { owned: new Set(owned.map((g) => g.offerId)).size, games: 0, created: 0, updated: 0 };
  const seen = new Set();
  for (const { set, game } of sets) {
    const read = readSet(set);
    if (!read || !MASTER_TITLE_ID.test(read.masterTitleId) || seen.has(read.masterTitleId)) continue;
    const keptBefore = !!ea.readAccountGame(read.masterTitleId);
    if (!keptBefore && !(game && game.played) && !Object.keys(read.unlocked).length) continue;
    seen.add(read.masterTitleId);
    const outcome = ea.writeAccountGame(read.masterTitleId, {
      fetchedAt: now(),
      achievementSet: read.setId,
      gameName: (game && (game.displayName || game.name)) || '',
      offerId: (game && game.offerId) || '',
      achievements: read.achievements,
      unlocked: read.unlocked,
    });
    result.games += 1;
    if (outcome === 'created') result.created += 1;
    else if (outcome === 'updated') result.updated += 1;
  }
  return result;
}

module.exports = { importLibrary, achievementKey };
