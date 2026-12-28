'use strict';

/*
  The records the last full discovery found, kept on disk for the in-game overlay (#245). Opening it
  used to walk every library folder again to find one game, 8 to 10 seconds on a large library with
  the app frozen meanwhile. A record only says where a game's files are: the achievements behind it
  are still read fresh on every open.
*/

const fs = require('fs');
const path = require('path');
const { writeFileAtomicSync } = require('./replaceFile.js');

const FORMAT = 1;

function fileIn(userDataPath) {
  return path.join(userDataPath, 'cache', 'discovery', 'last.json');
}

// Keeps a discovery list under the key of the settings it was made with. Throws on a failed write.
function write(file, key, list) {
  if (typeof key !== 'string' || !key || !Array.isArray(list)) return false;
  writeFileAtomicSync(file, JSON.stringify({ format: FORMAT, key, savedAt: Date.now(), list }));
  return true;
}

// The records kept for settings with this key, or null when there are none for them.
async function read(file, key) {
  if (typeof key !== 'string' || !key) return null;
  let data;
  try {
    data = JSON.parse(await fs.promises.readFile(file, 'utf8'));
  } catch {
    return null;
  }
  if (!data || data.format !== FORMAT || data.key !== key || !Array.isArray(data.list)) return null;
  return data.list.filter((record) => record && typeof record === 'object' && record.appid != null);
}

/*
  One game from the kept records, or from a new full discovery when they cannot serve it: none kept
  yet, other settings, a game the last discovery did not see, or a record that no longer loads.
  Without `discoverAll` only the kept records answer, undefined when they cannot.
*/
async function loadGame({ file, key, appid, load, discoverAll = null, log = () => {} }) {
  const wanted = String(appid);
  const kept = await read(file, key);
  if (kept && kept.some((record) => String(record.appid) === wanted)) {
    const game = await load(kept);
    if (game || !discoverAll) return game;
    log(`[overlay] ${wanted} did not load from the last discovery; running a new one`);
  } else {
    if (!discoverAll) return undefined;
    log(`[overlay] ${wanted} is not in the last discovery; running a new one`);
  }
  return load(await discoverAll());
}

module.exports = { FORMAT, fileIn, write, read, loadGame };
