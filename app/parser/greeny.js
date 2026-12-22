'use strict';

/*
  Greeny (github.com/JhondyDario/Greeny): achievements for games on a modded Nintendo Switch. Its
  INTEGRATIONS.md lets other programs read the text files it keeps in config/greeny on the SD card:
  unlocked/<TITLEID>.txt, progress/, played/ and info/. Nothing else is
  read there (its .grx definitions never are) and nothing is ever written.
*/

const fs = require('fs');
const path = require('path');
const switchCard = require('./switchCard.js');

const { MAX_TEXT_LENGTH, MAX_ACHIEVEMENTS, findChild, regularFilesIn, newestMtime, importedRoot } = switchCard;

const TYPE = 'greeny';
const SOURCE = 'Greeny';
// Its ids are not TrophyNX's: a card of its own, so neither list is matched on the other's unlocks.
const APPID_PREFIX = 'greeny-';
const DATA_DIR_NAMES = ['greeny'];
const FOLDERS = ['info', 'progress', 'played', 'unlocked'];
const TITLE_FILE = /^([0-9A-F]{16})\.txt$/i;
const MAX_FILE_BYTES = 1024 * 1024;
// A file can come back cut short or empty: what the Watchdog saw unlocked stays known.
const KEEPS_KNOWN_UNLOCKS = true;

const ID = '[A-Za-z0-9_.-]{1,64}';
const SECTION = new RegExp(`^\\[(${ID})\\]$`);
const UNLOCK = new RegExp(`^(${ID})\\|(\\d{0,15})(?:\\|(\\d?))?`);
const PROGRESS = new RegExp(`^(${ID})\\s+(\\d{1,15})$`);
// A date cut short, or from a console whose clock was never set, is no date.
const OLDEST_TIME = Date.UTC(2017, 0, 1) / 1000;
const NEWEST_TIME = 0xffffffff;
const SPANISH = new Set(['spanish', 'latam']);
const TIERS = { bronce: 'bronze', bronze: 'bronze', plata: 'silver', silver: 'silver', oro: 'gold', gold: 'gold' };
const TROPHY_TYPES = { bronze: 'B', silver: 'S', gold: 'G' };
const DEFAULT_POINTS = 10;

const isStoreName = (name) => TITLE_FILE.test(String(name || ''));
const filesOf = (dataDir, folder) => regularFilesIn(findChild(dataDir, folder), TITLE_FILE);
const storeFiles = (dataDir) => filesOf(dataDir, 'unlocked');
const unlocksDir = (dataDir) => findChild(dataDir, 'unlocked') || path.join(dataDir, 'unlocked');
const titleOf = (file) => path.basename(file, path.extname(file)).toUpperCase();

function titleFile(dataDir, folder, titleId) {
  const known = filesOf(dataDir, folder).find((file) => titleOf(file) === titleId);
  return known || path.join(findChild(dataDir, folder) || path.join(dataDir, folder), `${titleId}.txt`);
}

const isDataDir = (dir) => storeFiles(dir).length > 0 || filesOf(dir, 'info').length > 0;
const findDataDirs = switchCard.dataDirFinder({ parent: 'config', names: DATA_DIR_NAMES, isDataDir });

// The lines of a file; none when it is missing or too big to be Greeny's.
function linesOf(file) {
  try {
    if (fs.statSync(file).size > MAX_FILE_BYTES) return [];
    return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim());
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

const validTime = (value) => (Number(value) >= OLDEST_TIME && Number(value) <= NEWEST_TIME ? Number(value) : 0);

// The unlocks of one file, id -> { time, verified }; an id written twice keeps its first line.
function readUnlocks(file) {
  const unlocks = new Map();
  for (const line of linesOf(file)) {
    const match = UNLOCK.exec(line);
    if (match && !unlocks.has(match[1])) unlocks.set(match[1], { time: validTime(match[2]), verified: match[3] !== '0' });
  }
  return unlocks;
}

/**
 * A new copy of an unlock file, with the lines only the previous copy had: one cut short loses nothing.
 * @param {string} next
 * @param {string} previous
 */
function mergeUnlockText(next, previous) {
  const idOf = (line) => (UNLOCK.exec(line.trim()) || [])[1];
  const known = new Set(next.split('\n').map(idOf));
  const lost = previous.split('\n').filter((line) => idOf(line) && !known.has(idOf(line)));
  return lost.length > 0 ? `${next.replace(/\s*$/, '')}\n${lost.map((line) => line.trim()).join('\n')}\n`.replace(/^\n/, '') : next;
}

function safeUnlocks(file) {
  try {
    return readUnlocks(file);
  } catch {
    return null;
  }
}

// One unlock file as the Watchdog reads it: "<TITLEID>/<id>" -> time, null while it cannot be read.
function readStore(file) {
  const unlocks = safeUnlocks(file);
  return unlocks && new Map([...unlocks].map(([id, { time }]) => [`${titleOf(file)}/${id}`, time]));
}

const titleUnlocks = ({ dataDir, titleId }) => safeUnlocks(titleFile(dataDir, 'unlocked', titleId)) || new Map();
const unlocksOfTitle = (dataDir, titleId) => new Map([...titleUnlocks({ dataDir, titleId })].map(([id, { time }]) => [id, time]));
// Already met when the game opened: Greeny gives no points for these, and no popup is due.
const silentIds = (data) => new Set([...titleUnlocks(data)].filter(([, { verified }]) => !verified).map(([id]) => id));

function tierOf(raw) {
  const named = TIERS[String(raw.tier || '').toLowerCase()];
  if (named) return named;
  const points = /^\d{1,4}$/.test(raw.points || '') ? Number(raw.points) : DEFAULT_POINTS;
  if (points <= 10) return 'bronze';
  return points <= 25 ? 'silver' : 'gold';
}

/**
 * The list Greeny leaves for display, or null when the file holds none.
 * @param {string} file info/<TITLEID>.txt
 * @returns {{ name: string, list: Map<string, object> } | null} the `key = value` lines of each section
 */
function readInfo(file) {
  const list = new Map();
  const header = {};
  let target = header;
  let lines = [];
  try {
    lines = linesOf(file);
  } catch {
    return null;
  }
  for (const line of lines) {
    const section = SECTION.exec(line);
    if (section && !list.has(section[1])) {
      if (list.size >= MAX_ACHIEVEMENTS) break;
      target = {};
      list.set(section[1], target);
    } else if (line.startsWith('[')) {
      target = {};
    } else if (!line.startsWith('#')) {
      const cut = line.indexOf('=');
      if (cut > 0) target[line.slice(0, cut).trim().toLowerCase()] = line.slice(cut + 1).trim().slice(0, MAX_TEXT_LENGTH);
    }
  }
  return list.size > 0 ? { name: header.game || header.name || '', list } : null;
}

const infoOf = ({ dataDir, titleId }) => readInfo(titleFile(dataDir, 'info', titleId));
const tiersOf = (data) => new Map([...((infoOf(data) || {}).list || [])].map(([id, raw]) => [id, tierOf(raw)]));

function progressOf({ dataDir, titleId }) {
  const values = new Map();
  try {
    for (const line of linesOf(titleFile(dataDir, 'progress', titleId))) {
      const match = PROGRESS.exec(line);
      if (match) values.set(match[1], Number(match[2]));
    }
  } catch {
    /* being written: shown at the next read */
  }
  return values;
}

function lastPlayedOf({ dataDir, titleId }) {
  try {
    return validTime((linesOf(titleFile(dataDir, 'played', titleId))[0] || '').slice(0, 15));
  } catch {
    return 0;
  }
}

const appidOf = (titleId) => `${APPID_PREFIX}${String(titleId).toUpperCase()}`;
const copyMtime = (dataDir) => newestMtime(FOLDERS.flatMap((folder) => filesOf(dataDir, folder)));
const stateFiles = (data) => (data && data.dataDir && data.titleId ? FOLDERS.map((folder) => titleFile(data.dataDir, folder, data.titleId)) : []);

function recordOf(dataDir, titleId) {
  return { appid: appidOf(titleId), source: SOURCE, data: { type: TYPE, path: titleFile(dataDir, 'unlocked', titleId), dataDir, titleId } };
}

// `found` added to the library's records, a game on two copies of the card read from the newest.
const mergeNewest = (records, found) => switchCard.mergeNewest(records, found, { type: TYPE, copyMtime });

/**
 * The games of every Greeny folder under `dir`, one record per game that has a list.
 * @param {string} dir
 */
function scan(dir) {
  return findDataDirs(dir).reduce((records, dataDir) => {
    const listed = filesOf(dataDir, 'info').filter((file) => readInfo(file));
    return mergeNewest(records, listed.map((file) => recordOf(dataDir, titleOf(file))));
  }, []);
}

const importedDataDir = (userDataPath) => path.join(importedRoot(userDataPath), 'Greeny');

// ---------------------------------------------------------------- the library's reader

function listEntry(id, raw, spanish, counter) {
  const name = (!spanish && raw['name.en']) || raw.name || raw['name.en'] || id;
  const text = (!spanish && raw['desc.en']) || raw.desc || raw['desc.en'] || '';
  // Greeny publishes how far a counter is but not its goal, which its text states: no bar to draw.
  const description = counter > 0 ? `${text} (${counter})`.trim() : text;
  return { name: id, displayName: name, description, hidden: 0, icon: '', icongray: '', type: TROPHY_TYPES[tierOf(raw)] };
}

async function getGameData(data, lang) {
  const titleId = String(data.titleId).toUpperCase();
  const info = infoOf({ dataDir: data.dataDir, titleId });
  if (!info) throw new Error(`no Greeny list for ${titleId}`);
  const spanish = SPANISH.has(lang);
  const unlocked = titleUnlocks({ dataDir: data.dataDir, titleId });
  const progress = progressOf({ dataDir: data.dataDir, titleId });
  const list = [...info.list].map(([id, raw]) => listEntry(id, raw, spanish, unlocked.has(id) ? 0 : progress.get(id) || 0));
  return {
    name: info.name || titleId,
    appid: appidOf(titleId),
    system: 'switch',
    lastPlayed: lastPlayedOf({ dataDir: data.dataDir, titleId }),
    img: {},
    achievement: { total: list.length, list },
  };
}

async function getAchievements(data) {
  const titleId = String(data.titleId).toUpperCase();
  return [...titleUnlocks({ dataDir: data.dataDir, titleId })].map(([id, { time }]) => ({ id, achieved: true, earned_time: time }));
}

module.exports = {
  TYPE,
  SOURCE,
  DATA_DIR_NAMES,
  FOLDERS,
  MAX_FILE_BYTES,
  KEEPS_KNOWN_UNLOCKS,
  TITLE_FILE,
  findDataDirs,
  copyMtime,
  mergeNewest,
  importedRoot,
  importedDataDir,
  storeFiles,
  isStoreName,
  unlocksDir,
  readStore,
  readUnlocks,
  mergeUnlockText,
  readInfo,
  unlocksOfTitle,
  silentIds,
  tiersOf,
  scan,
  appidOf,
  getGameData,
  getAchievements,
  stateFiles,
};
