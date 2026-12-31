'use strict';

/*
  "Remember seen unlocks": the unlocks of a game go to the Watchdog cache under its id, so the
  Watchdog cache source still draws it once its files are gone. A list that lives only in those files
  (recomps, console emulators, namespaced ids) goes to the schema cache; a numeric id is Steam's,
  whose list is downloaded again. The index lists every game AW showed with unlocks: only those come
  back, never an older cache entry.
*/

const fs = require('fs');
const path = require('path');
const { writeFileAtomicSync } = require(path.join(__dirname, '..', 'util', 'replaceFile.js'));
const watchdog = require(path.join(__dirname, 'watchdog.js'));

const STEAM_ID = /^[0-9]+$/;
const SAFE_ID = watchdog.BASELINE_ID;
const LANGUAGE = /^[a-z]+$/;
const FALLBACK_LANGUAGE = 'english';
const GAME_FIELDS = ['name', 'appid', 'system', 'console', 'artTitles', 'img'];
const UNLOCK_STATE = new Set(['Achieved', 'UnlockTime', 'CurProgress']);
const INDEX_FILE = 'remembered.json';

const isRememberable = (appid) => SAFE_ID.test(String(appid)) && !STEAM_ID.test(String(appid));

function schemaFile(userDataPath, lang, appid) {
  return path.join(userDataPath, 'steam_cache', 'schema', lang, `${appid}.db`);
}

const isUnlocked = (entry) => entry && (entry.Achieved === true || entry.Achieved == 1);

// Rewrites only a file whose text changed: one read per game and scan, no write in the usual case.
function writeIfChanged(file, text) {
  try {
    if (fs.readFileSync(file, 'utf8') === text) return false;
  } catch {
    /* not written yet */
  }
  writeFileAtomicSync(file, text);
  return true;
}

function schemaOf(game, appid) {
  const schema = {};
  for (const field of GAME_FIELDS) if (game[field] !== undefined) schema[field] = game[field];
  const list = game.achievement.list.map((entry) => Object.fromEntries(Object.entries(entry).filter(([key]) => !UNLOCK_STATE.has(key))));
  return { ...schema, appid, achievement: { total: list.length, list } };
}

function baselineOf(list) {
  return list.filter(isUnlocked).map((entry) => ({
    name: String(entry.name),
    Achieved: true,
    UnlockTime: Number(entry.UnlockTime) || 0,
    CurProgress: Number(entry.CurProgress) || 0,
    MaxProgress: Number(entry.MaxProgress) || 0,
  }));
}

/*
  Keeps a game read from its own files, when it has at least one unlock. The baseline mirrors what
  the source holds now, so a relock or a reset done in AW is remembered as well. `tracked`: the
  Watchdog keeps that game's baseline itself, so the unlocks go to a file beside it (watchdog.js).
*/
function remember({ userDataPath, lang, appid, game, tracked = false }) {
  const id = String(appid);
  const list = game && game.achievement && Array.isArray(game.achievement.list) ? game.achievement.list : [];
  const ownList = isRememberable(id);
  if (!userDataPath || !LANGUAGE.test(String(lang)) || !(ownList || (tracked && SAFE_ID.test(id)))) return false;
  const baseline = baselineOf(list);
  if (baseline.length === 0) return false;
  const wroteSchema = ownList && writeIfChanged(schemaFile(userDataPath, lang, id), JSON.stringify(schemaOf(game, id)));
  const file = tracked ? watchdog.seenFile(userDataPath, id) : watchdog.baselineFile(userDataPath, id);
  const wroteBaseline = writeIfChanged(file, JSON.stringify(baseline));
  return wroteSchema || wroteBaseline;
}

function readJson(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return parsed && typeof parsed === 'object' && parsed.achievement && Array.isArray(parsed.achievement.list) ? parsed : null;
  } catch {
    return null;
  }
}

// The remembered list in the player's language, else in English; undefined when none was kept.
function readSchema({ userDataPath, lang, appid }) {
  const id = String(appid);
  if (!userDataPath || !isRememberable(id)) return undefined;
  const languages = [lang, FALLBACK_LANGUAGE].filter((language, index, all) => LANGUAGE.test(String(language)) && all.indexOf(language) === index);
  for (const language of languages) {
    const schema = readJson(schemaFile(userDataPath, language, id));
    if (schema) return schema;
  }
  return undefined;
}

const indexFile = (userDataPath) => path.join(watchdog.baselineDir(userDataPath), INDEX_FILE);
// The last index read per data folder, re-read when the file changes (another process, a cache clear).
const indexCache = new Map();

// null when the index is there but could not be read.
function readIndex(userDataPath) {
  const file = indexFile(userDataPath);
  let stamp = 0;
  try {
    stamp = fs.statSync(file).mtimeMs;
  } catch (err) {
    return err.code === 'ENOENT' ? new Set() : null;
  }
  const cached = indexCache.get(file);
  if (cached && cached.stamp === stamp) return cached.ids;
  let ids = new Set();
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(parsed)) ids = new Set(parsed.map(String).filter((id) => SAFE_ID.test(id)));
  } catch (err) {
    if (!(err instanceof SyntaxError)) return null;
    /* damaged: rebuilt by the next games shown */
  }
  indexCache.set(file, { stamp, ids });
  return ids;
}

// Ids not in the index yet, per data folder: one write per new game took half of a first scan.
const unwritten = new Map();
let scans = 0;

const isUnwritten = (userDataPath, id) => Boolean(unwritten.get(userDataPath)?.has(id));

// An index that cannot be read or written keeps its new ids for the next write.
function writeIndex(userDataPath) {
  const known = readIndex(userDataPath);
  if (!known) return;
  const ids = new Set([...known, ...unwritten.get(userDataPath)]);
  writeFileAtomicSync(indexFile(userDataPath), JSON.stringify([...ids]));
  unwritten.delete(userDataPath);
}

// Notes that AW showed this game with unlocks. True when the id was new.
function record(userDataPath, appid) {
  const id = String(appid);
  if (!userDataPath || !SAFE_ID.test(id) || isUnwritten(userDataPath, id)) return false;
  const known = readIndex(userDataPath);
  if (!known || known.has(id)) return false;
  if (!unwritten.has(userDataPath)) unwritten.set(userDataPath, new Set());
  unwritten.get(userDataPath).add(id);
  if (scans === 0) writeIndex(userDataPath);
  return true;
}

// Runs a scan, then writes the games it noted at once, also when it fails half way.
async function writeTogether(scan, onError = () => {}) {
  scans += 1;
  try {
    return await scan();
  } finally {
    scans -= 1;
    for (const userDataPath of scans === 0 ? [...unwritten.keys()] : []) {
      try {
        writeIndex(userDataPath);
      } catch (err) {
        onError(err);
      }
    }
  }
}

function isRecorded(userDataPath, appid) {
  const id = String(appid);
  return Boolean(userDataPath) && (isUnwritten(userDataPath, id) || Boolean(readIndex(userDataPath)?.has(id)));
}

// The ids whose kept list nothing can download again: every recorded game but Steam's. Null when the
// index could not be read.
function keptIds(userDataPath) {
  const ids = readIndex(userDataPath);
  return ids && [...new Set([...ids, ...(unwritten.get(userDataPath) || [])])].filter(isRememberable);
}

module.exports = { isRememberable, remember, readSchema, schemaFile, record, writeTogether, isRecorded, indexFile, keptIds };
