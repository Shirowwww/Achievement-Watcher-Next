'use strict';

/*
  Whether a game was ever started on this machine, for "Fix all games": a crack is only replaced in
  bulk when there is nothing to lose. One trace is enough to say it was; a game whose save place is
  not known stays "unknown", never "never started".
*/

const path = require('path');
const gameSaveLocations = require('./gameSaveLocations.js');
const { crackCloud, filesUnder } = require('./gameSaveKeep.js');
const { pathKey } = require('./winHosts.js');

// Where TENOKE writes beside its dll, from the first launch on.
const TENOKE_DATA = 'SteamData';

const STARTED = Object.freeze({ NO: 'no', YES: 'yes', UNKNOWN: 'unknown' });

const inside = (file, dir) => Boolean(dir) && `${pathKey(file)}/`.replace(/[\\/]+/g, '/').startsWith(`${pathKey(dir)}/`.replace(/[\\/]+/g, '/'));

async function holdsFiles(paths) {
  for (const target of paths) if ((await filesUnder(target)).length > 0) return true;
  return false;
}

/*
  `manifest`: the save list (gameSaveLocations.loadManifest), read once for the whole library.
  `emulatorPaths`: where the crack keeps this game's unlocks; it writes there on the first launch.
*/
async function startedState({ appid, manifest = '', unlocked = 0, playtime = 0, lastPlayed = 0, emulatorPaths = [], crackDirs = [], hosts = [], documents = [], gameDir = '' } = {}) {
  if (Number(unlocked) > 0 || Number(playtime) > 0 || Number(lastPlayed) > 0) return STARTED.YES;
  // The game folder itself may be listed there: its files came with the release. A folder below it did not.
  const written = [...emulatorPaths.filter((entry) => entry && !inside(gameDir, entry)), ...crackDirs.filter(Boolean).map((dir) => path.join(dir, TENOKE_DATA))];
  if (await holdsFiles(written)) return STARTED.YES;
  if (await crackCloud({ appid, hosts, crackDirs })) return STARTED.YES;
  const located = gameSaveLocations.locate(manifest, { appid, hosts, documents, gameDir });
  // Settings found in the game folder may have shipped with it; anywhere else the game wrote them.
  if (await holdsFiles(located.filter((entry) => entry.save || !inside(entry.path, gameDir)).map((entry) => entry.path))) return STARTED.YES;
  return gameSaveLocations.pathsFor(manifest, appid).length > 0 ? STARTED.NO : STARTED.UNKNOWN;
}

module.exports = { STARTED, startedState };
