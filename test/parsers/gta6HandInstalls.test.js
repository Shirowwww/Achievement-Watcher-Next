'use strict';

/*
  GTA VI unzipped by hand: its runtimes and the dump they run, in folders no launcher records. The
  library scan listed each folder as an unidentified game while the playtime went to a card that did
  not exist. The layouts are synthetic; no game or runtime binary is involved.
*/

require('../helpers/offline.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { peBytes } = require('../helpers/fakePe.js');
const { withWinePrefix, LINUX_ONLY } = require('../helpers/winePrefix.js');

process.env.AW_USER_DATA = makeTempDir('aw-gta6-hand-userdata-');
const envRoot = makeTempDir('aw-gta6-hand-env-');
for (const name of ['XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX']) delete process.env[name];
process.env.USERPROFILE = process.env.HOME = envRoot;
process.env.APPDATA = path.join(envRoot, 'AppData', 'Roaming');
process.env.LOCALAPPDATA = path.join(envRoot, 'AppData', 'Local');
process.env.PUBLIC = path.join(envRoot, 'Public');
process.env.PROGRAMDATA = path.join(envRoot, 'ProgramData');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, send: () => {}, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return { app: { getPath: () => process.env.AW_USER_DATA } };
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
Module._load = originalLoad;
const gameIndex = require('../../app/parser/gameIndex.js');
const lastDiscovery = require('../../app/util/lastDiscovery.js');
const libraryDirs = require('../../app/parser/libraryDirs.js');
const manualUnlock = require('../../app/parser/manualUnlock.js');
const meritline = require('../../app/parser/meritline.js');
const pe = require('../../app/util/pe.js');
const playtime = require('../../app/parser/playtime.js');
const steam = require('../../app/parser/steam.js');

achievements.initDebug({ isDev: false, userDataPath: process.env.AW_USER_DATA });
meritline.setDataRoot(process.env.AW_USER_DATA);

const TITLE = 'Grand Theft Auto VI';
const GAME_EXE = 'game_scarlett_master.exe';
const base = path.join(envRoot, 'Library');
let library = '';
let titles = new Map();
let carried = [];
// On Windows the real one would write this machine's registry.
playtime.carryOver = async (from, to) => {
  carried.push([from, to]);
  return true;
};
steam.findAppidByName = async () => null;
const readProduct = pe.readExeProductName;
pe.readExeProductName = (exe) => titles.get(path.resolve(exe)) ?? readProduct(exe);

const put = (file, content = peBytes(4096)) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
};
const at = (...parts) => path.join(library, ...parts);
const shaders = (dir) => put(path.join(dir, 'shader-replace', '0123456789abcdef.pixel.dxil'), 'DXBC');
function program(file, title = '') {
  put(file);
  if (title) titles.set(path.resolve(file), title);
  return file;
}
function runtime(dir, name) {
  shaders(dir);
  return program(path.join(dir, name));
}

let run = 0;
test.beforeEach(() => {
  // A folder of its own each time: discovery is kept for a minute per set of library folders.
  library = path.join(base, String(++run));
  titles = new Map();
  carried = [];
  fs.rmSync(path.join(envRoot, 'AppData'), { recursive: true, force: true });
  fs.mkdirSync(library, { recursive: true });
});
test.after(() => fs.rmSync(envRoot, { recursive: true, force: true }));

const option = (markerpatch = true) => ({ achievement_source: { steamEmu: true, markerpatch }, steam: { main: null }, achievement: { lang: 'english', showHidden: true }, fastStart: true });

// The library's own full scan, as records.
async function scan({ markerpatch = true } = {}) {
  await libraryDirs.save([library]);
  const settings = option(markerpatch);
  await achievements.detectInstalledAppids(settings);
  return (await lastDiscovery.read(lastDiscovery.fileIn(process.env.AW_USER_DATA), await achievements.discoveryKey(settings))) || [];
}
const appids = (records) => records.map((record) => String(record.appid));

function reportedLayout() {
  program(at('GTA.6.Recomp-X', 'Game', GAME_EXE), TITLE);
  // Only the Windows copy is known to hold the shaders.
  const windows = runtime(at('GTA.6.Recomp-X', 'Vodka', 'v0.7.3-windows'), 'vodka.exe');
  const linux = program(at('GTA.6.Recomp-X', 'Vodka', 'v0.7.3-linux', 'vodka.exe'));
  return { windows, linux };
}

test('the reported layout: one installed GTA VI card, timed by its runtime, with its list to mark by hand', async () => {
  const { windows, linux } = reportedLayout();
  const records = await scan();
  assert.deepEqual(appids(records), [meritline.APPID]);
  const { data } = records[0];
  const expected = process.platform === 'win32' ? windows : linux;
  assert.equal(data.exe, expected);
  assert.equal(data.gameDir, path.dirname(expected));
  assert.equal(data.trustedInstalled, true);
  assert.equal(carried.length, 3, 'the playtime of all three old cards moves');
  assert.ok(carried.every(([from, to]) => from.startsWith('local-') && to === meritline.APPID));

  const old = carried[0][0];
  gameIndex.upsert({ appid: old, name: 'v0.7.3-windows', binary: 'vodka.exe', exePath: windows, source: 'Unconfigured' });
  await achievements._internal.foldGta6Installs([{ appid: old, name: 'v0.7.3-windows', source: 'Unconfigured', data: { type: 'unconfigured', gameDir: path.dirname(windows), exe: windows } }], { create: true });
  assert.equal(gameIndex.get(old), null, 'the old index row is gone');

  const game = await achievements.getSavedAchievementsForAppid(option(), records[0], [records[0]]);
  assert.equal(game.name, TITLE);
  assert.equal(game.installed, true);
  assert.equal(game.exe, expected);
  assert.equal(game.achievement.total, 54, 'the list shows with no recorder');
  assert.equal(game.achievement.unlocked, 0);
  assert.equal(game.noUnlockSource, true);

  // A mark made before the mod keeps its place once the mod records: same card, same source.
  const { map: marks } = manualUnlock.update({}, game.appid, game.source, game.achievement.list[0].name, 'mark-unlocked', 1766000000);
  put(path.join(path.dirname(expected), 'mods', 'Achievements.dll'), 'MZ');
  const rescanned = { ...records[0], data: { ...data, recorder: true } };
  const modded = await achievements.getSavedAchievementsForAppid(option(), rescanned, [rescanned]);
  assert.equal(modded.noUnlockSource, undefined);
  manualUnlock.applyToGame(modded, marks, modded.appid, modded.source);
  assert.equal(modded.achievement.list[0].Achieved == 1, true);
  assert.equal(path.resolve(gameIndex.get(meritline.APPID).exePath), path.resolve(expected));
});

test('any runtime, folder name and number of copies gives the one card', async () => {
  runtime(at('a'), 'larp.exe');
  runtime(at('b', 'bin'), 'larp.exe');
  runtime(at('some folder'), 'victory.exe');
  runtime(at('deep', 'er'), 'renamed-build.exe');
  assert.deepEqual(appids(await scan()), [meritline.APPID]);
});

test('a runtime inside the game folder, or beside its program, is the one the card starts', async () => {
  for (const inside of [['Vodka'], []]) {
    library = path.join(base, String(++run));
    program(at('Game', GAME_EXE), TITLE);
    const exe = runtime(at('Game', ...inside), 'vodka.exe');
    const records = await scan();
    assert.deepEqual(appids(records), [meritline.APPID]);
    assert.equal(records[0].data.exe, exe);
  }
});

test('the copy changed last is started, and a mod beside the game brings the list', async () => {
  program(at('Game', GAME_EXE), TITLE);
  put(at('Game', 'mods', 'Achievements.dll'), 'MZ');
  const older = runtime(at('v2'), 'vodka.exe');
  const newer = runtime(at('v1'), 'vodka.exe');
  fs.utimesSync(path.dirname(older), new Date(1000), new Date(1000));
  const [record] = await scan();
  assert.equal(record.data.exe, newer);
  assert.equal(record.data.recorder, true);
});

test('a rescan of one folder keeps the runtime a launcher installed', { skip: process.platform !== 'win32' }, async () => {
  const installed = runtime(path.join(process.env.LOCALAPPDATA, 'VODKA'), 'vodka.exe');
  const unzipped = runtime(at('Vodka'), 'vodka.exe');
  // What a scan of that folder alone holds: the launcher's card is not in it.
  const found = [{ appid: 'local-1', name: 'Vodka', source: 'Unconfigured', data: { type: 'unconfigured', gameDir: path.dirname(unzipped), exe: unzipped } }];
  const records = await achievements._internal.foldGta6Installs(found, { create: true });
  assert.deepEqual(appids(records), [meritline.APPID]);
  assert.equal(records[0].data.exe, installed);
});

test('the game folder alone: the GTA VI card, with no program to start or time', async () => {
  program(at('Dump', GAME_EXE), TITLE);
  const records = await scan();
  assert.deepEqual(appids(records), [meritline.APPID]);
  assert.equal(records[0].data.exe, undefined);
  const game = await achievements.getSavedAchievementsForAppid(option(), records[0], [records[0]]);
  assert.equal(game.installed, true);
  assert.equal(game.exe, undefined);
  assert.equal(meritline.runsGta6(GAME_EXE, at('Dump', GAME_EXE)), false);
});

test('other games keep their card: a name alone never makes a runtime or GTA VI', async () => {
  runtime(at('Runtime'), 'victory.exe');
  program(at('Real Victory', 'victory.exe'));
  program(at('Larping', 'larp.exe'));
  program(at('Tequila Game', 'tequila.exe'));
  program(at('GTA VI', 'other.exe'));
  program(at('Grand Theft Auto VI', 'gta6.exe'), TITLE);
  program(at('Another Dump', GAME_EXE), 'Grand Theft Auto V');
  const records = await scan();
  assert.equal(records.filter((record) => record.appid === meritline.APPID).length, 1);
  assert.deepEqual(
    records.filter((record) => record.source === 'Unconfigured').map((record) => path.basename(record.data.gameDir)).sort(),
    ['Another Dump', 'GTA VI', 'Grand Theft Auto VI', 'Larping', 'Real Victory', 'Tequila Game']
  );
});

test('vodka.exe without shaders needs a sign of GTA VI on this PC', async () => {
  const exe = program(at('Vodka', 'vodka.exe'));
  assert.ok(!appids(await scan()).includes(meritline.APPID));
  library = path.join(base, String(++run));
  const again = program(at('Vodka', 'vodka.exe'));
  assert.notEqual(again, exe);
  fs.mkdirSync(path.join(process.env.APPDATA, 'app.skuza.vodka', 'data', '7952987A'), { recursive: true });
  if (process.platform === 'win32') assert.deepEqual(appids(await scan()), [meritline.APPID]);
});

test('with the game-fix switch off: no GTA VI card, and no card named after a runtime folder', async () => {
  reportedLayout();
  const records = await scan({ markerpatch: false });
  assert.equal(records.length, 3);
  assert.ok(records.every((record) => record.source === 'Unconfigured' && record.name === TITLE && record.data.name === TITLE));
  assert.deepEqual(carried, []);
});

test('a runtime unzipped inside a Wine prefix gives the one card, the Linux copy first', LINUX_ONLY, () =>
  withWinePrefix(async ({ driveC, appData }) => {
    library = path.join(driveC, 'Games');
    fs.mkdirSync(path.join(appData, 'app.skuza.vodka', 'data'), { recursive: true });
    program(at('Vodka', 'v1-windows', 'vodka.exe'));
    const linux = program(at('Vodka', 'v1-linux', 'vodka.exe'));
    const records = await scan();
    assert.deepEqual(appids(records), [meritline.APPID]);
    assert.equal(records[0].data.exe, linux);
  }));
