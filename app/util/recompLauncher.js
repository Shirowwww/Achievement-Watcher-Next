'use strict';

/*
  RecompLauncher (elripalda/RecompLauncher) installs fan-made console ports, each in a folder of its
  own with the recomplauncher.json its developer ships. This is the one place that knows its layout,
  for every console: where it keeps its list of installs, which folders those are, and which program
  a manifest says runs the game. The per-console readers (PS3, PS4, PS5, Xbox 360) read the
  achievements; the playtime seed takes the program from here. Synchronous and dependency-free past
  node, so the Watchdog can load it through sharedAppModule.

  Layout, from the launcher's docs/FAQ.md and src-tauri/src/library.rs:
  - its data folder holds library.json: { installed: { <id>: { path, exe, ... } }, settings: { library_dir, library_dirs } }
  - games default to C:\Recomp Library (~/Games/Recomp Library on Linux), one folder per game
  - the manifest's start.program lists programs inside the release, tried in order
  - a port that builds its game from the player's dump (AstroHybrid) starts a launcher program and
    lists the built game in prepare.done: the process that plays is that one.
*/

const fs = require('fs');
const os = require('os');
const path = require('path');

const APP_ID = 'com.recomplauncher.app';
const FLATPAK_ID = 'com.recomplauncher.RecompLauncher';
const LIBRARY_FILE = 'library.json';
const MANIFEST = 'recomplauncher.json';
const DATA_DIR = 'recompdata';
const MAX_JSON_BYTES = 8 * 1024 * 1024;
const MAX_INSTALLS = 2000;

function readJson(file) {
  try {
    if (fs.statSync(file).size > MAX_JSON_BYTES) return null;
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

const isFile = (file) => {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
};

// The folders its library.json can be in, the launcher's data folder on each system.
function dataFolders({ platform = process.platform, env = process.env, home = os.homedir() } = {}) {
  if (platform === 'win32') return env.APPDATA ? [path.join(env.APPDATA, APP_ID)] : [];
  const data = env.XDG_DATA_HOME || path.join(home, '.local', 'share');
  return [path.join(data, APP_ID), path.join(home, '.var', 'app', FLATPAK_ID, 'data', APP_ID)];
}

function defaultLibrary({ platform = process.platform, env = process.env, home = os.homedir() } = {}) {
  return platform === 'win32' ? `${env.SystemDrive || 'C:'}\\Recomp Library` : path.join(home, 'Games', 'Recomp Library');
}

const asText = (value) => (typeof value === 'string' && value.trim() ? value.trim() : '');

// A game folder holds its manifest at the top.
const isInstall = (dir) => isFile(path.join(dir, MANIFEST));

function foldersOf(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => path.join(dir, entry.name));
  } catch {
    return [];
  }
}

/*
  Every game folder RecompLauncher installed: the ones its library.json records, and those sitting
  in its library folders (the recorded ones, the default one) that a lost or old record misses.
*/
function installFolders(where = {}) {
  const found = new Set();
  const libraries = new Set([defaultLibrary(where)]);
  for (const folder of dataFolders(where)) {
    const library = readJson(path.join(folder, LIBRARY_FILE));
    if (!library) continue;
    const settings = library.settings && typeof library.settings === 'object' ? library.settings : {};
    for (const dir of [settings.library_dir, ...(Array.isArray(settings.library_dirs) ? settings.library_dirs : [])]) if (asText(dir)) libraries.add(asText(dir));
    const installed = library.installed && typeof library.installed === 'object' ? Object.values(library.installed) : [];
    for (const game of installed.slice(0, MAX_INSTALLS)) if (game && asText(game.path) && isInstall(game.path)) found.add(path.resolve(game.path));
  }
  for (const library of libraries) for (const dir of foldersOf(library)) if (isInstall(dir)) found.add(path.resolve(dir));
  return [...found];
}

// { <id>: { path, name, ... } } of one data folder's library.json, {} when it has none.
function installedIn(folder) {
  const library = readJson(path.join(folder, LIBRARY_FILE));
  const installed = library && library.installed;
  return installed && typeof installed === 'object' && !Array.isArray(installed) ? installed : {};
}

function manifestOf(root) {
  return readJson(path.join(root, MANIFEST));
}

const programList = (value) => (Array.isArray(value) ? value : [value]).filter((name) => typeof name === 'string' && name.trim()).map((name) => name.trim());

// A path of the manifest inside the game's folder, tokens filled in; '' when it leaves the folder or needs another token.
function insideInstall(root, value) {
  const data = fs.existsSync(path.join(root, DATA_DIR)) ? path.join(root, DATA_DIR) : root;
  const filled = String(value).replace(/\{install\}/g, root).replace(/\{data\}/g, data);
  if (/\{[^}]*\}/.test(filled)) return '';
  const full = path.resolve(root, filled.replace(/[\\/]/g, path.sep));
  const relative = path.relative(path.resolve(root), full);
  return relative && !relative.startsWith('..') && !path.isAbsolute(relative) ? full : '';
}

/*
  The program whose process is the game, or '' when the manifest names none that is there: the
  built game of prepare.done when the start program only launches it, else the first start program.
*/
function gameProgram(root) {
  const manifest = manifestOf(root);
  if (!manifest) return '';
  const starts = programList(manifest.start && manifest.start.program).map((name) => insideInstall(root, name)).filter(Boolean);
  const startKeys = new Set(starts.map((file) => file.toLowerCase()));
  const done = programList(manifest.prepare && manifest.prepare.done).filter((name) => /\.exe$/i.test(name)).map((name) => insideInstall(root, name));
  const built = done.find((file) => file && !startKeys.has(file.toLowerCase()) && isFile(file));
  return built || starts.find(isFile) || '';
}

module.exports = { installFolders, gameProgram, dataFolders, defaultLibrary, installedIn, manifestOf, isInstall, MANIFEST };
