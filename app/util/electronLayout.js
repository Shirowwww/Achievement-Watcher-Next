'use strict';

/*
  Where an Electron or NW.js game keeps the Steam API dll it really loads. Such a game reaches Steam
  through a native Node module (greenworks, steamworks.js), and Windows resolves that module's
  steam_api(64).dll from the module's own folder first:

    <game>/resources/app/node_modules/steamworks.js/dist/win64/   steamworksjs.win32-x64-msvc.node
    <game>/resources/app/.webpack/main/native_modules/lib/        greenworks-win64.node, once webpack moved it
    <game>/lib/                                                   greenworks on NW.js

  Those folders sit four to six levels down, past every depth-limited walk in AW, so a fix applied
  to the game root wrote a dll the module never opens. Structural and bounded like unrealLayout.js:
  known relative paths, then a shallow walk that only enters node_modules packages named for Steam.
*/

const path = require('path');
const dirCache = require('./dirCache.js');
const { pathKey } = require('./winHosts.js');

const STEAM_API_DLLS = new Set(['steam_api.dll', 'steam_api64.dll']);
// A native Linux build of the module loads libsteam_api.so the same way.
const RUNTIME_NAMES = process.platform === 'win32' ? STEAM_API_DLLS : new Set([...STEAM_API_DLLS, 'libsteam_api.so']);
const STEAM_MODULE = /steam|greenworks/i;
// Only seeded where the module is a Windows one: a dll beside a Linux or macOS build runs nothing.
const OTHER_OS_MODULE = /linux|darwin|osx|macos/i;

// An Electron app is resources/app (or app.asar, whose native modules are unpacked beside it).
const ELECTRON_ROOTS = [
  ['resources', 'app'],
  ['resources', 'app.asar.unpacked'],
];
const NW_MARKERS = new Set(['nw.dll', 'nw_elf.dll', 'package.nw']);
const NW_ROOTS = [['lib'], ['node_modules'], ['package.nw']];

// Read before the walk, so an app whose assets fill the walk's budget still finds its module.
const KNOWN_MODULE_DIRS = [
  ['.webpack', 'main', 'native_modules', 'lib'],
  ['.webpack', 'main', 'native_modules', 'dist', 'win64'],
  ['.webpack', 'main', 'native_modules'],
  ['node_modules', 'greenworks', 'lib'],
  ['node_modules', 'steamworks.js', 'dist', 'win64'],
  ['lib'],
];
const WALK_DEPTH = 5;
const WALK_MAX_DIRS = 300;

function entriesOf(dir) {
  return dirCache.readdir(dir) || [];
}

// Case-insensitive, so a build extracted on a case-sensitive share still matches; '' when missing.
function resolveChain(root, chain) {
  let current = root;
  for (const name of chain) {
    const wanted = name.toLowerCase();
    const match = entriesOf(current).find((entry) => entry.isDirectory() && entry.name.toLowerCase() === wanted);
    if (!match) return '';
    current = path.join(current, match.name);
  }
  return current;
}

function holdsRuntime(entries) {
  return entries.some((entry) => entry.isFile() && RUNTIME_NAMES.has(entry.name.toLowerCase()));
}

// The folders a game's Node runtime is unpacked in, or none when it is neither Electron nor NW.js.
function appRoots(gameDir) {
  const electron = ELECTRON_ROOTS.map((chain) => resolveChain(gameDir, chain)).filter(Boolean);
  const isNw = entriesOf(gameDir).some((entry) => NW_MARKERS.has(entry.name.toLowerCase()));
  const nw = isNw ? NW_ROOTS.map((chain) => resolveChain(gameDir, chain)).filter(Boolean) : [];
  return [...electron, ...nw];
}

/*
  A folder a native Steam module loads its dll from: a steam_api dll beside a .node module (or beside
  a steam_settings a release put there), or a Steam module whose dll is gone. That last one counts
  only while the game root holds no steam_api dll, which the module would then find through the
  current directory: a working root setup is left as it is.
*/
function isModuleDir(entries, rootHasRuntime) {
  const files = entries.filter((entry) => entry.isFile()).map((entry) => entry.name.toLowerCase());
  const modules = files.filter((name) => name.endsWith('.node'));
  if (holdsRuntime(entries)) return modules.length > 0 || entries.some((entry) => entry.isDirectory() && entry.name.toLowerCase() === 'steam_settings');
  if (rootHasRuntime) return false;
  return modules.some((name) => STEAM_MODULE.test(name) && !OTHER_OS_MODULE.test(name));
}

// In node_modules only packages named for Steam are entered: a real app holds thousands of others.
function childrenToWalk(dir, entries) {
  const name = path.basename(dir).toLowerCase();
  const parent = path.basename(path.dirname(dir)).toLowerCase();
  const inScope = name.startsWith('@') && parent === 'node_modules';
  return entries
    .filter((entry) => entry.isDirectory() && entry.name.toLowerCase() !== 'steam_settings')
    .filter((entry) => {
      if (name === 'node_modules') return entry.name.startsWith('@') || STEAM_MODULE.test(entry.name);
      return !inScope || STEAM_MODULE.test(entry.name);
    })
    .map((entry) => path.join(dir, entry.name));
}

function walkRoot(root, visit, budget) {
  const queue = [{ dir: root, depth: 0 }];
  while (queue.length > 0 && budget.left > 0) {
    const { dir, depth } = queue.shift();
    budget.left -= 1;
    const entries = entriesOf(dir);
    visit(dir, entries);
    if (depth >= WALK_DEPTH) continue;
    for (const child of childrenToWalk(dir, entries)) queue.push({ dir: child, depth: depth + 1 });
  }
}

// The 64-bit folder first: readdir order would otherwise put a 32-bit copy in front.
function sixtyFourFirst(found) {
  const rank = ({ dir, entries }) => (/64/.test(path.basename(dir)) || entries.some((entry) => entry.isFile() && entry.name.toLowerCase() === 'steam_api64.dll') ? 0 : 1);
  return found.sort((left, right) => rank(left) - rank(right)).map((entry) => entry.dir);
}

// The folders under `gameDir` that a native Steam module loads steam_api from, 64-bit first.
function nativeModuleDllDirs(gameDir) {
  if (!gameDir) return [];
  const root = path.resolve(gameDir);
  const roots = appRoots(root);
  if (roots.length === 0) return [];
  const rootHasRuntime = holdsRuntime(entriesOf(root));
  const seen = new Set();
  const found = [];
  const visit = (dir, entries) => {
    const key = pathKey(dir);
    if (seen.has(key)) return;
    seen.add(key);
    if (isModuleDir(entries, rootHasRuntime)) found.push({ dir, entries });
  };
  for (const start of roots) {
    for (const chain of KNOWN_MODULE_DIRS) {
      const dir = resolveChain(start, chain);
      if (dir) visit(dir, entriesOf(dir));
    }
  }
  const budget = { left: WALK_MAX_DIRS };
  for (const start of roots) walkRoot(start, visit, budget);
  return sixtyFourFirst(found);
}

// The steam_api files sitting in those folders, in the same order.
function nativeModuleDlls(gameDir) {
  const out = [];
  for (const dir of nativeModuleDllDirs(gameDir)) {
    for (const entry of entriesOf(dir)) {
      if (entry.isFile() && RUNTIME_NAMES.has(entry.name.toLowerCase())) out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

module.exports = { nativeModuleDllDirs, nativeModuleDlls };
