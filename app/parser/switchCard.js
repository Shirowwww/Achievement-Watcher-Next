'use strict';

/*
  What the achievement systems of a modded Switch share (trophynx.js, greeny.js): finding their data
  folder on an SD card, a copy of it or an emulator's SD card folder, and choosing between two copies.
*/

const fs = require('fs');
const path = require('path');

const TITLE_ID = /^[0-9A-F]{16}$/i;
const MAX_ID_LENGTH = 256;
const MAX_TEXT_LENGTH = 1024;
const MAX_ACHIEVEMENTS = 5000;

// One listing per folder while the layouts are walked: a big game library is read once, not eight times.
let listings = null;

function entries(dir) {
  if (listings && listings.has(dir)) return listings.get(dir);
  let list = [];
  try {
    list = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    /* missing or unreadable: nothing in it */
  }
  if (listings) listings.set(dir, list);
  return list;
}

// Names are matched whatever their case: an SD card copied to a case-sensitive Linux disk keeps its own.
function childDirs(dir, wanted) {
  return entries(dir)
    .filter((entry) => entry.isDirectory() && wanted.includes(entry.name.toLowerCase()))
    .map((entry) => path.join(dir, entry.name));
}

const findChild = (dir, name) => childDirs(dir, [name])[0] || '';

function regularFilesIn(dir, pattern) {
  return dir ? entries(dir).filter((entry) => entry.isFile() && pattern.test(entry.name)).map((entry) => path.join(dir, entry.name)) : [];
}

/**
 * Finds data folders under a folder of the folder list: the folder itself, the SD card's `parent`
 * folder or root, and an emulator's SD card folder (Ryujinx's sdcard, the yuzu family's sdmc).
 * @param {{ parent: string, names: string[], isDataDir: (dir: string) => boolean }} system
 * @returns {(dir: string) => string[]}
 */
function dataDirFinder({ parent, names, isDataDir }) {
  const layouts = [[], [names], [[parent], names], [['sdcard'], [parent], names], [['sdmc'], [parent], names], [['user'], ['sdmc'], [parent], names]];
  const walk = (dir, steps, out) => {
    if (steps.length === 0) {
      if (isDataDir(dir)) out.add(dir);
      return;
    }
    const [step, ...rest] = steps;
    for (const child of childDirs(dir, step)) walk(child, rest, out);
  };
  return (dir) => {
    const found = new Set();
    listings = new Map();
    try {
      for (const steps of layouts) walk(dir, steps, found);
    } finally {
      listings = null;
    }
    return [...found];
  };
}

function newestMtime(files) {
  let newest = 0;
  for (const file of files) {
    try {
      newest = Math.max(newest, fs.statSync(file).mtimeMs);
    } catch {
      /* gone since listed */
    }
  }
  return newest;
}

/**
 * `found` added to the library's `records`: a game already there from another copy of the card
 * stays one entry, read from the copy written last.
 * @param {object[]} records
 * @param {object[]} found records of a scan()
 * @param {{ type: string, copyMtime: (dataDir: string) => number }} system
 */
function mergeNewest(records, found, { type, copyMtime }) {
  const out = [...records];
  const at = new Map(out.map((record, i) => [`${record.source}:${record.appid}`, i]));
  for (const record of found) {
    const key = `${record.source}:${record.appid}`;
    const index = at.get(key);
    if (index === undefined) {
      at.set(key, out.length);
      out.push(record);
    } else if (out[index].data && out[index].data.type === type && copyMtime(record.data.dataDir) > copyMtime(out[index].data.dataDir)) {
      out[index] = record;
    }
  }
  return out;
}

/*
  Where trophynxConsoleFtp.js keeps the folders it copies off a Switch. The library and the Watchdog
  read it beside the Folders list, so an import needs no folder added by hand.
*/
const importedRoot = (userDataPath) => path.join(userDataPath, 'consoles', 'switch');

module.exports = { TITLE_ID, MAX_ID_LENGTH, MAX_TEXT_LENGTH, MAX_ACHIEVEMENTS, findChild, regularFilesIn, dataDirFinder, newestMtime, mergeNewest, importedRoot };
