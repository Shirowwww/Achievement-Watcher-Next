'use strict';

/*
  Native PC ports built on a shadPS4 fork (GR2port: junminlee2004/GR2port, src/common/path_util.cpp
  and np_trophy.cpp). Such a port keeps shadPS4's user tree in one folder of its own: beside its
  program (GR2port's userdata) or, in its global mode, a folder named after the port in the account's
  application data (%APPDATA%, ~/.local/share). Its lists sit in <user>/trophy/<NPWR>/Xml and Icons,
  its unlocks in a copy of TROPCONF.XML: <user>/trophy/<NPWR>.xml for GR2port, or
  <user>/home/<user id>/trophy/<NPWR>.xml as upstream shadPS4 0.19 writes it. shadps4.js reads both
  formats. Synchronous: the Watchdog loads this file through sharedAppModule.
*/

const fs = require('fs');
const path = require('path');
const { hostsFor, hostPath } = require(path.join(__dirname, '..', 'util', 'winHosts.js'));
const recompLauncher = require(path.join(__dirname, '..', 'util', 'recompLauncher.js'));

// Shown as the recompiled PS4 port it is; the readers dispatch on data.type, not on this label.
const SOURCE = 'PS4 Recomp';
const TYPE = 'shadps4';
const TROPHY_DIR = 'trophy';
const NP_ID = /^NPWR\d{5}_\d{2}$/i;
const TROP_XML = /^trop(_\d{2})?\.xml$/i;
// As deep below a watched folder as ps4Recomp.js looks for a port, its user folder one level more.
const MAX_INSTALL_DEPTH = 3;
const MAX_DIRECTORIES = 400;
const SKIP_DIRECTORIES = /^(?:node_modules|\.git|\$recycle\.bin|windows|sce_sys)$/i;
// The program a global folder is looked for beside: a Windows exe, an AppImage, an unpacked one's AppRun.
const PROGRAM = /(?:\.exe|\.appimage)$|^AppRun$/i;
// shadPS4 itself: its folders belong to the emulator reader (shadps4.js scan).
const EMULATOR = /^shadps4/i;

function entries(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

const folderNames = (dir) => entries(dir).filter((entry) => entry.isDirectory()).map((entry) => entry.name);

function modified(file) {
  try {
    const stat = fs.statSync(file);
    return stat.isFile() ? stat.mtimeMs : 0;
  } catch {
    return 0;
  }
}

// The unlock copy of one list written last, '' when there is none yet (the game never booted).
function newestStateFile(userRoot, id, home = path.join(userRoot, 'home')) {
  const files = [path.join(userRoot, TROPHY_DIR, `${id}.xml`), ...folderNames(home).map((user) => path.join(home, user, TROPHY_DIR, `${id}.xml`))];
  let newest = '';
  let newestTime = 0;
  for (const file of files) {
    const time = modified(file);
    if (time > newestTime) [newest, newestTime] = [file, time];
  }
  return newest;
}

// The lists of one user folder: { id, trophyDir, statePath } per NPWR folder holding a TROP*.XML.
function trophySets(userRoot) {
  const trophyRoot = path.join(userRoot, TROPHY_DIR);
  return folderNames(trophyRoot)
    .filter((name) => NP_ID.test(name))
    .flatMap((id) => {
      const trophyDir = path.join(trophyRoot, id);
      if (!entries(path.join(trophyDir, 'Xml')).some((entry) => !entry.isDirectory() && TROP_XML.test(entry.name))) return [];
      return [{ id, trophyDir, statePath: newestStateFile(userRoot, id) }];
    });
}

// The names a port's global folder can have: its install folder's, and what its launcher calls it.
function portNames(root) {
  const manifest = recompLauncher.manifestOf(root) || {};
  const record = recompLauncher.recordAt(root) || {};
  const repo = typeof manifest.repo === 'string' ? manifest.repo.split('/').pop() : '';
  const names = [path.basename(root), repo, manifest.name, record.name].filter((name) => typeof name === 'string' && name.trim() && !EMULATOR.test(name.trim()));
  return new Set(names.map((name) => name.trim().toLowerCase()));
}

// The port's global folders, in the application data of each host it may run under; case-blind as the name varies.
function globalUserFolders(root) {
  const names = portNames(root);
  const found = [];
  for (const host of hostsFor(root)) {
    const base = hostPath(host, 'APPDATA');
    if (base) for (const name of folderNames(base)) if (names.has(name.toLowerCase())) found.push(path.join(base, name));
  }
  return found;
}

// One set per list: a list in both the portable and the global folder is read where it was written last.
function newestPerList(sets) {
  const byId = new Map();
  for (const set of sets) {
    const key = set.id.toUpperCase();
    const other = byId.get(key);
    if (!other || modified(set.statePath) > modified(other.statePath)) byId.set(key, set);
  }
  return [...byId.values()];
}

/*
  The ports at or below `dir`: { root, sets }. A port is a folder with a user folder of lists beside
  its files; its global folder is looked for only at `dir` itself, the install a launcher, the player
  or a library names, never for every folder below a watched one.
*/
function findPorts(dir) {
  const ports = [];
  const queue = [{ dir: path.resolve(String(dir || '')), depth: 0 }];
  let listed = 0;
  while (queue.length > 0 && listed++ < MAX_DIRECTORIES) {
    const current = queue.shift();
    const list = entries(current.dir);
    const files = list.filter((entry) => !entry.isDirectory()).map((entry) => entry.name);
    if (files.some((name) => EMULATOR.test(name))) continue;
    const folders = list.filter((entry) => entry.isDirectory() && !SKIP_DIRECTORIES.test(entry.name)).map((entry) => path.join(current.dir, entry.name));
    const beside = folders.flatMap(trophySets);
    const global = current.depth === 0 && files.some((name) => PROGRAM.test(name)) ? globalUserFolders(current.dir).flatMap(trophySets) : [];
    if (beside.length > 0 || global.length > 0) {
      ports.push({ root: current.dir, sets: newestPerList([...beside, ...global]) });
      continue;
    }
    if (current.depth < MAX_INSTALL_DEPTH) for (const folder of folders) queue.push({ dir: folder, depth: current.depth + 1 });
  }
  return ports;
}

// Library records in the shape shadps4.js scan gives, so the shadPS4 schema and unlock readers serve them.
function scan(dir) {
  return findPorts(dir).flatMap(({ root, sets }) => {
    const exe = recompLauncher.gameProgram(root);
    return sets.map((set) => ({
      appid: set.id,
      source: SOURCE,
      data: { type: TYPE, path: set.trophyDir, statePath: set.statePath || undefined, gameDir: root, installRoot: root, ...(exe ? { exe } : {}), trustedInstalled: true },
    }));
  });
}

module.exports = { SOURCE, findPorts, scan, trophySets, newestStateFile };
