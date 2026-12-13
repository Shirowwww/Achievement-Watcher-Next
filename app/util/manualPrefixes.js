'use strict';

const fs = require('fs');
const path = require('path');

/*
  Wine and Proton prefixes the user pointed AW at, for a launcher or a folder layout the discovery in
  winePrefixes.js does not know. Kept in <userData>/cfg/winePrefixes.json, read by the app, the scan
  host and the Watchdog alike (each finds the folder through userDataPath.js), Linux only.
*/

const FILE_NAME = 'winePrefixes.json';
const MAX_PREFIXES = 64;

function listFile(userData) {
  return path.join(userData, 'cfg', FILE_NAME);
}

function knownUserData() {
  return require('./userDataPath.js').knownUserDataDir();
}

// The saved prefixes; none in a test or a plain node run, which has no profile folder.
function list({ userData = knownUserData() } = {}) {
  if (!userData) return [];
  try {
    const saved = JSON.parse(fs.readFileSync(listFile(userData), 'utf8'));
    return Array.isArray(saved) ? saved.filter((dir) => typeof dir === 'string' && path.isAbsolute(dir)).slice(0, MAX_PREFIXES) : [];
  } catch {
    return [];
  }
}

/*
  Adds the folder the user picked. Picking the prefix's drive_c, or a folder inside it, means the
  prefix around it. Resolves to { ok, path } or { ok: false, reason } ('not-a-prefix', 'no-profile').
*/
function add(picked, { userData = knownUserData() } = {}) {
  if (!userData) return { ok: false, reason: 'no-profile' };
  const { isPrefix } = require('./winePrefixes.js');
  const parts = path.resolve(String(picked || '')).split(path.sep);
  const driveC = parts.lastIndexOf('drive_c');
  const candidate = driveC > 0 ? parts.slice(0, driveC).join(path.sep) || path.sep : parts.join(path.sep);
  if (!isPrefix(candidate)) return { ok: false, reason: 'not-a-prefix' };
  let real;
  try {
    real = fs.realpathSync(candidate);
  } catch {
    return { ok: false, reason: 'not-a-prefix' };
  }
  const saved = list({ userData });
  if (!saved.includes(real)) {
    const { writeFileAtomicSync } = require('./replaceFile.js');
    fs.mkdirSync(path.dirname(listFile(userData)), { recursive: true });
    writeFileAtomicSync(listFile(userData), JSON.stringify([...saved, real].slice(-MAX_PREFIXES), null, 2));
  }
  return { ok: true, path: real, added: !saved.includes(real) };
}

module.exports = { list, add, listFile, FILE_NAME };
