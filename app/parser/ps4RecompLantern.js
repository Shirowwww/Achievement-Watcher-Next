'use strict';

/*
  Lantern Engine, the Bloodborne PS4 recompilation packaged as one folder: package.json says
  "engine": "lantern", the runtime is engine/out/bb-probe(.exe), its launcher keeps its settings in
  <APPDATA>/Lantern Engine/settings.json (bbport-launcher before). Read as data only, never run.
  Synchronous and dependency-free: the Watchdog loads this file through sharedAppModule.
*/

const fs = require('fs');
const path = require('path');
const { readSettledJson } = require(path.join(__dirname, '..', 'util', 'settledJson.js'));

const MAX_PACKAGE_BYTES = 64 * 1024;
const MAX_TEXT_BYTES = 8 * 1024;
const ENGINE = /^lantern(?:[-_][a-z0-9._-]+)?$/i;
const RUNTIME_FOLDERS = [['engine', 'out'], ['out']];
const SETTINGS_FOLDERS = ['Lantern Engine', 'bbport-launcher'];
// The launchers in the order they are offered to start the game.
const LAUNCHERS = ['Bloodborne.exe', 'Lantern Engine.exe', 'Bloodborne Launcher.exe', 'Lantern Engine'];
const MAIN_PROFILE = 'main';
const PROFILE_NAME = /^[\p{L}\p{N} _-]{1,32}$/u;

function isFile(file) {
  try {
    const stat = fs.lstatSync(file);
    return stat.isFile() && !stat.isSymbolicLink();
  } catch {
    return false;
  }
}

function readSmall(file, max) {
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > max) return '';
    return fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  } catch {
    return '';
  }
}

function readJson(file, max) {
  try {
    const value = JSON.parse(readSmall(file, max));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

// A folder whose package.json names the Lantern engine and a version.
function isPackage(root) {
  const pkg = readJson(path.join(root, 'package.json'), MAX_PACKAGE_BYTES);
  return !!pkg && typeof pkg.engine === 'string' && ENGINE.test(pkg.engine) && typeof pkg.version === 'string' && /^v?\d+\.\d+\.\d+/.test(pkg.version);
}

// engine/out, else an older top-level out, holding the runtime (bb-probe.exe, or the native bb-probe on Linux).
function runtimeFolder(root) {
  for (const parts of RUNTIME_FOLDERS) {
    const folder = path.join(root, ...parts);
    if (isFile(path.join(folder, 'bb-probe.exe')) || isFile(path.join(folder, 'bb-probe'))) return folder;
  }
  return '';
}

// The port description of a Lantern package, null for any other folder.
function identify(root) {
  if (!isPackage(root) || !runtimeFolder(root)) return null;
  const launcher = LAUNCHERS.find((name) => isFile(path.join(root, name))) || '';
  return { port: 'lantern', launcher, settings: '', env: 'BB', marker: '', lantern: true };
}

// The launcher's settings: the first file found, so a damaged new one never falls back to a stale legacy copy.
function settings(settingsFiles) {
  const file = settingsFiles.find(isFile) || '';
  const values = file ? readSettledJson(file, { maxBytes: MAX_PACKAGE_BYTES }) : null;
  return { file, values: values && typeof values === 'object' && !Array.isArray(values) ? values : {} };
}

function extraEnv(value) {
  const env = {};
  for (const match of String(value || '').matchAll(/(?:^|\s)(BB_(?:GAME|USER|DATA)_DIR)=(?:"([^"]*)"|'([^']*)'|(\S+))/g)) env[match[1]] = match[2] ?? match[3] ?? match[4];
  return env;
}

// The player profile the launcher selected, when it is one it lists; Main otherwise.
function profileOf(values) {
  const listed = String(values.player_profiles || '').split('|').map((name) => name.trim()).filter(Boolean);
  const selected = typeof values.player_profile === 'string' ? values.player_profile : '';
  const known = listed.find((name) => name.toLowerCase() === selected.toLowerCase());
  if (!known || known.toLowerCase() === MAIN_PROFILE) return '';
  return PROFILE_NAME.test(known) && known.trim() === known ? known : null;
}

/*
  { gameDir, dataDir, userDir, settingsFile } as the engine sees them. `resolve` turns a setting into
  a local folder ('' when not allowed); `settingsFiles` is where each host keeps a launcher folder's
  settings.json. Settings naming another package give no folders: that package is its own entry.
*/
function dirs(root, { resolve, settingsFiles }) {
  const found = settings(SETTINGS_FOLDERS.flatMap((folder) => settingsFiles(folder)));
  const values = found.values;
  const none = { gameDir: '', dataDir: root, userDir: '', settingsFile: found.file };
  const portDir = typeof values.port_dir === 'string' && values.port_dir.trim() ? resolve(values.port_dir) : '';
  if (portDir && path.resolve(portDir).toLowerCase() !== path.resolve(root).toLowerCase()) return none;
  const extra = extraEnv(values.extra_env);
  const pick = (...candidates) => candidates.map((value) => (typeof value === 'string' && value.trim() ? resolve(value.trim()) : '')).find(Boolean) || '';
  const dataDir = pick(extra.BB_DATA_DIR) || root;
  const savesDir = pick(values.user_dir) || path.join(dataDir, 'user');
  const profile = profileOf(values);
  if (profile === null) return none;
  const userDir = pick(extra.BB_USER_DIR) || (profile ? path.join(savesDir, 'profiles', profile) : savesDir);
  const remembered = readSmall(path.join(runtimeFolder(root), 'game_dir.txt'), MAX_TEXT_BYTES).split(/\r?\n/).map((line) => line.trim()).find(Boolean);
  const gameDir = pick(extra.BB_GAME_DIR, values.game_dir, remembered);
  return { gameDir, dataDir, userDir, settingsFile: found.file };
}

module.exports = { isPackage, identify, dirs, runtimeFolder };
