'use strict';

const path = require('path');
const { lazyRequire } = require('../util/lazyRequire.js');
const glob = lazyRequire('fast-glob');
const ffs = require('../util/fsAsync');

// The Watchdog's unlock baseline per game, <appid>.db: written by watchdog/track.js, listed here,
// deleted or edited by a reset.
const BASELINE_DIR = 'steam_cache/data';

function baselineDir(userDataPath) {
  return path.join(userDataPath || '', BASELINE_DIR);
}

const baselineName = (appid) => `${appid}.db`;

// An id a baseline can be named after: Steam's numbers, and the namespaced ids of other sources.
const BASELINE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

function baselineFile(userDataPath, appid) {
  return path.join(baselineDir(userDataPath), baselineName(appid));
}

/*
  What the library itself saw unlocked (rememberedGames.js), one file per game beside the baselines:
  written into a baseline, an unlock the Watchdog has yet to announce would pass for an old one.
*/
const SEEN_DIR = 'seen';

function seenFile(userDataPath, appid) {
  return path.join(baselineDir(userDataPath), SEEN_DIR, baselineName(appid));
}

module.exports.BASELINE_DIR = BASELINE_DIR;
module.exports.BASELINE_ID = BASELINE_ID;
module.exports.baselineDir = baselineDir;
module.exports.baselineFile = baselineFile;
module.exports.seenFile = seenFile;
module.exports.baselineName = baselineName;

let cache;

module.exports.setUserDataPath = (p) => {
  cache = baselineDir(p);
};

const isUnlocked = (entry) => entry.Achieved === true || entry.Achieved == 1;

// The entries of one file, null when it is not there or not whole.
async function readEntries(file) {
  try {
    const entries = JSON.parse(await ffs.readFile(file, 'utf8'));
    return Array.isArray(entries) ? entries.filter((entry) => entry && typeof entry === 'object') : null;
  } catch {
    return null;
  }
}

// One achievement as both files tell it: unlocked in either is unlocked, at the earliest time known.
function joined(known, entry) {
  if (!known || !isUnlocked(entry)) return known || entry;
  if (!isUnlocked(known)) return entry;
  const times = [known, entry].map(({ UnlockTime }) => Number(UnlockTime) || 0).filter((time) => time > 0);
  return { ...known, UnlockTime: times.length > 0 ? Math.min(...times) : 0 };
}

// The Watchdog's baseline of a game with what the library saw, null when neither can be read.
async function entriesOf(file) {
  const [tracked, seen] = await Promise.all([path.join(cache, file), path.join(cache, SEEN_DIR, file)].map(readEntries));
  if (!tracked || !seen) return tracked || seen;
  const byName = new Map();
  for (const entry of [...tracked, ...seen]) byName.set(String(entry.name), joined(byName.get(String(entry.name)), entry));
  return [...byName.values()];
}

// A baseline with nothing unlocked stands for no game: an uninstalled one is not brought back.
const holdsUnlock = async (file) => ((await entriesOf(file)) || []).some(isUnlocked);

module.exports.scan = async () => {
  if (!cache) return [];
  const listed = await glob(['*.db', `${SEEN_DIR}/*.db`], { cwd: cache, onlyFiles: true, absolute: false });
  const files = [...new Set(listed.map((file) => path.basename(file)))].filter((file) => BASELINE_ID.test(file.slice(0, -'.db'.length)));
  const kept = await Promise.all(files.map(holdsUnlock));
  return files
    .filter((_, index) => kept[index])
    .map((file) => ({
      appid: file.slice(0, -'.db'.length),
      source: 'Achievement Watcher : Watchdog',
      data: {
        type: 'cached',
      },
    }));
};

module.exports.getAchievements = async (appID) => {
  const entries = await entriesOf(baselineName(appID));
  if (!entries) throw new Error(`no unlocks kept for ${appID}`);
  return entries;
};
