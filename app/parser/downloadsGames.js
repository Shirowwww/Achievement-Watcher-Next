'use strict';

const fs = require('fs');
const path = require('path');
const dirCache = require(path.join(__dirname, '..', 'util', 'dirCache.js'));
const { hostPath, pathKey, xdgUserDir, SHELL_FOLDERS_KEY } = require(path.join(__dirname, '..', 'util', 'winHosts.js'));
const { appHosts } = require(path.join(__dirname, '..', 'util', 'appHosts.js'));

/*
  The Downloads folder holds games people extract and play in place, next to installers, archives
  and tools. Unlike a games library, a folder there is a game only on evidence: an emulator or crack
  file, a store runtime or an engine layout, beside an executable that is not an installer. Only the
  direct children and their own subfolders are looked at.
*/

// Windows' Downloads known folder; it can be moved, and then only this value knows where.
const DOWNLOADS_FOLDER_ID = '{374DE290-123F-4565-9164-39C4925E467B}';

// Subfolders that are the game's own binaries, read together with the game folder above them.
const ENGINE_CHILD = /^(?:x64|x86|x86_64|win32|win64|bin|bin32|bin64|binaries)$/i;

// Files a game ships and a download never does: crack and store runtimes beside the executable.
const RUNTIME_FILES = new Set([
  'onlinefix64.dll',
  'onlinefix.ini',
  'cream_api.ini',
  'universelan.ini',
  'upc_r2_loader.dll',
  'upc_r2_loader64.dll',
  'uplay_r1_loader.dll',
  'uplay_r1_loader64.dll',
  'uplay_r2_loader.dll',
  'uplay_r2_loader64.dll',
  'eossdk-win32-shipping.dll',
  'eossdk-win64-shipping.dll',
  'galaxy.dll',
  'galaxy64.dll',
]);

// The Downloads folder of one host: the shell folder, else <home>/Downloads; XDG on native Linux.
function hostDownloads(host) {
  if (host.kind === 'linux') return xdgUserDir({ env: process.env, home: host.env.USERPROFILE }, 'DOWNLOAD', 'Downloads');
  const shell = host.regValue('HKCU', SHELL_FOLDERS_KEY, DOWNLOADS_FOLDER_ID);
  return (shell && host.localPath(shell)) || hostPath(host, 'USERPROFILE', 'Downloads');
}

function realKey(dir) {
  try {
    return pathKey(fs.realpathSync(dir));
  } catch {
    return pathKey(dir);
  }
}

// Every host's Downloads folder that exists, once: a Wine prefix's usually links to the home one.
function downloadsFolders(hosts = appHosts()) {
  const folders = [];
  const seen = new Set();
  for (const host of hosts) {
    let dir = null;
    try {
      dir = hostDownloads(host);
    } catch {
      dir = null; // an unreadable shell folder is "unknown", not a failed search
    }
    if (!dir || !dirCache.readdir(dir, { track: false })) continue;
    const key = realKey(dir);
    if (seen.has(key)) continue;
    seen.add(key);
    folders.push(dir);
  }
  return folders;
}

function isDownloadsFolder(dir, folders = module.exports.downloadsFolders()) {
  const key = realKey(dir);
  return folders.some((folder) => realKey(folder) === key);
}

function hasGameMarker(entries) {
  const goldberg = require(path.join(__dirname, 'goldberg.js'));
  const names = entries.map((entry) => ({ entry, lower: entry.name.toLowerCase() }));
  const isDataDir = ({ entry, lower }) => entry.isDirectory() && lower.endsWith('_data');
  return names.some(({ entry, lower }) => {
    if (entry.isDirectory()) return lower === 'steam_settings' || lower === 'engine';
    if (!entry.isFile()) return false;
    if (goldberg.APPID_CONFIG_FILES.has(lower) || goldberg.EMU_DLL_NAMES.includes(lower) || RUNTIME_FILES.has(lower)) return true;
    if (/^goggame-\d+\.info$/.test(lower) || lower.endsWith('.pck')) return true;
    return lower === 'unityplayer.dll' && names.some(isDataDir);
  });
}

// A game folder: a marker in it or its engine subfolders, and a game executable in one of them.
function isGameFolder(dir) {
  const exeDetect = require(path.join(__dirname, 'exeDetect.js'));
  const entries = dirCache.readdir(dir, { track: false });
  if (!entries) return false;
  const places = [{ dir, entries }];
  for (const entry of entries) {
    if (!entry.isDirectory() || !ENGINE_CHILD.test(entry.name)) continue;
    const child = path.join(dir, entry.name);
    const childEntries = dirCache.readdir(child, { track: false });
    if (childEntries) places.push({ dir: child, entries: childEntries });
  }
  if (!places.some((place) => hasGameMarker(place.entries))) return false;
  return places.some((place) => !!exeDetect.shallowGameExe(place.dir));
}

/*
  The game folders of one Downloads folder: a child that is a game, else the game folders directly
  inside it (an archive extracted into a folder of its own name). Nothing deeper is read.
*/
function gameFoldersIn(root) {
  const found = [];
  // Not tracked: every new download changes this folder, and the scan fingerprint would then force a
  // full rescan at each start. A game extracted here shows at the next full scan, or once it runs.
  for (const entry of dirCache.readdir(root, { track: false }) || []) {
    if (!entry.isDirectory()) continue;
    const child = path.join(root, entry.name);
    if (isGameFolder(child)) {
      found.push(child);
      continue;
    }
    for (const sub of dirCache.readdir(child, { track: false }) || []) {
      if (!sub.isDirectory() || ENGINE_CHILD.test(sub.name)) continue;
      const grandchild = path.join(child, sub.name);
      if (isGameFolder(grandchild)) found.push(grandchild);
    }
  }
  return found;
}

module.exports = { downloadsFolders, isDownloadsFolder, isGameFolder, gameFoldersIn, DOWNLOADS_FOLDER_ID };
