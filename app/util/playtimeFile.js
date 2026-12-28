'use strict';

const fs = require('fs');
const path = require('path');
const { sleepSync, writeFileAtomicSync, readStoreSync, quarantineCorruptFile } = require(path.join(__dirname, 'replaceFile.js'));

/*
  Playtime counters where there is no Windows registry: `cfg/playtime.json` in the profile, one
  `{ total, last }` per appid (seconds, unix seconds), the same pair the registry key holds, plus
  `first`, when the first session ever recorded began, and `session`, how long the last one lasted
  (seconds; missing when unknown). Both the app and the Watchdog write it, so
  every change re-reads the file and replaces it whole, under a lock the two share.
*/

const LOCK_RETRY_MS = 5;
// A change takes a few milliseconds: an older lock was left by a process that died.
const LOCK_STALE_MS = 3000;
// How long one holder is waited for, and all of them together: a busy process takes the lock back at
// once. Past the age of a dead one's, so the lock of a slow save is never passed over.
const LOCK_WAIT_MS = LOCK_STALE_MS + 1000;
const LOCK_TOTAL_WAIT_MS = 10000;

// Relative to the user data folder, '/'-separated like the profile backup's rules.
const PLAYTIME_RELATIVE = 'cfg/playtime.json';

function playtimeFile(userData) {
  return path.join(userData, ...PLAYTIME_RELATIVE.split('/'));
}

// Whether this process now holds the lock; false when another one keeps it too long to wait for.
function takeLock(lock) {
  const started = Date.now();
  let holder = null;
  let holderSince = started;
  while (Date.now() - holderSince <= LOCK_WAIT_MS && Date.now() - started <= LOCK_TOTAL_WAIT_MS) {
    try {
      fs.closeSync(fs.openSync(lock, 'wx'));
      return true;
    } catch {
      try {
        const { mtimeMs } = fs.statSync(lock);
        if (Math.abs(Date.now() - mtimeMs) > LOCK_STALE_MS) fs.rmSync(lock, { force: true });
        if (mtimeMs !== holder) holderSince = Date.now();
        holder = mtimeMs;
      } catch {
        // Released meanwhile, so its holder is alive.
        holderSince = Date.now();
      }
      sleepSync(LOCK_RETRY_MS);
    }
  }
  return false;
}

// Two processes changing the file at once would each save what they read, and one change be lost.
// Without the lock the change is still written: playtime matters more than that rare overlap.
function change(file, work) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const lock = `${file}.lock`;
  const held = takeLock(lock);
  try {
    return work();
  } finally {
    if (held) fs.rmSync(lock, { force: true });
  }
}

// ENOENT is an empty store, a damaged file is set aside; any other failure is thrown so a locked
// file is never saved over.
function readAll(file) {
  try {
    const parsed = JSON.parse(readStoreSync(file, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (err) {
    if (err && err.code === 'ENOENT') return {};
    if (err instanceof SyntaxError && quarantineCorruptFile(file)) return {};
    throw err;
  }
}

function counter(value) {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 0xffffffff) : 0;
}

function read(file, appid) {
  const entry = readAll(file)[String(appid)] || {};
  return { total: counter(entry.total), last: counter(entry.last) };
}

// When the first recorded session began: 0 for a game never launched, or played before this was kept.
function readFirst(file, appid) {
  return counter((readAll(file)[String(appid)] || {}).first);
}

// How long the last session lasted: 0 for a game played before this was kept, or reset since.
function readSession(file, appid) {
  return counter((readAll(file)[String(appid)] || {}).session);
}

const withFirst = (first) => (counter(first) ? { first: counter(first) } : {});
const withSession = (session) => (counter(session) ? { session: counter(session) } : {});

// `first` and `session` are not counters to set: what is stored stays, unless the caller gives one.
function store(file, appid, { total, last, first, session }) {
  const all = readAll(file);
  const stored = all[String(appid)] || {};
  const kept = first === undefined ? stored.first : first;
  const length = session === undefined ? stored.session : session;
  const next = { ...all, [String(appid)]: { total: counter(total), last: counter(last), ...withFirst(kept), ...withSession(length) } };
  writeFileAtomicSync(file, JSON.stringify(next, null, 2));
}

const write = (file, appid, entry) => change(file, () => store(file, appid, entry));

// `last`: the last played date the user set for the running session, kept instead of now.
// `session`: how long the running session has lasted so far; 0 leaves the stored one alone.
function addSession(file, appid, seconds, now = Date.now(), last = 0, session = 0) {
  change(file, () => storeSession(file, appid, seconds, now, last, session));
}

function storeSession(file, appid, seconds, now, last, session) {
  const current = read(file, appid);
  const played = Number.isFinite(Number(seconds)) ? Math.max(0, Math.floor(Number(seconds))) : 0;
  const at = Math.floor(now / 1000);
  // Only a game with nothing recorded yet is being launched for the first time.
  const first = current.total === 0 && current.last === 0 && !readFirst(file, appid) ? Math.max(0, at - played) : undefined;
  const total = current.total + played;
  const length = counter(session) ? Math.min(counter(session), counter(total)) : undefined;
  store(file, appid, { total, last: counter(last) || at, first, session: length });
}

// The last played date alone: the total and the first launch stay as stored.
function setLast(file, appid, last) {
  change(file, () => store(file, appid, { total: read(file, appid).total, last }));
}

function list(file) {
  return Object.keys(readAll(file)).map((appid) => ({ appid, ...read(file, appid), ...withFirst(readFirst(file, appid)), ...withSession(readSession(file, appid)) }));
}

// The first launch of two machines is the earlier one; 0 is "not recorded" on that side.
const earlierFirst = (a, b) => (counter(a) && counter(b) ? Math.min(counter(a), counter(b)) : counter(a) || counter(b));

// The last session belongs to the side that played last; on a tie the known one is kept.
const newerSession = (current, row) => {
  if (counter(row.last) > counter(current.last)) return counter(row.session);
  if (counter(row.last) < counter(current.last)) return counter(current.session);
  return counter(current.session) || counter(row.session);
};

// Larger value wins, so a restored backup can never turn a counter back.
function mergeMax(file, rows) {
  change(file, () => storeLargest(file, rows));
  return rows.length;
}

function storeLargest(file, rows) {
  const next = { ...readAll(file) };
  for (const row of rows) {
    const current = next[String(row.appid)] || {};
    next[String(row.appid)] = {
      total: Math.max(counter(current.total), counter(row.total)),
      last: Math.max(counter(current.last), counter(row.last)),
      ...withFirst(earlierFirst(current.first, row.first)),
      ...withSession(newerSession(current, row)),
    };
  }
  writeFileAtomicSync(file, JSON.stringify(next, null, 2));
}

module.exports = { playtimeFile, PLAYTIME_RELATIVE, read, readFirst, readSession, write, addSession, setLast, list, mergeMax, earlierFirst, newerSession };
