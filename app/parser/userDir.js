'use strict';

const path = require('path');
const appPath = path.join(__dirname, '../');
const ini = require('../util/ini');
const parentFind = require('../util/findUp');
const { mapLimit } = require('../util/onboardingDetect.js');
const { lazyRequire } = require('../util/lazyRequire.js');
const glob = lazyRequire('fast-glob');
const fs = require('fs');
const { writeFileAtomicSync, readFileRetrySync, existsSettledSync, readJsonStoreSync, quarantineCorruptFile } = require('../util/replaceFile.js');
const { canonicalSteamAppid } = require('../util/steamAppid.js');
const saveRoots = require(path.join(appPath, 'parser/saveRoots.js'));
const { appHosts, documentsFolders, documentsFor } = require(path.join(appPath, 'util/appHosts.js'));
const { hostPath, hostFor, pathKey, expandKnownVariables } = require(path.join(appPath, 'util/winHosts.js'));
const { xdgAppDirs } = require(path.join(appPath, 'util/xdgAppDirs.js'));
const { isDirectory } = require(path.join(appPath, 'util/fsProbe.js'));
const unrealLayout = require(path.join(appPath, 'util/unrealLayout.js'));
const portFinder = require(path.join(appPath, 'parser/portFinder.js'));

const { userDirFile, parseUserDirEntries, withUnshownFolders } = require('./userDirEntries.js');

let file;
// Set by the screens that edit the list (getEntries), not by the scans (get): a list shown empty is not one to save.
let lastReadFailed = false;
// The stored folders that screen could not show: every save keeps them until the list is shown again.
let unshown = null;

module.exports.setUserDataPath = async (p) => {
  const next = userDirFile(p);
  if (next !== file) {
    lastReadFailed = false;
    unshown = null;
  }
  file = next;
};

const steam_emu_cfg_file_supported = [
  'ALI213.ini',
  'valve.ini',
  'hlm.ini',
  'ds.ini',
  'steam_api.ini',
  'SteamConfig.ini',
  'tenoke.ini',
  'UniverseLAN.ini',
  // CODEX/RUNE and the CPY variant. Their default save root (%PUBLIC%\Documents\Steam\<SOURCE>) is
  // already scanned, but a PORTABLE release never writes there: it keeps that same tree inside the
  // game folder instead, so nothing was discovered and the game was absent from the library
  // entirely - no card, no 0% entry, indistinguishable from a game that was never installed.
  'steam_emu.ini',
  'cpy.ini',
];

// Scene-emulator save roots, relative to the folder holding the emulator config. A portable release
// keeps the same layout it would otherwise write to %PUBLIC%\Documents\Steam, so these are the
// shapes actually seen on disk, most specific first.
const PORTABLE_SCENE_SAVE_DIRS = [
  path.join('Steam', 'RUNE'),
  path.join('Steam', 'CODEX'),
  path.join('Steam', 'CPY'),
  path.join('Documents', 'Steam', 'RUNE'),
  path.join('Documents', 'Steam', 'CODEX'),
  'RUNE',
  'CODEX',
  // TENOKE's own folder: some of its releases ship no tenoke.ini to key it on (issue #239).
  'SteamData',
  'SteamEmu',
  'Saves',
  'Save',
];

// The source a save folder is listed under, from the folder's own name.
function sceneSourceOfPath(relative) {
  if (/rune/i.test(relative)) return 'Rune';
  if (/codex/i.test(relative)) return 'Codex';
  return /^steamdata$/i.test(path.basename(relative)) ? 'TENOKE' : 'Steam-emulator';
}

// The unlock-state files steam.getAchievementsFromFile() knows how to read. Used to tell a real save
// folder from a folder that merely happens to be named right.
const SCAN_BELOW_CONCURRENCY = 6;
const SCENE_SAVE_FILES = ['achievements.ini', 'achievements.json', 'Achievements.ini', 'stats.ini', 'achiev.ini', 'user_stats.ini'];

function hasSceneSaveFile(dir) {
  try {
    if (!fs.statSync(dir).isDirectory()) return false;
  } catch {
    return false;
  }
  return SCENE_SAVE_FILES.some((name) => {
    try {
      return fs.statSync(path.join(dir, name)).isFile();
    } catch {
      return false;
    }
  });
}

// Where a portable CODEX/RUNE release keeps its unlock state, for `appid`. Every known layout is
// probed with the appid folder appended and again without it. Returns { path, source }, or null.
function findSceneSaveDir(dir, appid) {
  if (!dir || !appid) return null;
  const candidates = [];
  const push = (base, source) => {
    if (!base) return;
    candidates.push({ path: path.join(base, String(appid)), source });
    candidates.push({ path: base, source });
  };
  for (const relative of PORTABLE_SCENE_SAVE_DIRS) {
    push(path.join(dir, relative), sceneSourceOfPath(relative));
  }
  push(dir, 'Steam-emulator');
  for (const root of saveRoots.defaultSteamEmuSaveRoots({ existingOnly: true })) {
    push(root, sceneSourceOfPath(path.basename(root)));
  }

  const seen = new Set();
  for (const candidate of candidates) {
    const key = path.resolve(candidate.path).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (hasSceneSaveFile(candidate.path)) return candidate;
  }
  return null;
}

// The save trees a portable release creates beside its emulator config, as opposed to the loose
// "Saves"-like names findSceneSaveDir also accepts once a readable file sits in them.
const PORTABLE_SCENE_TREES = [path.join('Steam', 'RUNE'), path.join('Steam', 'CODEX'), path.join('Steam', 'CPY'), 'RUNE', 'CODEX'];

// Named after the source root itself (Steam\RUNE, Steam\CODEX), never a parent that merely contains the word.
function sceneSourceOf(root) {
  const name = path.basename(root);
  return /^rune$/i.test(name) ? 'Rune' : /^(codex|cpy)$/i.test(name) ? 'Codex' : 'Steam-emulator';
}

// CODEX and RUNE head steam_emu.ini with "### Game data is stored at %SystemDrive%\Users\Public\
// Documents\Steam\RUNE\<appid>". Returns that folder with its variables expanded, or null.
function readSceneSaveNote(configFile, appid) {
  let text;
  try {
    text = fs.readFileSync(configFile, 'utf8');
  } catch {
    return null;
  }
  const match = text.match(/game data is stored at[ \t]+(\S.*?)[ \t]*$/im);
  if (!match) return null;
  const noted = match[1].replace(/[\\/]+$/, '');
  // The line ends in the appid itself or in a placeholder such as <appid>; either way the folder
  // above it is the source root the game's own folder goes under. It is a Windows path on Linux too.
  const root = /^\d+$|[<{%]/.test(path.win32.basename(noted)) ? path.win32.dirname(noted) : noted;
  const expanded = expandKnownVariables(root, (name) => process.env[name]);
  const local = expanded === null ? null : sceneNoteLocalPath(expanded, configFile);
  return local ? path.join(local, String(appid)) : null;
}

// On Linux the noted folder is read inside the Wine prefix the release sits in (see util/winHosts.js).
function sceneNoteLocalPath(notedPath, configFile) {
  if (process.platform === 'win32') return path.isAbsolute(notedPath) ? notedPath : null;
  const unix = notedPath.replace(/\\/g, '/');
  if (path.isAbsolute(unix)) return unix;
  const host = hostFor(path.dirname(configFile));
  return (host && host.localPath(notedPath)) || null;
}

// Where a CODEX/RUNE release will write before it has written anything, for `dir`, the folder
// holding steam_emu.ini or cpy.ini. A portable tree already beside the config wins, then the folder
// the config's header names, then the default %PUBLIC%\Documents\Steam\RUNE. Returns
// { path, source }, or null when `dir` holds no scene config or nothing can be named.
function sceneSaveFallback(dir, appid) {
  if (!dir || !appid) return null;
  const config = ['steam_emu.ini', 'cpy.ini'].map((name) => path.join(dir, name)).find((file) => fs.existsSync(file));
  if (!config) return null;
  const portable = PORTABLE_SCENE_TREES.map((relative) => path.join(dir, relative)).find(isDirectory);
  if (portable) return { path: path.join(portable, String(appid)), source: sceneSourceOf(portable) };
  const noted = readSceneSaveNote(config, appid);
  if (noted) return { path: noted, source: sceneSourceOf(path.dirname(noted)) };
  const publicRoot = saveRoots.publicSceneSaveRoot(dir);
  return publicRoot ? { path: path.join(publicRoot, String(appid)), source: 'Rune' } : null;
}

const RUNE_ORIGINALS = ['steam_api64.rne', 'steam_api.rne'];

// The save folder a RUNE release in `dir` will create for `appid`, or null without RUNE's own mark (its
// folder in the ini header, or its copy of Valve's dll): sceneSaveFallback's last default is a guess.
// An ini running the game under another appid writes elsewhere.
function runeSaveFolder(dir, appid) {
  if (!dir || !appid) return null;
  const config = path.join(dir, 'steam_emu.ini');
  let text;
  try {
    text = fs.readFileSync(config, 'utf8');
  } catch {
    return null;
  }
  const runsAs = text.match(/^\s*app_?id\s*=\s*(\d+)/im);
  if (runsAs && canonicalSteamAppid(runsAs[1]) !== canonicalSteamAppid(appid)) return null;
  if (!readSceneSaveNote(config, appid) && !RUNE_ORIGINALS.some((name) => fs.existsSync(path.join(dir, name)))) return null;
  const save = sceneSaveFallback(dir, appid);
  return save && save.source === 'Rune' ? save.path : null;
}

const ALI213_CONFIGS = ['ALI213.ini', 'valve.ini', 'SteamConfig.ini'];

// The first folder at or above `dir` holding `relative`: the loader writes beside the game's own
// working folder, which can sit above its config.
function folderAbove(dir, relative) {
  for (let current = path.resolve(dir); ; current = path.dirname(current)) {
    if (isDirectory(path.join(current, relative))) return current;
    if (path.dirname(current) === current) return null;
  }
}

/*
  Where an ALI213-style loader (ALI213.ini, valve.ini or SteamConfig.ini with [Settings]) keeps its
  Achievements.Bin, for the folder holding that config: SaveType 0 in Profile\<PlayerName>\Stats
  beside the game, 1 in Documents\VALVE\<appid>\<PlayerName>\Stats, none in Profile\Stats.
  `predict` names the folder before the first unlock creates it, as the library scan of an installed
  game must (#247). Returns { appid, path, source: 'ALI213' }, or null.
*/
function ali213SaveDir(dir, { predict = false } = {}) {
  if (!dir) return null;
  let settings = null;
  for (const name of ALI213_CONFIGS) {
    try {
      settings = ini.parse(fs.readFileSync(path.join(dir, name), 'utf8')).Settings || null;
    } catch {
      settings = null;
    }
    if (settings) break;
  }
  if (!settings || !settings.AppID) return null;
  const appid = String(settings.AppID).trim();
  const player = settings.PlayerName ? String(settings.PlayerName).trim() : '';
  const besideGame = (relative) => {
    const base = folderAbove(dir, relative);
    if (base) return path.join(base, relative);
    return predict ? path.join(dir, relative) : null;
  };
  let savePath = null;
  if (player && settings.SaveType == 0) {
    savePath = besideGame(path.join('Profile', player, 'Stats'));
  } else if (player && settings.SaveType == 1) {
    const documents = documentsFor(dir);
    savePath = documents ? path.join(documents, 'VALVE', appid, player, 'Stats') : null;
  } else if (!settings.SaveType) {
    savePath = besideGame(path.join('Profile', 'Stats'));
  }
  return savePath ? { appid, path: savePath, source: 'ALI213' } : null;
}

const STEAMFIX_DLL = /^steamfix(32|64)?\.dll$/i;

/*
  Where FreeTP.Org's SteamFix (SteamFix64.dll) keeps a game's Achievements.ini: FreeTP\UserData in the
  game folder, or beside an Unreal game's real executable (<Project>/Binaries/Win64), one section per
  unlocked achievement. Named before the first unlock when the dll is there.
  Returns { path, source: 'SteamFix' }, or null.
*/
function steamFixSaveDir(dir) {
  const saves = (dir ? unrealLayout.executableDirs(dir) : []).map((folder) => ({ folder, path: path.join(folder, 'FreeTP', 'UserData') }));
  const found = saves.find((save) => isDirectory(save.path)) || saves.find((save) => fileNames(save.folder).some((name) => STEAMFIX_DLL.test(name)));
  return found ? { path: found.path, source: 'SteamFix' } : null;
}

function fileNames(dir) {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

// The Steam AppID SteamFix.ini states beside that save folder. Its other id is the one the game runs
// under, Spacewar (480), which names no game.
function steamFixAppid(dir) {
  const save = steamFixSaveDir(dir);
  if (!save) return '';
  const folder = path.dirname(path.dirname(save.path));
  const name = fileNames(folder).find((entry) => entry.toLowerCase() === 'steamfix.ini');
  if (!name) return '';
  try {
    const stated = fs.readFileSync(path.join(folder, name), 'utf8').match(/^\s*RealAppId\s*=\s*"?(\d+)/im);
    const appid = stated ? String(Number(stated[1])) : '';
    return appid === '0' || appid === '480' ? '' : appid;
  } catch {
    return '';
  }
}

// A portable release whose emulator config is missing, renamed or never shipped still keeps the save
// tree next to the game; this walks the known portable layouts and takes the appid from whichever
// folder actually holds a readable unlock file.
function collectPortableSceneSaves(dir) {
  const found = [];
  // The saves of a shared root belong to many games, none of which is installed there.
  const gameDir = saveRoots.isSharedSaveRoot(dir) ? undefined : dir;
  for (const relative of PORTABLE_SCENE_SAVE_DIRS) {
    const base = path.join(dir, relative);
    let entries;
    try {
      entries = fs.readdirSync(base, { withFileTypes: true });
    } catch {
      continue;
    }
    const source = /rune/i.test(relative) ? 'Rune' : /codex|cpy/i.test(relative) ? 'Codex' : 'Steam-emulator';
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      // Only a numeric Steam appid: a hex profile folder here belongs to a different emulator family.
      if (!/^\d{3,10}$/.test(entry.name)) continue;
      const candidate = path.join(base, entry.name);
      if (!hasSceneSaveFile(candidate)) continue;
      found.push({ appid: entry.name, source, data: { type: 'file', path: candidate, ...(gameDir ? { gameDir } : {}) } });
    }
  }
  return found;
}

// The same probe over a games LIBRARY: one level of game folders, each looked at as if it had been
// added directly. Bounded on purpose - a library root is routinely 100 GB and deep globbing it is
// what a user notices as "adding a folder hangs".
function collectPortableSceneSavesBelow(dir) {
  const result = [];
  const seen = new Set();
  const push = (records) => {
    for (const record of records) {
      const key = `${record.appid}|${path.resolve(record.data.path).toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(record);
    }
  };
  push(collectPortableSceneSaves(dir));
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return result;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    push(collectPortableSceneSaves(path.join(dir, entry.name)));
  }
  return result;
}

// Markers of an EA app (EA Desktop / Origin) release. Such a game keeps no Steam-shaped anything in
// its folder, since the achievement state lives with the EA account rather than on disk.
const EA_APP_MARKER_GLOBS = [
  '__Installer/installerdata.xml',
  'Support/mnfst.txt',
  '**/eadpsdk.json',
  '**/Activation.dll',
  '**/Activation64.dll',
  '**/EADesktop.exe',
  '**/EACoreServer.exe',
];

async function detectEaAppMarkers(dirpath) {
  try {
    return await glob(EA_APP_MARKER_GLOBS, { cwd: dirpath, onlyFiles: true, deep: 5, caseSensitiveMatch: false, suppressErrors: true });
  } catch {
    return [];
  }
}

const EMULATOR_BINARIES = ['rpcs3.exe', 'shadPS4.exe', 'shadps4.exe', 'kyty_emulator.exe', 'xenia.exe', 'xenia_canary.exe'];

// Steam emulators that keep a game's unlocks INSIDE the game folder rather than under %APPDATA%.
// Unlike their %APPDATA% cousins, the Watchdog never sees these unless the game folder is watched.
const IN_FOLDER_EMULATOR_CONFIGS = ['ALI213.ini', 'valve.ini', 'SteamConfig.ini', 'hlm.ini', 'ds.ini', 'steam_api.ini', 'steam_emu.ini'];

// Emulator folders Windows already knows about, with no file system search: "App Paths" is the key
// an installer writes, and the uninstall index carries an InstallLocation - both cover an emulator
// installed under a name no folder-name heuristic would think to probe. On Linux each Wine prefix's
// registry is read the same way (see util/winHosts.js).
function emulatorRootsFromRegistry(hosts = appHosts()) {
  const roots = [];
  for (const host of hosts) roots.push(...hostEmulatorRoots(host));
  return roots;
}

function hostEmulatorRoots(host) {
  const roots = [];
  const seen = new Set();
  const add = (value) => {
    const dir = String(value || '').trim().replace(/^"+|"+$/g, '');
    if (!dir) return;
    // Registry values are Windows paths whatever host reads them; App Paths stores the executable,
    // the uninstall index stores the folder.
    const normalized = /\.exe$/i.test(dir) ? path.win32.dirname(dir) : dir.replace(/[\\/]+$/, '');
    const key = path.win32.normalize(normalized).toLowerCase();
    if (!normalized || seen.has(key)) return;
    seen.add(key);
    const local = host.localPath(normalized);
    if (local) roots.push(local);
  };

  const APP_PATHS = 'Software/Microsoft/Windows/CurrentVersion/App Paths';
  for (const hive of ['HKCU', 'HKLM']) {
    for (const binary of EMULATOR_BINARIES) {
      try {
        add(host.regValue(hive, `${APP_PATHS}/${binary}`, ''));
      } catch {
        /* a missing key is the normal case */
      }
    }
  }

  const UNINSTALL_ROOTS = [
    ['HKLM', 'Software/Microsoft/Windows/CurrentVersion/Uninstall'],
    ['HKLM', 'Software/WOW6432Node/Microsoft/Windows/CurrentVersion/Uninstall'],
    ['HKCU', 'Software/Microsoft/Windows/CurrentVersion/Uninstall'],
  ];
  const EMULATOR_NAME = /^(?:(?:rpcs3|shadps4|xenia)\b|kyty)/i;
  for (const [hive, root] of UNINSTALL_ROOTS) {
    let keys = [];
    try {
      keys = host.regSubkeys(hive, root) || [];
    } catch {
      continue;
    }
    for (const key of keys) {
      // Match on the key name first: reading DisplayName for every installed program would be
      // hundreds of registry enumerations on an ordinary machine.
      if (!EMULATOR_NAME.test(key)) continue;
      try {
        add(host.regValue(hive, `${root}/${key}`, 'InstallLocation'));
      } catch {
        /* skip one unreadable entry */
      }
    }
  }

  return roots;
}

function isProbableAppIdFolderName(name) {
  const value = String(name || '').trim();
  if (!/^[0-9a-fA-F]+$/.test(value)) return false;
  if (/^7656\d{13}$/.test(value)) return false; // SteamID64 user folder, not a game appid.
  if (/^\d{12,}$/.test(value)) return false;
  if (value.length < 6 && /[a-f]/i.test(value)) return false;
  return true;
}


module.exports.get = async () => {
  return (await readEntries()).entries.filter((entry) => entry.enabled !== false);
};

module.exports.getEntries = async () => {
  const { entries, failed } = await readEntries();
  lastReadFailed = failed;
  unshown = null;
  return entries;
};

async function readEntries() {
  try {
    // Nothing is written here: a reader that takes a list for missing must not be able to empty it.
    if (!existsSettledSync(file)) return { entries: [], failed: false };
    const raw = readFileRetrySync(file, 'utf8');
    try {
      return { entries: parseUserDirEntries(JSON.parse(raw)), failed: false };
    } catch (parseErr) {
      // Genuine corruption (e.g. a write interrupted by a crash/power loss). A transient I/O lock
      // throws before JSON.parse and is handled by the outer catch - so we never quarantine a good
      // file just because antivirus/the indexer held it open for a moment.
      // Its bytes are kept as <file>.corrupt-<time> before a clean list replaces it. A file that
      // cannot be moved aside stays as it is: it is the only copy of the user's folders.
      const backup = quarantineCorruptFile(file);
      console.warn(`[userDir] corrupt config ${file} (${parseErr.message}); ${backup ? `kept as ${backup}, resetting` : 'could not move it aside, left as it is'}`);
      if (backup) {
        try { await module.exports.save([]); } catch {}
      }
      return { entries: [], failed: false };
    }
  } catch (err) {
    // I/O error (file locked, permission issue, …) - degrade to empty without destroying the file.
    console.warn(`[userDir] could not read ${file}: ${err.message}`);
    return { entries: [], failed: true };
  }
}

module.exports.save = async (data) => {
  if (lastReadFailed) unshown = parseUserDirEntries(readJsonStoreSync(file));
  lastReadFailed = false;
  writeFileAtomicSync(file, JSON.stringify(unshown ? withUnshownFolders(data, unshown, pathKey) : data, null, 2));
};

module.exports.find = async () => {
  return (await module.exports.findEntries()).map((entry) => entry.path);
};

// The files an achievement mod or a recompiled game is recognised by, at most four levels down.
const OWN_LAYOUT_FILES = [/(^|\/)MarkerPatch\.ini$/i, /(^|\/)MadnessPatch\.ini$/i, /(^|\/)ProtoAchievementsDisplay\.ini$/i,/(^|\/)SaveData\/Achievements\.json$/i, /(^|\/)achievements\/[^/]+\.toml$/i, /(^|\/)LADXHD\.exe$/i, /(^|\/)Link.s Awakening DX HD\.exe$/i];
const OWN_LAYOUT_GLOBS = ['**/MarkerPatch.ini', '**/MadnessPatch.ini', '**/ProtoAchievementsDisplay.ini','**/SaveData/Achievements.json', '**/achievements/*.toml', '**/LADXHD.exe', '**/Link?s Awakening DX HD.exe'];
// Emulator binaries and in-folder configs are looked for three levels down at most.
const NAMED_FILE_DEPTH = 3;

/*
  One walk of a game library answers the searches Smart Find makes there, each kept to the depth and
  spelling rules it had as a walk of its own: a library was read three times before. The files of
  recompiled ports (portFinder.js) come from the same walk.
*/
async function walkLibrary(root) {
  const patterns = [...EMULATOR_BINARIES, ...IN_FOLDER_EMULATOR_CONFIGS].map((name) => `**/${name}`).concat(OWN_LAYOUT_GLOBS, portFinder.GLOBS);
  const found = await glob(patterns, { cwd: root, deep: 4, onlyFiles: true, suppressErrors: true, caseSensitiveMatch: false });
  const walk = { emulator: [], inFolder: [], ownLayout: [], ports: portFinder.portFolders(root, found) };
  for (const relative of found) {
    const name = path.posix.basename(relative);
    const shallow = relative.split('/').length <= NAMED_FILE_DEPTH;
    const absolute = path.resolve(root, relative);
    if (shallow && EMULATOR_BINARIES.includes(name)) walk.emulator.push(absolute);
    if (shallow && IN_FOLDER_EMULATOR_CONFIGS.includes(name)) walk.inFolder.push(absolute);
    if (OWN_LAYOUT_FILES.some((pattern) => pattern.test(relative))) walk.ownLayout.push(absolute);
  }
  return walk;
}

// `onFound(entry)` hears of each folder as soon as it is found, so Smart Find can check it meanwhile.
module.exports.findEntries = async ({ onFound = null } = {}) => {
  const result = [];
  const addDetected = (dir, detector) => {
    if (!dir) return;
    const key = pathKey(dir);
    if (result.some((item) => pathKey(item.path) === key)) return;
    const entry = { path: dir, notify: true, origin: 'auto', enabled: true, detector };
    result.push(entry);
    if (onFound) onFound(entry);
  };
  for (const dir of saveRoots.defaultSteamEmuSaveRoots({ existingOnly: true, expandProgramDataSteam: true })) {
    addDetected(dir, 'Known achievement-data location');
  }

  // Console-emulator data has a few stable per-user locations, plus the XDG and Flatpak folders of
  // the Linux builds. RPCS3 additionally honours its own RPCS3_CONFIG_DIR, which is the only pointer
  // to a configuration root kept outside both the emulator folder and AppData.
  const consoleDirs = appHosts().flatMap((host) => [
    hostPath(host, 'APPDATA', 'rpcs3'),
    hostPath(host, 'LOCALAPPDATA', 'rpcs3'),
    hostPath(host, 'APPDATA', 'shadPS4'),
    hostPath(host, 'LOCALAPPDATA', 'shadPS4'),
    hostPath(host, 'LOCALAPPDATA', 'xenia'),
    hostPath(host, 'APPDATA', 'xenia'),
  ]);
  consoleDirs.push(...xdgAppDirs('rpcs3'), ...xdgAppDirs('shadps4'), ...xdgAppDirs('xenia'));
  // Xenia without portable.txt keeps its profiles and content under Documents\Xenia.
  consoleDirs.push(...documentsFolders().map((docs) => path.join(docs, 'Xenia')));
  for (const dir of [...consoleDirs, process.env.RPCS3_CONFIG_DIR]) {
    if (isDirectory(dir)) addDetected(dir, 'Known emulator data location');
  }

  // Where a portable emulator binary is looked for. Never a whole-drive walk: the installed-programs
  // registry, dedicated emulator folders (D:\Emulators, ...), then the detected game libraries.
  for (const dir of emulatorRootsFromRegistry()) {
    if (isDirectory(dir)) addDetected(dir, 'Installed emulator (registry)');
  }

  // Each library is walked once, starting as soon as it is known: the system drive's while the drive
  // query still runs. The walks are read in the order of the full list, so nothing found moves.
  const walkOf = new Map();
  const walkOnce = (root) => {
    const key = pathKey(root);
    if (!walkOf.has(key)) {
      const walking = walkLibrary(root);
      walking.catch(() => {}); // a head start nobody reads must not surface as an unhandled rejection
      walkOf.set(key, walking);
    }
    return walkOf.get(key);
  };
  const headStart = saveRoots
    .discoverLibraryRoots({ drives: saveRoots.systemDriveRoots() })
    .then((roots) => roots.forEach(walkOnce))
    .catch(() => {});
  const [libraryRoots, emulatorRoots] = await Promise.all([saveRoots.discoverLibraryRoots(), saveRoots.discoverEmulatorRoots()]);
  await headStart;
  const emulatorFinds = await Promise.all(
    emulatorRoots.map((root) => glob(EMULATOR_BINARIES.map((name) => `**/${name}`), { cwd: root, deep: 3, onlyFiles: true, absolute: true, suppressErrors: true }))
  );
  for (const found of emulatorFinds) {
    // fast-glob returns posix separators even on Windows; resolve so this matches the native-path
    // folders already claimed elsewhere (gameDir, linked exes) instead of shadowing them.
    for (const filepath of found) addDetected(path.resolve(path.parse(filepath).dir), 'Supported emulator in detected folder');
  }
  // The games in Downloads, never the folder itself: installers and tools sit there too.
  const downloadsGames = require('./downloadsGames.js');
  const downloadsGameDirs = downloadsGames.downloadsFolders().flatMap((dir) => downloadsGames.gameFoldersIn(dir));
  const walks = await Promise.all([...libraryRoots, ...downloadsGameDirs].map(walkOnce));
  for (const walk of walks) {
    for (const filepath of walk.emulator) addDetected(path.resolve(path.parse(filepath).dir), 'Supported emulator in detected library');
  }

  // A game whose emulator writes its unlocks beside it: the config has to name an AppID, or the
  // folder is not a game this can follow.
  for (const filepath of walks.flatMap((walk) => walk.inFolder)) {
    try {
      if (!/^\s*App(?:ID|Id)\s*=\s*[0-9]+\s*$/im.test(fs.readFileSync(filepath, 'utf8'))) continue;
    } catch {
      continue; // unreadable config names nothing
    }
    addDetected(path.resolve(path.parse(filepath).dir), 'Emulator saving inside the game folder');
  }

  // Achievement mods and recompiled games: the walk only finds candidates, their readers decide.
  for (const filepath of walks.flatMap((walk) => walk.ownLayout)) {
    const folder = path.resolve(path.dirname(filepath));
    const candidate = /^(savedata|achievements)$/i.test(path.basename(folder)) ? path.dirname(folder) : folder;
    const game = ownLayoutGames(candidate)[0];
    if (game) addDetected(game.gameRoot || candidate, 'Achievement mod or recompiled game');
  }
  // Recompiled ports by their own files, before they have saved anything, and those Quiver installed.
  const quiverFolders = require('./quiver.js')
    .installedFolders()
    .map((install) => install.dir);
  for (const folder of [...walks.flatMap((walk) => walk.ports), ...quiverFolders]) {
    const game = ownLayoutGames(folder)[0];
    if (game) addDetected(game.gameRoot || folder, 'Recompiled port');
  }
  // A patched Steam copy: Steam's own record says where it is.
  for (const reader of [require('./markerpatch.js'), require('./madnesspatch.js'), require('./protoachievements.js')]) {
    for (const root of reader.knownInstallRoots()) {
      if (reader.discover(root)) addDetected(root, 'Achievement mod in a Steam game');
    }
  }

  return result;
};

function isWithin(child, parent) {
  if (!child || !parent) return false;
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

// Alice's mod sits in Binaries\Win32; the game is the folder holding Binaries.
function madnessGameRoot(modRoot) {
  const binaries = path.dirname(modRoot);
  return /^win32$/i.test(path.basename(modRoot)) && /^binaries$/i.test(path.basename(binaries)) ? path.dirname(binaries) : modRoot;
}

// More folders than a game keeps at its top. Reading every game of a library froze the window for seconds.
const GAME_FOLDERS_MAX = 40;

function isLibraryFolder(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).length > GAME_FOLDERS_MAX;
  } catch {
    return false;
  }
}

/*
  Achievement mods and recompiled games keep their unlock lists in layouts no emulator config names,
  so their own readers are asked. Each answer says where the game lives (gameRoot, '' for a list kept
  under Documents) and where its unlock data is.
*/
function ownLayoutGames(dir) {
  const games = [];
  const ask = (read) => {
    try {
      read();
    } catch {
      /* one reader failing says nothing about the folder */
    }
  };
  ask(() => {
    const found = require('./markerpatch.js').discover(dir);
    if (found) games.push({ code: 'markerpatch', gameRoot: found.root, dataPath: found.root });
  });
  ask(() => {
    const found = require('./madnesspatch.js').discover(dir);
    if (found) games.push({ code: 'madnesspatch', gameRoot: madnessGameRoot(found.root), dataPath: found.root });
  });
  ask(() => {
    const found = require('./protoachievements.js').discover(dir);
    if (found) games.push({ code: 'protoachievements', gameRoot: found.root, dataPath: found.root });
  });
  ask(() => {
    const found = require('./pcports.js').detect(dir);
    if (found) games.push({ code: 'pcports', gameRoot: found.root, dataPath: found.root });
  });
  ask(() => {
    const found = require('./recompPorts.js').detect(dir);
    if (found) games.push({ code: 'pcports', gameRoot: found.root, dataPath: found.root });
  });
  ask(() => {
    for (const target of require('./x360Recomp.js').discover(dir)) {
      // A bare default.xex is a disc dump, not an unlock list.
      if (target.format === 'xex') continue;
      games.push({ code: 'recompilation', gameRoot: target.gameDir || '', dataPath: target.file || target.dir });
    }
  });
  ask(() => {
    // A PC port of a PS4 game: its install folder, the unlock logs being in its user folder.
    for (const install of require('./ps4Recomp.js').findInstallations(dir)) games.push({ code: 'recompilation', gameRoot: install.root, dataPath: install.root });
  });
  ask(() => {
    const ps3Recomp = require('./ps3Recomp.js');
    const targets = ps3Recomp.discover(dir);
    for (const target of targets) games.push({ code: 'recompilation', gameRoot: target.installRoot, dataPath: target.trophiesDir });
    // Like a PS4 port, a port whose trophy list cannot be read yet is still its folder.
    if (targets.length === 0 && ps3Recomp.isPortFolder(dir)) games.push({ code: 'recompilation', gameRoot: dir, dataPath: dir });
  });
  ask(() => {
    for (const target of require('./ps5Recomp.js').discover(dir)) games.push({ code: 'recompilation', gameRoot: target.installRoot, dataPath: target.stores[0].dir });
  });
  return games;
}

// Why a folder was accepted or rejected, not just whether it was - a rejected folder and one never
// examined must not look the same. Returns { accepted, code, evidence }; the UI turns code into text.
// `canonicalPath`, when present, is the folder to keep instead of the one picked.
module.exports.diagnose = async (dirpath) => {
  const accepted_files = steam_emu_cfg_file_supported.concat(EMULATOR_BINARIES);
  const evidence = { layouts: PORTABLE_SCENE_SAVE_DIRS.length };

  let entries;
  try {
    entries = await glob('*', { cwd: dirpath, onlyDirectories: true, deep: 1, suppressErrors: true });
  } catch (err) {
    return { accepted: false, code: 'unreadable', evidence: { ...evidence, error: err.message } };
  }

  // Goldberg SocialClub Emu Saves keeps game folders named after the game (GTA V, RDR2, ...) with
  // hex profile subfolders - there is no numeric AppID and no emulator .ini to match. Accept the
  // root, a game folder or a profile folder explicitly.
  const socialclub = require('./socialclub.js');
  if (socialclub.isSocialClubPath(dirpath)) return { accepted: true, code: 'socialclub', evidence };

  // Some emulators use hex ids; isProbableAppIdFolderName rejects obvious user-id/noise folders.
  const appidFolders = entries.filter(isProbableAppIdFolderName);
  if (appidFolders.length > 0) return { accepted: true, code: 'appid-folders', evidence: { ...evidence, appidFolders } };

  // Accept parent community roots like Public\Documents\Steam when the real appid folders are inside
  // RUNE/CODEX. Users commonly add the parent from guides, while AW scans the concrete child source.
  const expandedRoots = saveRoots.expandKnownSteamSourceRoots(dirpath).filter((root) => path.resolve(root) !== path.resolve(dirpath));
  for (const root of expandedRoots) {
    const nested = await glob('*', { cwd: root, onlyDirectories: true, deep: 1, suppressErrors: true });
    const found = nested.filter(isProbableAppIdFolderName);
    if (found.length > 0) return { accepted: true, code: 'known-root', evidence: { ...evidence, root, appidFolders: found } };
  }

  const topLevel = await glob('*.{ini,exe}', { cwd: dirpath, onlyFiles: true, suppressErrors: true });
  const config = topLevel.find((name) => accepted_files.some((filename) => filename === name));
  if (config) return { accepted: true, code: 'emulator-config', evidence: { ...evidence, config } };

  // A console emulator's DATA folder, with no binary in it (RPCS3's relocated vfs.yml disk, shadPS4's
  // %APPDATA% trophies). The emulator readers own the layout rules; this only asks them. shadPS4 is
  // asked first: since 0.19 its home/<user>/trophy folders look like an RPCS3 dev_hdd0.
  try {
    // A CUSA folder inside, not merely a folder named game_data: a game_data sibling belonging to
    // another emulator install must not make an unrelated game folder look watchable.
    // Since 0.19 the trophies are in trophy/<NPWR…> instead.
    const shadps4 = require('./shadps4.js');
    const hasDir = (dir, pattern) => {
      try {
        return fs.readdirSync(dir, { withFileTypes: true }).some((entry) => entry.isDirectory() && pattern.test(entry.name));
      } catch {
        return false;
      }
    };
    const shadRoots = [
      ...shadps4.gameDataRootCandidates(dirpath).filter((candidate) => hasDir(candidate, /^CUSA\d{5}$/i)),
      ...shadps4
        .userRootCandidates(dirpath)
        .map((root) => path.join(root, 'trophy'))
        .filter((candidate) => hasDir(candidate, /^NPWR\d{5}_\d{2}$/i)),
    ];
    if (shadRoots.length > 0) return { accepted: true, code: 'emulator-data', evidence: { ...evidence, emulator: 'shadps4', roots: shadRoots } };
  } catch {
    /* layout probing must never turn into a rejection reason of its own */
  }
  try {
    const rpcs3Roots = require('./rpcs3.js').trophyRoots(dirpath);
    if (rpcs3Roots.length > 0) {
      return { accepted: true, code: 'emulator-data', evidence: { ...evidence, emulator: 'rpcs3', roots: rpcs3Roots.map((r) => r.path) } };
    }
  } catch {
    /* same */
  }
  try {
    // KytyPS5's _Trophies folder, or one game's folder inside it.
    const kytyRoot = require('./kytyps5.js').emulatorRoot(dirpath);
    if (kytyRoot) return { accepted: true, code: 'emulator-data', evidence: { ...evidence, emulator: 'kytyps5', roots: [kytyRoot] } };
  } catch {
    /* same */
  }
  try {
    // Xenia's GPD folders are hex-named but not appids, and a profile folder has no subfolder at all.
    const gpds = await require('./xenia.js').scan(dirpath);
    if (gpds.length > 0) return { accepted: true, code: 'emulator-data', evidence: { ...evidence, emulator: 'xenia', roots: gpds.map((r) => r.data.path) } };
  } catch {
    /* same */
  }
  try {
    // A profile copied off a modded Xbox 360: the folder holding the file, or the console's tree above it.
    const profiles = require('./x360Profile.js').findProfiles(dirpath);
    if (profiles.length > 0) return { accepted: true, code: 'emulator-data', evidence: { ...evidence, emulator: 'x360profile', roots: profiles } };
  } catch {
    /* same */
  }

  try {
    // A Switch SD card with TrophyNX or Greeny on it, an emulator's SD card folder, or a copy of theirs.
    const trophynxDirs = require('./trophynx.js').findDataDirs(dirpath);
    const greenyDirs = require('./greeny.js').findDataDirs(dirpath);
    const roots = [...trophynxDirs, ...greenyDirs];
    if (roots.length > 0) return { accepted: true, code: 'emulator-data', evidence: { ...evidence, emulator: trophynxDirs.length > 0 ? 'trophynx' : 'greeny', roots } };
  } catch {
    /* same */
  }

  // Some GOG/UniverseLAN and repack layouts keep the config below the selected game root
  // (for example <Game>/Engine/Binaries/.../UniverseLAN.ini). Accept that root, then scan()
  // will resolve the real config folder at low depth.
  const nestedConfigs = await findNestedConfigs(dirpath);
  if (nestedConfigs.length > 0) return { accepted: true, code: 'emulator-config-nested', evidence: { ...evidence, config: nestedConfigs[0] } };

  // No config anywhere: the save tree itself is a better anchor than the emulator ini, since it
  // carries the appid in its folder name - discoverable even when no ini ships or exists any more.
  const portable = collectPortableSceneSavesBelow(dirpath);
  if (portable.length > 0) {
    return { accepted: true, code: 'portable-save-tree', evidence: { ...evidence, saves: portable.map((record) => record.data.path) } };
  }

  const ownLayout = ownLayoutGames(dirpath);
  if (ownLayout.length > 0) {
    return { accepted: true, code: ownLayout[0].code, evidence: { ...evidence, roots: ownLayout.map((game) => game.gameRoot || game.dataPath) } };
  }

  // A folder inside one of those games (GearGame, SaveData, Binaries\Win32): the game's own folder is
  // the one to keep, a level or two up. Only a game around the pick counts, never a library. A known
  // save root is never inside a game, and its parent is a whole AppData folder: 5 s for no answer.
  const knownRoot = saveRoots.defaultSteamEmuSaveRoots().some((root) => pathKey(root) === pathKey(dirpath));
  let parent = path.dirname(path.resolve(dirpath));
  for (let level = 0; !knownRoot && level < 2 && path.dirname(parent) !== parent && !isLibraryFolder(parent); level += 1, parent = path.dirname(parent)) {
    const owner = ownLayoutGames(parent).find((game) => isWithin(dirpath, game.gameRoot) || isWithin(game.dataPath, dirpath));
    if (owner) {
      const canonicalPath = owner.gameRoot || parent;
      return { accepted: true, code: owner.code, canonicalPath, evidence: { ...evidence, roots: [canonicalPath] } };
    }
  }

  // Rejected: say which kind of folder this is rather than "nothing found", separating a layout AW
  // cannot read from one that genuinely holds no unlock data.
  const eaMarkers = await detectEaAppMarkers(dirpath);
  if (eaMarkers.length > 0) return { accepted: false, code: 'ea-app-release', evidence: { ...evidence, markers: eaMarkers.slice(0, 5) } };

  const executables = topLevel.filter((name) => /\.exe$/i.test(name));
  const nestedExecutables = executables.length > 0 ? executables : await glob('**/*.exe', { cwd: dirpath, onlyFiles: true, deep: 4, suppressErrors: true });
  // A native Linux game has no .exe, only its ELF binary.
  const executable = nestedExecutables[0] || (process.platform !== 'win32' && require('./exeDetect.js').shallowGameExe(dirpath));
  if (executable) {
    return { accepted: false, code: 'game-folder-no-data', evidence: { ...evidence, executable } };
  }

  return { accepted: false, code: 'no-marker', evidence };
};

module.exports.check = async (dirpath) => {
  return (await module.exports.diagnose(dirpath)).accepted;
};

/*
  A crack keeps its config beside the dll the engine loads: Unity's <Game>_Data/Plugins/<arch> and a
  packaged Unreal build's Steamworks/<sdk>/<arch>, one level deeper than the walk below reaches from
  a library root. Fixed paths, for a game folder and for each game of a library, so no extra depth
  is walked through anything else.
*/
const ENGINE_CONFIG_DIRS = ['*_Data/Plugins/x86_64', '*_Data/Plugins/x86', '*_Data/Plugins', 'Engine/Binaries/ThirdParty/Steamworks/*/Win64', 'Engine/Binaries/ThirdParty/Steamworks/*/Win32'];

// Emulator configs below `dir`, absolute: the bounded walk, then the engine folders it cannot reach.
async function findNestedConfigs(dir) {
  const options = { cwd: dir, onlyFiles: true, absolute: true, suppressErrors: true };
  const names = steam_emu_cfg_file_supported;
  const engine = ['', '*/'].flatMap((game) => ENGINE_CONFIG_DIRS.flatMap((sub) => names.map((name) => `${game}${sub}/${name}`)));
  const [walked, engineFound] = await Promise.all([
    glob(names.map((name) => `**/${name}`), { ...options, deep: 4 }),
    glob(engine, { ...options, caseSensitiveMatch: false }),
  ]);
  const seen = new Set();
  return [...walked, ...engineFound].filter((config) => {
    const key = path.resolve(config).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Emulator configs kept below the selected folder: one per game under a library root, or a repack
// that buries its config a few levels down. Each is scanned as if the user picked it directly.
async function scanBelow(dir) {
  const nested = await findNestedConfigs(dir);
  const cfgDirs = [];
  const seen = new Set([path.resolve(dir).toLowerCase()]);
  for (const filepath of nested) {
    // fast-glob returns posix separators even on Windows, and this path is handed on as the game
    // folder: resolve it so every record carries a native path.
    const cfgDir = path.resolve(path.parse(filepath).dir);
    const key = cfgDir.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cfgDirs.push(cfgDir);
  }
  // A library root holds one config per game: scan them a few at a time, results kept in glob order.
  const scanned = await mapLimit(cfgDirs, SCAN_BELOW_CONCURRENCY, (cfgDir) => module.exports.scan(cfgDir));
  return scanned.flat();
}

module.exports.scan = async (dir) => {
  let result = [];

  try {
    let info;
    // The name of the config that parsed, not merely the last one tried: the rest of scan() picks
    // the save layout from it, and a folder where none of them parsed must match no layout at all.
    let file;
    for (const candidate of steam_emu_cfg_file_supported) {
      try {
        info = ini.parse(fs.readFileSync(path.join(dir, candidate), 'utf8'));
        file = candidate;
        break;
      } catch (e) {}
    }
    // No emulator config at the top of the selected folder: the ordinary case when the user adds
    // their games LIBRARY, so scan() must look below rather than return empty.
    if (!info) {
      const below = await scanBelow(dir);
      // Still nothing: no config at the top or below. A release can ship with no ini at all, so read
      // the save tree directly - the appid is right there in its folder name.
      return below.length > 0 ? below : collectPortableSceneSavesBelow(dir);
    }

    /*
      parentFind: usually the cfg/dll pair sits next to the game binary, so the UserDataFolder should
      be right there too. Otherwise, walk up parent directories until it is found.
    */

    if ((file === 'ALI213.ini' || file === 'valve.ini' || file === 'SteamConfig.ini') && info.Settings) {
      // ALI213: the same rule the library scan of an installed game reads it with.
      const save = ali213SaveDir(dir);
      if (save) result.push({ appid: save.appid, source: save.source, data: { type: 'file', path: save.path } });
    } else if ((file === 'ds.ini' || file === 'hlm.ini' || file === 'steam_api.ini') && info.GameSettings) {
      //Hoodlum - DARKSiDERS - Skidrow(since end of 2019 ?)

      if (info.GameSettings.UserDataFolder === '.' && info.GameSettings.AppId) {
        let dirpath = await parentFind(
          async (directory) => {
            let has = await parentFind.exists(path.join(directory, 'SteamEmu/UserStats'));
            return has && directory;
          },
          { cwd: dir, type: 'directory' }
        );

        if (dirpath) {
          result.push({
            appid: info.GameSettings.AppId,
            source: file === 'ds.ini' ? 'DARKSiDERS' : file === 'hlm.ini' ? 'Hoodlum' : 'Skidrow',
            data: {
              type: 'file',
              path: path.join(dirpath, 'SteamEmu/UserStats'),
            },
          });
        } else {
          dirpath = await parentFind(
            async (directory) => {
              let has = await parentFind.exists(path.join(directory, 'SteamEmu'));
              return has && directory;
            },
            { cwd: dir, type: 'directory' }
          );

          if (dirpath) {
            result.push({
              appid: info.GameSettings.AppId,
              source: file === 'ds.ini' ? 'DARKSiDERS' : file === 'hlm.ini' ? 'Hoodlum' : 'Skidrow',
              data: {
                type: 'file',
                path: path.join(dirpath, 'SteamEmu'),
              },
            });
          } else if (file === 'hlm.ini') {
            //Hoodlum using ALI213 like emu (before ~ september 2019 ?)
            //User reported that setting it to mydocs has no effect. But should be double confirmed.
            //Seems to be using defaults: playerName VALVE and saveType 0

            dirpath = await parentFind(
              async (directory) => {
                let has = await parentFind.exists(path.join(directory, 'Profile/VALVE/Stats'));
                return has && directory;
              },
              { cwd: dir, type: 'directory' }
            );

            if (dirpath) {
              result.push({
                appid: info.GameSettings.AppId,
                source: 'Hoodlum',
                data: {
                  type: 'file',
                  path: path.join(dirpath, 'Profile/VALVE/Stats'),
                },
              });
            }
          }
        }
      } else if (
        info.GameSettings.UserDataFolder === 'mydocs' &&
        info.GameSettings.AppId &&
        info.GameSettings.UserName &&
        info.GameSettings.UserName !== ''
      ) {
        const mydocs = documentsFor(dir);
        if (mydocs) {
          let dirpath = path.join(mydocs, info.GameSettings.UserName, info.GameSettings.AppId, 'SteamEmu');

          result.push({
            appid: info.GameSettings.AppId,
            source: file === 'ds.ini' ? 'DARKSiDERS' : file === 'hlm.ini' ? 'Hoodlum' : 'Skidrow',
            data: {
              type: 'file',
              path: fs.existsSync(path.join(dirpath, 'UserStats')) ? path.join(dirpath, 'UserStats') : dirpath,
            },
          });
        }
      }
    } else if (file === 'steam_api.ini' && info.Settings) {
      //Catherine

      if (info.Settings.AppId && info.Settings.SteamID) {
        let dirpath = await parentFind(
          async (directory) => {
            let has = await parentFind.exists(path.join(directory, `SteamProfile/${info.Settings.SteamID}`));
            return has && directory;
          },
          { cwd: dir, type: 'directory' }
        );

        if (dirpath) {
          result.push({
            appid: info.Settings.AppId,
            source: 'Catherine',
            data: {
              type: 'file',
              path: path.join(dirpath, `SteamProfile/${info.Settings.SteamID}`),
            },
          });
        }
      }
    } else if (file === 'tenoke.ini') {
      if (info.TENOKE && info.TENOKE.id) {
        let steamDataDir = path.join(dir, 'SteamData');
        if (!fs.existsSync(steamDataDir)) {
          // Unreal Engine titles keep tenoke.ini at the game root but the SteamData folder nested
          // deeper (e.g. <game>/<Name>/Binaries/Win64/SteamData) - locate it instead of assuming
          // it sits next to the cfg. Bounded depth keeps the search cheap.
          const found = await glob('**/SteamData', { cwd: dir, onlyDirectories: true, absolute: true, deep: 6, suppressErrors: true });
          if (found.length > 0) steamDataDir = found[0];
        }
        result.push({
          appid: info.TENOKE.id.split('#')[0].trim(),
          source: 'TENOKE',
          data: { type: 'file', path: steamDataDir },
        });
      }
    } else if (file === 'UniverseLAN.ini') {
      if (info.GameSettings && info.GameSettings.AppID)
        result.push({ appid: info.GameSettings.AppID, source: 'UniverseLAN', data: { type: 'file', path: path.join(dir, 'UniverseLANData') } });
    } else if (file === 'steam_emu.ini' || file === 'cpy.ini') {
      // CODEX / RUNE / CPY. Section and key casing vary between builds, so the appid is read
      // case-insensitively from whatever section carries it.
      let appid = '';
      for (const section of Object.values(info || {})) {
        if (!section || typeof section !== 'object') continue;
        for (const [key, value] of Object.entries(section)) {
          if (!/^app_?id$/i.test(key)) continue;
          const digits = String(value).match(/\d+/);
          if (digits) {
            appid = digits[0];
            break;
          }
        }
        if (appid) break;
      }
      if (appid) {
        // A game with no save folder yet is still added, pointing at the folder this release will
        // write to: a missing file reads as a plain 0% game, so it appears and starts being watched
        // rather than looking like it was never installed.
        const found = findSceneSaveDir(dir, appid) || sceneSaveFallback(dir, appid);
        const savePath = found ? found.path : path.join(dir, 'Steam', 'RUNE', appid);
        result.push({ appid, source: found ? found.source : 'Steam-emulator', data: { type: 'file', path: savePath, gameDir: dir } });
      }
    }

    if (result.length === 0) result.push(...(await scanBelow(dir)));
    if (result.length === 0) result.push(...collectPortableSceneSavesBelow(dir));
  } catch (err) {
    console.warn(err);
  }

  return result.map(withCanonicalAppid);
};

// The save paths above keep the id as the config spells it (the emulator builds them from that
// text); only the game's identity is made canonical, so a padded id is not a second game.
function withCanonicalAppid(record) {
  const appid = record && canonicalSteamAppid(record.appid);
  return appid && appid !== record.appid ? { ...record, appid } : record;
}

// Exposed so the library scan can point a scene-emulator game at the folder its release actually
// writes to, instead of the %APPDATA% root that only the Goldberg family uses.
module.exports.findSceneSaveDir = findSceneSaveDir;
module.exports.sceneSaveFallback = sceneSaveFallback;
module.exports.runeSaveFolder = runeSaveFolder;
module.exports.ali213SaveDir = ali213SaveDir;
module.exports.steamFixSaveDir = steamFixSaveDir;
module.exports.steamFixAppid = steamFixAppid;
// Exposed for the same reason, for a release that carries no emulator config to anchor on.
module.exports.collectPortableSceneSaves = collectPortableSceneSaves;
module.exports.collectPortableSceneSavesBelow = collectPortableSceneSavesBelow;
// Exposed for unit testing the registry route, which cannot be exercised against a real machine.
module.exports._internal = { EMULATOR_BINARIES, emulatorRootsFromRegistry };
