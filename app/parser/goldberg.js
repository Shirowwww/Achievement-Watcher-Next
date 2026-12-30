'use strict';

// Validate and repair Goldberg/GBE Fork achievement setups.
// Most helpers are side-effect-light so they can run without the Electron UI.

const fs = require('fs');
const os = require('os');
const path = require('path');
const exeDetect = require(path.join(__dirname, 'exeDetect.js'));
const dirCache = require(path.join(__dirname, '..', 'util', 'dirCache.js'));
const launcherDetect = require(path.join(__dirname, 'launcherDetect.js'));
const crackLoaderDetect = require(path.join(__dirname, '..', 'util', 'crackLoaderDetect.js'));
const coldClient = require(path.join(__dirname, '..', 'util', 'coldClient.js'));
const winHosts = require(path.join(__dirname, '..', 'util', 'winHosts.js'));
const unrealLayout = require(path.join(__dirname, '..', 'util', 'unrealLayout.js'));
const unityLayout = require(path.join(__dirname, '..', 'util', 'unityLayout.js'));
const electronLayout = require(path.join(__dirname, '..', 'util', 'electronLayout.js'));
const { isSharedSaveRoot } = require(path.join(__dirname, 'saveRoots.js'));
const runtimeSaveSeed = require(path.join(__dirname, '..', 'util', 'runtimeSaveSeed.js'));
const { parseIni, stringifyIni, getIniSection, readIniSectionValues, upsertIniSection, upsertIniKeys, sanitizeIniValue, INI_TRUE } = require(path.join(__dirname, '..', 'util', 'emuIni.js'));
const awManagedConfig = require(path.join(__dirname, '..', 'util', 'awManagedConfig.js'));
const gbeEffectiveConfig = require(path.join(__dirname, 'gbeEffectiveConfig.js'));
const gbeSchema = require(path.join(__dirname, 'gbeSchema.js'));
const { isSteamId64 } = require(path.join(__dirname, '..', 'util', 'steamId64.js'));
const { canonicalSteamAppid } = require(path.join(__dirname, '..', 'util', 'steamAppid.js'));
const { usableInterfacesFile } = require(path.join(__dirname, '..', 'util', 'steamInterfacesFile.js'));
const runtimeAppid = require(path.join(__dirname, '..', 'util', 'runtimeAppid.js'));
const reframeworkStorage = require(path.join(__dirname, '..', 'util', 'reframeworkStorage.js'));
const pe = require(path.join(__dirname, '..', 'util', 'pe.js'));
const { decodeText } = require(path.join(__dirname, '..', 'util', 'textBytes.js'));

const APPID_CONFIG_FILES = new Set([
  'steam_appid.txt',
  'steam_emu.ini',
  'ali213.ini',
  'valve.ini',
  'steamconfig.ini',
  'hlm.ini',
  'ds.ini',
  'steam_api.ini',
  'cpy.ini',
  'coldclientloader.ini',
  'smartsteamemu.ini',
  'coldapi.ini',
  'tenoke.ini',
]);
const AUXILIARY_SETTINGS_DIRS = new Set([
  '__overlay',
  'overlay',
  '__installer',
  '_commonredist',
  'commonredist',
  'redist',
  'directx',
  'dotnet',
  'vc',
  'vcredist',
  'prerequisites',
  'prereq',
  'support',
  'tools',
  // REFramework's copy of the exe folder: a steam_settings there is the copy AW Next makes.
  '_storage_',
]);

// Companion-tool subfolder fragments (modding editors, SDKs, kits, servers, benchmarks): the
// nested-appid walk never descends into these so a bundled tool can't hijack the game's identity.
// Multi-word fragments are qualified to avoid hiding real games.
const TOOL_SUBDIR = new RegExp(
  [
    '\\bengine\\b',
    '\\beditor\\b',
    '\\bsdks?\\b',
    '\\btoolkit\\b',
    '\\bmodkit\\b',
    '\\bbenchmark\\b',
    '\\b(?:level|map|world)[\\s_-]?editor\\b', // also catches concatenated "LevelEditor"
    '\\b(?:mod|dev|creation|construction)[\\s_-]?kit\\b',
    '\\b(?:mod|dev|authoring|workshop|server)[\\s_-]?tools?\\b',
    '\\bdedicated[\\s_-]?server\\b',
  ].join('|'),
  'i'
);

// Notepad and PowerShell start a file with a byte order mark: the emulator skips it, JSON.parse does not.
function readJsonFile(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
}

function parseAppidFromConfig(file) {
  try {
    const content = fs.readFileSync(file, 'utf8');
    if (path.basename(file).toLowerCase() === 'steam_appid.txt') {
      const match = content.replace(/^﻿/, '').match(/^\s*([0-9]+)/);
      return (match && canonicalSteamAppid(match[1])) || null;
    }
    const patterns = [
      /^\s*app(?:id|ID)\s*=\s*([0-9]+)/im,
      /^\s*AppId\s*=\s*([0-9]+)/im,
      /^\s*AppID\s*=\s*([0-9]+)/im,
      /^\s*appid\s*=\s*([0-9]+)/im,
      /^\s*id\s*=\s*([0-9]+)/im,
    ];
    for (const pattern of patterns) {
      const appid = canonicalSteamAppid((content.match(pattern) || [])[1]);
      if (appid) return appid;
    }
  } catch {
    /* ignore unreadable config */
  }
  return null;
}

// A native Linux game's emulator is libsteam_api.so, and steam_settings sits beside it the same way.
const EMU_DLL_NAMES = process.platform === 'win32' ? ['steam_api.dll', 'steam_api64.dll'] : ['steam_api.dll', 'steam_api64.dll', 'libsteam_api.so'];

function sameDir(a, b) {
  if (!a || !b) return false;
  try {
    return path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
  } catch {
    return false;
  }
}

/*
  Is a replaced Steam API dll sitting directly in `dir`? Goldberg and GBE Fork read steam_settings
  from the folder their own dll was loaded from, and from nowhere else, so a steam_settings with no
  dll beside it is a folder the emulator never opens. That is the Unreal trap: the dll lives in
  <Name>/Binaries/Win64 while the folder was created at the game root, and the schema then validates
  perfectly while the game records nothing at all.
*/
function hasEmuDllBeside(dir) {
  if (!dir) return false;
  const entries = dirCache.readdirNames(dir);
  if (!entries) return false;
  return entries.some((entry) => EMU_DLL_NAMES.includes(String(entry).toLowerCase()));
}

/*
  The steam_api dll(s) directly in `dir`, and whether any of them is a Goldberg/GBE runtime. A dll
  that carries no such marker never opens a steam_settings folder: it is Valve's own, or another
  crack's runtime that keeps unlocks in a tree of its own.
*/
function runtimeDllsIn(dir, loads = '') {
  const names = (dirCache.readdirNames(dir) || []).filter((entry) => EMU_DLL_NAMES.includes(String(entry).toLowerCase()));
  const dlls = names.map((name) => path.join(dir, name));
  // A 64-bit game never opens steam_api.dll: a GBE build there beside a crack's steam_api64.dll runs nothing.
  const loaded = dlls.filter((dll) => path.basename(dll).toLowerCase() === loads);
  const judged = loaded.length > 0 ? loaded : dlls;
  // No steam_api here is not "no runtime": a Denuvo release can run GBE's steamclient from the exe
  // folder while Valve's dll stays in the engine's own (#167).
  const proxied = crackLoaderDetect.proxyLoadedRuntime(dir);
  return { dlls, emulated: judged.some((dll) => crackLoaderDetect.isEmulatorDll(dll)) || !!proxied, proxied };
}

/*
  The steam_api dll the game's exe imports for its own architecture, lower-cased, or ''. Only a
  static import counts: a launcher of the other architecture, or a delay-load, proves nothing.
*/
function steamApiImportedBy(exe) {
  if (!exe) return '';
  const wanted = { x64: 'steam_api64.dll', x86: 'steam_api.dll' }[pe.exeArch(exe)];
  return wanted && pe.readImportNames(exe).some((name) => name.toLowerCase() === wanted) ? wanted : '';
}

/*
  A Unity player loads steam_api from <Game>_Data/Plugins (or its x86_64 / x86 subfolder) before
  anything beside the exe. When every steam_api there is someone else's, an emulator elsewhere in
  the folder is never loaded. A GBE steamclient side-loaded beside the exe (#167) does run, so that
  setup is left alone. Returns the Plugins folders at fault, empty when none is.
*/
function unityPluginsNotEmulated(gameDir, sideLoaded) {
  return firstLoadedNotEmulated(gameDir, sideLoaded, unityLayout.pluginDllDirs(gameDir));
}

// The same for an Electron or NW.js game: its native Steam module loads the dll beside it.
function nativeModulesNotEmulated(gameDir, sideLoaded) {
  return firstLoadedNotEmulated(gameDir, sideLoaded, electronLayout.nativeModuleDllDirs(gameDir));
}

function firstLoadedNotEmulated(gameDir, sideLoaded, dirs) {
  if (sideLoaded || crackLoaderDetect.proxyLoadedRuntime(gameDir)) return [];
  const runtimes = loadedRuntimes(dirs);
  return runtimes.length > 0 && runtimes.every((entry) => !entry.emulated) ? runtimes.map((entry) => entry.dir) : [];
}

// The folders among `dirs` that hold a steam_api dll (or a proxy-loaded runtime), with their verdict.
function loadedRuntimes(dirs) {
  return dirs.map((dir) => ({ dir, ...runtimeDllsIn(dir) })).filter((entry) => entry.dlls.length > 0 || entry.proxied);
}

/*
  Whether the dll the game really loads is GBE. An engine that loads steam_api from a folder of its
  own (Unreal's Steamworks, Unity's Plugins) runs whatever sits there, so a GBE dll elsewhere is a
  leftover of an earlier fix; any other game runs a GBE dll wherever it was found.
*/
function gbeIsLoaded(gameDir, emu) {
  const engine = loadedRuntimes(crackLoaderDetect.engineDllDirs(gameDir));
  if (engine.length === 0) return emu.dll.some((dll) => crackLoaderDetect.isEmulatorDll(dll));
  return engine.some((entry) => entry.emulated);
}

// Locate the steam_settings folder for a game. GBE Fork keeps it next to the emu .dll, which may be
// at the game root or nested under engine subfolders (e.g. Unreal's <Name>/Binaries/Win64). Returns
// the best-scoring match (shallowest on a tie), or null.
function findSteamSettings(gameDir, maxDepth = 6) {
  if (!gameDir || !fs.existsSync(gameDir)) return null;
  const direct = path.join(gameDir, 'steam_settings');
  const directExists = fs.existsSync(direct) && fs.statSync(direct).isDirectory();
  // A packaged Unreal build loads its dll from Engine/Binaries/ThirdParty/Steamworks, so its
  // steam_settings belongs there and is scored below alongside the walk's own candidates. It is
  // also the one folder the walk cannot reach on its own when gameDir is the project folder. A Unity
  // player's Plugins folder with a steam_api dll is loaded first the same way.
  const engineDllDirs = crackLoaderDetect.engineDllDirs(gameDir);
  const isEngineDllDir = (dir) => engineDllDirs.some((engineDir) => path.resolve(engineDir).toLowerCase() === path.resolve(dir).toLowerCase());
  // The root folder only short-circuits the walk when the dll is at the root too. Otherwise a
  // nested steam_settings beside the real dll is the one the emulator reads, and returning the root
  // one hid an Unreal game whose whole setup was in a folder nothing ever opened.
  if (directExists && engineDllDirs.length === 0 && hasEmuDllBeside(gameDir)) return direct;

  let best = null;
  let bestScore = -Infinity;
  let bestDepth = Infinity;
  const scoreSteamSettings = (dir, depth, parent) => {
    let score = -depth;
    // Beside the dll is where the emulator looks, so it outranks any single content signal without
    // overturning a fully configured folder in favour of an empty one somewhere deeper.
    if (hasEmuDllBeside(parent)) score += 60;
    /*
      Except in a packaged Unreal build, where "beside the dll" is not one signal among several: the
      engine loads steam_api from its own Steamworks folder by explicit path and reads settings
      there and nowhere else. A complete folder at the game root is the layout the fix used to
      produce, and it is inert - so an engine-side folder wins even while it is still incomplete,
      which is then reported as a missing schema and repaired in place.
    */
    if (unrealLayout.isSteamworksDllDir(parent) || isEngineDllDir(parent)) score += 200;
    // A GBE build already running beside it settles the question, even against the engine folder (#167).
    if (crackLoaderDetect.proxyLoadedRuntime(parent)) score += 400;
    try {
      const entries = (dirCache.readdirNames(dir) || []).map((e) => e.toLowerCase());
      if (entries.includes('achievements.json')) score += 100;
      if (entries.some((e) => isGbeMarker(e) || CLASSIC_CONFIG_FILES.includes(e))) score += 50;
      if (entries.includes('steam_appid.txt')) score += 20;
      if (entries.includes('steam_interfaces.txt')) score += 5;
      const relativeParts = path
        .relative(gameDir, dir)
        .split(/[\\/]+/)
        .map((p) => p.toLowerCase())
        .filter(Boolean);
      if (relativeParts.some((p) => AUXILIARY_SETTINGS_DIRS.has(p))) score -= 200;
    } catch {
      /* unreadable steam_settings remains a weak candidate */
    }
    return score;
  };
  const walk = (dir, depth) => {
    if (depth > maxDepth) return;
    const entries = dirCache.readdir(dir);
    if (!entries) return;
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      if (e.name.toLowerCase() === 'steam_settings') {
        const candidate = path.join(dir, e.name);
        const score = scoreSteamSettings(candidate, depth, dir);
        if (score > bestScore || (score === bestScore && depth < bestDepth)) {
          best = candidate;
          bestScore = score;
          bestDepth = depth;
        }
        continue; // no need to descend into a steam_settings folder
      }
      walk(path.join(dir, e.name), depth + 1);
    }
  };
  walk(gameDir, 0);
  // Scored at depth 0: the engine's own dll folder is never "deep" in the sense the walk penalises,
  // it is simply somewhere the walk cannot always go.
  for (const dllDir of engineDllDirs) {
    const candidate = path.join(dllDir, 'steam_settings');
    let isDir = false;
    try {
      isDir = fs.statSync(candidate).isDirectory();
    } catch {
      isDir = false;
    }
    if (!isDir) continue;
    const score = scoreSteamSettings(candidate, 0, dllDir);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
      bestDepth = 0;
    }
  }
  // The walk scores the root folder like any other candidate, so `best` normally covers it. It only
  // misses when gameDir itself is unreadable, and losing a folder that exists would be worse than
  // reporting one that scores nothing.
  return best || (directExists ? direct : null);
}

// GBE Fork keeps configuration in configs.*.ini files; classic Goldberg used loose .txt files
// instead. Presence of any configs.*.ini is the most reliable tell it's the fork.
const GBE_CONFIG_FILES = new Set(['configs.main.ini', 'configs.user.ini', 'configs.app.ini', 'configs.overlay.ini']);

/*
  What marks a folder as GBE Fork rather than classic Goldberg. Matching only the four exact names
  above missed a repack that ships its templates unrenamed (configs.user.EXAMPLE.ini) beside an
  achievements.json: the setup then read as classic Goldberg, and its saves were looked for in
  "Goldberg SteamEmu Saves" instead of "GSE Saves", so a working game reported no save at all.
*/
function isGbeMarker(entry) {
  const name = String(entry || '').toLowerCase();
  return GBE_CONFIG_FILES.has(name) || name.startsWith('configs.') || name === 'achievements.json';
}
const CLASSIC_CONFIG_FILES = ['force_account_name.txt', 'user_steam_id.txt', 'account_name.txt', 'language.txt', 'listen_port.txt'];

function backupTimestamp(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, '-');
}

function backupDirFor(steamSettings) {
  return path.join(steamSettings, '.aw-backups', backupTimestamp());
}

// Copy a file into backupDir before it is overwritten, once; the folder is created only when needed.
function keepOriginal(file, backupDir) {
  if (!backupDir || !fs.existsSync(file)) return;
  const target = path.join(backupDir, path.basename(file));
  if (fs.existsSync(target)) return;
  fs.mkdirSync(backupDir, { recursive: true });
  fs.copyFileSync(file, target);
}

// Point steam_appid.txt at a different appid, keeping the previous file. repair() only writes this
// file when missing; correcting a genuine mismatch is a decision the user makes explicitly. The
// copies Steam reads beside the dll and the shortcut targets (launchDirs) are corrected with it.
function writeSteamAppId({ steamSettings, appid, launchDirs = [] }) {
  if (!steamSettings) throw new Error('writeSteamAppId: steamSettings path is required');
  // The plain number: GBE names its save folder after this text (GSE Saves\0000358090 otherwise).
  const value = canonicalSteamAppid(appid);
  if (!value) throw new Error(`writeSteamAppId: "${String(appid ?? '').trim()}" is not a Steam appid`);

  const file = path.join(steamSettings, 'steam_appid.txt');
  const previous = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : null;
  const dllDir = path.dirname(path.resolve(steamSettings));
  const besideExe = [dllDir, ...launchDirs.map((dir) => path.resolve(dir))]
    .filter((dir, index, all) => all.findIndex((other) => other.toLowerCase() === dir.toLowerCase()) === index)
    .map((dir) => path.join(dir, 'steam_appid.txt'))
    .filter((target) => fs.existsSync(target) && readAppIdFile(target) !== value);
  const stale = [...(previous !== null && previous !== value ? [file] : []), ...besideExe];
  if (previous === value && besideExe.length === 0) return { file, previous, appid: value, changed: false, backupDir: null, launchFiles: [] };

  let backupDir = null;
  if (stale.length > 0) {
    backupDir = path.join(steamSettings, '.aw-backups', backupTimestamp());
    fs.mkdirSync(backupDir, { recursive: true });
    stale.forEach((target, index) => fs.copyFileSync(target, path.join(backupDir, index === 0 && target === file ? 'steam_appid.txt' : `steam_appid.${index}.txt`)));
  }
  fs.mkdirSync(steamSettings, { recursive: true });
  fs.writeFileSync(file, value, 'utf8');
  for (const target of besideExe) fs.writeFileSync(target, value, 'utf8');
  return { file, previous, appid: value, changed: true, backupDir, launchFiles: besideExe };
}

/*
  The start folders of the Steam shortcuts that launch an exe inside gameDir: Steam reads
  steam_appid.txt there, not beside the exe. A start folder outside the game is left alone.
  A bare exe path (older callers, tests) starts in its own folder.
*/
function shortcutLaunchDirs(gameDir, shortcutExes = steamShortcutLaunches) {
  if (!gameDir) return [];
  const dirs = [];
  for (const launch of shortcutExes()) {
    const { exe, startDir } = typeof launch === 'string' ? { exe: launch, startDir: path.dirname(launch) } : launch;
    if (!isInside(exe, gameDir)) continue;
    const resolved = path.resolve(startDir);
    if (resolved.toLowerCase() !== path.resolve(gameDir).toLowerCase() && !isInside(resolved, gameDir)) continue;
    if (!dirs.some((known) => known.toLowerCase() === resolved.toLowerCase())) dirs.push(resolved);
  }
  return dirs;
}

/*
  The folder a restore point's paths start from: gameDir, or the packaged Unreal build above it when
  detectEmulator counted the engine's dll there, outside gameDir (Phantom Blade Zero's launcher
  folder). `rootUp` says how far up, so a restore never trusts a path stored in the manifest.
*/
const MAX_BACKUP_ROOT_UP = 4;

function backupBase(gameDir, sources) {
  const inside = (base) => sources.every((source) => isInside(source, base));
  let base = path.resolve(gameDir);
  for (let rootUp = 0; rootUp <= MAX_BACKUP_ROOT_UP; rootUp++) {
    if (inside(base) && (rootUp === 0 || unrealLayout.isBuildRoot(base))) return { base, rootUp };
    const parent = path.dirname(base);
    if (parent === base) break;
    base = parent;
  }
  return { base: path.resolve(gameDir), rootUp: 0 };
}

function copyIntoBackup(source, gameDir, backupDir) {
  const relative = path.relative(gameDir, source);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`backup: path is outside the game folder: ${source}`);
  }
  const destination = path.join(backupDir, relative);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.cpSync(source, destination, { recursive: true, errorOnExist: false, force: true });
  return relative;
}

// Create a portable, user-requested backup of the files AW may touch for a Goldberg/GBE setup.
// Relative paths are preserved so nested Unreal/Unity DLL locations can be restored unambiguously.
function backupSetup({ gameDir, destinationRoot, steamSettings } = {}) {
  if (!gameDir || !fs.existsSync(gameDir) || !fs.statSync(gameDir).isDirectory()) {
    throw new Error(`backup: game folder not found: ${gameDir}`);
  }
  if (!destinationRoot) throw new Error('backup: destination folder is required');

  const resolvedGameDir = path.resolve(gameDir);
  const resolvedDestination = path.resolve(destinationRoot);
  const destinationInsideGame = resolvedDestination === resolvedGameDir || resolvedDestination.startsWith(resolvedGameDir + path.sep);
  if (destinationInsideGame) throw new Error('backup: choose a destination outside the game folder');

  const emu = detectEmulator(gameDir);
  const settingsDir = steamSettings || emu.steamSettings || findSteamSettings(gameDir);
  const sources = [...emu.dll];
  if (settingsDir && fs.existsSync(settingsDir)) sources.push(settingsDir);
  if (sources.length === 0) throw new Error('backup: no steam_settings or Steam API DLL was found');

  const safeName = path.basename(path.resolve(gameDir)).replace(/[\\/:*?"<>|]/g, '_') || 'game';
  let backupDir = path.join(destinationRoot, `${safeName} - GBE backup - ${backupTimestamp()}`);
  let suffix = 2;
  while (fs.existsSync(backupDir)) backupDir = path.join(destinationRoot, `${safeName} - GBE backup - ${backupTimestamp()} (${suffix++})`);
  fs.mkdirSync(backupDir, { recursive: true });

  const { base, rootUp } = backupBase(resolvedGameDir, sources);
  const files = sources.map((source) => copyIntoBackup(source, base, backupDir));
  /*
    A backup is only as good as what it says about itself. Versions up to 3.10.6 rewrote the emulator
    configs during a plain scan, so a backup taken afterwards captures AW Next's own configuration and
    not the state the folder shipped in - and it looks identical to a real one. Record what was found
    so the caller can say so instead of handing over a backup the user believes is pristine.
  */
  const managed = settingsDir && fs.existsSync(settingsDir) ? awManagedConfig.inspect(settingsDir) : { managed: false, files: [] };
  const manifest = {
    version: 2,
    createdAt: new Date().toISOString(),
    gameDir: resolvedGameDir,
    emulator: emu.type,
    pristine: !managed.managed,
    awManagedFiles: managed.files,
    files,
    ...(rootUp > 0 ? { rootUp } : {}),
  };
  fs.writeFileSync(path.join(backupDir, 'backup.json'), JSON.stringify(manifest, null, 2));
  return { backupDir, files, manifest, pristine: !managed.managed, awManagedFiles: managed.files };
}

// Restore a portable backup created by backupSetup: reads backup.json and copies each recorded
// relative path back over the live files. A tampered manifest can't escape the target folder.
function restoreSetup({ backupDir, gameDir } = {}) {
  if (!backupDir || !fs.existsSync(backupDir) || !fs.statSync(backupDir).isDirectory()) {
    throw new Error(`restore: backup folder not found: ${backupDir}`);
  }
  const manifestFile = path.join(backupDir, 'backup.json');
  if (!fs.existsSync(manifestFile)) {
    throw new Error('restore: backup.json manifest is missing - not an AW Next GBE backup');
  }
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  } catch (e) {
    throw new Error(`restore: backup.json is not valid JSON: ${e.message}`, { cause: e });
  }

  const targetGameDir = gameDir || manifest.gameDir;
  if (!targetGameDir) throw new Error('restore: no target game folder (manifest has no gameDir and none was provided)');
  const resolvedGameDir = path.resolve(targetGameDir);

  const files = Array.isArray(manifest.files) ? manifest.files : [];
  if (files.length === 0) throw new Error('restore: the manifest lists no files to restore');

  const rootUp = manifest.rootUp === undefined ? 0 : manifest.rootUp;
  if (!Number.isInteger(rootUp) || rootUp < 0 || rootUp > MAX_BACKUP_ROOT_UP) throw new Error(`restore: backup.json has an invalid rootUp: ${rootUp}`);
  const base = path.resolve(resolvedGameDir, ...Array(rootUp).fill('..'));
  // The climb backupBase made, and no other: a manifest cannot send the files above any game.
  if (rootUp > 0 && !unrealLayout.isBuildRoot(base)) throw new Error(`restore: ${base} is not a packaged build above the game folder`);

  fs.mkdirSync(resolvedGameDir, { recursive: true });
  const restored = [];
  for (const relative of files) {
    const destination = path.resolve(base, relative);
    if (destination !== base && !destination.startsWith(base + path.sep)) {
      throw new Error(`restore: manifest path is outside the game folder: ${relative}`);
    }
    const source = path.join(backupDir, relative);
    if (!fs.existsSync(source)) continue; // tolerate a partial/hand-edited backup
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.cpSync(source, destination, { recursive: true, force: true });
    restored.push(relative);
  }
  return { gameDir: resolvedGameDir, files: restored, manifest };
}

function listShallow(dir) {
  return dirCache.readdirNames(dir) || [];
}

// Identify which Steam emulator a game folder is set up with, by inspecting on-disk signatures.
// Returns { type: 'gbe' | 'goldberg' | 'none', steamSettings, dll: [...], configs: [...] }.
function detectEmulator(gameDir) {
  // `type` says which SHAPE of setup is on disk, and only two shapes are read differently: a GBE
  // Fork one and a classic Goldberg one, which keep their saves in different folders. `loader` is a
  // separate question - WHICH emulator supplied the dll - and it is the one worth showing somebody.
  // `foreignDll` are steam_api dlls that WILL be loaded and carry no Goldberg/GBE marker: another
  // crack's runtime, or Valve's own. They stay in `dll` because a repair still has to target their
  // folder - what they must never do is pass for a working setup (see diagnose/RUNTIME_DLL_NOT_EMULATOR).
  const result = { type: 'none', steamSettings: null, dll: [], configs: [], loader: null, foreignDll: [] };
  if (!gameDir || !fs.existsSync(gameDir)) return result;

  // Replaced steam_api dll(s) anywhere shallow under the game root (the dll sits next to the binary).
  // Read each directory once with dirents instead of a statSync() per entry - a syscall-per-file walk
  // over a large game folder dominated detectEmulator's cost; this matches findSteamSettings/walk below.
  const findDll = (dir, depth) => {
    if (depth > 4) return;
    const entries = dirCache.readdir(dir);
    if (!entries) return;
    for (const e of entries) {
      const lower = e.name.toLowerCase();
      if (e.isDirectory()) {
        if (lower !== 'steam_settings') findDll(path.join(dir, e.name), depth + 1);
      } else if (e.isFile() && EMU_DLL_NAMES.includes(lower)) {
        result.dll.push(path.join(dir, e.name));
      }
    }
  };
  findDll(gameDir, 0);
  /*
    The walk above is depth-limited on purpose, and a packaged Unreal build keeps the dll the engine
    loads six levels down, in Engine/Binaries/ThirdParty/Steamworks - outside gameDir entirely when
    the library anchored the game on its project folder. Probing that one fixed path is what makes
    the dll countable, replaceable and backupable; without it a GBE fix validated perfectly while
    the process kept loading an untouched dll. See util/unrealLayout.js.
  */
  // An Electron or NW.js game's native Steam module loads its dll four to six levels down the same way.
  for (const dllPath of [...unrealLayout.steamworksDlls(gameDir), ...electronLayout.nativeModuleDlls(gameDir)]) {
    // A packaged build always ships Valve's own dll there, so presence alone proves nothing: only an
    // emulator dll, or one with a steam_settings beside it, is evidence of a setup. Counting the
    // stock SDK copy would report every legitimately installed Unreal game as emulated.
    const isEmulator = crackLoaderDetect.isEmulatorDll(dllPath);
    const replaced = isEmulator || fs.existsSync(path.join(path.dirname(dllPath), 'steam_settings'));
    if (!replaced) continue;
    if (!result.dll.some((known) => known.toLowerCase() === dllPath.toLowerCase())) result.dll.push(dllPath);
    // Counted only because a steam_settings sits beside it - which is the folder AW itself wrote.
    if (!isEmulator) result.foreignDll.push(dllPath);
  }

  const steamSettings = findSteamSettings(gameDir);
  result.steamSettings = steamSettings;
  if (!steamSettings) {
    // A replaced dll with no steam_settings still means an emulator is present, just unconfigured -
    // "goldberg" names that shape here, not a real vendor (ALI213/OnlineFix/CODEX all land in it too).
    if (result.dll.length) {
      result.type = 'goldberg';
      const loader = crackLoaderDetect.detectWorkingCrackLoader(gameDir);
      if (loader) result.loader = loader.name;
    }
    return result;
  }

  const entries = listShallow(steamSettings).map((e) => e.toLowerCase());
  result.configs = entries.filter(isGbeMarker);
  if (result.configs.length > 0) {
    result.type = 'gbe';
  } else if (entries.length > 0) {
    result.type = 'goldberg';
  } else {
    result.type = result.dll.length ? 'goldberg' : 'none';
  }
  return result;
}

// Attach the stat threshold behind each progress achievement, GBE's `progress` shape. An entry that
// already carries one keeps it.
function withProgress(achievementsJson, progress) {
  const byName = new Map((Array.isArray(progress) ? progress : []).filter((e) => e && e.name && e.progress).map((e) => [String(e.name).toUpperCase(), e.progress]));
  if (byName.size === 0) return achievementsJson;
  return achievementsJson.map((entry) => {
    const found = entry && !entry.progress ? byName.get(String(entry.name).toUpperCase()) : null;
    return found ? { ...entry, progress: found } : entry;
  });
}

/*
  A GSE-style save with no emulator in the folder: a mod writes it (Red Dead Redemption, #160). It
  counts only when written after every steam_api dll there, since a game update that wiped a real
  setup leaves the opposite: an old save and the freshly restored Valve dll.
*/
function writtenWithoutEmulator(save, dlls) {
  if (!save || !save.exists || save.seeded || !save.file || dlls.length === 0) return false;
  if (dlls.some((dll) => crackLoaderDetect.isEmulatorDll(dll))) return false;
  try {
    const savedAt = fs.statSync(save.file).mtimeMs;
    return dlls.every((dll) => fs.statSync(dll).mtimeMs < savedAt);
  } catch {
    return false;
  }
}

/*
  The save folders plus their twins: a game started from a Steam shortcut saves under the shortcut's
  id too (util/shortcutSaveIds.js), and only that folder holds the stats it wrote then (#168).
  Outside the app (a test, a plain node run) no profile is read.
*/
function withShortcutTwins(folders, userDataRoot = require(path.join(__dirname, '..', 'util', 'userDataPath.js')).knownUserDataDir()) {
  const shortcutSaveIds = require(path.join(__dirname, '..', 'util', 'shortcutSaveIds.js'));
  const links = userDataRoot ? shortcutSaveIds.read(shortcutSaveIds.idsFile(userDataRoot)) : {};
  const all = [];
  for (const folder of (folders || []).filter(Boolean)) {
    for (const dir of [folder, ...shortcutSaveIds.twinFolders(links, folder)]) if (!all.includes(dir)) all.push(dir);
  }
  return all;
}

// The stats GBE has stored for a game: one file per stat, named after it, in <save folder>/stats.
function savedStatNames(saveFolders) {
  const names = new Set();
  for (const folder of withShortcutTwins(saveFolders)) {
    if (!folder) continue;
    try {
      for (const entry of fs.readdirSync(path.join(folder, 'stats'), { withFileTypes: true })) if (entry.isFile()) names.add(entry.name);
    } catch {
      /* no stats written yet */
    }
  }
  return [...names];
}

// Counter achievements of the schema that achievements.json (the emulator's copy) does not yet tie to
// a stat, with the link the stats already written allow (#168).
function inferredStatLinks({ steamSettings, schemaList, saveFolders }) {
  const counters = (Array.isArray(schemaList) ? schemaList : []).filter((a) => a && a.counter);
  if (counters.length === 0) return [];
  const tied = new Map();
  try {
    for (const entry of readJsonFile(path.join(steamSettings, 'achievements.json'))) {
      if (entry && entry.name && entry.progress && entry.progress.value && entry.progress.value.operand1) tied.set(String(entry.name).toUpperCase(), entry.progress);
    }
  } catch {
    /* an unreadable file is reported on its own */
  }
  // A tied counter goes in with its link: it is left alone, and shows how the game names its stats.
  const withLink = (a) => {
    const progress = tied.get(String(a.name).toUpperCase());
    return progress ? { ...a, progress } : a;
  };
  return require(path.join(__dirname, 'statProgress.js')).inferStatLinks({
    achievements: counters.map(withLink),
    allNames: schemaList.filter((a) => a && a.name).map((a) => a.name),
    statNames: savedStatNames(saveFolders),
  });
}

/*
  Achievements achievements.json ties to a stat whose saved value is at its goal while the save still
  has them locked (#168, #232). GBE fires an unlock only when SetStat changes the stat, so a stat that
  got there before the link, or stays capped there, never does; AW Next counts them itself.
*/
function statGoalsReached({ steamSettings, entries, saveFile }) {
  const gbeStatFiles = require(path.join(__dirname, 'gbeStatFiles.js'));
  const links = (Array.isArray(entries) ? entries : []).filter((a) => a && a.name && a.progress && a.progress.value && a.progress.value.operand1 && Number(a.progress.max_val) > 0);
  if (links.length === 0) return [];
  const folders = withShortcutTwins([path.dirname(saveFile)]);
  const values = gbeStatFiles.readStatValues(folders, links.map((a) => a.progress.value.operand1), gbeStatFiles.declaredStatTypes(steamSettings));
  const earned = new Set();
  for (const folder of folders) {
    for (const [name, entry] of Object.entries(readSaveEntries(path.join(folder, 'achievements.json')) || {})) if (isEarnedEntry(entry)) earned.add(name.toUpperCase());
  }
  return links
    .filter((a) => !earned.has(String(a.name).toUpperCase()))
    .filter((a) => values[String(a.progress.value.operand1).toLowerCase()] >= Number(a.progress.max_val))
    .map((a) => String(a.name));
}

function hasDeclaredStats(steamSettings) {
  try {
    const parsed = readJsonFile(path.join(steamSettings, 'stats.json'));
    return Array.isArray(parsed) && parsed.some((s) => s && s.name);
  } catch {
    return false;
  }
}

// Add the stats a game declares to stats.json, keeping every entry already there. Returns how many
// were added.
function mergeStatsJson(steamSettings, stats) {
  const file = path.join(steamSettings, 'stats.json');
  let current = [];
  try {
    const parsed = readJsonFile(file);
    if (Array.isArray(parsed)) current = parsed;
  } catch {
    /* absent or unreadable: the backup keeps the old copy */
  }
  const known = new Set(current.filter((s) => s && s.name != null).map((s) => String(s.name)));
  const added = stats.filter((s) => s && s.name && !known.has(String(s.name)));
  if (added.length === 0 && current.length > 0) return 0;
  fs.writeFileSync(file, JSON.stringify([...current, ...added], null, 2));
  return added.length;
}

/*
  The same stats and thresholds for a steam_settings that is otherwise fine, so re-applying the fix
  completes a release that shipped without them. Existing entries are kept; both files are backed
  up before they change. Returns { stats, progress }: how many were added.
*/
function applyCommunityStats(steamSettings, { stats = [], progress = [] } = {}) {
  const result = { stats: 0, progress: 0 };
  if (!steamSettings || !fs.existsSync(steamSettings)) return result;
  const schemaFile = path.join(steamSettings, 'achievements.json');
  let schema = null;
  try {
    const parsed = readJsonFile(schemaFile);
    if (Array.isArray(parsed)) schema = parsed;
  } catch {
    /* no schema to extend */
  }
  const next = schema ? withProgress(schema, progress) : null;
  result.progress = next ? next.filter((e, i) => e !== schema[i]).length : 0;
  const statsFile = path.join(steamSettings, 'stats.json');
  const statsChange = Array.isArray(stats) && stats.length > 0;
  if (result.progress === 0 && !statsChange) return result;

  const backupDir = path.join(steamSettings, '.aw-backups', backupTimestamp());
  for (const file of [result.progress > 0 ? schemaFile : null, statsChange ? statsFile : null]) {
    if (!file || !fs.existsSync(file)) continue;
    fs.mkdirSync(backupDir, { recursive: true });
    fs.copyFileSync(file, path.join(backupDir, path.basename(file)));
  }
  if (result.progress > 0) fs.writeFileSync(schemaFile, JSON.stringify(next, null, 2));
  if (statsChange) result.stats = mergeStatsJson(steamSettings, stats);
  return result;
}

// Default runtime save roots, newest emulator first. Both keep one <appid>/ subfolder with an
// achievements.json holding only the unlock STATE, separate from the steam_settings SCHEMA. They sit
// in %APPDATA% of the hosts `gameDir` belongs to: this machine on Windows, its Wine prefix on Linux
// (every host when the game sits outside any prefix).
function defaultSavesRoots(gameDir) {
  return winHosts.hostsFor(gameDir).flatMap(hostSavesRoots);
}

function hostSavesRoots(host) {
  const appdata = winHosts.hostPath(host, 'APPDATA');
  if (!appdata) return [];
  return [
    { type: 'gbe', root: path.join(appdata, 'GSE Saves') },
    { type: 'goldberg', root: path.join(appdata, 'Goldberg SteamEmu Saves') },
  ];
}

// The unlocks this appid holds in the standard save folders of one host, or -1 without a save folder.
function hostSaveWeight(host, appid) {
  const folders = hostSavesRoots(host)
    .map(({ root }) => path.join(root, String(appid)))
    .filter((dir) => fs.existsSync(dir));
  if (folders.length === 0) return -1;
  return Math.max(...folders.map((dir) => Object.values(readSaveEntries(path.join(dir, 'achievements.json')) || {}).filter(isEarnedEntry).length));
}

/*
  The roots of the one host a setup writes a game's save in: the one where this appid holds the most
  unlocks, else where it has a save folder, else the first host the game belongs to. A Proton game can
  leave a locked save in ~/.local/share beside the real one in its prefix (#298).
*/
function writableSavesRoots(gameDir, appid) {
  const hosts = winHosts.hostsFor(gameDir);
  const weights = new Map(appid == null || hosts.length < 2 ? [] : hosts.map((host) => [host.id, hostSaveWeight(host, appid)]));
  const best = Math.max(-1, ...weights.values());
  const host = winHosts.hostFor(gameDir, (candidate) => best >= 0 && weights.get(candidate.id) === best);
  return host ? hostSavesRoots(host) : [];
}

// The save folder of one emulator type for an appid (see writableSavesRoots), or null.
function saveFolderFor(type, appid, gameDir) {
  const root = writableSavesRoots(gameDir, appid).find((entry) => entry.type === type);
  return root ? path.join(root.root, String(appid)) : null;
}

// The save path a setup redirects itself to, verbatim as configured. Repacks routinely point the
// save folder back into the game directory instead of %APPDATA%\GSE Saves (`local_save_path` for
// GBE, `local_save.txt` for classic Goldberg). GBE reads its GseSavePath variable before both, so a
// session that sets it for every game moves every save there. Returns '' when unconfigured.
function readConfiguredSavePath(steamSettings, env = process.env) {
  if (!steamSettings) return '';
  let value = String(env.GseSavePath || '').trim();
  if (value) return value;
  try {
    const text = fs.readFileSync(path.join(steamSettings, 'configs.user.ini'), 'utf8');
    // [ \t] and not \s: an emptied "local_save_path=" must not borrow the comment on the next line.
    const match = text.match(/^[ \t]*local_save_path[ \t]*=[ \t]*(\S.*?)[ \t]*$/im);
    if (match) value = match[1].trim();
    if (!value) {
      // GBE can also rename its %APPDATA% save root ([user::saves] saves_folder_name=...): the
      // folder replaces "GSE Saves" while keeping the <appid>/achievements.json shape below it.
      const renamed = text.match(/^[ \t]*saves_folder_name[ \t]*=[ \t]*(\S.*?)[ \t]*$/im);
      const name = renamed ? renamed[1].trim() : '';
      const appdata = name ? winHosts.hostPath(winHosts.hostsFor(steamSettings)[0], 'APPDATA') : null;
      if (appdata) value = path.join(appdata, name);
    }
  } catch {
    /* no configs.user.ini - fall through to the classic Goldberg marker file */
  }
  if (!value) {
    // Classic Goldberg reads local_save.txt from beside the dll; some setups keep a copy inside
    // steam_settings, so both are accepted.
    for (const file of [path.join(steamSettings, 'local_save.txt'), path.join(path.dirname(steamSettings), 'local_save.txt')]) {
      try {
        const first = fs.readFileSync(file, 'utf8').split(/\r?\n/)[0].trim();
        if (first) {
          value = first;
          break;
        }
      } catch {
        /* absent or unreadable - not an error, most setups have neither file */
      }
    }
  }
  if (!value) return '';
  if (/^[.\\/]*path[\\/]relative[\\/]to[\\/]dll[\\/]*$/i.test(value)) return '';
  return value;
}

// The absolute folder a redirected setup saves under, whether or not the game has written it yet, or
// ''. GBE resolves a relative path against its dll's folder, which is steam_settings' parent.
function configuredSaveRoot(steamSettings) {
  let configured = readConfiguredSavePath(steamSettings);
  if (!configured) return '';
  // A repack written for Windows spells a relative folder with backslashes, literal characters elsewhere.
  if (process.platform !== 'win32') configured = configured.replace(/\\/g, '/');
  try {
    return path.isAbsolute(configured) ? path.resolve(configured) : path.resolve(path.dirname(steamSettings), configured);
  } catch {
    return '';
  }
}

// The folder a redirected setup actually keeps this game's unlock state in, or null. A relative path
// resolves against steam_settings' parent. Both the appid-subfolder shape and the bare folder are
// probed; the one with an achievements.json wins, else the appid folder if it exists. A bare folder
// with no save is not this game's: a redirect to GSE Saves itself holds every game's.
function resolveLocalSaveDir({ steamSettings, appid } = {}) {
  const root = configuredSaveRoot(steamSettings);
  if (!root) return null;
  const candidates = appid != null && String(appid) ? [path.join(root, String(appid)), root] : [root];
  for (const dir of candidates) {
    try {
      if (fs.existsSync(path.join(dir, 'achievements.json'))) return dir;
    } catch {
      /* unreadable candidate - try the next shape */
    }
  }
  try {
    if (fs.existsSync(candidates[0]) && fs.statSync(candidates[0]).isDirectory()) return candidates[0];
  } catch {
    /* not on disk yet */
  }
  return null;
}

// Inspect the runtime save folder(s) for an appid and report whether the emulator has actually
// written any unlocked-achievement state yet. `localSaveDir` is checked first: when a setup
// redirects its saves, the standard roots are empty by design.
const isEarnedEntry = (e) => e && (e.earned === true || e.Achieved === true || e.earned === 1 || e.unlocked === true || String(e.earned) === '1');

// { name: entry } of one achievements.json, keyed by position for an array save; null when unreadable.
function readSaveEntries(file) {
  try {
    const data = JSON.parse(decodeText(fs.readFileSync(file)));
    if (Array.isArray(data)) return Object.fromEntries(data.map((e, i) => [String((e && (e.name || e.id)) || i), e]));
    return data && typeof data === 'object' ? data : {};
  } catch {
    return null;
  }
}

/*
  `seeded` marks the one case a bare "save found" cannot describe: the locked placeholder AW Next
  writes when a setup is applied, still untouched. The first location found is the save, unless the
  same folder of another Wine prefix holds more unlocks (#298); a game also started from a Steam
  shortcut saves under the shortcut's id too, so those folders count (#168).
*/
function inspectSaveState(appid, savesRoots = defaultSavesRoots(), localSaveDir = null, { userDataRoot } = {}) {
  const state = { root: null, type: null, file: null, earned: 0, total: 0, exists: false, seeded: false };
  if (appid == null) return state;
  const locations = [];
  if (localSaveDir) locations.push({ type: 'local', root: path.dirname(localSaveDir), file: path.join(localSaveDir, 'achievements.json') });
  for (const { type, root } of savesRoots) locations.push({ type, root, file: path.join(root, String(appid), 'achievements.json') });
  // Left out, the profile the app runs with is read; null reads no shortcut links (tests).
  const withTwins = (dir) => (userDataRoot === undefined ? withShortcutTwins([dir]) : withShortcutTwins([dir], userDataRoot));
  let found = null;
  for (const own of locations) {
    if (found && own.type !== found.type) continue;
    const files = withTwins(path.dirname(own.file))
      .map((dir) => path.join(dir, 'achievements.json'))
      .filter((file) => fs.existsSync(file));
    if (files.length === 0) continue;
    const summary = summarizeSaves({ ...state }, own, files);
    if (!found || summary.earned > found.earned) found = summary;
  }
  return found || state;
}

function summarizeSaves(state, own, files) {
  const merged = new Map();
  for (const file of files) {
    for (const [name, entry] of Object.entries(readSaveEntries(file) || {})) {
      if (!merged.has(name) || (isEarnedEntry(entry) && !isEarnedEntry(merged.get(name)))) merged.set(name, entry);
    }
  }
  // The file reported is a real save before AW Next's untouched placeholder.
  const seededFiles = files.filter((file) => runtimeSaveSeed.isUntouchedSeed(file));
  const file = files.find((f) => !seededFiles.includes(f)) || files[0];
  Object.assign(state, { root: own.root, type: own.type, file, exists: true });
  state.total = merged.size;
  state.earned = [...merged.values()].filter(isEarnedEntry).length;
  state.seeded = seededFiles.length === files.length;
  if (state.seeded) state.seededAt = Number((runtimeSaveSeed.read(file) || {}).seededAt) || 0;
  return state;
}

function schemaAchievementsForRuntime({ schema, steamSettings } = {}) {
  const local = readLocalSchema(steamSettings);
  if (local.length > 0) return local;
  return (schema && schema.achievement && Array.isArray(schema.achievement.list) && schema.achievement.list) || [];
}

function runtimeMaxProgress(achievement) {
  const raw =
    achievement &&
    (achievement.max_progress ??
      achievement.maxProgress ??
      (achievement.progress && (achievement.progress.max_val ?? achievement.progress.max ?? achievement.progress.maxValue)));
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

// The earliest time per upper-cased name: another crack may have spelled a name in its own case.
function earnedTimes(earned) {
  const times = new Map();
  for (const entry of Array.isArray(earned) ? earned : []) {
    if (!entry || entry.name == null) continue;
    const key = String(entry.name).toUpperCase();
    const time = Math.max(0, Math.floor(Number(entry.unlockTime) || 0));
    if (!times.has(key) || (time > 0 && (times.get(key) === 0 || time < times.get(key)))) times.set(key, time);
  }
  return times;
}

// `earned`: [{ name, unlockTime }] in seconds, unlocks another crack recorded, carried over as earned.
function buildRuntimeAchievementsState({ schema, steamSettings, earned = [] } = {}) {
  const state = {};
  const times = earnedTimes(earned);
  for (const achievement of schemaAchievementsForRuntime({ schema, steamSettings })) {
    if (!achievement || achievement.name == null) continue;
    const name = String(achievement.name);
    if (!name) continue;
    const carried = times.has(name.toUpperCase());
    state[name] = {
      earned: carried,
      earned_time: carried ? times.get(name.toUpperCase()) : 0,
      max_progress: runtimeMaxProgress(achievement),
      progress: 0,
    };
  }
  return state;
}

// The save folder of a redirected setup, found on disk, else the one its emulator will create there
// (<redirect>/<appid>) once the game first saves. Null when the setup is not redirected.
function redirectedSaveDir({ steamSettings, appid } = {}) {
  const found = resolveLocalSaveDir({ steamSettings, appid });
  if (found) return found;
  const root = configuredSaveRoot(steamSettings);
  return root && appid != null && String(appid) ? path.join(root, String(appid)) : null;
}

/*
  Where the emulator of this setup keeps its saves: a configured redirect (local_save_path,
  local_save.txt, GseSavePath) replaces the standard roots for every emulator type, which keep the
  same <appid> folder below it (gbe_fork's Local_Storage: save_directory + appid).
*/
function setupSavesRoots(steamSettings, appid, types) {
  const redirected = configuredSaveRoot(steamSettings);
  if (!redirected) return writableSavesRoots(steamSettings, appid);
  return [...new Set(types.length > 0 ? types : ['gbe'])].map((type) => ({ type, root: redirected }));
}

// The folders seedRuntimeSave() writes into, so an undo record can watch them for what it creates.
function runtimeSaveFolders({ steamSettings, appid, types = ['gbe'] } = {}) {
  if (appid == null) return [];
  const wanted = new Set(types);
  return setupSavesRoots(steamSettings, String(appid), types)
    .filter((entry) => entry && entry.root && (wanted.size === 0 || wanted.has(entry.type || 'gbe')))
    .map((entry) => path.join(entry.root, String(appid)));
}

function seedRuntimeSave({ appid, schema, steamSettings, savesRoots = null, types = ['gbe'], earned = [] } = {}) {
  const summary = { appid: appid != null ? String(appid) : null, entries: 0, carried: 0, roots: [], created: [], skipped: [] };
  // The emulator saves under a Steam appid; a hand-added game's library id (manual-...) is not one.
  if (!/^[0-9]+$/.test(summary.appid || '')) return summary;

  const state = buildRuntimeAchievementsState({ schema, steamSettings, earned });
  summary.entries = Object.keys(state).length;
  summary.carried = Object.values(state).filter((entry) => entry.earned).length;
  if (summary.entries === 0) return summary;

  const wantedTypes = new Set((Array.isArray(types) ? types : [types]).filter(Boolean));
  const roots = savesRoots || setupSavesRoots(steamSettings, summary.appid, [...wantedTypes]);
  for (const rootInfo of roots) {
    if (!rootInfo || !rootInfo.root) continue;
    const type = rootInfo.type || 'gbe';
    if (wantedTypes.size > 0 && !wantedTypes.has(type)) continue;

    const folder = path.join(rootInfo.root, summary.appid);
    const file = path.join(folder, 'achievements.json');
    summary.roots.push({ type, folder, file });
    fs.mkdirSync(folder, { recursive: true });
    if (type === 'gbe') fs.mkdirSync(path.join(folder, 'stats'), { recursive: true });

    if (fs.existsSync(file)) {
      summary.skipped.push({ type, file, reason: 'exists' });
      continue;
    }

    fs.writeFileSync(file, JSON.stringify(state, null, 2));
    // Recorded, so a later diagnosis can say "AW Next wrote this, the emulator has not" instead of
    // reporting the placeholder as evidence the setup works.
    // A carried unlock is still AW's writing, not the emulator's: the marker keeps saying so.
    runtimeSaveSeed.record(file, { appid: summary.appid, entries: summary.entries, ...(summary.carried > 0 ? { carried: summary.carried } : {}) });
    summary.created.push({ type, file });
  }
  return summary;
}

// The placeholders an earlier seed left in the standard roots of a setup that saves elsewhere.
function forgetMisplacedSeeds({ appid, steamSettings, savesRoots = writableSavesRoots(steamSettings, appid) } = {}) {
  if (appid == null || !configuredSaveRoot(steamSettings)) return [];
  return (savesRoots || []).map(({ root }) => path.join(root, String(appid), 'achievements.json')).filter((file) => runtimeSaveSeed.forget(file));
}

/*
  A steam_api dll that steam_interfaces.txt could still be generated from: AW Next's own one-time
  .bak first, then any copy on disk that is not itself an emulator. A repack that shipped its
  emulator where the original used to be leaves none, and the file can then never be produced - GSE
  falls back to its built-in interface versions. gbeInstaller.interfaceSourceFor makes the same call
  at install time and only writes it to the log; this is the same answer, in the report.
*/
// Same list as gbeInstaller's, which this module does not load.
const PRESERVED_ORIGINAL_SUFFIXES = ['.rne', '.rne.bak', '.cdx', '.cdx.bak'];

function originalSteamApiDll(dirs) {
  const seen = new Set();
  for (const dir of dirs || []) {
    if (!dir) continue;
    const key = path.resolve(dir).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    for (const name of EMU_DLL_NAMES) {
      // RUNE keeps the Valve dll it replaced as steam_api64.rne, CODEX as steam_api64.cdx (see
      // gbeInstaller.preservedOriginalsFor); the marker test below still decides.
      const stem = name.replace(/\.dll$/i, '');
      // Before AW Next's own .bak, which holds the crack's runtime once the swap has run.
      const preserved = PRESERVED_ORIGINAL_SUFFIXES.map((suffix) => `${stem}${suffix}`);
      const candidates = [...preserved, `${name}.bak`, name].map((file) => path.join(dir, file));
      for (const candidate of candidates) {
        try {
          if (!fs.existsSync(candidate)) continue;
        } catch {
          continue;
        }
        if (crackLoaderDetect.isEmulatorDll(candidate)) continue;
        return candidate;
      }
    }
  }
  return '';
}

// Diagnose a game's Goldberg/GBE achievement setup. cfg: { gameDir, appid, schema, savesRoots? }.
// Returns a structured report; report.issues is an array of { level, code, message }.
function readAppIdFile(file) {
  try {
    return fs.readFileSync(file, 'utf8').trim();
  } catch {
    return '';
  }
}

function isInside(file, dir) {
  const relative = path.relative(path.resolve(dir), path.resolve(file));
  return !!relative && !relative.startsWith('..') && !path.isAbsolute(relative);
}

// Health reports for a whole library run back to back; read Steam's shortcuts once for all of them.
let shortcutMemo = { at: 0, launches: [] };
function steamShortcutLaunches() {
  if (Date.now() - shortcutMemo.at < 30 * 1000) return shortcutMemo.launches;
  let launches = [];
  try {
    launches = require(path.join(__dirname, 'steamLibrary.js')).shortcutLaunches();
  } catch {
    /* no Steam here */
  }
  shortcutMemo = { at: Date.now(), launches };
  return launches;
}

// The emulator dll went in over a crack, and that crack's saves kept changing afterwards: the game
// never loads the swapped dll. `setupAt` is the newest emulator dll's write time.
function reportSwitchStillServed(gameDir, dlls, add) {
  let setupAt = 0;
  for (const dll of dlls) {
    if (!crackLoaderDetect.isEmulatorDll(dll)) continue;
    try {
      setupAt = Math.max(setupAt, fs.statSync(dll).mtimeMs);
    } catch {
      /* gone since the walk */
    }
  }
  const dirs = [gameDir, ...dlls.map((dll) => path.dirname(dll))];
  const still = crackLoaderDetect.switchedLoaderStillSaving(dirs, setupAt);
  if (!still) return;
  add(
    'error',
    'SWITCHED_LOADER_STILL_SAVING',
    `${still.name} still wrote ${still.file} after the emulator replaced it, so the game does not load the swapped steam_api dll: another file of the release still runs ${still.name}.`,
    { loader: still.name, folder: still.folder, file: still.file, at: still.at }
  );
}

// `reference` is { progress, stats, origin } from schemaReference (the authoritative definitions);
// `canGenerate` says the schema rewrite will run the generator (Advanced steam_settings).
function diagnose({ gameDir, appid, schema, exe = '', savesRoots = defaultSavesRoots(gameDir), shortcutExes = steamShortcutLaunches, reference = {}, canGenerate = false }) {
  const report = {
    gameDir,
    appid: appid != null ? String(appid) : null,
    steamSettings: null,
    emulator: 'none', // 'gbe' | 'goldberg' | 'none' - the SHAPE on disk, not a product name
    loader: null, // which emulator supplied the dll, when it can be named (ALI213, OnlineFix, ...)
    dllDirs: [], // the folders the replaced steam_api dll(s) sit in - where the emulator reads settings
    engineDllDirs: [], // packaged-Unreal Steamworks folders: the dll the engine loads, whatever else is on disk
    settingsBesideDll: null, // null when no dll was found, otherwise whether steam_settings is beside one
    foreignRuntimeDirs: [], // folders whose steam_api dll is somebody else's runtime, so the settings there are inert
    proxiedRuntimes: [], // { runtime, loadedBy }: a renamed GBE build the release loads beside Valve's dll
    save: null, // runtime unlock-state summary (from inspectSaveState)
    localSaveDir: null, // set when configs.user.ini / local_save.txt redirects the save folder
    ok: false,
    issues: [],
    achievements: {
      expected: schema && schema.achievement ? schema.achievement.total ?? (schema.achievement.list || []).length : null,
      found: 0,
      missing: [], // schema achievement names absent from achievements.json
      missingIcons: [], // referenced icon files that don't exist on disk
      iconsUnavailable: false, // ...and Steam has no artwork for this appid, so fetching them cannot help
    },
  };
  // `data` carries the values behind the message for the issues a repair can act on, so a caller
  // never has to parse an English sentence to know what to write (see APPID_MISMATCH below).
  const add = (level, code, message, data = null) => report.issues.push(data ? { level, code, message, data } : { level, code, message });

  // Runtime unlock state is independent of the steam_settings schema, so report it regardless. It is
  // re-read below once steam_settings is known, because a setup that redirects its save folder keeps
  // nothing in the standard roots this first pass looks at.
  report.save = inspectSaveState(appid, savesRoots);

  if (!gameDir || !fs.existsSync(gameDir)) {
    add('error', 'NO_GAME_DIR', `Game folder not found: ${gameDir}`);
    return report;
  }

  const emu = detectEmulator(gameDir);
  report.emulator = emu.type;
  report.loader = emu.loader;
  const dllDirs = [];
  for (const dllPath of emu.dll) {
    const dir = path.dirname(dllPath);
    if (!dllDirs.some((known) => sameDir(known, dir))) dllDirs.push(dir);
  }
  report.dllDirs = dllDirs;
  report.engineDllDirs = unrealLayout.steamworksDllDirs(gameDir);
  const steamSettings = emu.steamSettings || findSteamSettings(gameDir);
  report.steamSettings = steamSettings;
  // OnlineFix, CODEX, TENOKE... emulate Steam on their own and never read steam_settings. Their
  // folder was reported as "Goldberg not set up", with a repair that writes files nothing loads.
  // Unless the dll the game loads is GBE: that one does read steam_settings.
  const servingLoader = gbeIsLoaded(gameDir, emu) ? null : crackLoaderDetect.detectWorkingCrackLoader(gameDir);
  // ColdClient is GBE underneath: it does read the steam_settings beside its loader, and only that one.
  const readsOwnSettings = servingLoader && servingLoader.name === 'ColdClient';
  const servedByLoader = () => {
    report.loader = servingLoader.name;
    const how = readsOwnSettings ? 'reads the steam_settings beside its loader' : 'keeps its own achievement saves and does not use steam_settings';
    add('info', 'SERVED_BY_LOADER', `This game is served by ${servingLoader.name}, which ${how}.${readsOwnSettings ? '' : ' Nothing to repair here.'}`);
    report.ok = true;
    return report;
  };
  if (!steamSettings) {
    if (servingLoader) return servedByLoader();
    if (writtenWithoutEmulator(report.save, emu.dll)) {
      add('info', 'SAVE_WITHOUT_EMULATOR', `${report.save.file} is written by something other than a Steam emulator (a mod or a tool of its own). Nothing to set up here.`);
      report.ok = true;
      return report;
    }
    add('error', 'NO_STEAM_SETTINGS', 'No steam_settings folder found beside the emulator - Goldberg/GBE is likely not set up.');
    return report;
  }
  // A working crack never opens this folder, whoever wrote it, so validating it produced a page of
  // faults on a working game. Swapping a crack that IS the dll (TENOKE, RUNE) for GBE stays a choice
  // Game Health offers, never an error: the crack may be what unlocks the game's DLC.
  // ColdClient's own steam_settings is read by GBE's steamclient, so it gets the file checks below.
  const loaderSettings = !!servingLoader && readsOwnSettings && sameDir(path.dirname(steamSettings), servingLoader.dir);
  if (servingLoader) {
    servedByLoader();
    if (loaderSettings) report.dllDirs = [servingLoader.dir];
  }
  if (servingLoader && !loaderSettings) {
    const awCreated = awManagedConfig.isCreatedByAw(steamSettings);
    add(
      'info',
      'UNUSED_STEAM_SETTINGS',
      `${steamSettings} is not read by ${servingLoader.name}.${awCreated ? " AW Next created it: right-click > Emulator > Remove AW Next's emulator configuration deletes it." : ''}`,
      { dir: steamSettings, awCreated }
    );
    return report;
  }
  reportSwitchStillServed(gameDir, emu.dll, add);

  /*
    A complete steam_settings the emulator never reads looks exactly like a working setup: the
    schema validates, every icon is there, and no unlock is ever written. Report it, and carry the
    dll folders so the repair can write into the one the emulator does read (see hasEmuDllBeside).
  */
  const settingsParent = path.dirname(steamSettings);
  // GBE's steamclient (or a renamed build a proxy loads) beside the folder reads it, wherever Valve's
  // steam_api sits. A Denuvo release keeps that dll untouched on purpose (#167).
  const runsBesideSettings = !!crackLoaderDetect.proxyLoadedRuntime(settingsParent);
  report.settingsBesideDll = loaderSettings || runsBesideSettings || (dllDirs.length > 0 ? dllDirs.some((dir) => sameDir(dir, settingsParent)) : null);
  if (report.settingsBesideDll === false) {
    add(
      'warning',
      'SETTINGS_NOT_BESIDE_DLL',
      `steam_settings is in ${settingsParent} but the emulator dll is in ${dllDirs.join(', ')} - Goldberg/GBE only reads steam_settings from the folder its own dll was loaded from, so none of these settings are applied.`,
      { settingsDir: settingsParent, dllDirs }
    );
  }

  // REFramework makes the emulator read steam_settings from _storage_ (util/reframeworkStorage.js).
  const hidden = report.settingsBesideDll === false ? null : reframeworkStorage.inspect(steamSettings);
  if (hidden && hidden.state !== 'current') {
    const where = `REFramework makes the emulator look for its settings in ${hidden.target}`;
    const why =
      hidden.state === 'no-storage'
        ? `${where} once it has created ${hidden.storageDir} (first launch of a recent RE Engine game); copying steam_settings there keeps unlocks recorded.`
        : `${where}, which ${hidden.state === 'stale' ? `holds an old copy (${hidden.stale.join(', ')})` : 'does not exist'}, so unlocks are not saved.`;
    add(hidden.state === 'no-storage' ? 'info' : 'warning', 'REFRAMEWORK_HIDES_SETTINGS', why, {
      state: hidden.state,
      target: hidden.target,
      storageDir: hidden.storageDir,
      stale: hidden.stale,
    });
  }

  /*
    A packaged Unreal build loads steam_api by explicit path from Engine/Binaries/ThirdParty/
    Steamworks and from nowhere else, whatever sits beside the executable or at the game root. A
    setup that leaves that folder without a steam_settings is therefore read by nothing, and the
    rest of this report - complete schema, every icon, no missing key - says nothing about it.
  */
  const engineUnconfigured = report.engineDllDirs.filter(
    (dir) => !sameDir(dir, settingsParent) && !fs.existsSync(path.join(dir, 'steam_settings'))
  );
  if (!loaderSettings && !runsBesideSettings && report.engineDllDirs.length > 0 && engineUnconfigured.length === report.engineDllDirs.length) {
    add(
      'warning',
      'UNREAL_ENGINE_DLL_UNCONFIGURED',
      `This is a packaged Unreal Engine build: it loads steam_api from ${engineUnconfigured.join(', ')} and has no steam_settings there, so the settings in ${settingsParent} are never read.`,
      { settingsDir: settingsParent, engineDllDirs: engineUnconfigured }
    );
  }

  /*
    A steam_settings folder is only ever read by a dll that reads steam_settings at all. A scene
    crack (RUNE, CODEX, ...) ships a runtime of its own that keeps unlocks in its own tree and
    ignores the folder entirely - and that folder's mere presence beside the dll is what made the
    install count as "set up" in the first place, so the whole report below went green while the
    game recorded nothing. Only folders whose settings this report is validating are checked, so a
    build's unused Win32 copy is never mistaken for the runtime (Little Nightmares Enhanced Edition).
  */
  const servedDirs = [settingsParent, ...report.engineDllDirs.filter((dir) => fs.existsSync(path.join(dir, 'steam_settings')))].filter(
    (dir, index, all) => all.findIndex((other) => sameDir(other, dir)) === index
  );
  // `exe`: the game's executable, so only the steam_api dll it imports is judged.
  const imported = steamApiImportedBy(exe);
  const servedRuntimes = servedDirs.map((dir) => ({ dir, ...runtimeDllsIn(dir, imported) })).filter((entry) => entry.dlls.length > 0 || entry.proxied);
  const inertDirs = servedRuntimes.filter((entry) => !entry.emulated).map((entry) => entry.dir);
  report.foreignRuntimeDirs = inertDirs;
  report.proxiedRuntimes = servedRuntimes.filter((entry) => entry.proxied).map((entry) => entry.proxied);
  // Only when NO served folder has a real runtime: one good dll is enough for the setup to work.
  const allInert = !loaderSettings && inertDirs.length > 0 && inertDirs.length === servedRuntimes.length;
  const unityInert = allInert || loaderSettings ? [] : unityPluginsNotEmulated(gameDir, runsBesideSettings);
  const moduleInert = allInert || loaderSettings || unityInert.length > 0 ? [] : nativeModulesNotEmulated(gameDir, runsBesideSettings);
  // Nothing under <Game>_Data itself is ever loaded: the game runs without any steam_api.
  const strayDirs = loaderSettings || runsBesideSettings || crackLoaderDetect.proxyLoadedRuntime(gameDir) ? [] : unityLayout.strayDllDirs(gameDir);
  if (strayDirs.length > 0) {
    add(
      'error',
      'UNITY_DLL_NOT_LOADED',
      `This Unity game loads steam_api from ${strayDirs.map((entry) => entry.target).join(', ')}, not from ${strayDirs.map((entry) => entry.dir).join(', ')}, so the emulator never runs and nothing is saved.`,
      { dllDirs: strayDirs.map((entry) => entry.dir), targets: strayDirs.map((entry) => entry.target) }
    );
  } else if (allInert) {
    // VOICES38 needs the Valve dll it ships: no runtime is ever swapped in there.
    const keptBy = inertDirs.map(crackLoaderDetect.steamApiKeptBy).find(Boolean) || '';
    // An emulator only in the dll of the other architecture: name the one the game really loads.
    const otherArch = !!imported && servedRuntimes.some((entry) => entry.dlls.some((dll) => crackLoaderDetect.isEmulatorDll(dll)));
    const which = otherArch
      ? `${path.basename(exe)} is ${imported === 'steam_api64.dll' ? '64' : '32'}-bit and loads ${imported} in ${inertDirs.join(', ')}, which is not a Goldberg/GBE runtime (the emulator there is the other architecture's dll, which this game never loads)`
      : `The steam_api dll in ${inertDirs.join(', ')} is not a Goldberg/GBE runtime`;
    add(
      'error',
      'RUNTIME_DLL_NOT_EMULATOR',
      `${which}${report.loader ? ` (${report.loader})` : ''}, so the steam_settings beside it is never read and none of these settings apply.${keptBy ? ` ${keptBy} needs that dll: replacing it crashes the game.` : ''}`,
      { dllDirs: inertDirs, loader: report.loader || '', ...(keptBy ? { keptBy } : {}), ...(otherArch ? { loadedDll: imported } : {}) }
    );
  } else if (unityInert.length > 0) {
    report.foreignRuntimeDirs = [...inertDirs, ...unityInert];
    add(
      'error',
      'RUNTIME_DLL_NOT_EMULATOR',
      `This Unity game loads the steam_api dll in ${unityInert.join(', ')}, which is not a Goldberg/GBE runtime${report.loader ? ` (${report.loader})` : ''}, so the emulator elsewhere in the folder is never loaded and nothing is saved.`,
      { dllDirs: unityInert, loader: report.loader || '' }
    );
  } else if (moduleInert.length > 0) {
    report.foreignRuntimeDirs = [...inertDirs, ...moduleInert];
    add(
      'error',
      'RUNTIME_DLL_NOT_EMULATOR',
      `This Electron game's Steam module loads the steam_api dll in ${moduleInert.join(', ')}, which is not a Goldberg/GBE runtime${report.loader ? ` (${report.loader})` : ''}, so the emulator elsewhere in the folder is never loaded and nothing is saved.`,
      { dllDirs: moduleInert, loader: report.loader || '' }
    );
  }

  const localSaveDir = resolveLocalSaveDir({ steamSettings, appid: report.appid });
  report.localSaveDir = localSaveDir || null;
  if (localSaveDir) report.save = inspectSaveState(appid, savesRoots, localSaveDir);

  // steam_appid.txt (GBE reads the appid from here or the dll name). A ColdClient loader with its own
  // AppId= never reads it, and coldClient.diagnose() checks that id instead.
  const appidTxt = path.join(steamSettings, 'steam_appid.txt');
  const loaderConfig = loaderSettings || runsBesideSettings ? coldClient.readConfig(settingsParent) : null;
  // The loader names the game itself.
  const loaderNamesAppid = Boolean(loaderConfig && loaderConfig.appIdFromIni);
  if (!loaderNamesAppid && fs.existsSync(appidTxt)) {
    const onDisk = fs.readFileSync(appidTxt, 'utf8').trim();
    if (report.appid && onDisk && (canonicalSteamAppid(onDisk) || onDisk) !== (canonicalSteamAppid(report.appid) || String(report.appid))) {
      add(
        'warning',
        'APPID_MISMATCH',
        `steam_appid.txt (${onDisk}) does not match the detected appid (${report.appid}).`,
        { onDisk, expected: String(report.appid), file: appidTxt }
      );
    }
  } else if (!loaderNamesAppid) {
    add('warning', 'NO_APPID_TXT', 'steam_appid.txt is missing in steam_settings.');
  }

  /*
    A non-Steam shortcut (for Steam Input) hands the game SteamAppId/SteamGameId, which gbe_fork
    reads before its own steam_appid.txt. With no steam_appid.txt in the folder the shortcut starts
    in, the unlocks go to GSE Saves\<the shortcut's id>, which AW reads as part of the game (see
    util/shortcutSaveIds.js). A file there naming another game is a real mismatch; one AW Next wrote
    itself in an earlier version is offered for removal, since Steam then stops counting play time.
  */
  report.launchDirs = shortcutLaunchDirs(gameDir, shortcutExes);
  const expectedAppid = report.appid || readAppIdFile(appidTxt);
  if (awManagedConfig.stripLaunchAppIds(steamSettings, { dryRun: true }).length > 0) {
    add('warning', 'AW_LAUNCH_APPID', 'AW Next once wrote a steam_appid.txt for a Steam shortcut. Steam then no longer sees the game as running, so its play time is lost; AW Next reads the shortcut\'s own save folder without it.');
  }
  for (const dir of report.launchDirs) {
    const file = path.join(dir, 'steam_appid.txt');
    const onDisk = readAppIdFile(file);
    if (fs.existsSync(file) && expectedAppid && onDisk && onDisk !== expectedAppid) {
      add('warning', 'APPID_MISMATCH', `steam_appid.txt in the folder a Steam shortcut starts in (${onDisk}) does not match the detected appid (${expectedAppid}).`, {
        onDisk,
        expected: String(expectedAppid),
        file,
      });
    }
  }

  /*
    Runtime configuration, not achievement schema, read the way the emulator reads it (#196): a key
    set in the global GSE Saves settings folder is as configured as one beside the dll. These are
    configuration notes; a schema can be complete without any of them.
  */
  const effective = gbeEffectiveConfig.resolve({ steamSettings, emulator: emu.type, hosts: winHosts.hostsFor(gameDir) });
  report.configScopes = { globalDir: effective.globalDir, saveSettingsDir: effective.saveSettingsDir, files: effective.files };
  const setting = (section, key) => gbeEffectiveConfig.answered(effective, section, key);
  const enabled = (section, key) => INI_TRUE.test((setting(section, key) || {}).value || '');
  if (!effective.hasFile('configs.app.ini')) {
    add('warning', 'NO_DLC_CONFIG', 'configs.app.ini is missing - DLC unlock/enumeration is not configured.');
  } else if (gbeEffectiveConfig.dlcMode(effective) === 'none') {
    add('warning', 'BAD_DLC_CONFIG', 'configs.app.ini neither sets [app::dlcs] unlock_all=1 nor lists any DLC id.');
  }
  const mainConfigFile = path.join(steamSettings, 'configs.main.ini');
  if (!effective.hasFile('configs.main.ini')) {
    add('warning', 'NO_MAIN_CONFIG', 'configs.main.ini is missing - modern Steam ticket/token compatibility is not configured.');
  } else {
    if (!enabled('main::general', 'new_app_ticket')) {
      add('warning', 'NO_NEW_APP_TICKET', 'configs.main.ini does not enable [main::general] new_app_ticket=1.');
    }
    if (!enabled('main::general', 'gc_token')) {
      add('warning', 'NO_GC_TOKEN', 'configs.main.ini does not enable [main::general] gc_token=1.');
    }
    // GBE refuses SetStat on a stat stats.json does not declare, so with none declared every counter
    // achievement ("do X 100 times") stays locked (#161).
    if (!hasDeclaredStats(steamSettings) && !enabled('main::stats', 'allow_unknown_stats')) {
      add('warning', 'UNKNOWN_STATS_REJECTED', 'stats.json declares no stat and configs.main.ini does not set [main::stats] allow_unknown_stats=1, so the game cannot record any stat.');
    }
    /*
      offline=1 changes one thing in GBE: it answers "not logged on" (BLoggedOn, BConnected,
      GetLogonState). A game that waits for a Steam login before recording anything (Unreal's online
      subsystem: Phantom Blade Zero under ARTIFACT) then drops every unlock. Raised only while the
      save holds none: one recorded unlock proves the setting does not stop this game.
    */
    if (enabled('main::connectivity', 'offline') && !(report.save && report.save.earned > 0)) {
      add(
        'warning',
        'EMULATOR_OFFLINE',
        'configs.main.ini sets [main::connectivity] offline=1, so the emulator tells the game Steam is not logged on. A game that waits for a Steam login before recording achievements (Unreal Engine games among them) then records none.',
        // The local file is the one a fix writes: its offline=0 outranks a global offline=1.
        { file: mainConfigFile, scope: setting('main::connectivity', 'offline').scope }
      );
    }
  }
  // Steam unlocks a counter achievement itself; GBE only does it for a stat achievements.json ties to
  // it. A game missing from the public stats list has no tie, so the counter moves and nothing unlocks.
  if (report.save && report.save.file) {
    const links = inferredStatLinks({ steamSettings, schemaList: schema && schema.achievement && schema.achievement.list, saveFolders: [path.dirname(report.save.file)] });
    if (links.length > 0) {
      add('warning', 'STAT_LINK_MISSING', `${links.length} counter achievement(s) are not tied to the stat the game writes for them (${links.map((l) => l.name).join(', ')}), so GBE never unlocks them.`, { names: links.map((l) => l.name) });
    }
  }
  const userConfigFile = path.join(steamSettings, 'configs.user.ini');
  const accountName = setting('user::general', 'account_name');
  const language = setting('user::general', 'language');
  if (!accountName && !language && !fs.existsSync(userConfigFile)) {
    add('warning', 'NO_USER_CONFIG', 'configs.user.ini is missing - account name and language are not configured.');
  } else if (!accountName || !language) {
    add('warning', 'BAD_USER_CONFIG', 'configs.user.ini is missing account_name and/or language under [user::general].');
  }
  // Said, not flagged: one identity for every game is the setup GBE documents.
  const sharedIdentity = [accountName, language].find((entry) => entry && entry.scope === 'global');
  if (sharedIdentity) {
    add('info', 'USER_CONFIG_GLOBAL', `The account name or language comes from ${sharedIdentity.file}, which applies to every game this emulator runs.`, { file: sharedIdentity.file });
  }
  if (fs.existsSync(userConfigFile)) {
    const userConfig = fs.readFileSync(userConfigFile, 'utf8');
    const savePathMatch = userConfig.match(/^[ \t]*local_save_path[ \t]*=[ \t]*(\S.*?)[ \t]*$/im);
    if (savePathMatch && savePathMatch[1] && savePathMatch[1].trim()) {
      const configuredRoot = configuredSaveRoot(steamSettings);
      const pendingSaveRoot = configuredRoot && fs.existsSync(path.dirname(configuredRoot)) ? configuredRoot : '';
      // A redirected save folder is only a problem when AW cannot find it. resolveLocalSaveDir
      // resolves the configured path and report.save reads from it, so a working redirect is
      // reported as info, not as the unfixable warning it would otherwise be.
      if (localSaveDir) {
        add('info', 'CUSTOM_SAVE_PATH', `Saves are redirected by configs.user.ini to ${localSaveDir} - AW reads them there.`, { path: localSaveDir });
      } else if (isPlaceholderSavePath(savePathMatch[1])) {
        // Nobody chose this: GBE's example value left active by a repack. repair() blanks it.
        add(
          'warning',
          'PLACEHOLDER_SAVE_PATH',
          `configs.user.ini still carries GBE's example local_save_path=${savePathMatch[1].trim()} - saves land in a folder named after it instead of GSE Saves.`,
          { configured: savePathMatch[1].trim() }
        );
      } else if (pendingSaveRoot) {
        // Not played since the redirect was set: the scan records the folder for the Watchdog all
        // the same (recordSaveRedirects), so the first save the game writes there is read.
        add('info', 'CUSTOM_SAVE_PATH', `Saves are redirected by configs.user.ini to ${pendingSaveRoot}, not created yet - AW reads them there once the game writes them.`, {
          path: pendingSaveRoot,
        });
      } else {
        add(
          'warning',
          'CUSTOM_SAVE_PATH',
          `configs.user.ini sets local_save_path=${savePathMatch[1].trim()}, and no save folder was found there - runtime saves are written outside AW's monitored GSE Saves folder.`,
          { configured: savePathMatch[1].trim() }
        );
      }
    }
  }

  /*
    steam_interfaces.txt lists the Steamworks interface versions the game asks for, and GSE can only
    be handed it - AW Next generates it from the game's ORIGINAL dll. Missing, the emulator answers
    from its own built-in versions, which is right for most titles and not for all. Reported at info
    level in both cases: this is the one part of a complete-looking setup a repair cannot always
    supply, and painting every working repack orange over it would say nothing useful.
  */
  // ColdClient's steamclient answers each interface by the name the game asks for: no list needed.
  if (!loaderSettings && !usableInterfacesFile(steamSettings)) {
    // A list naming no version counts as none (util/steamInterfacesFile.js), and is called so.
    const absent = fs.existsSync(path.join(steamSettings, 'steam_interfaces.txt')) ? 'names no interface version in' : 'is missing from';
    const original = originalSteamApiDll([...dllDirs, ...report.engineDllDirs, settingsParent]);
    const proxied = report.proxiedRuntimes[0];
    if (proxied) {
      // Reinstalling the runtime would replace the Valve dll this release depends on.
      add(
        'info',
        'NO_STEAM_INTERFACES_PROXIED',
        `steam_interfaces.txt ${absent} ${steamSettings}. This release loads its own emulator (${path.basename(proxied.runtime)}${proxied.loadedBy ? ` through ${path.basename(proxied.loadedBy)}` : ''}), which answers with its built-in interface versions.`,
        { steamSettings, runtime: proxied.runtime }
      );
    } else if (original) {
      add(
        'info',
        'NO_STEAM_INTERFACES',
        `steam_interfaces.txt ${absent} ${steamSettings}. It can be generated from ${original} by installing the emulator runtime again.`,
        { steamSettings, source: original }
      );
    } else {
      add(
        'info',
        'NO_STEAM_INTERFACES_UNRECOVERABLE',
        `steam_interfaces.txt ${absent} ${steamSettings} and no original Steam API dll is left on disk to generate it from - this release shipped its own emulator in its place - so the emulator answers with its built-in interface versions.`,
        { steamSettings }
      );
    }
  }

  // achievements.json
  const achFile = path.join(steamSettings, 'achievements.json');
  if (!fs.existsSync(achFile)) {
    add('error', 'NO_ACHIEVEMENTS_JSON', 'achievements.json is missing - in-game achievement pop-ups/icons will not work.');
    return report;
  }

  let parsed;
  try {
    parsed = readJsonFile(achFile);
  } catch (e) {
    add('error', 'BAD_ACHIEVEMENTS_JSON', `achievements.json is not valid JSON: ${e.message}`);
    return report;
  }
  if (!Array.isArray(parsed)) {
    add('error', 'ACHIEVEMENTS_JSON_NOT_ARRAY', 'achievements.json must be a JSON array of achievement objects.');
    return report;
  }
  report.achievements.found = parsed.length;

  const byName = new Map(parsed.filter((a) => a && a.name != null).map((a) => [String(a.name).toUpperCase(), a]));

  // Cross-check against the known schema (if available)
  const schemaList = (schema && schema.achievement && schema.achievement.list) || [];
  for (const a of schemaList) {
    if (!byName.has(String(a.name).toUpperCase())) report.achievements.missing.push(a.name);
  }
  if (report.achievements.missing.length > 0) {
    add(
      'error',
      'MISSING_ACHIEVEMENTS',
      `${report.achievements.missing.length} achievement(s) from the schema are absent from achievements.json (fabricated/incomplete file).`
    );
  }

  // Entries with empty/placeholder names (fabricated files)
  const blankNames = parsed.filter((a) => !a || a.name == null || String(a.name).trim() === '').length;
  if (blankNames > 0) add('warning', 'BLANK_NAMES', `${blankNames} achievement entr(ies) have an empty name.`);

  // Icon files referenced but missing on disk
  for (const a of parsed) {
    // icon_gray is the modern GBE spelling, icongray the old one it still reads.
    for (const key of ['icon', 'icon_gray', 'icongray']) {
      const ref = a && a[key];
      if (ref && !/^https?:\/\//i.test(ref)) {
        const p = path.join(steamSettings, ref);
        if (!fs.existsSync(p)) report.achievements.missingIcons.push(ref);
      }
    }
  }
  if (report.achievements.missingIcons.length > 0) {
    // info, not warning: an unrepairable fact belongs in neither the "points to review" count nor
    // behind a repair button. issuesAtLevel('warning') is what feeds both, so the level is the fix.
    const iconDir = path.posix.dirname(String(report.achievements.missingIcons[0]).replace(/\\/g, '/'));
    const artworkMarker = readArtworkMarker(steamSettings, iconDir === '.' ? 'images' : iconDir);
    report.achievements.iconsUnavailable = !!(artworkMarker && !artworkMarker.stale);
    if (report.achievements.iconsUnavailable) {
      add('info', 'ICONS_UNAVAILABLE', `${report.achievements.missingIcons.length} icon(s) are missing because Steam publishes no achievement artwork for this appid yet.`);
    } else {
      add('warning', 'MISSING_ICONS', `${report.achievements.missingIcons.length} referenced icon file(s) are missing on disk.`);
    }
  }

  /*
    Progress and stat definitions behind matching ids and counts (#194): measured against the
    reference the caller loaded, and against the counters Steam lists. An untied counter is worth a
    warning only when something can tie it: a reference, or the generator the rewrite will run.
  */
  const linkedBySave = new Set(report.issues.filter((issue) => issue.code === 'STAT_LINK_MISSING').flatMap((issue) => (issue.data && issue.data.names) || []).map((name) => String(name).toUpperCase()));
  let declaredStats = [];
  try {
    declaredStats = readJsonFile(path.join(steamSettings, 'stats.json'));
  } catch {
    /* absent or unreadable: nothing is declared */
  }
  const drift = gbeSchema.drift({ entries: parsed, stats: declaredStats, schemaList, reference: reference || {} });
  const unknownStatsAllowed = gbeEffectiveConfig.allowsUnknownStats(effective);
  const untied = canGenerate ? drift.untied.filter((name) => !linkedBySave.has(String(name).toUpperCase())) : [];
  const undeclared = unknownStatsAllowed ? [] : drift.undeclared;
  const outdated = [...drift.missing, ...drift.changed, ...untied];
  const { mistyped } = drift;
  if (outdated.length > 0 || undeclared.length > 0 || mistyped.length > 0) {
    add(
      'warning',
      'PROGRESS_OUTDATED',
      `${outdated.length} progress definition(s) are missing or outdated in achievements.json${undeclared.length ? ` and ${undeclared.length} stat(s) are not declared in stats.json` : ''}${mistyped.length ? `; ${mistyped.length} stat(s) in stats.json have a type the game does not set (${mistyped.join(', ')}), so GBE refuses them` : ''}${reference && reference.origin ? ` (compared with ${reference.origin})` : ''}.`,
      { count: outdated.length + undeclared.length + mistyped.length, missing: drift.missing, changed: drift.changed, untied, undeclared, mistyped, origin: (reference && reference.origin) || null }
    );
  }

  const reached = report.save && report.save.file ? statGoalsReached({ steamSettings, entries: parsed, saveFile: report.save.file }) : [];
  if (reached.length > 0) {
    add(
      'info',
      'STAT_GOAL_REACHED',
      `${reached.length} counter achievement(s) have reached their stat goal but the emulator never unlocked them (${reached.join(', ')}): GBE only unlocks one when the stat changes, and this one was already there. AW Next counts them as unlocked; the game's own overlay still shows them locked.`,
      { names: reached }
    );
  }

  // Steam itself publishes some achievements without a description: only a blank the known list can
  // fill is worth a warning, or the rewrite it offers would never clear it.
  const described = new Map(schemaList.map((a) => [String(a.name).toUpperCase(), !gbeSchema.blankText(a.description)]));
  const blankDesc = parsed.filter((a) => a && gbeSchema.blankText(a.description) && described.get(String(a.name).toUpperCase()) !== false).length;
  if (blankDesc > 0) add('warning', 'BLANK_DESCRIPTIONS', `${blankDesc} achievement(s) have no description.`);

  // The schema can be perfectly valid while every achievement still shows locked: that just means
  // the emulator hasn't written any unlock state yet. Surface it as info so users stop reporting a
  // correct 0% game as a bug (it's the #1 "locked despite GBE files" confusion).
  if (report.save && report.save.exists && report.save.seeded) {
    /*
      The file is there and every achievement in it is locked - because AW Next wrote it, and the
      emulator has not written to it since. Reporting that as "runtime save found" is how a game
      that records nothing passes for a healthy setup: the placeholder is indistinguishable from a
      real save with no unlocks yet, unless the report says which one it is.
    */
    add(
      'info',
      'SAVE_SEEDED_NOT_WRITTEN',
      `The runtime save at ${report.save.file} is still the locked placeholder AW Next wrote when this setup was applied - the emulator has not written to it. If the game has been played since, its steam_api dll is not the one the process loads.`,
      { file: report.save.file, total: report.save.total }
    );
  } else if (report.save && report.save.exists) {
    add('info', 'SAVE_PRESENT', `Runtime save found (${report.save.type}): ${report.save.earned}/${report.save.total} unlocked.`);
  } else {
    add('info', 'NO_SAVE_YET', 'No runtime save has been written yet. If achievements unlocked in-game, the emulator/token may not be creating GSE/Goldberg save files or may be writing to a custom local_save_path.');
  }

  report.ok = !report.issues.some((i) => i.level === 'error');
  return report;
}

// How configs.app.ini hands out DLC ownership. Both 'unlock-all' and 'explicit' are valid setups:
// Capcom titles and games with dummy anti-emulator DLC checks crash with unlock_all=1 and need
// unlock_all=0 plus the real id list, so only 'none' is a misconfiguration.
function dlcConfigMode(text) {
  const doc = parseIni(String(text || ''));
  const section = getIniSection(doc, 'app::dlcs');
  if (!section) return 'none';
  let unlockAll = false;
  let listed = false;
  for (const line of section.body) {
    if (/^\s*unlock_all\s*=\s*1\s*$/i.test(line)) unlockAll = true;
    else if (/^\s*\d+\s*=/.test(line)) listed = true;
  }
  if (unlockAll) return 'unlock-all';
  return listed ? 'explicit' : 'none';
}

// Write/merge configs.app.ini so GBE Fork reports every DLC as owned: unlock_all=1 for ownership
// queries plus the id=name list for enumeration APIs. Existing entries are preserved and unioned,
// and a hand-curated explicit list (unlock_all=0 with ids) keeps unlock_all=0 unless the caller
// forces it with `forceUnlockAll`. Such a list never gains an `unlisted` id (one the store does not
// show): it may be the dummy DLC a game checks to spot an emulator.
function writeDlcConfig({ steamSettings, dlcs = [], unlockAll = true, forceUnlockAll = false, backupDir = null } = {}) {
  if (!steamSettings) throw new Error('writeDlcConfig: steamSettings path is required');
  const file = path.join(steamSettings, 'configs.app.ini');
  const previous = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const curated = !forceUnlockAll && dlcConfigMode(previous) === 'explicit';
  if (curated) unlockAll = false;
  const doc = parseIni(previous);

  // Preserve any id=name entries already in the file, then union the fetched list on top.
  const map = new Map();
  const existing = getIniSection(doc, 'app::dlcs');
  if (existing) {
    for (const line of existing.body) {
      const m = line.match(/^\s*(\d+)\s*=\s*(.*)$/);
      if (m) map.set(m[1], sanitizeIniValue(m[2]));
    }
  }
  for (const d of Array.isArray(dlcs) ? dlcs : []) {
    if (curated && d && d.unlisted) continue;
    const id = d && d.appid != null ? String(d.appid).trim() : '';
    if (/^\d+$/.test(id) && !map.has(id)) map.set(id, sanitizeIniValue(d.name) || `DLC ${id}`);
  }

  const body = [
    '; Managed by AW Next - enable all DLCs for this game.',
    "; unlock_all=1 reports every DLC as owned; the id=name list below lets games that enumerate",
    '; their DLCs (GetDLCCount/BGetDLCDataByIndex) see them too.',
    `unlock_all=${unlockAll ? '1' : '0'}`,
    ...[...map.entries()].map(([id, name]) => `${id}=${name}`),
  ];
  upsertIniSection(doc, 'app::dlcs', body);

  fs.mkdirSync(steamSettings, { recursive: true });
  const next = stringifyIni(doc);
  if (next !== previous) keepOriginal(file, backupDir);
  fs.writeFileSync(file, next);
  return { file, count: map.size, unlockAll: !!unlockAll };
}

function offlineModeOn(text) {
  return INI_TRUE.test(readIniSectionValues(parseIni(text), 'main::connectivity').offline || '');
}

// Write/merge configs.main.ini with the modern GBE switches newer Steamworks/PSPC titles need
// (newer auth ticket + Game Coordinator token). achievements_bypass is left at the user's value:
// forcing SetAchievement() true is a workaround, not a default. allow_unknown_stats is set because AW
// can only declare the stats a public list knows, and a stat GBE refuses is a counter that never moves.
// `online` turns an existing offline=1 off; only a repair of EMULATOR_OFFLINE asks for it, since a
// release may set it on purpose and it is harmless to every game that records unlocks anyway.
function writeMainConfig({ steamSettings, backupDir = null, online = false } = {}) {
  if (!steamSettings) throw new Error('writeMainConfig: steamSettings path is required');
  const file = path.join(steamSettings, 'configs.main.ini');
  const previous = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const doc = parseIni(previous);
  let general = getIniSection(doc, 'main::general');
  if (!general) {
    general = { key: 'main::general', header: '[main::general]', body: [] };
    doc.sections.push(general);
  }
  general.body = upsertIniKeys(general.body, { new_app_ticket: '1', gc_token: '1' });

  let stats = getIniSection(doc, 'main::stats');
  if (!stats) {
    stats = { key: 'main::stats', header: '[main::stats]', body: [] };
    doc.sections.push(stats);
  }
  stats.body = upsertIniKeys(stats.body, {
    stat_achievement_progress_functionality: '1',
    save_only_higher_stat_achievement_progress: '1',
    allow_unknown_stats: '1',
  });

  const wentOnline = online && offlineModeOn(previous);
  if (wentOnline) {
    const connectivity = getIniSection(doc, 'main::connectivity');
    connectivity.body = awManagedConfig.markOfflineOff(connectivity.body);
  }

  fs.mkdirSync(steamSettings, { recursive: true });
  const next = stringifyIni(doc);
  const changed = previous !== next;
  if (changed) keepOriginal(file, backupDir);
  if (changed) fs.writeFileSync(file, next);
  return { file, changed, newAppTicket: true, gcToken: true, wentOnline };
}

function offlineModeIn(steamSettings) {
  const file = steamSettings ? path.join(steamSettings, 'configs.main.ini') : '';
  return !!file && fs.existsSync(file) && offlineModeOn(fs.readFileSync(file, 'utf8'));
}

/*
  Turn offline=1 off and touch nothing else: the action for a setup AW Next does not otherwise
  rewrite (ColdClient). The file is copied to .aw-backups first, like a repair, and the mark it
  leaves lets restoreOfflineMode() put the value back.
*/
function turnOfflineModeOff({ steamSettings } = {}) {
  if (!offlineModeIn(steamSettings)) return { changed: false };
  const file = path.join(steamSettings, 'configs.main.ini');
  const backupDir = path.join(steamSettings, '.aw-backups', backupTimestamp());
  fs.mkdirSync(backupDir, { recursive: true });
  fs.copyFileSync(file, path.join(backupDir, 'configs.main.ini'));
  fs.writeFileSync(file, awManagedConfig.markOfflineOffText(fs.readFileSync(file, 'utf8')));
  return { changed: true, file, backupDir };
}

function restoreOfflineMode({ steamSettings } = {}) {
  return !!awManagedConfig.restoreOffline(steamSettings);
}

// Append a language to supported_languages.txt only when the file already exists and lacks it. GBE
// ignores a configured language that isn't listed there - but if the file is ABSENT there's nothing
// to restrict, so we deliberately don't create one (creating a single-line file would hide every
// other language the game actually supports).
function ensureSupportedLanguage(steamSettings, language) {
  const file = path.join(steamSettings, 'supported_languages.txt');
  if (!language || !fs.existsSync(file)) return false;
  const langs = fs.readFileSync(file, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (langs.some((l) => l.toLowerCase() === String(language).toLowerCase())) return false;
  langs.push(language);
  fs.writeFileSync(file, langs.join('\n') + '\n');
  return true;
}

// Blank the template local_save_path=./... placeholder GBE ships in configs.user.EXAMPLE.ini:
// leaving it active redirects saves away from the monitored emu roots. A custom path is untouched.
function isPlaceholderSavePath(value) {
  const norm = String(value || '').trim().replace(/^[.\\/]+/, '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  return norm === 'path/relative/to/dll';
}

function neutralizePlaceholderSavePath(doc) {
  const section = getIniSection(doc, 'user::saves');
  if (!section) return false;
  let fixed = false;
  section.body = section.body.map((line) => {
    const m = line.match(/^(\s*local_save_path\s*=\s*)(.*)$/i);
    if (!m) return line;
    if (!isPlaceholderSavePath(m[2])) return line;
    fixed = true;
    return m[1].replace(/\s+$/, ''); // keep "local_save_path=", drop the placeholder value
  });
  return fixed;
}

// The Settings save folder is stamped into every GBE game on each scan. A folder under the temp
// directory (a test run's scratch folder, say) would send real saves somewhere that gets wiped, so
// it is refused like a relative one.
function settingsSavePath(emulatorCfg) {
  const savePath = String((emulatorCfg && emulatorCfg.savePath) || '').trim();
  if (!savePath || !path.isAbsolute(savePath)) return '';
  const tempKey = winHosts.pathKey(os.tmpdir());
  const key = winHosts.pathKey(savePath);
  return key === tempKey || key.startsWith(tempKey + path.sep) ? '' : savePath;
}

/*
  What a fix or repair stamps into configs.user.ini, from Settings (issue #123): the identity only
  behind "Write account name and language", the save folder whenever one is chosen. An explicit
  repair has always stamped the name and language; it still does, but not the Steam ID.
*/
function userIdentity(options = {}, language, { explicit = false } = {}) {
  const emulator = (options && options.emulator) || {};
  const general = (options && options.general) || {};
  const stamp = emulator.stampIdentity === true;
  const name = String(emulator.accountName || '').trim() || general.username || undefined;
  const savePath = settingsSavePath(emulator);
  return {
    accountName: stamp || explicit ? name : undefined,
    language: stamp || explicit ? language : undefined,
    accountSteamId: stamp && isSteamId64(emulator.accountSteamId) ? String(emulator.accountSteamId).trim() : undefined,
    localSavePath: savePath || undefined,
  };
}

const DEFAULT_EMU_ACCOUNT_NAME = 'Player';

/*
  #196 for every repair: a key the game's own configs.user.ini already sets is kept unless the
  user agreed to replace it, and a key the global or save-folder settings answer is not copied in
  (it would only shadow them). `fillDefaults` adds the emulator's defaults where nothing answers.
*/
const IDENTITY_FIELDS = [
  ['accountName', 'account_name', 'user::general'],
  ['language', 'language', 'user::general'],
  ['accountSteamId', 'account_steamid', 'user::general'],
  ['localSavePath', 'local_save_path', 'user::saves'],
];
function identityToWrite({ steamSettings, values = {}, fillDefaults = false, replaceIdentity = false }) {
  let local = {};
  try {
    const doc = parseIni(fs.readFileSync(path.join(steamSettings, 'configs.user.ini'), 'utf8'));
    local = { 'user::general': readIniSectionValues(doc, 'user::general'), 'user::saves': readIniSectionValues(doc, 'user::saves') };
  } catch {
    local = { 'user::general': {}, 'user::saves': {} };
  }
  const effective = gbeEffectiveConfig.resolve({ steamSettings, hosts: winHosts.hostsFor(steamSettings) });
  const defaults = fillDefaults ? { accountName: DEFAULT_EMU_ACCOUNT_NAME, language: DEFAULT_EMU_LANGUAGE } : {};
  const out = {};
  for (const [option, key, section] of IDENTITY_FIELDS) {
    const own = String(local[section][key] || '').trim();
    const value = values[option] != null && String(values[option]).trim() ? values[option] : defaults[option];
    if (!value) continue;
    if (own) {
      if (replaceIdentity && values[option]) out[option] = values[option];
      continue;
    }
    // The same value already given globally would only shadow it; a different one Settings asks
    // for is the user's choice, but a default never overrides what the global settings say.
    const shared = gbeEffectiveConfig.answered(effective, section, key);
    if (shared && (!values[option] || String(shared.value).trim() === String(value).trim())) continue;
    out[option] = value;
  }
  return out;
}
const DEFAULT_EMU_LANGUAGE = 'english';

// Write/merge configs.user.ini with the app's account_name and language, keeping account_steamid
// unless Settings names one (a Denuvo-bound one always stays), and every other key. `fillDefaults`
// (an explicit repair) falls back to the emulator's own defaults, clearing the NO_USER_CONFIG and
// BAD_USER_CONFIG Game Health checks even with nothing to stamp.
function writeUserConfig({ steamSettings, accountName, language, accountSteamId, localSavePath, fillDefaults = false, backupDir = null } = {}) {
  if (!steamSettings) throw new Error('writeUserConfig: steamSettings path is required');
  const updates = {};
  if (accountName && String(accountName).trim()) updates.account_name = sanitizeIniValue(accountName);
  if (language && String(language).trim()) updates.language = sanitizeIniValue(language);
  if (isSteamId64(accountSteamId)) updates.account_steamid = String(accountSteamId).trim();
  const savesUpdates = localSavePath && path.isAbsolute(String(localSavePath)) ? { local_save_path: sanitizeIniValue(localSavePath) } : {};
  const file = path.join(steamSettings, 'configs.user.ini');
  const fileExists = fs.existsSync(file);
  const previous = fileExists ? fs.readFileSync(file, 'utf8') : '';
  const hasKey = (key) => new RegExp(`^[ \\t]*${key}[ \\t]*=[ \\t]*\\S`, 'im').test(previous);
  // A Denuvo release binds its account id to a ticket in this file, or to a token when it runs GBE
  // beside the Valve dll it keeps: replacing that id stops the game from starting (#153).
  if (updates.account_steamid && hasKey('account_steamid') && (hasKey('ticket') || crackLoaderDetect.proxyLoadedRuntime(path.dirname(steamSettings)))) {
    delete updates.account_steamid;
  }
  if (fillDefaults) {
    // Only for a key the file does not already answer: a default must complete a setup, never
    // replace an identity the user (or the repack) deliberately chose.
    if (!updates.account_name && !hasKey('account_name')) updates.account_name = DEFAULT_EMU_ACCOUNT_NAME;
    if (!updates.language && !hasKey('language')) updates.language = DEFAULT_EMU_LANGUAGE;
  }
  // Nothing to stamp and no existing file to repair the save path in.
  if (Object.keys(updates).length === 0 && Object.keys(savesUpdates).length === 0 && !fileExists) {
    return { file: null, accountName: null, language: null, changed: false, savePathFixed: false };
  }

  const doc = parseIni(previous);
  if (Object.keys(updates).length > 0) {
    let section = getIniSection(doc, 'user::general');
    if (!section) {
      section = { key: 'user::general', header: '[user::general]', body: [] };
      doc.sections.push(section);
    }
    section.body = upsertIniKeys(section.body, updates);
  }
  if (Object.keys(savesUpdates).length > 0) {
    let saves = getIniSection(doc, 'user::saves');
    if (!saves) {
      saves = { key: 'user::saves', header: '[user::saves]', body: [] };
      doc.sections.push(saves);
    }
    saves.body = upsertIniKeys(saves.body, savesUpdates);
  }
  // Repair a repack's template placeholder local_save_path so saves land in the monitored GSE Saves.
  const savePathFixed = neutralizePlaceholderSavePath(doc);

  fs.mkdirSync(steamSettings, { recursive: true });
  const next = stringifyIni(doc);
  const changed = previous !== next;
  if (changed) keepOriginal(file, backupDir);
  if (changed) fs.writeFileSync(file, next);
  if (updates.language) ensureSupportedLanguage(steamSettings, updates.language);
  return { file, accountName: updates.account_name || null, language: updates.language || null, changed, savePathFixed };
}

// Repair / auto-configure a game's steam_settings so GBE Fork shows every achievement with its icon
// and description. Pure except for the injected downloadIcon. Returns the write report.

// Written into images/ when NONE of the schema's icon urls resolve, so diagnose() can tell "never
// fetched" from "Steam has no artwork yet". Any later download clears the marker.
const ARTWORK_UNAVAILABLE_MARKER = gbeSchema.ARTWORK_MARKER;

// Same three-day cadence as the description backfill and the cover lookup in steam.js: Steam sends
// no notification when a developer finally uploads the art, so the only way to find out is to look
// again. The marker suppresses the pointless warning in between, it never closes the case.
const ARTWORK_RECHECK_MS = 3 * 24 * 60 * 60 * 1000;

// Read the marker for a steam_settings, if still within the recheck window. Returns { stale } so a
// caller can tell "never fetched" apart from "aged out"; an unparseable marker counts as aged out.
function readArtworkMarker(steamSettings, imagePrefix = 'images') {
  const file = path.join(steamSettings, imagePrefix, ARTWORK_UNAVAILABLE_MARKER);
  if (!fs.existsSync(file)) return null;
  let checkedAt = 0;
  try {
    checkedAt = Date.parse(JSON.parse(fs.readFileSync(file, 'utf8')).checkedAt) || 0;
  } catch {
    checkedAt = 0;
  }
  return { checkedAt, stale: Date.now() - checkedAt >= ARTWORK_RECHECK_MS };
}

async function repair({
  steamSettings,
  appid,
  schema,
  imagePrefix = 'images',
  downloadIcon,
  writeAppId = true,
  writeDlc = true,
  writeMain = true,
  dlcs,
  fetchDlc,
  unlockAllDlc = true,
  accountName,
  language,
  // From Settings through userIdentity() (issue #123); either one alone rewrites configs.user.ini.
  accountSteamId,
  localSavePath,
  // An explicit repair completes configs.user.ini even with nothing to stamp into it - see
  // writeUserConfig's fillDefaults. Off by default so the silent auto-repair keeps its old reach.
  fillUserDefaults = false,
  // Replace a value the game's own configs.user.ini already has. Only after the user said yes:
  // a per-game Steam ID can own the game's saves (#196).
  replaceIdentity = false,
  // Turn an existing offline=1 off (see writeMainConfig). Passed only where EMULATOR_OFFLINE was
  // diagnosed (Game Health, the right-click repair, the automatic fix of Game Health findings); the
  // fix-all pass and the scan's own schema repair never change it.
  online = false,
  // Optional async (appid) => { stats, progress } - see statProgress.fetchCommunityStats.
  fetchStats = null,
  // Where the game's saves live, to read the stats it wrote; found from steamSettings when absent.
  savesRoots = null,
  // Optional progress sink: ({phase, done, total}), phase one of 'backup'|'icons'|'schema'|'config'|'done'.
  // Icons report per file since they dominate the wall clock. Purely observational.
  onProgress = null,
}) {
  const report = (phase, done = 0, total = 0) => {
    if (typeof onProgress !== 'function') return;
    try {
      onProgress({ phase, done, total });
    } catch {
      /* a broken progress sink is not a repair failure */
    }
  };
  if (!steamSettings) throw new Error('repair: steamSettings path is required');
  const createdFolder = !fs.existsSync(steamSettings);
  fs.mkdirSync(steamSettings, { recursive: true });
  if (createdFolder) awManagedConfig.markCreated(steamSettings);

  // Declared stats and the stat behind each progress achievement. Without them GBE never moves a
  // counter, so an achievement Steam unlocks at a threshold (collect 9 hats) stays locked forever.
  let community = { stats: [], progress: [] };
  if (typeof fetchStats === 'function' && appid != null) {
    try {
      community = (await fetchStats(appid)) || community;
    } catch {
      /* offline: the schema repair still stands on its own */
    }
  }
  // Counters the public list does not tie to a stat (a game it lacks) take the link from the stats
  // the game wrote; what the list does know is given last, so it wins.
  const roots = savesRoots || writableSavesRoots(steamSettings, appid);
  const inferred = inferredStatLinks({
    steamSettings,
    schemaList: schema && schema.achievement && schema.achievement.list,
    saveFolders: [resolveLocalSaveDir({ steamSettings, appid }), ...roots.map(({ root }) => path.join(root, String(appid)))],
  });
  /*
    The schema through the same rewrite Game Health uses (#194): a valid schema keeps its format,
    languages and icon folder, a new one is written in the emulator's own format, and missing icons
    land in the schema's folder. The public lists are the reference; stats inferred from the game's
    saves only fill what they leave untied.
  */
  const shape = detectEmulator(path.dirname(steamSettings)).type;
  const rewritten = await gbeSchema.rewrite({
    steamSettings,
    schema,
    emulator: shape === 'goldberg' ? 'goldberg' : 'gbe',
    language: language || 'english',
    reference: { progress: community.progress || [], stats: Array.isArray(community.stats) ? community.stats : [], origin: 'games-infos-datas' },
    links: inferred,
    // writeMainConfig below sets allow_unknown_stats=1.
    unknownStatsAllowed: writeMain ? true : null,
    downloadIcon: downloadIcon || null,
    defaultFolder: imagePrefix,
    recordCreated: !createdFolder,
    // The rewrite's own 'done' would end the bar before the settings files below.
    onProgress: (progress) => progress && progress.phase !== 'done' && report(progress.phase, progress.done, progress.total),
  });
  const summary = {
    steamSettings,
    achievementsJson: rewritten.achievementsJson,
    preservedRichSchema: rewritten.schema.kept,
    linkedCounters: rewritten.schema.progress.added.length + rewritten.schema.progress.updated.length,
    wroteAppId: false,
    backupDir: rewritten.backupDir,
    icons: rewritten.icons,
    dlc: null,
    main: null,
    user: null,
    stats: rewritten.stats.added.length,
  };

  // The settings files this repair may change, copied first; the rewrite kept its own copies.
  const filesToReplace = [];
  if (writeAppId && /^[0-9]+$/.test(String(appid ?? ''))) filesToReplace.push(path.join(steamSettings, 'steam_appid.txt'));
  if (writeDlc) filesToReplace.push(path.join(steamSettings, 'configs.app.ini'));
  if (writeMain) filesToReplace.push(path.join(steamSettings, 'configs.main.ini'));
  const stampsUser =
    fillUserDefaults || (accountName && String(accountName).trim()) || (language && String(language).trim()) || isSteamId64(accountSteamId) || !!localSavePath;
  if (stampsUser) filesToReplace.push(path.join(steamSettings, 'configs.user.ini'), path.join(steamSettings, 'supported_languages.txt'));
  const existing = filesToReplace.filter((file) => fs.existsSync(file));
  if (existing.length > 0) {
    summary.backupDir = summary.backupDir || path.join(steamSettings, '.aw-backups', backupTimestamp());
    fs.mkdirSync(summary.backupDir, { recursive: true });
    for (const file of existing) {
      const copy = path.join(summary.backupDir, path.basename(file));
      if (!fs.existsSync(copy)) fs.copyFileSync(file, copy);
    }
  }

  // A hand-added game's library id (manual-...) is not a Steam appid: GBE would announce it.
  if (writeAppId && /^[0-9]+$/.test(String(appid ?? ''))) {
    const appidTxt = path.join(steamSettings, 'steam_appid.txt');
    if (!fs.existsSync(appidTxt)) {
      fs.writeFileSync(appidTxt, String(appid));
      summary.wroteAppId = true;
    }
  }
  // A steam_appid.txt an older AW Next wrote for a shortcut made Steam stop counting play time.
  let removedLaunch = [];
  try {
    removedLaunch = awManagedConfig.stripLaunchAppIds(steamSettings);
  } catch {
    /* a locked launch file must not stop the rest of the repair; diagnose still reports it */
  }
  summary.removedLaunchAppIds = removedLaunch.map((entry) => entry.file);

  // Enable all DLCs (configs.app.ini). Resolve the list from the injected fetcher when one wasn't
  // passed in; a failed/absent fetch still writes unlock_all=1, which alone covers the common
  // "do I own this DLC?" check. Kept best-effort so a network hiccup never aborts the schema repair.
  report('config');
  if (writeDlc) {
    let dlcList = Array.isArray(dlcs) ? dlcs : [];
    if (dlcList.length === 0 && typeof fetchDlc === 'function' && appid != null) {
      try {
        const fetched = await fetchDlc(appid);
        if (Array.isArray(fetched)) dlcList = fetched;
      } catch {
        /* offline / rate-limited - fall back to unlock_all only */
      }
    }
    try {
      summary.dlc = writeDlcConfig({ steamSettings, dlcs: dlcList, unlockAll: unlockAllDlc });
    } catch {
      summary.dlc = null;
    }
  }

  if (writeMain) {
    try {
      summary.main = writeMainConfig({ steamSettings, online });
    } catch {
      summary.main = null;
    }
  }

  // Stamp the app's identity into configs.user.ini, within #196's rule (see identityToWrite).
  if (stampsUser) {
    try {
      const values = identityToWrite({ steamSettings, values: { accountName, language, accountSteamId, localSavePath }, fillDefaults: fillUserDefaults, replaceIdentity });
      summary.user = writeUserConfig({ steamSettings, ...values, fillDefaults: false });
    } catch {
      summary.user = null;
    }
  }

  report('done');
  return summary;
}

// Read the on-disk GBE/Goldberg SCHEMA (steam_settings/achievements.json - the array of
// {name, displayName, description, hidden, icon, icongray}). This is a fully offline source of
// achievement names and descriptions: useful to fill blanks when there's no internet. Returns [] if
// the file is absent, unreadable, or not a JSON array.
function readLocalSchema(steamSettings) {
  if (!steamSettings) return [];
  try {
    const parsed = readJsonFile(path.join(steamSettings, 'achievements.json'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// Walk library roots and report Steam-emulator game installs, flagging ones without a schema. A root
// is a game when it directly holds a replaced steam_api(64).dll or a steam_settings folder.
function findCompatibleGames(roots, { maxDepth = 5, onSkip = null } = {}) {
  const list = Array.isArray(roots) ? roots : [roots];
  const found = [];
  const seen = new Set();

  const readAppid = (...candidates) => {
    for (const p of candidates) {
      if (!p || !fs.existsSync(p)) continue;
      try {
        const v = parseAppidFromConfig(p);
        if (v) return v;
      } catch {
        /* ignore */
      }
    }
    return null;
  };

  const findNestedAppid = (gameDir, rootName = '', maxSearchDepth = 4) => {
    const candidates = [];
    const walk = (dir, depth) => {
      if (depth > maxSearchDepth) return;
      const entries = dirCache.readdir(dir);
      if (!entries) return;
      for (const e of entries) {
        if (e.isFile() && APPID_CONFIG_FILES.has(e.name.toLowerCase())) {
          const full = path.join(dir, e.name);
          const appid = parseAppidFromConfig(full);
          if (appid) candidates.push({ appid, file: full, dir, depth });
        }
      }
      for (const e of entries) {
        if (!e.isDirectory()) continue;
        const lower = e.name.toLowerCase();
        if (lower === 'steam_settings') continue;
        if (TOOL_SUBDIR.test(e.name)) continue; // editor/SDK/dedicated-server shipped with the game - not the game
        walk(path.join(dir, e.name), depth + 1);
      }
    };
    walk(gameDir, 0);
    if (candidates.length === 0) return null;
    // Light tiebreak only: prefer an appid whose folder name resembles the game's root folder, else the
    // shallowest. Folder names are often renamed/scene-tagged, so this never *filters* - it just orders.
    candidates.sort(
      (a, b) =>
        exeDetect.nameSimilarity(rootName, path.basename(b.dir)) - exeDetect.nameSimilarity(rootName, path.basename(a.dir)) ||
        a.depth - b.depth
    );
    return candidates[0];
  };

  const NESTED_ENGINE_DIR = /^(x86|x64|x86_64|win32|win64|binaries|bin|plugins)$/i;
  // Unity's "<Game>_Data" and friends are engine internals too, and exeDetect already knows them by
  // name. A walk that stopped there anchored a repack on its data folder instead of on the game.
  const isEngineInternals = (dir) => {
    const name = path.basename(dir);
    return NESTED_ENGINE_DIR.test(name) || exeDetect.ENGINE_DATA_DIRS.test(name);
  };

  // Walk up from an engine subfolder (Binaries/Win64, x64, plugins) to the game's own folder, by
  // climbing while the folder is engine internals and stopping at the first one that is not.
  // exeDetect.detect() cannot answer this: it searches BELOW the folder given, so it stopped short
  // or anchored a game on the whole library.
  const parentGameRootFor = (markerDir) => {
    let current = markerDir;
    for (let i = 0; i < 3; i++) {
      const parent = path.dirname(current);
      if (!parent || parent === current) break;
      current = parent;
      if (!isEngineInternals(current)) return current;
    }
    return markerDir;
  };

  const consider = (gameDir, marker = {}) => {
    const resolvedGameDir = marker.gameDir || gameDir;
    const key = resolvedGameDir.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const emu = detectEmulator(resolvedGameDir);
    const ssDir = path.join(resolvedGameDir, 'steam_settings');
    // A packaged Unreal build reads settings only beside the engine's dll, so a folder at its root is
    // one nothing opens - often left there by an earlier AW Next scan - and must not stand in for it.
    const isUnrealBuild = unrealLayout.steamworksDllDirs(resolvedGameDir).length > 0;
    const steamSettings = isUnrealBuild ? emu.steamSettings || null : fs.existsSync(ssDir) ? ssDir : emu.steamSettings || null;
    const runtime = runtimeAppid.resolve({
      gameDir: resolvedGameDir,
      stated: [
        marker.appidFile && path.basename(marker.appidFile).toLowerCase() === 'steam_appid.txt' ? marker.appidFile : '',
        path.join(resolvedGameDir, 'steam_appid.txt'),
        steamSettings && path.join(steamSettings, 'steam_appid.txt'),
      ],
      parseConfig: parseAppidFromConfig,
    });
    const appid = runtime.appid || readAppid(
      marker.appidFile,
      path.join(resolvedGameDir, 'steam_appid.txt'),
      steamSettings && path.join(steamSettings, 'steam_appid.txt'),
      // A packaged Unreal build states its identity beside the dll the engine loads, and the nested
      // walk below refuses to descend into Engine/ (it is a tool folder for every other game shape).
      ...unrealLayout.steamworksFiles(resolvedGameDir, APPID_CONFIG_FILES)
    ) || marker.appid || (findNestedAppid(resolvedGameDir, path.basename(resolvedGameDir)) || {}).appid;
    let hasSchema = false;
    let schemaCount = 0;
    if (steamSettings) {
      const achFile = path.join(steamSettings, 'achievements.json');
      if (fs.existsSync(achFile)) {
        try {
          const parsed = readJsonFile(achFile);
          if (Array.isArray(parsed) && parsed.length > 0) {
            hasSchema = true;
            schemaCount = parsed.length;
          }
        } catch {
          /* malformed schema counts as "no schema" */
        }
      }
    }
    found.push({ gameDir: resolvedGameDir, steamSettings, appid, otherAppids: runtime.others, emulator: emu.type, loader: emu.loader, hasSchema, schemaCount });
  };

  // Anchor gameDir on identity files (steam_settings / steam_appid.txt), not the dll: the dll often
  // lives in a nested engine folder and would mis-anchor the root. Nested markers are walked up only
  // when the marker folder looks like engine internals AND has no plausible exe of its own.
  const anchorDir = (dir) => (isEngineInternals(dir) && !exeDetect.shallowGameExe(dir) ? parentGameRootFor(dir) : dir);
  const gameRootMarker = (dir, entries) => {
    for (const e of entries) {
      if (e.isFile() && e.name.toLowerCase() === 'steam_appid.txt') return { gameDir: anchorDir(dir), appidFile: path.join(dir, e.name) };
      if (e.isDirectory() && e.name.toLowerCase() === 'steam_settings') return { gameDir: anchorDir(dir) };
    }
    const hasSteamApi = entries.some((e) => e.isFile() && EMU_DLL_NAMES.includes(e.name.toLowerCase()));
    const appidConfig = entries.find((e) => e.isFile() && APPID_CONFIG_FILES.has(e.name.toLowerCase()));
    if (hasSteamApi && appidConfig) {
      const appidFile = path.join(dir, appidConfig.name);
      const appid = parseAppidFromConfig(appidFile);
      // anchorDir, not parentGameRootFor: exeDetect.detect() searches below the folder it's given,
      // so a game sitting directly in a library root would get anchored on the whole library instead.
      if (appid) return { gameDir: anchorDir(dir), appid, appidFile };
    }
    if (exeDetect.shallowGameExe(dir)) {
      const nestedAppid = findNestedAppid(dir, path.basename(dir));
      // A subfolder with an exe of its own that is not engine internals is a game in its own right
      // (MW4's sp26 under the Call of Duty hub's cod.exe): the walk reaches it, the parent is not it.
      // Unless the parent holds a game engine too: then the subfolder is a mod's (LopCoop in Lies of P).
      const ownsEngine = unrealLayout.isBuildRoot(dir) || entries.some((e) => e.isDirectory() && exeDetect.ENGINE_DATA_DIRS.test(e.name));
      const nestedIsGame = nestedAppid && !ownsEngine && !isEngineInternals(nestedAppid.dir) && !!exeDetect.shallowGameExe(nestedAppid.dir);
      if (nestedAppid && !nestedIsGame) {
        const emu = detectEmulator(dir);
        if (emu.dll.length > 0) return { gameDir: dir, appid: nestedAppid.appid, appidFile: nestedAppid.file };
      }
    }
    /*
      A packaged Unreal build carries none of the markers above at its root: its dll, its
      steam_appid.txt and its emulator settings all sit in Engine/Binaries/ThirdParty/Steamworks,
      seven levels down - two past where this walk stops, and inside the one folder findNestedAppid
      refuses to enter (Engine/ is an editor/SDK folder for every other game shape). Such a build
      was therefore never discovered as an install at all, and only surfaced as an unidentified
      folder with no achievements (Little Nightmares II Enhanced Edition). Probed last and only for
      a folder that actually has an Engine/ subfolder, so it costs nothing anywhere else.
    */
    if (entries.some((e) => e.isDirectory() && e.name.toLowerCase() === 'engine') && unrealLayout.steamworksDlls(dir).length > 0) {
      const [appidFile] = unrealLayout.steamworksFiles(dir, APPID_CONFIG_FILES);
      if (appidFile) return { gameDir: dir, appid: parseAppidFromConfig(appidFile), appidFile };
    }
    return null;
  };

  // A scanned folder holding several games is a library, whatever emulator file was left at its root:
  // taken for one game, it hid them all behind a single card (#295).
  const holdsSeveralGames = (dir, entries) => {
    const appids = new Set();
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.toLowerCase() === 'steam_settings' || TOOL_SUBDIR.test(entry.name)) continue;
      const child = path.join(dir, entry.name);
      if (isEngineInternals(child) || !exeDetect.shallowGameExe(child)) continue;
      const nested = findNestedAppid(child, entry.name, 1);
      const appid = nested ? nested.appid : readAppid(path.join(child, 'steam_settings', 'steam_appid.txt'));
      if (appid) appids.add(appid);
      if (appids.size > 1) return true;
    }
    return false;
  };

  const walk = (dir, depth) => {
    if (depth > maxDepth) return;
    const entries = dirCache.readdir(dir);
    if (!entries) return;
    const ownMarker = gameRootMarker(dir, entries);
    const marker = ownMarker && depth === 0 && holdsSeveralGames(dir, entries) ? null : ownMarker;
    // GBE files an older fix wrote into a shared save root do not make it a game.
    if (marker && isSharedSaveRoot(marker.gameDir)) return;
    if (marker) {
      // A game Steam installed is not an emulator install, however much it looks like one here: it
      // ships steam_api64.dll, and a Source game ships steam_appid.txt too. Listing it made the app
      // offer (and auto-apply) a GBE setup on a legitimate Steam library folder.
      const steamAppid = launcherDetect.steamLibraryAppid(marker.gameDir);
      if (steamAppid && !launcherDetect.hasEmulatedSteamApi(marker.gameDir)) {
        if (onSkip) onSkip(marker.gameDir, steamAppid);
        return;
      }
      consider(marker.gameDir, marker); // this folder belongs to one game install; don't split nested dll/config dirs
      return;
    }
    for (const e of entries) {
      if (e.isDirectory() && e.name.toLowerCase() !== 'steam_settings') walk(path.join(dir, e.name), depth + 1);
    }
  };

  for (const root of list) {
    if (root && fs.existsSync(root)) walk(root, 0);
  }
  return found;
}

// Find the most likely game executable inside a game folder. Thin wrapper around exeDetect, kept
// for call sites with only a gameDir + emulator dll(s) and no game name.
function findGameExe(gameDir, dllPaths) {
  return exeDetect.detect(gameDir, '', { dllPaths });
}

// True when a past repair gave up on the artwork and the recheck window has since elapsed: Steam
// may have published it in the meantime, and only looking again can tell.
function needsArtworkRecheck(steamSettings, imagePrefix = 'images') {
  const marker = readArtworkMarker(steamSettings, imagePrefix);
  return !!(marker && marker.stale);
}

module.exports = {
  applyCommunityStats,
  findSteamSettings,
  readArtworkMarker,
  needsArtworkRecheck,
  writeSteamAppId,
  shortcutLaunchDirs,
  detectEmulator,
  backupSetup,
  backupDirFor,
  isSteamId64,
  userIdentity,
  settingsSavePath,
  restoreSetup,
  repair,
  writeDlcConfig,
  dlcConfigMode,
  writeMainConfig,
  runtimeSaveFolders,
  offlineModeIn,
  turnOfflineModeOff,
  restoreOfflineMode,
  writeUserConfig,
  diagnose,
  inspectSaveState,
  saveFolderFor,
  originalSteamApiDll,
  readConfiguredSavePath,
  configuredSaveRoot,
  resolveLocalSaveDir,
  buildRuntimeAchievementsState,
  seedRuntimeSave,
  forgetMisplacedSeeds,
  redirectedSaveDir,
  findCompatibleGames,
  parseAppidFromConfig,
  readLocalSchema,
  findGameExe,
  inferredStatLinks,
  APPID_CONFIG_FILES,
  EMU_DLL_NAMES,
};
