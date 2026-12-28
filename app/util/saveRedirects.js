'use strict';

const fs = require('fs');
const path = require('path');
const { writeFileAtomicSync, readStoreSync } = require(path.join(__dirname, 'replaceFile.js'));
const { pathKey } = require(path.join(__dirname, 'winHosts.js'));

/*
  cfg/saveRedirects.json: the save folders a GBE/Goldberg install redirects itself to
  (local_save_path, local_save.txt), keyed by its steam_settings folder, and the save folder of each
  scene-emulator install (an ALI213 loader, a portable CODEX/RUNE tree) as { dir, appid, source },
  keyed by its game folder. The library scan writes it and the Watchdog watches every folder in it,
  since it never reads steam_settings nor walks the library folders itself.
*/

function redirectsFile(userDataRoot) {
  return path.join(userDataRoot, 'cfg', 'saveRedirects.json');
}

// A missing, locked or corrupt file reads as empty, except that `strict` throws on a file that
// exists but cannot be read, so update() never overwrites redirects a scoped scan did not see.
function read(file, { strict = false } = {}) {
  let text;
  try {
    text = readStoreSync(file, 'utf8');
  } catch (err) {
    if (strict && err.code !== 'ENOENT') throw err;
    return {};
  }
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

const isSceneSave = (value) => Boolean(value && typeof value === 'object' && typeof value.dir === 'string' && path.isAbsolute(value.dir) && value.appid);
const isRecorded = (value) => (typeof value === 'string' && value !== '') || isSceneSave(value);

// The values `keep` accepts, once per folder.
function onceEach(file, keep, dirOf) {
  const seen = new Set();
  return Object.values(read(file)).filter((value) => {
    if (!keep(value)) return false;
    const key = pathKey(dirOf(value));
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// The GSE-shaped folders to watch, absolute and once each.
function roots(file) {
  return onceEach(file, (dir) => typeof dir === 'string' && path.isAbsolute(dir), (dir) => dir);
}

// The scene-emulator save folders to watch, one game each: [{ dir, appid, source }].
function sceneSaves(file) {
  return onceEach(file, isSceneSave, (entry) => entry.dir).map(({ dir, appid, source }) => ({ dir, appid: String(appid), source: source || null }));
}

/*
  Merges what one scan saw (steam_settings -> save root, '' for no redirect) into the file. A scoped
  scan sees only some games, so the others are kept until their steam_settings folder is gone.
  Writes only on a change and returns whether it wrote.
*/
function update(file, seen) {
  const current = read(file, { strict: true });
  const next = {};
  for (const [settings, root] of Object.entries(current)) {
    if (isRecorded(root) && fs.existsSync(settings)) next[settings] = root;
  }
  for (const [settings, root] of seen) {
    if (isRecorded(root)) next[settings] = root;
    else delete next[settings];
  }
  if (JSON.stringify(next) === JSON.stringify(current)) return false;
  writeFileAtomicSync(file, JSON.stringify(next, null, 2));
  return true;
}

module.exports = { redirectsFile, roots, sceneSaves, update };
