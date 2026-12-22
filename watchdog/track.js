'use strict';

const { sharedAppModulePath } = require('./util/sharedAppModule.js');
const path = require('path');
const fs = require(sharedAppModulePath('util/fsAsync.js'));
const { writeFileAtomicSync } = require(sharedAppModulePath('util/replaceFile.js'));
const { baselineDir, baselineName } = require(sharedAppModulePath('parser/watchdog.js'));

let cacheDir = baselineDir(require('./util/userData.js').userDataDir());

// Keep an in-memory baseline when disk persistence fails.
const memoryCache = new Map();

// Serialize writes per appid.
const writeQueues = new Map();

function cacheKey(appID) {
  return String(appID);
}

function cacheFilePath(appID) {
  return path.join(cacheDir, baselineName(cacheKey(appID)));
}

// Test hook for an isolated cache.
module.exports.setCacheDir = (dir) => {
  cacheDir = dir;
  memoryCache.clear();
  writeQueues.clear();
};

// The app deletes the .db on reset, but this process's memoryCache keeps the old baseline until
// forget() clears it too - otherwise the re-earned achievement diffs as "already unlocked" until
// the monitor restarts. `keepFile`: a restore just put the .db back, so only the memory copy goes.
module.exports.forget = async (appID, { keepFile = false } = {}) => {
  const key = cacheKey(appID);
  memoryCache.delete(key);
  // Let an in-flight save finish first, or it would write the baseline straight back.
  const pending = writeQueues.get(key);
  if (pending) await pending.catch(() => {});
  if (!keepFile) await fs.unlink(cacheFilePath(key)).catch(() => {});
};

/*
  The app relocked some achievements of a game. Unlike forget(), the rest of the baseline stays, so
  only the relocked ones notify when earned again; an empty baseline would re-announce old unlocks.
*/
module.exports.relock = async (appID, names) => {
  const key = cacheKey(appID);
  const pending = writeQueues.get(key);
  if (pending) await pending.catch(() => {});
  const wanted = new Set((Array.isArray(names) ? names : []).map((name) => String(name).toUpperCase()));
  let relocked = 0;
  const next = (await module.exports.load(key)).map((entry) => {
    if (!entry || !wanted.has(String(entry.name ?? '').toUpperCase())) return entry;
    relocked += 1;
    return { ...entry, Achieved: false, UnlockTime: 0, CurProgress: 0 };
  });
  if (relocked > 0) await module.exports.save(key, next);
  return relocked;
};

module.exports.load = async (appID) => {
  const key = cacheKey(appID);
  if (memoryCache.has(key)) return snapshotOf(memoryCache.get(key));

  try {
    const parsed = JSON.parse(await fs.readFile(cacheFilePath(key), 'utf8'));
    const normalized = Array.isArray(parsed) ? parsed : [];
    memoryCache.set(key, normalized);
    return snapshotOf(normalized);
  } catch {
    return [];
  }
};

module.exports.save = async (appID, achievements) => {
  if (!Array.isArray(achievements)) {
    throw new TypeError('track.save requires an achievements array');
  }
  // Snapshot before storing so callers cannot mutate the baseline.
  const key = cacheKey(appID);
  const normalized = snapshotOf(achievements);
  memoryCache.set(key, normalized);

  const filePath = cacheFilePath(key);
  const previous = writeQueues.get(key) || Promise.resolve();
  const pending = previous.then(() => persist(filePath, normalized));
  // Keep later saves serializable after a failure.
  const tracked = pending.catch(() => {});
  writeQueues.set(key, tracked);
  tracked.finally(() => {
    if (writeQueues.get(key) === tracked) writeQueues.delete(key);
  });
  await pending;
};

function snapshotOf(entries) {
  return entries.map((entry) => ({ ...entry }));
}

// A crash can never leave a half-written baseline behind; the app reads these files too.
function persist(filePath, achievements) {
  writeFileAtomicSync(filePath, JSON.stringify(achievements));
}
