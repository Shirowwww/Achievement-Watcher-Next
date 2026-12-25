'use strict';

/*
  Where the PC runtimes of Grand Theft Auto VI are installed, and where the games they run keep their
  data: AmericasLauncher's runners (its config.json and launch-options.json), VODKA's own launcher and
  installer, and the default folders of LARP and its forks. Read only.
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
// Data folders outside the runtime's own, under LOCALAPPDATA and APPDATA.
const LOCAL_DATA = ['larp/data', 'bogdy/data', 'JustCity/data', 'vodka/data', 'victory'];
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
const DATA_VARIABLES = ['LARP_DATA_DIR', 'KOVAK_DATA_DIR', 'DARNER_DATA_DIR', 'VICTORY_DATA_DIR', 'BOGDY_DATA_DIR', 'JAXE_DATA_DIR'];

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
// The runtimes' program names, in the order one is chosen when a folder holds several.
const PROGRAMS = ['larp.exe', 'vodka.exe', 'tequila.exe', 'darner.exe', 'victory-amd.exe', 'victory.exe', 'minixs.exe', 'kovak.exe', 'foxhound.exe'];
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

// A variable set in the [overrides] of an lmb.toml, '' when it has none.
function lmbOverride(dir, name) {
  const text = fsProbe.readStrictText(path.join(dir, LMB_CONFIG), MAX_JSON_BYTES) || '';
  const section = /^\[overrides\][ \t]*(?:#.*)?$([\s\S]*?)(?=^\[|$(?![\s\S]))/m.exec(text);
  const value = section && new RegExp(String.raw`^[ \t]*${name}[ \t]*=[ \t]*(?:'([^'\r\n]*)'|("(?:[^"\\\r\n]|\\.)*"))`, 'm').exec(section[1]);
  if (!value) return '';
  try {
    return value[2] ? JSON.parse(value[2]) : value[1];
  } catch {
    return '';
  }
}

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

// The runtime programs launchers recorded on `host`, the selected runner's first.
function programsOn(host) {
  return recordedRoots(host)
    .map(({ dir }) => programIn(dir, { recorded: true }) || programIn(path.join(dir, 'bin'), { recorded: true }))
    .filter(Boolean);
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
  const defaults = [...LOCAL_DATA.map((folder) => under(host, 'LOCALAPPDATA', folder)), ...LAUNCHER_APPS.map((app) => under(host, 'APPDATA', `${app}/data`))];
  const homes = roots.flatMap(({ dir }) => (path.basename(dir).toLowerCase() === 'bin' ? [dir, path.dirname(dir)] : [dir]));
  const own = homes.flatMap((dir) => [...movedData(host, dir), path.join(dir, 'data')]);
  const known = [...moved, ...chosen, ...own, ...defaults].filter((dir) => dir && path.isAbsolute(dir));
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

module.exports = { PROGRAMS, NOT_RUNTIME, GAME_EXE, readJson, isRuntimeFolder, programIn, programsOn, recordedRoots, dataDirs, movedData, addedMods, gameFolder, selectedFolder };
