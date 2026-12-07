'use strict';

const path = require('path');
const steamSchemaFetch = require('../util/steamSchemaFetch.js');
const steamProto = require('../util/steamProto.js');
const cacheFreshness = require('../util/cacheFreshness.js');

// The pure half of this module touches neither network nor disk, so it is tested by feeding it sets
// and checking the decision, the same way addLocallyKnownSteamApps is.

function idSet(values) {
  const out = new Set();
  for (const value of values || []) {
    const id = String(value == null ? '' : value).trim();
    if (id) out.add(id);
  }
  return out;
}

// installed always wins: a game present on disk is legitimate no matter what the API says. With no
// non-empty owned list, everything is reported owned and nothing is marked stale, this is the
// invariant that keeps a network outage from emptying a library.
function classify({ owned, family, installed, listed } = {}) {
  const ownedSet = idSet(owned);
  const familySet = idSet(family);
  const installedSet = idSet(installed);
  const havePositiveList = ownedSet.size > 0 || familySet.size > 0;

  const result = new Map();
  for (const value of listed || []) {
    const id = String(value == null ? '' : value).trim();
    if (!id) continue;
    if (installedSet.has(id)) result.set(id, 'installed');
    else if (!havePositiveList) result.set(id, 'owned');
    else if (ownedSet.has(id)) result.set(id, 'owned');
    else if (familySet.has(id)) result.set(id, 'family');
    else result.set(id, 'stale');
  }
  return result;
}

const EMPTY_LIBRARY = () => ({ owned: [], family: [], names: new Map(), owners: new Map(), playtime: new Map() });

const REQUEST_TIMEOUT_MS = 15 * 1000;

async function getJson(fetchImpl, url, signal = null) {
  // A hung socket is not a failure the circuit breaker counts, so a scan worker would wait forever.
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const response = await fetchImpl(url, { signal: signal ? AbortSignal.any([timeout, signal]) : timeout });
  if (!response || !response.ok) throw new Error(`steam-api-http-${response ? response.status : 'none'}`);
  return await response.json();
}

/*
  Two sources, one response, read the way the Steam store reads them for itself since it stopped
  publishing a Web API token (2026-12-02): `call(method, request)` posts protobuf to the store's
  /um/ services, signed in by the sign-in window's cookies, and resolves to the reply's bytes. The
  owned list failing throws, so the caller can renew the session and ask again; family is optional,
  and an account with no family group is not an error.
*/
async function fetchLibraryFromSite({ call, steamid, log = () => {} } = {}) {
  const user = String(steamid || '').trim();
  // GetOwnedGames answers for the library it is asked about, not for whoever is signed in.
  if (!user || typeof call !== 'function') return EMPTY_LIBRARY();

  const library = EMPTY_LIBRARY();
  const owned = steamProto.decode(
    await call(
      'Player/GetOwnedGames',
      // steamid, include_appinfo (the names), include_played_free_games
      steamProto.encode([{ no: 1, varint: user }, { no: 2, bool: true }, { no: 3, bool: true }])
    )
  );
  for (const entry of steamProto.all(owned, 2)) {
    const game = steamProto.decode(entry);
    const id = steamProto.id(game, 1);
    if (!id || id === '0') continue;
    library.owned.push(id);
    const name = steamProto.text(game, 2);
    if (name) library.names.set(id, name);
    // Steam counts in minutes (playtime_forever, field 4; rtime_last_played is 11), the local counter
    // in seconds. A never-launched game has nothing to teach the local counter, so it is left out
    // of the Map rather than written as an ambiguous 0.
    const minutes = steamProto.number(game, 4);
    if (minutes > 0) library.playtime.set(id, { seconds: minutes * 60, lastPlayed: steamProto.number(game, 11) });
  }

  try {
    const group = steamProto.decode(await call('FamilyGroups/GetFamilyGroupForUser', steamProto.encode([{ no: 1, varint: user }])));
    const groupId = steamProto.id(group, 1);
    if (groupId && groupId !== '0') {
      // The family id goes as a fixed 64-bit field here, unlike everywhere else: Steam fails a varint.
      const shared = steamProto.decode(
        await call('FamilyGroups/GetSharedLibraryApps', steamProto.encode([{ no: 1, fixed64: groupId }, { no: 2, bool: false }]))
      );
      for (const entry of steamProto.all(shared, 1)) {
        const app = steamProto.decode(entry);
        const id = steamProto.id(app, 1);
        if (!id || id === '0') continue;
        library.family.push(id);
        const name = steamProto.text(app, 6);
        if (name) library.names.set(id, name);
        const owners = steamProto.all(app, 2).map(String);
        if (owners.length > 0) library.owners.set(id, owners);
      }
    }
  } catch (err) {
    // No readable family: the owned games still stand as a valid positive list.
    log(`[steam] family library unavailable: ${err && err.message ? err.message : err}`);
  }

  return library;
}

// The library crosses IPC from the main process, which holds the session: Maps do not survive that.
function libraryToPlain(library) {
  return {
    owned: library.owned,
    family: library.family,
    names: Object.fromEntries(library.names),
    owners: Object.fromEntries(library.owners),
    playtime: Object.fromEntries(library.playtime),
  };
}

function libraryFromPlain(plain) {
  if (!plain || !Array.isArray(plain.owned)) return EMPTY_LIBRARY();
  return {
    owned: plain.owned.map(String),
    family: Array.isArray(plain.family) ? plain.family.map(String) : [],
    names: new Map(Object.entries(plain.names || {})),
    owners: new Map(Object.entries(plain.owners || {})),
    playtime: new Map(Object.entries(plain.playtime || {})),
  };
}

const LIBRARY_TTL_MS = 6 * 60 * 60 * 1000;

// Cache file shape. Bump this whenever a field is added or changes meaning: a cache from another
// version is ignored rather than served half-broken, since a still-fresh cache from the previous
// version would otherwise leave new fields silently empty until the TTL expired.
const LIBRARY_CACHE_VERSION = 2;

/*
  A library scan should not call Steam every time. The cache is a plain timestamped JSON file;
  unreadable or stale, it is just ignored, never repaired. `fetchLibrary` asks Steam (through the
  main process, which holds the session) and only runs on a cache miss. A cache holds one account's
  games: given a `steamid`, a cache saved for another one is ignored.
*/
async function loadLibrary({ cacheFile, steamid = '', fetchLibrary, log = () => {}, now = Date.now(), ttlMs = LIBRARY_TTL_MS } = {}) {
  const fsp = require('node:fs/promises');
  const account = String(steamid || '');
  try {
    const cached = JSON.parse(await fsp.readFile(cacheFile, 'utf8'));
    const sameAccount = !account || String(cached.steamid || '') === account;
    if (sameAccount && Number(cached.version) === LIBRARY_CACHE_VERSION && cacheFreshness.isFresh(now - Number(cached.savedAt), ttlMs) && Array.isArray(cached.owned)) {
      return libraryFromPlain(cached);
    }
  } catch {
    /* no usable cache */
  }

  let library = EMPTY_LIBRARY();
  try {
    library = await fetchLibrary();
  } catch (err) {
    // With no owned list, classify() marks nothing stale, so the failure is harmless, but it must
    // still be logged: an empty library and an outage look identical otherwise.
    log(`[steam] owned library unavailable: ${err && err.message ? err.message : err}`);
  }
  // An empty response never overwrites an already-known positive list: yesterday's file beats an
  // outage's empty one.
  if (library.owned.length > 0) {
    try {
      await fsp.writeFile(
        cacheFile,
        JSON.stringify({
          version: LIBRARY_CACHE_VERSION,
          savedAt: now,
          steamid: account,
          owned: library.owned,
          family: library.family,
          names: Object.fromEntries(library.names),
          owners: Object.fromEntries(library.owners),
          playtime: Object.fromEntries(library.playtime),
        }),
        'utf8'
      );
    } catch {
      /* cache not written: harmless */
    }
  }
  return library;
}

// Signing out forgets the account's games: the next sign-in asks Steam rather than reading this file.
async function clearLibraryCache(cacheFile) {
  await require('node:fs/promises').rm(cacheFile, { force: true });
}

/*
  What the account unlocked in one game, for a game this PC has no stats file for, from the keyless
  IPlayerService/GetUserAchievements. It names achievements by internal key, so the schema of the
  same endpoint family maps them back to apiNames. GetPlayerAchievements wants a Web API key (issue
  #98), and the community XML page answers "all locked" for a profile whose game details are hidden,
  so it cached a silence as "nothing unlocked".

  Returns the same shape the local reader produces. An empty list is a real answer, and a call that
  could not be made, a profile that hides its game details, or a game Steam knows nothing of, throws.
*/
const PLAYER_ACHIEVEMENTS_URL = 'https://api.steampowered.com/IPlayerService/GetUserAchievements/v1/';
const GAME_ACHIEVEMENTS_URL = 'https://api.steampowered.com/IPlayerService/GetGameAchievements/v1/';
const PRIVATE_PROFILE_RETRY_MS = 6 * 60 * 60 * 1000;
const privateProfiles = new Map();
// Steam answers the same empty object for an unplayed game and for hidden details: only several
// different games empty in a row condemn the profile, and any real answer clears the count.
const PRIVATE_AFTER_EMPTY_GAMES = 3;
const EMPTY_GAME_WINDOW_MS = 60 * 60 * 1000;
const emptyGames = new Map();
// appid -> { hash, index }: one schema request per game while Steam reports the same schema hash.
const keyIndexes = new Map();

// A hash of 0 is an empty player answer, which says nothing about the schema: not cached.
async function schemaKeyIndex(request, app, schemaHash, signal) {
  const cached = keyIndexes.get(app);
  if (schemaHash && cached && cached.hash === schemaHash) return cached.index;
  const json = await getJson(request, `${GAME_ACHIEVEMENTS_URL}?appid=${encodeURIComponent(app)}&language=english`, signal);
  const index = steamSchemaFetch.officialKeyIndex(json && json.response);
  if (schemaHash) keyIndexes.set(app, { hash: schemaHash, index });
  return index;
}

// `signal` lets the caller cut the call short, on top of each request's own timeout.
async function fetchPlayerAchievements({ steamid, appid, fetchImpl, log = () => {}, now = Date.now(), signal = null } = {}) {
  const user = String(steamid || '').trim();
  const app = String(appid || '').trim();
  if (!user || !app) throw new Error('steam-player-achievements-needs-a-connected-account');
  // One answer per profile: a private one would otherwise cost a request for every game, every scan.
  if (now - (privateProfiles.get(user) || 0) < PRIVATE_PROFILE_RETRY_MS) throw new Error('steam-profile-private');

  const request = fetchImpl || require(path.join(__dirname, '..', 'util', 'xboxLiveIcons.js')).nodeFetch;
  const json = await getJson(request, `${PLAYER_ACHIEVEMENTS_URL}?appid=${encodeURIComponent(app)}&steamid=${encodeURIComponent(user)}`, signal);
  const response = (json && json.response) || {};
  const index = await schemaKeyIndex(request, app, Number(response.schema_hash) || 0, signal);
  const unlocks = steamSchemaFetch.mapUserAchievements(response, index);
  if (unlocks) {
    emptyGames.delete(user);
    return unlocks;
  }
  if (index.size === 0) return [];
  const recent = new Map([...(emptyGames.get(user) || [])].filter(([, at]) => now - at < EMPTY_GAME_WINDOW_MS));
  recent.set(app, now);
  emptyGames.set(user, recent);
  if (recent.size >= PRIVATE_AFTER_EMPTY_GAMES) {
    emptyGames.delete(user);
    privateProfiles.set(user, now);
    log('[steam] the connected Steam profile hides its game details, so games not played here cannot be read from it');
    throw new Error('steam-profile-private');
  }
  // Nothing is known for this game (a shared or never-played one), which says nothing of the profile.
  throw new Error('steam-game-unknown');
}

module.exports = {
  classify,
  fetchLibraryFromSite,
  libraryToPlain,
  libraryFromPlain,
  loadLibrary,
  clearLibraryCache,
  fetchPlayerAchievements,
  LIBRARY_CACHE_VERSION,
};
