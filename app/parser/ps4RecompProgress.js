'use strict';

/*
  The unlock records a PS4 port keeps besides its unlock logs: <user>/trophy/<NP id>/progress_user<N>.txt
  ("<TAG>-TROPHIES 1" snapshots), <user>/trophies/<title id>-user<N>.bin and <user>/trophies.dat (16
  bytes, one bit per trophy, no dates), <user>/trophies.json, and the dated session logs a launcher
  keeps, and the sealed <user>/trophies/<title id>/<NP id>/user-<N>/unlocks.txt of The Order: 1886.
  Every profile found is merged. Synchronous and dependency-free: the Watchdog loads this file
  through sharedAppModule.
*/

const fs = require('fs');
const path = require('path');
const formats = require(path.join(__dirname, 'ps4RecompTrophies.js'));

// saulob's ports share one store, each tagged with its game: DCP-, OSL- (Odin Sphere), TSR- (13 Sentinels).
const SNAPSHOT_HEADER = /^[A-Z0-9]{2,8}-TROPHIES 1$/;
const SNAPSHOT_FILE = /^progress_user\d{1,3}\.txt$/i;
const SNAPSHOT_ROW = /^unlocked (\d{1,4}) (\d{1,13})$/;
/*
  The Order: 1886 (src/runtime_trophies.c), one file per edition of the game: "ORDER1886-TROPHIES 1 <title id> <NP id> 1",
  "<id> <unix time>" rows, then "END <rows> <FNV-1a 64 of all before it>".
*/
const SEALED_FILE = 'unlocks.txt';
const SEALED_USER = /^user-\d{1,10}$/i;
const SEALED_TITLE = /^CUSA\d{5}$/i;
const SEALED_HEADER = /^[A-Z0-9]{2,16}-TROPHIES 1 (CUSA\d{5}) (NPWR\d{5}_\d{2}) \d{1,4}$/;
const SEALED_ROW = /^(\d{1,4}) (\d{1,19})$/;
const SEALED_END = /^END (\d{1,4}) ([0-9a-f]{1,16})$/i;
const FLAG_FILE = /^(CUSA\d{5})-user\d{1,3}\.bin$/i;
const FLAG_BYTES = 16;
const FLAGS_DAT = 'trophies.dat';
const TROPHIES_JSON = 'trophies.json';
// GOW3rehooked's trophy ids, and the two records it merges in when trophies.txt was locked (np_trophy.cpp).
const ID_LIST = 'trophies.txt';
const ID_LIST_PENDING = 'trophies.pending';
const ID_LIST_JOURNAL = 'trophies.pending.d';
const ID_TOKEN = /^\d{1,4}$/;
const JOURNAL_ENTRY = /^(?:0|[1-9]\d?)$/;
const MAX_PROGRESS_BYTES = 256 * 1024;
const MAX_LISTED = 512;
const MAX_TROPHY_ID = 9999;
const MAX_UNIX_S = 4102444800;
const DEFAULT_SESSION_LOGS = 8;
const SESSION_LOG = /^(?:last_run|game|(?:launcher-)?run[-_].+|[\w.-]*\d{4}[-_]?\d{2}[-_]?\d{2}[-_][\w.-]+)\.log$/i;
const SESSION_FOLDER = /^\d{4}[-_]\d{2}[-_]\d{2}[-_][\w.-]+$/;
const SERVER_LOG = /^server[-_]/i;
const LOG_NAMES = /^(?:trophies\.log|last_run\.log|unlocked\.txt|trophy\d{2}\.txt|trophies\.dat|trophies\.json|trophies\.txt|trophies\.pending|unlocks\.bin|unlocks\.txt|.+\.log)$/i;

function listing(dir) {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .slice(0, MAX_LISTED)
      .filter((entry) => !entry.isSymbolicLink());
  } catch {
    return [];
  }
}

function unixSeconds(raw) {
  let value = Number(raw);
  if (value > MAX_UNIX_S * 10) value = Math.floor(value / 1000);
  return Number.isFinite(value) && value > 0 && value < MAX_UNIX_S ? Math.floor(value) : 0;
}

// { valid, unlocks }: a snapshot of another NP id, or with no header, is not one.
function parseSnapshot(text, npcommid) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/);
  const named = /^npcommid (NPWR\d{5}_\d{2})$/.exec(lines[1] || '');
  if (!SNAPSHOT_HEADER.test(lines[0]) || !named || (npcommid && named[1] !== npcommid)) return { valid: false, unlocks: [] };
  const unlocks = [];
  for (const line of lines.slice(2)) {
    const row = SNAPSHOT_ROW.exec(line.trim());
    if (row) unlocks.push({ id: String(Number(row[1])), time: unixSeconds(row[2]) });
  }
  return { valid: true, unlocks };
}

function fnv1a64(bytes) {
  let hash = 0xcbf29ce484222325n;
  for (const byte of bytes) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  return hash;
}

// { valid, unlocks }, `unlocks` null when the seal does not match: cut short, or damaged.
function parseSealed(buffer, npcommid) {
  const end = buffer.lastIndexOf('END ');
  const lines = buffer.subarray(0, Math.max(end, 0)).toString('latin1').split('\n');
  const named = SEALED_HEADER.exec(lines[0]);
  if (end >= 0 && (!named || (npcommid && named[2] !== npcommid))) return { valid: false, unlocks: [] };
  const seal = SEALED_END.exec(end < 0 ? '' : buffer.subarray(end).toString('latin1').trimEnd());
  const rows = lines.slice(1, -1).map((line) => SEALED_ROW.exec(line));
  const whole = seal && rows.every(Boolean) && Number(seal[1]) === rows.length && BigInt(`0x${seal[2]}`) === fnv1a64(buffer.subarray(0, end));
  return { valid: true, unlocks: whole ? rows.map((row) => ({ id: String(Number(row[1])), time: unixSeconds(row[2]) })) : null };
}

// Trophy id N is bit N % 32 of the little-endian word N / 32; null for any other size.
function parseFlags(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length !== FLAG_BYTES) return null;
  const unlocks = [];
  for (let id = 0; id < FLAG_BYTES * 8; id++) {
    if (buffer.readUInt32LE(Math.floor(id / 32) * 4) & (1 << id % 32)) unlocks.push({ id: String(id), time: 0 });
  }
  return unlocks;
}

// {"version": 1, "unlocked": [{"id": 3, "unix": 1792512020}]}; null when it is not that.
function parseTrophiesJson(text) {
  let parsed;
  try {
    parsed = JSON.parse(String(text || '').replace(/^\uFEFF/, ''));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.unlocked)) return null;
  return parsed.unlocked
    .filter((entry) => entry && Number.isInteger(entry.id) && entry.id >= 0 && entry.id <= MAX_TROPHY_ID)
    .map((entry) => ({ id: String(entry.id), time: unixSeconds(entry.unix) }));
}

// Whitespace-separated decimal ids; the port itself skips any other token.
function parseIdList(text) {
  return String(text || '')
    .split(/\s+/)
    .filter((token) => ID_TOKEN.test(token))
    .map((token) => ({ id: String(Number(token)), time: 0 }));
}

// trophies.txt, trophies.pending and trophies.pending.d/<id>, all in the same id-list format.
function idListFiles(dir) {
  const journal = path.join(dir, ID_LIST_JOURNAL);
  const entries = listing(journal).filter((entry) => entry.isFile() && JOURNAL_ENTRY.test(entry.name));
  return [path.join(dir, ID_LIST), path.join(dir, ID_LIST_PENDING), ...entries.map((entry) => path.join(journal, entry.name))];
}

// The flag files of the game's title; a port naming its file after one region only is still read.
function flagFiles(dir, titleId) {
  const files = listing(dir).filter((entry) => entry.isFile() && FLAG_FILE.test(entry.name));
  const own = files.filter((entry) => titleId && entry.name.toUpperCase().startsWith(`${titleId}-`));
  const titles = new Set(files.map((entry) => FLAG_FILE.exec(entry.name)[1].toUpperCase()));
  let chosen = [];
  if (own.length > 0) chosen = own;
  else if (!titleId || titles.size === 1) chosen = files;
  return chosen.map((entry) => path.join(dir, entry.name));
}

const folders = (dir, pattern) => listing(dir).filter((entry) => entry.isDirectory() && pattern.test(entry.name)).map((entry) => path.join(dir, entry.name));

// Every edition's file of the same trophy list; without its NP id, those of the game's own title.
function sealedFiles(dir, titleId, npcommid) {
  return folders(dir, SEALED_TITLE)
    .filter((title) => npcommid || path.basename(title).toUpperCase() === titleId)
    .flatMap((title) => folders(title, /^NPWR\d{5}_\d{2}$/))
    .filter((list) => !npcommid || path.basename(list) === npcommid)
    .flatMap((list) => folders(list, SEALED_USER))
    .map((user) => path.join(user, SEALED_FILE));
}

// [{ file, kind }] for one record: info.progressDirs are the user folders it may write in.
function progressFiles(info) {
  const found = [];
  const npcommid = /^NPWR\d{5}_\d{2}$/.test(String(info.npcommid || '')) ? info.npcommid : '';
  for (const dir of Array.isArray(info.progressDirs) ? info.progressDirs : []) {
    if (!dir) continue;
    if (npcommid) {
      const snapshots = path.join(dir, 'trophy', npcommid);
      for (const entry of listing(snapshots)) if (entry.isFile() && SNAPSHOT_FILE.test(entry.name)) found.push({ file: path.join(snapshots, entry.name), kind: 'snapshot' });
    }
    for (const file of flagFiles(path.join(dir, 'trophies'), info.titleId)) found.push({ file, kind: 'flags' });
    for (const file of sealedFiles(path.join(dir, 'trophies'), info.titleId, npcommid)) found.push({ file, kind: 'sealed' });
    found.push({ file: path.join(dir, FLAGS_DAT), kind: 'flags' }, { file: path.join(dir, TROPHIES_JSON), kind: 'json' });
    if (info.idLists) for (const file of idListFiles(dir)) found.push({ file, kind: 'ids' });
  }
  return found;
}

function exists(file) {
  try {
    return fs.lstatSync(file).isFile();
  } catch {
    return false;
  }
}

// { unlocks, unstable, rejected }: a file caught mid-write is unstable, one of another game rejected.
function readSource(source, npcommid) {
  if (!exists(source.file)) return { unlocks: [], unstable: false, rejected: false };
  const body = formats.readBounded(source.file, MAX_PROGRESS_BYTES);
  if (!body) return { unlocks: [], unstable: false, rejected: true };
  if (source.kind === 'flags') {
    const unlocks = parseFlags(body);
    return { unlocks: unlocks || [], unstable: !unlocks, rejected: false };
  }
  // Replaced whole by a rename, so never caught half written.
  if (source.kind === 'ids') return { unlocks: parseIdList(body.toString('utf8')), unstable: false, rejected: false };
  if (source.kind === 'json') {
    const unlocks = parseTrophiesJson(body.toString('utf8'));
    return { unlocks: unlocks || [], unstable: !unlocks, rejected: false };
  }
  if (source.kind === 'sealed') {
    const { valid, unlocks } = parseSealed(body, npcommid);
    return { unlocks: unlocks || [], unstable: !unlocks, rejected: !valid };
  }
  const read = parseSnapshot(body.toString('utf8'), npcommid);
  return { unlocks: read.unlocks, unstable: false, rejected: !read.valid };
}

// Several lists as one: earned anywhere, at the earliest known time (0 = unknown).
function mergeInto(unlocked, unlocks) {
  for (const { id, time } of unlocks) {
    const previous = unlocked.get(id);
    if (previous === undefined || (time > 0 && (previous === 0 || time < previous))) unlocked.set(id, time);
  }
  return unlocked;
}

/*
  `stateTime` is when the newest trophies.dat was written (ms, 0 without one): the record a launcher
  shows and resets (SpartanPort), so what it does not hold by then is locked. Other records can
  lag the logs (UFC 3's trophies.json) and give no time.
*/
function readProgress(info) {
  const record = info && typeof info === 'object' ? info : {};
  const unlocked = new Map();
  const rejected = [];
  let unstable = false;
  let stateTime = 0;
  for (const source of progressFiles(record)) {
    const read = readSource(source, record.npcommid);
    if (read.unstable) unstable = true;
    if (read.rejected) rejected.push(source.file);
    else if (path.basename(source.file) === FLAGS_DAT && exists(source.file)) stateTime = Math.max(stateTime, modified(source.file));
    mergeInto(unlocked, read.unlocks);
  }
  return { unlocked, unstable, rejected, stateTime };
}

function modified(file) {
  try {
    return fs.statSync(file).mtimeMs;
  } catch {
    return 0;
  }
}

/*
  The newest session logs in info.sessionDirs: dated logs, and game.log in dated folders. An entry
  { dir, anyLog } is a folder of logs only (PORTHEON's data/logs), whose names are not documented.
*/
function sessionLogs(info, limit = DEFAULT_SESSION_LOGS) {
  const found = [];
  for (const item of Array.isArray(info.sessionDirs) ? info.sessionDirs : []) {
    const dir = typeof item === 'string' ? item : item && typeof item.dir === 'string' ? item.dir : '';
    const named = item && item.anyLog ? /\.log$/i : SESSION_LOG;
    for (const entry of dir ? listing(dir) : []) {
      if (entry.isFile() && named.test(entry.name) && !SERVER_LOG.test(entry.name)) found.push(path.join(dir, entry.name));
      if (entry.isDirectory() && SESSION_FOLDER.test(entry.name)) found.push(path.join(dir, entry.name, 'game.log'));
    }
  }
  return found
    .map((file) => ({ file, time: modified(file) }))
    .filter((entry) => entry.time > 0)
    .sort((a, b) => b.time - a.time || a.file.localeCompare(b.file))
    .slice(0, limit)
    .map((entry) => entry.file);
}

function isProgressName(name) {
  const base = path.basename(String(name || ''));
  return LOG_NAMES.test(base) || SNAPSHOT_FILE.test(base) || FLAG_FILE.test(base);
}

module.exports = { ID_LIST, parseSnapshot, parseSealed, parseFlags, parseTrophiesJson, parseIdList, readProgress, sessionLogs, isProgressName, mergeInto, modified };
