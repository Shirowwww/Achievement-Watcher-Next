'use strict';

/*
  Every PlayStation trophy list, not only the account's. Sony has no catalog to search and gives a
  list's rates only to an account that played it, but it shows any public player's lists and rates:
  a few public trophy hunters, with nearly 20,000 lists each, stand in for both.
*/

const fs = require('fs');
const path = require('path');
const lib = require('./psnLibrary.js');
const cacheFreshness = require('../util/cacheFreshness.js');
const { numbersAsDigits, keysByNumber } = require('../util/titleNumbers.js');

// Public profiles with the most trophy lists; one going private only shrinks the catalog.
// Measured 2026-10-29 against the catalog of the first three: the last three add about 1,900 lists,
// 1,000 of them PS5; further hunters from the leaderboard added fewer than 200 each.
const PUBLIC_HUNTERS = ['ikemenzi', 'dav1d_123', 'RobThanatos', 'caro3c-gabber9', 'timpurnat', 'ginko765'];
const ACCOUNT_ID_RE = /^\d{1,20}$/;
const ACCOUNTS_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
// Like the rest of the app's remote data: looked at again every three days.
const CATALOG_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
const SEARCH_LIMIT = 30;
// Sony names a list in the language asked for ("Trophées de X"): the catalog keeps the English name,
// the one every store and save uses. A catalog built otherwise is started again.
const CATALOG_LOCALE = 'en-US';
const CATALOG_VERSION = 2;
// Title ids asked about in one store lookup.
const TITLE_IDS_PER_ASK = 5;
// Between two players asked about one game: the lookups run on the user's own account.
const STORE_PAUSE_MS = 1000;

const accountsFile = () => path.join(lib.cacheRoot(), 'public-accounts.json');
const catalogFile = () => path.join(lib.cacheRoot(), 'catalog.json');

const fresh = (stamp, maxAge) => Number(stamp) > 0 && cacheFreshness.isFresh(Date.now() - Number(stamp), maxAge);

const { unlessAccessError, apiError } = lib;

async function resolveAccountId(ctx, onlineId) {
  const body = JSON.stringify({ searchTerm: onlineId, domainRequests: [{ domain: 'SocialAllAccounts', pagination: { cursor: '', pageSize: '5' } }] });
  const answer = await lib.psnRequest(ctx, `${lib.API_ROOT}/search/v1/universalSearch`, { method: 'POST', body, headers: { 'Content-Type': 'application/json' } });
  const results = (answer && answer.domainResponses && answer.domainResponses[0] && answer.domainResponses[0].results) || [];
  const hit = results.map((result) => result && result.socialMetadata).find((meta) => meta && String(meta.onlineId).toLowerCase() === onlineId.toLowerCase());
  const accountId = String((hit && hit.accountId) || '');
  return ACCOUNT_ID_RE.test(accountId) ? accountId : '';
}

// The hunters' account ids, looked up by name once a month.
async function publicAccounts(ctx) {
  const cached = lib.readJson(accountsFile());
  const sameHunters = cached && String(cached.names) === String(PUBLIC_HUNTERS);
  if (sameHunters && Array.isArray(cached.ids) && cached.ids.length && fresh(cached.resolvedAt, ACCOUNTS_MAX_AGE_MS)) return cached.ids;
  const ids = [];
  for (const onlineId of PUBLIC_HUNTERS) {
    const id = await resolveAccountId(ctx, onlineId).catch(unlessAccessError(''));
    if (id) ids.push(id);
  }
  if (ids.length) lib.writeJson(accountsFile(), { resolvedAt: Date.now(), names: PUBLIC_HUNTERS, ids });
  return ids;
}

const toEntry = (row, holder) => ({
  id: lib.normalizeListId(row.npCommunicationId),
  name: lib.cleanTitleName(row.trophyTitleName),
  platform: lib.platformLabel(row.trophyTitlePlatform),
  service: lib.trophyService(row),
  icon: String(row.trophyTitleIconUrl || '').startsWith('https://') ? row.trophyTitleIconUrl : '',
  holder,
});

let catalogMemo = null;
let refreshing = null;

const usableCatalog = (cached) =>
  cached && cached.version === CATALOG_VERSION && Array.isArray(cached.lists) ? cached : { version: CATALOG_VERSION, builtAt: 0, lists: [], walked: [] };

const storedCatalog = () => {
  if (!catalogMemo) catalogMemo = usableCatalog(lib.readJson(catalogFile()));
  return catalogMemo;
};

// The stored catalog is megabytes: read it without holding the main process before a pass uses it.
async function loadStoredCatalog() {
  if (catalogMemo) return;
  const cached = await lib.readJsonAsync(catalogFile());
  if (!catalogMemo) catalogMemo = usableCatalog(cached);
}

/*
  A hunter's lists come most recently played first, so once a hunter was read in full a refresh stops
  at the first page that holds nothing new: a few requests every three days. Each page is searchable
  as soon as it lands.
*/
async function refreshCatalog(appCtx) {
  const ctx = { ...appCtx, locale: CATALOG_LOCALE };
  const stored = storedCatalog();
  const lists = new Map(stored.lists.map((entry) => [entry.id, entry]));
  const walked = new Set(stored.walked || []);
  for (const holder of await publicAccounts(ctx)) {
    const known = walked.has(holder);
    let complete = false;
    for (let offset = 0; offset < lib.MAX_OFFSET; offset += lib.TITLE_PAGE) {
      const page = await lib.psnRequest(ctx, `${lib.API_ROOT}/trophy/v1/users/${holder}/trophyTitles?limit=${lib.TITLE_PAGE}&offset=${offset}`).catch(unlessAccessError(null));
      const rows = ((page && page.trophyTitles) || []).filter((row) => row && lib.normalizeListId(row.npCommunicationId));
      let added = 0;
      for (const row of rows) {
        const entry = toEntry(row, holder);
        if (!lists.has(entry.id)) {
          lists.set(entry.id, entry);
          added += 1;
        }
      }
      catalogMemo = { ...catalogMemo, lists: [...lists.values()] };
      if (!page) break;
      complete = !page.nextOffset || rows.length === 0 || (known && added === 0);
      if (complete) break;
    }
    // A walk cut short by a failed page is read in full again next time.
    if (complete) walked.add(holder);
  }
  if (lists.size === 0) throw apiError('psn-catalog-empty');
  catalogMemo = { version: CATALOG_VERSION, builtAt: Date.now(), lists: [...lists.values()], walked: [...walked] };
  lib.writeJson(catalogFile(), catalogMemo);
  return catalogMemo;
}

// Starts a refresh when the catalog is three days old, at most one at a time; never waits for it.
function ensureCatalog(ctx) {
  if (!refreshing && !fresh(storedCatalog().builtAt, CATALOG_MAX_AGE_MS)) {
    refreshing = refreshCatalog(ctx).finally(() => {
      refreshing = null;
    });
    // A failed refresh keeps the stored catalog; the next search or check tries again.
    refreshing.catch(() => {});
  }
  return refreshing;
}

async function refreshInBackground(options = {}) {
  const ctx = await lib.createContext(options);
  await loadStoredCatalog();
  await ensureCatalog(ctx);
}

/*
  Public players with ordinary libraries: the hunters' catalogs miss many big releases, which an
  ordinary player often owns. Taken from a hunter's public friends list, once a month.
*/
const PLAYERS_MAX = 12;
const playersFile = () => path.join(lib.cacheRoot(), 'public-players.json');

async function publicPlayers(ctx) {
  const cached = lib.readJson(playersFile());
  if (cached && Array.isArray(cached.ids) && cached.ids.length && fresh(cached.resolvedAt, ACCOUNTS_MAX_AGE_MS)) return cached.ids;
  const hunters = await publicAccounts(ctx);
  let ids = [];
  for (const hunter of hunters) {
    const answer = await lib.psnRequest(ctx, `${lib.API_ROOT}/userProfile/v1/internal/users/${hunter}/friends?limit=${PLAYERS_MAX * 4}`).catch(unlessAccessError(null));
    ids = ((answer && answer.friends) || []).filter((id) => ACCOUNT_ID_RE.test(String(id)) && !hunters.includes(id));
    if (ids.length) break;
  }
  ids = ids.slice(0, PLAYERS_MAX);
  if (ids.length) lib.writeJson(playersFile(), { resolvedAt: Date.now(), ids });
  return ids;
}

/*
  The hunters worth asking about a list the catalog lacks: one whose library it holds in full does
  not have it, short of a game played since the last refresh (three days at most).
*/
async function huntersNotInCatalog(ctx) {
  const walked = new Set(storedCatalog().walked || []);
  return (await publicAccounts(ctx)).filter((hunter) => !walked.has(hunter));
}

// The store's title ids for a game of exactly this name (PS4 CUSA..., PS5 PPSA...).
async function storeTitleIds(ctx, name) {
  const wanted = lib.normalizedName(name);
  const body = JSON.stringify({ searchTerm: name, domainRequests: [{ domain: 'MobileGames', pagination: { cursor: '', pageSize: '5' } }] });
  const answer = await lib.psnRequest(ctx, `${lib.API_ROOT}/search/v1/universalSearch`, { method: 'POST', body, headers: { 'Content-Type': 'application/json' } }).catch(unlessAccessError(null));
  const results = (answer && answer.domainResponses && answer.domainResponses[0] && answer.domainResponses[0].results) || [];
  const concept = results.map((result) => result && result.conceptMetadata).find((meta) => meta && [meta.nameEn, meta.name].some((value) => lib.normalizedName(value) === wanted));
  return ((concept && concept.titleIds) || []).filter((id) => /^[A-Z]{4}\d{5}_00$/.test(String(id)));
}

/*
  A game's trophy lists through the store: its title ids, then the first player who owns one of them,
  the signed-in account first. Each one asked costs a request, so only a few are.
*/
async function listsFromStore(appCtx, name) {
  const ctx = { ...appCtx, locale: CATALOG_LOCALE };
  const titleIds = (await storeTitleIds(ctx, name)).slice(0, TITLE_IDS_PER_ASK);
  if (!titleIds.length) return [];
  const owners = ['me', ...(await huntersNotInCatalog(ctx)), ...(await publicPlayers(ctx))];
  for (const [index, owner] of owners.entries()) {
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, STORE_PAUSE_MS));
    const answer = await lib.psnRequest(ctx, `${lib.API_ROOT}/trophy/v1/users/${owner}/titles/trophyTitles?npTitleIds=${titleIds.join(',')}`).catch(unlessAccessError(null));
    const rows = ((answer && answer.titles) || []).flatMap((title) => title.trophyTitles || []).filter((row) => row && lib.normalizeListId(row.npCommunicationId));
    if (rows.length) return rows.map((row) => toEntry(row));
  }
  return [];
}

// The catalog lists that bear exactly this name, without the hunter who holds them.
function listsNamed(name) {
  const wanted = lib.normalizedName(lib.cleanTitleName(name));
  if (!wanted) return [];
  return (catalogByName().get(wanted) || []).map((entry) => ({ ...entry, holder: undefined }));
}

// The same for a name whose number is written another way: "Season Two" for "Season 2".
function listsNumbered(name) {
  const wanted = numbersAsDigits(lib.normalizedName(lib.cleanTitleName(name)));
  const lists = catalogByName();
  return (nameIndex.numbered.get(wanted) || []).flatMap((key) => lists.get(key)).map((entry) => ({ ...entry, holder: undefined }));
}

// Asked for every game of a link pass: one walk of the catalog per version of it, not one per game.
let nameIndex = { memo: null, byName: new Map(), numbered: new Map() };
function catalogByName() {
  const memo = storedCatalog();
  if (nameIndex.memo !== memo) {
    const byName = new Map();
    for (const entry of memo.lists) {
      const key = lib.normalizedName(entry.name);
      if (!byName.has(key)) byName.set(key, []);
      byName.get(key).push(entry);
    }
    nameIndex = { memo, byName, numbered: keysByNumber([...byName.keys()]) };
  }
  return nameIndex.byName;
}

// Every word typed must appear in the name; an exact name, then a name that starts with it, come first.
function rankMatches(lists, query, limit = SEARCH_LIMIT) {
  const wanted = lib.normalizedName(query);
  const words = wanted.split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const scored = [];
  for (const entry of lists) {
    const name = lib.normalizedName(entry.name);
    if (!words.every((word) => name.includes(word))) continue;
    const rank = name === wanted ? 0 : name.startsWith(wanted) ? 1 : 2;
    scored.push({ entry, rank, length: name.length });
  }
  scored.sort((a, b) => a.rank - b.rank || a.length - b.length);
  return scored.slice(0, limit).map(({ entry }) => entry);
}

// Answers at once from what the catalog holds now; `loading` says a first load is still filling it.
async function search(query, options = {}) {
  const ctx = await lib.createContext(options);
  ensureCatalog(ctx);
  const { builtAt, lists } = storedCatalog();
  const results = rankMatches(lists, query).map((entry) => {
    const owned = lib.readSchema(entry.id);
    return { ...entry, holder: undefined, inLibrary: Boolean(owned), added: Boolean(owned && owned.meta && owned.meta.added) };
  });
  return { results, loading: Boolean(refreshing) && !builtAt, count: lists.length };
}

async function addGame(listId, options = {}) {
  const id = lib.normalizeListId(listId);
  if (!id) throw apiError('psn-list-invalid');
  // A list already in the library is the account's own, or was added before: it stays as it is.
  const existing = lib.readSchema(id);
  if (existing) return { appid: `psn-${id}`, name: existing.name };
  const ctx = await lib.createContext(options);
  const entry = storedCatalog().lists.find((candidate) => candidate.id === id);
  if (!entry) throw apiError('psn-list-unknown');
  const title = { npCommunicationId: id, npServiceName: entry.service, trophyTitleName: entry.name, trophyTitlePlatform: entry.platform, trophyTitleIconUrl: entry.icon };
  const written = await lib.addOtherList(ctx, title, entry.holder);
  if (!written) throw apiError('psn-list-empty');
  return { appid: `psn-${id}`, name: written.schema.name };
}

// The lists added from the catalog, as the search shows them.
function addedGames() {
  return lib
    .listCachedTitles()
    .map((appid) => lib.readSchema(lib.normalizeListId(appid)))
    .filter((schema) => schema && schema.meta && schema.meta.added)
    .map((schema) => ({ id: schema.listId, name: schema.name, platform: schema.platform, icon: (schema.img && schema.img.trophyIcon) || '', inLibrary: true, added: true }));
}

// Only a list added from the catalog goes: the account's own lists come back with every import.
function removeGame(listId) {
  const id = lib.normalizeListId(listId);
  const schema = id ? lib.readSchema(id) : null;
  if (!schema || !schema.meta || !schema.meta.added) throw apiError('psn-list-not-added');
  fs.rmSync(path.join(lib.cacheRoot(), id), { recursive: true, force: true });
  return { appid: `psn-${id}`, name: schema.name };
}

/*
  Official rates for a list the signed-in account never played, from a hunter who did: an RPCS3 or
  shadPS4 game then shows Sony's own figures instead of Exophase's.
*/
/*
  Who answered for a list off the catalog, or '' when nobody did: asking all of them costs up to
  sixteen requests, so a game page opened again asks one, or none.
  shortcut: kept for the session only, a disk cache if the misses show up in rate limits.
*/
const rateHolders = new Map();

async function publicRates({ npCommId, service } = {}, options = {}) {
  const id = lib.normalizeListId(npCommId);
  if (!id) return { ok: false, error: 'psn-list-invalid' };
  // A game page must not wait for the whole catalog: without one at hand, the hunters are asked,
  // then their friends, who own the big releases hunters skip.
  const entry = storedCatalog().lists.find((candidate) => candidate.id === id);
  if (!entry && rateHolders.get(id) === '') return { ok: false, error: 'psn-not-on-account' };
  const ctx = await lib.createContext(options);
  const holders = entry ? [entry.holder] : rateHolders.has(id) ? [rateHolders.get(id)] : [...(await huntersNotInCatalog(ctx)), ...(await publicPlayers(ctx))];
  const npService = service === 'trophy2' ? 'trophy2' : (entry && entry.service) || 'trophy';
  // A network or server failure is no answer; a private profile (403) or a list it lacks (404) is.
  let failed = false;
  const noAnswer = (err) => {
    if (!err || !err.code || String(err.code).startsWith('psn-http-5')) failed = true;
    return unlessAccessError(null)(err);
  };
  for (const holder of holders) {
    const body = await lib.psnRequest(ctx, `${lib.API_ROOT}/trophy/v1/users/${holder}/npCommunicationIds/${id}/trophyGroups/all/trophies?npServiceName=${npService}`).catch(noAnswer);
    const entries = ((body && body.trophies) || [])
      .map((trophy) => ({ name: String(trophy.trophyId), percent: Number.parseFloat(trophy.trophyEarnedRate) }))
      .filter((rate) => /^\d+$/.test(rate.name) && Number.isFinite(rate.percent) && rate.percent >= 0 && rate.percent <= 100);
    if (entries.length) {
      if (!entry) rateHolders.set(id, holder);
      return { ok: true, entries };
    }
  }
  if (!entry && !failed) rateHolders.set(id, '');
  return { ok: false, error: 'psn-not-on-account' };
}

module.exports = { PUBLIC_HUNTERS, rankMatches, search, addGame, publicRates, refreshInBackground, listsNamed, listsNumbered, listsFromStore, addedGames, removeGame };
