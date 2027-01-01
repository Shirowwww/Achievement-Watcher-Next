'use strict';

/* Backs up a game's saves with Ludusavi once it has closed, one game at a time (app/util/ludusavi.js). */

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { sharedAppModulePath } = require('./sharedAppModule.js');
const { safeEnv } = require('./safeEnv.js');
const ludusavi = require(sharedAppModulePath('util/ludusavi.js'));
const { writeFileAtomicSync } = require(sharedAppModulePath('util/replaceFile.js'));
const { listHosts } = require(sharedAppModulePath('util/winHosts.js'));

// A game may still write its save while closing, and a launcher may hand over to the real game.
const EXIT_DELAY_MS = 8000;
// Some saves weigh gigabytes, and Ludusavi may send them to a cloud.
const RUN_TIMEOUT_MS = 30 * 60 * 1000;
const MAX_REPLY_BYTES = 64 * 1024 * 1024;

function runHidden(file, args) {
  return new Promise((resolve) => {
    const options = { windowsHide: true, encoding: 'utf8', env: safeEnv(), timeout: RUN_TIMEOUT_MS, maxBuffer: MAX_REPLY_BYTES };
    execFile(file, args, options, (err, stdout, stderr) => resolve({ code: err ? (err.code ?? err.signal ?? -1) : 0, stdout, stderr: stderr || (err ? err.message : '') }));
  });
}

// Steam's own prefixes are found by Ludusavi; any other Wine or Proton one has to be named.
function winePrefixOf(game, hosts = process.platform === 'win32' ? [] : listHosts()) {
  const dir = String(game.gameDir || '');
  const owner = hosts.find((host) => host.root && dir.startsWith(host.root + path.sep));
  return owner ? owner.root : '';
}

function createLudusaviBackup({ options, userData, isRunning, log, run = runHidden, find = ludusavi.findLudusavi, prefixOf = winePrefixOf, delayMs = EXIT_DELAY_MS, now = Date.now }) {
  let queue = Promise.resolve();

  function keepResult(game, result) {
    const file = path.join(userData, ludusavi.LAST_BACKUP_FILE);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    writeFileAtomicSync(file, JSON.stringify({ game: game.name, at: now(), result }));
  }

  async function backUp(game) {
    const { onGameExit, path: chosen } = options() || {};
    if (onGameExit !== true || isRunning(game)) return;
    const command = find(chosen);
    if (!command) {
      log('Ludusavi is not on this machine, or its file moved');
      return;
    }
    const result = await ludusavi.backUpGame({ command, game, winePrefix: prefixOf(game), run, log });
    log(`${game.name}: ${result}`);
    keepResult(game, result);
  }

  // Resolves once this game was dealt with; a failure is logged and never stops the next one.
  function gameClosed(game) {
    const { onGameExit } = options() || {};
    if (onGameExit !== true || !ludusavi.canBackUp(game)) return Promise.resolve();
    return new Promise((resolve) => {
      setTimeout(() => {
        queue = queue.then(() => backUp(game)).catch((err) => log(`failed => ${err}`));
        queue.then(resolve);
      }, delayMs);
    });
  }

  return { gameClosed };
}

module.exports = { createLudusaviBackup, winePrefixOf };
