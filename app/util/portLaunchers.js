'use strict';

/*
  The launchers that install console ports and recompilations where the player never told AW:
  RecompLauncher and Quiver Launcher. The library scan and the Watchdog's port watchers take their
  install folders from here, and the playtime seed the program each one runs, so a launcher added
  here reaches every console reader at once. Synchronous: the Watchdog loads it through sharedAppModule.
*/

const fs = require('fs');
const path = require('path');
const recompLauncher = require(path.join(__dirname, 'recompLauncher.js'));
const quiver = require(path.join(__dirname, '..', 'parser', 'quiver.js'));
const portFinder = require(path.join(__dirname, '..', 'parser', 'portFinder.js'));
const { pathKey, hostPaths } = require(path.join(__dirname, 'winHosts.js'));
const { knownUserDataDir } = require(path.join(__dirname, 'userDataPath.js'));
const { exeListFile } = require(path.join(__dirname, 'dataLayout.js'));

// Library entries known only by an executable: a folder with no appid, or a game added by hand.
const LOCAL_ENTRY = /^(?:local|manual)-/i;

function readRows(file) {
  try {
    const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

function listing(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
}

/*
  The folders of the executables the player picked for such entries that look like a port's: a port
  moved out of every watched folder is still read through the launcher they chose (Bloodborne.exe).
*/
function chosenPortFolders(userData = knownUserDataDir()) {
  if (!userData) return [];
  const picked = readRows(exeListFile(userData)).filter((row) => row && LOCAL_ENTRY.test(String(row.appid)));
  const manual = readRows(path.join(userData, 'cfg', 'manualGames.json'));
  const exes = [...picked, ...manual].map((row) => row && row.exe).filter((exe) => typeof exe === 'string' && path.isAbsolute(exe));
  return exes.map((exe) => path.dirname(exe)).filter((dir) => portFinder.looksLikePort(listing(dir)));
}

// Ports a launcher installs at a fixed place in the user's data: God of War Collection PC's on Linux.
const DATA_INSTALLS = [['gowc-pc', 'game']];
const dataInstallFolders = () => DATA_INSTALLS.flatMap((parts) => hostPaths('LOCALAPPDATA', ...parts)).filter((dir) => listing(dir) !== null);

// `near`: folders AW already watches, the only places a portable Quiver is looked for.
function installFolders({ near = [], userData } = {}) {
  const seen = new Set();
  const folders = [];
  const launched = [...recompLauncher.installFolders(), ...quiver.installedFolders(undefined, { near }).map((install) => install.dir), ...dataInstallFolders()];
  for (const dir of [...launched, ...chosenPortFolders(userData)]) {
    const key = pathKey(dir);
    if (seen.has(key)) continue;
    seen.add(key);
    folders.push(path.resolve(dir));
  }
  return folders;
}

// The program a launcher runs for the game in `root`, '' when none installed it.
function gameProgram(root) {
  return recompLauncher.gameProgram(root) || quiver.gameProgram(root);
}

// The game the port in `root` recreates, '' when no launcher names it (Quiver names the port only).
function portedGame(root) {
  return recompLauncher.portedGameAt(root);
}

// Whether RecompLauncher installed the game in `root`, whatever reads its achievements.
function fromRecompLauncher(root) {
  return recompLauncher.installAt(root) !== null;
}

module.exports = { installFolders, chosenPortFolders, gameProgram, portedGame, fromRecompLauncher };
