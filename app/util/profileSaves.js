'use strict';

/*
  The emulators' own saves in a profile backup, outside the user data folder: every folder of SAVE_ROOTS,
  kept as emulator-saves/<host>/<base>/<folder>/... so each goes back to its place under any user name.
*/

const fs = require('fs');
const path = require('path');
const { SAVE_ROOTS, rowDir } = require('../parser/emuSaveRoots.js');
const { isSafeRelativePath } = require('./profileInventory.js');
const { replaceFileSync, unlinkForce } = require('./replaceFile.js');
const { pathKey } = require('./winHosts.js');

const SAVES_DIR = 'emulator-saves';
const WINDOWS_KEY = 'windows';
const LINUX_KEY = 'linux';
const PREFIX_KEY = /^prefix-\d{1,5}$/;
// FAT and exFAT keep a time to two seconds.
const CLOCK_SLACK_MS = 2000;

const ROWS = SAVE_ROOTS.map((row) => ({ row, prefix: `${row.env}/${row.dir.join('/')}/` })).sort((a, b) => b.prefix.length - a.prefix.length);

// Roots laid out as <account>/<game>: the account can be a number, and the game a name.
const ACCOUNT_ROOTS = new Set(['APPDATA/NemirtingasEpicEmu/', 'APPDATA/NemirtingasGalaxyEmu/', 'PROGRAMDATA/Steam/']);

// { key, row, prefix, rest } of a path under a known emulator folder, whatever its name, or null.
function locate(rel) {
  const [top, key, ...tail] = rel.split('/');
  if (top !== SAVES_DIR || !(key === WINDOWS_KEY || key === LINUX_KEY || PREFIX_KEY.test(key))) return null;
  const inside = tail.join('/');
  const found = ROWS.find(({ prefix }) => inside.startsWith(prefix));
  return found ? { key, ...found, rest: inside.slice(found.prefix.length).split('/') } : null;
}

// The same for a path of the archive, which must also be one any system can write.
const parseEntry = (rel) => (isSafeRelativePath(rel) ? locate(rel) : null);

const isSaveEntry = (rel) => parseEntry(rel) !== null;

// The save a file belongs to: its game or appid folder, else its own folder, else itself at the root.
function gameOf(rel) {
  const { rest, prefix } = locate(rel);
  const root = rel.slice(0, rel.length - rest.join('/').length);
  const folders = rest.slice(0, -1);
  const appid = folders.findIndex((name) => /^\d+$/.test(name));
  const depth = ACCOUNT_ROOTS.has(prefix) ? 2 : appid >= 0 ? appid + 1 : folders.length;
  const own = folders.slice(0, depth);
  return `${root}${(own.length ? own : rest).join('/')}`.toLowerCase();
}

const userOf = (host) => path.basename(String(host.env.USERPROFILE || ''));

function keyedHosts(hosts) {
  let prefixes = 0;
  return hosts.map((host) => ({ host, key: host.root ? `prefix-${++prefixes}` : host.kind === 'linux' ? LINUX_KEY : WINDOWS_KEY }));
}

function documentsOf(host) {
  try {
    return host.documents();
  } catch {
    return null;
  }
}

// Every save of one host. A linked root is followed (people sync that folder), a link below it is not.
function savesUnder(host, key) {
  // Keyed without case: the archive refuses two names Windows would write to one file.
  const found = new Map();
  let skipped = 0;
  const walk = (abs, rel) => {
    let entries = [];
    try {
      entries = fs.readdirSync(abs, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const child = path.join(abs, entry.name);
      const childRel = `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(child, childRel);
      if (!entry.isFile() || found.has(childRel.toLowerCase())) continue;
      try {
        if (!isSaveEntry(childRel)) throw new Error('not a portable name');
        const stat = fs.lstatSync(child);
        found.set(childRel.toLowerCase(), { rel: childRel, abs: child, size: stat.size, mtime: Math.max(0, Math.floor(stat.mtimeMs)) });
      } catch {
        skipped += 1;
      }
    }
  };
  const documents = documentsOf(host);
  for (const row of SAVE_ROOTS) {
    const root = rowDir(row, host, documents);
    if (root) walk(root, [SAVES_DIR, key, row.env, ...row.dir].join('/'));
  }
  return { files: [...found.values()], skipped };
}

// What an export adds: the files, the Wine prefixes they came from, and how many could not be named.
function listSaves(hosts) {
  const list = { files: [], prefixes: [], skipped: 0 };
  for (const { host, key } of keyedHosts(hosts)) {
    const { files, skipped } = savesUnder(host, key);
    list.skipped += skipped;
    if (!files.length) continue;
    list.files = [...list.files, ...files];
    if (host.root) list.prefixes.push({ key, root: host.root, user: userOf(host) });
  }
  return list;
}

function statOrNull(file) {
  try {
    return fs.statSync(file);
  } catch {
    return null;
  }
}

// The newest file of each game on one host. Unlike the export it follows links and takes any name:
// a restore writes through a link, and a file no backup can hold is still the user's latest save.
function newestHere(host, key) {
  const newest = new Map();
  const walk = (abs, rel, parents) => {
    let entries = [];
    let real = '';
    try {
      real = fs.realpathSync(abs);
      if (!parents.includes(real)) entries = fs.readdirSync(abs);
    } catch {
      return;
    }
    for (const name of entries) {
      const child = path.join(abs, name);
      const childRel = `${rel}/${name}`;
      const stat = statOrNull(child);
      if (!stat) continue;
      if (stat.isDirectory()) walk(child, childRel, [...parents, real]);
      else if (stat.isFile()) newest.set(gameOf(childRel), Math.max(newest.get(gameOf(childRel)) || 0, stat.mtimeMs));
    }
  };
  const documents = documentsOf(host);
  for (const row of SAVE_ROOTS) {
    const root = rowDir(row, host, documents);
    if (root) walk(root, [SAVES_DIR, key, row.env, ...row.dir].join('/'), []);
  }
  return newest;
}

// The host of this machine a saved one stands for: the same prefix folder, and its user when it has several.
function hostFor(key, hosts, prefixes) {
  if (key === WINDOWS_KEY) return hosts.find((host) => !host.root && host.kind !== LINUX_KEY);
  if (key === LINUX_KEY) return hosts.find((host) => !host.root && host.kind === LINUX_KEY);
  const saved = prefixes.find((prefix) => prefix.key === key);
  const same = saved ? hosts.filter((host) => host.root && pathKey(host.root) === pathKey(saved.root)) : [];
  return same.find((host) => userOf(host) === saved.user) || (same.length === 1 ? same[0] : undefined);
}

function groupBy(list, keyOf) {
  const groups = new Map();
  for (const item of list) {
    const key = keyOf(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return groups;
}

const newestOf = (files) => files.reduce((newest, file) => Math.max(newest, file.mtime), 0);

// Documents can be on another drive than the user data folder, where a rename is refused.
function moveFile(from, to) {
  try {
    replaceFileSync(from, to);
  } catch (err) {
    if (err.code !== 'EXDEV') throw err;
    const beside = `${to}.${process.pid}.aw-restore`;
    try {
      const { atime, mtime } = fs.statSync(from);
      fs.copyFileSync(from, beside);
      fs.utimesSync(beside, atime, mtime);
      replaceFileSync(beside, to);
    } catch (failure) {
      unlinkForce(beside);
      throw failure;
    }
    unlinkForce(from);
  }
}

// The file it replaces is set aside first, and comes back when the new one cannot be written.
function placeFile({ staged, target, aside, mtime }) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.utimesSync(staged, new Date(), new Date(mtime));
  const moves = fs.existsSync(target) && !fs.existsSync(aside);
  if (moves) {
    fs.mkdirSync(path.dirname(aside), { recursive: true });
    moveFile(target, aside);
  }
  try {
    moveFile(staged, target);
  } catch (err) {
    if (moves && !fs.existsSync(target)) moveFile(aside, target);
    throw err;
  }
}

/*
  Puts the staged saves back. A game whose save here is newer keeps it whole: mixing files of two dates
  would break it. Can be run again after stopping anywhere. Returns { kept: games, notPlaced, left: files }.
*/
function placeSaves({ stagingRoot, asideRoot, saves, prefixes, hosts, log = () => {} }) {
  const at = (root, rel) => path.join(root, ...rel.split('/'));
  const outcome = { kept: 0, left: 0, notPlaced: 0 };
  for (const [key, ofHost] of groupBy(saves, (save) => parseEntry(save.path).key)) {
    const host = hostFor(key, hosts, prefixes);
    const documents = host ? documentsOf(host) : null;
    const here = host ? newestHere(host, key) : new Map();
    for (const [game, files] of groupBy(ofHost, (save) => gameOf(save.path))) {
      if ((here.get(game) || 0) > newestOf(files) + CLOCK_SLACK_MS) {
        outcome.kept += 1;
        outcome.notPlaced += files.length;
        continue;
      }
      for (const save of files) {
        const { row, rest } = parseEntry(save.path);
        const root = host ? rowDir(row, host, documents) : null;
        const staged = at(stagingRoot, save.path);
        const target = root ? path.join(root, ...rest) : '';
        try {
          if (!root) throw new Error('its folder is not on this PC');
          if (fs.existsSync(staged)) placeFile({ staged, target, aside: at(asideRoot, save.path), mtime: save.mtime });
        } catch (err) {
          log(`${save.path}: ${err.message}`);
          outcome.left += 1;
          outcome.notPlaced += 1;
        }
      }
    }
  }
  return outcome;
}

module.exports = { SAVES_DIR, PREFIX_KEY, isSaveEntry, listSaves, placeSaves };
