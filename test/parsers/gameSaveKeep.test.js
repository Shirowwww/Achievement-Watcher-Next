'use strict';

/*
  FINAL FANTASY RESONANCE (3259780), 23/12/2026: the crack was replaced, GBE gave the game another
  Steam ID, and 9 hours of play seemed gone. The saves were still there, under the old ID's folder.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

const locations = require('../../app/util/gameSaveLocations.js');
const keep = require('../../app/util/gameSaveKeep.js');
const goldberg = require('../../app/parser/goldberg.js');

const tmp = makeTempDir('aw-game-saves-');
const OLD_ID = '76561197960267366';
const NEW_ID = '76561198000000001';
const MANIFEST = `
"Baldur's \\"Gate\\"":
  files:
    "<root>/userdata/<storeUserId>/1086940/remote":
      tags:
        - save
  steam:
    id: 1086940
Final Fantasy Resonance:
  files:
    "<home>/Library/FFRS/<storeUserId>":
      tags:
        - save
      when:
        - os: mac
    "<winLocalAppData>/FFRS/Saved/Config":
      tags:
        - config
      when:
        - os: windows
    "<winLocalAppData>/FFRS/Steam/<storeUserId>":
      tags:
        - save
      when:
        - os: windows
    "<winLocalAppData>/Packages/FFRS":
      tags:
        - save
      when:
        - os: windows
          store: microsoft
  steam:
    id: 3259780
Tagged Config:
  files:
    "<winLocalAppData>/MM/Saved/SaveGames/Slot_*.sav":
      tags:
        - config
  steam:
    id: 77
Whole Folder:
  files:
    "<base>":
      tags:
        - save
    "<base>/../other":
      tags:
        - save
  steam:
    id: 42
`;

let count = 0;
function machine() {
  const root = path.join(tmp, String(++count));
  const env = { LOCALAPPDATA: path.join(root, 'Local'), APPDATA: path.join(root, 'Roaming'), PUBLIC: path.join(root, 'Public'), USERPROFILE: root };
  const write = (file, body, seconds = 1000) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body);
    fs.utimesSync(file, seconds, seconds);
    return file;
  };
  return { root, write, env, host: { env } };
}

const get = async () => MANIFEST;
const find = (pc, more = {}) =>
  keep.findSaves({ appid: '3259780', cacheDir: path.join(pc.root, 'cache'), hosts: [pc.host], gameDir: path.join(pc.root, 'game'), get, ...more });

test('the Steam ID of the save played last is the one to keep', async () => {
  const pc = machine();
  pc.write(path.join(pc.env.LOCALAPPDATA, 'FFRS', 'Steam', OLD_ID, 'GameSaveData0.sav'), 'nine hours', 2000);
  pc.write(path.join(pc.env.LOCALAPPDATA, 'FFRS', 'Steam', NEW_ID, 'GameSaveData0.sav'), 'older', 1000);
  fs.mkdirSync(path.join(pc.env.LOCALAPPDATA, 'FFRS', 'Steam', '76561198000000009'));
  assert.equal((await find(pc)).steamId, OLD_ID);
});

test('an account number in the path becomes the SteamID64 the emulator takes', async () => {
  const pc = machine();
  pc.write(path.join(pc.env.LOCALAPPDATA, 'FFRS', 'Steam', '1638', 'GameSaveData0.sav'), 'x');
  assert.equal((await find(pc)).steamId, OLD_ID);
});

test('without a save folder the AccountId of the crack is used, unless it is 0 or commented out', async () => {
  const pc = machine();
  const ini = path.join(pc.root, 'game', 'steam_emu.ini');
  const crackDirs = [path.dirname(ini)];
  pc.write(ini, '[Settings]\r\n#AccountId=1638\r\nAccountId=0\r\n');
  assert.equal((await find(pc, { crackDirs })).steamId, '');
  pc.write(ini, '[Settings]\r\nAccountId=1638\r\n');
  assert.equal((await find(pc, { crackDirs })).steamId, OLD_ID);
});

test('offline, nothing is found and nothing throws', async () => {
  const pc = machine();
  const found = await find(pc, {
    get: async () => {
      throw new Error('offline');
    },
  });
  assert.deepEqual([found.locations, found.steamId], [[], '']);
});

test('only the paths of a Steam build on Windows count, never the whole game folder', () => {
  assert.deepEqual(
    locations.pathsFor(MANIFEST, '3259780').map((entry) => entry.template),
    ['<winLocalAppData>/FFRS/Saved/Config', '<winLocalAppData>/FFRS/Steam/<storeUserId>']
  );
  assert.deepEqual(locations.pathsFor(MANIFEST, '325978'), []);
  assert.deepEqual(locations.locate(MANIFEST, { appid: '42', gameDir: tmp }), []);
});

test('the saves are copied into the restore point and left in place', async () => {
  const pc = machine();
  const save = pc.write(path.join(pc.env.LOCALAPPDATA, 'FFRS', 'Steam', OLD_ID, 'GameSaveData0.sav'), 'nine hours');
  pc.write(path.join(pc.env.LOCALAPPDATA, 'FFRS', 'Saved', 'Config', 'a.ini'), 'config');
  const { copy } = await keep.secureSaves(await find(pc), { backupDir: path.join(pc.root, 'backup'), toFolder: path.join(pc.root, 'gse') });
  assert.equal(copy.files, 1);
  assert.equal(fs.readFileSync(path.join(copy.dir, '1', OLD_ID, 'GameSaveData0.sav'), 'utf8'), 'nine hours');
  assert.equal(fs.readFileSync(save, 'utf8'), 'nine hours');
});

test("RUNE's cloud files go where GBE reads them, under the names the game asks for", async () => {
  const pc = machine();
  const rune = path.join(pc.env.PUBLIC, 'Documents', 'Steam', 'RUNE', '3259780');
  pc.write(path.join(rune, 'filemappings.ini'), '[Mapping]\r\nstory\\cité.lsv=Story/Cité.lsv\r\nbad.sav=../../out.sav\r\n');
  pc.write(path.join(rune, 'remote', 'story', 'citÃ©.lsv'), 'save');
  pc.write(path.join(rune, 'remote', 'bad.sav'), 'escape');
  pc.write(path.join(rune, 'remote', 'plain.sav'), 'plain');
  const toFolder = path.join(pc.root, 'gse', '3259780');
  const saves = await find(pc);
  assert.equal((await keep.secureSaves(saves, { toFolder })).cloudFiles, 2);
  assert.deepEqual(fs.readdirSync(path.join(toFolder, 'remote')).sort(), ['Story', 'plain.sav']);
  assert.deepEqual(fs.readdirSync(path.join(toFolder, 'remote', 'Story')), ['Cité.lsv']);
  fs.writeFileSync(path.join(toFolder, 'remote', 'plain.sav'), 'played since');
  assert.equal((await keep.secureSaves(saves, { toFolder })).cloudFiles, 0);
  assert.equal(fs.readFileSync(path.join(toFolder, 'remote', 'plain.sav'), 'utf8'), 'played since');
});

test("a RUNE cloud file named like TENOKE's own is still the game's", async () => {
  const pc = machine();
  pc.write(path.join(pc.env.PUBLIC, 'Documents', 'Steam', 'RUNE', '3259780', 'remote', 'user_profile.ini'), 'profile');
  assert.equal((await keep.secureSaves(await find(pc), { toFolder: path.join(pc.root, 'gse') })).cloudFiles, 1);
});

test('a cloud copy that fails halfway leaves nothing, so the next try copies everything', async (t) => {
  const pc = machine();
  const remote = path.join(pc.env.PUBLIC, 'Documents', 'Steam', 'RUNE', '3259780', 'remote');
  pc.write(path.join(remote, 'a.sav'), 'a');
  pc.write(path.join(remote, 'b.sav'), 'b');
  const toFolder = path.join(pc.root, 'gse');
  const saves = await find(pc);
  const copyFile = fs.promises.copyFile;
  const full = t.mock.method(fs.promises, 'copyFile', async (from, ...rest) => {
    if (path.basename(from) === 'b.sav') throw new Error('disk full');
    return copyFile(from, ...rest);
  });
  assert.equal((await keep.secureSaves(saves, { toFolder })).cloudFiles, 0);
  assert.deepEqual(fs.readdirSync(toFolder), []);
  full.mock.restore();
  assert.equal((await keep.secureSaves(saves, { toFolder })).cloudFiles, 2);
});

// Dead Rising Deluxe Remaster under TENOKE, 24/11/2026: win64_save sat beside user_stats.ini.
test("TENOKE's cloud files are brought over without its own unlock file", async () => {
  const pc = machine();
  const dir = path.join(pc.root, 'game');
  pc.write(path.join(dir, 'SteamData', 'win64_save', 'data001Slot.bin'), 'save');
  pc.write(path.join(dir, 'SteamData', 'user_stats.ini'), '[ACHIEVEMENTS]');
  const toFolder = path.join(pc.root, 'gse');
  assert.equal((await keep.secureSaves(await find(pc, { crackDirs: [dir] }), { toFolder })).cloudFiles, 1);
  assert.deepEqual(fs.readdirSync(path.join(toFolder, 'remote')), ['win64_save']);
});

test('a game whose saves the list only calls config is copied too', async () => {
  const pc = machine();
  pc.write(path.join(pc.env.LOCALAPPDATA, 'MM', 'Saved', 'SaveGames', 'Slot_1.sav'), 'save');
  const { copy } = await keep.secureSaves(await find(pc, { appid: '77' }), { backupDir: path.join(pc.root, 'backup'), toFolder: path.join(pc.root, 'gse') });
  assert.equal(copy.files, 1);
});

test('the kept ID survives the fix that writes the rest of configs.user.ini', () => {
  const steamSettings = path.join(tmp, 'kept', 'steam_settings');
  goldberg.writeUserConfig({ steamSettings, accountSteamId: OLD_ID });
  goldberg.writeUserConfig({ steamSettings, accountName: 'Player', language: 'french', fillDefaults: true });
  assert.match(fs.readFileSync(path.join(steamSettings, 'configs.user.ini'), 'utf8'), new RegExp(`account_steamid=${OLD_ID}`));
});

test('every save a wildcard matches is copied, however many there are', async () => {
  const pc = machine();
  for (let i = 0; i < 250; i++) pc.write(path.join(pc.env.LOCALAPPDATA, 'MM', 'Saved', 'SaveGames', `Slot_${i}.sav`), 'x');
  const { copy } = await keep.secureSaves(await find(pc, { appid: '77' }), { backupDir: path.join(pc.root, 'backup'), toFolder: path.join(pc.root, 'gse') });
  assert.equal(copy.files, 250);
});

test('saves moved to another drive through a junction are found and copied', async () => {
  const pc = machine();
  const moved = path.join(pc.root, 'drive-d', OLD_ID);
  pc.write(path.join(moved, 'slot1.sav'), 'mine');
  const folder = path.join(pc.env.LOCALAPPDATA, 'FFRS', 'Steam');
  fs.mkdirSync(folder, { recursive: true });
  fs.symlinkSync(moved, path.join(folder, OLD_ID), 'junction');
  const saves = await find(pc);
  assert.equal(saves.steamId, OLD_ID);
  const { copy } = await keep.secureSaves(saves, { backupDir: path.join(pc.root, 'backup'), toFolder: path.join(pc.root, 'gse') });
  assert.equal(copy.files, 1);
});

test('saves that were found but could not be copied are told apart from saves not found', async (t) => {
  const pc = machine();
  pc.write(path.join(pc.env.LOCALAPPDATA, 'FFRS', 'Steam', OLD_ID, 'slot1.sav'), 'mine');
  const saves = await find(pc);
  const toFolder = path.join(pc.root, 'gse');
  assert.equal((await keep.secureSaves(saves, { toFolder })).copy.missed, true);
  t.mock.method(fs.promises, 'copyFile', async () => {
    throw new Error('disk full');
  });
  assert.equal((await keep.secureSaves(saves, { backupDir: path.join(pc.root, 'backup'), toFolder })).copy.missed, true);
  assert.ok(!(await keep.secureSaves(await find(machine()), { toFolder })).copy.missed);
});

test('files left by a copy that was cut short do not join the next one', async () => {
  const root = makeTempDir('aw-cloud-cut-');
  const crack = path.join(root, 'crack');
  const toFolder = path.join(root, 'gbe', '4242');
  fs.mkdirSync(path.join(crack, 'SteamData'), { recursive: true });
  fs.writeFileSync(path.join(crack, 'SteamData', 'slot1.sav'), 'new');
  fs.mkdirSync(path.join(toFolder, 'remote.aw-partial'), { recursive: true });
  fs.writeFileSync(path.join(toFolder, 'remote.aw-partial', 'deleted.sav'), 'old');

  assert.equal(await keep.carryCloudSaves({ appid: '4242', crackDirs: [crack], toFolder }), 1);
  assert.deepEqual(fs.readdirSync(path.join(toFolder, 'remote')), ['slot1.sav']);
});
