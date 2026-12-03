'use strict';

/*
  The launchers that install console ports and recompilations where the player never told AW:
  RecompLauncher and Quiver Launcher. The library scan and the Watchdog's port watchers take their
  install folders from here, and the playtime seed the program each one runs, so a launcher added
  here reaches every console reader at once. Synchronous: the Watchdog loads it through sharedAppModule.
*/

const path = require('path');
const recompLauncher = require(path.join(__dirname, 'recompLauncher.js'));
const quiver = require(path.join(__dirname, '..', 'parser', 'quiver.js'));
const { pathKey } = require(path.join(__dirname, 'winHosts.js'));

// `near`: folders AW already watches, the only places a portable Quiver is looked for.
function installFolders({ near = [] } = {}) {
  const seen = new Set();
  const folders = [];
  for (const dir of [...recompLauncher.installFolders(), ...quiver.installedFolders(undefined, { near }).map((install) => install.dir)]) {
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

module.exports = { installFolders, gameProgram };
