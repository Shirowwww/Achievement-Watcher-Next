'use strict';

const fs = require('fs');
const path = require('path');
const { isDirectory } = require('./fsProbe.js');
const pe = require('./pe.js');

/*
  A Unity player loads its native plugins, steam_api among them, from <Game>_Data/Plugins/<arch>
  (Plugins itself on older players) before anything beside the exe. These are the folders that
  exist under `gameDir`, 64-bit first. Structural only: nothing is read beyond directory names.
*/
const PLUGIN_SUBDIRS = [['Plugins', 'x86_64'], ['Plugins', 'x86'], ['Plugins']];

function pluginDllDirs(gameDir) {
  if (!gameDir) return [];
  let entries;
  try {
    entries = fs.readdirSync(gameDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !/_data$/i.test(entry.name)) continue;
    for (const parts of PLUGIN_SUBDIRS) {
      const dir = path.join(gameDir, entry.name, ...parts);
      if (isDirectory(dir)) out.push(dir);
    }
  }
  return out;
}

const STEAM_API = { x64: 'steam_api64.dll', x86: 'steam_api.dll' };
const DATA_MARKERS = ['globalgamemanagers', 'data.unity3d', 'maindata'];

function namesIn(dir) {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

const steamApiIn = (dir) => namesIn(dir).filter((name) => Object.values(STEAM_API).includes(name.toLowerCase()));

// A player's <Game>_Data folder: no player loads a dll from it directly.
function isDataDir(dir) {
  return !!dir && /_data$/i.test(path.basename(dir)) && namesIn(dir).some((name) => DATA_MARKERS.includes(name.toLowerCase()));
}

// The Plugins folder a player reads: the one the release has, else the one of the game's architecture.
function pluginTarget(dataDir, stray) {
  const exeArch = pe.exeArch(dataDir.replace(/_data$/i, '.exe'));
  const arch = exeArch || (stray.some((name) => name.toLowerCase() === STEAM_API.x64) ? 'x64' : 'x86');
  const plugins = path.join(dataDir, 'Plugins');
  const own = path.join(plugins, arch === 'x64' ? 'x86_64' : 'x86');
  const flat = !isDirectory(own) && namesIn(plugins).some((name) => /\.dll$/i.test(name));
  return { dir: flat ? plugins : own, file: STEAM_API[arch] };
}

/*
  Steam dlls dropped in <Game>_Data itself, with none in Plugins or beside the exe: the game loads
  no steam_api at all. Returns [{ dir, target }], the folder at fault and the one the game reads.
*/
function strayDllDirs(gameDir) {
  if (!gameDir || steamApiIn(gameDir).length > 0 || pluginDllDirs(gameDir).some((dir) => steamApiIn(dir).length > 0)) return [];
  return namesIn(gameDir)
    .map((name) => path.join(gameDir, name))
    .filter((dir) => isDataDir(dir) && steamApiIn(dir).length > 0)
    .map((dir) => ({ dir, target: pluginTarget(dir, steamApiIn(dir)).dir }));
}

/*
  Copies a stray setup (its dll, the .bak and steam_settings) into the Plugins folders among `dirs`,
  so a fix then finds an ordinary install. Nothing there is overwritten, and the stray files stay.
  Returns the dlls it placed.
*/
function placeStraySetup(dirs = []) {
  const placed = [];
  for (const dir of dirs) {
    const parts = path.resolve(dir).split(path.sep);
    const at = parts.findLastIndex((part) => part.toLowerCase() === 'plugins');
    const dataDir = at > 0 ? parts.slice(0, at).join(path.sep) : '';
    if (!isDataDir(dataDir) || steamApiIn(dir).length > 0) continue;
    const stray = strayDllDirs(path.dirname(dataDir)).find((entry) => path.resolve(entry.target) === path.resolve(dir));
    if (!stray) continue;
    const { file } = pluginTarget(dataDir, steamApiIn(dataDir));
    fs.mkdirSync(dir, { recursive: true });
    for (const name of namesIn(dataDir)) {
      const wanted = [file, `${file}.bak`].includes(name.toLowerCase());
      if (!wanted && name.toLowerCase() !== 'steam_settings') continue;
      const to = path.join(dir, name);
      fs.cpSync(path.join(dataDir, name), to, { recursive: true, force: false });
      if (name.toLowerCase() === file) placed.push(to);
    }
  }
  return placed;
}

module.exports = { pluginDllDirs, isDataDir, strayDllDirs, placeStraySetup };
