'use strict';

/*
  What the readers of a patched PC game share (markerpatch.js, madnesspatch.js, protoachievements.js):
  the search for the one install below a folder the user added, Steam's record of it, and for the two
  Wemino mods the ini switch and the list built from the resources they ship beside the game. How an
  install is recognised and where its unlocks are stays with each reader. The Watchdog loads this
  through them, so it needs nothing but Node.
*/

const fs = require('fs');
const path = require('path');
const { isFile, isDirectory } = require('../util/fsProbe.js');

// The folder searched can be a whole games library: these bounds keep that from becoming a full-drive walk.
const MAX_DEPTH = 4;
const MAX_DIRECTORIES = 3000;
const SKIP_DIRECTORIES = new Set(['$recycle.bin', 'system volume information', 'windows', 'node_modules', '.git', 'appdata', 'programdata']);
const LANGUAGE_FILES = { english: 'en.txt', german: 'de.txt', spanish: 'es.txt', french: 'fr.txt', italian: 'it.txt' };

/*
  The first install in `dir` or below it, breadth first, or null. `detect(folder)` answers with what it
  found or null; one that `accept` refuses is the game all the same, so nothing below it is searched.
*/
function findInstall(dir, { detect, readDirectory, accept = () => true }) {
  const start = dir ? path.resolve(String(dir)) : '';
  if (!start || !isDirectory(start)) return null;
  const queue = [{ directory: start, depth: 0 }];
  const visited = new Set();
  for (let index = 0; index < queue.length && visited.size < MAX_DIRECTORIES; index += 1) {
    const { directory, depth } = queue[index];
    const key = directory.toLowerCase();
    if (visited.has(key)) continue;
    visited.add(key);
    const found = detect(directory);
    if (found && accept(found)) return found;
    if (found || depth >= MAX_DEPTH) continue;
    for (const entry of readDirectory(directory)) {
      if (!entry.isDirectory()) continue;
      const name = entry.name.toLowerCase();
      if (name.startsWith('.') || SKIP_DIRECTORIES.has(name)) continue;
      queue.push({ directory: path.join(directory, entry.name), depth: depth + 1 });
    }
  }
  return null;
}

// Where Steam installed the game, so a patched copy is found without adding its folder.
function steamInstallRoots(steamAppid, { installDirOf = (appid) => require('./steamLibrary.js').installDirOf(appid) } = {}) {
  try {
    const dir = installDirOf(steamAppid);
    return dir ? [dir] : [];
  } catch {
    return [];
  }
}

// Text files can be plain UTF-8, UTF-8 with a BOM, or UTF-16.
function decodeTextBuffer(buffer) {
  if (!Buffer.isBuffer(buffer)) return String(buffer || '');
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) return buffer.subarray(2).toString('utf16le');
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    const swapped = Buffer.from(buffer.subarray(2));
    if (swapped.length % 2 !== 0) return '';
    swapped.swap16();
    return swapped.toString('utf16le');
  }
  return buffer.toString('utf8').replace(/^﻿/, '');
}

// Only an explicit 0/false turns the feature off; a missing key or any other value matches the
// mod's own default (achievements on).
function achievementSupportEnabled(iniPath) {
  let text;
  try {
    text = decodeTextBuffer(fs.readFileSync(iniPath));
  } catch {
    return true;
  }
  const match = /^\s*AchievementSupport\s*=\s*([^;#\r\n]+)/im.exec(text);
  if (!match) return true;
  const value = match[1].trim().toLowerCase();
  return value !== '0' && value !== 'false';
}

// One "Name|Description" line per achievement; null when a line is not one or `fits(count)` says no.
function readLanguageFile(filePath, fits) {
  let text;
  try {
    text = decodeTextBuffer(fs.readFileSync(filePath));
  } catch {
    return null;
  }
  const rows = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const separator = line.indexOf('|');
      if (separator <= 0) return null;
      return { displayName: line.slice(0, separator).trim(), description: line.slice(separator + 1).trim() };
    });
  return fits(rows.length) && rows.every(Boolean) ? rows : null;
}

// Where a mod's pictures are copied: icon_cache/<mod>/<steamAppid>, or below the root a test sets.
function iconStore(mod, steamAppid) {
  let root = '';
  return {
    setRoot: (dir) => {
      root = dir ? path.resolve(String(dir)) : '';
    },
    dir: () => {
      if (!root) root = path.join(require('../util/userDataPath.js').userDataDir(), 'icon_cache', mod);
      return path.join(root, steamAppid);
    },
  };
}

// The mod's picture `<index>.png` copied into `dir`, as a file URL; '' rather than fail the whole game.
function copyPicture(imagesDir, index, dir) {
  const source = path.join(imagesDir, `${index}.png`);
  if (!isFile(source)) return '';
  const destination = path.join(dir, `${index}.png`);
  try {
    if (!fs.existsSync(destination)) fs.copyFileSync(source, destination);
    return 'file:///' + destination.replace(/\\/g, '/');
  } catch {
    return '';
  }
}

/*
  Schema built from the mod's own text and image resources (`paths` holds textDir and imagesDir), no
  Steam schema involved. Every entry is left visible: neither mod ships a verified "secret achievement"
  list, so guessing one would be worse than showing them all. `fits` checks the English list's length;
  another language counts only when it is as long.
*/
function gameFromResources(paths, { mod, title, appid, idPrefix, fits, iconDir }, lang) {
  const english = readLanguageFile(path.join(paths.textDir, LANGUAGE_FILES.english), fits);
  if (!english) throw new Error(`${mod}: '${paths.textDir}' English achievement text is missing or malformed`);
  const wanted = LANGUAGE_FILES[lang] ? path.join(paths.textDir, LANGUAGE_FILES[lang]) : null;
  const rows = (wanted && readLanguageFile(wanted, (count) => count === english.length)) || english;

  let iconsWritable = false;
  try {
    fs.mkdirSync(iconDir, { recursive: true });
    iconsWritable = true;
  } catch {
    /* the achievements still list, just without their art */
  }
  const list = rows.map(({ displayName, description }, index) => {
    const icon = iconsWritable ? copyPicture(paths.imagesDir, index, iconDir) : '';
    return { name: `${idPrefix}${index}`, displayName, description, hidden: 0, icon, icongray: icon };
  });
  return { name: title, appid, img: { header: list.find((entry) => entry.icon)?.icon }, achievement: { total: list.length, list } };
}

module.exports = { findInstall, steamInstallRoots, decodeTextBuffer, achievementSupportEnabled, iconStore, gameFromResources };
