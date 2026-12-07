'use strict';

// Size-capped LRU purge for the per-appid icon cache (steam_cache/icon/<appid>/), which otherwise
// grows without bound. The selector is a pure function (unit-tested); the runner does the disk I/O.

const fs = require('fs');
const path = require('path');

// Folders sized at once: enough to keep a cold disk busy, few enough to leave it to the window.
const SCAN_CONCURRENCY = 4;

// Given folders [{ dir, size, atimeMs }] and a byte cap, return the dirs to delete - oldest access
// first - until the running total is at or below the cap. Returns [] when already under the cap.
function selectStaleIconFolders(folders, capBytes) {
  let total = folders.reduce((s, f) => s + f.size, 0);
  if (total <= capBytes) return [];
  const oldestFirst = [...folders].sort((a, b) => a.atimeMs - b.atimeMs);
  const toDelete = [];
  for (const f of oldestFirst) {
    if (total <= capBytes) break;
    toDelete.push(f.dir);
    total -= f.size;
  }
  return toDelete;
}

// Sum of file sizes directly under (and nested below) a folder. Tolerant of races/permission errors.
async function folderSize(dir) {
  let entries;
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  let total = 0;
  for (const e of entries) {
    const p = path.join(dir, e.name);
    try {
      if (e.isDirectory()) total += await folderSize(p);
      else total += (await fs.promises.stat(p)).size;
    } catch {
      /* skip unreadable entry */
    }
  }
  return total;
}

async function iconFolder(dir) {
  let st;
  try {
    st = await fs.promises.stat(dir);
  } catch {
    return null;
  }
  // Windows commonly disables last-access-time updates (NtfsDisableLastAccessUpdate), and then
  // atime tracks mtime: the eviction order degrades to "oldest write", which is still a sane
  // ordering for an artwork cache but is not the LRU the name promises.
  return { dir, size: await folderSize(dir), atimeMs: st.atimeMs || st.mtimeMs || 0 };
}

// The appid folders in directory order, or null when `shouldStop()` said so part way.
async function scanIconFolders(root, shouldStop) {
  let entries;
  try {
    entries = await fs.promises.readdir(root, { withFileTypes: true });
  } catch {
    return [];
  }
  const dirs = entries.filter((e) => e.isDirectory()).map((e) => path.join(root, e.name));
  const found = Array.from({ length: dirs.length });
  let next = 0;
  let stopped = false;
  const worker = async () => {
    while (next < dirs.length && !stopped) {
      if (shouldStop()) {
        stopped = true;
        return;
      }
      const index = next;
      next += 1;
      found[index] = await iconFolder(dirs[index]);
    }
  };
  await Promise.all(Array.from({ length: SCAN_CONCURRENCY }, worker));
  return stopped ? null : found.filter(Boolean);
}

/*
  Prune the icon cache to `capBytes` (default 1 GiB), least-recently-accessed appid folders first.
  Asynchronous: the synchronous walk held the main process for seconds on a cold disk. `dryRun`
  reports the plan without deleting; `shouldStop()` true (a game started) abandons the pass before
  any deletion. Returns { before, after, freed, count, deleted, stopped }.
*/
async function pruneIconCache(root, capBytes = 1024 * 1024 * 1024, { dryRun = false, shouldStop = () => false } = {}) {
  const folders = await scanIconFolders(root, shouldStop);
  if (!folders) return { before: 0, after: 0, freed: 0, count: 0, deleted: [], stopped: true };
  const before = folders.reduce((s, f) => s + f.size, 0);
  const toDelete = selectStaleIconFolders(folders, capBytes);
  const sizes = new Map(folders.map((f) => [f.dir, f.size]));
  let freed = 0;
  for (const dir of toDelete) {
    const sz = sizes.get(dir) || 0;
    if (dryRun) {
      freed += sz;
      continue;
    }
    try {
      await fs.promises.rm(dir, { recursive: true, force: true });
      freed += sz;
    } catch {
      /* leave it for next run */
    }
  }
  return { before, after: before - freed, freed, count: toDelete.length, deleted: toDelete, stopped: false };
}

module.exports = { selectStaleIconFolders, pruneIconCache };
