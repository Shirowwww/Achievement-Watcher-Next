'use strict';

/*
  Prototype (Steam 10150, no Steam achievements) with the ProtoAchievements mod
  (nexusmods.com/prototype/mods/152). The mod keeps everything in the game folder, beside
  prototypef.exe: ProtoAchievementsDisplay.ini holds a [General] section, then one section per
  achievement with `unlocked=0|1` and `unlocked_at=YYYY-MM-DD HH:MM:SS (<save slot>)` in local time.
  ProtoAchievementTracking.ini is the mod's own story tracking, never read here. The ini only names
  ids, so the list (the console trophies the mod copies, same ids in the same order) is bundled in
  assets/protoachievements.json; the pictures are Exophase's, fetched once into the cache.
  Synchronous and dependency-free: the Watchdog loads this file through sharedAppModule.
*/

const path = require('path');
const fsProbe = require(path.join(__dirname, '..', 'util', 'fsProbe.js'));
const art = require(path.join(__dirname, 'recompPortArt.js'));

const SOURCE = 'ProtoAchievements';
const TYPE = 'protoachievements';
const STEAM_APPID = '10150';
const APPID = `${TYPE}-${STEAM_APPID}`;
const EXECUTABLE = /^prototypef\.exe$/i;
const STATE_FILE = 'ProtoAchievementsDisplay.ini';
const SCHEMA = require(path.join(__dirname, '..', 'assets', 'protoachievements.json'));
// recompPortArt.js caches one picture per `icon` code under the id below.
const PICTURES = { id: TYPE, icons: { from: 'files', url: 'https://m.exophase.com/psn/awards/m/' } };
const HEADER = `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${STEAM_APPID}/header.jpg`;
const MAX_STATE_BYTES = 256 * 1024;

// Discovery walks a folder the user pointed at, which can be a whole games library: markerpatch.js bounds.
const MAX_DEPTH = 4;
const MAX_DIRECTORIES = 3000;
const SKIP_DIRECTORIES = new Set(['$recycle.bin', 'system volume information', 'windows', 'node_modules', '.git', 'appdata', 'programdata']);

let _dataRoot = '';
let debug = { log() {}, warn() {}, error() {} };
let readDirectory = fsProbe.readDirectory;

function dataRoot() {
  if (!_dataRoot) _dataRoot = require(path.join(__dirname, '..', 'util', 'userDataPath.js')).userDataDir();
  return _dataRoot;
}

function setDataRoot(dir) {
  _dataRoot = dir ? path.resolve(String(dir)) : '';
}

function initDebug({ isDev, userDataPath, listDirectory: reader }) {
  if (!_dataRoot && userDataPath) setDataRoot(userDataPath);
  debug = new (require(path.join(__dirname, '..', 'util', 'logger.js')))({
    console: isDev || false,
    file: path.join(userDataPath, 'logs/parser.log'),
  });
  readDirectory = fsProbe.directoryLister(reader);
}

/*
  The game folder `dir` is when it holds prototypef.exe: { root, exe, ini, hasState }. Names are
  matched whatever their case, since a Linux folder is case-sensitive; `ini` is where the mod writes
  (or will write) its file.
*/
function detect(dir) {
  const root = dir ? path.resolve(String(dir)) : '';
  if (!root) return null;
  const files = readDirectory(root).filter((entry) => entry.isFile());
  const exe = files.find((entry) => EXECUTABLE.test(entry.name));
  if (!exe) return null;
  const state = files.find((entry) => entry.name.toLowerCase() === STATE_FILE.toLowerCase());
  return { root, exe: path.join(root, exe.name), ini: path.join(root, state ? state.name : STATE_FILE), hasState: !!state };
}

/*
  The first Prototype folder in `dir` or below it, breadth first. By default only one the mod has
  written its file in; the Watchdog asks for `waiting` installs too, to see that file appear.
*/
function discover(dir, { waiting = false } = {}) {
  const start = dir ? path.resolve(String(dir)) : '';
  if (!start || !fsProbe.isDirectory(start)) return null;
  const queue = [{ directory: start, depth: 0 }];
  const visited = new Set();
  for (let index = 0; index < queue.length && visited.size < MAX_DIRECTORIES; index += 1) {
    const { directory, depth } = queue[index];
    const key = directory.toLowerCase();
    if (visited.has(key)) continue;
    visited.add(key);
    const found = detect(directory);
    if (found && (found.hasState || waiting)) return found;
    if (found || depth >= MAX_DEPTH) continue;
    for (const entry of readDirectory(directory)) {
      if (!entry.isDirectory()) continue;
      const name = entry.name.toLowerCase();
      if (name.startsWith('.') || SKIP_DIRECTORIES.has(name)) continue;
      queue.push({ directory: path.join(directory, entry.name), depth: depth + 1 });
    }
  }
  return null;
}

function scan(dir) {
  const found = discover(dir);
  if (!found) return [];
  debug.log(`[protoachievements] Prototype found in '${found.root}'`);
  return [{ appid: APPID, source: 'ProtoAchievements', data: { type: TYPE, root: found.root, exe: found.exe, ini: found.ini, path: found.root } }];
}

// Where Steam installed the game, so a modded copy is found without adding its folder.
function knownInstallRoots({ installDirOf = (appid) => require(path.join(__dirname, 'steamLibrary.js')).installDirOf(appid) } = {}) {
  try {
    const dir = installDirOf(STEAM_APPID);
    return dir ? [dir] : [];
  } catch {
    return [];
  }
}

const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/;

/*
  unlocked_at in unix seconds, 0 when empty or unreadable. The mod writes "YYYY-MM-DD HH:MM:SS
  (<slot>)" in local time (seen in #276); unix seconds or milliseconds and an ISO date with its zone
  are read too, should another version write those.
*/
function parseUnlockedAt(raw) {
  const value = String(raw || '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim();
  if (/^\d{9,10}$/.test(value)) return Number(value);
  if (/^\d{12,13}$/.test(value)) return Math.floor(Number(value) / 1000);
  const local = LOCAL_DATE.exec(value);
  if (local) {
    const [year, month, day, hour, minute, second] = local.slice(1).map((part) => Number(part || 0));
    const date = new Date(year, month - 1, day, hour, minute, second);
    return date.getMonth() === month - 1 && date.getDate() === day ? Math.floor(date.getTime() / 1000) : 0;
  }
  const zoned = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? Date.parse(value) : NaN;
  return Number.isFinite(zoned) && zoned > 0 ? Math.floor(zoned / 1000) : 0;
}

/*
  Map(id -> { achieved, time }) from the display ini's text. Throws on a line that is neither a
  section, a key=value pair nor a comment, or on a file without any achievement: a write caught half
  way must not read as achievements taken back.
*/
function parseDisplayIni(text) {
  const unlocks = new Map();
  let section = '';
  for (const raw of String(text).replace(/^﻿/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) {
      section = header[1].trim();
      if (section.toLowerCase() !== 'general') unlocks.set(section, { achieved: false, time: 0 });
      continue;
    }
    const pair = /^([^=]+?)\s*=\s*(.*)$/.exec(line);
    if (!pair) throw new Error('not a section, a key=value line or a comment');
    const state = unlocks.get(section);
    if (!state) continue;
    const key = pair[1].toLowerCase();
    if (key === 'unlocked') state.achieved = /^(?:1|true)$/i.test(pair[2]);
    else if (key === 'unlocked_at') state.time = parseUnlockedAt(pair[2]);
  }
  if (unlocks.size === 0) throw new Error('no achievement section');
  return unlocks;
}

// The display ini read whole, or null when it is missing, too large or cannot be read whole.
function readUnlocks(file) {
  const text = file ? fsProbe.readStrictText(String(file), MAX_STATE_BYTES) : null;
  if (text === null) return null;
  try {
    return parseDisplayIni(text);
  } catch (err) {
    debug.warn(`[protoachievements] '${file}' not read: ${err.message || err}`);
    return null;
  }
}

const stateFileOf = (data) => {
  const info = data && typeof data === 'object' ? data : {};
  return info.ini || (info.root ? path.join(info.root, STATE_FILE) : '');
};

// The unlocks live in a file of the game folder, whose own time does not move on a rewrite.
function stateFiles(data) {
  const file = stateFileOf(data);
  return file ? [file] : [];
}

// Unlocked achievements of the bundled list, each with the mod's own date (0 when it has none).
function getAchievements(data) {
  const unlocks = readUnlocks(stateFileOf(data));
  if (!unlocks) return [];
  const known = new Set(SCHEMA.achievements.map((entry) => entry.name));
  return [...unlocks].filter(([id, state]) => state.achieved && known.has(id)).map(([id, state]) => ({ id, achieved: true, earned_time: state.time }));
}

// The bundled list, in English (the mod has no other language), its pictures brought into the cache first.
async function getGameData() {
  let picturesOwed = 0;
  try {
    picturesOwed = await art.ensurePictures(PICTURES, {}, SCHEMA, dataRoot());
  } catch (err) {
    picturesOwed = 1;
    debug.warn(`[protoachievements] achievement pictures not fetched: ${err.message || err}`);
  }
  const list = SCHEMA.achievements.map((entry) => {
    const icon = art.pictureOf(PICTURES, entry, dataRoot());
    return { name: entry.name, displayName: entry.displayName, description: entry.description, hidden: entry.hidden ? 1 : 0, icon, icongray: icon };
  });
  return {
    name: SCHEMA.title,
    appid: APPID,
    img: { header: HEADER },
    ...(picturesOwed > 0 ? { artPending: true } : {}),
    achievement: { total: list.length, list },
  };
}

module.exports = {
  SOURCE,
  TYPE,
  APPID,
  // The Steam edition the mod patches: its art stands in for the art the mod does not ship.
  STEAM_APPID,
  STATE_FILE,
  setDataRoot,
  initDebug,
  detect,
  discover,
  scan,
  knownInstallRoots,
  parseUnlockedAt,
  parseDisplayIni,
  readUnlocks,
  stateFiles,
  getAchievements,
  getGameData,
};
