'use strict';

/*
  "Has anything changed since the last scan?" Cheaper than rerunning full discovery: a directory's
  mtime moves on any add/remove/rename, exactly what installing a game does, so stat-ing the dirs
  the last walk visited answers the same question for a fraction of the work.

  Not a substitute for a real scan (caller still runs one on a slower cadence); blind to database/
  registry sources (Steam, GOG Galaxy, Ubisoft Connect). A timestamp too recent to trust falls back
  on the names (see SETTLED_MTIME_MS).

  An mtime also moves when nothing was added or removed (a file renamed over itself, a probe file
  come and gone: Steam does it in its library roots, AW to its caches after every scan), which made
  every check fail. So an entry keeps a key of the folder's names, and same names means unchanged;
  an entry without one (an older fingerprint) keeps the strict mtime test.
*/

const fs = require('fs');

// '/' cannot appear in a file name on either system, so it cannot fake a boundary between two names.
const NAME_SEPARATOR = 0x2f;

// Order-independent FNV-1a key of a folder's entry names, only ever compared with another such key.
function namesKey(names) {
  let hash = 0x811c9dc5;
  for (const name of Array.from(names).sort()) {
    for (let i = 0; i < name.length; i++) hash = Math.imul(hash ^ name.charCodeAt(i), 0x01000193);
    hash = Math.imul(hash ^ NAME_SEPARATOR, 0x01000193);
  }
  return `${names.length}:${(hash >>> 0).toString(16)}`;
}

function currentNamesKey(dir) {
  try {
    return namesKey(fs.readdirSync(dir));
  } catch {
    return null;
  }
}

/*
  [dir, mtimeMs, namesKey] for each readable folder. `namesOf(dir)` returns the key of the names a
  walk already read there, which is what the scan saw; a folder it does not know is listed now.
*/
function capture(dirs, namesOf = () => undefined) {
  const entries = [];
  for (const dir of dirs || []) {
    try {
      const mtimeMs = fs.statSync(dir).mtimeMs;
      const names = namesOf(String(dir)) || currentNamesKey(dir);
      entries.push(names ? [String(dir), mtimeMs, names] : [String(dir), mtimeMs]);
    } catch {
      // Gone already: nothing to compare it against next time.
    }
  }
  return entries;
}

// A timestamp only proves nothing changed once it is older than the coarsest clock a folder is
// stamped with: Linux stamps at the kernel's tick and FAT every 2 s, so an entry added in the same
// tick leaves it as it was. A newer one is checked against the names instead.
const SETTLED_MTIME_MS = 2000;
// A timestamp in the future (clock skew, a drive stamped in local time) is as settled as an old one.
const timestampProves = (current, recorded, names) => current === recorded && (Math.abs(Date.now() - current) >= SETTLED_MTIME_MS || typeof names !== 'string');

function entryUnchanged([dir, mtimeMs, names]) {
  let current;
  try {
    current = fs.statSync(dir).mtimeMs;
  } catch {
    return false;
  }
  if (timestampProves(current, mtimeMs, names)) return true;
  return typeof names === 'string' && currentNamesKey(dir) === names;
}

// False as soon as one directory changed or disappeared, so the sweep stops at the first difference.
function matches(fingerprint) {
  if (!Array.isArray(fingerprint) || fingerprint.length === 0) return false;
  return fingerprint.every(entryUnchanged);
}

async function entryUnchangedAsync([dir, mtimeMs, names]) {
  try {
    if (timestampProves((await fs.promises.stat(dir)).mtimeMs, mtimeMs, names)) return true;
    return typeof names === 'string' && namesKey(await fs.promises.readdir(dir)) === names;
  } catch {
    return false;
  }
}

// matches() off the calling thread, for a window or a tray that must not stall on thousands of stats.
async function matchesAsync(fingerprint, batchSize = 64) {
  if (!Array.isArray(fingerprint) || fingerprint.length === 0) return false;
  for (let start = 0; start < fingerprint.length; start += batchSize) {
    const batch = fingerprint.slice(start, start + batchSize);
    if ((await Promise.all(batch.map(entryUnchangedAsync))).includes(false)) return false;
  }
  return true;
}

// Every entry that changed, for a caller that must know which folder moved; null without a fingerprint.
async function changedDirs(fingerprint, batchSize = 64) {
  if (!Array.isArray(fingerprint) || fingerprint.length === 0) return null;
  const changed = [];
  for (let start = 0; start < fingerprint.length; start += batchSize) {
    const batch = fingerprint.slice(start, start + batchSize);
    const unchanged = await Promise.all(batch.map(entryUnchangedAsync));
    changed.push(...batch.filter((_, index) => !unchanged[index]).map(([dir]) => dir));
  }
  return changed;
}

// An independent copy that keeps every field of each entry.
const copy = (fingerprint) => fingerprint.map((entry) => entry.slice());

module.exports = { capture, matches, matchesAsync, changedDirs, entryUnchanged, copy, namesKey };
