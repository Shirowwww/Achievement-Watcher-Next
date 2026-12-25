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
const publicDir = path.join(tmp, 'Public');
process.env.PUBLIC = publicDir;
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

test('a save edited in Notepad (byte order mark) still ties the second appid to its game', async () => {
  const game = dishonored({ filedAppid: '217984' });
  const second = saveRecord(game.saves, '217984');
  write(path.join(second.data.path, 'achievements.json'), `\ufeff${JSON.stringify({ Intro: { earned: true, earned_time: 100 } })}`);

  assert.deepEqual(idsOf(await scan(game, [second])), ['205100']);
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

// A games folder with a stray emulator file at its root: 3.13.3-nightly.14 took it for one game and
// gave it the appid of another one inside (Death Stranding 2 became Ace Combat 8, #295).
function sceneGame(root, name, appid) {
  write(path.join(root, name, 'Game.exe'), pe32());
  write(path.join(root, name, 'steam_api64.dll'), 'scene runtime');
  write(path.join(root, name, 'steam_emu.ini'), `[Settings]\r\nAppId=${appid}\r\n`);
}

for (const stray of ['steam_appid.txt', 'steam_settings/steam_appid.txt', 'steam_settings/configs.user.ini']) {
  test(`a stray ${stray} in the games folder does not make it a game`, async () => {
    const root = path.join(tmp, `stray-${stray.replace(/\W/g, '-')}`);
    sceneGame(root, 'Ace Combat 8', '2288340');
    sceneGame(root, 'Death Stranding 2', '3280350');
    write(path.join(root, stray), '3280350');
    const list = await scan({ root });
    assert.deepEqual(list.map((game) => [game.appid, path.basename(game.data.gameDir)]).sort(), [
      ['2288340', 'Ace Combat 8'],
      ['3280350', 'Death Stranding 2'],
    ]);
  });
}

test('games set up with GBE count as games of that folder too', async () => {
  const root = path.join(tmp, 'gbe-library');
  for (const appid of ['730030', '730031']) {
    write(path.join(root, appid, 'Game.exe'), pe32());
    write(path.join(root, appid, 'steam_settings', 'steam_appid.txt'), appid);
  }
  write(path.join(root, 'steam_appid.txt'), '730030');
  assert.deepEqual(idsOf(await scan({ root })), ['730030', '730031']);
});

test('the loader of a folder further down does not rename the game above it', async () => {
  const root = path.join(tmp, 'below');
  write(path.join(root, 'Some Hub', 'steam_appid.txt'), '730020');
  write(path.join(root, 'Some Hub', 'Hub.exe'), pe32());
  sceneGame(path.join(root, 'Some Hub'), 'Bonus Game', '730021');
  assert.deepEqual(idsOf(await scan({ root })), ['730020']);
});

// Ace Combat Zero (#295): a bonus game whose RUNE crack carries the main game's appid. Its real one is
// set by hand, which writes steam_settings\steam_appid.txt, while the crack keeps saving under its own.
function sceneCopy(name, iniAppid) {
  const root = path.join(tmp, `scene-${(copies += 1)}`);
  sceneGame(root, name, iniAppid);
  write(path.join(root, name, 'steam_emu.ini'), `[Settings]\r\nAppId=${iniAppid}\r\n### Game data is stored at %PUBLIC%\\Documents\\Steam\\RUNE\\${iniAppid}\r\n`);
  return { root, dir: path.join(root, name) };
}
function runeSave(appid, names) {
  const dir = path.join(publicDir, 'Documents', 'Steam', 'RUNE', appid);
  write(path.join(dir, 'achievements.ini'), names.map((name, i) => `[${name}]\r\nAchieved=1\r\nUnlockTime=${100 + i}\r\n`).join(''));
  return { appid, source: 'Rune', data: { type: 'file', path: dir } };
}

test('an appid set by hand on a scene crack keeps the unlocks saved under the crack’s own', async () => {
  const game = sceneCopy('Ace Combat Zero', '740010');
  const record = runeSave('740010', ['ACHIEVEMENT_00']);
  appidOverride.set(game.dir, '740011');
  write(path.join(game.dir, 'steam_settings', 'steam_appid.txt'), '740011');

  const list = await scan(game, [record]);

  assert.deepEqual(idsOf(list), ['740011']);
  assert.deepEqual(list[0].data.aliasSavePaths, [record.data.path]);
  assert.equal(links()['740010'], '740011', 'a live unlock goes to that card too');
});

test('a second appid with unlocks in a scene save keeps its card', async () => {
  const game = sceneCopy('Some Game', '740020');
  write(path.join(game.dir, 'steam_appid.txt'), '740021');
  const other = runeSave('740021', ['WIN']);
  assert.deepEqual(idsOf(await scan(game, [other])), ['740020', '740021']);
});

test('an appid set by hand leaves the main game alone when it is installed too', async () => {
  const game = sceneCopy('Bonus Game', '740030');
  sceneGame(game.root, 'Main Game', '740030');
  const record = runeSave('740030', ['MAIN_WIN']);
  appidOverride.set(game.dir, '740031');
  write(path.join(game.dir, 'steam_settings', 'steam_appid.txt'), '740031');
  assert.deepEqual(idsOf(await scan(game, [record])), ['740030', '740031']);
  assert.equal(links()['740030'], undefined);
});

test('an appid set by hand works for a crack that sits in an engine folder', async () => {
  const root = path.join(tmp, 'engine-crack');
  const dir = path.join(root, 'Bonus Game');
  const runtime = path.join(dir, 'bin');
  write(path.join(dir, 'Game.exe'), pe32());
  write(path.join(runtime, 'steam_api64.dll'), 'scene runtime');
  write(path.join(runtime, 'steam_emu.ini'), '[Settings]\r\nAppId=740040\r\n### Game data is stored at %PUBLIC%\\Documents\\Steam\\RUNE\\740040\r\n');
  const record = runeSave('740040', ['WIN']);
  const [found] = await scan({ root });
  appidOverride.set(found.data.gameDir, '740041');
  write(path.join(found.data.gameDir, 'steam_settings', 'steam_appid.txt'), '740041');

  const list = await scan({ root }, [record]);

  assert.deepEqual(idsOf(list), ['740041']);
  assert.deepEqual(list[0].data.aliasSavePaths, [record.data.path]);
});

// Uninstalled, the copy no longer claims its second appid: a game of that id with a card of its own gets its popups back.
test('a second appid is given back once the copy is gone and that id has its own card', async () => {
  const libraryDirs = require('../../app/parser/libraryDirs.js');
  const other = sceneCopy('Other Game', '740052');
  await libraryDirs.save([{ path: other.root, enabled: true }]);
  const file = shortcutSaveIds.idsFile(userData);
  const record = runeSave('740051', ['WIN']);
  const recorded = JSON.stringify({ 740051: '740050', 740053: '740050' });

  write(file, recorded);
  await scanInstalledGoldbergGames([record], { libraryDirs: [other.root], userDirs: [] });
  assert.equal(links()['740051'], '740050', 'a scan of one folder cannot tell the copy is gone');

  await scanInstalledGoldbergGames([record], null);
  assert.equal(links()['740051'], undefined);
  assert.equal(links()['740053'], '740050', 'an id without a card waits for its drive to come back');
});
