'use strict';

/*
  Tells the new-install poll when a folder the last scan read gained, lost or renamed an entry, so
  a new game shows up in seconds and the poll skips its sweep while nothing moves (#244). A watch
  can miss events (network share, full buffer): any failure makes it untrusted, never quiet.
*/

const fs = require('fs');
const path = require('path');

const DEFAULT_SETTLE_MS = 15 * 1000;
const DEFAULT_MAX_WAIT_MS = 2 * 60 * 1000;
// Linux has no recursive watch of its own: one inotify watch per folder, and a library this large
// would eat the user's watch limit, so it keeps the plain sweep instead.
const MAX_SINGLE_WATCHES = 4000;

const recursiveWatchPlatform = (platform) => platform === 'win32' || platform === 'darwin';

// libuv on Windows compares each event's long path with the watched folder's spelling and aborts
// the whole process when they differ (an 8.3 short name, a junction): watch the canonical one.
function canonicalDir(dir) {
  try {
    return fs.realpathSync.native(dir);
  } catch {
    return dir;
  }
}

/*
  Which folders to open, and how. Where watches are recursive, a walked tree is watched once from
  its topmost folder; a drive root or a folder with nothing walked below it only for its own names,
  which is all the fingerprint holds for it. Elsewhere, every folder on its own.
*/
function watchPlan(dirs, platform = process.platform) {
  const unique = [];
  const seen = new Set();
  const p = platform === 'win32' ? path.win32 : path.posix;
  const keyOf = (dir) => (platform === 'win32' ? p.resolve(dir).toLowerCase() : p.resolve(dir));
  for (const dir of dirs || []) {
    if (typeof dir !== 'string' || !dir) continue;
    const key = keyOf(dir);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({ dir, key });
  }
  if (!recursiveWatchPlatform(platform)) {
    return unique.length > MAX_SINGLE_WATCHES ? [] : unique.map(({ dir }) => ({ dir, recursive: false }));
  }
  const isFilesystemRoot = (key) => p.parse(key).root === key;
  // Shortest first, so a folder's ancestors are always placed before it.
  const byDepth = unique.slice().sort((a, b) => a.key.length - b.key.length);
  const tops = new Map();
  const plan = [];
  for (const entry of byDepth) {
    const top = { dir: entry.dir, key: entry.key, recursive: false };
    if (isFilesystemRoot(entry.key)) {
      plan.push(top);
      continue;
    }
    let covering = null;
    for (let parent = p.dirname(entry.key); !covering && parent !== p.dirname(parent); parent = p.dirname(parent)) {
      covering = tops.get(parent) || null;
    }
    if (covering) {
      covering.recursive = true;
      continue;
    }
    tops.set(entry.key, top);
    plan.push(top);
  }
  return plan.sort((a, b) => (a.key < b.key ? -1 : 1)).map(({ dir, recursive }) => ({ dir, recursive }));
}

function createFolderWatch({
  dirs,
  onChange,
  platform = process.platform,
  watch = fs.watch,
  settleMs = DEFAULT_SETTLE_MS,
  maxWaitMs = DEFAULT_MAX_WAIT_MS,
  ignores = () => false,
  log = () => {},
}) {
  const plan = watchPlan(dirs, platform);
  const watchers = [];
  let trusted = plan.length > 0;
  let moved = false;
  let timer = null;
  let firstEventAt = 0;

  const fire = () => {
    timer = null;
    firstEventAt = 0;
    try {
      onChange();
    } catch (err) {
      log(`[folder-watch] the change handler failed: ${err.message || err}`);
    }
  };
  // Waits for the folders to settle, so an install of thousands of files is one call, never more
  // than maxWaitMs after its first event.
  const onEvent = (dir, eventType, filename) => {
    if (eventType !== 'rename') return;
    if (filename && ignores(path.dirname(path.join(dir, String(filename))))) return;
    moved = true;
    const now = Date.now();
    if (!firstEventAt) firstEventAt = now;
    clearTimeout(timer);
    timer = setTimeout(fire, Math.max(0, Math.min(settleMs, firstEventAt + maxWaitMs - now)));
    if (timer.unref) timer.unref();
  };

  for (const { dir, recursive } of plan) {
    // One failure makes the whole watch untrusted: opening the rest (thousands on Linux, where the
    // likely cause is the inotify limit) would only log the same failure for each.
    if (!trusted) break;
    try {
      const watcher = watch(canonicalDir(dir), { recursive, persistent: false }, (eventType, filename) => onEvent(dir, eventType, filename));
      watcher.on('error', (err) => {
        trusted = false;
        log(`[folder-watch] stopped watching ${dir}: ${err.message || err}`);
        try {
          watcher.close();
        } catch {}
      });
      watchers.push(watcher);
    } catch (err) {
      trusted = false;
      log(`[folder-watch] cannot watch ${dir}: ${err.message || err}`);
    }
  }

  return {
    watched: watchers.length,
    // True while every planned folder is watched and none gained or lost an entry since the last sweep.
    isQuiet: () => trusted && !moved,
    markSwept: () => {
      moved = false;
    },
    close() {
      clearTimeout(timer);
      trusted = false;
      for (const watcher of watchers.splice(0)) {
        try {
          watcher.close();
        } catch {}
      }
    },
  };
}

module.exports = { watchPlan, createFolderWatch, MAX_SINGLE_WATCHES };
