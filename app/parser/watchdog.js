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

module.exports.BASELINE_DIR = BASELINE_DIR;
module.exports.BASELINE_ID = BASELINE_ID;
module.exports.baselineDir = baselineDir;
module.exports.baselineFile = baselineFile;
module.exports.baselineName = baselineName;

let cache;

module.exports.setUserDataPath = (p) => {
  cache = baselineDir(p);
};

// A baseline with nothing unlocked stands for no game: an uninstalled one is not brought back.
async function holdsUnlock(file) {
  try {
    const entries = JSON.parse(await ffs.readFile(path.join(cache, file), 'utf8'));
    return Array.isArray(entries) && entries.some((entry) => entry && (entry.Achieved === true || entry.Achieved == 1));
  } catch {
    return false;
  }
}

module.exports.scan = async () => {
  if (!cache) return [];
  const files = (await glob('*.db', { cwd: cache, onlyFiles: true, absolute: false })).filter((file) => BASELINE_ID.test(file.slice(0, -'.db'.length)));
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
  return JSON.parse(await ffs.readFile(path.join(cache, baselineName(appID)), 'utf8'));
};
