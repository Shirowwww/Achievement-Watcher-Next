'use strict';

/*
  A legit Steam game with no achievements never gets a UserGameStats file, so only its install
  manifest says it is there. When appcache/appinfo.vdf could not be read, the whole manifest pass
  was skipped and such a game (Final Fantasy XIV) left the library with no log line at all. This
  rebuilds the scan end to end: a Steam folder, a private account, the registry, no catalogue.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { makeTempDir } = require('../helpers/tempDir');

const WINDOWS_ONLY = process.platform !== 'win32' && 'Windows-only';

const USER = '148276873';
const PLAYED = '440'; // has achievements, so a stats file
const NO_ACHIEVEMENTS = '39210'; // installed, never writes a stats file
const PROTON = '1493710'; // a Steam tool with a manifest of its own

function manifest(appid, name, installdir) {
  return `"AppState"\n{\n\t"appid"\t\t"${appid}"\n\t"name"\t\t"${name}"\n\t"installdir"\t\t"${installdir}"\n}\n`;
}

function steamFolder() {
  const root = makeTempDir('aw-steam-nocat-');
  const apps = path.join(root, 'steamapps');
  fs.mkdirSync(path.join(root, 'appcache', 'stats'), { recursive: true });
  fs.writeFileSync(path.join(root, 'steam.exe'), '');
  fs.writeFileSync(path.join(root, 'appcache', 'stats', `UserGameStats_${USER}_${PLAYED}.bin`), Buffer.alloc(16));
  for (const [appid, name, dir] of [
    [PLAYED, 'Team Fortress 2', 'Team Fortress 2'],
    [NO_ACHIEVEMENTS, 'FINAL FANTASY XIV Online', 'FINAL FANTASY XIV Online'],
    [PROTON, 'Proton Experimental', 'Proton - Experimental'],
  ]) {
    fs.mkdirSync(path.join(apps, 'common', dir), { recursive: true });
    fs.writeFileSync(path.join(apps, `appmanifest_${appid}.acf`), manifest(appid, name, dir));
  }
  // The mod backup script the user set as the game's executable: it plays no part in discovery.
  fs.writeFileSync(path.join(apps, 'common', 'FINAL FANTASY XIV Online', 'backup-then-launch.bat'), '@echo off\r\n');
  return root;
}

// The registry and the profile check are the machine; everything else runs as shipped.
function loadSteam(root) {
  const reg = require('../../app/util/reg.js');
  const installed = new Set([PLAYED, NO_ACHIEVEMENTS, PROTON]);
  Object.assign(reg, {
    regKeyExists: () => true,
    readRegistryString: (hive, key, name) => (name === 'SteamPath' || name === 'InstallPath' ? root : ''),
    listRegistryAllSubkeys: (hive, key) => (key.endsWith('Steam/Users') ? [USER] : key.endsWith('Steam/Apps') ? [...installed] : []),
    readRegistryInteger: (hive, key, name) => (name === 'Installed' && installed.has(key.split('/').pop()) ? 1 : null),
  });
  const steamID = require('../../app/util/steamID.js');
  steamID.whoIs = async () => ({ privacyState: 'private', steamID: '' });

  const originalLoad = Module._load;
  Module._load = function patchedLoad(request) {
    if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
    return originalLoad.apply(this, arguments);
  };
  try {
    const steam = require('../../app/parser/steam.js');
    const userData = makeTempDir('aw-steam-nocat-data-');
    fs.mkdirSync(path.join(userData, 'logs'), { recursive: true });
    steam.initDebug({ isDev: false, userDataPath: userData });
    return steam;
  } finally {
    Module._load = originalLoad;
  }
}

// What achievements.js does for "installed only": scanLegit, then the manifests decide.
async function installedLibrary(steam) {
  const legit = await steam.scanLegit(1, '0');
  const { records } = steam.reconcileLocalInstalls(legit, await steam.scanLocalInstalls(), { installedOnly: true });
  return records.map((rec) => String(rec.appid)).sort();
}

test('an installed Steam game with no achievements is listed when the Steam catalogue is unreadable', { skip: WINDOWS_ONLY }, async () => {
  const steam = loadSteam(steamFolder());

  const appids = await installedLibrary(steam);

  assert.ok(appids.includes(PLAYED), 'the game with a stats file stays');
  assert.ok(appids.includes(NO_ACHIEVEMENTS), 'its install manifest proves the game is on this disk, catalogue or not');
  assert.ok(!appids.includes(PROTON), 'a Steam runtime is no game, even without the catalogue to say so');
});
