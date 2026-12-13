'use strict';

/*
  Data-side switches read straight from cfg/options.ini, for code far from the settings object (the
  rarity and trophy-link lookups, schema caches). A key the file does not hold
  takes the default given here, so a profile saved by an older build behaves as documented:

    [achievement_source] pocketpsn = true        PocketPSN after Exophase for PlayStation lists
    [achievement] languages = <a,b>              extra achievement languages kept, English always

  The file is parsed once per change and stat'ed at most every two seconds.
*/

const fs = require('fs');
const path = require('path');
const ini = require('./ini.js');
const { knownUserDataDir } = require('./userDataPath.js');

const STAT_INTERVAL_MS = 2000;
const DEFAULTS = Object.freeze({
  'achievement_source.pocketpsn': true,
  'achievement.languages': '',
});

let fileOverride = null;
let cache = { file: '', stamp: '', checkedAt: 0, values: {} };

// Tests and the Watchdog point at their own file; null goes back to the profile's.
function setOptionsFile(file) {
  fileOverride = file ? String(file) : null;
  cache = { file: '', stamp: '', checkedAt: 0, values: {} };
}

function optionsFile() {
  if (fileOverride !== null) return fileOverride;
  const root = knownUserDataDir();
  return root ? path.join(root, 'cfg', 'options.ini') : '';
}

function readValues() {
  const file = optionsFile();
  const now = Date.now();
  if (file === cache.file && now - cache.checkedAt < STAT_INTERVAL_MS) return cache.values;
  let stamp = '';
  try {
    const stat = fs.statSync(file);
    stamp = `${stat.size}:${stat.mtimeMs}`;
  } catch {
    cache = { file, stamp: '', checkedAt: now, values: {} };
    return cache.values;
  }
  if (file === cache.file && stamp === cache.stamp) {
    cache.checkedAt = now;
    return cache.values;
  }
  let values = {};
  try {
    values = ini.parse(fs.readFileSync(file, 'utf8')) || {};
  } catch {
    // An unreadable file this instant keeps what was last read of it.
    values = file === cache.file ? cache.values : {};
  }
  cache = { file, stamp, checkedAt: now, values };
  return values;
}

/**
 * One data option, its documented default when the file does not set it.
 * @param {string} name 'section.key', one of the keys listed above
 * @returns {boolean|string}
 */
function dataOption(name) {
  if (!Object.hasOwn(DEFAULTS, name)) throw new Error(`unknown data option ${name}`);
  const [section, key] = name.split('.');
  const values = readValues();
  const value = values && values[section] && typeof values[section] === 'object' ? values[section][key] : undefined;
  const fallback = DEFAULTS[name];
  if (typeof fallback === 'boolean') return typeof value === 'boolean' ? value : fallback;
  return value === undefined || value === null ? fallback : String(value);
}

// Whether a profile's options are in reach: a plain node run (tests, tools) has none unless set.
const hasOptionsFile = () => Boolean(optionsFile());

module.exports = { dataOption, setOptionsFile, hasOptionsFile, DEFAULTS };
