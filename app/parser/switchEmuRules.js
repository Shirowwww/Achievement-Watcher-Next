'use strict';

/*
  A TrophyNX list applied to the saves of one game: each save folder is evaluated by TrophyNX's own
  engine, play-time rules by the time the emulators counted, and the best result of every profile
  and emulator wins. Launch, day and screenshot rules need a journal no emulator keeps: they stay
  locked for now. An unlock is kept for good in AW's data folder with the time it was first seen,
  so a deleted save or a changed list never takes it back.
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
 * One game's state from all its saves and its play time: id -> { met, value, target }, and when the
 * newest save file read was written (ms, 0 when none was).
 * @param {object} def a checked list
 * @param {string[]} saveDirs
 * @param {number} playtime seconds
 */
function scoreTitle(def, saveDirs, playtime) {
  const scores = new Map();
  let newest = 0;
  for (const dir of saveDirs) {
    const save = readSave(dir, def);
    newest = Math.max(newest, save.newest);
    for (const [id, result] of evaluateSave(def, save.files)) keepBest(scores, id, result);
  }
  for (const achievement of def.achievements) {
    if (ruleOf(achievement).type === 'playtime_hours') keepBest(scores, achievement.id, playtimeResult(achievement, playtime));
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

// TITLEID -> { id -> unix seconds }; null when the file exists but cannot be read whole (never saved over then).
function readStore() {
  const file = storeFile();
  try {
    if (fs.statSync(file).size > MAX_STORE_BYTES) return null;
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
  } catch (err) {
    return err && err.code === 'ENOENT' ? {} : null;
  }
}

/**
 * The unlocks of one game kept so far: id -> unix seconds.
 * @param {string} titleId
 */
function keptUnlocks(titleId) {
  const own = (readStore() || {})[String(titleId).toUpperCase()];
  const kept = new Map();
  if (own && typeof own === 'object') for (const [id, time] of Object.entries(own)) if (validTime(time)) kept.set(id, time);
  return kept;
}

/**
 * Adds what is met now to the kept unlocks, dated `when`, and answers every kept unlock of the game.
 * The app and the Watchdog both call it: the file is read again right before it is replaced.
 * @param {string} titleId
 * @param {string[]} metIds
 * @param {number} when unix seconds
 */
function keepUnlocks(titleId, metIds, when) {
  const key = String(titleId).toUpperCase();
  const store = readStore();
  const own = { ...(store && store[key]) };
  let changed = false;
  for (const id of metIds) {
    if (validTime(own[id])) continue;
    own[id] = when;
    changed = true;
  }
  if (changed && store) {
    fs.mkdirSync(path.dirname(storeFile()), { recursive: true });
    writeFileAtomicSync(storeFile(), JSON.stringify({ ...store, [key]: own }));
  }
  return new Map(Object.entries(own).filter(([, time]) => validTime(time)));
}

// The games with a kept unlock, so a game whose save is gone stays in the library.
const keptTitles = () => Object.keys(readStore() || {}).filter((titleId) => /^[0-9A-F]{16}$/.test(titleId));

module.exports = {
  listSaveFiles,
  readSave,
  evaluateSave,
  scoreTitle,
  tierOf,
  keptUnlocks,
  keepUnlocks,
  keptTitles,
  storeFile,
  // Tests keep the kept unlocks out of the real data folder.
  _setStoreDir: (dir) => (storeDirOverride = dir || ''),
};
