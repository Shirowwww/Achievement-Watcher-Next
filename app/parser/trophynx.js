'use strict';

/*
  TrophyNX (github.com/Imp3r1us/TrophyNX): achievements for games on a modded Nintendo Switch, kept on
  its SD card in switch/TrophyNX. unlocks/<user>.json maps "<TITLEID>/<id>" to a unix time,
  overlay/<TITLEID>.json is the list its app writes after each scan, overlay/<TITLEID>.live.json the
  progress its live module writes while a game runs, cache/icons/<TITLEID>.rgba the game's icon.
  Only ever read: the folder is the SD card itself or a copy of it.
*/

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { userDataDir } = require('../util/userDataPath.js');

const TYPE = 'trophynx';
const SOURCE = 'TrophyNX';
// Switch title ids are 16 hex digits and some are all digits: namespaced so none reads as a Steam appid.
const APPID_PREFIX = 'switch-';
const TITLE_ID = /^[0-9A-F]{16}$/i;
const STORE_KEY = /^([0-9A-F]{16})\/(.+)$/i;
const STORE_NAME = /^[\w-]{1,64}\.json$/i;
const SNAPSHOT_NAME = /^([0-9A-F]{16})\.json$/i;
// The app's data folder, and its name before 0.9.0 that the live module still reads until the app moves it.
const DATA_DIR_NAMES = ['trophynx', 'switchachievements'];
const MAX_STORE_BYTES = 16 * 1024 * 1024;
const MAX_SNAPSHOT_BYTES = 4 * 1024 * 1024;
const MAX_ID_LENGTH = 256;
const MAX_TEXT_LENGTH = 1024;
const MAX_ACHIEVEMENTS = 5000;
const MAX_ICON_SIDE = 1024;
const ICON_MAGIC = 'TNXI';
const ICON_HEADER_BYTES = 16;

/*
  Where the data folder may sit under a folder of the folder list: the folder itself, the SD card's
  switch folder or root, and an emulator's SD card folder (Ryujinx's sdcard, the yuzu family's sdmc).
*/
const LAYOUTS = [[], ['DATA'], ['switch', 'DATA'], ['sdcard', 'switch', 'DATA'], ['sdmc', 'switch', 'DATA'], ['user', 'sdmc', 'switch', 'DATA']];

let cacheRootOverride = '';
// One listing per folder while the layouts are walked: a big game library is read once, not eight times.
let listings = null;

function entries(dir) {
  if (listings && listings.has(dir)) return listings.get(dir);
  let list = [];
  try {
    list = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    /* missing or unreadable: nothing in it */
  }
  if (listings) listings.set(dir, list);
  return list;
}

// Names are matched whatever their case: an SD card copied to a case-sensitive Linux disk keeps its own.
function childDirs(dir, step) {
  const wanted = step === 'DATA' ? DATA_DIR_NAMES : [step.toLowerCase()];
  return entries(dir)
    .filter((entry) => entry.isDirectory() && wanted.includes(entry.name.toLowerCase()))
    .map((entry) => path.join(dir, entry.name));
}

function findChild(dir, name) {
  const entry = entries(dir).find((candidate) => candidate.isDirectory() && candidate.name.toLowerCase() === name);
  return entry ? path.join(dir, entry.name) : '';
}

function walk(dir, steps, out) {
  if (steps.length === 0) {
    if (isDataDir(dir)) out.add(dir);
    return;
  }
  const [step, ...rest] = steps;
  for (const child of childDirs(dir, step)) walk(child, rest, out);
}

// A TrophyNX data folder holds an unlock store or a list the app wrote.
function isDataDir(dir) {
  return storeFiles(dir).length > 0 || snapshotFiles(dir).length > 0;
}

/**
 * The TrophyNX data folders under a folder of the folder list.
 * @param {string} dir
 * @returns {string[]}
 */
function findDataDirs(dir) {
  const found = new Set();
  listings = new Map();
  try {
    for (const steps of LAYOUTS) walk(dir, steps, found);
  } finally {
    listings = null;
  }
  return [...found];
}

function regularFilesIn(dir, pattern) {
  return dir ? entries(dir).filter((entry) => entry.isFile() && pattern.test(entry.name)).map((entry) => path.join(dir, entry.name)) : [];
}

// One unlock store per Switch user, named after the user id.
const storeFiles = (dataDir) => regularFilesIn(findChild(dataDir, 'unlocks'), STORE_NAME);
const isStoreName = (name) => STORE_NAME.test(String(name || ''));
const unlocksDir = (dataDir) => findChild(dataDir, 'unlocks') || path.join(dataDir, 'unlocks');
const snapshotFiles = (dataDir) => regularFilesIn(findChild(dataDir, 'overlay'), SNAPSHOT_NAME);

function readJson(file, maxBytes) {
  try {
    if (fs.statSync(file).size > maxBytes) return null;
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

const validTime = (value) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

/**
 * One unlock store: "<TITLEID>/<id>" -> unix time, or null when it is not one. "global/..." keys are
 * TrophyNX's library-wide achievements, which belong to no game.
 * @param {string} file
 * @returns {Map<string, number> | null}
 */
function readStore(file) {
  const raw = readJson(file, MAX_STORE_BYTES);
  if (!raw) return null;
  const store = new Map();
  for (const [key, time] of Object.entries(raw)) {
    const match = STORE_KEY.exec(key);
    if (!match || match[2].length > MAX_ID_LENGTH || !validTime(time)) continue;
    store.set(`${match[1].toUpperCase()}/${match[2]}`, time);
  }
  return store;
}

// Every user's unlocks of one game, id -> time: an id earned by two users keeps the earlier date.
function unlocksOfTitle(dataDir, titleId) {
  const prefix = `${String(titleId).toUpperCase()}/`;
  const unlocked = new Map();
  for (const file of storeFiles(dataDir)) {
    for (const [key, time] of readStore(file) || []) {
      if (!key.startsWith(prefix)) continue;
      const id = key.slice(prefix.length);
      if (!unlocked.has(id) || time < unlocked.get(id)) unlocked.set(id, time);
    }
  }
  return unlocked;
}

const text = (value) => (typeof value === 'string' ? value.slice(0, MAX_TEXT_LENGTH) : '');
const positive = (value, fallback) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback);
const TIERS = new Set(['bronze', 'silver', 'gold', 'platinum']);

function snapshotEntry(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id || raw.id.length > MAX_ID_LENGTH) return null;
  return {
    id: raw.id,
    name: text(raw.name) || raw.id,
    desc: text(raw.desc),
    tier: TIERS.has(raw.tier) ? raw.tier : '',
    hidden: raw.hidden === true,
    progress: raw.progress === true,
    target: positive(raw.target, 1),
    divisor: positive(raw.divisor, 1),
    value: typeof raw.value === 'number' && Number.isFinite(raw.value) ? raw.value : 0,
  };
}

/**
 * The list TrophyNX's app wrote for one game, or null when the file is not one.
 * @param {string} file overlay/<TITLEID>.json
 * @returns {{ titleId: string, name: string, list: object[] } | null}
 */
function readSnapshot(file) {
  const raw = readJson(file, MAX_SNAPSHOT_BYTES);
  const titleId = raw && typeof raw.title_id === 'string' ? raw.title_id.toUpperCase() : '';
  const own = SNAPSHOT_NAME.exec(path.basename(file));
  if (!TITLE_ID.test(titleId) || !own || own[1].toUpperCase() !== titleId || !Array.isArray(raw.achievements)) return null;
  const seen = new Set();
  const list = [];
  for (const item of raw.achievements.slice(0, MAX_ACHIEVEMENTS)) {
    const entry = snapshotEntry(item);
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    list.push(entry);
  }
  return { titleId, name: text(raw.name).trim() || titleId, list };
}

const snapshotFile = (dataDir, titleId) => path.join(findChild(dataDir, 'overlay') || path.join(dataDir, 'overlay'), `${titleId}.json`);
const liveFile = (dataDir, titleId) => path.join(findChild(dataDir, 'overlay') || path.join(dataDir, 'overlay'), `${titleId}.live.json`);

// Progress the live module wrote during play, newer than the list's: id -> value.
function liveValues(dataDir, titleId) {
  const raw = readJson(liveFile(dataDir, titleId), MAX_SNAPSHOT_BYTES) || {};
  return new Map(Object.entries(raw).filter(([, value]) => typeof value === 'number' && Number.isFinite(value)));
}

function newestMtime(files) {
  let newest = 0;
  for (const file of files) {
    try {
      newest = Math.max(newest, fs.statSync(file).mtimeMs);
    } catch {
      /* gone since listed */
    }
  }
  return newest;
}

function recordOf(dataDir, titleId) {
  const stores = storeFiles(dataDir);
  const snapshot = snapshotFile(dataDir, titleId);
  const newestStore = stores.map((file) => ({ file, mtime: newestMtime([file]) })).sort((a, b) => b.mtime - a.mtime)[0];
  return {
    appid: `${APPID_PREFIX}${titleId}`,
    source: SOURCE,
    data: { type: TYPE, path: newestStore ? newestStore.file : snapshot, dataDir, titleId, profileFiles: stores, snapshot },
  };
}

// When a data folder was last written: its newest unlock store or list.
const copyMtime = (dataDir) => newestMtime([...storeFiles(dataDir), ...snapshotFiles(dataDir)]);

/**
 * The games of every TrophyNX folder under `dir`, one record per game that has a list. With two
 * copies of the card (the card and a backup), a game is listed once, from the copy written last.
 * @param {string} dir
 */
function scan(dir) {
  const newest = new Map();
  for (const dataDir of findDataDirs(dir)) {
    const mtime = copyMtime(dataDir);
    for (const file of snapshotFiles(dataDir)) {
      const snapshot = readSnapshot(file);
      if (!snapshot || snapshot.list.length === 0) continue;
      const known = newest.get(snapshot.titleId);
      if (!known || mtime > known.mtime) newest.set(snapshot.titleId, { dataDir, mtime });
    }
  }
  return [...newest].map(([titleId, { dataDir }]) => recordOf(dataDir, titleId));
}

const appidOf = (titleId) => `${APPID_PREFIX}${String(titleId).toUpperCase()}`;

/**
 * `found` added to the library's `records`: a game already there from another copy of the card
 * stays one entry, read from the copy written last.
 * @param {object[]} records
 * @param {object[]} found records of scan()
 */
function mergeNewest(records, found) {
  const out = [...records];
  const at = new Map(out.map((record, i) => [`${record.source}:${record.appid}`, i]));
  for (const record of found) {
    const key = `${record.source}:${record.appid}`;
    const index = at.get(key);
    if (index === undefined) {
      at.set(key, out.length);
      out.push(record);
    } else if (out[index].data && out[index].data.type === TYPE && copyMtime(record.data.dataDir) > copyMtime(out[index].data.dataDir)) {
      out[index] = record;
    }
  }
  return out;
}

/*
  Where trophynxConsoleFtp.js keeps the folder it copies off a Switch, as <root>/TrophyNX. The library
  and the Watchdog read it beside the Folders list, so an import needs no folder added by hand.
*/
const importedRoot = (userDataPath) => path.join(userDataPath, 'consoles', 'switch');
const importedDataDir = (userDataPath) => path.join(importedRoot(userDataPath), 'TrophyNX');

// ---------------------------------------------------------------- pictures

const cacheRoot = () => cacheRootOverride || path.join(userDataDir(), 'icon_cache', 'trophynx');

function pngChunk(type, body) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([head.subarray(4), body])) >>> 0, 0);
  return Buffer.concat([head, body, crc]);
}

// Straight RGBA rows as a PNG, each row with filter type 0.
function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, pngChunk('IHDR', ihdr), pngChunk('IDAT', zlib.deflateSync(raw)), pngChunk('IEND', Buffer.alloc(0))]);
}

/**
 * A picture of TrophyNX's cache ("TNXI", stamp, width, height, then RGBA rows) as a PNG, or null.
 * @param {Buffer} buf
 */
function rgbaToPng(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < ICON_HEADER_BYTES || buf.toString('latin1', 0, 4) !== ICON_MAGIC) return null;
  const width = buf.readUInt32LE(8);
  const height = buf.readUInt32LE(12);
  if (width < 1 || height < 1 || width > MAX_ICON_SIDE || height > MAX_ICON_SIDE) return null;
  if (buf.length !== ICON_HEADER_BYTES + width * height * 4) return null;
  return encodePng(width, height, buf.subarray(ICON_HEADER_BYTES));
}

const toFileUrl = (file) => 'file:///' + file.replace(/\\/g, '/');

// The PNG copy of one cached picture, made again when the card's file is newer; '' without one.
function cachedPicture(source, target) {
  try {
    const sourceStat = fs.statSync(source);
    if (!sourceStat.isFile() || sourceStat.size > ICON_HEADER_BYTES + MAX_ICON_SIDE * MAX_ICON_SIDE * 4) return '';
    const fresh = fs.existsSync(target) && fs.statSync(target).mtimeMs >= sourceStat.mtimeMs;
    if (!fresh) {
      const png = rgbaToPng(fs.readFileSync(source));
      if (!png) return '';
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, png);
    }
    return toFileUrl(target);
  } catch {
    return '';
  }
}

// Achievement art keeps its id as a file name, with the characters TrophyNX itself replaces.
const artName = (id) => id.replace(/[/\\:]/g, '_');
// Our copy's name: a hash-free, safe spelling of the id that cannot climb out of the folder.
const safeName = (id) => artName(id).replace(/[^\w.-]/g, '_').slice(0, 120);

function gameIcon(dataDir, titleId) {
  const cache = findChild(dataDir, 'cache');
  return cache ? cachedPicture(path.join(cache, 'icons', `${titleId}.rgba`), path.join(cacheRoot(), titleId, 'icon.png')) : '';
}

function achievementArt(dataDir, titleId, id) {
  const cache = findChild(dataDir, 'cache');
  if (!cache) return '';
  return cachedPicture(path.join(cache, 'art', titleId, `${artName(id)}.rgba`), path.join(cacheRoot(), titleId, `ach_${safeName(id)}.png`));
}

// ---------------------------------------------------------------- the library's reader

function listEntry(entry, art, icon) {
  const own = art || icon;
  return { name: entry.id, displayName: entry.name, description: entry.desc, hidden: entry.hidden ? 1 : 0, icon: own, icongray: own };
}

// The second argument (a language) is ignored: the list is in the language TrophyNX was set to.
async function getGameData(data) {
  const titleId = String(data.titleId).toUpperCase();
  const snapshot = readSnapshot(snapshotFile(data.dataDir, titleId));
  if (!snapshot) throw new Error(`no TrophyNX list for ${titleId}`);
  const icon = gameIcon(data.dataDir, titleId);
  const list = snapshot.list.map((entry) => listEntry(entry, achievementArt(data.dataDir, titleId, entry.id), icon));
  return {
    name: snapshot.name,
    appid: appidOf(titleId),
    system: 'switch',
    // The icon stands in for the header until SteamGridDB's art replaces it.
    img: icon ? { icon, header: icon, headerStandIn: true } : {},
    achievement: { total: list.length, list },
  };
}

// Progress as TrophyNX shows it: the value over the target, both divided by the list's divisor.
function progressOf(entry, live) {
  if (!entry.progress) return {};
  const value = Math.max(entry.value, live.has(entry.id) ? live.get(entry.id) : 0);
  const max = Math.floor(entry.target / entry.divisor);
  return max > 0 ? { CurProgress: Math.min(max, Math.max(0, Math.floor(value / entry.divisor))), MaxProgress: max } : {};
}

async function getAchievements(data) {
  const titleId = String(data.titleId).toUpperCase();
  const snapshot = readSnapshot(snapshotFile(data.dataDir, titleId));
  const unlocked = unlocksOfTitle(data.dataDir, titleId);
  const live = liveValues(data.dataDir, titleId);
  const out = [];
  for (const entry of snapshot ? snapshot.list : []) {
    const time = unlocked.get(entry.id);
    const progress = time === undefined ? progressOf(entry, live) : {};
    if (time === undefined && progress.CurProgress === undefined) continue;
    out.push({ id: entry.id, achieved: time !== undefined, earned_time: time || 0, ...progress });
  }
  return out;
}

// Where a record's unlock state lives besides its own path: the list and the live progress.
const stateFiles = (data) => (data && data.dataDir && data.titleId ? [snapshotFile(data.dataDir, data.titleId), liveFile(data.dataDir, data.titleId)] : []);

module.exports = {
  TYPE,
  SOURCE,
  APPID_PREFIX,
  DATA_DIR_NAMES,
  MAX_STORE_BYTES,
  MAX_SNAPSHOT_BYTES,
  MAX_ICON_BYTES: ICON_HEADER_BYTES + MAX_ICON_SIDE * MAX_ICON_SIDE * 4,
  findDataDirs,
  copyMtime,
  mergeNewest,
  importedRoot,
  importedDataDir,
  storeFiles,
  isStoreName,
  unlocksDir,
  readStore,
  readSnapshot,
  unlocksOfTitle,
  liveValues,
  snapshotFile,
  scan,
  appidOf,
  rgbaToPng,
  getGameData,
  getAchievements,
  stateFiles,
  // Tests keep the PNG copies out of the real user data folder.
  _setCacheRoot: (dir) => (cacheRootOverride = dir || ''),
};
