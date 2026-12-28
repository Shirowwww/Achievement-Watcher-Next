'use strict';

// Per-game manual override for which emulator family the context menu offers ('steam' or 'ubisoft'),
// for Ubisoft repacks where the on-disk heuristic guesses wrong. Stored in a small JSON next to
// options.ini and read/written only by the renderer's context menu.

const path = require('path');
const { writeFileAtomicSync } = require('../util/replaceFile.js');
const { readJsonMap } = require('../util/jsonMap.js');

let cfgDir = null;
module.exports.setUserDataPath = (p) => {
  if (p) cfgDir = path.join(p, 'cfg');
};

function file() {
  return path.join(cfgDir || '', 'emulatorSourceOverride.json');
}

// Returns 'steam' | 'ubisoft' | null (null = no override, fall back to auto-detection).
module.exports.get = (appid) => {
  const value = readJsonMap(file())[String(appid)];
  return value === 'steam' || value === 'ubisoft' ? value : null;
};

// value: 'steam' | 'ubisoft' forces that source; anything else (e.g. null for "Automatic") clears it.
module.exports.set = (appid, value) => {
  const map = readJsonMap(file(), { strict: true });
  const key = String(appid);
  if (value === 'steam' || value === 'ubisoft') map[key] = value;
  else delete map[key];
  writeFileAtomicSync(file(), JSON.stringify(map));
};
