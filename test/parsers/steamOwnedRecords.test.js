'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') {
    return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  }
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-steam-owned-user-'));
process.env.AW_USER_DATA = userData;
const achievements = require('../../app/parser/achievements.js');
const steam = require('../../app/parser/steam.js');

const { dropSteamOwnedRecords } = achievements._internal;

fs.mkdirSync(path.join(userData, 'logs'), { recursive: true });
achievements.initDebug({ isDev: false, userDataPath: userData });

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-steam-owned-'));
const makeDir = (...parts) => {
  const dir = path.join(root, ...parts);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

// Steam's manifest names this folder; the dll in it is Valve's.
const gmod = makeDir('Steam', 'steamapps', 'common', 'GarrysMod');
fs.writeFileSync(path.join(gmod, 'steam_appid.txt'), '4000');
fs.writeFileSync(path.join(gmod, 'steam_api64.dll'), Buffer.from('MZ...SteamAPI_Init...'));
fs.writeFileSync(
  path.join(root, 'Steam', 'steamapps', 'appmanifest_4000.acf'),
  '"AppState"\n{\n\t"appid"\t\t"4000"\n\t"installdir"\t\t"GarrysMod"\n}\n'
);

// Same appid, cracked in place: the manifest still claims it, but the dll was replaced.
const inPlace = makeDir('Steam', 'steamapps', 'common', 'Cracked');
fs.writeFileSync(path.join(inPlace, 'steam_api64.dll'), Buffer.from('MZ...steam_settings/achievements.json...'));

const elsewhere = makeDir('Jeux', 'Some Repack');

const installs = new Map([
  ['4000', { name: "Garry's Mod", gameDir: gmod }],
  ['500', { name: 'Cracked In Place', gameDir: inPlace }],
  ['600', { name: 'Uninstalled', gameDir: path.join(root, 'Steam', 'steamapps', 'common', 'Gone') }],
  ['700', { name: 'Owned And Repacked', gameDir: gmod }],
]);

const originalScan = steam.scanLocalInstalls;
const stubInstalls = (value) => {
  steam.scanLocalInstalls = async () => {
    if (value instanceof Error) throw value;
    return value;
  };
};

test.after(() => {
  steam.scanLocalInstalls = originalScan;
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(userData, { recursive: true, force: true });
});

/*
  Skipping the install folder is not enough: an emulator save folder is a source of its own, so one
  left behind for a Steam game keeps listing it with no install folder attached - the "steam_api not
  found" Garry's Mod entry.
*/
test('a leftover emulator save cannot resurrect a game Steam installed', async () => {
  stubInstalls(installs);
  const records = [
    { appid: '4000', source: 'Goldberg', data: { type: 'file', path: 'C:/Users/x/AppData/Roaming/GSE Saves/4000' } },
    { appid: '500', source: 'GBE Fork', data: { type: 'file', gameDir: inPlace } },
    { appid: '600', source: 'Goldberg', data: { type: 'file', path: 'C:/Users/x/AppData/Roaming/GSE Saves/600' } },
    { appid: '700', source: 'GBE Fork', data: { type: 'file', gameDir: elsewhere } },
    { appid: '999', source: 'Goldberg', data: { type: 'file', path: 'C:/Users/x/AppData/Roaming/GSE Saves/999' } },
  ];

  const kept = await dropSteamOwnedRecords(records, false);
  assert.deepEqual(
    kept.map((r) => r.appid),
    ['500', '600', '700', '999'],
    'only the phantom save folder of an installed Steam game is dropped'
  );

  // With official Steam games shown, nothing is filtered - the game is meant to be in the library.
  assert.equal((await dropSteamOwnedRecords(records, true)).length, records.length);
});

/*
  #211: Steam games played through GBE (a copy elsewhere, or a steamclient loader beside Valve's dll)
  keep their unlocks in GSE Saves. Those are the emulator data the user turned on, not a leftover:
  only a save with nothing earned is still hidden with official Steam games off.
*/
test("an emulator save that holds an earned achievement stays, even for a game Steam installed", async () => {
  stubInstalls(installs);
  const save = (appid, unlocks) => {
    const dir = makeDir('GSE Saves', appid);
    fs.writeFileSync(path.join(dir, 'achievements.json'), JSON.stringify(unlocks));
    return dir;
  };
  const records = [
    { appid: '4000', source: 'GBE Fork', data: { type: 'file', path: save('4000', { ACH_WIN: { earned: true, earned_time: 1795000000 } }) } },
    { appid: '700', source: 'GBE Fork', data: { type: 'file', gameDir: gmod, path: save('700', { ACH_WIN: { earned: true, earned_time: 1795000000 } }) } },
    { appid: '4000', source: 'Goldberg', data: { type: 'file', path: save('4001', { ACH_WIN: { earned: false, earned_time: 0 } }) } },
  ];
  const kept = await dropSteamOwnedRecords(records, false);
  assert.deepEqual(
    kept.map((r) => r.data.path),
    [records[0].data.path, records[1].data.path],
    'a save with an unlock is kept, beside the Steam folder or not; one with none is still a leftover'
  );
});

/*
  GreenLuma keeps its unlocks in the registry, for a game installed under steamapps like a bought one.
  Its flag at 0 is the player turning tracking on there, so only the account's own list outweighs it.
*/
test('a GreenLuma game Steam installed stays: its unlocks, or its flag unless the account owns it', async (t) => {
  stubInstalls(installs);
  const greenluma = require('../../app/parser/greenluma.js');
  const originals = { scan: greenluma.scan, getAchievements: greenluma.getAchievements };
  t.after(() => Object.assign(greenluma, originals));
  greenluma.getAchievements = async (hive, key) => {
    if (!key.includes('earned')) throw 'No achievement found in registry';
    return [{ id: 'ACH_WIN', Achieved: 1, UnlockTime: 1795000000 }];
  };
  const record = (appid, name, tracked) => ({ appid, source: 'GreenLuma 2025', data: { type: 'reg', root: 'HKCU', path: name, host: 'local', tracked } });
  const records = [record('4000', 'flag', true), record('700', 'earned', false), record('4000', 'neither', false)];
  greenluma.scan = async () => records;
  const kept = async () => (await dropSteamOwnedRecords(records, false)).map((r) => r.data.path);
  assert.deepEqual(await kept(), ['flag', 'earned']);
  const listed = await achievements.detectRegistryAppids({ achievement_source: { greenLuma: true, legitSteam: 0 }, steam: { main: null } });
  assert.ok(listed.includes('4000') && listed.includes('700'), 'through the whole discovery');

  const account = path.join(userData, 'steam_cache', 'library.json');
  fs.mkdirSync(path.dirname(account), { recursive: true });
  fs.writeFileSync(account, JSON.stringify({ owned: [4000, 700] }));
  t.after(() => fs.rmSync(account));
  assert.deepEqual(await kept(), ['earned'], 'bought games are hidden, their registry unlocks never');
});

test('a GreenLuma game kept in the library is timed from the folder Steam installed it in', async (t) => {
  const steamLibrary = require('../../app/parser/steamLibrary.js');
  const gameIndex = require('../../app/parser/gameIndex.js');
  const { writePe } = require('../helpers/fakePe.js');
  const saved = { installDirOf: steamLibrary.installDirOf, getGameData: steam.getGameData };
  t.after(() => {
    steamLibrary.installDirOf = saved.installDirOf;
    steam.getGameData = saved.getGameData;
  });
  const dir = makeDir('Steam', 'steamapps', 'common', 'The Alters');
  writePe(path.join(dir, 'TheAlters.exe'), 4096);
  steamLibrary.installDirOf = (appid) => (String(appid) === '1601570' ? dir : '');
  steam.getGameData = async () => ({ name: 'The Alters', appid: '1601570', img: {}, achievement: { total: 1, list: [{ name: 'A', displayName: 'A' }] } });
  const record = { appid: '1601570', source: 'GreenLuma 2025', data: { type: 'reg', root: 'HKCU', path: 'none', host: 'local', tracked: true } };
  const option = { achievement: { lang: 'english' }, achievement_source: {}, steam: {}, fastStart: true };
  const game = await achievements.getSavedAchievementsForAppid(option, record, [record]);
  const row = gameIndex.get('1601570');
  assert.equal(row && path.resolve(row.exePath), path.join(dir, 'TheAlters.exe'));
  assert.equal(row.source, 'GreenLuma 2025', 'not an official Steam row, which the Watchdog would ignore');
  assert.equal(game.installed, true);
  assert.equal(game.exe, undefined, 'Steam starts it, not Play');
  const again = await achievements.getSavedAchievementsForAppid(option, record, [record]);
  assert.equal(again.installed, true, 'read once more in the same session');
});

test('an unreadable Steam install list never empties the library', async () => {
  const records = [{ appid: '4000', source: 'Goldberg', data: { type: 'file' } }];
  stubInstalls(new Error('registry unavailable'));
  assert.equal((await dropSteamOwnedRecords(records, false)).length, 1);
  stubInstalls(new Map());
  assert.equal((await dropSteamOwnedRecords(records, false)).length, 1);
});
