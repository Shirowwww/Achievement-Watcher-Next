'use strict';

/*
  #247: an installed game served by an ALI213-style loader (SteamConfig.ini, ALI213.ini or valve.ini
  with [Settings]) writes its unlocks to Profile\<PlayerName>\Stats\Achievements.Bin beside the game.
  The library scan recognised the loader, then read %APPDATA%\Goldberg SteamEmu Saves\<appid>, a
  folder that loader never writes: Resident Evil 6 showed 0% with an unlock on disk.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

// The parser files what it keeps under the data folder: a throwaway one, set once for the module.
process.env.AW_USER_DATA = makeTempDir('aw-ali213-userdata-');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

const achievements = require('../../app/parser/achievements.js');
const libraryDirs = require('../../app/parser/libraryDirs.js');
const userDir = require('../../app/parser/userDir.js');
const steam = require('../../app/parser/steam.js');
const lastDiscovery = require('../../app/util/lastDiscovery.js');
const { peBytes } = require('../helpers/fakePe.js');

achievements.initDebug({ isDev: false, userDataPath: process.env.AW_USER_DATA });

const steamConfig = (settings) => `[Settings]\r\n${Object.entries(settings).map(([key, value]) => `${key} = ${value}`).join('\r\n')}\r\n`;
const UNLOCKED_BIN = '[ACH01]\r\nHaveAchieved=1\r\nHaveAchievedTime=1795537442\r\n';

test('SaveType 0 reads Profile\\<PlayerName>\\Stats beside the game, even above the config', () => {
  const game = makeTempDir('aw-ali213-type0-');
  const config = path.join(game, 'bin');
  fs.mkdirSync(config, { recursive: true });
  fs.writeFileSync(path.join(config, 'SteamConfig.ini'), steamConfig({ AppID: 221040, PlayerName: 'Player', SaveType: 0 }));
  const stats = path.join(game, 'Profile', 'Player', 'Stats');
  fs.mkdirSync(stats, { recursive: true });

  assert.deepEqual(userDir.ali213SaveDir(config), { appid: '221040', path: stats, source: 'ALI213' });
});

test('before the first unlock the folder is named only when asked to predict it', () => {
  const game = makeTempDir('aw-ali213-predict-');
  fs.writeFileSync(path.join(game, 'ALI213.ini'), steamConfig({ AppID: 221040, PlayerName: 'Player', SaveType: 0 }));

  assert.equal(userDir.ali213SaveDir(game), null, 'a hand-added folder with no save yet lists nothing, as before');
  assert.equal(userDir.ali213SaveDir(game, { predict: true }).path, path.join(game, 'Profile', 'Player', 'Stats'));
});

test('no SaveType means Profile\\Stats; no config or no AppID means nothing', () => {
  const game = makeTempDir('aw-ali213-default-');
  fs.writeFileSync(path.join(game, 'valve.ini'), steamConfig({ AppID: 221040 }));
  assert.equal(userDir.ali213SaveDir(game, { predict: true }).path, path.join(game, 'Profile', 'Stats'));

  const empty = makeTempDir('aw-ali213-none-');
  assert.equal(userDir.ali213SaveDir(empty, { predict: true }), null);
  fs.writeFileSync(path.join(empty, 'SteamConfig.ini'), steamConfig({ PlayerName: 'Player' }));
  assert.equal(userDir.ali213SaveDir(empty, { predict: true }), null);
});

test('an Achievements.Bin with an unlock outweighs an empty folder found first', () => {
  const ali213 = makeTempDir('aw-ali213-weight-');
  fs.writeFileSync(path.join(ali213, 'Achievements.Bin'), UNLOCKED_BIN);
  const empty = makeTempDir('aw-ali213-empty-');

  assert.equal(steam.goldbergSaveWeight(ali213), 1);
  assert.equal(steam.goldbergSaveWins(ali213, empty), true);
});

// The same sandbox as test/parsers/detectionScenarios.test.js: no real profile folder is read.
async function scanInstall(t, build) {
  const envRoot = makeTempDir('aw-ali213-env-');
  const root = makeTempDir('aw-ali213-root-');
  const names = ['USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PUBLIC', 'PROGRAMDATA', 'HOME', 'XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX'];
  const oldEnv = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  for (const name of ['XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX']) delete process.env[name];
  process.env.USERPROFILE = envRoot;
  process.env.HOME = envRoot;
  process.env.APPDATA = path.join(envRoot, 'AppData', 'Roaming');
  process.env.LOCALAPPDATA = path.join(envRoot, 'AppData', 'Local');
  process.env.PUBLIC = path.join(envRoot, 'Public');
  process.env.PROGRAMDATA = path.join(envRoot, 'ProgramData');
  t.after(() => {
    for (const [name, value] of Object.entries(oldEnv)) {
      if (value == null) delete process.env[name];
      else process.env[name] = value;
    }
  });
  const gameDir = path.join(root, 'Resident Evil 6');
  fs.mkdirSync(gameDir, { recursive: true });
  fs.writeFileSync(path.join(gameDir, 'steam_api.dll'), Buffer.alloc(4096, 1));
  fs.writeFileSync(path.join(gameDir, 'BH6.exe'), peBytes(4096));
  fs.writeFileSync(path.join(gameDir, 'SteamConfig.ini'), steamConfig({ AppID: 221040, PlayerName: 'Player', SaveType: 0 }));
  build(gameDir);
  await libraryDirs.save([root]);
  const option = { achievement_source: { steamEmu: true }, steam: { main: null } };

  const found = await achievements.detectInstalledAppids(option);
  // Every record the scan made is kept for the overlay (#245): that is the scan's own answer.
  const kept = await lastDiscovery.read(lastDiscovery.fileIn(process.env.AW_USER_DATA), await achievements.discoveryKey(option));
  const record = (kept || []).find((entry) => String(entry.appid) === '221040');
  const sources = record && Array.isArray(record._sources) ? record._sources : record ? [record] : [];
  return { found, gameDir, sources };
}

test('the library scan reads the unlocks an installed ALI213-style game wrote beside itself', async (t) => {
  const { found, gameDir, sources } = await scanInstall(t, (dir) => {
    const stats = path.join(dir, 'Profile', 'Player', 'Stats');
    fs.mkdirSync(stats, { recursive: true });
    fs.writeFileSync(path.join(stats, 'Achievements.Bin'), UNLOCKED_BIN);
  });

  assert.ok(found.includes('221040'), `the install is discovered (got: ${found.join(', ')})`);
  const stats = path.join(gameDir, 'Profile', 'Player', 'Stats');
  const read = sources.find((entry) => entry.data && path.resolve(entry.data.path) === path.resolve(stats));
  assert.ok(read, `the save beside the game is read (got: ${JSON.stringify(sources.map((entry) => entry.data && entry.data.path))})`);
  assert.equal(read.source, 'ALI213', 'and the badge names the loader that wrote it');
  assert.ok(!sources.some((entry) => /Goldberg SteamEmu Saves/i.test(String(entry.data && entry.data.path))), 'never a Goldberg folder it does not write');
});

test('before its first unlock the game already points at the folder it will write', async (t) => {
  const { found, gameDir, sources } = await scanInstall(t, () => {});

  assert.ok(found.includes('221040'));
  const expected = path.resolve(path.join(gameDir, 'Profile', 'Player', 'Stats'));
  assert.ok(
    sources.some((entry) => entry.data && path.resolve(entry.data.path) === expected),
    `got: ${JSON.stringify(sources.map((entry) => entry.data && entry.data.path))}`
  );
});

/*
  #247 follow-up: the scan found the game, but the Watchdog never watched Profile\<PlayerName>\Stats,
  so the first unlock gave no toast. The scan hands the folder over through cfg/saveRedirects.json,
  and the Watchdog lists it before the game creates it (it then waits for it to appear).
*/
test('the folder the scan resolves for an ALI213 install reaches the Watchdog', async (t) => {
  const saveRedirects = require('../../app/util/saveRedirects.js');
  const monitor = require('../../watchdog/monitor.js');
  const { gameDir } = await scanInstall(t, () => {});

  const file = saveRedirects.redirectsFile(process.env.AW_USER_DATA);
  const redirects = [...saveRedirects.roots(file), ...saveRedirects.sceneSaves(file)];
  const folders = await monitor.getFolders([], {}, redirects, []);
  const stats = path.resolve(gameDir, 'Profile', 'Player', 'Stats');
  const watched = folders.find((entry) => path.resolve(entry.dir) === stats);
  assert.ok(watched, `got: ${JSON.stringify(folders.map((entry) => entry.dir))}`);
  assert.equal(String(watched.options.appid), '221040');
  assert.equal(watched.options.recursive, false);
  assert.ok(watched.options.file.includes('Achievements.Bin') && watched.options.file.includes('Achievements.ini'));
});
