'use strict';

/*
  Where a recompiled Switch port keeps the game's save: the folders its recomplauncher.json or
  recompPortTable.js names, the folder a data_root.txt beside them points at, and the usual ones
  inside its install. A port can keep several (one per profile, an old place and the new one):
  each folder holding files the list names is one save, scored apart.
*/

const fs = require('fs');
const path = require('path');
const { listHosts, hostPath, hostsFor, pathKey } = require('../util/winHosts.js');
const { DATA_DIR } = require('../util/recompLauncher.js');
const { wanted } = require('./switchEmuRules.js');

const USUAL_FOLDERS = ['save', 'saves', 'user/save', 'userdata/save', 'profile/save', 'game/profile/save', `${DATA_DIR}/save`, `${DATA_DIR}/saves`];
// LARECOMP's ports write the path of a moved data folder here, beside their save folder.
const POINTER_FILE = 'data_root.txt';
const MAX_POINTER_BYTES = 4096;
const MAX_DEPTH = 6;
const MAX_ENTRIES = 5000;
const MAX_SAVES = 32;
// Copies of a save and the half-written ones a port commits from: what they hold is not the save played now.
const NOT_A_SAVE = /^(?:backups?|.*[-_. ]?backups?|.*\.bak|save-(?:tx|work)|save\.(?:work|journal|commit)\b.*|.*cache.*|shaders?|te?mp|logs?|romfs|exefs|dump)$/i;

// The folders one token of recomplauncher.json stands for on one host.
function tokenFolders(token, root, host) {
  switch (token) {
    case 'install':
      return root ? [root] : [];
    case 'data':
      return root ? [path.join(root, DATA_DIR), root] : [];
    case 'local':
      return [hostPath(host, 'LOCALAPPDATA', '.')];
    case 'appdata':
      return [hostPath(host, 'APPDATA', '.')];
    case 'config':
      return [host.kind === 'linux' ? hostPath(host, 'USERPROFILE', '.config') : hostPath(host, 'APPDATA', '.')];
    case 'documents':
      return [host.documents()];
    case 'home':
      return [hostPath(host, 'USERPROFILE', '.')];
    default:
      return [];
  }
}

// `{token}/folder` as absolute paths; a token alone names a whole profile or install, never a save.
function expand(value, root, host) {
  const match = /^\{(\w+)\}[\\/]+(.+)$/.exec(String(value || '').trim());
  if (!match) return [];
  const parts = match[2].split(/[\\/]+/).filter(Boolean);
  // A wildcard is only allowed in the last part: the folder above is searched instead.
  if (parts.some((part) => part.includes('*'))) parts.pop();
  if (parts.length === 0) return [];
  return tokenFolders(match[1], root, host)
    .filter(Boolean)
    .map((base) => path.resolve(base, ...parts));
}

function pointedFolder(dir) {
  try {
    const file = path.join(path.dirname(dir), POINTER_FILE);
    if (fs.statSync(file).size > MAX_POINTER_BYTES) return '';
    const target = fs.readFileSync(file, 'utf8').replace(/^\ufeff/, '').split(/\r?\n/)[0].trim();
    return path.isAbsolute(target) ? path.join(target, path.basename(dir)) : '';
  } catch {
    return '';
  }
}

const uniquePaths = (paths) => [...new Map(paths.filter(Boolean).map((dir) => [pathKey(dir), dir])).values()];

/**
 * Every folder a port may keep its save in, whether it exists or not.
 * @param {string} root its install folder, '' when only its save was found
 * @param {string[]} named the folders its manifest and the port table name, with their tokens
 * @returns {{ roots: string[], named: string[] }} `named`: the ones the port itself says it writes
 */
function saveRoots(root, named) {
  const hosts = root ? hostsFor(root) : listHosts();
  const told = uniquePaths(hosts.flatMap((host) => named.flatMap((value) => expand(value, root, host))));
  const usual = root ? USUAL_FOLDERS.map((folder) => path.join(root, ...folder.split('/'))) : [];
  const roots = uniquePaths([...told, ...usual]);
  return { roots: uniquePaths([...roots.map(pointedFolder), ...roots]), named: told };
}

function entriesOf(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

// Whether a path under `root` can be part of a save, rather than of a copy or a cache beside it.
const canBeSave = (root, target) => !path.relative(root, target).split(path.sep).some((part) => NOT_A_SAVE.test(part));

// The files under one folder, shallowest first, as { full, rel }.
function filesUnder(root) {
  const files = [];
  const queue = [{ dir: root, rel: '', depth: 0 }];
  let budget = MAX_ENTRIES;
  for (let i = 0; i < queue.length && budget > 0; i++) {
    const { dir, rel, depth } = queue[i];
    for (const entry of entriesOf(dir)) {
      if (budget-- <= 0) break;
      const name = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isFile()) files.push({ full: path.join(dir, entry.name), rel: name });
      else if (entry.isDirectory() && depth < MAX_DEPTH && !NOT_A_SAVE.test(entry.name)) queue.push({ dir: path.join(dir, entry.name), rel: name, depth: depth + 1 });
    }
  }
  return files;
}

/*
  How many trailing parts of a path are the save's own: the most any name of the list needs, so
  "slot_00/progress.sav" belongs to the save folder above slot_00.
*/
function ownParts(def, parts) {
  if (!wanted(def, parts.join('/'))) return 0;
  const needed = (pattern) => parts.findIndex((_, i) => wanted({ save_files: [pattern] }, parts.slice(-(i + 1)).join('/'))) + 1;
  return Math.max(...def.save_files.map(needed));
}

function realPath(file) {
  try {
    return pathKey(fs.realpathSync.native(file));
  } catch {
    return pathKey(file);
  }
}

/**
 * The saves of one game under these folders, each as the files its list reads.
 * @param {object} def a TrophyNX list
 * @param {string[]} roots
 * @returns {{ path: string, full: string }[][]}
 */
function findSaves(def, roots) {
  const byFolder = new Map();
  const seen = new Set();
  for (const root of roots) {
    for (const file of filesUnder(root)) {
      const parts = file.rel.split('/');
      const count = ownParts(def, parts);
      const key = count > 0 ? realPath(file.full) : '';
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const folder = path.join(root, ...parts.slice(0, -count));
      byFolder.set(folder, [...(byFolder.get(folder) || []), { path: parts.slice(-count).join('/'), full: file.full }]);
    }
  }
  return [...byFolder.values()].slice(0, MAX_SAVES);
}

module.exports = { saveRoots, findSaves, canBeSave };
