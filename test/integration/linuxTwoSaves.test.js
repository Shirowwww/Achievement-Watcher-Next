'use strict';

/*
  A Windows game run through Proton outside its prefix (a non-Steam shortcut) can have two GSE Saves
  folders: the one in this machine's ~/.local/share, left with every achievement locked, and the
  prefix's, where the game really saves. The library must read the second one (#298, Steam Deck).
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

const LINUX_ONLY = { skip: process.platform === 'win32' && 'Linux-only' };
const APPID = '1245621';
const home = makeTempDir('aw-two-saves-');
const userData = path.join(home, 'userData');
const ENV = { HOME: home, AW_USER_DATA: userData };
const CLEARED = ['APPDATA', 'LOCALAPPDATA', 'PUBLIC', 'PROGRAMDATA', 'USERPROFILE', 'XDG_DATA_HOME', 'XDG_CONFIG_HOME'];
const saved = Object.fromEntries([...Object.keys(ENV), ...CLEARED].map((key) => [key, process.env[key]]));
const originalLoad = Module._load;

const list = ['ACH_ONE', 'ACH_TWO', 'ACH_COUNT'].map((name) => ({ name, displayName: name, description: '', hidden: 0, icon: '', icongray: '' }));
const machineSave = path.join(home, '.local', 'share', 'GSE Saves', APPID, 'achievements.json');
const prefix = path.join(home, '.local', 'share', 'Steam', 'steamapps', 'compatdata', '3000000001', 'pfx');
const prefixSave = path.join(prefix, 'drive_c', 'users', 'steamuser', 'AppData', 'Roaming', 'GSE Saves', APPID, 'achievements.json');
const gameDir = path.join(home, 'Games', 'Portable Game');

function write(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
}

let achievements;
let goldberg;
let watchdog;
test.before(async () => {
  if (process.platform === 'win32') return;
  for (const key of CLEARED) delete process.env[key];
  Object.assign(process.env, ENV);
  Module._load = function patchedLoad(request, parent, isMain) {
    if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
    if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
    return originalLoad.call(this, request, parent, isMain);
  };
  fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
  write(path.join(prefix, 'user.reg'), 'WINE REGISTRY Version 2\n');
  write(path.join(gameDir, 'steam_api64.dll'), 'x');
  write(path.join(gameDir, 'steam_settings', 'steam_appid.txt'), APPID);
  write(path.join(gameDir, 'steam_settings', 'achievements.json'), list);
  write(path.join(userData, 'steam_cache', 'schema', 'english', `${APPID}.db`), { name: 'Portable Game', appid: APPID, img: {}, achievement: { total: 3, list } });
  write(machineSave, Object.fromEntries(list.map(({ name }) => [name, { earned: false, earned_time: 0 }])));
  write(prefixSave, { ACH_ONE: { earned: true, earned_time: 1700000000 }, ACH_TWO: { earned: true, earned_time: 1700000100 }, ACH_COUNT: { earned: false, progress: 3, max_progress: 10 } });

  achievements = require('../../app/parser/achievements.js');
  goldberg = require('../../app/parser/goldberg.js');
  watchdog = require('../../app/parser/watchdog.js');
  achievements.initDebug({ isDev: false, userDataPath: userData });
  await require('../../app/parser/libraryDirs.js').save([{ path: path.dirname(gameDir), origin: 'manual', enabled: true }]);
});
test.after(() => {
  Module._load = originalLoad;
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

async function scanGame(importCache) {
  const off = ['legitSteam', 'greenLuma', 'lumaPlay', 'runeUplay', 'gog', 'epic', 'xlln', 'socialClub', 'markerpatch', 'pcports', 'ubisoftOfficial', 'gogOfficial', 'epicOfficial', 'rockstarOfficial', 'psnLibrary', 'rpcs3', 'shadps4', 'kytyps5', 'ps4recomp', 'ps3recomp', 'ps5recomp', 'x360recomp', 'xenia', 'retroAchievements', 'xboxPc', 'ea', 'recomplauncher', 'switchEmu'];
  achievements.forgetInstallScanCache();
  achievements.forgetDiscoveryCache();
  const games = await achievements.makeList(
    {
      achievement: { lang: 'english', showHidden: true, timeMergeRecentFirst: false, mergeDuplicate: true },
      achievement_source: { ...Object.fromEntries(off.map((key) => [key, false])), steamEmu: true, importCache },
      steam: { main: null },
      fastStart: true,
    },
    () => {}
  );
  return games.find((game) => game.appid === APPID);
}

const unlocked = (game) => game.achievement.list.filter((a) => a.Achieved == 1).map((a) => a.name).sort();

test('the prefix save with unlocks is read, not the locked one beside it', LINUX_ONLY, async () => {
  assert.deepEqual(unlocked(await scanGame(false)), ['ACH_ONE', 'ACH_TWO']);
});

test('a remembered copy of the game does not switch it to the locked save', LINUX_ONLY, async () => {
  write(watchdog.baselineFile(userData, APPID), [{ name: 'ACH_ONE', Achieved: true, UnlockTime: 1700000000 }]);
  const game = await scanGame(true);
  assert.deepEqual(unlocked(game), ['ACH_ONE', 'ACH_TWO']);
  assert.equal(Number(game.achievement.list.find((a) => a.name === 'ACH_COUNT').CurProgress), 3);
});

test('the save folder named for a game is the one holding its unlocks', LINUX_ONLY, () => {
  assert.equal(goldberg.saveFolderFor('gbe', APPID, gameDir), path.dirname(prefixSave));
});

test('Game Health reports the save holding the unlocks', LINUX_ONLY, () => {
  const state = goldberg.inspectSaveState(APPID, undefined, null, { userDataRoot: null });
  assert.deepEqual([state.file, state.earned], [prefixSave, 2]);
});

// The shortcut's id names both the prefix and the save folder: the game's own appid has none there.
test('unlocks saved under the shortcut id survive the remembered copy', LINUX_ONLY, async () => {
  const shortcutId = 3000000001;
  const shortcutSave = path.join(path.dirname(path.dirname(prefixSave)), String(shortcutId), 'achievements.json');
  fs.renameSync(path.dirname(prefixSave), path.dirname(shortcutSave));
  const steam = path.join(home, '.local', 'share', 'Steam');
  const id = Buffer.alloc(4);
  id.writeUInt32LE(shortcutId);
  const text = (key, value) => Buffer.from(`\x01${key}\0${value}\0`);
  const vdf = [Buffer.from('\0shortcuts\0\x000\0\x02appid\0'), id, text('exe', `"${path.join(gameDir, 'game.exe')}"`), text('StartDir', `"${gameDir}"`), Buffer.from('\x08\x08\x08')];
  fs.mkdirSync(path.join(steam, 'userdata', '1', 'config'), { recursive: true });
  fs.writeFileSync(path.join(steam, 'userdata', '1', 'config', 'shortcuts.vdf'), Buffer.concat(vdf));
  write(path.join(steam, 'steamapps', 'libraryfolders.vdf'), '"libraryfolders"\n{\n}\n');
  write(path.join(steam, 'ubuntu12_32', 'steam'), 'x');

  assert.deepEqual(unlocked(await scanGame(false)), ['ACH_ONE', 'ACH_TWO']);
  assert.deepEqual(unlocked(await scanGame(true)), ['ACH_ONE', 'ACH_TWO']);
  assert.equal(goldberg.inspectSaveState(APPID, undefined, null, { userDataRoot: userData }).earned, 2);
});
