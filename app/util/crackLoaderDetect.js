'use strict';

// Detects folders already handled by a crack loader AW must not touch: loaders like OnlineFix
// hook the existing steam_api(64).dll in place, so swapping in GBE Fork would break their
// handshake. Read-only, top-level check, cheap enough to run on every auto-fix decision.

const fs = require('fs');
const path = require('path');
const unrealLayout = require('./unrealLayout.js');
const unityLayout = require('./unityLayout.js');
const electronLayout = require('./electronLayout.js');
const pe = require('./pe.js');
const dirCache = require('./dirCache.js');
const { pathKey } = require('./winHosts.js');
const { canonicalSteamAppid } = require('./steamAppid.js');

/*
  Every Goldberg/GSE build reads its configuration from a steam_settings folder and carries that
  string in the binary; no Valve steam_api dll does. It is the one certain, offline answer to "is
  this dll an emulator or the original?" - which decides whether a steam_api dll found on disk is
  evidence of a setup at all, and whether steam_interfaces.txt may be generated from it.
*/
const EMULATOR_DLL_MARKER = Buffer.from('steam_settings', 'ascii');

// One scan asks about the same dll several times (discovery, the repair diagnosis, the health
// report), and each answer read the whole file. Remembered per path, as long as size and date hold.
const dllVerdicts = new Map();
const MAX_DLL_VERDICTS = 4096;

function isEmulatorDll(file) {
  try {
    const stat = fs.statSync(file);
    const signature = `${stat.size}:${stat.mtimeMs}`;
    const known = dllVerdicts.get(file);
    if (known && known.signature === signature) return known.emulator;
    const emulator = fs.readFileSync(file).includes(EMULATOR_DLL_MARKER);
    if (dllVerdicts.size >= MAX_DLL_VERDICTS) dllVerdicts.clear();
    dllVerdicts.set(file, { signature, emulator });
    return emulator;
  } catch {
    return false;
  }
}

/*
  One entry per known loader: `markers` are exact, case-insensitive basenames looked for directly in
  the game folder. Every listed family already supplies its own Steam emulation, so replacing its
  runtime with GBE is never an automatic/config-generation operation.

  `replaceable` says whether that emulation IS the steam_api dll, and so whether swapping that one
  file for GBE Fork is a complete change the user may choose to make. It is false for families that
  emulate from a side channel - OnlineFix proxies through a dll of its own, ColdClient launches the
  game itself, SmartSteamEmu injects from a loader - where replacing steam_api leaves half a setup.
*/
const KNOWN_CRACK_LOADERS = [
  /*
    online-fix keeps every original it replaces under a .ofme extension. Its Ubisoft builds (The Crew
    Motorfest: upc_r2_loader64.ofme) carry no OnlineFix.ini at all, so without the suffix the folder
    read as an unconfigured GBE install over Valve's untouched steam_api dll. Names only, never content.
  */
  { name: 'OnlineFix', markers: ['onlinefix64.dll', 'onlinefix32.dll', 'onlinefix.dll', 'onlinefix.ini'], suffixes: ['.ofme'], replaceable: false },
  /*
    Checked before the scene and legacy families: ColdClientLoader.ini names the loader that
    actually launches the game, while a stray SteamConfig.ini or steam_emu.ini is often a leftover
    of the crack a repack replaced (The Jackbox Party Pack Collection ships both). Taking the
    leftover reported every ColdClient save as somebody else's.
  */
  { name: 'ColdClient', markers: ['coldclientloader.ini', 'coldapi.ini'], replaceable: false },
  // `saveDirs`: where the loader writes beside its ini, so a switch it still serves can be told.
  { name: 'TENOKE', markers: ['tenoke.ini'], replaceable: true, saveDirs: ['SteamData'] },
  { name: 'ALI213', markers: ['ali213.ini'], replaceable: true },
  { name: 'SmartSteamEmu', markers: ['smartsteamemu.ini'], replaceable: false },
  // FreeTP.Org's online fix: its own dll beside steam_api, unlocks in FreeTP\UserData (userDir.steamFixSaveDir).
  { name: 'SteamFix', markers: ['steamfix64.dll', 'steamfix32.dll', 'steamfix.dll', 'steamfix.ini'], replaceable: false },
  { name: 'UniverseLAN', markers: ['universelan.ini'], replaceable: false },
  /*
    steam_api64.rne is RUNE's copy of the Valve dll its runtime replaced. Some releases ship it with no
    ini at all beside the dll (The Blood of Dawnwalker, Engine/Binaries/ThirdParty/Steamworks), so
    without it the folder read as unclaimed and a GBE steam_settings was written for a dll that never
    opens one.
  */
  { name: 'CODEX / RUNE / scene emulator', markers: ['steam_emu.ini', 'steam_api.ini', 'cpy.ini', 'steam_api64.rne', 'steam_api.rne'], replaceable: true },
  { name: 'Hoodlum / legacy emulator', markers: ['valve.ini', 'hlm.ini', 'ds.ini', 'steamconfig.ini'], replaceable: true },
  /*
    anadius EA/Origin cracks (The Sims 4, EA SPORTS FC...). Not Steam emulation at all: the loader
    proxies the EA layer through winmm.dll and records unlocks under %LOCALAPPDATA%\anadius\LSX emu,
    which the watchdog already watches. Never replaceable - there is no steam_api dll to swap, and
    installing one only litters the folder.
  */
  { name: 'anadius (EA)', markers: ['anadius.cfg', 'anadius64.dll', 'anadius32.dll', 'anadius64online.dll'], replaceable: false },
];

const STEAM_API_DLLS = ['steam_api.dll', 'steam_api64.dll'];

/*
  A release can keep Valve's steam_api dll (Denuvo checks it) and run GBE from another file beside
  it, found by the GBE marker rather than by any loader's name: a steamclient build a loader points
  Steam at (coldloader, #153), or a renamed steam_api a small dll beside it names (VOICES38). An
  unnamed renamed copy is a backup, and RUNE's .rne original is no emulator.
*/
const RENAMED_RUNTIME = /^steam_api(64)?\.(?!dll$)[a-z0-9]{1,8}$/i;
const PROXY_MAX_BYTES = 1024 * 1024;
const STEAMCLIENT_DLLS = ['steamclient64.dll', 'steamclient.dll'];

function proxyLoadedRuntime(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isFile());
  } catch {
    return null;
  }
  // Steam never loads a steamclient from a game folder on its own: one there is always the loader's.
  const client = entries.find((entry) => STEAMCLIENT_DLLS.includes(entry.name.toLowerCase()) && isEmulatorDll(path.join(dir, entry.name)));
  if (client) return { runtime: path.join(dir, client.name), loadedBy: null };
  const runtimes = entries.filter((entry) => RENAMED_RUNTIME.test(entry.name) && isEmulatorDll(path.join(dir, entry.name)));
  if (runtimes.length === 0) return null;
  for (const entry of entries) {
    if (!/\.dll$/i.test(entry.name) || STEAM_API_DLLS.includes(entry.name.toLowerCase())) continue;
    const file = path.join(dir, entry.name);
    let bytes;
    try {
      if (fs.statSync(file).size > PROXY_MAX_BYTES) continue;
      bytes = fs.readFileSync(file);
    } catch {
      continue;
    }
    const named = runtimes.find((runtime) => bytes.includes(Buffer.from(runtime.name, 'ascii')));
    if (named) return { runtime: path.join(dir, named.name), loadedBy: file };
  }
  return null;
}

/*
  VOICES38 runs GBE beside the Valve steam_api it keeps, and swapping that dll crashes the game
  (#123): its folder is never offered a runtime swap, even when its proxy names no runtime AW Next
  can find. Names only, as Achievement Enabler recognises the family.
*/
const KEEPS_STEAM_API = [{ name: 'VOICES38', markers: ['voices38.v38', 'voices38.dll'] }];

function steamApiKeptBy(dir) {
  let names;
  try {
    names = fs.readdirSync(dir).map((name) => name.toLowerCase());
  } catch {
    return '';
  }
  const family = KEEPS_STEAM_API.find((entry) => entry.markers.some((marker) => names.includes(marker)));
  return family ? family.name : '';
}

function loaderForEntries(entries, dir) {
  const present = new Set(entries.map((e) => e.toLowerCase()));
  // A replaceable loader IS its steam_api dll. Once GBE sits in that dll's place, the loader's ini is
  // a leftover the swap did not rename (every Jackbox Party Pack of one collection kept its
  // SteamConfig.ini), and reading it as the live runtime called GBE's own saves foreign.
  const emulatorDllHere = STEAM_API_DLLS.some((name) => present.has(name) && isEmulatorDll(path.join(dir, name)));
  for (const loader of KNOWN_CRACK_LOADERS) {
    if (loader.replaceable && emulatorDllHere) continue;
    const suffixed = (loader.suffixes || []).flatMap((suffix) => [...present].filter((name) => name.endsWith(suffix)));
    const found = [...loader.markers.filter((marker) => present.has(marker)), ...suffixed];
    if (found.length > 0) {
      const replacedBy = loader.replaceable ? foreignSteamApiName(present, dir) : '';
      return { name: loader.name, replaceable: loader.replaceable === true, dir, markers: found, ...(replacedBy ? { replacedBy } : {}) };
    }
  }
  return embeddedRuntime(entries, dir);
}

/*
  A crack can be the steam_api dll itself, with no ini beside it: RELOADED builds Valve's exports
  into its own dll and adds .RLD0-2 sections (D4: Dark Dreams Don't Die). Told by those section
  names, read from the header alone. Its runtime is the dll, so a switch sets nothing aside.
*/
const EMBEDDED_RUNTIMES = [{ name: 'RELOADED', section: /^\.RLD\d*$/i }];

function embeddedRuntime(entries, dir) {
  for (const name of entries) {
    if (!STEAM_API_DLLS.includes(name.toLowerCase())) continue;
    const sections = pe.readSectionNames(path.join(dir, name));
    const family = EMBEDDED_RUNTIMES.find((entry) => sections.some((section) => entry.section.test(section)));
    if (family) return { name: family.name, replaceable: true, dir, markers: [] };
  }
  return null;
}

/*
  The crack's ini still names it, but the steam_api dll beside it was built as something else: a
  mod or an online patch put its own runtime there (Fall of Cybertron's fan servers ship
  foc_wh_steam_api_dll.dll), and that one records no achievement. A packed build names nothing.
*/
function foreignSteamApiName(present, dir) {
  for (const name of STEAM_API_DLLS) {
    if (!present.has(name)) continue;
    const built = pe.readExportName(path.join(dir, name));
    if (built && !/^steam_api(64)?\.dll$/i.test(built)) return built;
  }
  return '';
}

/*
  Move a loader's own configuration aside before its runtime is replaced, so the folder stops
  reading as crack-served and the ordinary GBE path (schema generation, repair, diagnosis) applies
  again. Renamed, never deleted: the same `.bak` convention gbeInstaller uses for the dll it
  replaces, so the whole swap can be undone by hand.
*/
function disableLoaderMarkers(dirs) {
  const moved = [];
  for (const dir of Array.isArray(dirs) ? dirs : [dirs]) {
    let entries;
    try {
      entries = fs.readdirSync(dir);
    } catch {
      continue;
    }
    const loader = loaderForEntries(entries, dir);
    if (!loader || !loader.replaceable) continue;
    for (const name of entries) {
      if (!loader.markers.includes(name.toLowerCase())) continue;
      const from = path.join(dir, name);
      const to = `${from}.bak`;
      try {
        if (fs.existsSync(to)) fs.rmSync(to, { force: true });
        fs.renameSync(from, to);
        moved.push(to);
      } catch {
        /* a file held open by the game stays where it is - the dll swap is still worth doing */
      }
    }
  }
  return moved;
}

/*
  The files a scene crack that IS its steam_api dll keeps beside it, by the names the table above
  knows. The Valve original RUNE or CODEX preserved (.rne, .cdx) stays: GBE reads its interfaces.
*/
const PRESERVED_ORIGINAL = /\.(?:rne|cdx)$/i;
const REPLACEABLE_CRACK_FILES = new Set(KNOWN_CRACK_LOADERS.filter((loader) => loader.replaceable).flatMap((loader) => loader.markers.filter((marker) => !PRESERVED_ORIGINAL.test(marker))));

function replaceableCrackFiles(dir) {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && REPLACEABLE_CRACK_FILES.has(entry.name.toLowerCase()))
      .map((entry) => path.join(dir, entry.name));
  } catch {
    return [];
  }
}

const SIDELINED_MARKERS = new Set(KNOWN_CRACK_LOADERS.filter((loader) => loader.replaceable).flatMap((loader) => loader.markers.map((marker) => `${marker}.bak`)));

const LOADER_MARKERS = new Set([...KNOWN_CRACK_LOADERS.flatMap((loader) => loader.markers), ...SIDELINED_MARKERS]);
const LOADER_SUFFIXES = KNOWN_CRACK_LOADERS.flatMap((loader) => loader.suffixes || []);

// Whether one of these file names is a crack loader's, live or set aside by a switch. Names only.
function namesHoldLoaderFiles(names) {
  return (names || []).some((name) => {
    const lower = String(name).toLowerCase();
    return LOADER_MARKERS.has(lower) || LOADER_SUFFIXES.some((suffix) => lower.endsWith(suffix));
  });
}

// Any crack loader's file in `dir`, live or set aside by a switch: whatever runtime is there may be its.
function holdsLoaderFiles(dir) {
  try {
    return namesHoldLoaderFiles(fs.readdirSync(dir));
  } catch {
    return false;
  }
}

function sidelinedMarkersIn(dir) {
  try {
    return fs.readdirSync(dir).filter((name) => SIDELINED_MARKERS.has(name.toLowerCase()));
  } catch {
    return [];
  }
}

// A GBE dll over a .bak that is not GBE: the release's own dll, kept when the emulator went in.
function replacedOriginalIn(dir) {
  return STEAM_API_DLLS.some((dll) => {
    const live = path.join(dir, dll);
    const backup = `${live}.bak`;
    return fs.existsSync(backup) && fs.existsSync(live) && isEmulatorDll(live) && !isEmulatorDll(backup);
  });
}

// The folders where the emulator went in over what the release shipped: a switch that set its
// crack's files aside, or an install that only kept the release's dll as .bak (#153).
function switchedLoaderDirs(dirs) {
  const found = [];
  for (const dir of Array.isArray(dirs) ? dirs : [dirs]) {
    if (!dir || found.some((known) => path.resolve(known).toLowerCase() === path.resolve(dir).toLowerCase())) continue;
    if (sidelinedMarkersIn(dir).length > 0 || replacedOriginalIn(dir)) found.push(dir);
  }
  return found;
}

const SAVE_WALK_DEPTH = 3;
const SAVE_WALK_MAX_ENTRIES = 500;

// The newest file under a crack's own save folder, bounded: that folder is the crack's, never the game's.
function newestFileUnder(root) {
  let newest = null;
  let seen = 0;
  const walk = (dir, depth) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if ((seen += 1) > SAVE_WALK_MAX_ENTRIES) return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (depth < SAVE_WALK_DEPTH) walk(full, depth + 1);
        continue;
      }
      try {
        const mtimeMs = fs.statSync(full).mtimeMs;
        if (!newest || mtimeMs > newest.mtimeMs) newest = { file: full, mtimeMs };
      } catch {
        /* gone since the listing */
      }
    }
  };
  walk(root, 0);
  return newest;
}

/*
  A switched folder whose crack still wrote its own saves after the emulator went in: the game does
  not load the dll that was swapped, some other file of the release still carries the crack (Dead
  Rising Deluxe Remaster, TENOKE). `sinceMs` is when the emulator dll was written.
*/
function switchedLoaderStillSaving(dirs, sinceMs) {
  if (!(sinceMs > 0)) return null;
  for (const dir of switchedLoaderDirs(dirs)) {
    for (const marker of sidelinedMarkersIn(dir)) {
      const original = marker.slice(0, -'.bak'.length).toLowerCase();
      const loader = KNOWN_CRACK_LOADERS.find((entry) => entry.markers.includes(original));
      for (const sub of (loader && loader.saveDirs) || []) {
        const folder = path.join(dir, sub);
        const newest = newestFileUnder(folder);
        if (newest && newest.mtimeMs > sinceMs) return { name: loader.name, folder, file: newest.file, at: newest.mtimeMs };
      }
    }
  }
  return null;
}

/*
  Undo of the runtime switch: the crack's files come back, and its dll comes back from the .bak
  gbeInstaller kept - but only over a dll that is still an emulator build, so a runtime put there
  since is never overwritten. A marker already back in place keeps its live copy.
*/
function restoreSwitchedLoader(dirs) {
  const restored = [];
  for (const dir of switchedLoaderDirs(dirs)) {
    for (const name of sidelinedMarkersIn(dir)) {
      const to = path.join(dir, name.slice(0, -'.bak'.length));
      if (fs.existsSync(to)) continue;
      fs.renameSync(path.join(dir, name), to);
      restored.push(to);
    }
    for (const dll of STEAM_API_DLLS) {
      const live = path.join(dir, dll);
      const backup = `${live}.bak`;
      if (!fs.existsSync(backup) || (fs.existsSync(live) && !isEmulatorDll(live))) continue;
      fs.rmSync(live, { force: true });
      fs.renameSync(backup, live);
      restored.push(live);
    }
  }
  return restored;
}

/*
  Returns { name } for the first known crack loader whose markers exist directly in `gameDir`, or in
  a folder an engine loads its dll from (a packaged Unreal build's Steamworks folder, a Unity
  build's <Game>_Data/Plugins), or null.

  Drop points only: a marker nested anywhere else isn't the loader's and
  would false-positive on a game that merely references the string in an asset. The Unreal one
  matters because a scene crack (RUNE, CODEX) puts its steam_emu.ini beside the dll it replaced,
  six levels down, where the game root sees nothing - AW then read the install as an unclaimed
  folder and offered it a GBE setup the crack's own dll never opens (reported for Little Nightmares
  Enhanced Edition). RUNE's steamclient layout and a ColdClient folder of its own follow below.
*/

// The folders an engine loads steam_api from instead of the exe's: Unreal's Steamworks, the Unity
// Plugins folders that do hold a steam_api dll, and an Electron or NW.js game's native Steam module.
function engineDllDirs(gameDir) {
  const unity = unityLayout.pluginDllDirs(gameDir).filter((dir) => {
    try {
      return fs.readdirSync(dir).some((name) => STEAM_API_DLLS.includes(name.toLowerCase()));
    } catch {
      return false;
    }
  });
  return [...unrealLayout.steamworksDllDirs(gameDir), ...unity, ...electronLayout.nativeModuleDllDirs(gameDir)];
}

// RUNE's steamclient builds keep Valve's steam_api and run from Steam\steamclient64.dll with their
// ini beside it, so the loader lives there and there is no steam_api runtime to replace.
function steamclientLoader(gameDir) {
  const dir = path.join(gameDir, 'Steam');
  let entries;
  try {
    entries = fs.readdirSync(dir);
  } catch {
    return null;
  }
  if (!entries.some((entry) => STEAMCLIENT_DLLS.includes(entry.toLowerCase()))) return null;
  const loader = loaderForEntries(entries, dir);
  return loader ? { ...loader, replaceable: false } : null;
}

/*
  ColdClient runs from wherever its loader sits, often a folder of its own (Achievement Enabler's
  _ColdClient). One level down, names only, its own ini beside the steamclient dll it injects. A GBE
  dll where the game loads it wins: the swap leaves an old ColdClient folder it never loads. A
  subfolder with a steam_api dll of its own is another game (a pack of a collection), not a loader.
*/
const COLDCLIENT_INI = 'coldclientloader.ini';

// Listed first: on Linux the dll's case is whatever the release shipped.
function hasEmulatorDll(dir) {
  let names;
  try {
    names = fs.readdirSync(dir);
  } catch {
    return false;
  }
  return names.some((name) => STEAM_API_DLLS.includes(name.toLowerCase()) && isEmulatorDll(path.join(dir, name)));
}

function coldClientSubfolder(gameDir, dirents, engineDirs) {
  if ([gameDir, ...engineDirs].some(hasEmulatorDll)) return null;
  for (const entry of dirents) {
    // A junction or symlink to a folder counts: readdir follows it, and fails on one to a file.
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
    const dir = path.join(gameDir, entry.name);
    let names;
    try {
      names = fs.readdirSync(dir).map((name) => name.toLowerCase());
    } catch {
      continue;
    }
    if (!names.some((name) => STEAMCLIENT_DLLS.includes(name)) || names.some((name) => STEAM_API_DLLS.includes(name))) continue;
    if (names.includes(COLDCLIENT_INI)) return { name: 'ColdClient', replaceable: false, dir, markers: [COLDCLIENT_INI] };
  }
  return null;
}

/*
  One scan asks the same folder for its crack loader up to four times (discovery, the game's load,
  its emulator check), and a folder with none costs a walk of up to 400 subfolders each time: tens
  of thousands of reads per scan on a library of hard drives (#244). While a scan holds this memo,
  its own asks (`scanMemo: true`) search each folder once. Every other ask reads the disk, memo or
  not: a repair checking the folder it just wrote, or a window sharing the process with the scan.
*/
let scanMemoDepth = 0;
let scanMemo = null;

function withScanMemo(fn) {
  if (scanMemoDepth === 0) scanMemo = new Map();
  scanMemoDepth += 1;
  const release = () => {
    scanMemoDepth -= 1;
    if (scanMemoDepth === 0) scanMemo = null;
  };
  let result;
  try {
    result = fn();
  } catch (err) {
    release();
    throw err;
  }
  if (result && typeof result.then === 'function') return Promise.resolve(result).finally(release);
  release();
  return result;
}

// `subfolders: false` for a caller that walks the tree itself and visits each subfolder anyway.
function detectWorkingCrackLoader(gameDir, options = {}) {
  if (!scanMemo || !gameDir || options.scanMemo !== true) return searchWorkingCrackLoader(gameDir, options);
  const key = `${options.subfolders === false ? 'root' : 'tree'}|${pathKey(path.resolve(gameDir))}`;
  if (!scanMemo.has(key)) scanMemo.set(key, searchWorkingCrackLoader(gameDir, options));
  return scanMemo.get(key);
}

function searchWorkingCrackLoader(gameDir, { subfolders = true } = {}) {
  if (!gameDir) return null;
  let dirents;
  try {
    dirents = fs.readdirSync(gameDir, { withFileTypes: true });
  } catch {
    return null;
  }
  const atRoot = loaderForEntries(dirents.map((entry) => entry.name), gameDir);
  if (atRoot) return atRoot;
  const steamclient = steamclientLoader(gameDir);
  if (steamclient) return steamclient;
  const engineDirs = engineDllDirs(gameDir);
  for (const dllDir of engineDirs) {
    let engineEntries;
    try {
      engineEntries = fs.readdirSync(dllDir);
    } catch {
      continue;
    }
    const loader = loaderForEntries(engineEntries, dllDir);
    if (loader) return loader;
  }
  // SteamFix sits beside an Unreal game's real executable, away from the dll the engine loads.
  for (const dir of unrealLayout.executableDirs(gameDir).slice(1)) {
    const loader = loaderForEntries((dirCache.readdir(dir, { track: false }) || []).map((entry) => entry.name), dir);
    if (loader && loader.name === 'SteamFix') return loader;
  }
  if (!subfolders) return null;
  return coldClientSubfolder(gameDir, dirents, engineDirs) || steamApiFolderLoader(gameDir);
}

/*
  A crack beside a steam_api dll further down than the engine folders: an Unreal Engine 3 game keeps
  both in Binaries/Win64 (D4: Dark Dreams Don't Die). Breadth first and bounded like goldberg's own
  dll walk, read through the scan's listing memo so a scan pays for those folders once. ColdClient
  down there stays coldClientSubfolder's call: a pack of a collection runs its own (Jackbox).
*/
const DLL_FOLDER_DEPTH = 4;
const DLL_FOLDER_MAX_DIRS = 400;

function steamApiFolderLoader(gameDir) {
  const queue = [{ dir: gameDir, depth: 0 }];
  for (let visited = 0; queue.length > 0 && visited < DLL_FOLDER_MAX_DIRS; visited++) {
    const { dir, depth } = queue.shift();
    const entries = dirCache.readdir(dir, { track: false }) || [];
    const names = entries.map((entry) => entry.name);
    if (depth > 0 && names.some((name) => STEAM_API_DLLS.includes(name.toLowerCase()))) {
      const loader = loaderForEntries(names, dir);
      if (loader && loader.name !== 'ColdClient') return loader;
    }
    if (depth >= DLL_FOLDER_DEPTH) continue;
    for (const entry of entries) {
      if (entry.isDirectory() && entry.name.toLowerCase() !== 'steam_settings') queue.push({ dir: path.join(dir, entry.name), depth: depth + 1 });
    }
  }
  return null;
}

function hasWorkingCrackLoader(gameDir) {
  return !!detectWorkingCrackLoader(gameDir);
}

/*
  OnlineFix's Friend's Pass runs the game on real Steam: with `UserStats=false` under [Interfaces] it
  leaves achievements and stats to the Steam client, which writes them to its own appcache, and its
  OnlineFix\<appid> folder stays empty.
*/
function leavesStatsToSteam(loader) {
  if (!loader || loader.name !== 'OnlineFix' || !loader.dir) return false;
  let text;
  try {
    text = fs.readFileSync(path.join(loader.dir, 'OnlineFix.ini'), 'utf8');
  } catch {
    return false;
  }
  const section = text.match(/^\s*\[Interfaces\][^\S\r\n]*\r?\n([\s\S]*?)(?=^\s*\[|(?![\s\S]))/im);
  return !!section && /^\s*UserStats\s*=\s*(false|0)\s*$/im.test(section[1]);
}

// OnlineFix plays online through its own servers: any runtime put in its place plays offline only.
function servesOnlinePlay(gameDir) {
  const loader = detectWorkingCrackLoader(gameDir);
  return !!loader && loader.name === 'OnlineFix';
}

// Spacewar, Valve's free test app, which online fixes (FreeTP and the like) run games as so that
// they reach real Steam. Steam then rejects every unlock: the real game's names are not in its list.
const SPACEWAR_APPID = '480';

function runsAsSpacewar(dirs) {
  for (const dir of dirs || []) {
    if (!dir) continue;
    try {
      if (canonicalSteamAppid(fs.readFileSync(path.join(dir, 'steam_appid.txt'), 'utf8')) === SPACEWAR_APPID) return true;
    } catch {
      /* no steam_appid.txt in this folder */
    }
  }
  return false;
}

module.exports = { steamApiKeptBy, runsAsSpacewar, holdsLoaderFiles, namesHoldLoaderFiles, detectWorkingCrackLoader, withScanMemo, hasWorkingCrackLoader, servesOnlinePlay, disableLoaderMarkers, replaceableCrackFiles, switchedLoaderDirs, switchedLoaderStillSaving, restoreSwitchedLoader, isEmulatorDll, leavesStatsToSteam, proxyLoadedRuntime, engineDllDirs, EMULATOR_DLL_MARKER, STEAM_API_DLLS };
