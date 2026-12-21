'use strict';

/*
  A TrophyNX list applied to the saves of one game: each save folder is evaluated by TrophyNX's own
  engine, play-time rules by the time the emulators counted, launch and day rules by AW's own play
  log (switchEmuPlaylog.js), and the best result of the saves read wins. Screenshot and video rules
  stay locked: no emulator keeps an album per game. An unlock is kept for good in AW's data folder
  with the time it was first seen, under the profile it was earned on, so a deleted save or a
  changed list never takes it back.
*/

const fs = require('fs');
const path = require('path');
const { userDataDir } = require('../util/userDataPath.js');
const { writeFileAtomicSync } = require('../util/replaceFile.js');
const engine = require('./trophynxEngine/engine.js');

const MAX_DEPTH = 4;
const MAX_FILES = 256;
const MAX_FILE_BYTES = 64 * 1024 * 1024;
const MAX_TOTAL_BYTES = 192 * 1024 * 1024;
const MAX_STORE_BYTES = 8 * 1024 * 1024;
const SECONDS_PER_HOUR = 3600;
// Bookkeeping yuzu writes into each save folder: not part of the game's save.
const SKIPPED_FILES = new Set(['.yuzu_save_size']);
const TIERS = ['bronze', 'silver', 'gold', 'platinum'];

let storeDirOverride = '';

// ---------------------------------------------------------------- reading a save

function walkFiles(dir, prefix, depth, out) {
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (out.length >= MAX_FILES) return;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory() && depth < MAX_DEPTH) walkFiles(full, rel, depth + 1, out);
    else if (entry.isFile() && !SKIPPED_FILES.has(entry.name)) out.push({ path: rel, full });
  }
}

/**
 * Every file of one save folder, as paths relative to it ('/'-separated, as the lists name them).
 * @param {string} dir
 * @returns {{ path: string, full: string }[]}
 */
function listSaveFiles(dir) {
  const out = [];
  walkFiles(dir, '', 0, out);
  return out;
}

const wanted = (def, rel) => (def.save_files || []).some((pattern) => engine.pathMatches(pattern, rel));

/**
 * The files of one save the list reads, with their bytes, and when the newest was written.
 * @param {string} dir
 * @param {object} def
 */
function readSave(dir, def) {
  const files = [];
  let total = 0;
  let newest = 0;
  for (const file of listSaveFiles(dir).filter((entry) => wanted(def, entry.path))) {
    try {
      const stat = fs.statSync(file.full);
      if (stat.size > MAX_FILE_BYTES || total + stat.size > MAX_TOTAL_BYTES) continue;
      files.push({ path: file.path, data: fs.readFileSync(file.full) });
      total += stat.size;
      newest = Math.max(newest, stat.mtimeMs);
    } catch {
      /* gone or locked while the game writes it: read next time */
    }
  }
  return { files, newest };
}

// ---------------------------------------------------------------- scoring

const ruleOf = (achievement) => (achievement && achievement.rule) || {};

// The play log's value each launch and day rule reads, as the console's achievements.cpp maps them.
const PLAYLOG_VALUES = {
  launches: 'launches',
  days_played: 'days',
  streak_days: 'longestStreak',
  comeback_days: 'longestGap',
  weekend_days: 'weekendDays',
  weekdays_covered: 'weekdaysCovered',
  span_days: 'spanDays',
};

function counterResult(achievement, value) {
  const target = Number(ruleOf(achievement).target) || 0;
  return { met: target > 0 && value + 1e-9 >= target, value: Math.floor(value), target };
}

function playtimeResult(achievement, seconds) {
  const target = Number(ruleOf(achievement).target) || 0;
  const hours = seconds / SECONDS_PER_HOUR;
  return { met: target > 0 && hours + 1e-9 >= target, value: Math.floor(hours), target };
}

// One save's verdict per achievement id; rules the engine skips are left out.
function evaluateSave(def, files) {
  const out = new Map();
  if (!def.reader || files.length === 0) return out;
  let results = [];
  try {
    results = engine.evaluate(def, files).results || [];
  } catch {
    return out;
  }
  const targets = new Map(def.achievements.map((achievement) => [achievement.id, Number(ruleOf(achievement).target) || 1]));
  for (const result of results) {
    if (!result || result.skip) continue;
    out.set(result.id, { met: result.met === true, value: Number(result.value) || 0, target: Number(result.target) || targets.get(result.id) || 1 });
  }
  return out;
}

function keepBest(scores, id, result) {
  const known = scores.get(id);
  if (!known) scores.set(id, result);
  else scores.set(id, { met: known.met || result.met, value: Math.max(known.value, result.value), target: known.target });
}

/**
 * One game's state from its saves, play time and play log: id -> { met, value, target }, and when
 * the newest save file read was written (ms, 0 when none was).
 * @param {object} def a checked list
 * @param {string[]} saveDirs
 * @param {number} playtime seconds
 * @param {object | null} [playlog] switchEmuPlaylog.statsOf(); launch and day rules stay locked without it
 */
function scoreTitle(def, saveDirs, playtime, playlog = null) {
  const scores = new Map();
  let newest = 0;
  for (const dir of saveDirs) {
    const save = readSave(dir, def);
    newest = Math.max(newest, save.newest);
    for (const [id, result] of evaluateSave(def, save.files)) keepBest(scores, id, result);
  }
  for (const achievement of def.achievements) {
    const type = ruleOf(achievement).type;
    if (type === 'playtime_hours') keepBest(scores, achievement.id, playtimeResult(achievement, playtime));
    else if (playlog && Object.hasOwn(PLAYLOG_VALUES, type)) keepBest(scores, achievement.id, counterResult(achievement, Number(playlog[PLAYLOG_VALUES[type]]) || 0));
  }
  return { scores, newest };
}

// TrophyNX's medal for an achievement: its own tier, else from its points (overlay_data.cpp tierFor).
function tierOf(achievement) {
  if (TIERS.includes(achievement && achievement.tier)) return achievement.tier;
  const points = Number(achievement && achievement.points) || 0;
  return points <= 10 ? 'bronze' : points <= 25 ? 'silver' : points <= 50 ? 'gold' : 'platinum';
}

// ---------------------------------------------------------------- unlocks kept for good

const storeFile = () => path.join(storeDirOverride || path.join(userDataDir(), 'steam_cache', 'switchemu'), 'unlocks.json');
const validTime = (value) => Number.isSafeInteger(value) && value > 0;

// When the newest file of a save folder was written (ms, 0 for none): the profile playing it now.
function newestWrite(dir) {
  let newest = 0;
  for (const file of listSaveFiles(dir)) {
    try {
      newest = Math.max(newest, fs.statSync(file.full).mtimeMs);
    } catch {
      /* gone meanwhile */
    }
  }
  return newest;
}

const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/**
 * A JSON object kept in AW's data folder: {} when the file is not there yet, null when it exists but
 * cannot be read whole or is over the size cap (never saved over then).
 * @param {string} file
 */
function readJsonStore(file) {
  try {
    if (fs.statSync(file).size > MAX_STORE_BYTES) return null;
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    return isPlainObject(raw) ? raw : null;
  } catch (err) {
    return err && err.code === 'ENOENT' ? {} : null;
  }
}

// Replaces the file whole, so the app and the Watchdog never read half of it; refused past the cap.
function writeJsonStore(file, value) {
  const text = JSON.stringify(value);
  if (Buffer.byteLength(text, 'utf8') > MAX_STORE_BYTES) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomicSync(file, text);
  return true;
}

/*
  TITLEID -> { <profile key> -> { id -> unix seconds } }. A number directly under the title is an
  unlock kept before profiles were told apart: it belongs to no profile, so every profile shows it.
*/
const readStore = () => readJsonStore(storeFile());

const legacyOf = (own) => Object.entries(isPlainObject(own) ? own : {}).filter(([, time]) => validTime(time));
const profileUnlocks = (own, key) => Object.entries(isPlainObject(own) && isPlainObject(own[key]) ? own[key] : {}).filter(([, time]) => validTime(time));
const profileKeysOf = (own) => Object.keys(isPlainObject(own) ? own : {}).filter((key) => isPlainObject(own[key]));

// The unlocks the given profiles show (each id at its earliest time); no profile given shows them all.
function unlocksOf(own, keys) {
  const kept = new Map();
  const add = ([id, time]) => kept.set(id, Math.min(kept.get(id) ?? time, time));
  legacyOf(own).forEach(add);
  for (const key of keys.length > 0 ? keys : profileKeysOf(own)) profileUnlocks(own, key).forEach(add);
  return kept;
}

/**
 * The unlocks of one game kept so far for these profiles: id -> unix seconds.
 * @param {string} titleId
 * @param {string[]} [keys] the profiles followed (switchEmu.followedOf); none: every profile
 */
function keptUnlocks(titleId, keys = []) {
  return unlocksOf((readStore() || {})[String(titleId).toUpperCase()], keys);
}

/**
 * Adds what is met now to the kept unlocks of each profile followed, dated `when`, and answers what
 * those profiles show. The app and the Watchdog both call it: the file is read again right before
 * it is replaced.
 * @param {string} titleId
 * @param {string[]} metIds
 * @param {number} when unix seconds
 * @param {string[]} [keys] the profiles followed; with none, nothing new is kept
 */
function keepUnlocks(titleId, metIds, when, keys = []) {
  const title = String(titleId).toUpperCase();
  const store = readStore();
  const own = isPlainObject(store && store[title]) ? { ...store[title] } : {};
  let changed = false;
  for (const key of keys) {
    const list = isPlainObject(own[key]) ? { ...own[key] } : {};
    for (const id of metIds) {
      if (validTime(list[id])) continue;
      list[id] = when;
      changed = true;
    }
    own[key] = list;
  }
  if (changed && store) writeJsonStore(storeFile(), { ...store, [title]: own });
  return unlocksOf(own, keys);
}

// The games with a kept unlock, so a game whose save is gone stays in the library.
const keptTitles = () => Object.keys(readStore() || {}).filter((titleId) => /^[0-9A-F]{16}$/.test(titleId));

module.exports = {
  listSaveFiles,
  newestWrite,
  readSave,
  evaluateSave,
  scoreTitle,
  tierOf,
  keptUnlocks,
  keepUnlocks,
  keptTitles,
  storeFile,
  readJsonStore,
  writeJsonStore,
  PLAYLOG_VALUES,
  // Tests keep the kept unlocks out of the real data folder.
  _setStoreDir: (dir) => (storeDirOverride = dir || ''),
};
