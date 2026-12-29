'use strict';

/*
  PengVIn, the native Linux runtime of Grand Theft Auto VI. It records the achievements itself, by Xbox
  id, in its XDG state folder (crates/pengvin-core/src/achievements.rs). Read only.
  Synchronous and dependency-free: the Watchdog loads this file through meritline.js.
*/

const path = require('path');
const fsProbe = require(path.join(__dirname, '..', 'util', 'fsProbe.js'));
const { xdgAppDirs } = require(path.join(__dirname, '..', 'util', 'xdgAppDirs.js'));
const { localOn, readJson, tomlStrings } = require(path.join(__dirname, 'gta6Runners.js'));

const STORE = 'achievements.json';
const CATALOG = 'achievements_catalog.json';
const ICONS = 'achievement_icons';
const PLAYTIME = 'playtime.json';
const MAX_CATALOG_BYTES = 4 * 1024 * 1024;
// Meritline's Linux plugin: PengVIn gives each mod <mods>/.pengvin/data/<its file name>, and the plugin opens this log there as it loads.
const MOD_DATA = ['.pengvin', 'data'];
const MOD_LOG = 'achievements.log';
const MOD_PROGRESS = 'progress.txt';

const onHost = (host, folder) => (host.kind === 'linux' ? xdgAppDirs(folder) : []);
const stateDirs = (host) => onHost(host, 'pengvin');
const objectOr = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});
const whole = (value) => Math.max(0, Math.trunc(Number(value) || 0));

// The mods folders: each title.mods of config.toml, a profile's own included, then the default one.
function modsRoots(host) {
  const isTitleTable = (table) => table === 'title' || /^profile\..+\.title$/.test(table);
  const chosen = onHost(host, 'pengvinConfig').flatMap((dir) => tomlStrings(path.join(dir, 'config.toml'), isTitleTable, 'mods'));
  return [...chosen.map((value) => localOn(host, value)), ...onHost(host, 'pengvinData').map((dir) => path.join(dir, 'mods'))].filter((dir) => dir && path.isAbsolute(dir));
}

function pluginFiles(host) {
  return modsRoots(host)
    .map((root) => path.join(root, ...MOD_DATA))
    .flatMap((data) => fsProbe.readDirectory(data).filter((entry) => entry.isDirectory()).map((entry) => path.join(data, entry.name)))
    .filter((dir) => fsProbe.isFile(path.join(dir, MOD_LOG)))
    .map((dir) => path.join(dir, MOD_PROGRESS));
}

// The files GTA VI's unlocks are in under PengVIn: its own, even before it exists, and Meritline's plugin's.
const recordFiles = (host) => [...stateDirs(host).map((dir) => path.join(dir, STORE)), ...pluginFiles(host)];

/*
  The "<id> <percent> <time>" rows of a parsed achievements.json, null for another JSON file. Its
  profiles are sets of settings of one player: the rows of all of them are given, for the reader to merge.
*/
function storeRows(saved) {
  if (!saved || !saved.profiles || typeof saved.profiles !== 'object' || Array.isArray(saved.profiles)) return null;
  return Object.values(saved.profiles).flatMap((profile) =>
    Object.entries(objectOr(objectOr(profile).entries)).map(([id, entry]) => {
      const { unlocked, unlocked_at: time, progress } = objectOr(entry);
      return unlocked === true ? `${id} 100 ${whole(time)}` : `${id} ${Math.min(whole(progress), 99)} 0`;
    })
  );
}

// Whether the game has run under PengVIn on one of `hosts`.
const hasRun = (hosts) => hosts.flatMap(stateDirs).some((dir) => [STORE, PLAYTIME].some((name) => fsProbe.isFile(path.join(dir, name))));

function readCatalog(dir) {
  try {
    const list = JSON.parse(fsProbe.readStrictText(path.join(dir, CATALOG), MAX_CATALOG_BYTES) || '[]');
    return Array.isArray(list) ? list.map(objectOr).filter((entry) => entry.id) : [];
  } catch {
    return []; // being written, or not PengVIn's
  }
}

/*
  Xbox's own list when the player had PengVIn download it, in English: { names: Map(id -> [name,
  description]), hidden, pictureOf(id) }, empty without one. "Achievement #<id>" is its placeholder.
*/
function catalog(hosts) {
  const found = hosts.flatMap(stateDirs).map((dir) => ({ dir, list: readCatalog(dir) })).find(({ list }) => list.length > 0) || { dir: '', list: [] };
  const named = found.list.filter(({ id, name }) => typeof name === 'string' && name.trim() && name !== `Achievement #${id}`);
  const byId = new Map(named.map((entry) => [String(entry.id), entry]));
  return {
    names: new Map([...byId].map(([id, entry]) => [id, [entry.name, String(entry.description || '')]])),
    hidden: new Set([...byId].filter(([, entry]) => entry.hidden === true).map(([id]) => id)),
    pictureOf: (id) => {
      const icon = byId.has(id) ? byId.get(id).icon : '';
      const file = typeof icon === 'string' && icon ? path.join(found.dir, ICONS, path.basename(icon)) : '';
      return file && fsProbe.isRegularFile(file) ? file : '';
    },
  };
}

// The files whose change makes a list built from the catalog stale.
const catalogFiles = (hosts) => hosts.flatMap(stateDirs).flatMap((dir) => [path.join(dir, CATALOG), path.join(dir, ICONS)]).filter((file) => fsProbe.isFile(file) || fsProbe.isDirectory(file));

// The time PengVIn counted, its profiles added up: { seconds, lastPlayed } (unix seconds), null when it counted none.
function playtime(hosts) {
  const played = hosts.flatMap(stateDirs).flatMap((dir) => Object.values(readJson(path.join(dir, PLAYTIME)) || {})).map(objectOr);
  const seconds = played.reduce((sum, entry) => sum + whole(entry.seconds), 0);
  return seconds > 0 ? { seconds, lastPlayed: Math.max(...played.map((entry) => whole(entry.last))) } : null;
}

module.exports = { recordFiles, storeRows, hasRun, catalog, catalogFiles, playtime };
