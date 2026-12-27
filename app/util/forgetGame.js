'use strict';

/*
  "Forget this game": everything AW Next keeps about one game, so the next scan meets it as new.

  Removing a game only hides it (blacklist), and resetting achievements and playtime still leaves
  the cached schema, the icons, the last scan's unlocks and whatever AW wrote into the game folder.
  Someone re-testing a setup from scratch had no way to tell which of those was still steering it.

  This module owns the file part: the per-game caches under userData, and AW Next's own emulator
  configuration in the game folder (awManagedConfig: only what AW wrote, never the crack's files).
  Unlock saves and playtime go through their existing reset paths, which keep a backup.
*/

const fs = require('fs');
const path = require('path');
const awManagedConfig = require('./awManagedConfig.js');
const { purchasedPlatformOf } = require('./sourceIdentity.js');

function listDirs(dir) {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(dir, entry.name));
  } catch {
    return [];
  }
}

function listFiles(dir) {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

function exists(target) {
  try {
    fs.statSync(target);
    return true;
  } catch {
    return false;
  }
}

// Sidecar files keyed by the library id, whatever the source.
const PER_APPID_FILES = [
  ['progress', '.json'],
  ['progress', '.reference.json'],
  ['progress', '.community-none'],
  ['progress', '.official.json'],
  ['progress', '.counters.json'],
  ['apinames', '.json'],
  ['steamdb_covers', '.json'],
  ['steamdb_launch', '.json'],
  ['rarity', '.json'],
  ['dlc', '.json'],
  ['steamgriddb_ids', '.json'],
  [path.join('psn', 'links'), '.json'],
  [path.join('games-infos-datas', 'steam'), ''],
];

// Account and port sources keep a game under the id the source itself uses, not the library id.
function nativeTargets(cache, id, source) {
  const targets = [];
  const ra = /^ra-(\d{1,12})$/i.exec(id);
  if (ra) targets.push(path.join(cache, 'retroachievements', String(Number(ra[1]))));
  const psn = /^psn-(npwr\d{5}_\d{2})$/i.exec(id);
  if (psn) targets.push(path.join(cache, 'psn', psn[1].toUpperCase()));
  const x360 = /^x360-([0-9a-f]{8})$/i.exec(id);
  if (x360) {
    const titleId = x360[1];
    for (const name of [`${titleId}.json`, `${titleId}.spa`, `title-${titleId}.json`]) targets.push(path.join(cache, 'x360recomp', name));
  }
  // Bare numeric store ids can equal a Steam appid: only the store that owns the game is touched.
  // steam_cache/ea stays: once EA's log rotates it is the only record of those unlocks.
  const store = purchasedPlatformOf(source);
  if (store === 'xbox') targets.push(path.join(cache, 'xbox', id));
  if (store === 'gog') targets.push(path.join(cache, 'gogOfficial', `${id}.json`));
  if (store === 'ubisoft') targets.push(path.join(cache, 'ubisoftOfficial', id));
  if (store === 'epic') {
    // <namespace>_<language>.json, and player_<namespace>_<account>.json.
    const dir = path.join(cache, 'epicOfficial');
    const mine = (name) => [`${id}_`, `player_${id}_`].some((start) => name.startsWith(start) && !name.slice(start.length).includes('_'));
    targets.push(...listFiles(dir).filter(mine).map((name) => path.join(dir, name)));
  }
  return targets;
}

// Every cache entry of this appid, in every language, for every Steam account and every source.
function cacheTargets(userDataPath, appids, source) {
  const cache = path.join(userDataPath, 'steam_cache');
  const iconTypeDirs = listDirs(path.join(userDataPath, 'icon_cache'));
  const targets = [];
  for (const id of appids) {
    targets.push(path.join(cache, 'icon', id));
    for (const langDir of listDirs(path.join(cache, 'schema'))) targets.push(path.join(langDir, `${id}.db`));
    for (const userDir of listDirs(path.join(cache, 'user'))) targets.push(path.join(userDir, `${id}.db`));
    for (const [dir, suffix] of PER_APPID_FILES) targets.push(path.join(cache, dir, `${id}${suffix}`));
    targets.push(...nativeTargets(cache, id, source));
    const x360 = /^x360-([0-9a-f]{8})$/i.exec(id);
    for (const typeDir of iconTypeDirs) targets.push(path.join(typeDir, x360 && path.basename(typeDir) === 'x360recomp' ? x360[1] : id));
  }
  return [...new Set(targets)].filter(exists);
}

/*
  appids       the library id and, when different, the Steam one the caches are keyed by
  source       the game's source label, which says which store's own cache holds it
  settingsDirs the game's steam_settings folders (app.js gbeSteamSettingsDirsFor)
*/
function plan({ userDataPath, appids = [], source = '', settingsDirs = [] }) {
  const ids = [...new Set(appids.map((id) => String(id || '').trim()).filter((id) => /^\w[\w.-]*$/.test(id)))];
  const caches = userDataPath ? cacheTargets(userDataPath, ids, source) : [];
  const config = settingsDirs
    .map((dir) => awManagedConfig.strip(dir, { dryRun: true }))
    .filter((result) => result.changed);
  return { caches, config };
}

function run(forgetPlan) {
  const errors = [];
  let removed = 0;
  for (const target of forgetPlan.caches) {
    try {
      fs.rmSync(target, { recursive: true, force: true });
      removed++;
    } catch (err) {
      errors.push({ path: target, error: String((err && err.message) || err) });
    }
  }
  for (const entry of forgetPlan.config) {
    try {
      removed += awManagedConfig.strip(entry.steamSettings).removed.length;
    } catch (err) {
      errors.push({ path: entry.steamSettings, error: String((err && err.message) || err) });
    }
  }
  return { removed, errors };
}

module.exports = { plan, run };
