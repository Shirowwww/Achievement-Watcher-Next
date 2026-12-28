'use strict';

/*
  TrophyNX's published achievement lists, from the `builds` branch of github.com/Imp3r1us/TrophyNX:
  lists.json gives a revision and each list's SHA-256 and minimum app version, lists_bundle.json
  holds every list. The app asks lists.json at most once a day, downloads the bundle only when the
  revision moved, keeps the lists that pass the checks below in its data folder and works offline
  from that copy. The Watchdog only reads the copy. No code is ever downloaded: lists are data,
  evaluated by the pinned engine in trophynxEngine/.
*/

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { userDataDir } = require('../util/userDataPath.js');
const { writeFileAtomicSync } = require('../util/replaceFile.js');
const cacheFreshness = require('../util/cacheFreshness.js');
const engine = require('./trophynxEngine/engine.js');

const BASE_URL = 'https://raw.githubusercontent.com/Imp3r1us/TrophyNX/builds/';
const INDEX_URL = `${BASE_URL}lists.json`;
const BUNDLE_URL = `${BASE_URL}lists_bundle.json`;
// The TrophyNX app version the copied engine matches (trophynxEngine/SOURCES.md).
const MIN_APP = '0.40.0';
const CHECK_EVERY_MS = 24 * 60 * 60 * 1000;
// After a failed check the next scans use the copy instead of waiting on the network again.
const RETRY_AFTER_MS = 30 * 60 * 1000;
const TIMEOUT_MS = 20000;
const MAX_INDEX_BYTES = 512 * 1024;
const MAX_BUNDLE_BYTES = 16 * 1024 * 1024;
const MAX_LIST_BYTES = 1024 * 1024;
const MAX_LISTS = 2000;
const MAX_ACHIEVEMENTS = 2000;
const MAX_ID_LENGTH = 256;
const LIST_NAME = /^([0-9A-Fa-f]{16})\.json$/;
// Readers the engine evaluates on its own; '' is a list of play-time and launch rules only.
const SAVE_READERS = new Set(['', 'binary_le', 'gamedata_hash', 'totk_progress', ...engine.TREE_READERS]);
// Saves encrypted with a key from the game's own files, out of reach here.
const KEYED_READERS = new Set(['es3', 'theatrhythm']);

let cacheDirOverride = '';
let lastFailureAt = 0;
let inflight = null;
let memo = null;

const cacheDir = () => cacheDirOverride || path.join(userDataDir(), 'steam_cache', 'switchemu');
const cacheFile = () => path.join(cacheDir(), 'lists.json');
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const sha256 = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const newerThanEngine = (version) => Boolean(version) && engine.versionLess(MIN_APP, String(version));

function badAchievement(entry) {
  return !isObject(entry) || typeof entry.id !== 'string' || !entry.id || entry.id.length > MAX_ID_LENGTH || typeof entry.name !== 'string' || !isObject(entry.rule);
}

/**
 * One list as AW reads it: { def } when it is usable here, { reason } when it is left out.
 * @param {object} def the parsed list
 * @param {string} titleId the title id its file is named after
 */
function checkDefinition(def, titleId) {
  if (!isObject(def)) return { reason: 'not an object' };
  if (String(def.title_id || '').toUpperCase() !== titleId) return { reason: 'title id differs from its file name' };
  if (typeof def.name !== 'string' || !def.name.trim()) return { reason: 'no game name' };
  if (!Array.isArray(def.achievements) || def.achievements.length === 0 || def.achievements.length > MAX_ACHIEVEMENTS) return { reason: 'no achievement list' };
  if (def.achievements.some(badAchievement)) return { reason: 'an achievement without id, name or rule' };
  const reader = typeof def.reader === 'string' ? def.reader : '';
  if (def.key_file || def.decrypt || KEYED_READERS.has(reader)) return { reason: 'encrypted save' };
  if (!SAVE_READERS.has(reader)) return { reason: `reader "${reader}" unknown to this engine` };
  if (newerThanEngine(def.min_app)) return { reason: `needs TrophyNX ${def.min_app}` };
  // The list itself turned scanning off: its offsets gave false unlocks on the console.
  if (def.close_scan === false) return { reason: 'scanning is off in the list' };
  const errors = engine.validate(def);
  if (errors.length > 0) return { reason: String(errors[0]) };
  try {
    engine.evaluate(def, []);
  } catch (err) {
    return { reason: `the engine cannot run it: ${err.message || err}` };
  }
  return { def };
}

// One entry of the bundle, checked against lists.json before it is parsed.
function checkList(name, text, meta) {
  const own = LIST_NAME.exec(String(name));
  if (!own || typeof text !== 'string' || !isObject(meta)) return { reason: 'malformed entry' };
  if (Buffer.byteLength(text, 'utf8') > MAX_LIST_BYTES) return { reason: 'too large' };
  if (sha256(text) !== String(meta.sha256 || '').toLowerCase()) return { reason: 'SHA-256 differs from lists.json' };
  if (newerThanEngine(meta.min_app)) return { reason: `needs TrophyNX ${meta.min_app}` };
  let def;
  try {
    def = JSON.parse(text);
  } catch {
    return { reason: 'not JSON' };
  }
  return checkDefinition(def, own[1].toUpperCase());
}

/**
 * The usable lists of a downloaded index and bundle, by title id, and why the others were left out.
 * @param {object} index lists.json
 * @param {object} bundle lists_bundle.json
 */
function acceptBundle(index, bundle) {
  if (!isObject(index) || !isObject(index.files) || !isObject(bundle) || !isObject(bundle.files)) throw new Error('lists.json or the bundle is malformed');
  if (bundle.rev !== index.rev) throw new Error(`the bundle is revision ${bundle.rev}, lists.json ${index.rev}`);
  const lists = {};
  const skipped = [];
  for (const [name, meta] of Object.entries(index.files).slice(0, MAX_LISTS)) {
    const result = checkList(name, bundle.files[name], meta);
    if (result.def) lists[result.def.title_id.toUpperCase()] = result.def;
    else skipped.push(`${name}: ${result.reason}`);
  }
  return { lists, skipped };
}

// ---------------------------------------------------------------- the copy in the data folder

const EMPTY = Object.freeze({ rev: null, checkedAt: 0, lists: Object.freeze({}) });

// Lists are checked again when read: the copy may come from an older AW with other rules.
function readCacheFile() {
  const file = cacheFile();
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return EMPTY;
  }
  if (memo && memo.file === file && memo.mtimeMs === stat.mtimeMs && memo.size === stat.size) return memo.value;
  let value = EMPTY;
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (isObject(raw) && isObject(raw.lists)) {
      const lists = {};
      for (const [titleId, def] of Object.entries(raw.lists)) if (checkDefinition(def, titleId).def) lists[titleId] = def;
      value = { rev: raw.rev ?? null, checkedAt: Number(raw.checkedAt) || 0, lists };
    }
  } catch (err) {
    // Held by another program: nothing for now, and read again next time.
    if (!(err instanceof SyntaxError)) return EMPTY;
    /* damaged copy: as if none, the next check downloads it again */
  }
  memo = { file, mtimeMs: stat.mtimeMs, size: stat.size, value };
  return value;
}

function writeCache(value) {
  fs.mkdirSync(cacheDir(), { recursive: true });
  writeFileAtomicSync(cacheFile(), JSON.stringify(value));
  memo = null;
  return value;
}

// ---------------------------------------------------------------- download

async function fetchJson(fetchImpl, url, maxBytes) {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res || !res.ok) throw new Error(`${url} answered ${res ? res.status : 'nothing'}`);
  const text = await res.text();
  if (Buffer.byteLength(text, 'utf8') > maxBytes) throw new Error(`${url} is larger than ${maxBytes} bytes`);
  return JSON.parse(text);
}

const defaultFetch = (...args) => require('../util/xboxLiveIcons.js').nodeFetch(...args);

async function refreshOnce({ fetchImpl = defaultFetch, now = Date.now, log = () => {} } = {}) {
  const cached = readCacheFile();
  const hasCopy = cached.rev !== null;
  if (hasCopy && cacheFreshness.isFresh(now() - cached.checkedAt, CHECK_EVERY_MS)) return cached;
  if (now() - lastFailureAt < RETRY_AFTER_MS) return cached;
  try {
    const index = await fetchJson(fetchImpl, INDEX_URL, MAX_INDEX_BYTES);
    if (hasCopy && isObject(index) && index.rev === cached.rev) return writeCache({ ...cached, checkedAt: now() });
    const bundle = await fetchJson(fetchImpl, BUNDLE_URL, MAX_BUNDLE_BYTES);
    const { lists, skipped } = acceptBundle(index, bundle);
    if (skipped.length > 0) log(`[switchemu] ${skipped.length} list(s) left out: ${skipped.join('; ')}`);
    log(`[switchemu] TrophyNX lists revision ${index.rev}: ${Object.keys(lists).length} usable`);
    return writeCache({ rev: index.rev, checkedAt: now(), lists });
  } catch (err) {
    lastFailureAt = now();
    log(`[switchemu] TrophyNX lists not updated (${hasCopy ? `keeping revision ${cached.rev}` : 'no copy yet'}): ${err.message || err}`);
    return cached;
  }
}

/**
 * The lists, refreshed first when the copy is a day old. Never throws: offline, the copy answers.
 * Only the app calls this; the Watchdog reads the copy.
 */
function refresh(options) {
  if (!inflight) inflight = refreshOnce(options).finally(() => (inflight = null));
  return inflight;
}

const allLists = () => readCacheFile().lists;
const listFor = (titleId) => readCacheFile().lists[String(titleId || '').toUpperCase()] || null;

module.exports = {
  INDEX_URL,
  BUNDLE_URL,
  MIN_APP,
  checkDefinition,
  checkList,
  acceptBundle,
  refresh,
  allLists,
  listFor,
  cacheFile,
  // Tests keep the copy out of the real data folder and start each case from a clean slate.
  _setCacheDir: (dir) => {
    cacheDirOverride = dir || '';
    memo = null;
    lastFailureAt = 0;
  },
};
