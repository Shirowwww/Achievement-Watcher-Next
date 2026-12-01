'use strict';

/*
  The two steps only "Replace the crack with the emulator fix" adds to the ordinary fix: the crack's
  own files go into the fix's restore point (so restoring it puts them back), and the unlocks the
  crack recorded are copied into the save GBE Fork will read and write from now on.
*/

const fs = require('fs');
const path = require('path');
const crackLoaderDetect = require('./crackLoaderDetect.js');
const emuSave = require('../parser/emuSave.js');
const { SAVE_FILE_NAMES } = require('../parser/emuSaveRoots.js');
const { writeFileAtomicSync, unlinkForce } = require('./replaceFile.js');
const { pathKey } = require('./winHosts.js');

const MANIFEST = 'backup.json';
const MAX_ROOT_UP = 4;
// Counters only: the achievement file beside them carries the unlocks.
const UNLOCK_FILES = new Set(SAVE_FILE_NAMES.filter((name) => !/^stats\.(?:ini|json)$/i.test(name)).map((name) => name.toLowerCase()));
const GBE_SAVE = 'achievements.json';
const MS_THRESHOLD = 1e12;

const sameDir = (a, b) => pathKey(a) === pathKey(b);

// The folder a restore point's relative paths start from, the way goldberg.restoreSetup reads it.
function backupBase(manifest) {
  const rootUp = manifest.rootUp === undefined ? 0 : manifest.rootUp;
  if (!manifest.gameDir || !Number.isInteger(rootUp) || rootUp < 0 || rootUp > MAX_ROOT_UP) return null;
  return path.resolve(manifest.gameDir, ...Array(rootUp).fill('..'));
}

// Copied then removed, not renamed: the restore point usually sits on another drive than the game.
function moveFile(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  if (!fs.readFileSync(from).equals(fs.readFileSync(to))) throw new Error(`could not copy ${from} into the backup`);
  if (!unlinkForce(from)) throw new Error(`could not move ${from} into the backup`);
}

/*
  Moves the crack's own files found in `dirs` into the restore point `backupDir` and lists them in its
  manifest, so restoring that backup puts each one back where it was. Nothing outside the backup's
  base folder is touched, since a restore could not bring it back.
*/
function moveCrackFilesIntoBackup({ dirs = [], backupDir } = {}) {
  const manifestFile = backupDir ? path.join(backupDir, MANIFEST) : '';
  if (!manifestFile || !fs.existsSync(manifestFile)) return [];
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const base = backupBase(manifest);
  if (!base) return [];
  const unique = dirs.filter(Boolean).filter((dir, index, list) => list.findIndex((other) => sameDir(other, dir)) === index);
  const moved = [];
  // Listed even when a later move throws: a file already out of the game must stay restorable.
  try {
    for (const file of unique.flatMap((dir) => crackLoaderDetect.replaceableCrackFiles(dir))) {
      const relative = path.relative(base, file);
      if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) continue;
      moveFile(file, path.join(backupDir, relative));
      moved.push(relative);
    }
  } finally {
    if (moved.length > 0) {
      const files = Array.isArray(manifest.files) ? manifest.files : [];
      const listed = [...files, ...moved.filter((relative) => !files.includes(relative))];
      writeFileAtomicSync(manifestFile, JSON.stringify({ ...manifest, files: listed }, null, 2));
    }
  }
  return moved.map((relative) => path.join(base, relative));
}

function unlockFilesIn(target) {
  let stat;
  try {
    stat = fs.statSync(target);
  } catch {
    return [];
  }
  if (stat.isFile()) return [target];
  try {
    return fs
      .readdirSync(target, { withFileTypes: true })
      .filter((entry) => entry.isFile() && UNLOCK_FILES.has(entry.name.toLowerCase()))
      .map((entry) => path.join(target, entry.name));
  } catch {
    return [];
  }
}

function epochSeconds(value) {
  const time = Number(value);
  if (!Number.isFinite(time) || time <= 0) return 0;
  return Math.floor(time >= MS_THRESHOLD ? time / 1000 : time);
}

// Every achievement earned in those saves, with its earliest known time: { <api name>: seconds }.
async function earnedIn(sources) {
  const earned = {};
  for (const file of sources.flatMap(unlockFilesIn)) {
    let entries;
    try {
      entries = await emuSave.readSaveFile(file);
    } catch {
      continue;
    }
    for (const [name, raw] of Object.entries(entries || {})) {
      const state = emuSave.normalizeSaveEntry(raw);
      if (!state.Achieved) continue;
      const time = epochSeconds(state.UnlockTime);
      if (!(name in earned) || (time > 0 && (earned[name] === 0 || time < earned[name]))) earned[name] = time;
    }
  }
  return earned;
}

function readGbeSave(file) {
  if (!fs.existsSync(file)) return {};
  const text = fs.readFileSync(file, 'utf8');
  const parsed = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(`${file} is not a GBE save`);
  return parsed;
}

/*
  Copies the unlocks of the crack's saves into GBE Fork's save folder `toFolder`. An unlock already
  there keeps its own entry, and the crack's saves are only read. The file is written even with
  nothing to carry: it is what tells the library this game is GBE's now.
*/
async function carryCrackUnlocks({ fromPaths = [], toFolder } = {}) {
  if (!toFolder) throw new Error('carryCrackUnlocks: no GBE save folder');
  const sources = fromPaths.filter((entry) => entry && !sameDir(entry, toFolder) && !sameDir(path.dirname(entry), toFolder));
  const earned = await earnedIn(sources);
  const file = path.join(toFolder, GBE_SAVE);
  const save = readGbeSave(file);
  const carried = Object.keys(earned).filter((name) => !(save[name] && save[name].earned === true));
  const next = { ...save };
  for (const name of carried) next[name] = { ...save[name], earned: true, earned_time: earned[name] };
  if (carried.length > 0 || !fs.existsSync(file)) {
    fs.mkdirSync(toFolder, { recursive: true });
    writeFileAtomicSync(file, `${JSON.stringify(next, null, 2)}\n`);
  }
  return { file, carried };
}

module.exports = { moveCrackFilesIntoBackup, carryCrackUnlocks };
