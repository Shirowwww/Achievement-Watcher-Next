'use strict';

/*
  Longshot since its version 4: where a copy keeps the game it builds, and what starts it.
    <version>/Longshot(.exe)                          the starter; it builds the game and waits for it
    <version>/builds/<build>/longshot-game(.exe)      the game, which refuses to start by itself
    <launcher data>/versions/<version>/, profiles/    the launcher's versions, sharing its profiles
  A version folder of its own plays <version>/profile; a launcher's version has to play the profile
  selected in the launcher, so only the launcher starts it. The launcher's folder of versions stands
  for the game: it outlives every update, and holds no save.
*/

const fs = require('fs');
const path = require('path');
const { listHosts, hostPath, pathKey } = require(path.join(__dirname, '..', 'util', 'winHosts.js'));

const GAME = /^longshot-game(?:\.exe)?$/i;
const STARTER = /^longshot(?:\.exe|\.x86_64)?$/i;
const GAME_MARKER = /^longshot_(?:version\.txt|build\.json)$/i;
// Builds made before the game had its own name: bin/longshot beside longshot_version.txt.
const OLD_GAME_MARKER = /^longshot_version\.txt$/i;
const OLD_GAME = /^longshot(?:\.exe)?$/i;
const VERSION_ID = /^[0-9a-f]{16}$/i;
const LAUNCHER = /^LongshotLauncher.*\.(?:exe|appimage)$/i;
const SETTINGS_FILE = 'launcher-settings.json';

const filesOf = (entries) => (entries || []).filter((entry) => entry.isFile());
const foldersOf = (entries) => (entries || []).filter((entry) => entry.isDirectory());
const fileIn = (entries, pattern) => filesOf(entries).find((entry) => pattern.test(entry.name));
const folderIn = (entries, name) => foldersOf(entries).find((entry) => entry.name.toLowerCase() === name);

function listing(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
}

function modifiedAt(file) {
  try {
    return fs.statSync(file).mtimeMs;
  } catch {
    return 0;
  }
}

const newest = (files) => files.reduce((best, file) => (!best || modifiedAt(file) > modifiedAt(best) ? file : best), '');

// The game program of one build folder, '' when it holds none.
function gameOfBuild(dir, readdir) {
  const entries = readdir(dir);
  const game = fileIn(entries, GAME);
  if (game && fileIn(entries, GAME_MARKER)) return path.join(dir, game.name);
  if (!fileIn(entries, OLD_GAME_MARKER) || !folderIn(entries, 'bin')) return '';
  const old = fileIn(readdir(path.join(dir, 'bin')), OLD_GAME);
  return old ? path.join(dir, 'bin', old.name) : '';
}

// A version folder: its starter and the games it built, or null.
function versionIn(dir, readdir) {
  const entries = readdir(dir);
  const starter = fileIn(entries, STARTER);
  const builds = starter && folderIn(entries, 'builds');
  if (!builds) return null;
  const root = path.join(dir, builds.name);
  const games = foldersOf(readdir(root)).map((entry) => gameOfBuild(path.join(root, entry.name), readdir)).filter(Boolean);
  return { starter: path.join(dir, starter.name), games };
}

// The version folders in a launcher's folder of versions: named so, or holding nothing but version ids.
function versionsIn(dir, readdir) {
  const folders = foldersOf(readdir(dir)).filter((entry) => !entry.name.startsWith('.'));
  const named = path.basename(dir).toLowerCase() === 'versions';
  if (folders.length === 0 || (!named && !folders.every((entry) => VERSION_ID.test(entry.name)))) return [];
  return folders.map((entry) => versionIn(path.join(dir, entry.name), readdir)).filter(Boolean);
}

/**
 * The Longshot copy `dir` is a folder of, or null. Folders are listed only behind a name of its layout.
 * @param {string} dir
 * @param {(dir: string) => object[] | null} readdir the scan's listing memo
 * @returns {{ gameDir: string, exe: string } | null} `exe` is the newest built game, '' before the first build
 */
function installIn(dir, readdir) {
  const entries = readdir(dir);
  const single = versionIn(dir, readdir);
  if (single) return { gameDir: dir, exe: newest(single.games) };
  const inside = folderIn(entries, 'versions');
  for (const folder of [dir, ...(inside && folderIn(entries, 'profiles') ? [path.join(dir, inside.name)] : [])]) {
    const versions = versionsIn(folder, readdir);
    if (versions.length > 0) return { gameDir: folder, exe: newest(versions.flatMap((version) => version.games)) };
  }
  const exe = fileIn(entries, GAME) ? gameOfBuild(dir, readdir) : '';
  return exe ? { gameDir: dir, exe } : null;
}

// ---------------------------------------------------------------- what Play starts

const isFile = (file) => {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
};

function readSettings(control) {
  try {
    const value = JSON.parse(fs.readFileSync(path.join(control, SETTINGS_FILE), 'utf8'));
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

const launcherIn = (folder) => newest(filesOf(listing(folder)).filter((entry) => LAUNCHER.test(entry.name)).map((entry) => path.join(folder, entry.name)));

// The portable launcher whose data folder this is: its program sits beside the folder it marked.
function portableLauncher(dataDir) {
  const parent = path.dirname(dataDir);
  const name = path.basename(dataDir);
  if (/\.home$/i.test(name) && isFile(dataDir.slice(0, -'.home'.length))) return dataDir.slice(0, -'.home'.length);
  let folder = '';
  if (name === 'data' && isFile(path.join(parent, '.portable'))) folder = path.dirname(parent);
  else if (isFile(path.join(dataDir, '.portable')) || (name === 'LongshotLauncher-data' && isFile(path.join(parent, 'portable')))) folder = parent;
  return folder ? launcherIn(folder) : '';
}

const controlFolder = (host) => (host.kind === 'linux' ? hostPath(host, 'LOCALAPPDATA', 'longshot', 'launcher') : hostPath(host, 'LOCALAPPDATA', 'LongshotLauncher'));

// The folders one host's launcher keeps versions in: its data folder's, and the one its settings name.
function versionFoldersOn(host) {
  const control = controlFolder(host);
  if (!control) return [];
  const settings = readSettings(control);
  // A Wine prefix's settings hold Windows paths.
  const local = (value) => (/^[a-z]:/i.test(value) && typeof host.localPath === 'function' ? host.localPath(value) : value);
  const text = (value) => (typeof value === 'string' && value.trim() ? local(value.trim()) : '');
  const data = text(settings.dataFolder) || (host.kind === 'linux' ? hostPath(host, 'LOCALAPPDATA', 'longshot') : hostPath(host, 'LOCALAPPDATA', 'Longshot', 'data'));
  const builds = text(settings.buildsFolder);
  return [data && path.join(data, 'versions'), builds && path.resolve(control, builds)].filter(Boolean);
}

const isDirectory = (dir) => {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
};

// Every versions folder there is, for the library to scan without a watched folder.
function launcherVersionFolders(hosts = listHosts()) {
  const folders = new Map(hosts.flatMap(versionFoldersOn).map((folder) => [pathKey(folder), folder]));
  return [...folders.values()].filter(isDirectory);
}

// The launcher installed on one host, and the folders it keeps versions in.
function installedLauncher(host) {
  const linux = host.kind === 'linux';
  const program = linux ? hostPath(host, 'LOCALAPPDATA', 'longshot', 'LongshotLauncher.AppImage') : hostPath(host, 'LOCALAPPDATA', 'Programs', 'LongshotLauncher', 'LongshotLauncher.exe');
  if (!program || !isFile(program)) return null;
  return { program, folders: versionFoldersOn(host).map((folder) => pathKey(folder)) };
}

/*
  A launcher kept where it was downloaded leaves no record of itself: looked for in the folders AW
  watches and their folders named after Longshot. A portable one plays its own data, so is skipped.
*/
function looseLauncher(folders) {
  for (const root of folders) {
    const named = foldersOf(listing(root)).filter((entry) => /longshot/i.test(entry.name));
    for (const dir of [root, ...named.map((entry) => path.join(root, entry.name))]) {
      if (isFile(path.join(dir, 'Longshot', '.portable')) || isFile(path.join(dir, 'portable'))) continue;
      const program = launcherIn(dir);
      if (program) return program;
    }
  }
  return '';
}

// Its own `--play` plays the version and profile selected in it; a launcher that keeps these versions
// nowhere would play others, so only its window is opened.
function launcherCommand(versionsDir, { hosts = listHosts(), folders = [] } = {}) {
  const portable = versionsDir ? portableLauncher(path.dirname(versionsDir)) : '';
  if (portable) return { file: portable, args: '--play' };
  const installed = hosts.map(installedLauncher).filter(Boolean);
  const owner = versionsDir && installed.find((launcher) => launcher.folders.includes(pathKey(versionsDir)));
  if (owner) return { file: owner.program, args: '--play' };
  if (installed.length > 0) return { file: installed[0].program, args: '' };
  const loose = looseLauncher(folders);
  const ownVersions = loose && versionsDir && hosts.flatMap(versionFoldersOn).some((folder) => pathKey(folder) === pathKey(versionsDir));
  if (loose) return { file: loose, args: ownVersions ? '--play' : '' };
  throw new Error('Longshot Launcher was not found. Start the game from Longshot Launcher.');
}

const isLaunchersVersion = (dir) => path.basename(path.dirname(dir)).toLowerCase() === 'versions' || VERSION_ID.test(path.basename(dir)) || isFile(path.join(dir, 'version.json'));

/**
 * What Play starts in place of `exe` for a Longshot copy, or null to start `exe` as it is.
 * @param {{ exe: string, picked?: boolean, gameDir?: string }} game `picked`: the user chose exe; `gameDir`: the folder of a Longshot tile
 * @param {{ hosts?: object[], folders?: string[] }} [where] `folders`: watched ones, for a launcher kept there
 * @returns {{ file: string, args: string | null } | null} `args` null keeps the arguments set for the game
 */
function startCommand({ exe, picked = false, gameDir = '' }, where = {}) {
  const name = path.basename(String(exe || ''));
  const buildDir = path.dirname(String(exe || ''));
  let versionDir = '';
  if (STARTER.test(name)) versionDir = buildDir;
  else if (GAME.test(name) && path.basename(path.dirname(buildDir)).toLowerCase() === 'builds') versionDir = path.dirname(path.dirname(buildDir));
  let version = versionDir ? versionIn(versionDir, listing) : null;
  if (!version && !GAME.test(name)) {
    // Another program: the user's own choice stays, a guess gives way to the copy the tile stands for.
    const install = gameDir && !picked ? installIn(gameDir, listing) : null;
    if (!install) return null;
    version = versionIn(gameDir, listing);
    if (!version) return launcherCommand(gameDir, where);
    versionDir = gameDir;
  }
  if (!version) return launcherCommand('', where);
  return isLaunchersVersion(versionDir) ? launcherCommand(path.dirname(versionDir), where) : { file: version.starter, args: null };
}

// The program the Watchdog times: the one the user chose, unless it only starts the built game.
function timedProgram(exe, chosen) {
  const startsIt = GAME.test(path.basename(exe)) && (STARTER.test(path.basename(chosen)) || LAUNCHER.test(path.basename(chosen)));
  return chosen && !startsIt ? chosen : exe;
}

module.exports = { installIn, launcherVersionFolders, startCommand, timedProgram };
