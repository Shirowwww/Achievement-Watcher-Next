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
  Synchronous and dependency-free: the Watchdog loads this file through sharedAppModule.
*/

const fs = require('fs');
const path = require('path');
const fsProbe = require(path.join(__dirname, '..', 'util', 'fsProbe.js'));
const { hostPath, listHosts, hostsFor } = require(path.join(__dirname, '..', 'util', 'winHosts.js'));
const recompLauncher = require(path.join(__dirname, '..', 'util', 'recompLauncher.js'));
const art = require(path.join(__dirname, 'recompPortArt.js'));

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
const MAX_STATE_BYTES = 64 * 1024;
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
/*
  A LARP-family runtime needs its compiled replacement shaders beside its program, one
  "<16 hex>.<stage>.dxil" each (VODKA's apps/larp/build.rs and scripts/build-release.ps1).
*/
const SHADER_DIR = 'shader-replace';
const SHADER_FILE = /^[0-9a-f]{16}\.(?:compute|pixel|vertex|mesh)\.dxil$/i;
// The other programs a runtime folder ships, which nothing in the folder tells apart from the runtime.
const NOT_RUNTIME = /launcher|setup|unins/i;
// VODKA's installer (scripts/vodka-setup.nsi): its uninstall key, else its default folder.
const VODKA_KEY = 'Software/Microsoft/Windows/CurrentVersion/Uninstall/VODKA';
const VODKA_DIR = 'VODKA';
const ROW = /^(\d+)\s+(\d+)\s+(\d+)$/;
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

// AmericasLauncher's runner ids: the config field naming the runner's folder, and its default under LOCALAPPDATA.
const RUNNERS = {
  'cnf:community': ['CnfCommunityFolder', 'CNF-Larp-Community'],
  cnf: ['CnfFolder', 'CNF-Larp'],
  'cnf:official': ['CnfFolder', 'CNF-Larp'],
  'cnf:amd': ['CnfAmdFolder', 'CNF-Larp-AMD'],
  revictory: ['ReVIctoryFolder', 'victory'],
};
const LAUNCHER_DIR = 'AmericasLauncher';
const ENV_NAME = 'VICTORY_ACH_DIR';
const PS1_LITERAL = /^\s*\$env:VICTORY_ACH_DIR\s*=\s*(['"])([^'"$`]+)\1\s*$/i;
const PS1_JOINED = /^\s*\$env:VICTORY_ACH_DIR\s*=\s*Join-Path\s+\$here\s+(['"])([^'"$`]+)\1\s*$/i;

function readJson(file) {
  const text = fsProbe.readStrictText(file, MAX_STATE_BYTES);
  try {
    const value = text === null ? null : JSON.parse(text.replace(/^﻿/, ''));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

const localOn = (host, value) => {
  const text = String(value || '').trim();
  if (!text) return '';
  return /^[a-zA-Z]:[\\/]/.test(text) && process.platform !== 'win32' ? host.localPath(text) || '' : text;
};

/*
  The progress folder AmericasLauncher's runner gives Meritline through VICTORY_ACH_DIR: its
  launch-options.json Env, overridden by the last literal assignment in the runner's bin/launch.ps1.
  '' when the launcher is not set up on this host or names none.
*/
function launcherStateDir(host) {
  const home = hostPath(host, 'LOCALAPPDATA', LAUNCHER_DIR);
  const config = home && readJson(path.join(home, 'config.json'));
  if (!config) return '';
  const id = String(config.OneClickRunnerId || config.SelectedRunnerId || '').toLowerCase();
  if (!Object.hasOwn(RUNNERS, id)) return '';
  const [field, folder] = RUNNERS[id];
  const runnerRoot = localOn(host, config[field]) || hostPath(host, 'LOCALAPPDATA', folder);
  const options = readJson(path.join(home, 'launch-options.json'));
  const env = options && options[id] && typeof options[id].Env === 'object' ? options[id].Env || {} : {};
  const key = Object.keys(env).find((name) => name.toUpperCase() === ENV_NAME);
  let value = key ? localOn(host, env[key]) : '';
  const script = fsProbe.readStrictText(path.join(runnerRoot, 'bin', 'launch.ps1'), MAX_STATE_BYTES);
  const assignment = (script || '').split(/\r?\n/).findLast((line) => /^\s*\$env:VICTORY_ACH_DIR\s*=/i.test(line));
  if (assignment) {
    const literal = PS1_LITERAL.exec(assignment);
    const joined = PS1_JOINED.exec(assignment);
    // $here is the folder of launch.ps1 itself.
    if (literal) value = localOn(host, literal[2]);
    else if (joined) value = path.join(runnerRoot, 'bin', joined[2]);
    else debug.warn(`[meritline] '${runnerRoot}' sets ${ENV_NAME} with an expression that cannot be read`);
  }
  return value ? path.resolve(runnerRoot, value) : '';
}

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

/*
  progress.txt on every host (each Wine or Proton prefix on Linux), a missing one included: a folder
  the launcher names first, the shared victory folder, then the stores of runtimes of their own.
*/
function stateFiles({ hosts, ports = false } = {}) {
  const files = [];
  const all = hosts || listHosts();
  let stems = OWN_STORE_STEMS;
  try {
    stems = ownStoreStems(all, ports);
  } catch (err) {
    debug.warn(`[meritline] GTA VI runtimes not listed: ${err.message || err}`);
  }
  for (const host of all) {
    let moved = '';
    try {
      moved = launcherStateDir(host);
    } catch (err) {
      debug.warn(`[meritline] AmericasLauncher settings not read: ${err.message || err}`);
    }
    if (moved) files.push(path.join(moved, STATE_FILE));
    const own = hostPath(host, 'LOCALAPPDATA', ...STATE_DIR, STATE_FILE);
    if (own) files.push(own);
    for (const stem of stems) files.push(hostPath(host, 'LOCALAPPDATA', stem, 'Achievements', STATE_FILE));
  }
  return [...new Set(files.filter(Boolean))];
}

// The progress file written last, or '' when no host has one: the runtime runs in one host at a time.
function stateFile(candidates = stateFiles()) {
  let newest = '';
  let newestTime = -1;
  for (const file of candidates) {
    try {
      const stat = fs.statSync(file);
      if (stat.isFile() && stat.mtimeMs > newestTime) {
        newest = file;
        newestTime = stat.mtimeMs;
      }
    } catch {
      /* not on this host */
    }
  }
  return newest;
}

/*
  Map(id -> { percent, time }) read the way Meritline's Progress::from_text reads it: a line that is
  not three whole numbers is skipped, an id outside 1..54 is dropped, a repeated id keeps the highest
  percent and the earliest unlock. Throws on text with neither the header nor a row, so a file that
  is not Meritline's never reads as everything locked.
*/
function parseProgress(text) {
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/);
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
    const [id, percent, time] = row.slice(1).map(Number);
    if (id < 1 || id > COUNT) continue;
    const known = progress.get(id) || { percent: 0, time: 0 };
    progress.set(id, {
      percent: Math.max(known.percent, Math.min(percent, 100)),
      time: time === 0 ? known.time : known.time === 0 ? time : Math.min(known.time, time),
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

// The folders of a runtime's program: its own, and the one above when it sits in bin (Larp\bin\larp.exe).
function runtimeDirs(exePath) {
  const file = String(exePath || '');
  if (!file || !path.isAbsolute(file)) return [];
  const dir = path.dirname(file);
  return path.basename(dir).toLowerCase() === 'bin' ? [dir, path.dirname(dir)] : [dir];
}

// Whether Meritline sits in the mods folder of the runtime `exePath` belongs to.
const holdsMod = (exePath) => runtimeDirs(exePath).some(modIn);

// Whether `dir` holds a LARP-family runtime's replacement shaders.
function isRuntimeFolder(dir) {
  const shaders = path.join(String(dir || ''), SHADER_DIR);
  return fsProbe.isDirectory(shaders) && fsProbe.readDirectory(shaders).some((entry) => entry.isFile() && SHADER_FILE.test(entry.name));
}

// Whether `exePath` is a LARP-family runtime by its folder: its shaders beside it, and not the launcher or installer beside them.
const isRuntimeProgram = (exePath) => !NOT_RUNTIME.test(path.basename(String(exePath || ''))) && runtimeDirs(exePath).some(isRuntimeFolder);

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
  // A stat or two for any other program: every process start on the machine comes through here.
  if (isRuntimeProgram(exePath)) return true;
  if (String(processName || '').toLowerCase() !== RUNTIME_EXE && !holdsMod(exePath)) return false;
  return (hosts || hostsFor(exePath)).some((host) => meritlineOn(host, exePath));
}

// The runtime's program in `dir`: larp.exe, else the one other program beside its shaders; '' when none.
function runtimeProgramIn(dir) {
  if (!isRuntimeFolder(dir)) return '';
  const programs = fsProbe
    .readDirectory(dir)
    .filter((entry) => entry.isFile() && /\.exe$/i.test(entry.name) && !NOT_RUNTIME.test(entry.name))
    .map((entry) => entry.name)
    .sort();
  const chosen = programs.find((name) => name.toLowerCase() === RUNTIME_EXE) || (programs.length === 1 ? programs[0] : '');
  return chosen ? path.join(dir, chosen) : '';
}

/*
  The runtime folders launchers record on a host: AmericasLauncher's runners (their configured or
  default folders) and VODKA's installer. Only one holding a runtime counts.
*/
function recordedRuntimeRoots(host) {
  const home = hostPath(host, 'LOCALAPPDATA', LAUNCHER_DIR);
  const config = (home && readJson(path.join(home, 'config.json'))) || {};
  const roots = Object.values(RUNNERS).map(([field, folder]) => localOn(host, config[field]) || hostPath(host, 'LOCALAPPDATA', folder));
  const vodka = String((host.regValue && host.regValue('HKCU', VODKA_KEY, 'InstallLocation')) || '').replace(/^"|"$/g, '');
  roots.push(vodka ? localOn(host, vodka) : '', hostPath(host, 'LOCALAPPDATA', VODKA_DIR));
  return [...new Set(roots.filter(Boolean))];
}

// The GTA VI runtime programs launchers recorded on `hosts`, sorted.
function runtimePrograms(hosts = listHosts()) {
  const found = new Set();
  for (const host of hosts) {
    for (const root of recordedRuntimeRoots(host)) {
      const program = runtimeProgramIn(root) || runtimeProgramIn(path.join(root, 'bin'));
      if (program) found.add(program);
    }
  }
  return [...found].sort();
}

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

const titled = (record) => ({ ...record, data: { ...record.data, name: SCHEMA.title } });

const record = (data) => ({ appid: APPID, source: 'Meritline', data: { type: TYPE, stateFile: '', dataDir: '', ...data } });

/*
  A launcher's card for a GTA VI runtime (RecompLauncher's VODKA) is this game. This card takes it
  over with its install folder, and is made for it when `create` and there is none yet; otherwise it
  stays, titled as the game rather than the runtime. Any order of `records` gives the same list.
  { records, folded: the appids taken over }.
*/
function foldRuntimeRecords(records, isRuntime, { create = false } = {}) {
  const list = Array.isArray(records) ? records : [];
  const runtimes = list.filter((entry) => entry && entry.data && entry.appid !== APPID && isRuntime(entry));
  if (runtimes.length === 0) return { records: list, folded: [] };
  const own = list.find((entry) => entry && entry.appid === APPID) || (create ? record({}) : null);
  if (!own) return { records: list.map((entry) => (runtimes.includes(entry) ? titled(entry) : entry)), folded: [] };
  const roots = runtimes.map((entry) => entry.data.installRoot).filter(Boolean).sort();
  const data = own.data || {};
  const claimed = [...new Set([...(data.claimedDirs || []), ...roots])];
  const installed = roots.length > 0 && !data.gameDir ? { gameDir: roots[0], trustedInstalled: true } : {};
  const merged = roots.length > 0 ? { ...own, data: { ...data, ...installed, claimedDirs: claimed } } : own;
  const kept = list.filter((entry) => !runtimes.includes(entry)).map((entry) => (entry === own ? merged : entry));
  return { records: kept.includes(merged) ? kept : [...kept, merged], folded: runtimes.map((entry) => entry.appid) };
}

/*
  The GTA VI card: from Meritline's progress, or from a runtime a launcher installed, whose program
  the playtime seed then watches. `hosts` can read the registry (the app's own).
*/
function scan(hosts) {
  const file = stateFile(stateFiles({ hosts, ports: true }));
  const progress = Boolean(file) && readProgress(file) !== null;
  const [program] = runtimePrograms(hosts || listHosts());
  if (!progress && !program) return [];
  if (progress) debug.log(`[meritline] progress found in '${file}'`);
  if (program) debug.log(`[meritline] GTA VI runtime found: '${program}'`);
  const install = program ? { gameDir: path.dirname(program), exe: program, trustedInstalled: true, claimedDirs: runtimeDirs(program) } : {};
  return [record({ ...(progress ? { stateFile: file, dataDir: path.dirname(file) } : {}), ...install })];
}

const fileOf = (data) => (data && typeof data === 'object' && data.stateFile && fs.existsSync(data.stateFile) ? data.stateFile : stateFile());

/*
  Every achievement the file names: unlocked when it has a time, as Meritline counts it, and its
  percent as progress out of 100 (the counters, such as 250 stunts, are only known as a percent).
*/
function getAchievements(data) {
  const progress = readProgress(fileOf(data));
  if (!progress) return [];
  return [...progress]
    .filter(([, state]) => state.time > 0 || state.percent > 0)
    .map(([id, state]) => ({
      id: String(id),
      achieved: state.time > 0,
      earned_time: state.time,
      CurProgress: state.percent,
      MaxProgress: 100,
    }));
}

// The mod's text in `lang`, English for a language Meritline has no catalog for.
function textFor(lang) {
  const wanted = LANGUAGE_ALIASES[lang] || lang;
  return SCHEMA.text[wanted] || SCHEMA.text.english;
}

// The bundled list in the app's language, its pictures brought into the cache first. A runtime
// without the mod shows the game with no achievements, as nothing records them.
async function getGameData(data, lang = 'english') {
  if (!fileOf(data)) return { name: SCHEMA.title, appid: APPID, img: {}, achievement: { total: 0, list: [] }, emptyCheckedAt: Date.now() };
  let picturesOwed = 0;
  try {
    picturesOwed = await art.ensurePictures(PICTURES, {}, SCHEMA, dataRoot());
  } catch (err) {
    picturesOwed = 1;
    debug.warn(`[meritline] achievement pictures not fetched: ${err.message || err}`);
  }
  const text = textFor(lang);
  const english = SCHEMA.text.english;
  const list = SCHEMA.achievements.map((entry, index) => {
    const icon = art.pictureOf(PICTURES, entry, dataRoot());
    return {
      name: entry.name,
      displayName: text[index][0],
      description: text[index][1],
      hidden: 0,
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
  runsGta6,
  holdsMod,
  isRuntimeProgram,
  runtimePrograms,
  isTitle,
  isRuntimeInstall,
  foldRuntimeRecords,
  setDataRoot,
  initDebug,
  stateFiles,
  stateFile,
  parseProgress,
  readProgress,
  scan,
  getAchievements,
  getGameData,
};
