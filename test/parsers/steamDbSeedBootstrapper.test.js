'use strict';

/*
  The SteamDB playtime seed for a game with no install folder took the first launch entry Steam
  declares. For an Easy Anti-Cheat game that is start_protected_game.exe, which exits once the game
  runs: the Watchdog then timed seconds of it, and every other EAC game as this one (#193). The seed
  skips bootstrappers, and seeds written before the rule are cleared on the next index reconcile.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

const userData = makeTempDir('aw-steamdb-seed-');
fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
process.env.AW_USER_DATA = userData;

let launchMetadata = null;
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') {
    return { ipcRenderer: { sendSync: () => false, invoke: async (channel) => (channel === 'get-steamdb-launch' ? launchMetadata : null) } };
  }
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

const app = path.join(__dirname, '..', '..', 'app');
const steamdbLaunch = require(path.join(app, 'parser', 'steamdbLaunch.js'));
const gameIndex = require(path.join(app, 'parser', 'gameIndex.js'));
const achievements = require(path.join(app, 'parser', 'achievements.js'));
achievements.initDebug({ isDev: false, userDataPath: userData });
const { seedPlaytimeFromSteamDb } = achievements._internal;

const windows = { oslist: 'windows' };
// Steam's appinfo.config.launch for E-Day: the anti-cheat starter is entry "0".
const EDAY_LAUNCH = {
  0: { executable: 'start_protected_game.exe', type: 'default', config: windows },
  1: { executable: 'FairlightConcept\\Binaries\\Win64\\GoWEDay-Steam.exe', arguments: '-NoEAC', type: 'option1', config: windows },
};

async function seededBinary(appid, launchSection) {
  launchMetadata = steamdbLaunch.launchMetadataFromAppInfo(appid, launchSection);
  let binary = null;
  await seedPlaytimeFromSteamDb(appid, (name) => {
    binary = name;
  });
  return binary;
}

test('a launch list that starts with start_protected_game.exe seeds the game exe', async () => {
  assert.equal(launchMetadata, null);
  assert.equal(await seededBinary('3010850', EDAY_LAUNCH), 'GoWEDay-Steam.exe');
});

test('a launch list of bootstrappers only seeds nothing', async () => {
  const onlyEac = { 0: { executable: 'start_protected_game.exe', type: 'default', config: windows } };
  assert.equal(await seededBinary('3010851', onlyEac), null);
  const eacAndLauncher = {
    0: { executable: 'EasyAntiCheat_EOS_Launcher.exe', type: 'default', config: windows },
    1: { executable: 'GameLauncher.exe', type: 'default', config: windows },
  };
  assert.equal(await seededBinary('3010852', eacAndLauncher), null);
});

test('launch metadata cached before the rule still seeds the game exe', async () => {
  launchMetadata = { appid: '3010850', process_name: 'start_protected_game.exe;GoWEDay-Steam.exe', best_process_name: 'start_protected_game.exe', arguments: '' };
  let binary = null;
  await seedPlaytimeFromSteamDb('3010850', (name) => {
    binary = name;
  });
  assert.equal(binary, 'GoWEDay-Steam.exe');
});

test('a bootstrapper seeded from launch metadata alone is cleared, one the user set or found on disk stays', () => {
  const gameDir = makeTempDir('aw-eac-game-');
  const launcher = path.join(gameDir, 'start_protected_game.exe');
  fs.writeFileSync(launcher, 'MZ');
  fs.writeFileSync(
    path.join(userData, 'cfg', 'exeList.db'),
    JSON.stringify([
      { appid: '3010850', exe: 'E:\\Games\\Gears of War E Day\\FairlightConcept\\Binaries\\Win64\\GoWEDay-Steam.exe', args: '', picked: true },
      { appid: '200', exe: launcher, args: '', picked: true },
    ])
  );
  gameIndex.upsert({ appid: '3010850', name: 'Gears of War: E-Day', binary: 'start_protected_game.exe', source: 'Goldberg' });
  gameIndex.upsert({ appid: '200', name: 'Picked Launcher Game', binary: 'start_protected_game.exe', source: 'Goldberg' });
  gameIndex.upsert({ appid: '300', name: 'Found On Disk', binary: 'start_protected_game.exe', exePath: path.join(gameDir, 'x', 'start_protected_game.exe'), source: 'Goldberg' });

  const library = [
    { appid: '3010850', name: 'Gears of War: E-Day' },
    { appid: '200', name: 'Picked Launcher Game' },
    { appid: '300', name: 'Found On Disk' },
  ];
  gameIndex.reconcile(library);

  assert.equal(gameIndex.get('3010850').binary, '', 'the stray seed no longer times E-Day or any other EAC game');
  assert.equal(gameIndex.get('3010850').name, 'Gears of War: E-Day', 'the identity row stays, so SteamDB is not asked again');
  assert.equal(gameIndex.get('200').binary, 'start_protected_game.exe', 'the exe the user set is theirs');
  assert.equal(gameIndex.get('300').binary, 'start_protected_game.exe', 'a binary found in a folder is not a guess');
});
