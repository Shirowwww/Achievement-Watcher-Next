'use strict';

/*
  Quiver Launcher keeps a library of PC ports and recompilations, and this is the one place that
  knows its files. Quiver 3 (github.com/SirDiabo/QuiverLauncher) keeps apps.json and settings.json,
  whose appsPath moves the install folder, in %LOCALAPPDATA%\QuiverLauncher (~/.local/share on
  Linux). Quiver 4 (tgeorgiadis/quiver-launcher) keeps installs.json in Tauri's data folder,
  com.quiverlauncher.app under %APPDATA% or ~/.local/share, its apps folder in apps-folder.json,
  else <data>/apps. Read only, synchronous and dependency-free: the Watchdog loads this file too.
*/

const fs = require('fs');
const path = require('path');
const { listHosts, hostPath, pathKey } = require(path.join(__dirname, '..', 'util', 'winHosts.js'));

const DATA_FOLDER = 'QuiverLauncher';
// Tauri's app data folder: %APPDATA% on Windows, ~/.local/share on Linux, the Flatpak's included.
const V4_DATA_FOLDER = 'com.quiverlauncher.app';
const V4_FLATPAK_ID = 'com.quiverlauncher.QuiverLauncher';
const V4_CUSTOM_ID = /^(?:github|gitlab):([^/\s]+\/[^\s]+)$/i;
// Quiver 4 writes this file into every app folder it installs (install.rs VERSION_FILE).
const VERSION_FILE = '.quiver-version';
// Quiver 3 leaves this in a folder it did not finish installing into.
const INCOMPLETE_FILE = 'install-incomplete.txt';
const MAX_JSON_BYTES = 4 * 1024 * 1024;
const MAX_APPS = 5000;
const MAX_LISTED = 500;
// An app folder is <data>/apps/<name>, or <data>/apps/<console folders>/<name> (Ports/N64).
const MAX_LEVELS_UP = 4;
// Quiver looks for an app's program this deep, and so do we.
const PROGRAM_DEPTH = 3;
const MAX_PROGRAM_FILES = 5000;
// The program lookup runs once per game in a scan: the libraries are read once for all of them.
const INDEX_TTL_MS = 5000;
// Older libraries kept their games in these sections instead of one "apps" array.
const LEGACY_SECTIONS = ['standard', 'experimental', 'custom'];
const PORTABLE_NAME = /quiver/i;

const text = (value) => (typeof value === 'string' ? value.trim() : '');

// A plain file, bounded, parsed; null for anything else.
function readJson(file) {
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.size > MAX_JSON_BYTES) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
  } catch {
    return null;
  }
}

function statOf(target) {
  try {
    return fs.statSync(target);
  } catch {
    return null;
  }
}

const isFile = (target) => Boolean(statOf(target)?.isFile());
const isDirectory = (target) => Boolean(statOf(target)?.isDirectory());

function listing(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).slice(0, MAX_LISTED);
  } catch {
    return [];
  }
}

// One folder name, never a path: these files are ones anyone can edit.
function isFolderName(name) {
  return Boolean(name) && name !== '.' && name !== '..' && !/[\\/:\u0000]/.test(name);
}

// Quiver 3 wrote its keys in camelCase and PascalCase: a text field by name in any case.
function field(object, name) {
  if (!object || typeof object !== 'object') return '';
  const key = Object.keys(object).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key ? text(object[key]) : '';
}

// A Windows path Quiver wrote, as this host reads it (a Wine prefix); as written without a host.
const localOf = (host) => (value) => (host && typeof host.localPath === 'function' ? host.localPath(value) : value) || '';

function appsOf(library) {
  if (Array.isArray(library)) return library;
  if (!library || typeof library !== 'object') return [];
  const keys = Object.keys(library);
  return ['apps', ...LEGACY_SECTIONS].flatMap((name) => {
    const key = keys.find((candidate) => candidate.toLowerCase() === name);
    return key && Array.isArray(library[key]) ? library[key] : [];
  });
}

// A Quiver 3 folder holds the app once its install finished.
const isInstalledDir = (dir) => isDirectory(dir) && !fs.existsSync(path.join(dir, INCOMPLETE_FILE));

// Quiver 3's appsPath: absolute, or relative to its data folder or, for a Windows copy, its `current` folder.
function v3AppsFolder(root, value) {
  if (!value) return '';
  if (path.isAbsolute(value)) return value;
  const candidates = [path.join(root, value), path.join(root, 'current', value)];
  return candidates.find(isDirectory) || candidates[0];
}

/*
  One Quiver 3 data folder as { root, installs: [{ name, repository, folderName, dir }] }, or null
  when it holds no library. An app is in its installPath, else in the apps folder its settings name,
  else in the default Apps, which keeps the apps installed before that setting changed.
*/
function readLibrary(root, host = null) {
  const file = ['apps.json', 'games.json'].map((name) => path.join(root, name)).find(isFile);
  const library = file ? readJson(file) : null;
  if (!library || typeof library !== 'object') return null;
  const local = localOf(host);
  const settings = readJson(path.join(root, 'settings.json'));
  const custom = field(settings, 'appsPath');
  const folders = [...new Set([v3AppsFolder(root, custom ? local(custom) : ''), path.join(root, 'Apps')].filter(Boolean))];
  const installs = [];
  for (const app of appsOf(library).slice(0, MAX_APPS)) {
    if (!app || typeof app !== 'object') continue;
    const folderName = field(app, 'folderName');
    const installPath = field(app, 'installPath') ? local(field(app, 'installPath')) : '';
    const candidates = [
      ...(installPath && path.isAbsolute(installPath) ? [installPath] : []),
      ...(isFolderName(folderName) ? folders.map((folder) => path.join(folder, folderName)) : []),
    ];
    const dir = candidates.find(isInstalledDir) || candidates[0];
    if (dir) installs.push({ name: field(app, 'name'), repository: field(app, 'repository'), folderName, dir, programs: [], executables: [] });
  }
  return { root, installs };
}

// The name the player gave a Quiver 4 app, by its id, from library.json.
function v4Names(root) {
  const library = readJson(path.join(root, 'library.json'));
  const names = new Map();
  for (const item of Array.isArray(library) ? library.slice(0, MAX_APPS) : []) {
    const name = item && item.overrides ? text(item.overrides.name) : '';
    if (name && typeof item.id === 'string') names.set(item.id, name);
  }
  return names;
}

const textList = (value) => (Array.isArray(value) ? value.map(text).filter(Boolean).slice(0, 50) : []);

/*
  Where a Quiver 4 install's files are, and the programs it records, best first: the one the player
  chose in Launch options (in the folder, or a full path), then the one a Windows installer put on
  the computer. An installer's files are where its program is, as Quiver's Open folder shows them.
*/
function v4Install(install, appsFolder, local) {
  const kept = text(install.dir) ? local(text(install.dir)) : '';
  const folder = text(install.folder);
  const groupPath = text(install.group);
  const group = groupPath ? groupPath.split('/').map((part) => part.trim()) : [];
  const placed = isFolderName(folder) && group.every(isFolderName) ? path.join(appsFolder, ...group, folder) : '';
  const chosen = install.launch && typeof install.launch === 'object' ? text(install.launch.executable) : '';
  const recorded = text(install.program) ? local(text(install.program)) : '';
  const program = recorded && path.isAbsolute(recorded) ? recorded : '';
  const installer = install.installer === 'msi' || install.installer === 'setup';
  const dir = installer && program ? path.dirname(program) : kept && path.isAbsolute(kept) ? kept : placed;
  const programs = [path.isAbsolute(chosen) ? local(chosen) : chosen, program].filter(Boolean);
  return { folderName: folder, dir, programs, executables: textList(install.executables) };
}

/*
  One Quiver 4 data folder as readLibrary gives one. An app sits in the folder 3.x kept it in (`dir`),
  else in <apps folder>/<group parts>/<folder>; the apps folder is apps-folder.json's, else <data>/apps.
  Only a custom app's id names its repository: a catalog app is told by its executable.
*/
function readInstalls(root, host = null) {
  const installs = readJson(path.join(root, 'installs.json'));
  if (!installs || typeof installs !== 'object' || Array.isArray(installs)) return null;
  const local = localOf(host);
  const saved = readJson(path.join(root, 'apps-folder.json'));
  const moved = saved && text(saved.path) ? local(text(saved.path)) : '';
  const appsFolder = moved && path.isAbsolute(moved) ? moved : path.join(root, 'apps');
  const names = v4Names(root);
  const found = [];
  for (const [id, install] of Object.entries(installs).slice(0, MAX_APPS)) {
    if (!install || typeof install !== 'object') continue;
    const read = v4Install(install, appsFolder, local);
    const custom = V4_CUSTOM_ID.exec(id);
    if (read.dir) found.push({ name: names.get(id) || '', repository: custom ? custom[1] : '', ...read });
  }
  return { root, installs: found };
}

/*
  A portable copy keeps its data beside itself (Quiver 4: <copy>/data next to portable.txt; Quiver 3:
  apps.json in its folder). It is found only in `near`, folders AW already watches, or one of their
  folders named after Quiver: no search of the disk.
*/
function portableRoots(near) {
  const v3 = [];
  const v4 = [];
  for (const folder of near) {
    const copies = [folder, ...listing(folder).filter((entry) => entry.isDirectory()).map((entry) => path.join(folder, entry.name))];
    for (const copy of copies.filter((dir) => PORTABLE_NAME.test(path.basename(dir)))) {
      if (isFile(path.join(copy, 'portable.txt')) && isDirectory(path.join(copy, 'data'))) v4.push(path.join(copy, 'data'));
      if (isFile(path.join(copy, 'apps.json')) || isFile(path.join(copy, 'games.json'))) v3.push(copy);
    }
  }
  return { v3, v4 };
}

// The data folders to read, each once: { root, host, v4 }.
function dataRoots(hosts, { near = [], env = process.env } = {}) {
  const roots = [];
  const add = (root, host, v4) => {
    if (root && !roots.some((known) => known.v4 === v4 && pathKey(known.root) === pathKey(root))) roots.push({ root, host, v4 });
  };
  for (const host of hosts) {
    add(hostPath(host, 'LOCALAPPDATA', DATA_FOLDER), host, false);
    add(hostPath(host, 'APPDATA', V4_DATA_FOLDER), host, true);
    // A Flatpak from before it shared the host's data folder (sandbox.rs) kept its own.
    if (host.kind === 'linux') add(hostPath(host, 'USERPROFILE', '.var', 'app', V4_FLATPAK_ID, 'data', V4_DATA_FOLDER), host, true);
  }
  // Quiver's own overrides, for a player who set them for the whole session.
  for (const [name, v4] of [['QUIVER_DATA', true], ['QUIVER_V3_DATA', false]]) {
    const value = text(env && env[name]);
    if (value && path.isAbsolute(value)) add(value, null, v4);
  }
  const portable = portableRoots(near);
  for (const root of portable.v4) add(root, null, true);
  for (const root of portable.v3) add(root, null, false);
  return roots;
}

// Every Quiver library on this system, 3.x's and 4's, one per data folder that has one.
function libraries(hosts = listHosts(), options = {}) {
  return dataRoots(hosts, options)
    .map(({ root, host, v4 }) => (v4 ? readInstalls(root, host) : readLibrary(root, host)))
    .filter(Boolean);
}

// The folders of the games Quiver has installed, each once, missing or unfinished ones left out.
function installedFolders(hosts = listHosts(), options = {}) {
  const seen = new Set();
  const folders = [];
  for (const library of libraries(hosts, options)) {
    for (const install of library.installs) {
      const key = pathKey(install.dir);
      if (seen.has(key) || !isInstalledDir(install.dir)) continue;
      seen.add(key);
      folders.push(install);
    }
  }
  return folders;
}

// Quiver's preferred-program pattern ("Game*.exe", "bin/Game.exe"), case folded, as a regular expression.
function patternRegex(pattern) {
  let source = '';
  for (const char of pattern.replace(/\\/g, '/').toLowerCase()) {
    if (char === '*') source += '.*';
    else if (char === '?') source += '.';
    else source += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${source}$`);
}

// The files in an app's folder as Quiver walks them, shallowest first, as paths relative to it with "/".
function filesIn(root) {
  const files = [];
  const walk = (dir, relative, depth) => {
    for (const entry of listing(dir)) {
      if (files.length >= MAX_PROGRAM_FILES) return;
      const name = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (depth < PROGRAM_DEPTH) walk(path.join(dir, entry.name), name, depth + 1);
      } else if (entry.name !== VERSION_FILE) files.push(name);
    }
  };
  walk(root, '', 0);
  return files.sort((a, b) => a.split('/').length - b.split('/').length || a.toLowerCase().localeCompare(b.toLowerCase()));
}

// A path inside the install, or '' when it leaves it.
function insideInstall(root, value) {
  const full = path.resolve(root, String(value).replace(/[\\/]/g, path.sep));
  const relative = path.relative(path.resolve(root), full);
  return relative && !relative.startsWith('..') && !path.isAbsolute(relative) ? full : '';
}

/*
  The program Quiver starts for an install, or '' when it records none that is there: the recorded
  ones, then the first file matching the catalog's preferred programs in their order. Never one
  outside the install; Quiver's own guess past that is left to AW's.
*/
function programOf(install) {
  for (const program of install.programs) {
    const file = insideInstall(install.dir, program);
    if (file && isFile(file)) return file;
  }
  if (install.executables.length === 0) return '';
  const files = filesIn(install.dir);
  for (const pattern of install.executables) {
    const regex = patternRegex(pattern);
    const byPath = pattern.includes('/') || pattern.includes('\\');
    const hit = files.find((file) => regex.test(byPath ? file.toLowerCase() : path.posix.basename(file).toLowerCase()));
    if (hit) return path.join(install.dir, ...hit.split('/'));
  }
  return '';
}

let index = { at: 0, key: '', installs: new Map() };

// The installs of the usual data folders by folder, read again after INDEX_TTL_MS or for other hosts.
function knownInstalls() {
  const hosts = listHosts();
  const key = JSON.stringify([hosts.map((host) => host.env), process.env.QUIVER_DATA || '', process.env.QUIVER_V3_DATA || '']);
  if (index.key !== key || Date.now() - index.at > INDEX_TTL_MS) {
    const installs = new Map();
    for (const library of libraries(hosts)) for (const install of library.installs) if (!installs.has(pathKey(install.dir))) installs.set(pathKey(install.dir), install);
    index = { at: Date.now(), key, installs };
  }
  return index.installs;
}

// A Quiver 4 app folder outside the usual data folders (a portable copy): its installs.json is a few levels up.
function nearbyInstall(root) {
  if (!isFile(path.join(root, VERSION_FILE))) return null;
  let dir = path.resolve(root);
  for (let level = 0; level < MAX_LEVELS_UP; level++) {
    dir = path.dirname(dir);
    if (!isFile(path.join(dir, 'installs.json'))) continue;
    const library = readInstalls(dir);
    const install = library && library.installs.find((candidate) => pathKey(candidate.dir) === pathKey(root));
    if (install) return install;
  }
  return null;
}

// The program Quiver runs for the game in `root`, '' when Quiver did not install it or records none.
function gameProgram(root) {
  if (!root) return '';
  const install = knownInstalls().get(pathKey(root)) || nearbyInstall(root);
  return install ? programOf(install) : '';
}

module.exports = { DATA_FOLDER, V4_DATA_FOLDER, readLibrary, readInstalls, libraries, installedFolders, gameProgram, programOf };
