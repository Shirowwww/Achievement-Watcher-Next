'use strict';

/*
  "Remember seen unlocks": a game AW saw unlocks for stays in the library once its folder is deleted,
  with those unlocks and its own list. The reported case is Astro Bot run through RecompLauncher
  (AstroHybrid, a PS5 port), whose list and unlocks both lived in the deleted folder.
*/
require('../helpers/offline.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const { fileURLToPath } = require('node:url');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const ps5Fixture = require('../helpers/ps5Recomp.js');

const temp = makeTempDir('aw-remember-seen-');
const userData = path.join(temp, 'userData');
const ENV_KEYS = ['AW_USER_DATA', 'APPDATA', 'LOCALAPPDATA', 'PUBLIC', 'PROGRAMDATA', 'USERPROFILE'];
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
process.env.AW_USER_DATA = userData;
process.env.APPDATA = path.join(temp, 'AppData');
process.env.LOCALAPPDATA = path.join(temp, 'LocalAppData');
process.env.PUBLIC = path.join(temp, 'Public');
process.env.PROGRAMDATA = path.join(temp, 'ProgramData');
process.env.USERPROFILE = temp;
fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
const libraryDirs = require('../../app/parser/libraryDirs.js');
const kyty = require('../../app/parser/kytyps5.js');
const watchdog = require('../../app/parser/watchdog.js');
const rememberedGames = require('../../app/parser/rememberedGames.js');
const gogUniverseLan = require('../../app/parser/gogUniverseLan.js');
const achievementReset = require('../../app/parser/achievementReset.js');
const achievementRelock = require('../../app/parser/achievementRelock.js');

achievements.initDebug({ isDev: false, userDataPath: userData });
kyty.setIconRoot(path.join(userData, 'icon_cache', 'kytyps5'));
test.after(() => {
  Module._load = originalLoad;
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

// Every source off but the PS5 ports and, when asked, the Watchdog cache.
function optionWith(importCache) {
  const sources = {};
  for (const key of ['legitSteam', 'steamEmu', 'greenLuma', 'lumaPlay', 'runeUplay', 'gog', 'epic', 'xlln', 'socialClub', 'markerpatch', 'pcports', 'ubisoftOfficial', 'gogOfficial', 'epicOfficial', 'rockstarOfficial', 'psnLibrary', 'rpcs3', 'shadps4', 'kytyps5', 'ps4recomp', 'ps3recomp', 'x360recomp', 'xenia', 'retroAchievements', 'xboxPc', 'ea', 'recomplauncher']) {
    sources[key] = false;
  }
  return {
    achievement: { lang: 'english', showHidden: true, timeMergeRecentFirst: false, mergeDuplicate: true },
    achievement_source: { ...sources, ps5recomp: true, importCache },
    steam: { main: null },
    fastStart: true,
  };
}

async function scanLibrary(option) {
  achievements.forgetInstallScanCache();
  achievements.forgetDiscoveryCache();
  const games = await achievements.makeList(option, () => {});
  return Array.isArray(games) ? games : [];
}

const unlockedNames = (game) => game.achievement.list.filter((a) => a.Achieved == 1).map((a) => a.name).sort();

async function installAstroBot(name) {
  const library = makeTempDir(`aw-remember-${name}-library-`);
  const install = path.join(library, 'Astro Bot');
  const dumps = makeTempDir(`aw-remember-${name}-dumps-`);
  ps5Fixture.makeLauncherInstall(install, dumps, { unlocks: { 1: 1793000000, 2: 1793000500 } });
  await libraryDirs.save([{ path: library, origin: 'manual', enabled: true }]);
  return { install, dumps };
}

function removeRemembered() {
  fs.rmSync(path.join(userData, 'steam_cache'), { recursive: true, force: true });
}

test('an Astro Bot port whose folder is deleted stays with its unlocks and its own list', async () => {
  removeRemembered();
  const option = optionWith(true);
  const { install, dumps } = await installAstroBot('on');

  const before = (await scanLibrary(option)).find((game) => game.appid === ps5Fixture.APPID);
  assert.ok(before, 'the installed port is listed');
  assert.deepEqual(unlockedNames(before), ['1', '2']);
  assert.equal(rememberedGames.isRecorded(userData, ps5Fixture.APPID), true, 'shown with unlocks, so noted');

  fs.rmSync(install, { recursive: true, force: true });
  fs.rmSync(dumps, { recursive: true, force: true });

  const after = (await scanLibrary(option)).find((game) => game.appid === ps5Fixture.APPID);
  assert.ok(after, "the deleted port is still in the library");
  assert.equal(after.name, before.name);
  assert.equal(after.achievement.total, before.achievement.total);
  assert.deepEqual(unlockedNames(after), ['1', '2']);
  const firstSteps = after.achievement.list.find((a) => a.name === '1');
  assert.equal(firstSteps.displayName, 'First Steps');
  assert.equal(firstSteps.description, 'Finish the tutorial');
  assert.equal(firstSteps.UnlockTime, 1793000000, 'the unlock date is remembered too');
  assert.equal(firstSteps.icon, before.achievement.list.find((a) => a.name === '1').icon);
  assert.ok(fs.existsSync(fileURLToPath(firstSteps.icon)), 'the cached trophy picture is kept');
  assert.equal(after.installed, false);
});

test('with "Remember seen unlocks" off, a deleted port leaves the library and nothing is kept', async () => {
  removeRemembered();
  const option = optionWith(false);
  const { install, dumps } = await installAstroBot('off');

  assert.ok((await scanLibrary(option)).some((game) => game.appid === ps5Fixture.APPID), 'the installed port is listed');
  assert.equal(fs.existsSync(watchdog.baselineFile(userData, ps5Fixture.APPID)), false, 'nothing remembered while the setting is off');

  fs.rmSync(install, { recursive: true, force: true });
  fs.rmSync(dumps, { recursive: true, force: true });

  assert.equal((await scanLibrary(option)).some((game) => game.appid === ps5Fixture.APPID), false);
});

test('after the update, old cache entries with unlocks do not come back, only games AW shows from now on', async () => {
  removeRemembered();
  const appid = 'recomplauncher-old-game';
  const game = { name: 'Old Game', appid, img: {}, achievement: { list: [{ name: '1', displayName: 'One', Achieved: true, UnlockTime: 5 }] } };
  // Kept files from before the index existed: a list and unlocks, no index entry.
  assert.equal(rememberedGames.remember({ userDataPath: userData, lang: 'english', appid, game }), true);
  fs.writeFileSync(watchdog.baselineFile(userData, '1245620'), JSON.stringify([{ name: 'ACH_ONE', Achieved: true, UnlockTime: 1 }]));

  const games = await scanLibrary(optionWith(true));
  assert.equal(games.some((g) => g.appid === appid || g.appid === '1245620'), false);
  assert.equal(rememberedGames.isRecorded(userData, appid), false);
});

test('a remembered game with no unlock left is a ghost and goes away', async () => {
  removeRemembered();
  const appid = 'ps5recomp-PPSA99999';
  const game = { name: 'Ghost', appid, img: {}, achievement: { list: [{ name: '1', displayName: 'One', Achieved: true, UnlockTime: 5 }] } };
  assert.equal(rememberedGames.remember({ userDataPath: userData, lang: 'english', appid, game }), true);
  fs.writeFileSync(watchdog.baselineFile(userData, appid), JSON.stringify([{ name: '1', Achieved: false, UnlockTime: 0 }]));
  // A Steam game's baseline with nothing unlocked, the uninstalled kind.
  fs.writeFileSync(watchdog.baselineFile(userData, '480'), JSON.stringify([{ name: 'ACH_WIN', Achieved: false }]));

  const games = await scanLibrary(optionWith(true));
  assert.equal(games.some((g) => g.appid === appid || g.appid === '480'), false);
});

test('a Steam emulator game whose save is gone stays with the unlocks the Watchdog saw', async () => {
  removeRemembered();
  const schemaDir = path.join(userData, 'steam_cache', 'schema', 'english');
  fs.mkdirSync(schemaDir, { recursive: true });
  const list = [
    { name: 'ACH_ONE', displayName: 'One', description: 'First', hidden: 0, icon: '', icongray: '' },
    { name: 'ACH_TWO', displayName: 'Two', description: 'Second', hidden: 0, icon: '', icongray: '' },
  ];
  fs.writeFileSync(path.join(schemaDir, '1245620.db'), JSON.stringify({ name: 'ELDEN RING', appid: '1245620', img: {}, achievement: { total: 2, list } }));
  fs.mkdirSync(watchdog.baselineDir(userData), { recursive: true });
  fs.writeFileSync(watchdog.baselineFile(userData, '1245620'), JSON.stringify([{ name: 'ACH_TWO', Achieved: true, UnlockTime: 1700000000 }]));
  assert.equal((await scanLibrary(optionWith(true))).some((g) => g.appid === '1245620'), false, 'an old cache entry AW never showed stays out');

  // What a scan that showed the game with its save notes.
  assert.equal(rememberedGames.record(userData, '1245620'), true);
  const game = (await scanLibrary(optionWith(true))).find((g) => g.appid === '1245620');
  assert.ok(game, 'the game is still listed');
  assert.equal(game.name, 'ELDEN RING');
  assert.deepEqual(unlockedNames(game), ['ACH_TWO']);
  assert.equal((await scanLibrary(optionWith(false))).some((g) => g.appid === '1245620'), false, 'and only while the setting is on');
});

test('a Steam emulator game only the library ever read keeps its unlocks once its save is gone', async (t) => {
  removeRemembered();
  const appid = '1245622';
  const save = path.join(process.env.APPDATA, 'GSE Saves', appid);
  t.after(() => fs.rmSync(save, { recursive: true, force: true }));
  fs.mkdirSync(save, { recursive: true });
  const saveFile = path.join(save, 'achievements.json');
  const write = (unlocks) => fs.writeFileSync(saveFile, JSON.stringify(Object.fromEntries(Object.entries(unlocks).map(([name, time]) => [name, { earned: true, earned_time: time }]))));
  write({ ACH_ONE: 1700000000, ACH_TWO: 1700000100 });
  const schemaDir = path.join(userData, 'steam_cache', 'schema', 'english');
  fs.mkdirSync(schemaDir, { recursive: true });
  const list = ['ACH_ONE', 'ACH_TWO', 'ACH_THREE'].map((name) => ({ name, displayName: name, description: '', hidden: 0, icon: '', icongray: '' }));
  fs.writeFileSync(path.join(schemaDir, `${appid}.db`), JSON.stringify({ name: 'Save Only', appid, img: {}, achievement: { total: 3, list } }));
  const option = optionWith(true);
  option.achievement_source.steamEmu = true;
  const card = async (opts = option) => (await scanLibrary(opts)).find((game) => game.appid === appid);

  assert.deepEqual(unlockedNames(await card()), ['ACH_ONE', 'ACH_TWO']);
  assert.equal(fs.existsSync(watchdog.baselineFile(userData, appid)), false, "the Watchdog's baseline is its own: an unlock written there would never be announced");
  // An unlock the Watchdog then followed, at the time it saw it.
  fs.writeFileSync(watchdog.baselineFile(userData, appid), JSON.stringify([{ name: 'ACH_TWO', Achieved: true, UnlockTime: 1700000200 }, { name: 'ACH_THREE', Achieved: true, UnlockTime: 1700000300 }]));

  fs.rmSync(save, { recursive: true, force: true });
  const kept = await card();
  assert.ok(kept, 'the game is still listed');
  const times = Object.fromEntries(kept.achievement.list.filter((entry) => entry.Achieved).map((entry) => [entry.name, Number(entry.UnlockTime)]));
  assert.deepEqual(times, { ACH_ONE: 1700000000, ACH_TWO: 1700000100, ACH_THREE: 1700000300 }, 'both records count, at the earliest time');
  assert.equal(await card({ ...option, achievement_source: { ...option.achievement_source, importCache: false } }), undefined, 'and only while the setting is on');

  // Started over: what is remembered follows the new save, and a relock or a reset reaches it.
  fs.rmSync(watchdog.baselineFile(userData, appid));
  fs.mkdirSync(save, { recursive: true });
  write({ ACH_THREE: 1800000000, ACH_ONE: 1800000100 });
  const again = await card();
  achievementReset.setUserDataPath(userData);
  assert.equal(achievementRelock.run(achievementRelock.plan(again, 'ACH_ONE', { gameRunning: false }), { gameRunning: false }).ok, true);
  assert.deepEqual((await watchdog.getAchievements(appid)).filter((entry) => entry.Achieved).map((entry) => entry.name), ['ACH_THREE']);
  const reset = achievementReset.run(achievementReset.plan(await card()));
  assert.equal(reset.ok, true);
  assert.equal(fs.existsSync(watchdog.seenFile(userData, appid)), false);
  fs.rmSync(save, { recursive: true, force: true });
  assert.equal(await card(), undefined, 'nothing comes back after a reset');
  assert.deepEqual(achievementReset.restore(appid, reset.backupId).errors, []);
  assert.deepEqual(unlockedNames(await card()), ['ACH_THREE'], 'and its backup brings it back');
});

test("a GOG game's own number is never kept, it would come back as the Steam game of that number", async (t) => {
  removeRemembered();
  const gogAppId = '1207658924';
  const gameDir = makeTempDir('aw-remember-gog-');
  fs.writeFileSync(path.join(gameDir, 'game.exe'), 'x');
  const saves = path.join(temp, 'GogLocal');
  const ini = gogUniverseLan.achievementsIniPath({ localAppData: saves, gogAppId });
  fs.mkdirSync(path.dirname(ini), { recursive: true });
  fs.writeFileSync(ini, '[first_win]\nDescription=Win once\nUnlocked=true\nUnlockTime=1700000000\n');
  t.after(() => fs.rmSync(saves, { recursive: true, force: true }));
  const record = { appid: gogAppId, source: 'gog', name: 'Old GOG Game', data: { type: 'gogUniverseLan', title: 'Old GOG Game', gogAppId, gameDir, path: path.dirname(ini), localAppData: saves } };
  const game = await achievements.getSavedAchievementsForAppid(optionWith(true), record, [record]);
  assert.equal(game.achievement.unlocked, 1);
  assert.equal(fs.existsSync(watchdog.seenFile(userData, gogAppId)), false);
});

test('an achievement is relocked in what is remembered when the installed game lost its save', async () => {
  removeRemembered();
  achievementReset.setUserDataPath(userData);
  const appid = '1245623';
  const library = makeTempDir('aw-remember-lost-save-');
  const root = path.join(library, 'Lost Save');
  const save = path.join(root, 'saves', appid, 'achievements.json');
  const write = (file, data) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data));
  };
  const list = ['ACH_ONE', 'ACH_TWO'].map((name) => ({ name, displayName: name, description: '', hidden: 0, icon: '', icongray: '' }));
  write(path.join(root, 'steam_settings', 'steam_appid.txt'), appid);
  write(path.join(root, 'steam_settings', 'achievements.json'), list);
  write(path.join(root, 'steam_settings', 'configs.user.ini'), '[user::saves]\nlocal_save_path=./saves\n');
  write(path.join(root, 'steam_api64.dll'), 'x');
  write(save, { ACH_ONE: { earned: true, earned_time: 1700000000 }, ACH_TWO: { earned: true, earned_time: 1700000100 } });
  write(path.join(userData, 'steam_cache', 'schema', 'english', `${appid}.db`), { name: 'Lost Save', appid, img: {}, achievement: { total: 2, list } });
  await libraryDirs.save([{ path: library, origin: 'manual', enabled: true }]);
  const option = optionWith(true);
  option.achievement_source.steamEmu = true;
  const card = async () => (await scanLibrary(option)).find((game) => game.appid === appid);
  assert.deepEqual(unlockedNames(await card()), ['ACH_ONE', 'ACH_TWO']);

  fs.rmSync(path.join(root, 'saves'), { recursive: true });
  const relocked = achievementRelock.run(achievementRelock.plan(await card(), 'ACH_ONE', { gameRunning: false }), { gameRunning: false });
  assert.equal(relocked.ok, true);
  assert.deepEqual(unlockedNames(await card()), ['ACH_TWO']);
});

test('a remembered game found by its install still reads its own save and counters (#298)', async () => {
  removeRemembered();
  const appid = '1245621';
  const library = makeTempDir('aw-remember-portable-library-');
  const settings = path.join(library, 'Portable Game', 'steam_settings');
  const saves = path.join(library, 'Portable Game', 'saves', appid);
  fs.mkdirSync(settings, { recursive: true });
  fs.mkdirSync(saves, { recursive: true });
  const list = ['ACH_ONE', 'ACH_TWO', 'ACH_COUNT'].map((name) => ({ name, displayName: name, description: '', hidden: 0, icon: '', icongray: '' }));
  fs.writeFileSync(path.join(settings, 'steam_appid.txt'), appid);
  fs.writeFileSync(path.join(settings, 'achievements.json'), JSON.stringify(list));
  fs.writeFileSync(path.join(settings, 'configs.user.ini'), '[user::saves]\nlocal_save_path=./saves\n');
  fs.writeFileSync(
    path.join(saves, 'achievements.json'),
    JSON.stringify({ ACH_ONE: { earned: true, earned_time: 1700000000 }, ACH_TWO: { earned: true, earned_time: 1700000100 }, ACH_COUNT: { earned: false, progress: 3, max_progress: 10 } })
  );
  fs.writeFileSync(path.join(library, 'Portable Game', 'steam_api64.dll'), 'x');
  const schemaDir = path.join(userData, 'steam_cache', 'schema', 'english');
  fs.mkdirSync(schemaDir, { recursive: true });
  fs.writeFileSync(path.join(schemaDir, `${appid}.db`), JSON.stringify({ name: 'Portable Game', appid, img: {}, achievement: { total: 3, list } }));
  await libraryDirs.save([{ path: library, origin: 'manual', enabled: true }]);
  const option = optionWith(true);
  option.achievement_source.steamEmu = true;

  const check = async (label) => {
    const game = (await scanLibrary(option)).find((g) => g.appid === appid);
    assert.ok(game, `${label}: listed`);
    assert.deepEqual(unlockedNames(game), ['ACH_ONE', 'ACH_TWO'], label);
    const counter = game.achievement.list.find((a) => a.name === 'ACH_COUNT');
    assert.deepEqual([Number(counter.CurProgress), Number(counter.MaxProgress)], [3, 10], label);
  };
  await check('first scan');
  // The Watchdog's older copy: one unlock, no counter.
  fs.mkdirSync(watchdog.baselineDir(userData), { recursive: true });
  fs.writeFileSync(watchdog.baselineFile(userData, appid), JSON.stringify([{ name: 'ACH_ONE', Achieved: true, UnlockTime: 1700000000 }]));
  await check('with a remembered copy');

  fs.rmSync(path.join(library, 'Portable Game', 'saves'), { recursive: true, force: true });
  const lost = (await scanLibrary(option)).find((g) => g.appid === appid);
  assert.deepEqual(unlockedNames(lost), ['ACH_ONE', 'ACH_TWO'], 'the save gone, everything AW showed is still there');
  assert.deepEqual(unlockedNames((await scanLibrary({ ...option, achievement_source: { ...option.achievement_source, importCache: false } })).find((g) => g.appid === appid)), [], 'only while the setting is on');
});

test('the Watchdog cache lists namespaced ids holding an unlock, never an unsafe or empty one', async () => {
  removeRemembered();
  const dir = watchdog.baselineDir(userData);
  fs.mkdirSync(dir, { recursive: true });
  const unlocked = JSON.stringify([{ name: 'A', Achieved: true, UnlockTime: 1 }]);
  fs.writeFileSync(path.join(dir, '1245620.db'), unlocked);
  fs.writeFileSync(path.join(dir, 'recomplauncher-astro-hybrid.db'), unlocked);
  fs.writeFileSync(path.join(dir, 'nothing-yet.db'), JSON.stringify([{ name: 'A', Achieved: false }]));
  fs.writeFileSync(path.join(dir, 'broken.db'), '{');
  fs.writeFileSync(path.join(dir, '1245620.db.123-abcd.tmp'), unlocked);
  watchdog.setUserDataPath(userData);

  const ids = (await watchdog.scan()).map((record) => record.appid).sort();
  assert.deepEqual(ids, ['1245620', 'recomplauncher-astro-hybrid']);
});

test('a Steam id is never written to the schema cache as a remembered game', () => {
  removeRemembered();
  const game = { name: 'Steam Game', appid: '1245620', img: {}, achievement: { list: [{ name: 'A', Achieved: true }] } };
  assert.equal(rememberedGames.remember({ userDataPath: userData, lang: 'english', appid: '1245620', game }), false);
  assert.equal(rememberedGames.remember({ userDataPath: userData, lang: 'english', appid: '../../cfg/options', game }), false);
  assert.equal(fs.existsSync(path.join(userData, 'steam_cache')), false);
});
