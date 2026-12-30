'use strict';

/*
  Grand Theft Auto VI on PC: the Xbox Series build run by a LARP-family runtime (LARP's larp.exe,
  its forks such as VODKA), with the Meritline mod (github.com/iamdopamine/Meritline) as its
  achievements, a DLL the runtime loads from its mods folder. The card stands for the game whether
  or not the mod is installed. The mod keeps its progress in
  %LOCALAPPDATA%\victory\Achievements\progress.txt (src/state.rs): a "# id percent unlocked_unix"
  header, then one "<id> <percent> <unix seconds>" line per achievement it has seen, ids 1 to 54, a
  time of 0 while locked. It writes progress.tmp then renames it over progress.txt. The list is the
  mod's own (src/catalog_*.tsv, src/data.rs) bundled in assets/meritline.json, its pictures the
  repository's icons/<id>.png at the same commit, fetched once into the cache.
  Other recorders keep the same Xbox ids: see RECORDS below, and gta6Pengvin.js.
  Synchronous and dependency-free: the Watchdog loads this file through sharedAppModule.
*/

const fs = require('fs');
const path = require('path');
const fsProbe = require(path.join(__dirname, '..', 'util', 'fsProbe.js'));
const { hostPath, listHosts, hostsFor, pathKey } = require(path.join(__dirname, '..', 'util', 'winHosts.js'));
const recompLauncher = require(path.join(__dirname, '..', 'util', 'recompLauncher.js'));
const runners = require(path.join(__dirname, 'gta6Runners.js'));
const art = require(path.join(__dirname, 'recompPortArt.js'));
const gta6Pack = require(path.join(__dirname, 'gta6Pack.js'));
const pengvin = require(path.join(__dirname, 'gta6Pengvin.js'));

const SOURCE = 'Meritline';
const TYPE = 'meritline';
const APPID = `${TYPE}-gta6`;
const STATE_FILE = 'progress.txt';
const STATE_DIR = ['victory', 'Achievements'];
const SCHEMA = require(path.join(__dirname, '..', 'assets', 'meritline.json'));
const COUNT = SCHEMA.achievements.length;
const PICTURES = { id: TYPE, icons: { from: 'files', url: SCHEMA.icons } };
// Meritline's 14 catalogs; Latin American Spanish reads the Spanish one.
const LANGUAGE_ALIASES = { latam: 'spanish' };
/*
  The other recorders of GTA VI's achievements, all by Xbox id: the SumoNoir mod (<data>\achievements,
  Meritline's format), GTA VI Achievements Enhanced (the same in a folder of its own), LarpCity, Larp More
  Better and Tequila themselves (<data>\<title id>: "<id> <percent>" rows, and a JSON file with the times),
  and Local Achievements (its mods folder: one file of [[named]] parts).
*/
const TITLE_ID = '7952987A';
const SUMONOIR_DIR = 'achievements';
const RECORDS = [
  [SUMONOIR_DIR, STATE_FILE],
  [TITLE_ID, 'achievements.json'],
  [TITLE_ID, 'achievements.txt'],
];
// Mod folders under LOCALAPPDATA: Achievements Enhanced, and the SumoNoir mod when the runtime names no data folder.
const SUMONOIR_DEFAULT = ['larp', SUMONOIR_DIR];
const MOD_DIRS = [['GTA VI Achievements Enhanced'], SUMONOIR_DEFAULT];
const LOCAL_MOD = 'local_achievements.dll';
const LOCAL_MOD_FILES = [
  ['Local-interactives', 'local_achievements.txt'],
  ['local-achievements', 'achievements.txt'],
];
const PART = 'achievements.txt';
// Local Achievements keeps its settings, checklist and copies of the progress in that same file.
const MAX_STATE_BYTES = 8 * 1024 * 1024;
// The LARP runtime's own program; its forks (VODKA) run under other names.
const RUNTIME_EXE = 'larp.exe';
// Where the mod's README installs it: the runtime's mods folder.
const MOD_FILE = ['mods', 'Achievements.dll'];
// A text every Meritline build carries (1.0.0 to 1.5.0 read this variable); another mod of that name does not.
const MOD_MARKER = Buffer.from('VICTORY_ACH_DIR');
// Meritline 1.5.0's DLL weighs 28 MB, sounds and fonts included.
const MAX_MOD_BYTES = 96 * 1024 * 1024;
const MOD_CHUNK = 1024 * 1024;
const MAX_MOD_VERDICTS = 64;
const ROW = /^(\d+)\s+(\d+)(?:\s+(\d+)(?:\s+(imported))?)?$/;
/*
  Meritline 1.5 (src/storage.rs) gives a runtime it does not know by name a store of its own,
  LOCALAPPDATA\<exe stem>\Achievements, once that store holds anything; Darner's from its first start.
  These names, and any that is not a plain one, share the victory folder.
*/
const SHARED_STEMS = new Set(['larp', 'vodka', 'victory']);
const SAFE_STEM = /^[A-Za-z0-9_-]{1,64}$/;
const OWN_STORE_STEMS = ['darner'];

let _dataRoot = '';
let debug = { log() {}, warn() {}, error() {} };

function dataRoot() {
  if (!_dataRoot) _dataRoot = require(path.join(__dirname, '..', 'util', 'userDataPath.js')).userDataDir();
  return _dataRoot;
}

function setDataRoot(dir) {
  _dataRoot = dir ? path.resolve(String(dir)) : '';
}

function initDebug({ isDev, userDataPath }) {
  if (!_dataRoot && userDataPath) setDataRoot(userDataPath);
  debug = new (require(path.join(__dirname, '..', 'util', 'logger.js')))({
    console: isDev || false,
    file: path.join(userDataPath, 'logs/parser.log'),
  });
}

// The progress folder AmericasLauncher gives Meritline through VICTORY_ACH_DIR, '' when it names none.
const launcherStateDir = (host) => runners.selectedFolder(host, 'VICTORY_ACH_DIR', (message) => debug.warn(`[meritline] ${message}`));

// The store name Meritline gives a runtime program: its lower-case stem, '' when it shares the victory folder.
function ownStoreStem(program) {
  const file = path.basename(String(program || '').replace(/\\/g, '/'));
  const stem = file.slice(0, file.length - path.extname(file).length).toLowerCase();
  return SAFE_STEM.test(stem) && !SHARED_STEMS.has(stem) ? stem : '';
}

// The program the library's index watches for GTA VI, '' when it has none.
function indexedProgram() {
  const rows = (() => {
    try {
      return JSON.parse(fs.readFileSync(path.join(dataRoot(), 'cfg', 'gameIndex.json'), 'utf8'));
    } catch {
      return [];
    }
  })();
  const row = Array.isArray(rows) ? rows.find((entry) => entry && String(entry.appid) === APPID) : null;
  return row ? String(row.exePath || row.binary || '') : '';
}

// The GTA VI programs of RecompLauncher's installs: its store list names the game they recreate.
function portPrograms(hosts) {
  const programs = [];
  for (const folder of recompLauncher.dataFolders({ hosts })) {
    for (const game of Object.values(recompLauncher.installedIn(folder))) {
      if (isTitle(recompLauncher.portedGame(folder, game.id))) programs.push(recompLauncher.gameProgram(game.path, { hosts }) || game.exe);
    }
  }
  return programs;
}

/*
  The store names of the runtimes AW knows: those launchers recorded, the one the index watches, and
  with `ports` RecompLauncher's GTA VI ports (its store list is large: the app reads it, not the Watchdog).
*/
function ownStoreStems(hosts, ports) {
  const programs = [...runtimePrograms(hosts), indexedProgram(), ...(ports ? portPrograms(hosts) : [])];
  return [...new Set([...OWN_STORE_STEMS, ...programs.map(ownStoreStem)].filter(Boolean))].sort();
}

// The data folders of the runtimes on `host`, and of those in `folders`, as their own settings place them.
const dataFolders = (host, folders, missing = false) => [...runners.dataDirs(host, { missing }), ...folders.flatMap((dir) => [...runners.movedData(host, dir), path.join(dir, 'data')])];

// Where the SumoNoir mod may sit and keep its progress, for the pack a player adds to it.
function packPlaces(hosts = listHosts(), program = '') {
  const places = hosts.map((host) => {
    const programs = [...new Set([program, ...runners.programsOn(host), indexedProgram()].filter(Boolean))];
    const own = hostPath(host, 'LOCALAPPDATA', ...SUMONOIR_DEFAULT);
    return {
      modDirs: modsFolders(programs, [host]).filter((dir) => fsProbe.isDirectory(path.join(dir, 'achievements')) && !isMeritlineDll(path.join(dir, MOD_FILE.at(-1)))),
      progressDirs: [...dataFolders(host, programs.flatMap(runtimeDirs)).map((dir) => path.join(dir, SUMONOIR_DIR)), own].filter((dir) => dir && fsProbe.isDirectory(dir)),
    };
  });
  return { modDirs: [...new Set(places.flatMap((place) => place.modDirs))], progressDirs: [...new Set(places.flatMap((place) => place.progressDirs))] };
}

// The player's pack for `data`'s runtime, null without one or when it cannot be read: the bundled list then stands.
function packFor(data, lang) {
  try {
    return gta6Pack.read(packPlaces(listHosts(), data && data.exe), lang);
  } catch (err) {
    debug.warn(`[meritline] achievement pack not read: ${err.message || err}`);
    return null;
  }
}

// What a finished list depends on besides the progress files.
function packFiles(data) {
  try {
    return [...gta6Pack.watchedPaths(packPlaces(listHosts(), data && data.exe)), ...pengvin.catalogFiles(listHosts())];
  } catch {
    return [];
  }
}

/*
  The files of the recorders other than Meritline on `host`, a missing one included beside a runtime that
  may write it; with `missing`, those of every folder a recorder may still create.
*/
function recordFiles(host, programs, missing) {
  const own = MOD_DIRS.map((dir) => hostPath(host, 'LOCALAPPDATA', ...dir)).filter((dir) => dir && (missing || fsProbe.isDirectory(dir)));
  const folders = programs.flatMap(runtimeDirs);
  const mods = modsFolders(programs, [host]);
  const data = dataFolders(host, folders, missing);
  return [
    ...data.flatMap((dir) => RECORDS.map((record) => path.join(dir, ...record))),
    ...own.map((dir) => path.join(dir, STATE_FILE)),
    ...mods.filter((dir) => fsProbe.isFile(path.join(dir, LOCAL_MOD))).flatMap((dir) => LOCAL_MOD_FILES.map((file) => path.join(dir, ...file))),
  ];
}

/*
  The progress files of every host (each Wine or Proton prefix on Linux), a missing one included:
  a folder the launcher names first, the shared victory folder, the stores of runtimes of their own,
  then the other recorders'. `playing`: the runtime program that runs now, whose recorders may create
  their folders only once it has started.
*/
function stateFiles({ hosts, ports = false, playing = '' } = {}) {
  const files = [];
  const all = hosts || listHosts();
  const attempt = (what, read, fallback) => {
    try {
      return read();
    } catch (err) {
      debug.warn(`[meritline] ${what} not read: ${err.message || err}`);
      return fallback;
    }
  };
  const stems = attempt('GTA VI runtimes', () => ownStoreStems(all, ports), OWN_STORE_STEMS);
  const indexed = indexedProgram();
  for (const host of all) {
    const moved = attempt('AmericasLauncher settings', () => launcherStateDir(host), '');
    if (moved) files.push(path.join(moved, STATE_FILE));
    files.push(hostPath(host, 'LOCALAPPDATA', ...STATE_DIR, STATE_FILE));
    for (const stem of stems) files.push(hostPath(host, 'LOCALAPPDATA', stem, 'Achievements', STATE_FILE));
    files.push(...attempt('GTA VI progress folders', () => recordFiles(host, [...runners.programsOn(host), indexed, playing], Boolean(playing)), []));
    files.push(...attempt("PengVIn's folders", () => pengvin.recordFiles(host), []));
  }
  const seen = new Set();
  return files.filter((file) => {
    const key = file ? pathKey(file) : '';
    return !key || seen.has(key) ? false : Boolean(seen.add(key));
  });
}

/*
  The progress file written last that names an achievement, else the last readable one, else the last
  one, or '' when no host has any: a recorder installed since starts empty until the game reports.
*/
function stateFile(candidates = stateFiles()) {
  const written = candidates
    .map((file) => {
      try {
        const stat = fs.statSync(file);
        return stat.isFile() ? { file, time: stat.mtimeMs } : null;
      } catch {
        return null; // not on this host
      }
    })
    .filter(Boolean)
    .sort((a, b) => b.time - a.time);
  if (written.length < 2) return written.length ? written[0].file : '';
  let readable = '';
  for (const { file } of written) {
    const progress = readProgress(file);
    if (progress && progress.size > 0) return file;
    if (progress && !readable) readable = file;
  }
  return readable || written[0].file;
}

// Unlocked: the recorder timed it, or the game reported it whole to one that keeps no time.
const isUnlocked = (state) => state.time > 0 || state.percent >= 100;

// The rows of an achievements.json (PengVIn; Larp More Better, Tequila), written as progress rows; null for another JSON file.
function jsonRows(text) {
  let saved;
  try {
    saved = JSON.parse(text);
  } catch {
    return null;
  }
  const rows = pengvin.storeRows(saved);
  if (rows) return rows;
  if (!saved || saved.schema !== 1 || !saved.entries || typeof saved.entries !== 'object') return null;
  return Object.entries(saved.entries).map(([id, entry]) => {
    const row = `${id} ${Math.trunc(Number(entry && entry.percent) || 0)} ${Math.trunc(Number(entry && entry.unlocked_at) || 0)}`;
    return entry && entry.imported === true ? `${row} imported` : row; // taken over from another recorder's save
  });
}

// The [[achievements.txt]] part of a file made of named parts, null when it has parts but not that one.
function partOf(lines) {
  const isHead = (line) => /^\[\[.+\]\]$/.test(line.trim());
  if (!lines.some(isHead)) return lines;
  const start = lines.findIndex((line) => line.trim() === `[[${PART}]]`);
  if (start < 0) return null;
  const end = lines.findIndex((line, index) => index > start && isHead(line));
  return ['#', ...lines.slice(start + 1, end < 0 ? undefined : end)];
}

/*
  Map(id -> { percent, time }) read the way Meritline's Progress::from_text reads it: a line that is
  not whole numbers is skipped, an id outside 1..54 is dropped, a repeated id keeps the highest
  percent and the earliest unlock. The time may be missing, as LarpCity keeps none. Throws on text with
  neither a header nor a row, so another program's file never reads as everything locked.
*/
function parseProgress(text) {
  const plain = String(text).replace(/^﻿/, '');
  const rows = plain.trimStart().startsWith('{') ? jsonRows(plain) : partOf(plain.split(/\r?\n/));
  if (!rows) throw new Error('no GTA VI progress in it');
  const lines = plain.trimStart().startsWith('{') ? ['#', ...rows] : rows;
  const progress = new Map();
  let header = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith('#')) {
      header = true;
      continue;
    }
    const row = ROW.exec(line);
    if (!row) continue;
    const [id, percent, written] = row.slice(1, 4).map((value) => Number(value || 0));
    // 1 stands for an unknown time in the SumoNoir mod.
    const time = written === 1 ? 0 : written;
    if (id < 1 || id > COUNT) continue;
    const known = progress.get(id) || { percent: 0, time: 0 };
    progress.set(id, {
      percent: Math.max(known.percent, Math.min(percent, 100)),
      time: time === 0 ? known.time : known.time === 0 ? time : Math.min(known.time, time),
      ...(row[4] ? { imported: true } : {}),
    });
  }
  if (!header && progress.size === 0) throw new Error('no Meritline header and no progress row');
  return progress;
}

// The progress file read whole, or null when it is missing, too large or not Meritline's.
function readProgress(file) {
  const text = file ? fsProbe.readStrictText(String(file), MAX_STATE_BYTES) : null;
  if (text === null) return null;
  try {
    return parseProgress(text);
  } catch (err) {
    debug.warn(`[meritline] '${file}' not read: ${err.message || err}`);
    return null;
  }
}

// Whether `file` holds the marker, read in chunks that keep the last bytes of the one before.
function holdsMarker(file, size) {
  const keep = MOD_MARKER.length - 1;
  const buffer = Buffer.alloc(MOD_CHUNK + keep);
  const fd = fs.openSync(file, 'r');
  try {
    let kept = 0;
    for (let offset = 0; offset < size; offset += MOD_CHUNK) {
      const read = fs.readSync(fd, buffer, kept, MOD_CHUNK, offset);
      if (read <= 0) return false;
      const filled = kept + read;
      if (buffer.subarray(0, filled).includes(MOD_MARKER)) return true;
      kept = Math.min(keep, filled);
      buffer.copy(buffer, 0, filled - kept, filled);
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}

// Read again only when the file changes: a process start from that folder asks every time.
const modVerdicts = new Map();

// Whether `file` is Meritline's DLL, not another mod named Achievements.dll.
function isMeritlineDll(file) {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return false;
  }
  if (!stat.isFile() || stat.size > MAX_MOD_BYTES) return false;
  const stamp = `${stat.size}:${stat.mtimeMs}`;
  const known = modVerdicts.get(file);
  if (known && known.stamp === stamp) return known.value;
  let value = false;
  try {
    value = holdsMarker(file, stat.size);
  } catch (err) {
    debug.warn(`[meritline] '${file}' not read: ${err.message || err}`);
  }
  if (modVerdicts.size >= MAX_MOD_VERDICTS) modVerdicts.clear();
  modVerdicts.set(file, { stamp, value });
  return value;
}

const modIn = (dir) => isMeritlineDll(path.join(dir, ...MOD_FILE));

// The folders of a runtime's program: its own, and its package's (Larp\bin\larp.exe, Clancy\native\clancy-game.exe).
function runtimeDirs(exePath) {
  const file = String(exePath || '');
  return file && path.isAbsolute(file) ? runners.packageDirs(file) : [];
}

// Whether Meritline sits in the mods folder of the runtime `exePath` belongs to.
const holdsMod = (exePath) => runtimeDirs(exePath).some(modIn);

// Whether `exePath` is a LARP-family runtime by its folder: its shaders with it, and not the launcher or installer beside them.
const isRuntimeProgram = (exePath) => !runners.NOT_RUNTIME.test(path.basename(String(exePath || ''))) && runtimeDirs(exePath).some(runners.isRuntimeFolder);

// Whether the mod has run on `host`: its shared folder, the launcher's, or the store of `exePath`'s own name.
function meritlineOn(host, exePath) {
  const stem = ownStoreStem(exePath);
  const own = stem ? hostPath(host, 'LOCALAPPDATA', stem, 'Achievements') : '';
  return fsProbe.isDirectory(hostPath(host, 'LOCALAPPDATA', ...STATE_DIR) || '') || fsProbe.isDirectory(launcherStateDir(host)) || Boolean(own && fsProbe.isDirectory(own));
}

/*
  Whether a process is GTA VI: a LARP-family runtime by its folder, whoever installed it; else, on a
  host where Meritline's folder exists (the mod creates it as it loads), larp.exe or a program with
  the mod in its mods folder. The host is the prefix `exePath` sits in when that can be told.
*/
function runsGta6(processName, exePath, hosts) {
  if (isLauncher(processName) || isLauncher(exePath)) return false;
  // A stat or two for any other program: every process start on the machine comes through here.
  if (isRuntimeProgram(exePath)) return true;
  const name = String(processName || '').toLowerCase();
  if (name !== RUNTIME_EXE && isRuntimeName(name) && isRecordedProgram(exePath, hosts)) return true;
  if (name !== RUNTIME_EXE && !holdsMod(exePath)) return false;
  return (hosts || hostsFor(exePath)).some((host) => meritlineOn(host, exePath));
}

// The GTA VI runtime programs launchers recorded on `hosts`, the one the launcher has selected first.
const runtimePrograms = (hosts = listHosts()) => [...new Set(hosts.flatMap(runners.programsOn))];

// Whether a program only starts or installs a runtime (vodka-launcher.exe), by its name.
const isLauncher = (file) => runners.NOT_RUNTIME.test(String(file || '').split(/[\\/]/).pop());

// The runtime a GTA VI launcher starts: the one beside it, else the one launchers recorded; '' when none is found.
function runtimeBehind(launcher, hosts) {
  const dir = path.isAbsolute(String(launcher || '')) ? path.dirname(launcher) : '';
  const [beside] = dir ? runners.programsOf(dir) : [];
  return beside || runtimePrograms(hosts)[0] || '';
}

// Whether a program name is one of the runtimes', larp-znver5.exe and its other processor builds included.
const isRuntimeName = (name) => runners.PROGRAMS.includes(String(name || '').toLowerCase()) || (/^larp-[a-z0-9]+\.exe$/i.test(String(name || '')) && !runners.NOT_RUNTIME.test(name));

function isRecordedProgram(exePath, hosts) {
  const key = pathKey(String(exePath || ''));
  return Boolean(exePath) && runtimePrograms(hosts || hostsFor(exePath)).some((program) => pathKey(program) === key);
}

// Where a runtime loads its mods from: a folder its settings add, beside its program, or in the folder of the game it starts.
function modsFolders(programs, hosts) {
  const dirs = programs.flatMap(runtimeDirs);
  const beside = [...dirs, ...hosts.map(runners.gameFolder).filter(Boolean)].map((dir) => path.join(dir, 'mods'));
  return [...hosts.flatMap((host) => runners.addedMods(host, dirs)), ...beside];
}

// Whether a mod that records achievements is installed for `exePath`'s runtime, or in one of the `games` folders it runs.
const holdsRecorder = (exePath, hosts, games = []) => [...modsFolders([exePath], hosts), ...games.map((dir) => path.join(dir, 'mods'))].some((dir) => [MOD_FILE.at(-1), LOCAL_MOD].some((name) => fsProbe.isFile(path.join(dir, name))));

const isTitle = (name) => String(name || '').trim().replace(/\s+/g, ' ').toLowerCase() === SCHEMA.title.toLowerCase();

/*
  Whether a RecompLauncher install is a GTA VI runtime: the launcher's records say the port recreates
  that game, or, with `modCounts`, Meritline sits in the mods folder of the program it starts.
*/
function isRuntimeInstall({ dataDir, game, installRoot } = {}, { modCounts = false } = {}) {
  if (isTitle(recompLauncher.portedGame(dataDir, game))) return true;
  if (!modCounts || !installRoot) return false;
  const program = recompLauncher.gameProgram(installRoot);
  return program ? holdsMod(program) : modIn(installRoot);
}

const titled = (record) => ({ ...record, ...(record.name ? { name: SCHEMA.title } : {}), data: { ...record.data, name: SCHEMA.title } });

const record = (data) => ({ appid: APPID, source: 'Meritline', data: { type: TYPE, stateFile: '', dataDir: '', ...data } });

/*
  A launcher's card for a GTA VI runtime (RecompLauncher's VODKA) is this game. This card takes it
  over with its install folder, and is made for it when `create` and there is none yet; otherwise it
  stays, titled as the game rather than the runtime. Any order of `records` gives the same list.
  `install`: what the card learns when it has no install yet, else the first folder taken over.
  { records, folded: the appids taken over }.
*/
function foldRuntimeRecords(records, isRuntime, { create = false, install = null } = {}) {
  const list = Array.isArray(records) ? records : [];
  const runtimes = list.filter((entry) => entry && entry.data && entry.appid !== APPID && isRuntime(entry));
  if (runtimes.length === 0) return { records: list, folded: [] };
  const own = list.find((entry) => entry && entry.appid === APPID) || (create ? record({}) : null);
  if (!own) return { records: list.map((entry) => (runtimes.includes(entry) ? titled(entry) : entry)), folded: [] };
  const roots = runtimes.map((entry) => entry.data.installRoot || entry.data.gameDir).filter(Boolean).sort();
  const data = own.data || {};
  const claimed = [...new Set([...(data.claimedDirs || []), ...roots])];
  const installed = roots.length > 0 && !data.gameDir ? install || { gameDir: roots[0], trustedInstalled: true } : {};
  const merged = roots.length > 0 ? { ...own, data: { ...data, ...installed, claimedDirs: claimed } } : own;
  const kept = list.filter((entry) => !runtimes.includes(entry)).map((entry) => (entry === own ? merged : entry));
  return { records: kept.includes(merged) ? kept : [...kept, merged], folded: runtimes.map((entry) => entry.appid) };
}

// Runtime names other programs share: without shaders, a copy proved elsewhere says nothing about them.
const GENERIC_PROGRAMS = new Set(['larp.exe', 'victory.exe', 'victory-amd.exe']);
const VODKA_PROGRAMS = new Set(['vodka.exe', 'vodka-continued.exe']);
const FOREIGN_BUILD = process.platform === 'win32' ? /linux|proton|steam ?deck/i : /windows|win64/i;

// Whether `dir` keeps its runtime in bin, a folder the library's scan does not enter.
const holdsRuntimeInBin = (dir) => runners.isRuntimeFolder(path.join(dir, 'bin'));

// Runtime programs, the one to start first: built for this system, then the folder changed last.
function rankPrograms(programs) {
  const changed = (exe) => {
    try {
      return fs.statSync(path.dirname(exe)).mtimeMs;
    } catch {
      return 0;
    }
  };
  return [...new Set(programs)]
    .map((exe) => ({ exe, foreign: Number(FOREIGN_BUILD.test(exe)), time: changed(exe) }))
    .sort((a, b) => a.foreign - b.foreign || b.time - a.time || a.exe.localeCompare(b.exe))
    .map(({ exe }) => exe);
}

/*
  The GTA VI folders among `folders` ([{ dir, exe, isGame }], isGame: the game's own files), unzipped
  by hand: { dirs, install }. Shaders prove a runtime. Without them only a distinctive name counts,
  beside a proved copy of it, or for VODKA any sign of GTA VI on this PC.
*/
function handInstalls(folders, hosts = listHosts()) {
  const games = folders.filter(({ isGame }) => isGame).map(({ dir }) => dir);
  const proved = [];
  const named = [];
  for (const { dir, exe, isGame } of folders) {
    const inside = isGame ? fsProbe.readDirectory(dir).filter((entry) => entry.isDirectory()).map((entry) => path.join(dir, entry.name)) : [];
    for (const place of [dir, ...inside].flatMap((folder) => [folder, path.join(folder, 'bin')])) {
      const [program = ''] = runners.programsOf(place);
      if (runners.isRuntimeFolder(place)) proved.push({ dir, exe: program || (isRuntimeProgram(exe) ? exe : '') });
      else if (program) named.push({ dir, exe: program });
    }
  }
  const nameOf = (entry) => path.basename(entry.exe).toLowerCase();
  const provedNames = new Set(proved.map(nameOf));
  const present = proved.length > 0 || games.length > 0 || hosts.some((host) => fsProbe.isDirectory(hostPath(host, 'APPDATA', 'app.skuza.vodka', 'data')));
  const told = named.filter((entry) => (VODKA_PROGRAMS.has(nameOf(entry)) ? present : provedNames.has(nameOf(entry)) && !GENERIC_PROGRAMS.has(nameOf(entry))));
  const runtimes = [...proved, ...told];
  const [program] = rankPrograms(runtimes.map((entry) => entry.exe).filter(Boolean));
  // The game's files alone start nothing: no folder, or its program would become the one Play starts.
  const install = program ? { gameDir: path.dirname(program), exe: program, exeAuthoritative: true, recorder: holdsRecorder(program, hosts, games) } : {};
  return { dirs: [...new Set([...games, ...runtimes.map(({ dir }) => dir)])], install: { ...install, trustedInstalled: true } };
}

/*
  The GTA VI card: from Meritline's progress, or from a runtime a launcher installed, whose program
  the playtime seed then watches. `hosts` can read the registry (the app's own).
*/
function scan(hosts) {
  const all = hosts || listHosts();
  const file = stateFile(stateFiles({ hosts, ports: true }));
  const progress = Boolean(file) && readProgress(file) !== null;
  const [program] = runtimePrograms(all);
  const ownRecorder = pengvin.hasRun(all);
  if (!progress && !program && !ownRecorder) return [];
  if (progress) debug.log(`[meritline] progress found in '${file}'`);
  if (program) debug.log(`[meritline] GTA VI runtime found: '${program}'`);
  if (ownRecorder) debug.log('[meritline] GTA VI has run under PengVIn');
  const claimedDirs = [...(program ? runtimeDirs(program) : []), ...all.map(runners.gameFolder).filter(Boolean)];
  const install = program ? { gameDir: path.dirname(program), exe: program, trustedInstalled: true, recorder: holdsRecorder(program, all) } : {};
  return [record({ ...(progress ? { stateFile: file, dataDir: path.dirname(file) } : {}), ...install, ...(claimedDirs.length ? { claimedDirs } : {}) })];
}

// The time a runtime counted by itself, { seconds, lastPlayed }, null when none did.
const ownPlaytime = (hosts = listHosts()) => pengvin.playtime(hosts);

// The progress files to read now: a recorder may have been added since the scan.
const filesOf = (data) => [...new Set([...(data && typeof data === 'object' && data.stateFile ? [data.stateFile] : []), ...stateFiles()])];

const readAll = (files) => files.filter((file) => fsProbe.isFile(file)).map((file) => readProgress(file));

/*
  What the recorders hold together, Map(id -> { percent, time, unlocked }): each keeps only what it saw,
  so an achievement is unlocked when any of them says so, at the earliest time known.
*/
function mergeProgress(reads) {
  const merged = new Map();
  for (const progress of reads) {
    for (const [id, state] of progress || []) {
      const known = merged.get(id) || { percent: 0, time: 0, unlocked: false };
      merged.set(id, {
        percent: Math.max(known.percent, state.percent),
        time: known.time && state.time ? Math.min(known.time, state.time) : known.time || state.time,
        unlocked: known.unlocked || isUnlocked(state),
      });
    }
  }
  return merged;
}

/*
  Every achievement the files name: unlocked as isUnlocked says, with its time when any file has it, and
  its percent as progress out of 100 (the counters, such as 250 stunts, are only known as a percent).
*/
function getAchievements(data) {
  return [...mergeProgress(readAll(filesOf(data)))]
    .filter(([, state]) => state.unlocked || state.percent > 0)
    .map(([id, { percent, time, unlocked }]) => ({
      id: String(id),
      achieved: unlocked,
      earned_time: unlocked ? time : 0,
      CurProgress: percent,
      MaxProgress: 100,
    }));
}

/*
  The percents of what is still locked in `files` together, { id, current, max }, or null while one of
  them cannot be read whole: what it holds would look lost, then moved again.
*/
function countersOf(files) {
  const reads = readAll(files);
  if (reads.includes(null)) return null;
  const held = new Map([...mergeProgress(reads)].map(([id, state]) => [String(id), state]));
  return SCHEMA.achievements.flatMap(({ name }) => {
    const { percent = 0, unlocked = false } = held.get(String(name)) || {};
    return unlocked ? [] : [{ id: String(name), current: percent, max: 100 }];
  });
}

// The mod's text in `lang`, English for a language Meritline has no catalog for.
function textFor(lang) {
  const wanted = LANGUAGE_ALIASES[lang] || lang;
  return SCHEMA.text[wanted] || SCHEMA.text.english;
}

// The bundled list in the app's language, its pictures brought into the cache first. With nothing
// recording its unlocks the list still shows, and Game Health says so (noUnlockSource).
async function getGameData(data, lang = 'english') {
  let picturesOwed = 0;
  try {
    picturesOwed = await art.ensurePictures(PICTURES, {}, SCHEMA, dataRoot());
  } catch (err) {
    picturesOwed = 1;
    debug.warn(`[meritline] achievement pictures not fetched: ${err.message || err}`);
  }
  const text = textFor(lang);
  const english = SCHEMA.text.english;
  const pack = packFor(data, lang);
  const xbox = pengvin.catalog(listHosts());
  const list = SCHEMA.achievements.map((entry, index) => {
    const own = (pack && pack.pictureOf(entry.name)) || xbox.pictureOf(entry.name);
    const icon = own ? art.fileUrl(own) : art.pictureOf(PICTURES, entry, dataRoot());
    const [displayName, description] = (pack && pack.names.get(entry.name)) || (text === english && xbox.names.get(entry.name)) || text[index];
    return {
      name: entry.name,
      displayName,
      description,
      hidden: (pack && pack.hidden.has(entry.name)) || xbox.hidden.has(entry.name) ? 1 : 0,
      gamerscore: entry.gamerscore,
      icon,
      icongray: icon,
      rarityName: english[index][0],
      rarityDescription: english[index][1],
    };
  });
  return {
    name: SCHEMA.title,
    appid: APPID,
    img: {},
    ...(picturesOwed > 0 ? { artPending: true } : {}),
    ...(!(data && data.recorder) && !stateFile(filesOf(data)) && !pengvin.hasRun(listHosts()) ? { noUnlockSource: true } : {}),
    achievement: { total: list.length, list },
  };
}

module.exports = {
  SOURCE,
  TYPE,
  APPID,
  STATE_FILE,
  TITLE: SCHEMA.title,
  RUNTIME_EXE,
  isRuntimeName,
  runsGta6,
  holdsMod,
  isRuntimeProgram,
  isLauncher,
  runtimeBehind,
  runtimePrograms,
  isTitle,
  isRuntimeInstall,
  foldRuntimeRecords,
  holdsRuntimeInBin,
  handInstalls,
  GAME_EXE: runners.GAME_EXE,
  setDataRoot,
  initDebug,
  stateFiles,
  packFiles,
  stateFile,
  parseProgress,
  readProgress,
  isUnlocked,
  scan,
  ownPlaytime,
  countersOf,
  getAchievements,
  getGameData,
};
