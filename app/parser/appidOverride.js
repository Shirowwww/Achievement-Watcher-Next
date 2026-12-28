'use strict';

// Per-install manual override for the Steam appid an unconfigured Goldberg/GBE install resolves to,
// for a game folder whose name matches more than one Steam release (fuzzyAppid.js only sees the
// folder name and cannot tell them apart). Stored in a small JSON next to options.ini, keyed by the
// game's install folder rather than by appid - the whole point is to skip the guess before one exists.

const path = require('path');
const { writeFileAtomicSync } = require('../util/replaceFile.js');
const { readJsonMap } = require('../util/jsonMap.js');

let cfgDir = null;
module.exports.setUserDataPath = (p) => {
  if (p) cfgDir = path.join(p, 'cfg');
};

function file() {
  return path.join(cfgDir || '', 'appidOverride.json');
}

function key(gameDir) {
  return path.resolve(String(gameDir || '')).toLowerCase();
}

// Returns the overridden appid (string) for this game folder, or null when there is none.
module.exports.get = (gameDir) => {
  const value = readJsonMap(file())[key(gameDir)];
  return /^[0-9]+$/.test(String(value)) ? String(value) : null;
};

// appid: a numeric Steam appid forces that value; anything else (e.g. null for "Automatic") clears it.
module.exports.set = (gameDir, appid) => {
  const map = readJsonMap(file(), { strict: true });
  const mapKey = key(gameDir);
  if (/^[0-9]+$/.test(String(appid))) map[mapKey] = String(appid);
  else delete map[mapKey];
  writeFileAtomicSync(file(), JSON.stringify(map));
};
