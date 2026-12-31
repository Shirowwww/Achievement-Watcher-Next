'use strict';

/*
  RecompLauncher (elripalda/RecompLauncher) installs fan-made console ports, each in a folder of its
  own with the recomplauncher.json its developer ships. This is the one place that knows its layout,
  for every console: where it keeps its list of installs, which folders those are, and which program
  a manifest says runs the game. The per-console readers (PS3, PS4, PS5, Xbox 360) read the
  achievements; the playtime seed takes the program from here. Synchronous and dependency-free past
  node, so the Watchdog can load it through sharedAppModule.

  Layout, from the launcher's docs/FAQ.md and src-tauri/src/library.rs:
  - its data folder holds library.json: { installed: { <id>: { path, name, game, exe, files, ... } }, settings: { library_dir, library_dirs } },
    `game` set only for a folder the player added, and cache/pc-catalog.json, the store's list: { apps: [{ id, game }],
    titles: [{ name, pc: [<id>] }], apps_min: [{ apps }] } (catalog.rs list_file), which names the game every listed port recreates
  - exe is relative to the install and may be null; many releases ship no recomplauncher.json at all
  - games default to C:\Recomp Library (~/Games/Recomp Library on Linux), one folder per game
  - the manifest's start.program lists programs inside the release, tried in order
  - a port that builds its game from the player's dump (AstroHybrid) starts a launcher program and
    lists the built game in prepare.done: the process that plays is that one.
*/

const fs = require('fs');
const path = require('path');
const { listHosts, hostPath } = require(path.join(__dirname, 'winHosts.js'));

const APP_ID = 'com.recomplauncher.app';
const FLATPAK_ID = 'com.recomplauncher.RecompLauncher';
const LIBRARY_FILE = 'library.json';
const MANIFEST = 'recomplauncher.json';
const DATA_DIR = 'recompdata';
const MAX_JSON_BYTES = 8 * 1024 * 1024;
// library.json lists every file of every install: six ports already weigh 1.5 MB.
const MAX_LIBRARY_BYTES = 64 * 1024 * 1024;
const CATALOG_FILE = path.join('cache', 'pc-catalog.json');
// The store's list of nearly 3000 ports weighed 15 MB in December 2026.
const MAX_CATALOG_BYTES = 96 * 1024 * 1024;
const MAX_INSTALLS = 2000;

function readJson(file, maxBytes = MAX_JSON_BYTES) {
  try {
    if (fs.statSync(file).size > maxBytes) return null;
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

const isFile = (file) => {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
};

const isFolder = (dir) => {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
};

const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);

// Explicit hosts, or the machine's own (one on Windows, read as before; XDG plus every Wine prefix on Linux).
const hostsOf = ({ hosts, platform, env, home } = {}) => hosts || (platform || env || home ? listHosts({ platform, env, home }) : listHosts());

const unique = (folders) => [...new Set(folders.filter(Boolean))];

// The folders its library.json can be in, the launcher's data folder on each host.
function dataFolders(where = {}, keep = () => true) {
  const folders = [];
  for (const host of hostsOf(where).filter(keep)) {
    folders.push(hostPath(host, 'APPDATA', APP_ID));
    if (host.kind === 'linux') folders.push(path.join(host.env.USERPROFILE, '.var', 'app', FLATPAK_ID, 'data', APP_ID));
  }
  return unique(folders);
}

// The machine's own folders, worth watching before the launcher creates them; one per Wine prefix
// would cost a watch per prefix for a launcher almost never run there.
const waitedDataFolders = (where = {}) => dataFolders(where, (host) => ['native', 'linux', 'env'].includes(host.kind));

// Where the launcher puts games unless told otherwise, on each host.
function defaultLibrary(where = {}) {
  const env = where.env || process.env;
  const folders = hostsOf(where).map((host) => {
    if (host.kind === 'native') return `${env.SystemDrive || 'C:'}\\Recomp Library`;
    if (host.kind === 'linux') return path.join(host.env.USERPROFILE, 'Games', 'Recomp Library');
    return host.kind === 'env' ? null : host.localPath('C:\\Recomp Library');
  });
  return unique(folders);
}

const asText = (value) => (typeof value === 'string' && value.trim() ? value.trim() : '');

// What AW uses of one library.json: its library folders and, per install, where it is, its name and program.
function slimLibrary(parsed) {
  const settings = isObject(parsed.settings) ? parsed.settings : {};
  const libraryDirs = [settings.library_dir, ...(Array.isArray(settings.library_dirs) ? settings.library_dirs : [])].map(asText).filter(Boolean);
  const installed = {};
  for (const [id, game] of Object.entries(isObject(parsed.installed) ? parsed.installed : {}).slice(0, MAX_INSTALLS)) {
    if (isObject(game) && asText(game.path)) installed[id] = { id, path: asText(game.path), name: asText(game.name), game: asText(game.game), exe: asText(game.exe) };
  }
  return { libraryDirs, installed };
}

// id -> { game, origin } from the store's list: the game a port recreates and its console's code, its own or its title's.
function slimCatalog(parsed) {
  const games = new Map();
  const list = (value) => (Array.isArray(value) ? value : []);
  // apps_min holds more listings, in groups: [{ min, apps: [...] }].
  const apps = [...list(parsed.apps), ...list(parsed.apps_min).flatMap((group) => (isObject(group) ? list(group.apps) : []))];
  for (const app of apps) {
    if (!isObject(app) || !asText(app.id)) continue;
    const known = games.get(asText(app.id)) || { game: '', origin: '' };
    games.set(asText(app.id), { game: asText(app.game) || known.game, origin: asText(app.origin) || known.origin });
  }
  for (const title of Array.isArray(parsed.titles) ? parsed.titles : []) {
    if (!isObject(title) || !asText(title.name) || !Array.isArray(title.pc)) continue;
    for (const id of title.pc.map(asText).filter(Boolean)) {
      const own = games.get(id) || { game: '', origin: '' };
      games.set(id, { game: own.game || asText(title.name), origin: own.origin || asText(title.origin) });
    }
  }
  return games;
}

// Parsed again only when the file changes: the playtime seed asks once per game of every scan.
const parsedFiles = new Map();

function readSlim(file, maxBytes, slim) {
  let stamp;
  try {
    const stat = fs.statSync(file);
    stamp = `${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`;
  } catch {
    parsedFiles.delete(file);
    return null;
  }
  const cached = parsedFiles.get(file);
  if (cached && cached.stamp === stamp) return cached.value;
  const parsed = readJson(file, maxBytes);
  const value = parsed ? slim(parsed) : null;
  parsedFiles.set(file, { stamp, value });
  return value;
}

const libraryIn = (folder) => readSlim(path.join(folder, LIBRARY_FILE), MAX_LIBRARY_BYTES, slimLibrary);

const folderKey = (dir, platform = process.platform) => (platform === 'win32' ? path.resolve(dir).toLowerCase() : path.resolve(dir));

// A game folder holds its manifest at the top.
const isInstall = (dir) => isFile(path.join(dir, MANIFEST));

function foldersOf(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => path.join(dir, entry.name));
  } catch {
    return [];
  }
}

/*
  Every game folder RecompLauncher installed: the ones its library.json records, manifest or not,
  and those with a manifest in its library folders that a lost or old record misses.
*/
function installFolders(where = {}) {
  const found = new Set();
  const libraryDirs = new Set(defaultLibrary(where));
  for (const folder of dataFolders(where)) {
    const library = libraryIn(folder);
    if (!library) continue;
    for (const dir of library.libraryDirs) libraryDirs.add(dir);
    for (const game of Object.values(library.installed)) if (isFolder(game.path)) found.add(path.resolve(game.path));
  }
  for (const library of libraryDirs) for (const dir of foldersOf(library)) if (isInstall(dir)) found.add(path.resolve(dir));
  return [...found];
}

// { <id>: { id, path, name, exe } } of one data folder's library.json, {} when it has none.
function installedIn(folder) {
  const library = libraryIn(folder);
  return library ? library.installed : {};
}

const catalogEntry = (folder, id) => {
  const catalog = readSlim(path.join(folder, CATALOG_FILE), MAX_CATALOG_BYTES, slimCatalog);
  return (catalog && catalog.get(id)) || { game: '', origin: '' };
};

// The code the store gives the ported console ('switch', 'n64'...), '' when it does not list the port.
const portedOrigin = (folder, id) => (folder && asText(id) ? catalogEntry(folder, asText(id)).origin : '');

/*
  The game a port of one data folder recreates ("Grand Theft Auto VI" for the VODKA runtime): its
  library.json record's own, else the store's list the launcher keeps; '' when neither names one.
*/
function portedGame(folder, id) {
  const key = asText(id);
  if (!folder || !key) return '';
  const installed = installedIn(folder);
  const own = Object.hasOwn(installed, key) ? installed[key].game : '';
  if (own) return own;
  return catalogEntry(folder, key).game;
}

// The install that is `dir` or holds it, with the data folder that records it; null when there is none.
function installAt(dir, where = {}) {
  if (!asText(dir)) return null;
  const key = folderKey(dir, where.platform);
  for (const folder of dataFolders(where)) {
    const game = Object.values(installedIn(folder)).find((entry) => `${key}${path.sep}`.startsWith(folderKey(entry.path, where.platform) + path.sep));
    if (game) return { folder, id: game.id };
  }
  return null;
}

// The game recreated by the install that is `dir` or holds it, '' when the launcher names none.
function portedGameAt(dir, where = {}) {
  const install = installAt(dir, where);
  return install ? portedGame(install.folder, install.id) : '';
}

// The library.json record of the install in `root`, null when the launcher records none there.
function recordAt(root, where = {}) {
  const key = folderKey(root, where.platform);
  for (const folder of dataFolders(where)) {
    const library = libraryIn(folder);
    const game = library && Object.values(library.installed).find((entry) => folderKey(entry.path, where.platform) === key);
    if (game) return game;
  }
  return null;
}

function manifestOf(root) {
  return readJson(path.join(root, MANIFEST));
}

const programList = (value) => (Array.isArray(value) ? value : [value]).filter((name) => typeof name === 'string' && name.trim()).map((name) => name.trim());

// A path of the manifest inside the game's folder, tokens filled in; '' when it leaves the folder or needs another token.
function insideInstall(root, value) {
  const data = fs.existsSync(path.join(root, DATA_DIR)) ? path.join(root, DATA_DIR) : root;
  const filled = String(value).replace(/\{install\}/g, root).replace(/\{data\}/g, data);
  if (/\{[^}]*\}/.test(filled)) return '';
  const full = path.resolve(root, filled.replace(/[\\/]/g, path.sep));
  const relative = path.relative(path.resolve(root), full);
  return relative && !relative.startsWith('..') && !path.isAbsolute(relative) ? full : '';
}

/*
  The program whose process is the game, or '' when none is there: the manifest's first (the built
  game of prepare.done when the start program only launches it, else the first start program), since
  the exe library.json records can be a builder (HeyListen records HeyListenBuilder.exe).
*/
function gameProgram(root, where = {}) {
  return manifestProgram(root) || recordedProgram(root, where);
}

function recordedProgram(root, where) {
  const game = recordAt(root, where);
  const exe = game && game.exe ? insideInstall(root, game.exe) : '';
  return exe && isFile(exe) ? exe : '';
}

function manifestProgram(root) {
  const manifest = manifestOf(root);
  if (!manifest) return '';
  const starts = programList(manifest.start && manifest.start.program).map((name) => insideInstall(root, name)).filter(Boolean);
  const startKeys = new Set(starts.map((file) => file.toLowerCase()));
  const done = programList(manifest.prepare && manifest.prepare.done).filter((name) => /\.exe$/i.test(name)).map((name) => insideInstall(root, name));
  const built = done.find((file) => file && !startKeys.has(file.toLowerCase()) && isFile(file));
  return built || starts.find(isFile) || '';
}

// Dump formats only one console uses: a port built from the player's own copy names its console by them.
const CONSOLE_BY_DUMP = {
  nsp: 'Nintendo Switch', nsz: 'Nintendo Switch', xci: 'Nintendo Switch', xcz: 'Nintendo Switch',
  wud: 'Wii U', wux: 'Wii U', wua: 'Wii U', rpx: 'Wii U',
  gcm: 'GameCube',
  wbfs: 'Wii',
  z64: 'Nintendo 64', n64: 'Nintendo 64', v64: 'Nintendo 64',
  sfc: 'SNES/Super Famicom', smc: 'SNES/Super Famicom',
  gba: 'Game Boy Advance', gb: 'Game Boy', gbc: 'Game Boy',
  nds: 'Nintendo DS', '3ds': 'Nintendo 3DS', cia: 'Nintendo 3DS',
  xex: 'Xbox 360',
  gdi: 'Dreamcast', cdi: 'Dreamcast',
};

/*
  The console the manifest in `root` asks a dump of, '' when it asks none or formats of several
  consoles (an .iso or a .pkg alone says nothing).
*/
function manifestConsole(root) {
  const manifest = manifestOf(root);
  const inputs = manifest && Array.isArray(manifest.inputs) ? manifest.inputs.filter(isObject) : [];
  const found = new Set();
  for (const format of inputs.flatMap((input) => (Array.isArray(input.formats) ? input.formats.filter(isObject) : []))) {
    for (const extension of Array.isArray(format.extensions) ? format.extensions : []) {
      const key = String(extension).trim().replace(/^\./, '').toLowerCase();
      const named = Object.hasOwn(CONSOLE_BY_DUMP, key) ? CONSOLE_BY_DUMP[key] : '';
      if (named) found.add(named);
    }
  }
  return found.size === 1 ? [...found][0] : '';
}

// Its Tauri installer records the folder under this uninstall key (InstallLocation, quoted) and
// defaults to %LOCALAPPDATA%\RecompLauncher; on Linux it ships as a Flatpak, a .deb or an AppImage.
const UNINSTALL_KEY = 'Software/Microsoft/Windows/CurrentVersion/Uninstall/RecompLauncher';
const PROGRAM = 'recomplauncher';

function windowsPrograms(host) {
  const folders = ['HKCU', 'HKLM'].map((hive) => asText(host.regValue && host.regValue(hive, UNINSTALL_KEY, 'InstallLocation')).replace(/^"|"$/g, ''));
  folders.push(hostPath(host, 'LOCALAPPDATA', 'RecompLauncher'), hostPath(host, 'PROGRAMFILES', 'RecompLauncher'));
  return folders.filter(Boolean).map((dir) => path.join(dir, `${PROGRAM}.exe`));
}

function linuxPrograms(host) {
  const home = host.env.USERPROFILE;
  return [
    home && path.join(home, '.local', 'bin', PROGRAM),
    home && path.join(home, '.local', 'share', 'flatpak', 'exports', 'bin', FLATPAK_ID),
    `/usr/bin/${PROGRAM}`,
    `/var/lib/flatpak/exports/bin/${FLATPAK_ID}`,
  ].filter(Boolean);
}

// The launcher's own program on this machine, '' when it is not found (an AppImage kept anywhere).
function launcherProgram(where = {}) {
  for (const host of hostsOf(where)) {
    const candidates = host.kind === 'native' ? windowsPrograms(host) : host.kind === 'linux' ? linuxPrograms(host) : [];
    const found = candidates.find(isFile);
    if (found) return found;
  }
  return '';
}

// The library.json record of the install holding `file`, null when no install of the launcher does.
function recordHolding(file, where = {}) {
  const key = folderKey(file, where.platform);
  for (const folder of dataFolders(where)) {
    for (const game of Object.values(installedIn(folder))) {
      if (key.startsWith(folderKey(game.path, where.platform) + path.sep)) return game;
    }
  }
  return null;
}

/*
  How Play starts a program the launcher installed: `recomplauncher --play <id>`, as its own
  shortcuts do, so the game gets the settings and the files the launcher hands it. Null for any other
  program, or when the launcher itself cannot be found: the program then starts as before.
*/
function playCommand(exe, where = {}) {
  if (!asText(exe)) return null;
  const game = recordHolding(exe, where);
  const file = game ? launcherProgram(where) : '';
  return file ? { file, args: ['--play', game.id], id: game.id } : null;
}

module.exports = {
  installFolders,
  gameProgram,
  dataFolders,
  waitedDataFolders,
  defaultLibrary,
  installedIn,
  portedGame,
  portedGameAt,
  portedOrigin,
  installAt,
  recordAt,
  manifestOf,
  manifestConsole,
  isInstall,
  launcherProgram,
  playCommand,
  MANIFEST,
  DATA_DIR,
};
