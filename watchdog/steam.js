'use strict';

const path = require('path');
const debug = require('./util/log.js');
const fs = require('fs');
const { lazyRequire } = require('./util/lazyRequire.js');
// Network and scraping only: an idle daemon never reaches either.
const request = lazyRequire('request-zero');
const htmlParser = lazyRequire('node-html-parser');
const { userDataDir } = require('./util/userData.js');

// The shared schema mappers live in the app folder; sharedAppModule.js knows where that is in a
// packaged build and in a dev checkout.
const { sharedAppModulePath } = require('./util/sharedAppModule.js');

const steamSchemaFetch = require(sharedAppModulePath('util/steamSchemaFetch.js'));
const { createSteamKeylessChain, TIMEOUT_MS: STEAM_KEYLESS_TIMEOUT_MS } = require(sharedAppModulePath('util/steamKeylessChain.js'));
const steamLang = require(sharedAppModulePath('locale/steam.json'));
const { mergeTranslatedAchievements } = require(sharedAppModulePath('parser/achievementTranslations.js'));
const achievementListRecheck = require(sharedAppModulePath('util/achievementListRecheck.js'));
const { writeFileAtomicSync } = require(sharedAppModulePath('util/replaceFile.js'));

// Normalize schema names so notifications never show "[object Object]".
function normalizeName(name, appID) {
  if (typeof name === 'string') return name;
  if (name && typeof name === 'object') {
    if (typeof name.name === 'string' && name.name.trim()) return name.name;
    if (typeof name.english === 'string' && name.english.trim()) return name.english;
    const first = Object.values(name).find((v) => typeof v === 'string' && v.trim());
    if (first) return first;
  }
  if (typeof name === 'number') return String(name);
  return String(appID);
}

// Whether the library scan already cached a schema under this id, the only source a non-Steam id has.
module.exports.hasCachedSchema = (appID, lang) => {
  const id = String(appID || '');
  if (!/^[A-Za-z0-9_-]+$/.test(id) || !steamLang.some((language) => language.api === lang)) return false;
  return fs.existsSync(path.join(userDataDir(), 'steam_cache/schema', lang, `${id}.db`));
};

function parseCachedSchema(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath));
  } catch (err) {
    if (err instanceof SyntaxError) return null;
    throw err;
  }
}

module.exports.loadSteamData = async (appID, lang, binary = null) => {
  if (!steamLang.some((language) => language.api === lang)) {
    throw 'Unsupported API language code';
  }

  const cache = path.join(userDataDir(), 'steam_cache/schema', lang);

  try {
    let filePath = path.join(`${cache}`, `${appID}.db`);
    let result;

    // A schema cut short mid-write is refetched and rewritten rather than failing every unlock.
    if (fs.existsSync(filePath)) result = parseCachedSchema(filePath);
    if (!result) {
      result = await getSteamDataFromSRV(appID, lang);
      result.binary = binary;
      // A temporary store outage can leave us with a usable schema but only the numeric appid as
      // a title. Use it for this notification, but do not make that degraded name permanent.
      if (result.name !== String(appID)) {
        writeFileAtomicSync(filePath, JSON.stringify(result, null, 2));
      }
    }

    if (result && typeof result.name !== 'string') result.name = normalizeName(result.name, appID);
    return result;
  } catch (err) {
    throw `Could not load Steam data for ${appID} - ${lang}: ${err}`;
  }
};

/*
  An unlock the cached list lacks: a DLC or an update added achievements since the library cached it.
  Re-checks the file the library reads too and grows `list`, the one being notified from. Steam appids
  only: the library also caches an Epic exclusive's schema here, under its Epic id.
*/
// Title-named rows from the old community page would be appended next to the real apiNames, so the recheck skips them.
const recheckSchema = (appID, lang) => getAchievementsKeyless(appID, lang, { degraded: false });

module.exports.recheckForUnknownUnlocks = async (appID, lang, list, { fetchSchema = recheckSchema } = {}) => {
  const id = String(appID || '');
  if (!/^[0-9]{1,10}$/.test(id) || !steamLang.some((language) => language.api === lang)) return 0;
  return achievementListRecheck.recheckCachedList({
    filePath: path.join(userDataDir(), 'steam_cache/schema', lang, `${id}.db`),
    list,
    fetchSchema: () => fetchSchema(id, lang),
    log: (line) => debug.log(`[watchdog] [${id}] ${line}`),
  });
};

async function fetchJson(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  return res.json();
}

const KEYLESS_NAMES = { official: 'keyless GetGameAchievements', steamhunters: 'SteamHunters JSON', steamcommunity: 'SteamCommunity page' };

function noteKeylessFailure({ source, appid, status, err }) {
  if (source === 'apiNames') {
    debug.warn(`[watchdog] could not persist the apiName index for ${appid}: ${err.message || err}`);
    return;
  }
  debug.warn(`[watchdog] ${KEYLESS_NAMES[source]} failed for ${appid}: ${err ? err.code || err.message || err : `HTTP ${status}`}`);
}

const keylessChain = createSteamKeylessChain({ dataRoot: userDataDir, onFailure: noteKeylessFailure });

// The list, [] when the game has none, null when no source could say.
async function getAchievementsKeyless(appID, lang, options) {
  const { achievements, source, networkError } = await keylessChain.achievements(appID, lang, options);
  return networkError || source === 'none' ? null : achievements;
}

// Resolve the store name/icon used by the playtime monitor and notifications. appdetails JSON is
// keyless and reliable; the HTML page parser remains as a fallback.
async function getStoreDetails(appID) {
  let name = '';
  let icon = null;
  try {
    const url = `https://store.steampowered.com/api/appdetails?appids=${appID}&cc=us&l=en`;
    const json = await fetchJson(url, { signal: AbortSignal.timeout(STEAM_KEYLESS_TIMEOUT_MS) });
    const data = json && json[appID] && json[appID].data;
    if (data && data.name) name = data.name;
    if (data && data.client_icon) icon = data.client_icon;
  } catch (err) {
    debug.warn(`[watchdog] store appdetails failed for ${appID}: ${err.code || err.message || err}`);
  }
  // appdetails does not expose the client icon hash; the store page parser still does.
  if (!name || !icon) {
    const store = await getDataFromSteamStore(+appID);
    if (!name && store.name) name = store.name;
    if (!icon && store.icon) icon = store.icon;
  }
  return { name, icon };
}

async function getSteamDataFromSRV(appID, lang) {
  const [achievements, store] = await Promise.all([
    getAchievementsKeyless(appID, lang),
    getStoreDetails(+appID),
  ]);
  // Do not cache a transport outage as a verified zero-achievement schema forever.
  if (achievements === null) throw new Error('No Steam achievement source was reachable');
  return {
    name: store.name || String(appID),
    appid: appID,
    binary: null,
    img: {
      header: `https://cdn.akamai.steamstatic.com/steam/apps/${appID}/header.jpg`,
      background: `https://cdn.akamai.steamstatic.com/steam/apps/${appID}/page_bg_generated_v6b.jpg`,
      portrait: `https://cdn.akamai.steamstatic.com/steam/apps/${appID}/library_600x900.jpg`,
      icon: store.icon
        ? `https://cdn.akamai.steamstatic.com/steamcommunity/public/images/apps/${appID}/${store.icon}.jpg`
        : null,
    },
    achievement: {
      total: achievements.length,
      list: achievements,
    },
  };
}

async function getDataFromSteamStore(appID) {
  if (!appID || !(Number.isInteger(appID) && appID > 0)) throw 'ERR_INVALID_APPID';

  const url = `https://store.steampowered.com/app/${appID}`;

  try {
    const { body } = await request(url, {
      headers: {
        Cookie: 'birthtime=662716801; wants_mature_content=1; path=/; domain=store.steampowered.com', //Bypass age check and mature filter
        'Accept-Language': 'en-US;q=1.0', //force result to english
      },
    });

    const html = htmlParser.parse(body);

    const result = {
      name: html.querySelector('.apphub_AppName').innerHTML,
      icon: html
        .querySelector('.apphub_AppIcon img')
        .attributes.src.match(/([^\\/:*?"<>|])+$/)[0]
        .replace('.jpg', ''),
    };

    return result;
  } catch (err) {
    debug.warn(err);
    return {};
  }
}

// Exposed for unit tests.
module.exports._internal = {
  mapOfficialAchievements: steamSchemaFetch.mapOfficialAchievements,
  mapSteamHuntersJson: steamSchemaFetch.mapSteamHuntersJson,
  parseSteamCommunityRows: steamSchemaFetch.parseSteamCommunityRows,
  mergeSteamHuntersWithCommunity: steamSchemaFetch.mergeSteamHuntersWithCommunity,
  mergeTranslatedAchievements,
  toRarityPercent: steamSchemaFetch.toRarityPercent,
  getAchievementsKeyless,
};
