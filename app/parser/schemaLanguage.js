'use strict';

/*
  Per-game language for achievement names and descriptions (issue #90). The global setting decides
  every game at once, which does not fit a household where each game is played in its own language.
  A game listed here fetches, caches and shows its schema in that language; the rest follow the
  global one. Stored beside options.ini like the other per-game overrides.
*/

const fs = require('fs');
const path = require('path');
const { readFileRetrySync, writeFileAtomicSync } = require('../util/replaceFile.js');

const STEAM_LANGUAGES = new Set(require('../locale/steam.json').map((language) => language.api));

let cfgDir = null;
module.exports.setUserDataPath = (p) => {
  if (p) cfgDir = path.join(p, 'cfg');
};

function file() {
  return cfgDir ? path.join(cfgDir, 'schemaLanguage.json') : '';
}
module.exports.file = file;

// `strict` is for a read followed by a write: a locked file must not be saved back without its other entries.
function read({ strict = false } = {}) {
  if (!cfgDir) return {};
  try {
    const obj = JSON.parse((strict ? readFileRetrySync : fs.readFileSync)(file(), 'utf8'));
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
  } catch (err) {
    if (strict && !(err instanceof SyntaxError) && err.code !== 'ENOENT') throw err;
    return {};
  }
}

// A Steam language api name ('brazilian', 'japanese', ...) or null when the game follows the global one.
module.exports.get = (appid) => {
  const value = read()[String(appid)];
  return STEAM_LANGUAGES.has(value) ? value : null;
};

module.exports.set = (appid, value) => {
  const map = read({ strict: true });
  const key = String(appid);
  if (STEAM_LANGUAGES.has(value)) map[key] = value;
  else delete map[key];
  writeFileAtomicSync(file(), JSON.stringify(map));
};

// The scan options for one game: the same object when it follows the global language, a copy with
// achievement.lang replaced otherwise, so nothing shared with the other games is ever mutated.
module.exports.optionFor = (option, appid) => {
  const lang = module.exports.get(appid);
  if (!lang || !option || !option.achievement || option.achievement.lang === lang) return option;
  return { ...option, achievement: { ...option.achievement, lang } };
};
