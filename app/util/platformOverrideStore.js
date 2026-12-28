'use strict';

/*
  Per-appid platform the user picked for a game (cfg/platforms.db, a JSON map like the cover
  overrides). Display and grouping only: the tile badge, the platform filter and the stats panel.
  The achievement source is never touched, so reading, Game Health and notifications stay the same.
*/

const fs = require('fs');
const path = require('path');
const { userDataDir } = require('./userDataPath.js');
const { writeFileAtomicSync, readStoreSync, quarantineCorruptFile } = require('./replaceFile.js');
const { isPlatformChoice, normalizePlatformChoice } = require('./platformGroups.js');

const FILE_NAME = 'platforms.db';

let storeFile = null;

const setStoreFile = (file) => {
  storeFile = file || null;
};
const file = () => storeFile || path.join(userDataDir(), 'cfg', FILE_NAME);

// Only known choices survive a read, older spellings mapped to today's, so no unknown badge is painted.
// A locked file reads as empty for display, but throws when `strict`: a write must not start from nothing.
function read(strict) {
  const target = file();
  let data;
  try {
    data = JSON.parse(readStoreSync(target, 'utf8'));
  } catch (err) {
    // Moved aside so the next set() cannot erase every other pick with it.
    if (err instanceof SyntaxError) quarantineCorruptFile(target);
    else if (strict && (!err || err.code !== 'ENOENT')) throw err;
    return {};
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  return Object.fromEntries(
    Object.entries(data)
      .map(([id, key]) => [id, normalizePlatformChoice(key)])
      .filter(([, key]) => key)
  );
}

const readAll = () => read(false);

function writeAll(map) {
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  writeFileAtomicSync(file(), JSON.stringify(map, null, 2));
}

const get = (appid) => readAll()[String(appid)] || null;

function set(appid, key) {
  const id = String(appid == null ? '' : appid);
  if (!id || !isPlatformChoice(key)) throw new Error(`invalid platform override: ${id} => ${key}`);
  writeAll({ ...read(true), [id]: key });
}

// "Automatic": the detected platform again.
function remove(appid) {
  const map = read(true);
  const id = String(appid);
  if (!Object.hasOwn(map, id)) return false;
  const { [id]: _removed, ...rest } = map;
  writeAll(rest);
  return true;
}

module.exports = { FILE_NAME, setStoreFile, readAll, get, set, remove };
