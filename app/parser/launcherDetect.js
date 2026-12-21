'use strict';

/*
  Recognise official launcher installs (Steam, Ubisoft Connect, GOG Galaxy, Epic, Microsoft Store) by
  their on-disk markers so the broad "Unconfigured" scan skips them - they are already listed by the
  official sources. A cracked Uplay R2 install keeps launcher markers and can share the official DLL
  basename, so Goldberg-only capabilities/config distinguish it; Steam uses content markers too.
*/

const fs = require('fs');
const path = require('path');
const dirCache = require(path.join(__dirname, '..', 'util', 'dirCache.js'));
const unrealLayout = require(path.join(__dirname, '..', 'util', 'unrealLayout.js'));
const electronLayout = require(path.join(__dirname, '..', 'util', 'electronLayout.js'));
const linuxLaunchers = require(path.join(__dirname, '..', 'util', 'linuxLaunchers.js'));
const { pathKey } = require(path.join(__dirname, '..', 'util', 'winHosts.js'));
const { hasEmulatorEvidence } = require(path.join(__dirname, 'uplayR2Loader.js'));

const GOG_GAME_FILE = /^goggame-\d+\.(?:info|id)$/i;
const STEAM_API_DLL = /^steam_api(?:64)?\.dll$/i;
const RUNE_EPIC_CONFIG = /^epic_emu\.ini$/i;
const RUNE_EPIC_DLL = /^eossdk-win(?:32|64)-shipping\.dll$/i;
const RUNE_EPIC_BACKUP = /^eossdk-win(?:32|64)-shipping\.(?:cdx|rne)$/i;

/*
  Strings a Goldberg / GSE / SmartSteamEmu build reads at runtime. Neither Valve's steam_api dll nor
  an emulated one carries version-resource metadata, so the file name and the folder it sits in prove
  nothing - these markers are what actually tells a replaced dll from the original.
*/
const EMULATED_DLL_MARKERS = ['steam_settings', 'Goldberg', 'GSE Saves', 'SmartSteamEmu', 'ColdClientLoader'];
const MARKER_OVERLAP = Math.max(...EMULATED_DLL_MARKERS.map((m) => m.length)) - 1;

function listEntries(dir) {
  return dirCache.readdir(dir);
}

// Read the dll in chunks: a GSE build is over 10 MB and there is no reason to hold one in memory.
// Chunks overlap by the longest marker so a hit that straddles a boundary is still found.
function dllIsEmulated(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const chunk = Buffer.alloc(Math.min(size, 256 * 1024));
    let position = 0;
    let carry = '';
    while (position < size) {
      const read = fs.readSync(fd, chunk, 0, chunk.length, position);
      if (read <= 0) break;
      const text = carry + chunk.toString('latin1', 0, read);
      if (EMULATED_DLL_MARKERS.some((marker) => text.includes(marker))) return true;
      carry = text.slice(-MARKER_OVERLAP);
      position += read;
    }
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        /* ignore */
      }
    }
  }
}

// Shallow on purpose: the dll sits next to the binary (`bin/win64`, `Game_Data/Plugins/x86_64`), and
// this only has to answer "was this Steam install tampered with", not map the whole tree.
function hasEmulatedSteamApi(gameDir, depth = 0) {
  const entries = listEntries(gameDir);
  if (!entries) return false;
  for (const entry of entries) {
    if (entry.isFile() && STEAM_API_DLL.test(entry.name) && dllIsEmulated(path.join(gameDir, entry.name))) return true;
  }
  if (depth >= 3) return false;
  for (const entry of entries) {
    if (entry.isDirectory() && entry.name.toLowerCase() !== 'steam_settings' && hasEmulatedSteamApi(path.join(gameDir, entry.name), depth + 1)) return true;
  }
  return false;
}

/*
  Whether the game's steam_api dll was replaced, the ones past that walk included: a packaged Unreal
  build keeps it six levels down, an Electron game in its native Steam module.
*/
const runsEmulatedSteamApi = (gameDir) =>
  hasEmulatedSteamApi(gameDir) || [...unrealLayout.steamworksDlls(gameDir), ...electronLayout.nativeModuleDlls(gameDir)].some(dllIsEmulated);

function hasRuneEpicMarker(entries) {
  const files = entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
  return (
    files.some((name) => RUNE_EPIC_CONFIG.test(name)) &&
    files.some((name) => RUNE_EPIC_DLL.test(name)) &&
    files.some((name) => RUNE_EPIC_BACKUP.test(name))
  );
}

function runeEpicAppName(gameDir) {
  try {
    const text = fs.readFileSync(path.join(gameDir, 'epic_emu.ini'), 'utf8');
    const match = /^\s*AppName\s*=\s*(\S.*?)\s*$/im.exec(text);
    return match ? match[1].trim() : '';
  } catch {
    return '';
  }
}

/*
  Games Steam itself installed, keyed by their `installdir`, for one `steamapps` folder. The folder's
  own mtime changes whenever a manifest is added or removed, so it is enough to key the cache on.
*/
const manifestCache = new Map();

function steamManagedNames(steamapps) {
  const key = steamapps.toLowerCase();
  let stamp;
  try {
    stamp = String(fs.statSync(steamapps).mtimeMs);
  } catch {
    return null;
  }
  const cached = manifestCache.get(key);
  if (cached && cached.stamp === stamp) return cached.names;

  const names = new Map();
  let files;
  try {
    files = fs.readdirSync(steamapps).filter((name) => /^appmanifest_\d+\.acf$/i.test(name));
  } catch {
    return null;
  }
  for (const file of files) {
    try {
      const manifest = fs.readFileSync(path.join(steamapps, file), 'utf8');
      const installDir = /"installdir"\s+"([^"]+)"/i.exec(manifest);
      if (installDir) names.set(installDir[1].trim().toLowerCase(), (/(\d+)/.exec(file) || [])[1]);
    } catch {
      /* skip one unreadable manifest */
    }
  }
  manifestCache.set(key, { stamp, names });
  return names;
}

/*
  The appid of the game Steam installed in this folder, or null. File contents cannot prove a real
  install - every Steam game ships steam_api64.dll and many ship steam_appid.txt too, the same
  markers the emulator scan keys on. The appmanifest is the authority: it names the folder it owns.
*/
function steamLibraryAppid(gameDir) {
  let current = path.resolve(gameDir);
  // Accept a folder nested inside the install (`common/GarrysMod/bin/win64`), not just its root.
  for (let i = 0; i < 4; i++) {
    const parent = path.dirname(current);
    if (!parent || parent === current) return null;
    if (path.basename(parent).toLowerCase() === 'common') {
      const steamapps = path.dirname(parent);
      if (path.basename(steamapps).toLowerCase() !== 'steamapps') return null;
      const names = steamManagedNames(steamapps);
      return (names && names.get(path.basename(current).toLowerCase())) || null;
    }
    current = parent;
  }
  return null;
}

// True when the folder is owned by an official launcher (and therefore must not be offered as an
// unconfigured/local game, nor promoted as a Uplay R2 emulated install).
function isOfficialLauncherInstall(gameDir) {
  if (!gameDir || !fs.existsSync(gameDir)) return false;
  const entries = listEntries(gameDir);
  if (!entries) return false;

  const names = new Set(entries.map((e) => e.name));

  // RUNE Epic repacks retain .egstore from the original install, but replace the launcher runtime
  // with an emulator and epic_emu.ini. Let the unconfigured scanner surface these installs.
  if (hasRuneEpicMarker(entries)) return false;

  // Steam owns this folder per its own manifest. Same shape as the Ubisoft case below: a game
  // cracked in place keeps the manifest but runs on a replaced steam_api dll, so keep that one.
  if (steamLibraryAppid(gameDir) && !runsEmulatedSteamApi(gameDir)) return true;

  // Official Ubisoft games can ship the same uplay/upc R2 DLL basenames as the emulator. Only
  // Goldberg-specific loader/config capability evidence can override launcher ownership here.
  const hasUplayMarker =
    names.has('uplay_install.state') || names.has('uplay_install.manifest') || names.has('upc.cfg');
  if (hasUplayMarker) {
    try {
      if (hasEmulatorEvidence(gameDir)) return false;
    } catch {
      /* if evidence detection fails, treat it as legit rather than risk a false positive */
    }
    return true;
  }

  if (entries.some((e) => e.isFile() && GOG_GAME_FILE.test(e.name))) return true;
  if (entries.some((e) => e.isDirectory() && e.name.toLowerCase() === '.egstore')) return true;
  if (names.has('AppxManifest.xml')) return true;

  return isLinuxStoreInstall(gameDir);
}

// Heroic and legendary install Epic, GOG and Amazon games without the `.egstore` marker the Epic
// launcher leaves; their own install lists say which folders are theirs.
function isLinuxStoreInstall(gameDir) {
  if (process.platform === 'win32') return false;
  const key = pathKey(gameDir);
  return linuxLaunchers.storeInstallDirs().some((dir) => pathKey(dir) === key);
}

module.exports = { isOfficialLauncherInstall, steamLibraryAppid, hasEmulatedSteamApi: runsEmulatedSteamApi, hasRuneEpicMarker, runeEpicAppName };
