'use strict';

/*
  A Steam game's achievement list without a key, for the library (app/electron/init.js) and the
  Watchdog (watchdog/steam.js): the official endpoint, then the SteamCommunity page (the same schema
  from another host), then SteamHunters' public JSON, then the page's title-named rows.

  A host that refuses, or that was never asked, says nothing about the game: `networkError` then, never
  an empty list, which gets cached as "this game has no achievements" (issue #55).
*/

const fs = require('fs');
const path = require('path');
const steamSchemaFetch = require('./steamSchemaFetch.js');
const { isThrottleStatus } = require('./httpThrottle.js');
const { apiNamesFile } = require('./dataLayout.js');
const { mergeTranslatedAchievements } = require('../parser/achievementTranslations.js');

// SteamHunters and SteamCommunity serve browser-like clients only.
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const TIMEOUT_MS = 10000;
const JSON_HEADERS = { 'User-Agent': USER_AGENT, Accept: 'application/json' };
const PAGE_HEADERS = {
  'User-Agent': USER_AGENT,
  'Accept-Language': 'en-US,en;q=0.9',
  Cookie: 'birthtime=662716801; wants_mature_content=1', // bypass age gate; ?l= controls language
};

/*
  The three sources, each asked through its host's gate (httpThrottle.js) when `gates` has one.
  `onFailure({ source, appid, url, status, refused, err, answered })`: an ask that gave no list;
  `answered` when the host replied and only its body could not be read. `onAnswer(source)`: a reply.
*/
function createSources({ gates, shapeRow, onFailure, onAnswer }) {
  async function ask({ source, gate, appid, url, options = {}, label = String(appid) }, read) {
    const task = () => fetch(url, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) });
    let answered = false;
    try {
      const res = gates ? await gates[gate].run(task, { label }) : await task();
      // null: the gate gave up queueing, nothing was sent.
      const refused = res === null || isThrottleStatus(res.status);
      if (refused || !res.ok) {
        onFailure({ source, appid, url, status: res && res.status, refused });
        return { refused };
      }
      answered = true;
      onAnswer(source);
      return { value: await read(res) };
    } catch (err) {
      onFailure({ source, appid, url, err, answered });
      return {};
    }
  }

  // The list, [] when Steam lists none; null when it gave no usable answer, { throttled } on a refusal.
  async function official(appid, language) {
    const url = `https://api.steampowered.com/IPlayerService/GetGameAchievements/v1/?appid=${appid}&language=${encodeURIComponent(language)}`;
    const { value, refused } = await ask({ source: 'official', gate: 'api', appid, url }, (res) => res.json());
    if (refused) return { throttled: true };
    // No response object is an unreadable answer, not a game with zero achievements.
    if (!value || typeof value.response !== 'object' || value.response === null) return null;
    return steamSchemaFetch.mapOfficialAchievements(value.response, appid);
  }

  // The page's rows. Callers read a list, so a refusal is marked on the empty one.
  async function community(appid, language) {
    const url = steamSchemaFetch.steamCommunityAchievementsUrl(appid, language);
    const asked = { source: 'steamcommunity', gate: 'steamcommunity', appid, url, label: url, options: { headers: PAGE_HEADERS, redirect: 'follow' } };
    const { value, refused } = await ask(asked, async (res) => steamSchemaFetch.parseSteamCommunityRows(await res.text()).map(shapeRow));
    return refused ? Object.assign([], { throttled: true }) : value || [];
  }

  // { ok: true } with an empty list is a valid "no achievements" answer.
  async function hunters(appid) {
    const url = `https://steamhunters.com/api/apps/${appid}/achievements`;
    const { value, refused } = await ask({ source: 'steamhunters', gate: 'steamhunters', appid, url, options: { headers: JSON_HEADERS } }, (res) => res.json());
    if (refused) return { ok: false, list: [], throttled: true };
    return Array.isArray(value) ? { ok: true, list: value } : { ok: false, list: [] };
  }

  return { official, community, hunters };
}

/*
  Icon-hash -> real apiName, one small file per appid in steam_cache ("Clear caches" wipes it too),
  shared by the app and the Watchdog. It names the page's rows when every apiName source fails.
*/
function createApiNameIndex(dataRoot, onFailure) {
  function load(appid) {
    try {
      return JSON.parse(fs.readFileSync(apiNamesFile(dataRoot(), appid), 'utf8'));
    } catch {
      return null;
    }
  }

  function remember(appid, achievements) {
    try {
      const fresh = steamSchemaFetch.buildApiNameIndex(achievements);
      if (Object.keys(fresh).length === 0) return;
      const file = apiNamesFile(dataRoot(), appid);
      const merged = { ...load(appid), ...fresh };
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(merged));
    } catch (err) {
      onFailure({ source: 'apiNames', appid, err });
    }
  }

  return { load, remember };
}

/*
  `dataRoot()`: the profile folder. `gates`: one request gate per host, none for a process that asks
  about one game at a time. `offline()`: true once the network is known to be down, to stop asking.
  `shapeRow`: what a caller makes of a page row.
*/
function createSteamKeylessChain({ dataRoot, gates = null, offline = () => false, shapeRow = (row) => row, onFailure = () => {}, onAnswer = () => {} }) {
  const sources = createSources({ gates, shapeRow, onFailure, onAnswer });
  const apiNames = createApiNameIndex(dataRoot, onFailure);
  const unknown = () => ({ achievements: [], source: 'none', networkError: true });

  function named(appid, list, source) {
    apiNames.remember(appid, list);
    return { achievements: list, source };
  }

  // SteamHunters titles are English-only: icons and hidden come from the English rows (title match),
  // then the localized rows are overlaid by apiName, else by icon.
  async function mergeHunters(appid, language, list, rows) {
    const englishRows = language === 'english' ? rows : await sources.community(appid, 'english');
    const merged = englishRows.length ? steamSchemaFetch.mergeSteamHuntersWithCommunity(list, englishRows) : steamSchemaFetch.mapSteamHuntersJson(list);
    return language !== 'english' && rows.length ? mergeTranslatedAchievements(merged, rows) : merged;
  }

  function titledRows(appid, rows) {
    const titled = steamSchemaFetch.mapSteamCommunityRows(rows);
    const index = apiNames.load(appid);
    return index ? steamSchemaFetch.applyApiNameIndex(titled, index) : titled;
  }

  // { achievements, source, networkError? }; source 'none' when nobody could say. `degraded: false`
  // refuses rows that only have titles.
  async function achievements(appid, language, { degraded = true } = {}) {
    const official = await sources.official(appid, language);
    if (Array.isArray(official) && official.length > 0) return named(appid, official, 'official');
    if (offline()) return unknown();

    // Empty but answered: the page and SteamHunters may list a new game before the endpoint does (#256).
    const rows = await sources.community(appid, language);
    if (steamSchemaFetch.rowsCarryApiNames(rows)) return named(appid, steamSchemaFetch.mapSteamCommunityRows(rows), 'steamcommunity');
    if (offline()) return unknown();

    const hunters = await sources.hunters(appid);
    if (hunters.ok && hunters.list.length === 0) return { achievements: [], source: 'steamhunters' };
    if (hunters.ok) return named(appid, await mergeHunters(appid, language, hunters.list, rows), 'steamhunters');

    if (rows.length && degraded) return { achievements: titledRows(appid, rows), source: 'steamcommunity' };
    if ([official, rows, hunters].some((answer) => answer && answer.throttled === true)) return unknown();
    // Zero from the official endpoint, and nothing else knows better: that is the verdict.
    return { achievements: [], source: Array.isArray(official) ? 'official' : 'none' };
  }

  return { achievements, community: sources.community, hunters: sources.hunters };
}

module.exports = { createSteamKeylessChain, USER_AGENT, TIMEOUT_MS };
