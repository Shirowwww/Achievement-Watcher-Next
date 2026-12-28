'use strict';

const path = require('path');
const fs = require('fs');
const { lazyRequire } = require('../util/lazyRequire.js');
const { hostPaths } = require('../util/winHosts.js');
const { writeFileAtomicSync } = require('../util/replaceFile.js');
const glob = lazyRequire('fast-glob');
const request = lazyRequire('request-zero');

let cacheRoot;
// A no-op until initDebug runs, so a caller that only set the data path still gets a working scan.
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

// The GOG id -> Steam appid map, written by the scan and by the Watchdog's GOG unlock path.
const mappingFile = () => path.join(cacheRoot, 'steam_cache', 'gog.db');

// A broken optional cache must not block the GOG scan.
function readGogMappingCache(cacheFile) {
  try {
    const parsed = JSON.parse(fs.readFileSync(cacheFile, { encoding: 'utf8' }));
    return Array.isArray(parsed) ? parsed.filter((entry) => entry && typeof entry === 'object') : [];
  } catch {
    return [];
  }
}

function mappingByGogId(cache) {
  const byGogId = new Map();
  for (const entry of Array.isArray(cache) ? cache : []) {
    const gogid = String(entry?.gogid || '').trim();
    if (gogid && !byGogId.has(gogid)) byGogId.set(gogid, entry);
  }
  return byGogId;
}

// The Steam release gamesdb.gog.com lists for a GOG id; undefined for a GOG-only title.
async function fetchSteamIdForGogId(gogId) {
  const gameinfo = await request.getJson(`https://gamesdb.gog.com/platforms/gog/external_releases/${gogId}`);
  const releases = Array.isArray(gameinfo?.game?.releases) ? gameinfo.game.releases : [];
  const steamRelease = releases.find((release) => String(release?.platform_id || '').toLowerCase() === 'steam');
  return steamRelease?.external_id;
}

/*
  One GOG id from the map, asking gamesdb only when the map lacks it and remembering the answer:
  without that every GOG unlock hit the network, and an offline moment cost the notification.
  A failed write only costs the same lookup next time, so it is logged, not thrown.
*/
module.exports.steamIdForGogId = async (gogId) => {
  const cache = readGogMappingCache(mappingFile());
  const cached = mappingByGogId(cache).get(String(gogId));
  if (cached) return cached.steamid;
  const steamid = await fetchSteamIdForGogId(gogId);
  if (!steamid) return undefined;
  try {
    writeFileAtomicSync(mappingFile(), JSON.stringify([...cache, { gogid: String(gogId), steamid }], null, 2));
  } catch (err) {
    debug.log(`[gog] could not write gog.db: ${err.message || err}`);
  }
  return steamid;
};

const releaseIds = (releases) => [
  ...new Set((Array.isArray(releases) ? releases : []).filter((entry) => String(entry?.platform_id || '').toLowerCase() === 'gog' && /^\d+$/.test(String(entry.external_id))).map((entry) => String(entry.external_id))),
];

// A 404 is an answer (GOG does not know it); anything else leaves the question open and is thrown.
async function getJsonOrNull(url) {
  try {
    return await request.getJson(url);
  } catch (err) {
    if (err && err.code === 404) return null;
    throw new Error(`GOG's game database could not be read (${(err && (err.message || err.code)) || err}); the game was left as it was`);
  }
}

async function hasGogInstaller(gogId) {
  const product = await getJsonOrNull(`https://api.gog.com/products/${gogId}?expand=downloads`);
  return product?.game_type === 'game' && Array.isArray(product.downloads?.installers) && product.downloads.installers.length > 0;
}

async function hasGogAchievements(gogId) {
  const product = await getJsonOrNull(`https://api.gog.com/v2/games/${gogId}`);
  const features = product?._embedded?.features;
  return Array.isArray(features) && features.some((feature) => feature?.id === 'achievements');
}

async function keepWhere(ids, test) {
  const kept = await Promise.all(ids.map(test));
  return ids.filter((id, index) => kept[index]);
}

/*
  The GOG version of a Steam game: { gogAppId, dlcIds }. Of several ids (The Witcher 3 has a retired one
  and Galaxy-only ones), only one with an installer can be the copy on disk, then only one with
  achievements is worth fixing: a demo has none. Throws when that does not leave exactly one.
*/
module.exports.gogReleaseForSteamId = async (steamId) => {
  const game = await getJsonOrNull(`https://gamesdb.gog.com/platforms/steam/external_releases/${steamId}`);
  let ids = releaseIds(game?.game?.releases);
  if (ids.length === 0) throw new Error(`GOG's game database lists no GOG version of Steam game ${steamId}; the game was left as it was`);
  if (ids.length > 1) {
    const listed = ids;
    ids = await keepWhere(listed, hasGogInstaller);
    if (ids.length > 1) ids = await keepWhere(ids, hasGogAchievements);
    if (ids.length !== 1) throw new Error(`GOG's game database lists several GOG versions of Steam game ${steamId} (${listed.join(', ')}) and does not say which one this is; the game was left as it was`);
  }
  const release = await getJsonOrNull(`https://gamesdb.gog.com/platforms/gog/external_releases/${ids[0]}`);
  return { gogAppId: ids[0], dlcIds: releaseIds(release?.dlcs) };
};

module.exports.getCachedData = async (cfg) => {
  const cache = readGogMappingCache(mappingFile());
  const cached = mappingByGogId(cache).get(String(cfg.appID));
  if (!cached) return;

  const schemaCache = path.join(cacheRoot, 'steam_cache/schema', cfg.lang);
  let result;
  try {
    const filePath = path.join(schemaCache, `${cached.steamid}.db`);

    if (fs.existsSync(filePath)) {
      result = JSON.parse(fs.readFileSync(filePath));
    }
  } catch (err) {
    // A schema cut short mid-write is a cache miss: the lookup that follows rewrites it.
    if (err instanceof SyntaxError) return undefined;
    if (err.code) throw `Could not load GOG data: ${err.code} - ${err.message}`;
    else throw `Could not load GOG data: ${err}`;
  }
  return result;
};

async function globDirs(roots, suffix) {
  const patterns = roots.map((root) => `${glob.convertPathToPattern(root)}/${suffix}`);
  return patterns.length > 0 ? glob(patterns, { onlyDirectories: true, absolute: true, suppressErrors: true }) : [];
}

/*
  Saves keyed by GOG product id, under the save root of every host (see util/winHosts.js):
  NemirtingasGalaxyEmu\<user>\<id>\ and UniverseLAN\<id>\UniverseLANData\. A UniverseLAN install AW
  repaired itself is listed by gogUniverseLan.js, so its id is passed in `skipUniverseLanIds`.
*/
async function gogIdSaves(skipUniverseLanIds) {
  const nemirtingas = (await globDirs(hostPaths('APPDATA', 'NemirtingasGalaxyEmu'), '*/*/')).map((dir) => ({ gogId: path.basename(dir), source: 'gog', path: dir }));
  const universeLan = (await globDirs(hostPaths('LOCALAPPDATA', 'UniverseLAN'), '*/UniverseLANData/'))
    .map((dir) => ({ gogId: path.basename(path.dirname(dir)), source: 'UniverseLAN', path: dir }))
    .filter((save) => /^\d+$/.test(save.gogId) && !skipUniverseLanIds.includes(save.gogId));
  return [...nemirtingas, ...universeLan];
}

module.exports.scan = async ({ skipUniverseLanIds = [] } = {}) => {
  const cacheFile = mappingFile();
  const data = [];
  const cache = readGogMappingCache(cacheFile);
  let updateCache = false;
  const cachedByGogId = mappingByGogId(cache);

  for (const save of await gogIdSaves(skipUniverseLanIds.map(String))) {
    let game = {
      appid: save.gogId,
      source: save.source,
      data: {
        type: 'file',
        path: save.path,
      },
    };
    let steamid;
    const cached = cachedByGogId.get(String(game.appid));
    if (cached) {
      steamid = cached.steamid;
    } else {
      try {
        steamid = await fetchSteamIdForGogId(game.appid);
        if (steamid) {
          const entry = { gogid: game.appid, steamid };
          cache.push(entry);
          cachedByGogId.set(String(game.appid), entry);
          updateCache = true;
        }
      } catch (err) {
        // Without the Steam id this game is dropped from the scan entirely, so the reason has to
        // reach parser.log - a silent drop reads to the user as "the game disappeared".
        debug.log(`[gog] could not map GOG id ${game.appid} to a Steam appid: ${err.message || err}`);
      }
    }
    if (steamid) {
      game.appid = steamid;
      data.push(game);
    } else {
      debug.log(`[gog] no Steam release known for GOG id ${game.appid}; the game is not listed`);
    }
  }
  fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
  // Atomic: the Watchdog reads this map while a game runs, and half a file would cost every mapping.
  if (updateCache) writeFileAtomicSync(cacheFile, JSON.stringify(cache, null, 2));
  return data;
};
