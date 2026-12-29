'use strict';

/*
  Where the PC runtimes of Grand Theft Auto VI are installed, and where the games they run keep their
  data: AmericasLauncher's runners (its config.json and launch-options.json), XSEmu's, VODKA's own
  launcher and installer, and the default folders of LARP and its forks. Read only.
  Synchronous and dependency-free: the Watchdog loads this file through meritline.js.
*/

const fs = require('fs');
const path = require('path');
const fsProbe = require(path.join(__dirname, '..', 'util', 'fsProbe.js'));
const { hostPath, pathKey } = require(path.join(__dirname, '..', 'util', 'winHosts.js'));
const { xdgAppDirs } = require(path.join(__dirname, '..', 'util', 'xdgAppDirs.js'));

const LAUNCHER_DIR = 'AmericasLauncher';
const MAX_JSON_BYTES = 1024 * 1024;
const MAX_SCRIPT_BYTES = 64 * 1024;
// How many runner folders are read under the launcher's sources or releases.
const MAX_RUNNERS = 64;
/*
  AmericasLauncher's runners with a folder of their own: the config fields naming it, first set wins,
  then its default under LOCALAPPDATA. The others live in sources\<id> or releases\<id>.
*/
const RUNNERS = {
  'cnf:community': [['CnfCommunityFolder'], 'CNF-Larp-Community'],
  cnf: [['CnfFolder'], 'CNF-Larp'],
  'cnf:official': [['CnfFolder'], 'CNF-Larp'],
  'cnf:amd': [['CnfAmdFolder'], 'CNF-Larp-AMD'],
  'cnf:gimzzy': [[], 'gimzzylarp'],
  revictory: [['ReVIctoryFolder'], 'victory'],
  vodka: [['VodkaInstallDir'], 'vodka'],
  lmb: [[], 'larp-more-better'],
  minixs: [['MiniXsLinkedDir'], 'minixs'],
  'victory-bogdy': [[], 'VIctoryBogdy'],
  darner: [['DarnerFolder'], ''],
  foxhound: [['FoxHoundFolder'], `${LAUNCHER_DIR}/foxhound`],
};
// Folders a runtime uses with no launcher to name them.
const DEFAULT_ROOTS = ['revictory', 'JustCity'];
// Data folders outside the runtime's own, under LOCALAPPDATA, then under APPDATA.
const LOCAL_DATA = ['larp/data', 'bogdy/data', 'JustCity/data', 'vodka/data', 'victory', 'clancy/data', 'jaxe/data', 'darner/data'];
const ROAMING_DATA = ['GimzzyLarp/data'];
// XSEmu's launcher keeps each runner in a folder of its own (launcher/src/core/Paths.cpp), its data included.
const XSEMU_RUNNERS = 'XSEmu/runners';
// Its QSettings file, where runners/folder names another folder for the runners installed from then on.
const XSEMU_SETTINGS = 'XSEmu/XSEmuLauncher/settings.ini';
// VODKA's launcher and those made from it, by their folder under APPDATA: each names its runtime and data folder.
const LAUNCHER_APPS = ['app.vglalala.vodka-rdna', 'app.kovak', 'app.skuza.vodka', 'app.tequila.launcher'];
const VODKA_APP = 'app.skuza.vodka';
const LAUNCHER_CONFIG = 'launcher-config.json';
// Larp More Better keeps every setting beside its launcher, one folder above the runtime.
const LMB_CONFIG = 'lmb.toml';
// VODKA's installer (scripts/vodka-setup.nsi): its uninstall key, else its default folder.
const VODKA_KEY = 'Software/Microsoft/Windows/CurrentVersion/Uninstall/VODKA';
const VODKA_DIR = 'VODKA';
// A folder of mods a runtime loads before the one beside its program.
const MODS_VARIABLE = 'LARP_MODS_DIR';
const DATA_VARIABLES = ['LARP_DATA_DIR', 'KOVAK_DATA_DIR', 'DARNER_DATA_DIR', 'VICTORY_DATA_DIR', 'BOGDY_DATA_DIR', 'JAXE_DATA_DIR', 'CLANCY_DATA_DIR', 'LEONIDA_DATA_DIR'];

/*
  A LARP-family runtime needs its compiled replacement shaders, one "<16 hex>.<stage>.dxil" each:
  beside its program, or in target when it was built from source (VODKA's apps/larp/build.rs).
*/
const SHADER_DIR = 'shader-replace';
const SHADER_FILE = /^[0-9a-f]{16}\.(?:compute|pixel|vertex|mesh)\.dxil$/i;
const BUILD_DIR = 'release';
// The game's own program in a dump of its Xbox Series build: a runtime loads it, Windows cannot.
const GAME_EXE = 'game_scarlett_master.exe';
// The other programs a runtime folder ships, which nothing in the folder tells apart from the runtime.
const NOT_RUNTIME = /launcher|setup|unins|^game_scarlett_master\.exe$/i;
// The runtimes' program names, in the order one is chosen when a folder holds several: VODKA Continued is unpacked over VODKA.
const PROGRAMS = ['larp.exe', 'vodka-continued.exe', 'vodka.exe', 'tequila.exe', 'darner.exe', 'victory-amd.exe', 'victory.exe', 'minixs.exe', 'kovak.exe', 'foxhound.exe', 'clancy.exe', 'jaxe.exe', 'clancy-game.exe', 'vodka-native.exe'];
// The programs that run the game from the native folder beside bin, or beside the runtime; other tools sit there too.
const NATIVE_DIR = 'native';
const NATIVE_PROGRAMS = new Set(['clancy-game.exe', 'vodka-native.exe']);
// Clancy's launcher starts its native engine by default; VODKA Continued's only when the player picks it.
const NATIVE_FIRST = 'clancy-game.exe';
// larp.exe also names unrelated programs: it always needs its shaders, the others only a folder a launcher recorded.
const SHADERS_REQUIRED = 'larp.exe';

function readJson(file) {
  const text = fsProbe.readStrictText(file, MAX_JSON_BYTES);
  try {
    const value = text === null ? null : JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

const objectOr = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});
const unquoted = (value) => (typeof value === 'string' ? value.trim().replace(/^"|"$/g, '').trim() : '');

// A path a launcher saved, on this machine; '' for none or one holding a variable to expand.
function localOn(host, value) {
  const text = unquoted(value);
  if (!text || /[%$]/.test(text)) return '';
  if (host.kind === 'linux' && /^~(?=\/|$)/.test(text)) return path.join(host.env.USERPROFILE, text.slice(1));
  return /^[a-zA-Z]:[\\/]/.test(text) && process.platform !== 'win32' ? host.localPath(text) || '' : text;
}

const under = (host, variable, folder) => (folder ? hostPath(host, variable, ...folder.split('/')) || '' : '');

// AmericasLauncher's settings on `host`, or null: { home, config, options }.
function launcherOf(host) {
  const home = hostPath(host, 'LOCALAPPDATA', LAUNCHER_DIR);
  const config = home && readJson(path.join(home, 'config.json'));
  return config ? { home, config, options: objectOr(readJson(path.join(home, 'launch-options.json'))) } : null;
}

const selectedRunner = (config) => (unquoted(config.OneClickRunnerId) || unquoted(config.SelectedRunnerId)).toLowerCase();

// The paths a launcher made from VODKA's saved in `dir`: its folder under APPDATA, or its own when portable.
const launcherPaths = (dir) => objectOr(objectOr(dir && readJson(path.join(dir, LAUNCHER_CONFIG))).paths);

// Those of each such launcher on `host`: [{ id, paths }]. VODKA's Linux build keeps its own in the XDG config folder.
const appSettings = (host) => [
  ...LAUNCHER_APPS.map((app) => ({ id: app === VODKA_APP ? 'vodka' : '', paths: launcherPaths(under(host, 'APPDATA', app)) })),
  ...(host.kind === 'linux' ? xdgAppDirs('vodka') : []).map((dir) => ({ id: 'vodka', paths: launcherPaths(dir) })),
];

// The strings a TOML file gives `name` in each table `inTable` accepts, in the file's order.
function tomlStrings(file, inTable, name) {
  const assigned = new RegExp(String.raw`^[ \t]*${name}[ \t]*=[ \t]*(?:'([^']*)'|("(?:[^"\\]|\\.)*"))`);
  const values = [];
  let table = '';
  for (const line of (fsProbe.readStrictText(file, MAX_JSON_BYTES) || '').split(/\r?\n/)) {
    if (/^[ \t]*\[/.test(line)) table = (/^[ \t]*\[([^[\]]+)\][ \t]*(?:#.*)?$/.exec(line) || ['', ''])[1].trim();
    const value = inTable(table) ? assigned.exec(line) : null;
    if (!value) continue;
    try {
      values.push(value[2] ? JSON.parse(value[2]) : value[1]);
    } catch {
      /* an escape JSON does not know: no usable path */
    }
  }
  return values;
}

// A variable set in the [overrides] of an lmb.toml, '' when it has none.
const lmbOverride = (dir, name) => tomlStrings(path.join(dir, LMB_CONFIG), (table) => table === 'overrides', name)[0] || '';

// The folders the settings beside a runtime in `dir` choose: a portable launcher's, Larp More Better's.
const besideSettings = (host, dir, field, variable) =>
  [launcherPaths(dir)[field], lmbOverride(dir, variable)]
    .map((value) => localOn(host, value))
    .filter(Boolean)
    .map((value) => path.resolve(dir, value));

const movedData = (host, dir) => besideSettings(host, dir, 'dataDir', 'LARP_DATA_DIR');

// A runner's environment in launch-options.json: runners.<id>.env, or <id>.Env before AmericasLauncher 1.9.
function runnerEnv(options, id) {
  const saved = objectOr(objectOr(options.runners)[id] || options[id]);
  const env = objectOr(saved.env || saved.Env);
  return Object.fromEntries(Object.entries(env).map(([name, value]) => [name.toUpperCase(), value]));
}

// The folder a named runner is kept in, '' when AW does not know it.
function namedRoot(host, config, id) {
  if (!Object.hasOwn(RUNNERS, id)) return '';
  const [fields, folder] = RUNNERS[id];
  if (id === 'minixs' && !config.MiniXsLinkedDir && localOn(host, config.MiniXsFolder)) return path.join(localOn(host, config.MiniXsFolder), folder);
  return fields.map((field) => localOn(host, config[field])).find(Boolean) || under(host, 'LOCALAPPDATA', folder);
}

// [id, folder] of each runner the launcher built (sources\<id>\target\release) or downloaded (releases\<id>).
function builtRunners(host, { home, config }) {
  const root = localOn(host, config.CustomRunnersDir) || home;
  const named = (kind, ...inner) =>
    fsProbe
      .readDirectory(path.join(root, kind))
      .filter((entry) => entry.isDirectory())
      .slice(0, MAX_RUNNERS)
      .map((entry) => [entry.name.toLowerCase(), path.join(root, kind, entry.name, ...inner)]);
  return [...named('releases'), ...named('sources', 'target', BUILD_DIR)];
}

// [id, folder] of the copies the player already had: LinkedRunners names a program, PlayerRunnerFolders a folder.
function linkedRunners(host, config) {
  const linked = Object.entries(objectOr(config.LinkedRunners))
    .map(([id, exe]) => [id.toLowerCase(), localOn(host, exe)])
    .filter(([, exe]) => exe)
    .map(([id, exe]) => [id, path.dirname(exe)]);
  const folders = Array.isArray(config.PlayerRunnerFolders) ? config.PlayerRunnerFolders : [];
  return [...linked, ...folders.map((folder) => ['', localOn(host, folder)])];
}

// The runners folder chosen in XSEmu's settings, '' for the default. Qt quotes a value holding , ; or =.
function xsemuFolder(host) {
  const text = fsProbe.readStrictText(under(host, 'LOCALAPPDATA', XSEMU_SETTINGS), MAX_JSON_BYTES) || '';
  const [, section = ''] = /^\[runners\]\r?$([^]*?)(?=^\[|$(?![^]))/m.exec(text) || [];
  const [, value = ''] = /^folder=(.*?)\r?$/m.exec(section) || [];
  return localOn(host, unquoted(value).replace(/\\([\\"])/g, '$1'));
}

/*
  XSEmu's runners: [{ id, dir, data }], from the runner.json of each. The program sits in app, or in bin
  when built from source; adopted.json names the folders of a copy the player already had.
*/
function xsemuRunners(host) {
  const folders = [xsemuFolder(host), under(host, 'LOCALAPPDATA', XSEMU_RUNNERS)]
    .filter((root) => root && path.isAbsolute(root))
    .flatMap((root) => fsProbe.readDirectory(root).filter((entry) => entry.isDirectory()).slice(0, MAX_RUNNERS).map((entry) => path.join(root, entry.name)));
  return folders.flatMap((home) => {
    const executable = unquoted(objectOr(readJson(path.join(home, 'runner.json'))).executable).replace(/\\/g, '/');
    if (!executable) return [];
    const adopted = objectOr(readJson(path.join(home, 'adopted.json')));
    const programs = [localOn(host, adopted.program), path.join(home, 'app'), path.join(home, 'bin')].filter(Boolean).map((dir) => path.join(dir, executable));
    return [{ id: path.basename(home).toLowerCase(), dir: path.dirname(programs.find(fsProbe.isFile) || programs[0]), data: path.join(localOn(host, adopted.home) || home, 'data') }];
  });
}

/*
  The runtime folders launchers record on a host, the runner the launcher has selected first:
  [{ id, dir }]. A folder listed here may not exist, or hold no runtime.
*/
function recordedRoots(host) {
  const launcher = launcherOf(host);
  const config = launcher ? launcher.config : {};
  const selected = selectedRunner(config);
  const vodkaKey = host.regValue && host.regValue('HKCU', VODKA_KEY, 'InstallLocation');
  const apps = appSettings(host);
  const pairs = [
    ...(launcher ? [...linkedRunners(host, config), ...builtRunners(host, launcher)] : []),
    ...(config.VodkaInstallDir ? [] : [['vodka', under(host, 'LOCALAPPDATA', VODKA_DIR)]]),
    ...Object.keys(RUNNERS).map((id) => [id, namedRoot(host, config, id)]),
    ['vodka', localOn(host, vodkaKey)],
    ...apps.map(({ id, paths }) => [id, path.dirname(localOn(host, paths.larpExe) || '.')]),
    ...apps.map(({ id, paths }) => [id, localOn(host, paths.gameDir)]),
    ...xsemuRunners(host).map(({ id, dir }) => [id, dir]),
    ...DEFAULT_ROOTS.map((folder) => ['', under(host, 'LOCALAPPDATA', folder)]),
  ].filter(([, dir]) => dir && path.isAbsolute(dir));
  const first = pairs.filter(([id]) => selected && id === selected);
  const seen = new Set();
  return [...first, ...pairs]
    .map(([id, dir]) => ({ id, dir: path.normalize(dir) }))
    .filter(({ dir }) => {
      const key = process.platform === 'win32' ? dir.toLowerCase() : dir;
      return seen.has(key) ? false : Boolean(seen.add(key));
    });
}

// Whether `dir` holds a LARP-family runtime's replacement shaders.
function holdsShaders(dir) {
  const shaders = path.join(String(dir || ''), SHADER_DIR);
  return fsProbe.isDirectory(shaders) && fsProbe.readDirectory(shaders).some((entry) => entry.isFile() && SHADER_FILE.test(entry.name));
}

const isRuntimeFolder = (dir) => holdsShaders(dir) || (path.basename(String(dir || '')).toLowerCase() === BUILD_DIR && holdsShaders(path.dirname(dir)));

// The runtime's program in `dir`, a folder a launcher recorded when `recorded`; '' when none can be told.
function programIn(dir, { recorded = false } = {}) {
  const shaders = isRuntimeFolder(dir);
  if (!shaders && !recorded) return '';
  const programs = fsProbe
    .readDirectory(dir)
    .filter((entry) => entry.isFile() && /\.exe$/i.test(entry.name) && !NOT_RUNTIME.test(entry.name))
    .map((entry) => entry.name)
    .sort();
  const known = PROGRAMS.map((name) => programs.find((program) => program.toLowerCase() === name)).find(Boolean) || '';
  const chosen = shaders ? known || (programs.length === 1 ? programs[0] : '') : known.toLowerCase() === SHADERS_REQUIRED ? '' : known;
  return chosen ? path.join(dir, chosen) : '';
}

// The programs of the runtime in `dir`, its package or the bin inside, the one to start first.
function programsOf(dir) {
  const root = path.basename(dir).toLowerCase() === 'bin' ? path.dirname(dir) : dir;
  const own = programIn(dir, { recorded: true }) || programIn(path.join(dir, 'bin'), { recorded: true });
  const found = programIn(path.join(root, NATIVE_DIR), { recorded: true });
  const name = path.basename(found).toLowerCase();
  const native = NATIVE_PROGRAMS.has(name) ? found : '';
  return (name === NATIVE_FIRST ? [native, own] : [own, native]).filter(Boolean);
}

// The folders of a runtime's program: its own, and the package's when it sits in bin or native.
function packageDirs(file) {
  const dir = path.dirname(file);
  const root = path.dirname(dir);
  const inside = path.basename(dir).toLowerCase();
  if (inside === NATIVE_DIR && NATIVE_PROGRAMS.has(path.basename(file).toLowerCase())) return [dir, root, path.join(root, 'bin')];
  return inside === 'bin' ? [dir, root] : [dir];
}

// The runtime programs launchers recorded on `host`, the selected runner's first.
function programsOn(host) {
  return recordedRoots(host).flatMap(({ dir }) => programsOf(dir));
}

/*
  The data folders of the runtimes on `host` (each holds <title id>\saves), only those whose own
  folder exists, or all of them with `missing`: what launch options name, then each runtime's data, then
  the defaults.
*/
function dataDirs(host, { missing = false } = {}) {
  const launcher = launcherOf(host);
  const roots = recordedRoots(host).filter(({ dir }) => fsProbe.isDirectory(dir));
  const moved = launcher
    ? [...new Set([...roots.map(({ id }) => id), ...Object.keys(objectOr(launcher.options.runners)), ...Object.keys(launcher.options)])].flatMap((id) => {
        const env = runnerEnv(launcher.options, id.toLowerCase());
        const root = roots.find((entry) => entry.id === id.toLowerCase());
        const values = DATA_VARIABLES.map((name) => localOn(host, env[name])).filter(Boolean);
        return values.filter((value) => root || path.isAbsolute(value)).map((value) => (root ? path.resolve(root.dir, value) : value));
      })
    : [];
  const chosen = [...appSettings(host).map(({ paths }) => localOn(host, paths.dataDir)), launcher && localOn(host, launcher.config.VodkaRoot) ? path.join(localOn(host, launcher.config.VodkaRoot), 'data') : ''];
  const defaults = [...LOCAL_DATA.map((folder) => under(host, 'LOCALAPPDATA', folder)), ...[...LAUNCHER_APPS.map((app) => `${app}/data`), ...ROAMING_DATA].map((folder) => under(host, 'APPDATA', folder))];
  const homes = roots.flatMap(({ dir }) => (['bin', NATIVE_DIR].includes(path.basename(dir).toLowerCase()) ? [dir, path.dirname(dir)] : [dir]));
  const own = homes.flatMap((dir) => [...movedData(host, dir), path.join(dir, 'data')]);
  const known = [...moved, ...chosen, ...xsemuRunners(host).map(({ data }) => data), ...own, ...defaults].filter((dir) => dir && path.isAbsolute(dir));
  return [...new Set(known)].filter((dir) => missing || fsProbe.isDirectory(dir) || fsProbe.isDirectory(path.dirname(dir)));
}

// The game folder AmericasLauncher starts, which holds the game's own files and no runtime; '' when unset or gone.
function gameFolder(host) {
  const launcher = launcherOf(host);
  const dir = launcher ? localOn(host, launcher.config.GameFolder) : '';
  return dir && path.isAbsolute(dir) && fs.existsSync(dir) ? dir : '';
}

// The folder a launch option names, from the runner's own when relative or written on {sourceDir}; '' for none.
function optionFolder(host, root, value) {
  const text = unquoted(value);
  const [source] = /^\{sourceDir\}(?=[\\/]|$)/i.exec(text) || [];
  if (source) return path.join(root.dir.replace(/[\\/]target[\\/]release$/i, ''), ...text.slice(source.length).split(/[\\/]+/).filter(Boolean));
  const local = localOn(host, text);
  return local ? path.resolve(root.dir, local) : '';
}

/*
  The folder AmericasLauncher gives the runner in `root` through the variable `name`: its launch
  options, overridden by the last literal assignment in the runner's bin/launch.ps1. '' when it names none.
*/
function runnerFolder(host, launcher, root, name, warn) {
  const script = fsProbe.readStrictText(path.join(root.dir, 'bin', 'launch.ps1'), MAX_SCRIPT_BYTES) || '';
  const assigned = new RegExp(`^\\s*\\$env:${name}\\s*=\\s*(.*)$`, 'i');
  const line = script.split(/\r?\n/).findLast((text) => assigned.test(text));
  const expression = line ? assigned.exec(line)[1].trim() : '';
  const literal = /^(['"])([^'"$`]+)\1$/.exec(expression);
  // $here is the folder of launch.ps1 itself.
  const joined = /^Join-Path\s+\$here\s+(['"])([^'"$`]+)\1$/i.exec(expression);
  const named = literal ? localOn(host, literal[2]) : '';
  if (named) return path.resolve(root.dir, named);
  if (joined) return path.join(root.dir, 'bin', joined[2]);
  if (line) warn(`'${root.dir}' sets ${name} with a value that cannot be read`);
  return optionFolder(host, root, runnerEnv(launcher.options, root.id)[name]);
}

// The same for the runner AmericasLauncher has selected.
function selectedFolder(host, name, warn = () => {}) {
  const launcher = launcherOf(host);
  const id = launcher ? selectedRunner(launcher.config) : '';
  const root = id ? recordedRoots(host).find((entry) => entry.id === id) : null;
  return root ? runnerFolder(host, launcher, root, name, warn) : '';
}

/*
  The mods folders settings add for the runtimes in the folders `dirs`: the one chosen in a launcher made
  from VODKA's, or LARP_MODS_DIR in AmericasLauncher's launch options and Larp More Better's settings.
*/
function addedMods(host, dirs) {
  const keys = new Set(dirs.map((dir) => pathKey(dir)));
  if (keys.size === 0) return [];
  const launcher = launcherOf(host);
  const roots = launcher ? recordedRoots(host).filter(({ id, dir }) => id && keys.has(pathKey(dir))) : [];
  const apps = appSettings(host).filter(({ paths }) => localOn(host, paths.larpExe) && keys.has(pathKey(path.dirname(localOn(host, paths.larpExe)))));
  return [
    ...roots.map((root) => runnerFolder(host, launcher, root, MODS_VARIABLE, () => {})),
    ...apps.map(({ paths }) => localOn(host, paths.modsDir)),
    ...dirs.flatMap((dir) => besideSettings(host, dir, 'modsDir', MODS_VARIABLE)),
  ].filter((dir) => dir && path.isAbsolute(dir));
}

module.exports = { PROGRAMS, NOT_RUNTIME, GAME_EXE, readJson, localOn, tomlStrings, isRuntimeFolder, programIn, programsOf, packageDirs, programsOn, recordedRoots, dataDirs, movedData, addedMods, gameFolder, selectedFolder };
