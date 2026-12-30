'use strict';

// Shared rarity fetchers and the per-appid cache used by the renderer and watchdog.
// Results are normalized to { name, percent } and kept in steam_cache/rarity.

const fs = require('fs');
const path = require('path');
const { resolveEpicArtifactIdentity } = require('./epicIdentity.js');
const { userDataDir } = require('./userDataPath.js');
const { youngerThan } = require('./cacheFreshness.js');
const { foldAccents } = require('./fuzzyAppid.js');
const sourceIdentity = require('./sourceIdentity.js');

const CACHE_DIR = path.join(userDataDir(), 'steam_cache', 'rarity');
const DEFAULT_TTL_MS = 6 * 60 * 60 * 1000; // 6h - global unlock % drifts slowly, no need to refetch per view
const DEFAULT_TIMEOUT_MS = 8000;

const RARITY_SOURCES = Object.freeze({
  steam: 'steam-global-achievement-percentages',
  epic: 'epic-public-achievement-percentages',
  gog: 'gog-gameplay-achievement-percentages',
  exophase: 'exophase',
  psn: 'psn-official-trophy-rates',
});

// A source whose native id is not a Steam AppID and whose rarity sidecar is seeded locally (its row
// in sourceIdentity.js says 'cache-only') is never handed to the Steam global-percentages endpoint:
// a namespaced or native id would just burn a failing request.
const isCacheOnlySource = (source) => sourceIdentity.rarityPolicyOf(source) === 'cache-only';

// Clamp anything the APIs hand back to a sane 0–100 number, tolerating "12,3" style decimals.
function normalizeRarityPercent(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : null;
  }
  if (typeof value === 'string') {
    const normalized = value.replace(',', '.').trim();
    if (!normalized) return null;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : null;
  }
  return null;
}

async function getJson(url, { timeoutMs = DEFAULT_TIMEOUT_MS, headers } = {}) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// Platform fetchers: each resolves to [{ name, percent }] keyed by the achievement apiname.

function steamGlobalPercentagesUrl(appid, { explicitFormat = true } = {}) {
  const base = `https://api.steampowered.com/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v0002/?gameid=${encodeURIComponent(
    appid
  )}`;
  return explicitFormat ? `${base}&format=json` : base;
}

function steamPercentageRows(data) {
  const rows = Array.isArray(data?.achievementpercentages?.achievements) ? data.achievementpercentages.achievements : [];
  const out = [];
  for (const row of rows) {
    const name = row?.name != null ? String(row.name).trim() : '';
    const percent = normalizeRarityPercent(row?.percent);
    if (name && percent !== null) out.push({ name, percent });
  }
  return out;
}

// Valve intermittently answers this endpoint with an empty `achievements` array when `format=json`
// is passed, while the very same request without the parameter returns the data (the default
// response is JSON anyway). It is region- and time-dependent, so neither spelling can be the only
// one attempted: an empty first answer is retried once without the parameter before it is believed.
// A genuinely achievement-less app costs one extra request and still resolves to [].
async function fetchSteamGlobalAchievementPercentages(appid, options = {}) {
  const first = steamPercentageRows(await getJson(steamGlobalPercentagesUrl(appid), options));
  if (first.length > 0) return first;
  return steamPercentageRows(await getJson(steamGlobalPercentagesUrl(appid, { explicitFormat: false }), options));
}

async function fetchEpicGlobalAchievementPercentages(productId, options = {}) {
  const locale = String(options.locale || 'en-us').trim() || 'en-us';
  const url = `https://api.epicgames.dev/epic/achievements/v1/public/achievements/product/${encodeURIComponent(
    productId
  )}/locale/${encodeURIComponent(locale)}?includeAchievements=true`;
  const data = await getJson(url, options);
  const rows = Array.isArray(data?.achievements) ? data.achievements : [];
  const out = [];
  for (const row of rows) {
    const ach = row?.achievement || row || {};
    const name = ach?.name != null ? String(ach.name).trim() : ach?.id != null ? String(ach.id).trim() : '';
    const percent = normalizeRarityPercent(ach?.rarity?.percent ?? row?.rarity?.percent);
    if (name && percent !== null) out.push({ name, percent });
  }
  return out;
}

// `appid` here is parser/epic.js's NemirtingasEpicEmu artifact id (a hex string), not the Epic
// productId the public achievements endpoint expects - resolve the real productId (catalogItemId)
// via egdata.app first so legacy Epic-emu installs get real rarity instead of a near-always-empty
// lookup against the wrong id. Falls back to the raw id when resolution fails (unchanged behavior).
async function fetchEpicRarityByArtifactId(appid, options = {}) {
  let productId = appid;
  try {
    const identity = await resolveEpicArtifactIdentity(appid);
    if (identity?.catalogItemId) productId = identity.catalogItemId;
  } catch {
    /* identity lookup is best-effort - fall back to the raw id below */
  }
  return fetchEpicGlobalAchievementPercentages(productId, options);
}

// GOG gameplay % requires a logged-in user id + access token (the desktop client's). When those are
// not available the caller simply gets an empty set - rarity is a non-essential enrichment.
async function fetchGogGlobalAchievementPercentages(productId, options = {}) {
  const userId = String(options.userId || '').trim();
  const accessToken = String(options.accessToken || '').trim();
  if (!productId || !userId || !accessToken) return [];
  const url = `https://gameplay.gog.com/clients/${encodeURIComponent(productId)}/users/${encodeURIComponent(
    userId
  )}/achievements`;
  const data = await getJson(url, {
    ...options,
    headers: { Authorization: `Bearer ${accessToken}`, 'Accept-Language': String(options.lang || 'en-US') },
  });
  const rows = Array.isArray(data?.items) ? data.items : [];
  const out = [];
  for (const row of rows) {
    const name =
      row?.achievement_key != null
        ? String(row.achievement_key).trim()
        : row?.achievement_id != null
        ? String(row.achievement_id).trim()
        : '';
    const percent = normalizeRarityPercent(row?.rarity);
    if (name && percent !== null) out.push({ name, percent });
  }
  return out;
}

// The emulator platform whose Exophase list (and Sony's rates) a source's rarity comes from, or ''.
function platformFromSource(source) {
  return sourceIdentity.emulatorPlatformOf(source) || '';
}

// Exophase matches by English title; a source that knows the English text of a localized list
// passes it as rarityName/rarityDescription.
function englishForRarity(achievements) {
  return achievements.map((a) =>
    a && a.rarityName ? { ...a, displayName: a.rarityName, description: a.rarityDescription || a.description } : a
  );
}

// Each title the game may be filed under on Exophase, tried in order until one answers.
async function fetchExophaseByTitles(platform, options) {
  const exophase = require(path.join(__dirname, '../parser/exophase.js'));
  const titles = [...new Set([options.gameName, ...(Array.isArray(options.gameNames) ? options.gameNames : [])].filter(Boolean))];
  const achievements = englishForRarity(options.achievements);
  let lastError = null;
  for (const gameName of titles) {
    try {
      const entries = await exophase.fetchExophaseRarity({ gameName, platform, achievements });
      if (entries.length > 0) return entries;
    } catch (err) {
      lastError = err;
    }
  }
  // A PS4 or PS5 list sits at a trophy page ("alan-wake-remastered-psn-4"), which only the trophy
  // search knows; the other platforms' search answers with achievement pages.
  const trophyConsole = ['ps4', 'ps5'].find((key) => key === exophase.mapExophasePlatform(platform));
  const search = trophyConsole
    ? async (gameName) => (await exophase.searchExophaseTrophyLists(gameName)).filter((hit) => hit.platform === trophyConsole)
    : (gameName) => exophase.searchExophaseTitles(gameName, platform);
  if (typeof exophase.searchExophaseTitles === 'function') {
    const wanted = new Set(titles.map(searchKey));
    const tried = new Set();
    let best = [];
    for (const gameName of titles) {
      let found = [];
      try {
        found = await search(gameName);
      } catch (err) {
        lastError = err;
        continue;
      }
      for (const hit of found) {
        if (!wanted.has(searchKey(hit.title)) || tried.has(hit.slug)) continue;
        tried.add(hit.slug);
        try {
          const entries = await exophase.fetchExophaseRarityBySlug({ slug: hit.slug, platform, achievements });
          if (entries.length > best.length) best = entries;
        } catch (err) {
          lastError = err;
        }
      }
      if (best.length) return best;
    }
  }
  if (lastError) throw lastError;
  return [];
}

const searchKey = (title) => foldAccents(title).toLowerCase().replace(/[^a-z0-9]+/g, '');

/*
  A PlayStation list Exophase has no page for, or cannot be reached for, is asked of PocketPSN
  (parser/pocketpsn.js), whose rates are Sony's own. Exophase's error stands when PocketPSN has none.
*/
async function withPocketPsnFallback(platform, options, viaExophase) {
  const pocketpsn = require(path.join(__dirname, '../parser/pocketpsn.js'));
  const console_ = pocketpsn.normalizePlatform(platform);
  if (!console_ || !pocketpsn.enabled()) return viaExophase();
  let exophaseError = null;
  try {
    const entries = await viaExophase();
    if (entries.length > 0) return entries;
  } catch (err) {
    exophaseError = err;
  }
  const exophase = require(path.join(__dirname, '../parser/exophase.js'));
  const achievements = englishForRarity(options.achievements);
  const titles = [...new Set([options.gameName, ...(Array.isArray(options.gameNames) ? options.gameNames : [])].filter(Boolean))];
  for (const title of titles) {
    try {
      const found = await pocketpsn.findTrophyList({ title, platform: console_, agrees: (awards) => exophase.exophasePageAgrees(achievements, awards), fetchImpl: options.fetchImpl || fetch });
      if (found) return exophase.matchExophaseRarityToAchievements(achievements, found.awards);
    } catch (err) {
      exophaseError = exophaseError || err;
    }
  }
  if (exophaseError) throw exophaseError;
  return [];
}

/*
  Sony's own rates, when a PlayStation account is connected and the list is on it; [] otherwise, so
  the caller goes on to Exophase. `officialTrophyRates` is the caller's way to ask the main process,
  which holds the token; a rate for a trophy the game does not list is dropped.
*/
async function officialTrophyRates(source, options) {
  const service = sourceIdentity.trophyServiceOf(source);
  if (!service || !options.npCommId || typeof options.officialTrophyRates !== 'function') return [];
  try {
    const answer = await options.officialTrophyRates({ npCommId: options.npCommId, service });
    const names = new Set((Array.isArray(options.achievements) ? options.achievements : []).map((a) => String(a && a.name)));
    return answer && answer.ok && Array.isArray(answer.entries) ? answer.entries.filter((entry) => names.has(entry.name)) : [];
  } catch {
    return [];
  }
}

function fetchForSource(appid, source, options) {
  const platform = platformFromSource(source);
  if (platform) {
    // Emulator rarity comes from Exophase (global unlock % per trophy/achievement). It needs the
    // game name for slug lookup and the schema list to map awards back to achievement ids.
    if (!options.gameName || !Array.isArray(options.achievements)) return Promise.resolve([]);
    return withPocketPsnFallback(platform, options, () => fetchExophaseByTitles(platform, options));
  }
  if (source === 'epic') return fetchEpicRarityByArtifactId(appid, options);
  if (source === 'gog') return fetchGogGlobalAchievementPercentages(appid, options);
  if (isCacheOnlySource(source)) return Promise.resolve([]);
  return fetchSteamGlobalAchievementPercentages(appid, options);
}

// Steam apinames for Ubisoft ports are usually "Ach_<id>"/"ACH_<id>" or "<something>_<id>"; strip
// down to the trailing number so they can be matched to the native numeric ids used by the
// Ubisoft archive/LumaPlay schemas.
function normalizeSteamBridgeName(name) {
  let result = String(name || '').trim();
  const ach = result.match(/Ach_(.+)$/i);
  if (ach && ach[1]) result = ach[1];
  const trailing = result.match(/^(.*)_(\d+)$/);
  if (trailing && trailing[1] && /[A-Za-z]/.test(trailing[1])) result = trailing[2];
  return result;
}

// Fetch Steam global percentages for a Steam release and re-key them onto the caller's native
// achievement ids (the shared Steam↔Ubisoft bridge). Returns [{name, percent}] where `name` is the
// caller's own id, or [] when nothing maps (or the ids are not numeric-friendly).
async function fetchSteamBridgeEntries(steamAppId, names, options = {}) {
  if (!/^\d+$/.test(String(steamAppId || '').trim())) return [];
  const list = Array.isArray(names) ? names : [];
  if (list.length === 0) return [];
  const steamEntries = await fetchSteamGlobalAchievementPercentages(steamAppId, options);
  if (!Array.isArray(steamEntries) || steamEntries.length === 0) return [];
  const byNormalized = new Map(steamEntries.map((e) => [normalizeSteamBridgeName(e.name), e.percent]));
  const out = [];
  for (const name of list) {
    const key = String(name == null ? '' : name).trim();
    if (!key || !byNormalized.has(key)) continue;
    out.push({ name: key, percent: byNormalized.get(key) });
  }
  return out;
}

// Cache-aware bridge lookup: same sidecar/TTL semantics as getRarityEntries, but keyed on the
// caller's cacheId (e.g. "uplay-8006") with entries already translated onto the native ids. Used by
// the detail view and by the Ubisoft official parser's seed so both share one code path.
async function getSteamBridgeRarity(cacheId, steamAppId, names, options = {}) {
  const ttlMs = Number.isFinite(options.ttlMs) ? options.ttlMs : DEFAULT_TTL_MS;
  const cached = readRarityCache(cacheId);
  const fresh = cached && youngerThan(Date.now() - cached.updatedAt, ttlMs) && cached.entries.length > 0;
  if (fresh && !options.forceRefresh) return cached.entries;
  try {
    const entries = await fetchSteamBridgeEntries(steamAppId, names, options);
    if (entries.length > 0) {
      writeRarityCache(cacheId, entries, 'steam');
      return entries;
    }
  } catch (err) {
    // Falls through to the stale cache; the background prefetch asks again.
    if (typeof options.onFetchError === 'function') options.onFetchError(err);
  }
  return cached ? cached.entries : [];
}

// Resolve the rarity source for a game's detail view.
function resolveGameRarityContext(game) {
  if (!game || !game.achievement || !Array.isArray(game.achievement.list)) return null;
  const system = String(game.system || '').toLowerCase();
  const appid = String(game.appid == null ? '' : game.appid);
  const steamappid = String(game.steamappid == null ? '' : game.steamappid);
  const source = String(game.source || '');

  if (sourceIdentity.isXboxAccountSource(source)) return { kind: 'xbox' };
  // A list read from a console over FTP saved no rates: Exophase is asked, as for the emulators.
  if (source === 'PlayStation Network' && game.psnConsole && !game.achievement.list.some((a) => a && a.rarityPct != null)) {
    return { kind: 'emulator', source: game.psnConsole === 'ps3' ? 'RPCS3 Emulator' : 'ShadPS4 Emulator' };
  }
  // Same shape as Xbox: each rate was stored on its schema entry at import time.
  if (source === 'RetroAchievements' || source === 'PlayStation Network') return { kind: 'xbox', source };
  if (sourceIdentity.readsEmulatorData(source)) return { kind: 'emulator', source };

  // Goldberg SocialClub and the Rockstar Games Launcher: namespaced appid, Steam schema loaded
  // through the resolved release.
  if ((source === 'Goldberg SocialClub' || source === sourceIdentity.SOURCE_LABEL.ROCKSTAR) && /^\d+$/.test(steamappid)) {
    return { kind: 'steam', appid: steamappid };
  }

  // A game added by hand has its own "manual-…" id. Its achievement list only ever comes from the
  // Steam AppID it was given (or resolved to by name), whatever platform was picked, so its
  // percentages live there too. Without that AppID it has no list to rank.
  if (source === 'Manual' && /^\d+$/.test(steamappid)) {
    return { kind: 'steam', appid: steamappid };
  }

  // Official Ubisoft Connect / Lumaplay: namespaced appid ("uplay-…"/"UPLAY…") whose schema names
  // are native numeric ids - the Steam percentages live in the bridge cache keyed on this appid.
  if (system === 'uplay' && !/^\d+$/.test(appid) && /^\d+$/.test(steamappid)) {
    return {
      kind: 'steam-bridge',
      cacheId: game.appid,
      steamAppId: game.steamappid,
      names: game.achievement.list.map((a) => a && a.name),
    };
  }

  // Goldberg Uplay R2 already carries the Steam AppID and its schema uses Steam API names.
  if (system === 'uplay' && /^\d+$/.test(appid)) {
    return { kind: 'steam', appid };
  }

  // Legacy Epic installs mapped to a Steam release use Steam percentages, like their Steam siblings.
  if (source === 'epic' && /^\d+$/.test(steamappid)) {
    return { kind: 'steam', appid: steamappid };
  }

  // Sources that seed their own rarity sidecar (Epic/GOG official + legacy). Checked before the
  // generic Steam-family branch because a GOG product id is numeric too.
  if (source === 'GOG Galaxy' || source === 'epic-official' || source === 'epic' || source === 'gog') {
    return { kind: 'native', appid: game.appid, source };
  }

  // Steam-family sources (legit Steam + Steam emulators): the appid is a real Steam AppID.
  if (!system && /^\d+$/.test(appid)) {
    return { kind: 'steam', appid };
  }

  return null;
}

function sourceTag(source) {
  if (platformFromSource(source)) return RARITY_SOURCES.exophase;
  return RARITY_SOURCES[source] || RARITY_SOURCES.steam;
}

function cacheFilePath(appid) {
  return path.join(CACHE_DIR, `${appid}.json`);
}

// Synchronous read of whatever is on disk (no freshness gate) - used for the instant first paint so a
// repeat/offline view never flashes an unranked list while the network refresh is in flight.
function readRarityCacheEntries(appid) {
  try {
    const payload = JSON.parse(fs.readFileSync(cacheFilePath(appid), 'utf8'));
    return Array.isArray(payload?.achievements) ? payload.achievements : [];
  } catch {
    return [];
  }
}

function readRarityCache(appid) {
  try {
    const payload = JSON.parse(fs.readFileSync(cacheFilePath(appid), 'utf8'));
    return {
      entries: Array.isArray(payload?.achievements) ? payload.achievements : [],
      source: typeof payload?.source === 'string' ? payload.source : RARITY_SOURCES.steam,
      updatedAt: Date.parse(payload?.updatedAt) || 0,
    };
  } catch {
    return null;
  }
}

function writeRarityCache(appid, entries, source) {
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const payload = {
      appid: String(appid),
      source: sourceTag(source),
      updatedAt: new Date().toISOString(),
      achievements: Array.isArray(entries) ? entries : [],
    };
    fs.writeFileSync(cacheFilePath(appid), JSON.stringify(payload), 'utf8');
  } catch {
    /* cache is best-effort; a write failure must never break the rarity render */
  }
}

// High-level entry point: return [{name, percent}] for an appid, hitting the network only when the
// sidecar cache is missing or older than ttlMs. On a network failure, fall back to stale cache so the
// panel still shows the last-known rarity (offline-friendly). Never throws.
async function getRarityEntries(appid, source = 'steam', options = {}) {
  const ttlMs = Number.isFinite(options.ttlMs) ? options.ttlMs : DEFAULT_TTL_MS;
  const cached = readRarityCache(appid);
  // Emulator rates once went out labelled as Steam's, from the name-only matcher that missed most
  // of a translated list: those are asked again rather than kept for the TTL.
  const mislabelled = cached && platformFromSource(source) && cached.source === RARITY_SOURCES.steam;
  const fresh = cached && !mislabelled && youngerThan(Date.now() - cached.updatedAt, ttlMs) && cached.entries.length > 0;
  if (fresh && !options.forceRefresh) return cached.entries;

  try {
    const official = await officialTrophyRates(source, options);
    const entries = official.length > 0 ? official : await fetchForSource(appid, source, options);
    if (entries.length > 0) {
      writeRarityCache(appid, entries, official.length > 0 ? 'psn' : source);
      return entries;
    }
  } catch (err) {
    // The background prefetch tells a failed lookup from a list the source does not have.
    if (typeof options.onFetchError === 'function') options.onFetchError(err);
  }
  return cached ? cached.entries : [];
}

// 'paused' or 'unreachable' while Exophase must not be asked, '' otherwise.
function exophaseUnavailableReason() {
  return require(path.join(__dirname, '../parser/exophase.js')).exophaseUnavailableReason();
}

/*
  The Watchdog's entry point: a Map<achievementName, percent> for the toast, from the same sidecar
  and fetchers as the library. The Watchdog runs for every unlock of every platform, so it is
  stricter than the library about the network: an id that is not a plain Steam appid (a namespaced
  one, or a source whose ids are not Steam's) is read from the sidecar only. 'epic', 'gog' and
  'ubisoft' are in that group too, because the library seeds their sidecars itself (it holds the
  tokens) and a toast must not start a second lookup.
*/
function isSteamRarityId(appid, source) {
  if (source && sourceIdentity.rarityPolicyOf(source)) return false;
  return /^[0-9]+$/.test(String(appid == null ? '' : appid).trim());
}

function rarityMapOf(entries) {
  const map = new Map();
  for (const row of Array.isArray(entries) ? entries : []) {
    const name = row && row.name != null ? String(row.name).trim() : '';
    const percent = normalizeRarityPercent(row && row.percent);
    if (name && percent !== null) map.set(name, percent);
  }
  return map;
}

// What is already on this PC, however old.
const keptRarityMap = (appid) => rarityMapOf(readRarityCacheEntries(appid));

async function getRarityMap(appid, { ttlMs, source = '' } = {}) {
  if (!isSteamRarityId(appid, source)) return keptRarityMap(appid);
  return rarityMapOf(await getRarityEntries(appid, source, { ttlMs }));
}

module.exports = {
  isSteamRarityId,
  getRarityMap,
  keptRarityMap,
  RARITY_SOURCES,
  normalizeSteamBridgeName,
  fetchEpicRarityByArtifactId,
  fetchSteamGlobalAchievementPercentages,
  fetchSteamBridgeEntries,
  cacheFilePath,
  readRarityCache,
  readRarityCacheEntries,
  writeRarityCache,
  getRarityEntries,
  getSteamBridgeRarity,
  resolveGameRarityContext,
  exophaseUnavailableReason,
};
