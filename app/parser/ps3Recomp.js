'use strict';

/*
  PC ports of PS3 games built with PS3Recomp (sp00nznet/ps3recomp). A port is recognised from what
  it declares as data (installer/launch.txt, ps3recomp.toml, the runtime's sceNpTrophy.c), never by
  running anything. Its trophy list is the original game's TROPDIR/<NPWR>/TROPHY.TRP; its unlocks
  are the runtime's <PS3_GAMEDATA_ROOT or gamedata>/trophies/<NPWRnnnnn[_NN]>.json. Dependency-free past
  the PS4 recomp readers, so the Watchdog loads it through sharedAppModule.

  RACiT (HighDrexler/RACiT) runs on a patched ps3recomp that installs the set the way a console does,
  into <dev_hdd0>/home/<user>/trophy/<NPWR>_00 (TROPCONF.SFM, TROP.SFM, the icons), and keeps the
  unlocks there in trophies.txt. Its launcher gives each game <folder>/data/dev_hdd0 (Into the Nexus:
  nexus/data/dev_hdd0). Such a set is read on its own, without the disc; an RPCS3 set holds
  TROPUSR.DAT and is left to the RPCS3 reader. The same set can sit beside the unlock file, as
  <gamedata>/trophies/<NPWR>_NN next to <NPWR>.json (God of War: Ascension recomp, #263).
  A port that keeps both (inFAMOUS 2, #280: <port>/game/gamedata/trophies/<NPWR>.json and a copy in
  gamedata/dev_hdd0/home/<user>/trophy/<NPWR>_00 with a TROPUSR.DAT) is read from the JSON: its
  runtime treats the JSON as the source and rewrites that RPCS3-style folder from it.

  A port RecompLauncher installs (recomplauncher.json naming PS3 discs) is found by
  ps3RecompLauncher.js. Its runtime fork names the unlock file after the whole set and stores PS3
  RTC ticks (microseconds since year 1) in "tick" rows, where upstream writes unix "timestamp"s.

  A port may keep its unlocks as text in <port>/userdata/trophies/<NPWRnnnnn_NN>.txt, one file per
  set, "<id> <unix seconds>" lines under a '#' title, the lists staying on the disc copy its .ini
  names (disc= or game=). One port can hold several games: God of War Collection PC (#297).
  Killzone 2's K2XPC (#307) keeps the same lines in <port>/userdata/dev_hdd0/home/<user>/trophy/<set>.txt,
  its disc copy in any folder (four deep) of "UPDATE AND GAME DATA HERE" or of the scan_folder /
  game_folder its k2xpc.cfg names.
*/

const fs = require('fs');
const path = require('path');
const fsProbe = require(path.join(__dirname, '..', 'util', 'fsProbe.js'));
const { isRegularFile, isRealDirectory } = fsProbe;
const { hostsFor } = require(path.join(__dirname, '..', 'util', 'winHosts.js'));
const { relocated } = require(path.join(__dirname, '..', 'util', 'movedPath.js'));
const { isElf } = require(path.join(__dirname, '..', 'util', 'elf.js'));
const formats = require(path.join(__dirname, 'ps4RecompTrophies.js'));
const schema = require(path.join(__dirname, 'ps4RecompSchema.js'));
const launcher = require(path.join(__dirname, 'ps3RecompLauncher.js'));
const iso = require(path.join(__dirname, '..', 'util', 'iso9660.js'));

const SOURCE = 'PS3 Recomp';
const TYPE = 'ps3recomp';
const SET_ID = /^NPWR\d{5}_\d{2}$/;
const TITLE_ID = /^[A-Z]{4}\d{5}$/;
const PROGRESS_NAME = /^NPWR\d{5}(?:_\d{2})?\.json$/i;
const GAME_FILE = /\.(?:elf|bin|self)$/i;
const WINDOWS_ABSOLUTE = /^[a-zA-Z]:[\\/]/;
const LAUNCH_FILE = path.join('installer', 'launch.txt');
const RUNTIME_SOURCE = path.join('ps3recomp', 'libs', 'network', 'sceNpTrophy.c');
// ps3recomp.toml names the toolkit; config.toml is too common a name to prove a port on its own.
const PROJECT_FILES = [
  { name: 'ps3recomp.toml', proves: true },
  { name: 'config.toml', proves: false },
];
const FALLBACK_DISCS = [[], ['game'], ['vfs'], ['gamedata', 'dev_bdvd']];
const SKIP_DIRECTORIES = /^(?:\.git|node_modules|ps3recomp|gamedata|PS3_GAME|shadercache|build|installer|\$recycle\.bin|windows)$/i;

const MAX_TEXT_BYTES = 64 * 1024;
const MAX_PROGRESS_BYTES = 1024 * 1024;
const MAX_GAME_ROOT_LEVELS = 4;
const MAX_SETS = 16;
const MAX_ROWS = 4096;
const MAX_TROPHY_ID = 9999;
const MAX_UNIX_S = 4102444800;
const RTC_TICK_UNIX_EPOCH = 62135596800000000;
const RTC_TICKS_PER_SECOND = 1000000;
const MAX_INSTALL_DEPTH = 3;
const MAX_INSTALL_DIRECTORIES = 400;
const MAX_CACHED_LISTS = 64;

const INSTALLED_UNLOCKS = 'trophies.txt';
const USERDATA = 'userdata';
const USERDATA_TROPHIES = [USERDATA, 'trophies'];
const USERDATA_HOME = [USERDATA, 'dev_hdd0', 'home'];
const PORT_CONFIG = 'k2xpc.cfg';
const MAX_DISC_DEPTH = 4;
const MAX_DISC_FOLDERS = 200;
const USERDATA_UNLOCKS = /^NPWR\d{5}_\d{2}\.txt$/i;
const INSTALLED_FILE = /^(?:TROP(?:_\d{2})?\.SFM|ICON0\.PNG|TROP\d{3,4}\.PNG)$/i;
const MAX_INSTALLED_FILES = 512;
const MAX_CHILD_FOLDERS = 64;
// A launcher port keeps its runtime's working folder (gamedata, disc) in <port>/game.
const PORT_GAME_DIR = 'game';

let debug = { log() {}, warn() {}, error() {} };
// The scan's shared directory listing (achievements.js); the Watchdog reads the folders directly.
let readDirectory = fsProbe.readDirectory;

module.exports.initDebug = ({ isDev, userDataPath, listDirectory: reader }) => {
  debug = new (require(path.join(__dirname, '..', 'util', 'logger.js')))({
    console: isDev || false,
    file: path.join(userDataPath, 'logs/parser.log'),
  });
  readDirectory = fsProbe.directoryLister(reader);
};

// Resolved on first use and overridable: the Watchdog locates userData its own way.
let _dataRoot = '';
function dataRoot() {
  if (!_dataRoot) {
    const { userDataDir } = require(path.join(__dirname, '..', 'util', 'userDataPath.js'));
    _dataRoot = userDataDir();
  }
  return _dataRoot;
}
module.exports.setDataRoot = (dir) => {
  _dataRoot = dir ? path.resolve(String(dir)) : '';
};
const safeName = (value) => String(value || '').replace(/[^\w.-]/g, '_');
const iconDirFor = (appid) => path.join(dataRoot(), 'icon_cache', TYPE, safeName(appid));
const pathKey = (dir) => (process.platform === 'win32' ? path.resolve(dir).toLowerCase() : path.resolve(dir));

function readText(file) {
  const buffer = formats.readBounded(file, MAX_TEXT_BYTES);
  return buffer ? buffer.toString('utf8').replace(/^﻿/, '') : '';
}

// A path as the port would open it: relative to `base`, a Windows path mapped into its Wine prefix.
function localPath(base, value) {
  const text = String(value || '').trim();
  if (!text) return '';
  // Wine's Z: drive is the Linux root, where a native port reads the path its Proton launcher wrote.
  if (process.platform !== 'win32' && /^[zZ]:[\\/]/.test(text)) return relocated(path.resolve('/', text.slice(2).replace(/\\/g, '/')), base);
  const host = WINDOWS_ABSOLUTE.test(text) && process.platform !== 'win32' ? hostsFor(base)[0] : null;
  return relocated(path.resolve(base, (host && host.localPath(text)) || text), base);
}

// A port built from its repository names the toolkit in CMakeLists.txt (PS3RECOMP_DIR), and once
// it has run, the runtime's own unlock file sits in gamedata/trophies of the folder it ran from.
const TOOLKIT_BUILD = /\bPS3RECOMP_DIR\b|\bps3recomp_runtime\b/i;
const namesToolkit = (root) => TOOLKIT_BUILD.test(readText(path.join(root, 'CMakeLists.txt')));
const ranHere = (root) => readDirectory(path.join(root, 'gamedata', 'trophies')).some((entry) => entry.isFile() && PROGRESS_NAME.test(entry.name));
const isBuiltPort = (root) => namesToolkit(root) || ranHere(root);

function hasPortEvidence(root) {
  return isRegularFile(path.join(root, LAUNCH_FILE)) || isRegularFile(path.join(root, RUNTIME_SOURCE)) || isRegularFile(path.join(root, 'ps3recomp.toml')) || isBuiltPort(root);
}

// A set as RACiT installs it: the console's TROPCONF.SFM and TROP.SFM, never RPCS3's TROPUSR.DAT.
const isConsoleSet = (dir) => isRegularFile(path.join(dir, 'TROPCONF.SFM')) && isRegularFile(path.join(dir, 'TROP.SFM'));
const hasUserData = (dir) => fs.existsSync(path.join(dir, 'TROPUSR.DAT'));
const isInstalledSet = (dir) => isConsoleSet(dir) && !hasUserData(dir);

// The trophies folders a runtime may have written: the port's own and, in a launcher port, its game/ folder.
function runtimeTrophyDirs(root) {
  const inner = path.join(root, PORT_GAME_DIR);
  const own = trophiesDir(root, launchContract(root));
  return isRealDirectory(inner) ? [own, trophiesDir(inner, null)] : [own];
}

// Sets beside the runtime's unlock files in <gamedata>/trophies, and its RPCS3-style copy in <gamedata>/dev_hdd0.
function gamedataSets(root) {
  const ported = hasPortEvidence(root) || launcher.isPort(root);
  return runtimeTrophyDirs(root).flatMap((dir) => {
    const entries = readDirectory(dir);
    // Lower-case name -> the name on disk, so a case-sensitive file system gets the file that exists.
    const jsonNames = new Map(entries.filter((entry) => entry.isFile() && PROGRESS_NAME.test(entry.name)).map((entry) => [entry.name.toLowerCase(), entry.name]));
    const jsonOf = (set) => jsonNames.get(`${set.slice(0, 9)}.json`.toLowerCase()) || jsonNames.get(`${set}.json`.toLowerCase());
    const withProgress = (set) => ({ ...set, progressFile: path.join(dir, jsonOf(set.npcommid) || `${set.npcommid.slice(0, 9)}.json`) });
    const beside = entries
      .filter((entry) => entry.isDirectory() && SET_ID.test(entry.name) && isInstalledSet(path.join(dir, entry.name)))
      .slice(0, MAX_SETS)
      .map((entry) => withProgress({ npcommid: entry.name, dir: path.join(dir, entry.name), base: root }));
    // A TROPUSR.DAT there is the runtime's own copy when its JSON exists (or the port is known), not an RPCS3 set.
    const copied = installedSetsIn(path.join(path.dirname(dir), 'dev_hdd0'), root, (set) => isConsoleSet(set) && (!hasUserData(set) || ported || !!jsonOf(path.basename(set))));
    return beside.concat(copied.map(withProgress));
  });
}

function installedSetsIn(hdd, base, accepts = isInstalledSet) {
  const sets = [];
  for (const user of readDirectory(path.join(hdd, 'home'))) {
    if (!user.isDirectory() || !/^\d+$/.test(user.name)) continue;
    const trophyRoot = path.join(hdd, 'home', user.name, 'trophy');
    for (const set of readDirectory(trophyRoot)) {
      if (sets.length >= MAX_SETS) return sets;
      const dir = path.join(trophyRoot, set.name);
      if (set.isDirectory() && SET_ID.test(set.name) && accepts(dir)) sets.push({ npcommid: set.name, dir, base });
    }
  }
  return sets;
}

/*
  The sets under <root>/data/dev_hdd0; a launcher holding one keeps its other games' in
  <child>/data/dev_hdd0. A bare <root>/dev_hdd0 is RPCS3's layout and stays its reader's.
*/
function installedSets(root) {
  const hdd = path.join(root, 'data', 'dev_hdd0');
  const own = isRealDirectory(hdd) ? installedSetsIn(hdd, root) : [];
  const beside = gamedataSets(root);
  if (own.length === 0) return beside;
  const children = readDirectory(root)
    .filter((entry) => entry.isDirectory() && !SKIP_DIRECTORIES.test(entry.name))
    .slice(0, MAX_CHILD_FOLDERS)
    .map((entry) => path.join(root, entry.name));
  const all = own.concat(children.flatMap((child) => (isRealDirectory(path.join(child, 'data', 'dev_hdd0')) ? installedSetsIn(path.join(child, 'data', 'dev_hdd0'), child) : [])));
  return all.concat(beside.filter((set) => !all.some((known) => known.npcommid === set.npcommid)));
}

// The folders a port may keep its text unlocks in: userdata/trophies and each user's console-style trophy folder.
function userdataTrophyDirs(root) {
  const users = readDirectory(path.join(root, ...USERDATA_HOME))
    .filter((entry) => entry.isDirectory() && /^\d+$/.test(entry.name))
    .slice(0, MAX_CHILD_FOLDERS)
    .map((entry) => path.join(root, ...USERDATA_HOME, entry.name, 'trophy'));
  return [path.join(root, ...USERDATA_TROPHIES), ...users];
}

// { dir, name } of each text unlock file; a set found in two folders keeps the first.
function userdataUnlockFiles(root) {
  const found = [];
  for (const dir of userdataTrophyDirs(root)) {
    for (const entry of readDirectory(dir)) if (entry.isFile() && USERDATA_UNLOCKS.test(entry.name)) found.push({ dir, name: entry.name });
  }
  return found;
}

// A port's own config naming folders to look in: K2XPC's "scan_folder <path>" and "game_folder <path>" lines.
function configFolders(root) {
  const line = /^\s*(?:scan_folder|game_folder)\s+(.+?)\s*$/;
  return readText(path.join(root, PORT_CONFIG))
    .split(/\r?\n/)
    .map((text) => line.exec(text))
    .filter(Boolean)
    .map((match) => localPath(root, match[1]));
}

const PORT_TOOL_FOLDERS = /^(?:userdata|toolchain|sdk|tools)$/i;
const notDiscFolder = (name) => SKIP_DIRECTORIES.test(name) || PORT_TOOL_FOLDERS.test(name);

// Disc copies at or a few folders below `start`, whatever the folders are called; none is searched inside.
function discsBelow(start, ctx) {
  const found = [];
  const queue = [{ dir: start, depth: 0 }];
  for (let visited = 0; queue.length && visited < MAX_DISC_FOLDERS; visited++) {
    const { dir, depth } = queue.shift();
    const disc = launcher.discAt(dir, ctx);
    if (disc) {
      found.push(disc);
      continue;
    }
    if (depth >= MAX_DISC_DEPTH) continue;
    for (const entry of readDirectory(dir)) {
      const child = path.join(dir, entry.name);
      if (entry.isFile() && /\.iso$/i.test(entry.name)) found.push(launcher.discAt(child, ctx));
      else if (entry.isDirectory() && !notDiscFolder(entry.name)) queue.push({ dir: child, depth: depth + 1 });
    }
  }
  return found.filter(Boolean);
}

// The disc copies a userdata port may play: those its .ini files name, else one straight beside it.
function userdataDiscs(root) {
  const ctx = { readDirectory, localPath, debug };
  const named = launcher.gamePaths(root, ctx, ['disc', 'game']);
  if (named.length > 0) return named.map((dir) => launcher.discAt(dir, ctx)).filter(Boolean);
  return [root, ...configFolders(root)].flatMap((start) => discsBelow(start, ctx));
}

// One game per set of the first disc holding a set the port saved unlocks for, each read from its own file.
function userdataGames(root) {
  const files = userdataUnlockFiles(root);
  if (files.length === 0) return [];
  const onDisk = new Map();
  for (const file of files) if (!onDisk.has(file.name.toUpperCase())) onDisk.set(file.name.toUpperCase(), path.join(file.dir, file.name));
  // A single K2XPC.exe-style program is the game's; a collection's several are left unnamed.
  const programs = readDirectory(root).filter((entry) => entry.isFile() && /\.exe$/i.test(entry.name));
  const exe = programs.length === 1 ? path.join(root, programs[0].name) : '';
  for (const disc of userdataDiscs(root)) {
    const listed = disc
      .sets()
      .filter((set) => SET_ID.test(set))
      .slice(0, MAX_SETS)
      .map((set) => ({ set, list: disc.trophy(set) }))
      .filter((entry) => entry.list);
    if (!listed.some(({ set }) => onDisk.has(`${set}.TXT`))) continue;
    const sfo = formats.readSfo(disc.sfo()) || {};
    const titleId = TITLE_ID.test(sfo.TITLE_ID || '') ? sfo.TITLE_ID : '';
    return listed.map(({ set, list }) => {
      const progressFile = onDisk.get(`${set}.TXT`) || path.join(files[0].dir, `${set}.txt`);
      // The sets may share one folder: a reset or relock of one game touches its own file only.
      return { appid: `ps3recomp-${set}`, installRoot: root, gameRoot: disc.gameRoot, titleId, title: sfo.TITLE || titleId, npcommid: set, ...list, exe, trophiesDir: path.dirname(progressFile), progressFile, savePath: progressFile };
    });
  }
  debug.log(`[ps3recomp] '${root}': text unlocks but no disc copy holding their sets`);
  return [];
}

const hasEvidence = (root) => hasPortEvidence(root) || launcher.isPort(root) || installedSets(root).length > 0 || userdataUnlockFiles(root).length > 0;

// The binary a repository build leaves in build/ or build/Release/, when there is exactly one.
function builtBinary(root) {
  const found = [];
  for (const dir of [path.join(root, 'build'), path.join(root, 'build', 'Release')]) {
    for (const entry of readDirectory(dir)) {
      if (!entry.isFile()) continue;
      const file = path.join(dir, entry.name);
      if (/\.exe$/i.test(entry.name) || (process.platform !== 'win32' && !path.extname(entry.name) && isElf(file))) found.push(file);
    }
  }
  return found.length === 1 ? found[0] : '';
}

// installer/launch.txt as data: exe=, cwd=, arg= and env=NAME=value lines, '#' comments.
function launchContract(root) {
  const text = readText(path.join(root, LAUNCH_FILE));
  if (!text) return null;
  const contract = { exe: '', cwd: root, args: [], env: {} };
  for (const line of text.split(/\r?\n/)) {
    const at = line.indexOf('=');
    if (!line || line.startsWith('#') || at <= 0) continue;
    const key = line.slice(0, at).trim();
    const value = line.slice(at + 1).trim();
    if (key === 'exe') contract.exe = localPath(root, value);
    else if (key === 'cwd') contract.cwd = localPath(root, value);
    else if (key === 'arg') contract.args.push(value);
    else if (key === 'env') {
      const split = value.indexOf('=');
      if (split > 0 && /^[A-Za-z_]\w*$/.test(value.slice(0, split))) contract.env[value.slice(0, split)] = value.slice(split + 1);
    }
  }
  if (contract.exe && !isRegularFile(contract.exe)) contract.exe = '';
  return contract;
}

/*
  input.sfo_path / input.elf_path of a toolkit project file, read line by line.
  shortcut: only one-line basic or literal strings, `\x` unescaped to `x`; move to a TOML parser if
  a real project writes multi-line or inline-table inputs.
*/
function projectInputs(root, file) {
  const inputs = [];
  let section = '';
  for (const line of readText(path.join(root, file)).split(/\r?\n/)) {
    const header = /^\s*\[([^\]]*)\]/.exec(line);
    if (header) section = header[1].trim();
    const entry = section === 'input' ? /^\s*(?:sfo_path|elf_path)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)')/.exec(line) : null;
    if (entry) inputs.push(entry[1] !== undefined ? entry[1].replace(/\\(.)/g, '$1') : entry[2]);
  }
  return inputs;
}

const isGameRoot = (dir) => isRegularFile(path.join(dir, 'PARAM.SFO')) && isRealDirectory(path.join(dir, 'TROPDIR'));

// The game folder holding PARAM.SFO and TROPDIR at or a few levels above a declared game file.
function gameRootFor(file) {
  let dir = path.dirname(file);
  for (let level = 0; level < MAX_GAME_ROOT_LEVELS; level++, dir = path.dirname(dir)) {
    if (isGameRoot(dir)) return dir;
    if (isGameRoot(path.join(dir, 'PS3_GAME'))) return path.join(dir, 'PS3_GAME');
  }
  return '';
}

// The one game a port declares, or '' when it declares none or more than one: nothing is guessed.
function declaredGame(root, launch) {
  const candidates = new Map();
  const add = (dir) => dir && candidates.set(pathKey(dir), dir);
  for (const arg of launch ? launch.args : []) if (GAME_FILE.test(arg)) add(gameRootFor(localPath(launch.cwd, arg)));
  let proved = !!launch || isRegularFile(path.join(root, RUNTIME_SOURCE)) || isBuiltPort(root);
  for (const project of PROJECT_FILES) {
    const inputs = projectInputs(root, project.name);
    if (inputs.length > 0 && project.proves) proved = true;
    for (const input of inputs) add(gameRootFor(localPath(root, input)));
  }
  if (!proved) return '';
  if (candidates.size === 0) for (const parts of FALLBACK_DISCS) if (isGameRoot(path.join(root, ...parts, 'PS3_GAME'))) add(path.join(root, ...parts, 'PS3_GAME'));
  return candidates.size === 1 ? [...candidates.values()][0] : '';
}

// The runtime saves <commId>.json without the set's _NN suffix, so two sets sharing a prefix share one file.
function trophySets(gameRoot) {
  const sets = readDirectory(path.join(gameRoot, 'TROPDIR'))
    .filter((entry) => entry.isDirectory() && SET_ID.test(entry.name))
    .slice(0, MAX_SETS)
    .map((entry) => ({ npcommid: entry.name, file: path.join(gameRoot, 'TROPDIR', entry.name, 'TROPHY.TRP') }))
    .filter((set) => isRegularFile(set.file));
  const shared = new Map();
  for (const set of sets) shared.set(set.npcommid.slice(0, 9), (shared.get(set.npcommid.slice(0, 9)) || 0) + 1);
  return sets.filter((set) => shared.get(set.npcommid.slice(0, 9)) === 1);
}

// Where the runtime writes: $PS3_GAMEDATA_ROOT/trophies, else gamedata/trophies, from its working folder.
function trophiesDir(root, launch) {
  const cwd = launch ? launch.cwd : root;
  const declared = (launch && launch.env.PS3_GAMEDATA_ROOT) || (process.platform === 'win32' ? process.env.PS3_GAMEDATA_ROOT : '');
  // Only a declared path can have been left behind by a move: the default is looked for here alone.
  return path.join(declared ? localPath(cwd, declared) : path.resolve(cwd, 'gamedata'), 'trophies');
}

// One game per installed set; the disc the launcher unpacked into <base>/game only lends its title and art.
function installedGames(root) {
  return installedSets(root).map((set) => {
    const gameRoot = [path.join(set.base, PORT_GAME_DIR, 'PS3_GAME'), path.join(set.base, PORT_GAME_DIR, 'disc', 'PS3_GAME')].find(isGameRoot) || '';
    const sfo = gameRoot ? formats.readSfo(formats.readBounded(path.join(gameRoot, 'PARAM.SFO'), formats.MAX_SMALL_BYTES)) : {};
    const titleId = TITLE_ID.test(sfo.TITLE_ID || '') ? sfo.TITLE_ID : '';
    return {
      appid: `ps3recomp-${set.npcommid}`,
      installRoot: set.base,
      gameRoot,
      titleId,
      title: sfo.TITLE || titleId,
      npcommid: set.npcommid,
      trophyDir: set.dir,
      exe: '',
      trophiesDir: set.progressFile ? path.dirname(set.progressFile) : set.dir,
      progressFile: set.progressFile || path.join(set.dir, INSTALLED_UNLOCKS),
    };
  });
}

// The games of the port at `root` (one per trophy set), [] when `root` is not one.
function detect(root) {
  const found = layoutGames(root);
  return found.concat(userdataGames(root).filter((game) => !found.some((known) => known.appid === game.appid)));
}

function layoutGames(root) {
  const installed = installedGames(root);
  if (launcher.isPort(root)) {
    const launched = launcher.games(root, { readDirectory, localPath, debug });
    return launched.concat(installed.filter((game) => !launched.some((known) => known.appid === game.appid)));
  }
  if (!hasPortEvidence(root)) return installed;
  const ported = declaredGames(root);
  const known = new Set(ported.map((game) => game.appid));
  return ported.concat(installed.filter((game) => !known.has(game.appid)));
}

function declaredGames(root) {
  const launch = launchContract(root);
  const gameRoot = declaredGame(root, launch);
  if (!gameRoot) {
    debug.log(`[ps3recomp] '${root}': no single game with PARAM.SFO and TROPDIR is declared`);
    return [];
  }
  const sfo = formats.readSfo(formats.readBounded(path.join(gameRoot, 'PARAM.SFO'), formats.MAX_SMALL_BYTES));
  const titleId = TITLE_ID.test(sfo.TITLE_ID || '') ? sfo.TITLE_ID : '';
  const dir = trophiesDir(root, launch);
  return trophySets(gameRoot).map((set) => ({
    appid: `ps3recomp-${set.npcommid}`,
    installRoot: root,
    gameRoot,
    titleId,
    title: sfo.TITLE || titleId,
    npcommid: set.npcommid,
    trophyFile: set.file,
    exe: (launch && launch.exe) || builtBinary(root),
    trophiesDir: dir,
    progressFile: path.join(dir, `${set.npcommid.slice(0, 9)}.json`),
  }));
}

// Every port at or below `dir`, a bounded breadth-first walk that never enters a port it found.
function discover(dir) {
  const games = [];
  const queue = [{ dir: path.resolve(String(dir || '')), depth: 0 }];
  let visited = 0;
  while (queue.length && visited++ < MAX_INSTALL_DIRECTORIES) {
    const current = queue.shift();
    try {
      // Listed first: a scan then answers every "is this file here" below from memory.
      const entries = readDirectory(current.dir);
      const found = detect(current.dir);
      if (found.length > 0 || hasEvidence(current.dir)) {
        games.push(...found);
        continue;
      }
      if (current.depth >= MAX_INSTALL_DEPTH) continue;
      for (const entry of entries) {
        if (entry.isDirectory() && !SKIP_DIRECTORIES.test(entry.name)) queue.push({ dir: path.join(current.dir, entry.name), depth: current.depth + 1 });
      }
    } catch (err) {
      debug.warn(`[ps3recomp] '${current.dir}' could not be read: ${err && err.message ? err.message : err}`);
    }
  }
  return games;
}

function scan(dir) {
  return discover(dir).map((target) => ({
    appid: target.appid,
    source: SOURCE,
    data: { type: TYPE, ...target, gameDir: target.installRoot, path: target.savePath || target.trophiesDir, trustedInstalled: true },
  }));
}

// A TROPHY.TRP on disk, or the one at `entry` inside the disc image `file`.
function readContainer(file, entry = '') {
  const body = entry ? iso.readFile(String(file || ''), entry, formats.MAX_TRP_BYTES) : formats.readBounded(String(file || ''), formats.MAX_TRP_BYTES);
  const files = formats.readTrp(body, formats.PS3_TRP_HEADER_SIZE);
  const container = files ? formats.readContainer(files, '', '') : null;
  return container && container.documents.size > 0 ? container : null;
}

// An installed set's TROP*.SFM, ICON0.PNG and TROPnnn.PNG (or only the `names` asked) read as the container a TRP gives.
function readInstalledContainer(dir, names = INSTALLED_FILE) {
  const files = new Map();
  for (const entry of readDirectory(String(dir || '')).slice(0, MAX_INSTALLED_FILES)) {
    if (!entry.isFile() || !names.test(entry.name)) continue;
    const body = formats.readBounded(path.join(dir, entry.name), formats.MAX_SMALL_BYTES);
    if (body) files.set(entry.name.toUpperCase(), body);
  }
  const container = files.size > 0 ? formats.readContainer(files, '', '') : null;
  return container && container.documents.size > 0 ? container : null;
}

// The trophy ids of a list, kept per file while it is unchanged: every unlock read needs them.
const listIds = new Map();
function trophyIds(file, read = readContainer, entry = '') {
  let stamp = '';
  try {
    const stat = fs.statSync(file);
    stamp = `${file}|${entry}|${stat.size}|${stat.mtimeMs}`;
  } catch {
    return null;
  }
  if (!listIds.has(stamp)) {
    const container = read(file, entry);
    const document = container && (container.documents.get('') || container.documents.values().next().value);
    if (listIds.size >= MAX_CACHED_LISTS) listIds.delete(listIds.keys().next().value);
    listIds.set(stamp, document ? new Set(document.trophies.map((trophy) => trophy.id)) : null);
  }
  return listIds.get(stamp);
}

// The rows of a runtime file the list describes: a row out of range or seen before is skipped.
function unlockRows(rows, ids) {
  const unlocked = new Map();
  for (const row of rows.slice(0, MAX_ROWS)) {
    const id = row && row.id;
    const time = row && row.timestamp;
    if (!Number.isSafeInteger(id) || id < 0 || id > MAX_TROPHY_ID || !Number.isSafeInteger(time) || time < 0 || time > MAX_UNIX_S) continue;
    if (ids.has(String(id)) && !unlocked.has(String(id))) unlocked.set(String(id), time);
  }
  return unlocked;
}

/*
  { unlocked: Map(id -> unix seconds, 0 when unknown), unstable }. The runtime rewrites the whole
  file in place (fopen "w"), so an empty or cut file is one being written: `unstable`, read again,
  never taken as everything relocked.
*/
function readUnlocks(data) {
  const info = data && typeof data === 'object' ? data : {};
  const none = { unlocked: new Map(), unstable: false };
  if (info.trophyDir) return readInstalledUnlocks(info);
  if (info.progressNames) return readJsonUnlocks(launcherProgressFile(info), trophyIds(info.trophyFile, readContainer, info.trophyEntry || ''));
  if (USERDATA_UNLOCKS.test(path.basename(String(info.progressFile || '')))) return readTextUnlocks(info.progressFile, trophyIds(info.trophyFile, readContainer, info.trophyEntry || ''));
  if (!info.progressFile || !PROGRESS_NAME.test(path.basename(String(info.progressFile)))) return none;
  return readJsonUnlocks(info.progressFile, trophyIds(info.trophyFile, readContainer, info.trophyEntry || ''));
}

// A launcher port's unlock file: its first unlock decides which of the two names its runtime gives it.
function launcherProgressFile(info) {
  const dir = path.dirname(String(info.progressFile || ''));
  const found = info.progressNames.map((name) => path.join(dir, path.basename(String(name)))).find((file) => fs.existsSync(file));
  return found || String(info.progressFile || '');
}

// The runtime's unlock JSON read against the list's ids; `ids` is null when the list is unreadable.
function readJsonUnlocks(file, ids) {
  const none = { unlocked: new Map(), unstable: false };
  if (!ids || !fs.existsSync(file)) return none;
  const raw = formats.readBounded(file, MAX_PROGRESS_BYTES);
  if (!raw) {
    debug.warn(`[ps3recomp] '${file}' is not a regular file under ${MAX_PROGRESS_BYTES} bytes, ignored`);
    return none;
  }
  const text = raw.toString('utf8').replace(/^﻿/, '').trim();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { unlocked: new Map(), unstable: true };
  }
  if (!parsed || !Array.isArray(parsed.trophies)) return none;
  return { unlocked: unlockRows(parsed.trophies.map(unixRow), ids), unstable: false };
}

// A "tick" row as a "timestamp" one. A tick past 2^53 parses a few microseconds off: whole seconds stay exact.
function unixRow(row) {
  if (!row || typeof row !== 'object' || row.timestamp !== undefined || typeof row.tick !== 'number') return row;
  const timestamp = row.tick === 0 ? 0 : Math.floor((row.tick - RTC_TICK_UNIX_EPOCH) / RTC_TICKS_PER_SECOND);
  return { id: row.id, timestamp };
}

// One "<id> <unix seconds> <name>" line per unlock under '#' comment lines, as RACiT's state_load() reads it.
const INSTALLED_ROW = /^(\d{1,4})(?:[ \t]+(\d{1,12}))?(?:[ \t]|$)/;

function readInstalledUnlocks(info) {
  const name = path.basename(String(info.progressFile || ''));
  if (name !== INSTALLED_UNLOCKS && !PROGRESS_NAME.test(name)) return { unlocked: new Map(), unstable: false };
  const ids = trophyIds(path.join(info.trophyDir, 'TROP.SFM'), (file) => readInstalledContainer(path.dirname(file), /^TROP\.SFM$/i));
  return name === INSTALLED_UNLOCKS ? readTextUnlocks(info.progressFile, ids) : readJsonUnlocks(info.progressFile, ids);
}

// A text unlock file is rewritten whole and every line ends in a newline: an empty or cut file is one being written.
function readTextUnlocks(file, ids) {
  const none = { unlocked: new Map(), unstable: false };
  if (!ids || !fs.existsSync(file)) return none;
  const raw = formats.readBounded(file, MAX_PROGRESS_BYTES);
  if (!raw) {
    debug.warn(`[ps3recomp] '${file}' is not a regular file under ${MAX_PROGRESS_BYTES} bytes, ignored`);
    return none;
  }
  const text = raw.toString('utf8');
  if (!text.endsWith('\n')) return { unlocked: new Map(), unstable: true };
  const rows = text
    .split(/\r?\n/)
    .map((line) => INSTALLED_ROW.exec(line))
    .filter(Boolean)
    .map((match) => ({ id: Number(match[1]), timestamp: Number(match[2] || 0) }));
  return { unlocked: unlockRows(rows, ids), unstable: false };
}

// { text, changed } for trophies.txt without trophy `id`; a file cut short throws.
function relockInstalledUnlocks(text, id) {
  const source = String(text || '');
  if (!source.endsWith('\n')) throw new Error('not a whole trophies.txt: its last line is cut');
  const lines = source.split('\n');
  const kept = lines.filter((line) => {
    const match = INSTALLED_ROW.exec(line.replace(/\r$/, ''));
    return !(match && Number(match[1]) === id);
  });
  return kept.length === lines.length ? { text, changed: false } : { text: kept.join('\n'), changed: true };
}

// The file as sceNpTrophy.c writes it: its trophy_load() reads one "id" per line, never real JSON.
const unlocksText = (rows, key = 'timestamp') => `{\n  "trophies": [${rows.map((row) => `\n    { "id": ${row.id}, "${key}": ${row.value} }`).join(',')}\n  ]\n}\n`;
// The digits of each row's tick as written: JSON.parse rounds a tick past 2^53.
const TICK_ROW = /"id"\s*:\s*(\d+)\s*,\s*"tick"\s*:\s*(\d+)/g;

// { text, changed } for an unlock file without trophy `id`; a file that does not parse throws.
function relockUnlocks(text, id) {
  const parsed = JSON.parse(String(text || '').replace(/^﻿/, ''));
  if (!parsed || !Array.isArray(parsed.trophies)) throw new Error('not a ps3recomp unlock file: no "trophies" list');
  const kept = parsed.trophies.filter((row) => !(row && row.id === id));
  if (kept.length === parsed.trophies.length) return { text, changed: false };
  if (kept.some((row) => row && row.tick !== undefined)) {
    const ticks = new Map([...String(text).matchAll(TICK_ROW)].map((match) => [Number(match[1]), match[2]]));
    return { text: unlocksText(kept.map((row) => ({ id: row.id, value: ticks.get(row.id) || '0' })), 'tick'), changed: true };
  }
  return { text: unlocksText(kept.map((row) => ({ id: row.id, value: Number(row.timestamp) || 0 }))), changed: true };
}

function getAchievements(data) {
  let read = readUnlocks(data);
  if (read.unstable) read = readUnlocks(data);
  return [...read.unlocked].map(([id, earned_time]) => ({ id, achieved: true, earned_time }));
}

// The disc's own art (PIC1/PIC0, ICON0), the trophy set's icon when the disc has none. Like a PS4
// dump's, it only stands in for the tile until SteamGridDB's cover replaces it.
function gameArt(gameRoot, container, iconDir) {
  const art = (name) => (gameRoot && isRegularFile(path.join(gameRoot, name)) ? schema.toFileUrl(path.join(gameRoot, name)) : '');
  const background = art('PIC1.PNG') || art('PIC0.PNG');
  const icon = art('ICON0.PNG') || schema.writeIcon(path.join(iconDir, 'icon0.png'), container.icon0);
  return { header: background || icon, headerStandIn: true, background, overlay: !!background, icon };
}

async function getGameData(data, lang = 'english') {
  const info = data && typeof data === 'object' ? data : {};
  const container = info.trophyDir ? readInstalledContainer(info.trophyDir) : readContainer(info.trophyFile, info.trophyEntry || '');
  if (!container) throw new Error(`PS3 Recomp: no readable trophy list for ${info.appid} in '${info.trophyDir || info.trophyFile}'`);
  return schema.gameDataOf(info, container, lang, iconDirFor, (iconDir) => gameArt(String(info.gameRoot || ''), container, iconDir));
}

module.exports.SOURCE = SOURCE;
module.exports.TYPE = TYPE;
module.exports.detect = detect;
module.exports.discover = discover;
module.exports.scan = scan;
module.exports.readUnlocks = readUnlocks;
module.exports.getAchievements = getAchievements;
module.exports.relockUnlocks = relockUnlocks;
module.exports.relockInstalledUnlocks = relockInstalledUnlocks;
module.exports.getGameData = getGameData;
module.exports.iconDirFor = iconDirFor;
module.exports.isProgressName = (name) => {
  const base = path.basename(String(name || ''));
  return PROGRESS_NAME.test(base) || USERDATA_UNLOCKS.test(base) || base.toLowerCase() === INSTALLED_UNLOCKS;
};
// A port is listed by this source; one without its game yet is not a game for the unconfigured scan.
module.exports.isPortFolder = (dir) => hasEvidence(String(dir || ''));
module.exports._internal = { launchContract, projectInputs, gameRootFor, trophySets, gameArt };
