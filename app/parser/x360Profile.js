'use strict';

/*
  Achievements of a real Xbox 360 profile, copied off a modded console (RGH/JTAG, Aurora's FTP).
  The profile is one STFS file named after its id, in Hdd1:\Content\<id>\FFFE07D1\00010000\ on the
  console; it holds one GPD per title played, the same XDBF files Xenia keeps loose, so each
  is read by xenia.js. The file is only ever read: nothing writes back to a console profile.
*/

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const stfs = require('./stfs.js');
const xenia = require('./xenia.js');

const TYPE = 'x360profile';
const SOURCE = 'Xbox 360 Profile';
const PROFILE_NAME = /^[0-9a-f]{16}$/i;
const TITLE_GPD = /^([0-9a-f]{8})\.gpd$/i;
const DASHBOARD_TITLE_ID = 'fffe07d1';
// A profile is a few MB; anything far bigger named like one is a game package, not a profile.
const MAX_PROFILE_BYTES = 64 * 1024 * 1024;

/*
  Where a profile may sit under a folder in the folder list, from the console's Hdd1 or Content
  folder down to a folder holding just the file. `ID` is any 16-digit hex name. A folder named after
  the profile is otherwise taken for a hex appid save folder, and the file in it never read.
*/
const LAYOUTS = [
  ['ID'],
  ['ID', 'ID'],
  ['00010000', 'ID'],
  ['FFFE07D1', '00010000', 'ID'],
  ['ID', 'FFFE07D1', '00010000', 'ID'],
  ['0000000000000000', 'ID', 'FFFE07D1', '00010000', 'ID'],
  ['Content', 'ID', 'FFFE07D1', '00010000', 'ID'],
  ['Content', '0000000000000000', 'ID', 'FFFE07D1', '00010000', 'ID'],
];

function entries(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

function matches(step, name) {
  return step === 'ID' ? PROFILE_NAME.test(name) : name.toLowerCase() === step.toLowerCase();
}

function walk(dir, steps, out) {
  const [step, ...rest] = steps;
  for (const entry of entries(dir)) {
    if (!matches(step, entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (rest.length) {
      if (entry.isDirectory()) walk(full, rest, out);
    } else if (entry.isFile()) {
      out.add(full);
    }
  }
}

function isProfilePackage(file) {
  let fd;
  try {
    if (fs.statSync(file).size > MAX_PROFILE_BYTES) return false;
    fd = fs.openSync(file, 'r');
    const magic = Buffer.alloc(4);
    fs.readSync(fd, magic, 0, 4, 0);
    return magic.toString('latin1') === 'CON ';
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

/**
 * The profile files under a folder of the folder list.
 * @param {string} dir
 * @returns {string[]}
 */
function findProfiles(dir) {
  return namedLikeProfiles(dir).filter(isProfilePackage);
}

function namedLikeProfiles(dir) {
  const found = new Set();
  for (const steps of LAYOUTS) walk(dir, steps, found);
  return [...found];
}

/*
  [file, mtimeMs] of every file the scans since the last call took for a profile, dated before it was
  read. One whose copy had just begun shows no game yet and no folder changes when it ends: without
  this the library kept was served again without its games.
*/
let readFiles = new Map();
function takeReadFiles() {
  const taken = [...readFiles];
  readFiles = new Map();
  return taken;
}

/*
  One package unpacked per file content: a scan asks for every title of the same profile in turn.
  Keyed on the bytes, not the date: an FTP client may keep the console's date (often a clock never
  set) on a copy of the same size.
*/
let cached = { key: '', titles: new Map(), missing: null };

/**
 * The title GPDs of a profile, keyed by upper-case title id; empty when the file is not readable.
 * `missing` names the titles it lists that are not all there, as while it is being copied; null when
 * the list itself is not.
 * @param {string} file
 * @returns {{ titles: Map<string, Buffer>, missing: string[]|null }}
 */
function readTitles(file) {
  const buf = fs.readFileSync(file);
  const key = `${file}|${crypto.createHash('sha1').update(buf).digest('hex')}`;
  if (cached.key === key) return cached;
  const pkg = stfs.openPackage(buf);
  const titles = new Map();
  const missing = [];
  for (const entry of pkg ? pkg.files : []) {
    const match = TITLE_GPD.exec(entry.path);
    if (!match || match[1].toLowerCase() === DASHBOARD_TITLE_ID) continue;
    const raw = entry.read();
    if (raw) titles.set(match[1].toUpperCase(), raw);
    if (!raw || (raw.length && !xenia.isGpdWhole(raw))) missing.push(match[1].toUpperCase());
  }
  cached = { key, titles, missing: pkg && pkg.complete ? missing : null };
  return cached;
}

/**
 * Each title of a profile that has achievements, as the library and the Watchdog read it.
 * @param {string} file
 * @returns {Array<{ titleId: string, title: string, list: object[], imagesById: Map<string, Buffer> }>}
 */
function readProfile(file) {
  const out = [];
  for (const [titleId, raw] of readTitles(file).titles) {
    const { title, list, imagesById } = xenia.readGpd(raw, `${titleId}.gpd`);
    // Apps and the avatar editor keep a GPD too, with no achievement in it.
    if (list.length) out.push({ titleId, title, list, imagesById });
  }
  return out;
}

// For the Watchdog: only the titles that are all there, and the names of the ones that are not.
function readArrived(file) {
  const { missing } = readTitles(file);
  return { titles: readProfile(file).filter(({ titleId }) => !missing || !missing.includes(titleId)), missing };
}

// With several profiles a title is listed once, from the profile written last, as Xenia does.
function scan(dir) {
  for (const file of namedLikeProfiles(dir)) {
    try {
      readFiles.set(file, fs.statSync(file).mtimeMs);
    } catch {
      /* gone since the folder was listed */
    }
  }
  const newest = new Map();
  for (const file of findProfiles(dir)) {
    let mtime = 0;
    let titles = [];
    try {
      mtime = fs.statSync(file).mtimeMs;
      titles = readProfile(file);
    } catch {
      continue;
    }
    for (const { titleId } of titles) {
      const known = newest.get(titleId);
      if (!known || mtime > known.mtime) newest.set(titleId, { file, mtime });
    }
  }
  return [...newest].map(([titleId, { file }]) => ({ appid: titleId, source: SOURCE, data: { type: TYPE, path: file, titleId } }));
}

function gpdOf(data) {
  const raw = readTitles(data.path).titles.get(String(data.titleId).toUpperCase());
  if (!raw) throw new Error(`title ${data.titleId} is no longer in the profile`);
  return raw;
}

// The second argument (a language, from achievements.js) is ignored: a GPD carries one language.
async function getGameData(data, _lang, { fetchImpl } = {}) {
  return xenia.gameDataFromGpd(gpdOf(data), String(data.titleId).toUpperCase(), { fetchImpl });
}

async function getAchievements(data) {
  return xenia.unlocksOf(xenia.readGpd(gpdOf(data), `${data.titleId}.gpd`).list);
}

/*
  Where x360ConsoleFtp.js keeps the profiles it imports, as <root>/<id>/<id>. The library and the
  Watchdog read it beside the Folders list, so an import needs no folder added by hand.
*/
const importedRoot = (userDataPath) => path.join(userDataPath, 'consoles', 'x360');

module.exports = { TYPE, SOURCE, MAX_PROFILE_BYTES, scan, takeReadFiles, findProfiles, readProfile, readArrived, importedRoot, getGameData, getAchievements };
