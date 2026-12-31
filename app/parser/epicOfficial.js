'use strict';

// Read Epic launcher manifests and native achievement data.
// Schemas are public; unlock state is available after the user connects Epic.

const fs = require('fs');
const path = require('path');
const { createNetworkCircuit, isSteamTransportFailure } = require('../util/networkCircuit.js');
const { appHosts } = require('../util/appHosts.js');
const { hostPath } = require('../util/winHosts.js');
const epicIdentity = require('../util/epicIdentity.js');
const remedyAchievements = require('../util/remedyAchievements.js');
const cacheFreshness = require('../util/cacheFreshness.js');
const { writeFileAtomicSync } = require('../util/replaceFile.js');
const { youngerThan } = require('../util/cacheFreshness.js');

// Every Epic call goes through epicFetchJson, so one breaker there covers the whole source: offline,
// a 15s timeout per schema and per player refresh otherwise repeats for every owned game.
const circuit = createNetworkCircuit({ failureLimit: 3, cooldownMs: 10 * 60 * 1000 });

let cacheRoot;
let debug = { log() {}, warn() {}, error() {} };

module.exports.initDebug = ({ isDev, userDataPath }) => {
  module.exports.setUserDataPath(userDataPath);
  debug = new (require('../util/logger'))({
    console: isDev || false,
    file: path.join(userDataPath, 'logs/parser.log'),
  });
};

module.exports.setUserDataPath = (p) => {
  cacheRoot = p;
};

const EPIC_GRAPHQL_URL = 'https://launcher.store.epicgames.com/graphql';
const EPIC_PUBLIC_ACHIEVEMENTS_BASE = 'https://api.epicgames.dev/epic/achievements/v1/public/achievements';
const SCHEMA_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
/*
  Epic splits a game's achievements into a base set and DLC sets, and its platinum needs the base set
  only (Alan Wake 2: 66 of 88). It names no set, so the label is generic; `dlc` lets the Steam
  release's own set names replace it (borrowSteamCategories in achievements.js).
*/
const EPIC_DLC_MARK = Object.freeze({ category: 'DLC', dlc: true });

// steam-api language names → Epic locale codes (Epic serves "fr", "en", "pt-BR" …)
const EPIC_LOCALE_MAP = {
  english: 'en', french: 'fr', german: 'de', italian: 'it', spanish: 'es', latam: 'es-419',
  portuguese: 'pt-PT', brazilian: 'pt-BR', russian: 'ru', polish: 'pl', japanese: 'ja',
  koreana: 'ko', schinese: 'zh-Hans', tchinese: 'zh-Hant', dutch: 'nl', danish: 'da',
  finnish: 'fi', swedish: 'sv', norwegian: 'no', czech: 'cs', hungarian: 'hu', romanian: 'ro',
  slovak: 'sk', turkish: 'tr', ukrainian: 'uk', greek: 'el', thai: 'th', vietnamese: 'vi',
  indonesian: 'id', arabic: 'ar',
};

function firstNonEmpty(...values) {
  for (const value of values) {
    const text = String(value || '').trim();
    if (text) return text;
  }
  return '';
}

function readJsonFile(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

// [{title, namespace, catalogItemId, appName, installLocation, executablePath, processName}]
// `localPath` turns the launcher's Windows paths into local ones (a prefix's drive_c on Linux).
function buildEpicLocalInstallIndex(manifestsDir, localPath = (winPath) => winPath) {
  const entries = [];
  let files = [];
  try {
    if (!fs.existsSync(manifestsDir)) return entries;
    files = fs.readdirSync(manifestsDir);
  } catch {
    return entries;
  }
  for (const file of files) {
    if (!String(file || '').toLowerCase().endsWith('.item')) continue;
    const item = readJsonFile(path.join(manifestsDir, file));
    if (!item || typeof item !== 'object') continue;
    const rawLocation = firstNonEmpty(item.InstallLocation, item.installLocation);
    const installLocation = (rawLocation && localPath(rawLocation)) || rawLocation;
    const launchParts = firstNonEmpty(item.LaunchExecutable, item.launchExecutable).split(/[\\/]+/).filter(Boolean);
    entries.push({
      title: firstNonEmpty(item.DisplayName, item.displayName),
      namespace: firstNonEmpty(item.CatalogNamespace, item.catalogNamespace),
      catalogItemId: firstNonEmpty(item.CatalogItemId, item.catalogItemId),
      appName: firstNonEmpty(item.AppName, item.appName),
      installLocation,
      executablePath: installLocation && launchParts.length ? path.join(installLocation, ...launchParts) : '',
      processName: launchParts.at(-1) || '',
    });
  }
  return entries;
}

// The same index on Linux, from what Heroic or legendary installed (same fields, plus the launcher).
function linuxEpicInstallIndex(options) {
  return require('../util/linuxLaunchers.js')
    .epicInstalls(options)
    .map((game) => ({
      title: game.title,
      namespace: game.namespace,
      catalogItemId: game.catalogItemId,
      appName: game.id,
      installLocation: game.installPath,
      executablePath: game.executable,
      processName: game.executable ? path.basename(game.executable) : '',
      launcher: game.launcher,
    }));
}

// The Epic launcher's manifests on every host (this machine, or each Wine prefix), plus on Linux
// what Heroic and legendary installed.
function localInstallIndex(hosts = appHosts()) {
  const fromLauncher = hosts.flatMap((host) => {
    const manifests = hostPath(host, 'PROGRAMDATA', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
    return manifests ? buildEpicLocalInstallIndex(manifests, host.localPath) : [];
  });
  return process.platform === 'win32' ? fromLauncher : [...fromLauncher, ...linuxEpicInstallIndex()];
}

/*
  Epic answers no CORS headers, so any of these requests made from the window fails with a bare
  "Failed to fetch" no matter what the page's connect-src allows - it emptied the whole Epic
  library. In the renderer the main process is asked to make the call, and it attaches the account
  token itself; everywhere else (the monitor, a test) the request goes out directly.
*/
async function epicFetchJson(url, { method = 'GET', headers = {}, body, timeoutMs = 15000, authenticated = false } = {}) {
  // 599 is what the paths below report for "could not ask", which is exactly what must open this.
  if (circuit.unavailable()) return { status: 599, data: {} };
  const { ipcAvailable, ipcInvoke } = require('../util/ipcInvoke.js');
  if (ipcAvailable()) {
    let payload = null;
    try {
      payload = body === undefined ? null : JSON.parse(body);
    } catch {
      payload = null;
    }
    const answer = await ipcInvoke('epic:fetch-json', { url, method, body: payload, authenticated });
    if (!answer) {
      recordEpicUnreachable('no answer from the main process');
      return { status: 599, data: {} };
    }
    // No working sign-in: Epic was never asked, which says nothing about its public achievement lists.
    if (answer.signedOut) {
      debug.log(`[epic-official] signed-in request not sent => ${answer.error}`);
      return { status: 401, data: {} };
    }
    const status = answer.ok ? Number(answer.status) || 200 : Number(answer.status) || 599;
    // The main process's reason is the only thing that tells a lapsed sign-in from an outage.
    if (status === 599) {
      debug.log(`[epic-official] ${authenticated ? 'signed-in ' : ''}request failed => ${answer.error || 'no reason given'}`);
      recordEpicUnreachable(answer.error || 'request failed');
    } else circuit.recordSuccess();
    return { status, data: answer.json || {} };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method,
      headers: { Accept: 'application/json', 'User-Agent': 'EpicGamesLauncher', ...headers },
      // A GET carries no body, and passing the key at all is what some fetch implementations reject.
      ...(body === undefined ? {} : { body }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    circuit.recordSuccess();
    return { status: res.status, data };
  } catch (err) {
    recordEpicUnreachable(err);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function recordEpicUnreachable(reason) {
  const err = reason instanceof Error ? reason : new Error(String(reason || 'unreachable'));
  // Only a transport failure counts; an HTTP error is an answer and must not silence the source.
  if (isSteamTransportFailure(err) || !(reason instanceof Error)) {
    if (circuit.recordFailure(err)) debug.log('[epic-official] Epic is unreachable; not asked again this cooldown');
  }
}

// Public, unauthenticated: full localized achievement schema (name, texts, icons, XP, rarity).
async function fetchEpicAchievementSchemaBySandbox(sandboxId, locale = 'en') {
  const query = `
    query Achievement($SandboxId: String!, $Locale: String!) {
      Achievement {
        productAchievementsRecordBySandbox(sandboxId: $SandboxId, locale: $Locale) {
          productId
          sandboxId
          totalAchievements
          achievements {
            achievement {
              name
              unlockedDisplayName
              unlockedDescription
              unlockedIconLink
              lockedIconLink
              hidden
              isBase
              rarity { percent }
            }
          }
        }
      }
    }`;
  const { status, data } = await epicFetchJson(EPIC_GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { SandboxId: String(sandboxId), Locale: String(locale) } }),
  });
  if (status >= 400) throw `Epic GraphQL ${status}`;
  // A refusal and a network's sign-in page both come as a 200 with no data: neither is an answer.
  if (!data?.data) throw 'Epic GraphQL gave no data';
  const record = data?.data?.Achievement?.productAchievementsRecordBySandbox;
  if (!record) return null;
  return {
    productId: String(record.productId || '').trim(),
    sandboxId: String(record.sandboxId || sandboxId).trim(),
    achievements: Array.isArray(record.achievements) ? record.achievements : [],
  };
}

// Public REST fallback keyed by productId (used when we know the product but the sandbox query is empty).
async function fetchEpicPublicProductAchievements(productId, locale = 'en') {
  const url = `${EPIC_PUBLIC_ACHIEVEMENTS_BASE}/product/${encodeURIComponent(productId)}/locale/${encodeURIComponent(locale)}?includeAchievements=true`;
  const { status, data } = await epicFetchJson(url);
  // "Record not found" is Epic saying the product has no achievements: an answer to cache for the
  // day, not a failure to retry on every scan.
  if (status === 404) return [];
  if (status >= 400) throw `Epic public achievements ${status}`;
  if (!data || Object.keys(data).length === 0) throw 'Epic public achievements gave no data';
  return Array.isArray(data.achievements) ? data.achievements : [];
}

const PLAYER_ACHIEVEMENTS_QUERY = `
    query playerProfileAchievementsByProductId($EpicAccountId: String!, $ProductId: String!) {
      PlayerProfile {
        playerProfile(epicAccountId: $EpicAccountId) {
          productAchievements(productId: $ProductId) {
            ... on PlayerProductAchievementsResponseSuccess {
              data {
                playerAchievements {
                  playerAchievement { achievementName unlocked unlockDate }
                }
              }
            }
          }
        }
      }
    }`;

const playerAchievementsBody = (accountId, productId) => ({
  query: PLAYER_ACHIEVEMENTS_QUERY,
  variables: { EpicAccountId: String(accountId), ProductId: String(productId) },
});

// Authenticated: the player's unlock state for one product.
async function fetchEpicPlayerAchievements(epicAccountId, productId, accessToken, tokenType = 'bearer') {
  const { status, data } = await epicFetchJson(EPIC_GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `${tokenType} ${accessToken}` },
    body: JSON.stringify(playerAchievementsBody(epicAccountId, productId)),
    authenticated: true,
  });
  if (status >= 400) throw `Epic player achievements ${status}`;
  return playerRowsOf(data);
}

// Throws when Epic did not answer: a refusal is a 200 too, and must not read as "nothing unlocked".
function playerRowsOf(data) {
  const profile = data?.data?.PlayerProfile?.playerProfile;
  if (!profile?.productAchievements) {
    const errors = data?.errors;
    if (Array.isArray(errors) && errors.length) throw new Error(`Epic refused the question: ${errors[0]?.message || 'no reason given'}`);
    if (!data?.data) throw new Error('Epic gave no data');
  }
  const inner = profile?.productAchievements?.data || profile?.productAchievements || {};
  return Array.isArray(inner?.playerAchievements) ? inner.playerAchievements : [];
}

// Epic's rows as {name: {earned, earned_time (s)}}. It only lists what the account has unlocked.
function playerStateOf(rows) {
  const out = {};
  for (const entry of rows) {
    const pa = entry?.playerAchievement || entry || {};
    const name = String(pa.achievementName || '').trim();
    if (!name) continue;
    const unlocked = pa.unlocked === true || Number(pa.progress) >= 100;
    const epochMs = pa.unlockDate ? Date.parse(pa.unlockDate) : 0;
    out[name] = { earned: unlocked, earned_time: unlocked && Number.isFinite(epochMs) && epochMs > 0 ? Math.floor(epochMs / 1000) : 0 };
  }
  return out;
}

/*
  One live question about one game, asked through `fetchJson` (the app's signed-in bridge). Unlike
  getAchievements a failure throws, so the Watchdog's poll waits instead of reading an old state.
*/
module.exports.fetchAccountUnlocks = async ({ accountId, productId, fetchJson }) => {
  const answer = await fetchJson({ url: EPIC_GRAPHQL_URL, method: 'POST', body: playerAchievementsBody(accountId, productId), authenticated: true });
  if (!answer?.ok) {
    throw Object.assign(new Error(answer?.error || 'Epic did not answer'), { status: Number(answer?.status) || 0, retryAfterMs: Number(answer?.retryAfterMs) || 0 });
  }
  return playerStateOf(playerRowsOf(answer.json));
};

function schemaCacheFile(sandboxId, locale) {
  return path.join(cacheRoot || '', 'steam_cache', 'epicOfficial', `${String(sandboxId).replace(/[^\w.-]/g, '_')}_${locale}.json`);
}

// Shared by the success and the "answered, but empty" paths so both land on the same TTL.
function writeSchemaCache(cacheFile, result) {
  try {
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    fs.writeFileSync(cacheFile, JSON.stringify(result, null, 2));
  } catch {
    /* cache write failure is non-fatal */
  }
}

function localeFor(lang) {
  return EPIC_LOCALE_MAP[String(lang || '').toLowerCase()] || 'en';
}

/*
  When Epic last answered "no achievements" for this sandbox, or null. That answer stands until the
  cache expires, so a game left without a description because of it is not a failure to retry on
  every launch: the counterpart of steam.unresolvedSince for libraryReuse.js.
*/
module.exports.noAchievementsSince = (sandboxId, lang) => {
  if (!cacheRoot || !sandboxId) return null;
  try {
    const cacheFile = schemaCacheFile(sandboxId, localeFor(lang));
    const { mtimeMs } = fs.statSync(cacheFile);
    if (!youngerThan(Date.now() - mtimeMs, SCHEMA_CACHE_TTL_MS)) return null;
    const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    return cached && Array.isArray(cached.list) && cached.list.length === 0 ? mtimeMs : null;
  } catch {
    return null;
  }
};

/*
  The last resort when Epic gives no schema: games-infos-datas, where Nemirtingas' EpicRetriever
  stored what the game itself receives. Only a few dozen games so far, and it grows when he runs it
  again. Its icons, when shipped, are bare names beside the list, which fetchIcon downloads like any
  other (GitHub serves them as text/plain, so they only work once cached as files).
*/
let communityIndex = null;
async function communitySchema(sandboxId, locale) {
  const gamesInfosDatas = require('../util/gamesInfosDatas.js');
  if (!communityIndex) {
    const index = await gamesInfosDatas.readJson('epic-games-index.json', { cacheDir: cacheRoot });
    if (!Array.isArray(index)) return [];
    communityIndex = index;
  }
  const key = String(sandboxId || '').toLowerCase();
  const language = String(locale || '').split('-')[0];
  const text = (field) => (field && typeof field === 'object' ? firstNonEmpty(field[locale], field[language], field.en, field.default) : '');
  for (const entry of communityIndex) {
    if (!entry || String(entry.Namespace).toLowerCase() !== key || !entry.ApplicationId) continue;
    const base = `epic/${entry.Namespace}/${entry.ApplicationId}/achievements`;
    const list = await gamesInfosDatas.readJson(`${base}/achievements_db.json`, { cacheDir: cacheRoot });
    if (!Array.isArray(list) || !list.length) continue;
    // Some entries ship no images at all; a blank icon shows the default art instead of a broken one.
    const first = list.find((a) => a && (a.UnlockedIconUrl || a.LockedIconUrl));
    const firstPath = first ? `${base}/achievements_images/${encodeURIComponent(first.UnlockedIconUrl || first.LockedIconUrl)}` : '';
    const hasImages = firstPath ? await gamesInfosDatas.exists(firstPath) : false;
    const image = (name) => (hasImages && name ? `${gamesInfosDatas.BASE_URL}/${base}/achievements_images/${encodeURIComponent(name)}` : '');
    return list
      .filter((a) => a && a.AchievementId)
      .map((a) => ({
        name: String(a.AchievementId),
        displayName: firstNonEmpty(text(a.UnlockedDisplayName), text(a.LockedDisplayName), a.AchievementId),
        description: firstNonEmpty(text(a.UnlockedDescription), text(a.LockedDescription)),
        hidden: a.IsHidden ? 1 : 0,
        // Same choice as the live schema below: the locked picture is Epic's shared padlock.
        icon: image(a.UnlockedIconUrl || a.LockedIconUrl),
        icongray: image(a.UnlockedIconUrl || a.LockedIconUrl),
        rarity: null,
      }));
  }
  return [];
}

/*
  Epic publishes no rarity for a game it has no achievement record for, but the Steam release of
  the same game often carries the very same ids (Shadow of the Tomb Raider: 99 of 99). The title
  search can land on the wrong release, so the ids are the proof: at least 90% must match exactly,
  or nothing is borrowed. Written into the rarity sidecar under the namespace, marked as Steam.
*/
async function borrowSteamRarity(sandboxId, names) {
  const key = String(sandboxId || '').toLowerCase();
  const entry = (communityIndex || []).find((e) => e && String(e.Namespace).toLowerCase() === key && e.Name);
  const { ipcAvailable, ipcInvoke } = require('../util/ipcInvoke.js');
  if (!entry || !ipcAvailable() || !names.length) return null;
  const rarity = require('../util/rarity.js');
  // Epic editions often carry a suffix the Steam release does not ("…: 20 Year Celebration").
  const titles = [...new Set([entry.Name, entry.Name.split(':')[0].trim()])].filter(Boolean);
  for (const title of titles) {
    const steamAppid = String((await ipcInvoke('get-steam-appid-from-title', { title })) || '');
    if (!/^\d+$/.test(steamAppid)) continue;
    const percent = new Map((await rarity.fetchSteamGlobalAchievementPercentages(steamAppid)).map((e) => [e.name, e.percent]));
    const entries = names.filter((name) => percent.has(name)).map((name) => ({ name, percent: percent.get(name) }));
    if (entries.length < names.length * 0.9) {
      debug.log(`[epic ${sandboxId}] Steam ${steamAppid} shares only ${entries.length}/${names.length} achievement ids - no rarity borrowed`);
      continue;
    }
    rarity.writeRarityCache(sandboxId, entries, 'steam');
    return { count: entries.length, steamAppid };
  }
  return null;
}

// Resolve the localized schema (cached), returning { productId, list: [{name, displayName,
// description, hidden, icon, icongray, rarity}] }.
// The same schema is read for its product id and again for its texts, for every game, on every
// scan. Reading and parsing it once per process is enough.
const schemaMemo = new Map();

async function resolveSchema(sandboxId, lang) {
  const locale = localeFor(lang);
  const memoKey = `${sandboxId}::${locale}`;
  if (schemaMemo.has(memoKey)) return schemaMemo.get(memoKey);
  const resolved = await resolveSchemaUncached(sandboxId, locale);
  // Only a schema is remembered. A null is either "Epic could not be reached" or "no achievements
  // here", and holding on to the first would turn one bad moment into an empty game for as long as
  // the app stays open - offline, every game would be answered from that memory instead of retried.
  if (resolved && !resolved.unanswered) schemaMemo.set(memoKey, resolved);
  return resolved;
}

async function resolveSchemaUncached(sandboxId, locale) {
  const cacheFile = schemaCacheFile(sandboxId, locale);
  try {
    if (fs.existsSync(cacheFile) && cacheFreshness.isFresh(Date.now() - fs.statSync(cacheFile).mtimeMs, SCHEMA_CACHE_TTL_MS)) {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      // A cached "this sandbox has no achievements" answers as null, exactly like the live path, so
      // callers never have to handle an empty schema object and a null differently.
      return cached && Array.isArray(cached.list) && cached.list.length ? cached : null;
    }
  } catch {
    /* stale/corrupt -> refetch */
  }

  /*
    `answered` separates "Epic replied, no achievements" from "Epic could not be reached" - only the
    first is worth caching. Fortnite (sandbox `fn`) is the standing example: HTTP 200 with every field
    null, so without this distinction every scan would retry forever instead of caching the empty
    answer on the normal 24h TTL.
  */
  let record = null;
  let answered = false;
  try {
    record = await fetchEpicAchievementSchemaBySandbox(sandboxId, locale);
    answered = true;
  } catch (err) {
    debug.log(`[epic ${sandboxId}] sandbox schema fetch failed => ${err}`);
  }

  let productId = record?.productId || '';
  let rows = record?.achievements || [];
  if (!rows.length) {
    // fall back to the public product REST endpoint if we already know a productId
    if (productId) {
      answered = false;
      try {
        rows = await fetchEpicPublicProductAchievements(productId, locale);
        answered = true;
      } catch (err) {
        debug.log(`[epic ${sandboxId}] public product achievements fetch failed => ${err}`);
      }
    }
    if (!rows.length) {
      let stale = null;
      try {
        if (fs.existsSync(cacheFile)) stale = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      } catch {
        /* corrupt cache - treat as absent */
      }
      // A schema resolved earlier beats an empty answer, so an Epic hiccup can never erase one.
      // Without Epic's answer the product id is unknown, not absent: such a list is marked, never kept.
      const unanswered = !answered && !productId ? { unanswered: true } : {};
      if (stale && Array.isArray(stale.list) && stale.list.length) return stale.productId ? stale : { ...stale, ...unanswered };
      const community = await communitySchema(sandboxId, locale).catch(() => []);
      if (community.length) {
        debug.log(`[epic ${sandboxId}] schema taken from games-infos-datas (${community.length})`);
        const borrowed = await borrowSteamRarity(sandboxId, community.map((a) => a.name)).catch(() => null);
        if (borrowed) debug.log(`[epic ${sandboxId}] rarity borrowed from Steam ${borrowed.steamAppid} (${borrowed.count})`);
        // The proven Steam release also lends its store banner when Epic's catalog has none.
        const result = { productId, list: community, ...(borrowed ? { steamAppid: borrowed.steamAppid } : {}), ...unanswered };
        if (!unanswered.unanswered) writeSchemaCache(cacheFile, result);
        return result;
      }
      // Nothing better to serve. Record the empty answer only if Epic actually gave one; re-writing
      // it on each expiry is what keeps the retry down to once a day instead of once a scan.
      if (answered) writeSchemaCache(cacheFile, { productId, list: [] });
      return null;
    }
  }

  const list = rows.map((entry) => {
    const a = entry?.achievement || entry || {};
    return {
      name: String(a.name != null ? a.name : '').trim(),
      displayName: firstNonEmpty(a.unlockedDisplayName, a.lockedDisplayName, a.name),
      description: firstNonEmpty(a.unlockedDescription, a.lockedDescription),
      hidden: a.hidden ? 1 : 0,
      icon: firstNonEmpty(a.unlockedIconLink, a.lockedIconLink),
      /*
        Epic's locked art is not the achievement greyed out, it is a padlock - the same padlock for
        every achievement of every game. Showing the real picture for both states is what the other
        sources do, and the list already tells locked from unlocked on its own.
      */
      icongray: firstNonEmpty(a.unlockedIconLink, a.lockedIconLink),
      rarity: a.rarity && Number.isFinite(Number(a.rarity.percent)) ? Number(a.rarity.percent) : null,
      ...(a.isBase === false ? EPIC_DLC_MARK : {}),
      ...(a.statThresholds ? { StatsThresholds: a.statThresholds } : {}),
    };
  });

  const result = { productId, list };
  writeSchemaCache(cacheFile, result);
  return result;
}

/*
  The account's own library, for the games that are not installed here. The launcher's asset list is
  what the Epic client itself reads at startup: one row per owned Windows build, carrying the
  namespace the achievement schema is keyed by. It says nothing about what a game is called, so the
  catalog is asked once per namespace - and both halves are kept in one file, because a fresh answer
  costs one request per owned game and the library changes about as often as a purchase.
*/
const EPIC_LAUNCHER_ASSETS_URL =
  'https://launcher-public-service-prod06.ol.epicgames.com/launcher/api/public/assets/Windows?label=Live';
const EPIC_CATALOG_BASE = 'https://catalog-public-service-prod06.ol.epicgames.com/catalog/api/shared/namespace';
const OWNED_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
// The Unreal Engine marketplace ships under one namespace and holds assets, not games.
const EPIC_NON_GAME_NAMESPACES = new Set(['ue']);

function ownedCacheFile() {
  return path.join(cacheRoot || '', 'steam_cache', 'epicOfficial', 'owned-library.json');
}

async function epicGet(url) {
  const { status, data } = await epicFetchJson(url, { authenticated: true, timeoutMs: 20000 });
  if (status >= 400) throw Object.assign(new Error(`epic-http-${status}`), { status });
  return data;
}

/*
  Epic's own store pictures, taken from the catalog answer that was fetched anyway.

  Artwork used to be left entirely to the shared SteamGridDB fallback, which matches on the game's
  name. That works for anything well known and finds nothing at all for the rest: "Football Manager
  2024 Pre-game editor" and "Space Grunts: Chrono Shard" both ended up as blank tiles reading "No
  artwork found", while Epic was publishing a picture for each of them in the very response their
  title came from. Reading it here costs no request and no name matching.

  Types in preference order per shape, most specific first; every one of them is optional.
*/
const EPIC_LANDSCAPE_IMAGES = ['DieselStoreFrontWide', 'OfferImageWide', 'DieselGameBoxWide', 'Featured', 'VaultClosed'];
const EPIC_PORTRAIT_IMAGES = ['DieselStoreFrontTall', 'OfferImageTall', 'DieselGameBoxTall', 'DieselGameBox'];
const EPIC_LOGO_IMAGES = ['DieselGameBoxLogo', 'ProductLogo'];

function epicCatalogArtwork(item) {
  const images = Array.isArray(item?.keyImages) ? item.keyImages : [];
  const pick = (types) => {
    for (const type of types) {
      const match = images.find(
        (image) => String(image?.type || '') === type && /^https?:\/\//i.test(String(image?.url || ''))
      );
      if (match) return String(match.url);
    }
    return '';
  };
  const landscape = pick(EPIC_LANDSCAPE_IMAGES);
  const portrait = pick(EPIC_PORTRAIT_IMAGES);
  const logo = pick(EPIC_LOGO_IMAGES);
  if (!landscape && !portrait && !logo) return null;
  return { landscape, portrait, logo };
}

/*
  What the catalog says a namespace holds. Only the entry the account owns is asked for, and three
  things are read off it: the name to put on the tile, the store pictures above, and whether this is
  a game at all - `mainGameItem` marks an add-on, and an entry with no `games` category is a
  soundtrack, a bundle or an engine asset. Anything the catalog will not answer for is dropped
  rather than guessed at.
*/
async function fetchOwnedTitle(namespace, catalogItemId) {
  const url = `${EPIC_CATALOG_BASE}/${encodeURIComponent(namespace)}/bulk/items?id=${encodeURIComponent(
    catalogItemId
  )}&country=US&locale=en-US&includeMainGameDetails=true`;
  const items = await epicGet(url);
  const item = items && items[catalogItemId];
  if (!item || item.mainGameItem) return null;
  const categories = Array.isArray(item.categories) ? item.categories.map((c) => String(c?.path || '')) : [];
  if (!categories.includes('games')) return null;
  const title = String(item.title || '').trim();
  if (!title) return null;
  return { title, artwork: epicCatalogArtwork(item) };
}

const OWNED_LOOKUP_CONCURRENCY = 4;

/*
  One catalog request per owned namespace: a large library is hundreds of them, and awaiting each in
  turn made this refresh as long as the sum of its round trips. A game Epic did not answer for keeps
  its `known` record and is listed in `unanswered`, for the next scan to ask again.
*/
async function askCatalog(entries, known) {
  const pending = [...entries];
  const games = [];
  const unanswered = [];
  const worker = async () => {
    for (let entry = pending.shift(); entry; entry = pending.shift()) {
      try {
        const owned = await fetchOwnedTitle(entry.namespace, entry.catalogItemId);
        if (owned) games.push({ ...entry, title: owned.title, ...(owned.artwork ? { artwork: owned.artwork } : {}) });
      } catch (err) {
        debug.log(`[epic ${entry.namespace}] catalog lookup failed => ${err}`);
        if (err?.status === 404) continue;
        unanswered.push(entry);
        const { namespace } = entry;
        const before = known.find((game) => game?.namespace === namespace);
        if (before) games.push(before);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(OWNED_LOOKUP_CONCURRENCY, pending.length) }, worker));
  return { games, unanswered };
}

function writeOwnedCache(payload) {
  try {
    writeFileAtomicSync(ownedCacheFile(), JSON.stringify(payload, null, 2));
  } catch {
    /* cache write failure is non-fatal */
  }
}

// Asks again only for the games a throttled refresh left unanswered; the rest of the cache stands.
async function completeOwnedLibrary(cached) {
  const { games, unanswered } = await askCatalog(cached.unanswered, cached.games);
  const asked = new Set(cached.unanswered.map((entry) => entry.namespace));
  const all = [...cached.games.filter((game) => !asked.has(game?.namespace)), ...games];
  writeOwnedCache({ fetchedAt: cached.fetchedAt, games: all, unanswered });
  return all;
}

async function refreshOwnedLibrary(known) {
  const assets = await epicGet(EPIC_LAUNCHER_ASSETS_URL);
  if (!Array.isArray(assets)) throw new Error('Epic gave no list of owned games');
  const byNamespace = new Map();
  for (const asset of assets) {
    const namespace = String(asset?.namespace || '').trim();
    const catalogItemId = String(asset?.catalogItemId || '').trim();
    if (!namespace || !catalogItemId || EPIC_NON_GAME_NAMESPACES.has(namespace)) continue;
    if (!byNamespace.has(namespace)) byNamespace.set(namespace, { namespace, catalogItemId, appName: String(asset?.appName || '') });
  }

  const { games, unanswered } = await askCatalog(byNamespace.values(), known);
  writeOwnedCache({ fetchedAt: Date.now(), games, unanswered });
  debug.log(`[epic] owned library: ${games.length} game(s) out of ${byNamespace.size} owned namespace(s)`);
  return games;
}

const installedAppCache = new Map();
const INSTALLED_APP_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

async function resolveInstalledApp(appName) {
  const key = String(appName || '').trim().toLowerCase();
  if (!key) return null;
  const cached = installedAppCache.get(key);
  if (cached && Date.now() - cached.at < INSTALLED_APP_CACHE_TTL_MS) return cached.value;

  // RUNE's epic_emu.ini contains the artifact/app name, not the namespace used by Epic's
  // achievement API. EGData resolves that identifier without requiring an Epic sign-in.
  try {
    const identity = await epicIdentity.resolveEpicArtifactIdentity(appName);
    if (identity && identity.namespace) {
      const value = {
        namespace: identity.namespace,
        catalogItemId: identity.catalogItemId || '',
        appName: String(appName),
        title: identity.displayName || String(appName),
        artwork: null,
      };
      installedAppCache.set(key, { at: Date.now(), value });
      return value;
    }
  } catch (err) {
    debug.log(`[epic] artifact identity lookup failed for ${appName}: ${err.message || err}`);
  }

  let assets;
  try {
    assets = await epicGet(EPIC_LAUNCHER_ASSETS_URL);
  } catch (err) {
    // The launcher asset endpoint requires an authenticated Epic session. Keep this fallback for
    // connected users, but resolve public product metadata for local installs when possible.
    debug.log(`[epic] installed asset lookup failed for ${appName}: ${err.message || err}`);
    try {
      const mapping = await epicFetchJson('https://store-content.ak.epicgames.com/api/content/productmapping');
      const compact = (value) => String(value || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
      const wanted = compact(appName);
      const mappingEntries = mapping && typeof mapping === 'object' ? mapping.data || mapping : {};
      const pair = Object.entries(mappingEntries).find(
        ([id, slug]) => compact(id) === wanted || compact(slug) === wanted
      );
      if (pair) {
        const product = await epicFetchJson(
          `https://store-content.ak.epicgames.com/api/en-US/content/products/${encodeURIComponent(pair[1])}`
        );
        const namespace = String(product.namespace || product.data?.namespace || '').trim();
        if (namespace) {
          const value = {
            namespace,
            catalogItemId: namespace,
            appName: String(appName),
            title: String(product.productName || product.data?.productName || appName),
            artwork: null,
          };
          installedAppCache.set(key, { at: Date.now(), value });
          return value;
        }
      }
    } catch (fallbackError) {
      debug.log(`[epic] public product lookup failed for ${appName}: ${fallbackError.message || fallbackError}`);
    }
    return null;
  }
  const asset = (Array.isArray(assets) ? assets : []).find(
    (entry) => String(entry?.appName || '').trim().toLowerCase() === key
  );
  if (!asset) return null;

  const namespace = String(asset.namespace || '').trim();
  const catalogItemId = String(asset.catalogItemId || '').trim();
  if (!namespace || !catalogItemId) return null;
  const catalog = await fetchOwnedTitle(namespace, catalogItemId);
  const value = {
    namespace,
    catalogItemId,
    appName: String(asset.appName || appName),
    title: catalog?.title || String(appName),
    artwork: catalog?.artwork || null,
  };
  installedAppCache.set(key, { at: Date.now(), value });
  return value;
}

// The owned games, from the cache while it is fresh. A refresh that fails keeps serving the last
// good answer rather than emptying the library because Epic was unreachable for a minute.
async function listOwnedGames() {
  let cached = null;
  try {
    cached = JSON.parse(fs.readFileSync(ownedCacheFile(), 'utf8'));
  } catch {
    /* absent or corrupt - refresh below */
  }
  const fresh = cached && cacheFreshness.isFresh(Date.now() - Number(cached.fetchedAt || 0), OWNED_CACHE_TTL_MS);
  const known = Array.isArray(cached?.games) ? cached.games : [];
  if (fresh && Array.isArray(cached.games)) {
    const waiting = Array.isArray(cached.unanswered) && cached.unanswered.length > 0;
    // The opening scan never waits on Epic for them: the refresh pass after it asks.
    return waiting && !cacheFreshness.keepsExpired() ? completeOwnedLibrary(cached) : known;
  }
  try {
    return await refreshOwnedLibrary(known);
  } catch (err) {
    debug.log(`Epic owned library refresh skipped => ${err}`);
    return known;
  }
}

/*
  One entry per owned game that is not installed here. `installed: false` is explicit: these carry no
  folder and no executable, so nothing downstream may take them for something it can launch.
*/
module.exports.scanOwned = async (installedNamespaces = new Set()) => {
  const games = await listOwnedGames();
  const records = [];
  for (const game of games) {
    if (!game?.namespace || installedNamespaces.has(String(game.namespace))) continue;
    records.push({
      appid: game.namespace,
      name: game.title,
      source: 'epic-official',
      data: {
        type: 'epicOfficial',
        namespace: game.namespace,
        catalogItemId: game.catalogItemId,
        appName: game.appName,
        title: game.title,
        artwork: game.artwork || null,
        gameDir: null,
        exe: null,
        installed: false,
      },
    });
  }
  return records;
};

/*
  The account's unlocks for this game, keyed by the api-names of the schema passed in rather than by
  Epic's own. A game merged with the copy installed here is read through that copy's schema, and the
  two name their achievements differently; the titles are what they have in common.
*/
module.exports.unlocksForSchema = async (appid, schemaList, lang, { forceRecheck = false } = {}) => {
  const data = appid?.data || {};
  const remedyEarned = data.runeEpic && remedyAchievements.isAlanWake2(data) ? remedyAchievements.readRemedyAlanWake2Unlocks() : {};
  const unlocks = await module.exports.getAchievements(appid, { forceRecheck, lang });
  const earned = { ...remedyEarned };
  for (const [name, value] of Object.entries(unlocks || {})) {
    if (!value?.earned) continue;
    earned[name] = { Achieved: true, UnlockTime: Number(value.earned_time) || 0 };
  }
  // A game with nothing earned never needs Epic's list.
  if (Object.keys(earned).length === 0) return {};
  const schema = await resolveSchema(appid?.data?.namespace, lang);
  return require('../util/crossSchemaUnlocks.js').remapUnlocksOntoSchema(earned, schema?.list || [], schemaList);
};

// One entry per installed Epic game that carries a sandbox (namespace). appid = namespace (stable,
// used for the sandbox schema query and the rarity sidecar).
module.exports.scan = () => {
  let entries;
  try {
    entries = localInstallIndex();
  } catch (err) {
    debug.log(`Epic official scan skipped => ${err}`);
    return [];
  }
  const byNamespace = new Map();
  for (const entry of entries) {
    if (!entry.namespace) continue;
    if (byNamespace.has(entry.namespace)) continue;
    byNamespace.set(entry.namespace, {
      appid: entry.namespace,
      source: 'epic-official',
      data: {
        type: 'epicOfficial',
        namespace: entry.namespace,
        catalogItemId: entry.catalogItemId,
        appName: entry.appName,
        title: entry.title,
        gameDir: entry.installLocation && fs.existsSync(entry.installLocation) ? entry.installLocation : null,
        exe: entry.executablePath && fs.existsSync(entry.executablePath) ? entry.executablePath : null,
        exeAuthoritative: true,
        ...(entry.launcher ? { launcher: entry.launcher } : {}),
      },
    });
  }
  return Array.from(byNamespace.values());
};

module.exports.getGameData = async (appid, lang) => {
  const data = appid.data || {};
  const schema = await resolveSchema(data.namespace, lang);
  // Most owned Epic games simply have no achievements; that is an answer, not a failure.
  if (!schema || !schema.list.length) throw Object.assign(new Error(`No Epic achievement schema for ${appid.appid}`), { code: 'NO_ACHIEVEMENTS' });

  // seed the shared rarity sidecar from the public schema (keyed on the namespace, source epic)
  try {
    const entries = schema.list
      .filter((a) => a.name && a.rarity != null)
      .map((a) => ({ name: a.name, percent: Number(Math.min(100, Math.max(0, a.rarity)).toFixed(4)) }));
    if (entries.length > 0) require('../util/rarity.js').writeRarityCache(appid.appid, entries, 'epic');
  } catch (err) {
    debug.log(`[${appid.appid}] epic rarity sidecar seed failed => ${err}`);
  }

  /*
    Epic's own store pictures when the catalog gave any, and otherwise the shared fallback in
    achievements.js, which asks SteamGridDB for the same shapes with the platform and the appid
    attached. Asking SteamGridDB here as well meant two lookups and two cache entries per game, so
    nothing is fetched here: these URLs came free with the title. A game the catalog has no picture
    for keeps the old behaviour and leaves every field null for the fallback to fill.

    `overlay` marks these as raw store art either way, so the game page veils them at paint time.
  */
  const artwork = data.artwork || null;
  const steamBanner = /^\d+$/.test(String(schema.steamAppid || ''))
    ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${schema.steamAppid}/header.jpg`
    : null;
  const img = {
    header: (artwork && artwork.landscape) || steamBanner,
    background: (artwork && artwork.landscape) || steamBanner,
    portrait: (artwork && artwork.portrait) || null,
    icon: (artwork && (artwork.logo || artwork.portrait)) || null,
    overlay: true,
  };

  return {
    name: data.title || `Epic ${appid.appid}`,
    appid: appid.appid,
    img,
    achievement: {
      total: schema.list.length,
      list: schema.list.map((a) => ({
        name: a.name,
        displayName: a.displayName,
        description: a.description,
        hidden: a.hidden,
        icon: a.icon,
        icongray: a.icongray,
        ...(a.dlc ? EPIC_DLC_MARK : {}),
      })),
    },
  };
};

// Unlock state map {achievementName: {earned, earned_time(s)}}. Requires a connected Epic account;
// without a token every achievement stays locked (returns {}), which the UI renders as 0%.
/*
  The account's unlock state for one product, kept on disk between scans.

  Every owned game costs one authenticated query, and a library of a hundred of them turned a scan
  into ninety seconds of waiting on Epic - it was the whole cost of a refresh. A short lifetime
  keeps a scan honest without asking again per game every time, and an explicit refresh
  (`forceRecheck`) always goes and asks.
*/
/*
  Who is signed in, asked once for a whole scan. Every game asked on its own before, and each answer
  cost a hop to the main process and a decryption of the token file - a hundred of those, in a row,
  on the thread the rest of the scan is waiting on.
*/
let authStatusCache = { at: 0, value: null };
const AUTH_STATUS_TTL_MS = 60 * 1000;
async function cachedAuthStatus(ipcInvoke) {
  if (authStatusCache.value && Date.now() - authStatusCache.at < AUTH_STATUS_TTL_MS) return authStatusCache.value;
  const value = await ipcInvoke('epic:auth-status');
  authStatusCache = { at: Date.now(), value };
  return value;
}

const PLAYER_CACHE_TTL_MS = 15 * 60 * 1000;

/*
  The last state read back, with its age, or null when there is none to serve.
*/
function readPlayerCache(cacheFile) {
  try {
    const age = Date.now() - fs.statSync(cacheFile).mtimeMs;
    const value = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    return value && typeof value === 'object' ? { value, age } : null;
  } catch {
    return null;
  }
}

/*
  Refreshes run behind the scan, a few at a time. All of them at once would be a hundred requests
  racing the scan through the same bridge, which is the wait this was meant to remove; queued, they
  land over the following seconds and are read by the next scan. A failure is the cache's problem,
  not the caller's.
*/
const playerRefreshQueue = [];
const playerRefreshQueued = new Set();
let playerRefreshActive = 0;
const PLAYER_REFRESH_CONCURRENCY = 3;

function refreshPlayerStateInBackground(appid, { lang }) {
  const key = String(appid && appid.appid);
  if (playerRefreshQueued.has(key)) return;
  playerRefreshQueued.add(key);
  playerRefreshQueue.push({ appid, lang, key });
  drainPlayerRefreshQueue();
}

function drainPlayerRefreshQueue() {
  while (playerRefreshActive < PLAYER_REFRESH_CONCURRENCY && playerRefreshQueue.length > 0) {
    const next = playerRefreshQueue.shift();
    playerRefreshActive += 1;
    module.exports
      .getAchievements(next.appid, { forceRecheck: true, lang: next.lang })
      .catch(() => {})
      .finally(() => {
        playerRefreshActive -= 1;
        playerRefreshQueued.delete(next.key);
        drainPlayerRefreshQueue();
      });
  }
}

function playerCacheFile(namespace, accountId) {
  const safe = (value) => String(value || '').replace(/[^\w.-]/g, '_');
  return path.join(cacheRoot || '', 'steam_cache', 'epicOfficial', `player_${safe(namespace)}_${safe(accountId)}.json`);
}

// The account state the library reads, shared with the Watchdog's live poll.
module.exports.readAccountUnlocks = (namespace, accountId) => readPlayerCache(playerCacheFile(namespace, accountId))?.value || {};

module.exports.writeAccountUnlocks = (namespace, accountId, unlocks) => {
  const file = playerCacheFile(namespace, accountId);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    // A library refresh may have stored an unlock since the last poll.
    const stored = readPlayerCache(file)?.value;
    const next = { ...stored, ...unlocks };
    if (stored && JSON.stringify(stored) === JSON.stringify(next)) return;
    writeFileAtomicSync(file, JSON.stringify(next));
  } catch (err) {
    debug.log(`[epic ${namespace}] account state not stored => ${err.message || err}`);
  }
};

module.exports.getAchievements = async (appid, { forceRecheck = false, lang = 'english' } = {}) => {
  const data = appid.data || {};
  let epicAuth;
  try {
    epicAuth = require('../util/epicAuth.js');
  } catch {
    return {};
  }
  // In the window, refreshing the token would be a cross-origin call of its own: ask the main
  // process what the account is, and let the bridge below attach the token to the query.
  const { ipcAvailable, ipcInvoke } = require('../util/ipcInvoke.js');
  let accountId = '';
  let token = {};
  if (ipcAvailable()) {
    const status = await cachedAuthStatus(ipcInvoke);
    if (!status?.connected) return {};
    accountId = epicAuth.normalizeEpicAccountId(status.accountId);
  } else {
    try {
      token = await epicAuth.ensureEpicAccessToken({ userDataDir: cacheRoot });
    } catch {
      return {}; // not connected - everything locked
    }
    accountId = epicAuth.normalizeEpicAccountId(token?.account_id);
    if (!token?.access_token) return {};
  }
  if (!accountId) return {};

  // the player query is keyed by productId; resolve it from the cached schema (sandbox → productId)
  let productId = '';
  try {
    // The same language the rest of the scan asked for: the product id does not change with the
    // locale, and asking for another one would read and parse a second copy of every schema.
    const cached = await resolveSchema(data.namespace, lang);
    productId = cached?.productId || '';
  } catch {}
  if (!productId) return {};

  const cacheFile = playerCacheFile(data.namespace, accountId);
  if (!forceRecheck) {
    const known = readPlayerCache(cacheFile);
    if (known) {
      /*
        A scan never waits on Epic for something it already knows. The state that is on disk is
        served straight away and, once it is old enough, a refresh is started behind it - the first
        scan after a night away used to spend forty-five seconds asking about a hundred games one at
        a time. What comes back lands in the cache for the next scan, seconds later.
      */
      if (!cacheFreshness.isFresh(known.age, PLAYER_CACHE_TTL_MS)) refreshPlayerStateInBackground(appid, { lang });
      return known.value;
    }
  }

  let players;
  try {
    players = await fetchEpicPlayerAchievements(accountId, productId, token.access_token, token.token_type || 'bearer');
  } catch (err) {
    debug.log(`[${appid.appid}] epic player achievements fetch failed => ${err}`);
    // Serve what was last known rather than reporting everything locked because Epic was busy.
    try {
      return JSON.parse(fs.readFileSync(cacheFile, 'utf8')) || {};
    } catch {
      return {};
    }
  }

  const out = playerStateOf(players);
  try {
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    fs.writeFileSync(cacheFile, JSON.stringify(out));
  } catch {
    /* cache write failure is non-fatal */
  }
  return out;
};

// Localized schema lookup by raw Epic namespace (sandbox id) - used by parser/epic.js once
// util/epicIdentity.js has resolved a NemirtingasEpicEmu artifact id to its real namespace, so those
// installs get the same cached, rarity-annotated schema real Epic installs get instead of a direct
// (and often mis-targeted) achievements-by-id lookup.
module.exports.getSchemaByNamespace = resolveSchema;

// The steam-api language name to Epic locale mapping, so parser/epic.js's direct REST fallback asks
// for the same locale this module would rather than being pinned to English.
module.exports.localeFor = localeFor;
module.exports.resolveInstalledApp = resolveInstalledApp;

// Exposed for unit tests.
module.exports._internal = {
  buildEpicLocalInstallIndex,
  linuxEpicInstallIndex,
  localInstallIndex,
  resolveSchema,
  fetchEpicAchievementSchemaBySandbox,
  communitySchema,
  borrowSteamRarity,
  localeFor,
  epicCatalogArtwork,
  resolveInstalledApp,
};
