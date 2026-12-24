'use strict';

/*
  One copy listed as two games. Dishonored RHCP (24/12/2026): the ColdClient loader says AppId=205100,
  the crack's steam_appid.txt says 217980, so the unlocks went to one card and an empty one stayed.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const Module = require('node:module');
const { makeTempDir } = require('../helpers/tempDir');

const tmp = makeTempDir('aw-second-appid-');
const userData = path.join(tmp, 'userData');
fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });

const originalLoad = Module._load;
Module._load = function patchedLoad(request) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null, on() {}, send() {} } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return { app: { getPath: () => userData } };
  return originalLoad.apply(this, arguments);
};
const achievements = require('../../app/parser/achievements.js');
Module._load = originalLoad;
achievements.initDebug({ isDev: false, userDataPath: userData });

const appidOverride = require('../../app/parser/appidOverride.js');
const shortcutSaveIds = require('../../app/util/shortcutSaveIds.js');
const { scanInstalledGoldbergGames } = achievements._internal;

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

function pe32() {
  const bytes = Buffer.alloc(512);
  bytes.write('MZ', 0, 'latin1');
  bytes.writeUInt32LE(0x80, 0x3c);
  bytes.write('PE\0\0', 0x80, 'latin1');
  bytes.writeUInt16LE(0x14c, 0x84);
  return bytes;
}

let copies = 0;
// The files of that release, its saves kept in the copy so each test has its own GSE folder.
function dishonored({ loaderAppid = '205100', filedAppid = '217980' } = {}) {
  const root = path.join(tmp, `library-${(copies += 1)}`);
  const dir = path.join(root, 'Dishonored RHCP');
  const settings = path.join(dir, 'steam_settings');
  const saves = path.join(dir, 'GSE Saves');
  write(path.join(dir, 'Binaries', 'Win32', 'Dishonored.exe'), pe32());
  write(path.join(dir, 'Launcher.exe'), Buffer.concat([pe32(), Buffer.from('ColdClientLoader.ini')]));
  write(path.join(dir, 'steamclient.dll'), Buffer.concat([pe32(), Buffer.from('steam_settings')]));
  write(path.join(dir, 'ColdClientLoader.ini'), `[SteamClient]\r\nExe=Binaries/Win32/Dishonored.exe\r\nAppId=${loaderAppid}\r\n`);
  write(path.join(settings, 'steam_appid.txt'), filedAppid);
  write(path.join(settings, 'achievements.json'), JSON.stringify([{ name: 'Intro' }, { name: 'Ghost' }]));
  write(path.join(settings, 'configs.user.ini'), `[user::saves]\nlocal_save_path=${saves}\n`);
  return { root, dir, saves };
}

const saveRecord = (saves, appid) => ({ appid, source: 'GBE Fork', data: { type: 'file', path: path.join(saves, appid) } });
const seedSave = (record, unlocks) => write(path.join(record.data.path, 'achievements.json'), JSON.stringify(unlocks));

async function scan(game, data = []) {
  const added = await scanInstalledGoldbergGames(data, { libraryDirs: [game.root], userDirs: [] });
  return data.concat(added);
}
const idsOf = (list) => list.map((game) => game.appid).sort();
const links = () => shortcutSaveIds.read(shortcutSaveIds.idsFile(userData));

test('the copy is one game, under the appid its loader gives it', async () => {
  const game = dishonored();
  const second = saveRecord(game.saves, '217980');
  seedSave(second, { Intro: { earned: true, earned_time: 100 } });

  const list = await scan(game, [second]);

  assert.deepEqual(idsOf(list), ['205100']);
  assert.deepEqual(list[0].data.aliasSavePaths, [second.data.path], 'an unlock made without the loader still counts');
  assert.equal(links()['217980'], '205100', 'the Watchdog is told too');
  assert.deepEqual(idsOf(await scan(game)), ['205100'], 'and the next scan agrees');
  assert.equal(links()['217980'], '205100');
});

test('a second appid whose save belongs to another game keeps its card', async () => {
  const game = dishonored({ filedAppid: '1172380' });
  const other = saveRecord(game.saves, '1172380');
  seedSave(other, { JediMaster: { earned: true, earned_time: 100 } });

  assert.deepEqual(idsOf(await scan(game, [other])), ['1172380', '205100']);
  assert.equal(links()['1172380'], undefined);
});

test('a card whose unlocks sit in another folder is never dropped', async () => {
  const game = dishonored({ filedAppid: '217982' });
  const elsewhere = saveRecord(path.join(tmp, 'roaming', 'GSE Saves'), '217982');
  seedSave(elsewhere, { Intro: { earned: true, earned_time: 100 } });
  assert.deepEqual(idsOf(await scan(game, [elsewhere])), ['205100', '217982']);
});

test('a second appid the Steam account owns keeps its card', async () => {
  const game = dishonored({ filedAppid: '217990' });
  const owned = { appid: '217990', source: 'Steam', data: { type: 'steamAPI', installed: true } };
  assert.deepEqual(idsOf(await scan(game, [owned])), ['205100', '217990']);
});

test('an appid set by hand wins over the loader’s', async () => {
  const game = dishonored();
  appidOverride.set(game.dir, '217980');
  assert.deepEqual(idsOf(await scan(game)), ['217980']);
});

test('a loader ini left without its loader names nothing', async () => {
  const game = dishonored({ filedAppid: '217981' });
  fs.rmSync(path.join(game.dir, 'Launcher.exe'));
  assert.deepEqual(idsOf(await scan(game)), ['217981']);
});

test('a scene crack runs under its ini, whatever steam_appid.txt was left beside it', async () => {
  const root = path.join(tmp, 'scene');
  const dir = path.join(root, 'Some Game');
  write(path.join(dir, 'Game.exe'), pe32());
  write(path.join(dir, 'steam_api.dll'), 'scene runtime');
  write(path.join(dir, 'steam_emu.ini'), '[Settings]\r\nAppId=730010\r\n');
  write(path.join(dir, 'steam_appid.txt'), '730011');
  assert.deepEqual(idsOf(await scan({ root })), ['730010']);
});
