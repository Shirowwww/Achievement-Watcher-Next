'use strict';

/*
  #293: FreeTP.Org's SteamFix (SteamFix64.dll) writes FreeTP\UserData\Achievements.ini in the game
  folder, one section per unlocked achievement holding only a lowercase `time`. The library named the
  game from its folder, then read an empty GSE Saves folder and showed 0%.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

process.env.AW_USER_DATA = makeTempDir('aw-steamfix-userdata-');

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
const emuSave = require('../../app/parser/emuSave.js');
const crackLoaderDetect = require('../../app/util/crackLoaderDetect.js');
const { isClassifiedSource } = require('../../app/util/sourceIdentity.js');
const lastDiscovery = require('../../app/util/lastDiscovery.js');
const { peBytes } = require('../helpers/fakePe.js');

achievements.initDebug({ isDev: false, userDataPath: process.env.AW_USER_DATA });

// Byte for byte the shape of the reporter's Machine Party file (SteamFix 1.0.3.3): CRLF, two blank lines between sections.
const MACHINE_PARTY_INI = '[ACH_01]\r\ntime = 1786992630\r\n\r\n\r\n[ACH_11]\r\ntime = 1786993101\r\n\r\n\r\n[ACH_13]\r\ntime = 1786994680\r\n';

function unlocksOf(entries) {
  return Object.entries(entries)
    .map(([name, entry]) => ({ name, ...emuSave.normalizeSaveEntry(entry) }))
    .filter((entry) => entry.Achieved)
    .map((entry) => [entry.name, Number(entry.UnlockTime)]);
}

test('a SteamFix Achievements.ini reads every section as unlocked at its unix time', async () => {
  const dir = makeTempDir('aw-steamfix-read-');
  fs.writeFileSync(path.join(dir, 'Achievements.ini'), MACHINE_PARTY_INI);

  assert.deepEqual(unlocksOf(await steam.getAchievementsFromFile(dir)), [
    ['ACH_01', 1786992630],
    ['ACH_11', 1786993101],
    ['ACH_13', 1786994680],
  ]);
});

test('a lowercase time never overrides an explicit locked state', () => {
  assert.equal(emuSave.normalizeSaveEntry({ time: '1786992630', Achieved: '0' }).Achieved, false);
  assert.equal(emuSave.normalizeSaveEntry({ time: '1786992630', unlocked: 'false' }).Achieved, false);
  assert.equal(emuSave.normalizeSaveEntry({ time: '0' }).Achieved, false);
  assert.equal(emuSave.normalizeSaveEntry({ Time: '1786992630' }).Achieved, true, 'RLD! times still read as before');
});

test('the save folder is FreeTP\\UserData, named before the first unlock when SteamFix64.dll is there', () => {
  const game = makeTempDir('aw-steamfix-dir-');
  assert.equal(userDir.steamFixSaveDir(game), null);
  fs.writeFileSync(path.join(game, 'SteamFix64.dll'), Buffer.alloc(16));
  assert.deepEqual(userDir.steamFixSaveDir(game), { path: path.join(game, 'FreeTP', 'UserData'), source: 'SteamFix' });

  const written = makeTempDir('aw-steamfix-written-');
  fs.mkdirSync(path.join(written, 'FreeTP', 'UserData'), { recursive: true });
  assert.equal(userDir.steamFixSaveDir(written).path, path.join(written, 'FreeTP', 'UserData'));
});

test('SteamFix is a known loader AW never swaps, and its label has a badge row', () => {
  const game = makeTempDir('aw-steamfix-loader-');
  fs.writeFileSync(path.join(game, 'SteamFix64.dll'), Buffer.alloc(16));
  const loader = crackLoaderDetect.detectWorkingCrackLoader(game);
  assert.equal(loader && loader.name, 'SteamFix');
  assert.equal(loader.replaceable, false);
  assert.ok(isClassifiedSource('SteamFix'));
});

test('a SteamFix folder with unlocks outweighs an empty folder, and no other Achievements.ini changes weight', () => {
  const game = makeTempDir('aw-steamfix-weight-');
  const save = path.join(game, 'FreeTP', 'UserData');
  fs.mkdirSync(save, { recursive: true });
  fs.writeFileSync(path.join(save, 'Achievements.ini'), MACHINE_PARTY_INI);
  assert.equal(steam.goldbergSaveWeight(save), 3);
  assert.equal(steam.goldbergSaveWins(save, makeTempDir('aw-steamfix-empty-')), true);

  const other = makeTempDir('aw-steamfix-other-');
  fs.writeFileSync(path.join(other, 'Achievements.ini'), MACHINE_PARTY_INI);
  assert.equal(steam.goldbergSaveWeight(other), -1);
});

// The same sandbox as ali213InstalledSave.test.js: no real profile folder is read.
async function scanInstall(t, { exeListAppid = '', nameResolves = true, unreal = false, realAppid = '' } = {}) {
  const envRoot = makeTempDir('aw-steamfix-env-');
  const root = makeTempDir('aw-steamfix-root-');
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
  // The reporter's games carry no appid file: the title names them.
  t.mock.method(steam, 'findAppidByName', async (name) => (nameResolves && /machine party/i.test(name) ? '4108000' : null));
  const gameDir = path.join(root, 'Machine Party');
  const runDir = unreal ? path.join(gameDir, 'Party', 'Binaries', 'Win64') : gameDir;
  const save = path.join(runDir, 'FreeTP', 'UserData');
  fs.mkdirSync(save, { recursive: true });
  const apiDir = unreal ? path.join(gameDir, 'Engine', 'Binaries', 'ThirdParty', 'Steamworks', 'Steamv157', 'Win64') : gameDir;
  fs.mkdirSync(apiDir, { recursive: true });
  fs.writeFileSync(path.join(apiDir, 'steam_api64.dll'), Buffer.alloc(4096, 1));
  fs.writeFileSync(path.join(runDir, 'SteamFix64.dll'), Buffer.alloc(4096, 2));
  if (unreal) fs.writeFileSync(path.join(runDir, 'Party-Win64-Shipping.exe'), peBytes(4096));
  if (realAppid) fs.writeFileSync(path.join(runDir, 'SteamFix.ini'), `[Main]\r\nFakeAppId=480\r\nRealAppId=${realAppid}\r\n`);
  fs.writeFileSync(path.join(gameDir, 'Machine Party.exe'), peBytes(4096));
  fs.writeFileSync(path.join(save, 'Achievements.ini'), MACHINE_PARTY_INI);
  await libraryDirs.save([root]);
  // The playtime exe mapping the Watchdog wrote for the game, under its real Steam appid.
  const exeList = require('../../app/parser/exeList.js');
  await exeList.save(exeListAppid ? [{ appid: exeListAppid, exe: path.join(gameDir, 'Machine Party.exe'), args: '' }] : []);
  const option = { achievement_source: { steamEmu: true }, steam: { main: null } };

  const found = await achievements.detectInstalledAppids(option);
  const kept = await lastDiscovery.read(lastDiscovery.fileIn(process.env.AW_USER_DATA), await achievements.discoveryKey(option));
  const record = (kept || []).find((entry) => String(entry.appid) === '4108000');
  const sources = record && Array.isArray(record._sources) ? record._sources : record ? [record] : [];
  return { found, save, sources, kept: kept || [], gameDir };
}

test('the library scan reads a SteamFix game from FreeTP\\UserData and tells the Watchdog', async (t) => {
  const { found, save, sources } = await scanInstall(t);

  assert.ok(found.includes('4108000'), `the install is discovered (got: ${found.join(', ')})`);
  const read = sources.find((entry) => entry.data && path.resolve(entry.data.path) === path.resolve(save));
  assert.ok(read, `the SteamFix save is read (got: ${JSON.stringify(sources.map((entry) => entry.data && entry.data.path))})`);
  assert.equal(read.source, 'SteamFix');
  assert.ok(!sources.some((entry) => /GSE Saves/i.test(String(entry.data && entry.data.path))), 'never the GSE folder SteamFix does not write');
  assert.equal(unlocksOf(await steam.getAchievementsFromFile(read.data.path)).length, 3);

  const saveRedirects = require('../../app/util/saveRedirects.js');
  const scenes = saveRedirects.sceneSaves(saveRedirects.redirectsFile(process.env.AW_USER_DATA));
  assert.deepEqual(
    scenes.filter((scene) => path.resolve(scene.dir) === path.resolve(save)),
    [{ dir: path.resolve(save), appid: '4108000', source: 'SteamFix' }]
  );
});

test('an Unreal game with SteamFix beside its real executable is named by SteamFix.ini (#310)', async (t) => {
  const { save, sources, kept, gameDir } = await scanInstall(t, { nameResolves: false, unreal: true, realAppid: '4108000' });

  const read = sources.find((entry) => entry.data && path.resolve(entry.data.path) === path.resolve(save));
  assert.ok(read, `the nested save is read (got: ${JSON.stringify(kept)})`);
  assert.equal(read.source, 'SteamFix');
  assert.equal(kept.length, 1, 'one record, never an Unconfigured twin');
  assert.equal(crackLoaderDetect.detectWorkingCrackLoader(gameDir).name, 'SteamFix');

  const saveRedirects = require('../../app/util/saveRedirects.js');
  const scenes = saveRedirects.sceneSaves(saveRedirects.redirectsFile(process.env.AW_USER_DATA));
  assert.ok(scenes.some((scene) => path.resolve(scene.dir) === path.resolve(save) && scene.appid === '4108000'), 'the Watchdog is told');
});

test('the id SteamFix runs the game under names no game', () => {
  const game = makeTempDir('aw-steamfix-spacewar-');
  fs.writeFileSync(path.join(game, 'SteamFix64.dll'), Buffer.alloc(16));
  assert.equal(userDir.steamFixAppid(game), '');
  fs.writeFileSync(path.join(game, 'SteamFix.ini'), 'RealAppId=480\r\n');
  assert.equal(userDir.steamFixAppid(game), '');
  fs.writeFileSync(path.join(game, 'SteamFix.ini'), 'AppId=480\r\nRealAppId = 3161310\r\n');
  assert.equal(userDir.steamFixAppid(game), '3161310');
});

const MACHINE_PARTY = '4108000';
const shownTwice = (kept) => kept.filter((entry) => String(entry.appid) === MACHINE_PARTY || /machine party/i.test(String(entry.name || '')));

test('an exeList row with the real appid no longer hides a SteamFix folder', async (t) => {
  const { found, save, sources, kept } = await scanInstall(t, { exeListAppid: MACHINE_PARTY });

  assert.ok(found.includes(MACHINE_PARTY), `the install is discovered (got: ${found.join(', ')})`);
  const read = sources.find((entry) => entry.data && path.resolve(entry.data.path) === path.resolve(save));
  assert.ok(read, 'the SteamFix save is read');
  assert.equal(read.source, 'SteamFix');
  assert.equal(shownTwice(kept).length, 1, 'one record, never an Unconfigured twin');
});

test('exeList names the game even when its title matches no Steam app', async (t) => {
  const { found, save, sources, kept } = await scanInstall(t, { exeListAppid: MACHINE_PARTY, nameResolves: false });

  assert.ok(found.includes(MACHINE_PARTY), `the install is discovered (got: ${found.join(', ')})`);
  assert.ok(sources.some((entry) => entry.data && path.resolve(entry.data.path) === path.resolve(save)));
  assert.ok(!kept.some((entry) => entry.source === 'Unconfigured'));
});

test('without an exeList row the SteamFix scan is unchanged', async (t) => {
  const { found, sources } = await scanInstall(t);
  assert.ok(found.includes(MACHINE_PARTY));
  assert.equal(sources.filter((entry) => entry.source === 'SteamFix').length, 1);
});

test('an exeList claim still hides a folder that holds no SteamFix evidence', async (t) => {
  const { gameDir } = await scanInstall(t, { exeListAppid: '999999' });
  const exe = path.join(gameDir, 'Machine Party.exe');
  const scan = () => achievements._internal.scanUnconfiguredInstalls([exe], null, [{ exe, appid: '999999' }]);
  const back = await scan();
  assert.equal(back.length, 1, 'with SteamFix evidence the folder comes back carrying its exeList appid');
  assert.equal(back[0].data.statedAppid, '999999');
  fs.rmSync(path.join(gameDir, 'FreeTP'), { recursive: true, force: true });
  fs.rmSync(path.join(gameDir, 'SteamFix64.dll'));
  assert.deepEqual(await scan(), []);
});
