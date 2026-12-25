'use strict';

const transientStatCodes = new Set(['EACCES', 'EAGAIN', 'EBUSY', 'EINTR', 'EPERM', 'ETXTBSY']);

function fileStamp(fs, file) {
  try {
    const stat = fs.statSync(file);
    return { file, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs, size: stat.size };
  } catch (error) {
    if (error && transientStatCodes.has(error.code)) {
      // A Windows antivirus scan or a short-lived file lock is not the same as a deleted optional
      // file. Keep the last known-good index and force a retry instead of caching an empty result.
      return { file, unavailable: true };
    }
    // A permanent path problem (ENOENT, ENOTDIR, EISDIR, …) must rebuild without this optional
    // file rather than return potentially stale higher-priority data.
    return { file, missing: true };
  }
}

function sameStamp(previous, next) {
  return (
    !!previous &&
    previous.mtimeMs === next.mtimeMs &&
    previous.ctimeMs === next.ctimeMs &&
    previous.size === next.size &&
    previous.missing === next.missing
  );
}

// One file's rows by appid, the first of each kept. `retry`: a failed read of an existing file may only
// be an antivirus or locking race, so it is not cached until the timestamp changes.
function readRows(file, stamp, fs) {
  const byAppid = new Map();
  if (stamp.missing) return { byAppid, retry: false };
  try {
    const list = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const game of Array.isArray(list) ? list : []) {
      if (!game) continue;
      const key = String(game.appid);
      if (!byAppid.has(key)) byAppid.set(key, game);
    }
    return { byAppid, retry: false };
  } catch {
    return { byAppid, retry: true };
  }
}

/*
  A Watchdog save event can arrive many times per second, and the catalogue half of the game index can
  hold 100,000 rows: each file is parsed again only when its own filesystem signature changes.
*/
function createIndexedGameLookup({ getFiles, fs = require('fs') }) {
  const cached = new Map(); // file -> { stamp, byAppid }

  const refresh = () => {
    const files = getFiles();
    for (const file of cached.keys()) if (!files.includes(file)) cached.delete(file);
    for (const file of files) {
      const stamp = fileStamp(fs, file);
      const known = cached.get(file);
      if (stamp.unavailable) {
        // A transient stat failure keeps the last good rows, and the next event retries.
        if (known) known.stamp = undefined;
        continue;
      }
      if (known && sameStamp(known.stamp, stamp)) continue;
      const { byAppid, retry } = readRows(file, stamp, fs);
      cached.set(file, { stamp: retry ? undefined : stamp, byAppid });
    }
    return files;
  };

  const lookup = (appID) => {
    const key = String(appID);
    // Later files win: the user's own index over the catalogue.
    for (const file of refresh().slice().reverse()) {
      const rows = cached.get(file);
      if (rows && rows.byAppid.has(key)) return rows.byAppid.get(key);
    }
    return undefined;
  };
  lookup.some = (predicate) => {
    refresh();
    for (const { byAppid } of cached.values()) for (const game of byAppid.values()) if (predicate(game)) return true;
    return false;
  };
  return lookup;
}

// One lookup per file list for the whole process: each module holding its own copy of a large
// catalogue is what ran the Watchdog out of memory in the middle of an unlock.
const shared = new Map();
function sharedIndexedGameLookup(files) {
  const key = files.join('|');
  let lookup = shared.get(key);
  if (!lookup) {
    lookup = createIndexedGameLookup({ getFiles: () => files });
    shared.set(key, lookup);
  }
  return lookup;
}

module.exports = { createIndexedGameLookup, sharedIndexedGameLookup };
