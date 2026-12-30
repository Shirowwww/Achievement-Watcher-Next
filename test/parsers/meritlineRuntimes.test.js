'use strict';

/*
  GTA VI run by a LARP fork that RecompLauncher installed: the reported layout, synthetic. The port
  "vodka" (VODKA) sits in the launcher's library with Meritline in its mods folder; the launcher's
  cached store list says the port recreates Grand Theft Auto VI. Its card must be GTA VI, never a game
  named VODKA for the store matchers, and its playtime must reach Meritline's card.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { withWinePrefix, LINUX_ONLY } = require('../helpers/winePrefix.js');

process.env.AW_USER_DATA = makeTempDir('aw-gta6-runtime-userdata-');
const envRoot = makeTempDir('aw-gta6-runtime-env-');
for (const name of ['XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX']) delete process.env[name];
process.env.USERPROFILE = envRoot;
process.env.HOME = envRoot;
process.env.APPDATA = path.join(envRoot, 'AppData', 'Roaming');
process.env.LOCALAPPDATA = path.join(envRoot, 'AppData', 'Local');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, send: () => {}, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return { app: { getPath: () => process.env.AW_USER_DATA } };
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
Module._load = originalLoad;
const gameIndex = require('../../app/parser/gameIndex.js');
const meritline = require('../../app/parser/meritline.js');
const playtime = require('../../app/parser/playtime.js');
const recomp = require('../../app/parser/recompAchievements.js');
const recompLauncher = require('../../app/util/recompLauncher.js');

achievements.initDebug({ isDev: false, userDataPath: process.env.AW_USER_DATA });
meritline.setDataRoot(process.env.AW_USER_DATA);

const PROGRESS = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'meritline', 'progress.txt'), 'utf8');
const TITLE = 'Grand Theft Auto VI';
// Meritline's DLL as AW tells it apart: the variable every build reads, among other bytes.
const MERITLINE_DLL = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(4096), Buffer.from('VICTORY_ACH_DIR'), Buffer.alloc(64)]);

function write(file, content = '') {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === 'string' || Buffer.isBuffer(content) ? content : JSON.stringify(content));
  return file;
}

// The scan carries playtime over; on Windows the real one would write this machine's registry.
const carried = [];
playtime.carryOver = async (from, to) => {
  carried.push([from, to]);
  return false;
};

const dataDir = recompLauncher.dataFolders()[0];
const library = path.join(envRoot, 'Games+', '_PC Ports', '_RecompLauncher');
const vodka = path.join(library, 'vodka');
const progressFile = () => meritline.stateFiles()[0];

// RecompLauncher's library: VODKA as its store installs it (no manifest, no `game`), and another port.
function layout({ mod = true, progress = true, catalog = true } = {}) {
  fs.rmSync(envRoot, { recursive: true, force: true });
  write(path.join(vodka, 'vodka.exe'), 'MZ');
  if (mod) write(path.join(vodka, 'mods', 'Achievements.dll'), MERITLINE_DLL);
  const zelda = path.join(library, 'zelda64recomp');
  write(path.join(zelda, 'zelda64recomp.exe'), 'MZ');
  const record = (id, name, root, exe) => ({ id, name, repo: `dev/${id}`, tag: 'v1.0.0', path: root, exe, files: [] });
  write(path.join(dataDir, 'library.json'), {
    installed: { vodka: record('vodka', 'VODKA', vodka, 'vodka.exe'), zelda64recomp: record('zelda64recomp', 'Zelda 64: Recompiled', zelda, 'zelda64recomp.exe') },
    settings: { library_dir: library },
  });
  if (catalog) {
    write(path.join(dataDir, 'cache', 'pc-catalog.json'), {
      apps: [
        { id: 'vodka', name: 'VODKA', game: TITLE, origin: 'xseries', repo: 'skuza-oss/vodka' },
        { id: 'zelda64recomp', name: 'Zelda 64: Recompiled', game: "The Legend of Zelda: Majora's Mask", origin: 'n64' },
      ],
      titles: [{ id: 'grand-theft-auto-vi', name: TITLE, origin: 'xseries', pc: ['sixmoon', 'larp', 'oceandrive', 'vodka'] }],
      apps_min: [{ min: '1.0', apps: [{ id: 'nextport', name: 'Next Port', game: TITLE, origin: 'xseries' }] }],
    });
  }
  if (progress) write(progressFile(), PROGRESS);
}

const sources = { markerpatch: true, pcports: true };
const discovered = async () => achievements.detectRegistryAppids({ achievement_source: sources, steam: { main: null } });
const byAppid = (records) => Object.fromEntries(records.map((record) => [record.appid, record]));

test.after(() => fs.rmSync(envRoot, { recursive: true, force: true }));

test('the launcher names the game a port recreates: its record first, else its cached store list', () => {
  layout();
  assert.equal(recompLauncher.portedGame(dataDir, 'vodka'), TITLE);
  assert.equal(recompLauncher.portedGame(dataDir, 'sixmoon'), TITLE, 'a port the title lists');
  assert.equal(recompLauncher.portedGame(dataDir, 'nextport'), TITLE, 'a listing kept for newer launchers');
  assert.equal(recompLauncher.portedGame(dataDir, 'unknown'), '');
  assert.equal(recompLauncher.portedGameAt(vodka), TITLE, 'by its folder, whatever reads it');
  assert.equal(recompLauncher.portedGameAt(path.join(vodka, 'saves')), TITLE, 'or a folder inside');
  assert.equal(recompLauncher.portedGameAt(`${vodka}-other`), '');
  assert.equal(recompLauncher.installAt(vodka).id, 'vodka');
  assert.equal(recompLauncher.installAt(`${vodka}-other`), null);
  const own = JSON.parse(fs.readFileSync(path.join(dataDir, 'library.json'), 'utf8'));
  own.installed.vodka.game = 'Something Else';
  write(path.join(dataDir, 'library.json'), own);
  assert.equal(recompLauncher.portedGame(dataDir, 'vodka'), 'Something Else', 'a folder the player added names its own game');
});

test('the reported layout: one Grand Theft Auto VI card, which takes over the VODKA install', async () => {
  layout();
  carried.length = 0;
  gameIndex.upsert({ appid: 'recomplauncher-vodka', name: 'VODKA', binary: 'vodka.exe', exePath: path.join(vodka, 'vodka.exe'), source: 'RecompLauncher' });
  const appids = await discovered();
  assert.ok(appids.includes(meritline.APPID));
  assert.ok(!appids.includes('recomplauncher-vodka'), 'no VODKA card');
  assert.ok(appids.includes('recomplauncher-zelda64recomp'), 'another port keeps its card');
  assert.deepEqual(carried, [['recomplauncher-vodka', meritline.APPID]]);
  assert.equal(gameIndex.get('recomplauncher-vodka'), null, 'the old index row no longer holds vodka.exe against GTA VI');
});

test('the fold is the same whichever source the scan lists first', async () => {
  layout();
  const records = [...meritline.scan(), ...recomp.scan()];
  const forward = byAppid(await achievements._internal.foldGta6Runtimes(records));
  const backward = byAppid(await achievements._internal.foldGta6Runtimes(records.toReversed()));
  assert.deepEqual(Object.keys(forward).sort(), Object.keys(backward).sort());
  assert.deepEqual(Object.keys(forward).sort(), [meritline.APPID, 'recomplauncher-zelda64recomp']);
  for (const folded of [forward, backward]) {
    assert.equal(folded[meritline.APPID].data.gameDir, vodka, 'the GTA VI card knows its install');
    assert.equal(folded[meritline.APPID].data.trustedInstalled, true);
    assert.deepEqual(folded[meritline.APPID].data.claimedDirs, [vodka], 'its folder stays claimed from the unconfigured scan');
    assert.equal(folded['recomplauncher-zelda64recomp'].data.name, 'Zelda 64: Recompiled');
  }
});

test('the GTA VI card is installed and its playtime seed watches vodka.exe', async (t) => {
  layout();
  const real = global.fetch;
  global.fetch = async () => ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) });
  t.after(() => {
    global.fetch = real;
  });
  const folded = byAppid(await achievements._internal.foldGta6Runtimes([...meritline.scan(), ...recomp.scan()]));
  const record = folded[meritline.APPID];
  const option = { achievement: { lang: 'english', showHidden: true }, achievement_source: sources, steam: {}, fastStart: true };
  const game = await achievements.getSavedAchievementsForAppid(option, record, [record]);
  assert.equal(game.name, TITLE);
  assert.equal(game.installed, true);
  const row = gameIndex.get(meritline.APPID);
  assert.equal(row.binary, 'vodka.exe');
  assert.equal(path.resolve(row.exePath), path.join(vodka, 'vodka.exe'));

  // RecompLauncher records VODKA's own launcher, the player set it for Play, and an older scan indexed it.
  const launcher = write(path.join(vodka, 'vodka-launcher.exe'), 'MZ');
  const library = JSON.parse(fs.readFileSync(path.join(dataDir, 'library.json'), 'utf8'));
  library.installed.vodka.exe = 'vodka-launcher.exe';
  write(path.join(dataDir, 'library.json'), library);
  write(path.join(process.env.AW_USER_DATA, 'cfg', 'exeList.db'), [{ appid: meritline.APPID, exe: launcher, args: '', picked: true }]);
  t.after(() => fs.rmSync(path.join(process.env.AW_USER_DATA, 'cfg', 'exeList.db'), { force: true }));
  for (const entry of [record, { ...record, data: { type: meritline.TYPE, stateFile: record.data.stateFile } }]) {
    gameIndex.upsert({ appid: meritline.APPID, name: TITLE, binary: 'vodka-launcher.exe', exePath: launcher, source: 'Meritline' });
    const again = await achievements.getSavedAchievementsForAppid(option, entry, [entry]);
    assert.equal(gameIndex.get(meritline.APPID).binary, 'vodka.exe', 'the runtime is watched, not its launcher');
    assert.equal(path.resolve(gameIndex.get(meritline.APPID).exePath), path.join(vodka, 'vodka.exe'));
    assert.ok(!again.exe || again.exe === launcher, 'Play keeps the launcher');
    assert.equal(gameIndex.configuredExe(meritline.APPID), launcher);
  }
});

test('a RecompLauncher GTA VI port without Meritline becomes the GTA VI card all the same', async () => {
  layout({ progress: false });
  carried.length = 0;
  const appids = await discovered();
  assert.ok(appids.includes(meritline.APPID));
  assert.ok(!appids.includes('recomplauncher-vodka'));
  assert.deepEqual(carried, [['recomplauncher-vodka', meritline.APPID]]);
  const records = recomp.scan();
  for (const order of [records, records.toReversed()]) {
    const folded = byAppid(await achievements._internal.foldGta6Runtimes(order, { create: true }));
    assert.deepEqual(Object.keys(folded).sort(), [meritline.APPID, 'recomplauncher-zelda64recomp']);
    assert.equal(folded[meritline.APPID].data.gameDir, vodka);
    assert.equal(folded[meritline.APPID].data.stateFile, '');
  }
  const game = await meritline.getGameData(byAppid(await achievements._internal.foldGta6Runtimes(records, { create: true }))[meritline.APPID].data);
  assert.equal(game.name, TITLE);
  assert.equal(game.achievement.total, 54, 'the list shows without the mod that records it');
  assert.equal(game.noUnlockSource, true);
});

test('with the game-fix switch off, the port keeps its card, titled Grand Theft Auto VI, never VODKA', async () => {
  layout({ progress: false });
  const folded = byAppid(await achievements._internal.foldGta6Runtimes(recomp.scan()));
  assert.equal(folded['recomplauncher-vodka'].data.name, TITLE);
  assert.equal(folded['recomplauncher-zelda64recomp'].data.name, 'Zelda 64: Recompiled');
});

test('every GTA VI port the store lists folds the same way: larp, sixmoon, Ocean Drive', async () => {
  for (const id of ['larp', 'sixmoon', 'oceandrive']) {
    layout({ progress: false, mod: false });
    const root = path.join(library, id);
    write(path.join(root, `${id}.exe`), 'MZ');
    const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'library.json'), 'utf8'));
    saved.installed[id] = { id, name: id, repo: `dev/${id}`, tag: 'v1', path: root, exe: `${id}.exe`, files: [] };
    write(path.join(dataDir, 'library.json'), saved);
    const folded = byAppid(await achievements._internal.foldGta6Runtimes(recomp.scan(), { create: true }));
    assert.ok(!folded[`recomplauncher-${id}`], id);
    assert.ok(folded[meritline.APPID], id);
  }
});

test('with no store list, the mod in the mods folder is enough only beside Meritline progress', async () => {
  layout({ catalog: false });
  let folded = byAppid(await achievements._internal.foldGta6Runtimes([...meritline.scan(), ...recomp.scan()]));
  assert.ok(!folded['recomplauncher-vodka'], 'folded into GTA VI');
  layout({ catalog: false, progress: false });
  folded = byAppid(await achievements._internal.foldGta6Runtimes(recomp.scan(), { create: true }));
  assert.equal(folded['recomplauncher-vodka'].data.name, 'VODKA', 'an Achievements.dll alone says nothing');
  layout({ catalog: false, mod: false });
  folded = byAppid(await achievements._internal.foldGta6Runtimes([...meritline.scan(), ...recomp.scan()]));
  assert.equal(folded['recomplauncher-vodka'].data.name, 'VODKA', 'another port beside Meritline stays itself');
});

// A LARP-family runtime folder: its program and the compiled replacement shaders beside it.
function runtime(dir, program, { launcher = '' } = {}) {
  write(path.join(dir, 'shader-replace', '0123456789abcdef.pixel.dxil'), 'DXBC');
  if (launcher) write(path.join(dir, launcher), 'MZ');
  return write(path.join(dir, program), 'MZ');
}

const local = (...parts) => path.join(process.env.LOCALAPPDATA, ...parts);

test('AmericasLauncher runners: the GTA VI card from the runtime alone, Meritline or not', async () => {
  for (const [runner, folder] of [['cnf', 'CNF-Larp'], ['cnf:community', 'CNF-Larp-Community'], ['cnf:amd', 'CNF-Larp-AMD']]) {
    for (const progress of [false, true]) {
      layout({ progress, catalog: false });
      write(local('AmericasLauncher', 'config.json'), { OneClickRunnerId: runner });
      const exe = runtime(local(folder, 'bin'), 'larp.exe');
      const [record] = meritline.scan();
      assert.equal(record.appid, meritline.APPID, `${runner}, progress ${progress}`);
      assert.equal(record.data.exe, exe);
      assert.equal(record.data.gameDir, path.dirname(exe));
      assert.deepEqual(record.data.claimedDirs, [path.dirname(exe), local(folder)], 'bin and the runner folder above it');
      assert.equal(Boolean(record.data.stateFile), progress);
      assert.ok((await discovered()).includes(meritline.APPID));
    }
  }
  layout({ progress: false, catalog: false });
  const elsewhere = path.join(envRoot, 'Runners', 'ReVIctory');
  write(local('AmericasLauncher', 'config.json'), { OneClickRunnerId: 'revictory', ReVIctoryFolder: elsewhere });
  const moved = runtime(elsewhere, 'larp.exe');
  assert.equal(meritline.scan()[0].data.exe, moved, 'a runner folder the launcher moved');
});

test("VODKA's installer: its recorded folder, else its default one; the launcher beside it is not the game", () => {
  layout({ progress: false, catalog: false });
  const installed = path.join(envRoot, 'Programs', 'VODKA');
  const exe = runtime(installed, 'vodka.exe', { launcher: 'vodka-launcher.exe' });
  write(path.join(installed, 'Uninstall.exe'), 'MZ');
  const host = (registry) => ({
    id: 'native',
    kind: 'native',
    env: { LOCALAPPDATA: process.env.LOCALAPPDATA },
    regValue: (hive, key, name) => (hive === 'HKCU' && key.endsWith('Uninstall/VODKA') && name === 'InstallLocation' ? registry : null),
    localPath: (value) => value,
  });
  assert.deepEqual(meritline.runtimePrograms([host(`"${installed}"`)]), [exe]);
  assert.deepEqual(meritline.runtimePrograms([host(null)]), [], 'nothing recorded, nothing in the default folder');
  const fallback = runtime(local('VODKA'), 'vodka.exe', { launcher: 'vodka-launcher.exe' });
  assert.deepEqual(meritline.runtimePrograms([host(null)]), [fallback]);
  const [record] = meritline.scan([host(null)]);
  assert.equal(record.data.exe, fallback);
});

test('a folder that only looks like a runtime is none: no shaders, or a stray shader-replace', () => {
  layout({ progress: false, catalog: false });
  write(local('AmericasLauncher', 'config.json'), { OneClickRunnerId: 'cnf' });
  write(local('CNF-Larp', 'bin', 'larp.exe'), 'MZ');
  assert.deepEqual(meritline.scan(), []);
  write(local('CNF-Larp', 'bin', 'shader-replace', 'readme.txt'), '');
  assert.deepEqual(meritline.scan(), []);
});

test('an AmericasLauncher runner inside a Wine prefix gives the GTA VI card on that host', LINUX_ONLY, () =>
  withWinePrefix(({ localAppData, write: put }) => {
    put(path.join(localAppData, 'AmericasLauncher', 'config.json'), JSON.stringify({ OneClickRunnerId: 'cnf:community' }));
    put(path.join(localAppData, 'CNF-Larp-Community', 'bin', 'shader-replace', '0123456789abcdef.vertex.dxil'), 'DXBC');
    const exe = put(path.join(localAppData, 'CNF-Larp-Community', 'bin', 'larp.exe'), 'MZ');
    const [record] = meritline.scan();
    assert.equal(record.data.exe, exe);
    assert.equal(record.data.stateFile, '');
  }));

test('another port with a mod named Achievements.dll keeps its card, index row and playtime', async () => {
  layout({ catalog: false, mod: false });
  carried.length = 0;
  write(path.join(vodka, 'mods', 'Achievements.dll'), Buffer.concat([Buffer.from('MZ'), Buffer.alloc(8192, 7)]));
  gameIndex.upsert({ appid: 'recomplauncher-vodka', name: 'VODKA', binary: 'vodka.exe', exePath: path.join(vodka, 'vodka.exe'), source: 'RecompLauncher' });
  const records = [...meritline.scan(), ...recomp.scan()];
  for (const order of [records, records.toReversed()]) {
    const folded = byAppid(await achievements._internal.foldGta6Runtimes(order, { create: true }));
    assert.equal(folded['recomplauncher-vodka'].data.name, 'VODKA');
  }
  assert.ok((await discovered()).includes('recomplauncher-vodka'));
  assert.deepEqual(carried, []);
  assert.equal(gameIndex.get('recomplauncher-vodka').binary, 'vodka.exe');
});

test("Meritline's marker is found across the reader's chunk boundary", () => {
  layout({ progress: false, catalog: false, mod: false });
  const exe = path.join(envRoot, 'Edge', 'game.exe');
  const chunk = 1024 * 1024;
  write(path.join(envRoot, 'Edge', 'mods', 'Achievements.dll'), Buffer.concat([Buffer.alloc(chunk - 6), Buffer.from('VICTORY_ACH_DIR'), Buffer.alloc(10)]));
  assert.equal(meritline.holdsMod(exe), true);
});

/*
  Meritline 1.5 keeps the progress of a runtime it does not know by name in LOCALAPPDATA\<exe stem>\
  Achievements (Darner's from its first start); the newest progress file still wins.
*/
const own = (stem) => local(stem, 'Achievements', 'progress.txt');
const aged = (file, seconds) => fs.utimesSync(file, new Date(Date.now() - seconds * 1000), new Date(Date.now() - seconds * 1000));

test("darner.exe's own progress store gives the GTA VI card its achievements", async () => {
  layout({ progress: false, catalog: false, mod: false });
  const file = write(own('darner'), PROGRESS);
  const [record] = meritline.scan();
  assert.equal(record.appid, meritline.APPID);
  assert.equal(path.resolve(record.data.stateFile), file);
  const unlocked = meritline.getAchievements(record.data).filter((entry) => entry.achieved);
  assert.ok(unlocked.length > 0, 'its unlocks are read');
  assert.equal((await meritline.getGameData(record.data)).name, TITLE);
});

test('the shared victory folder still wins when its progress is newer', () => {
  layout({ catalog: false, mod: false });
  aged(write(own('darner'), PROGRESS), 600);
  assert.equal(path.resolve(meritline.scan()[0].data.stateFile), path.resolve(progressFile()));
  aged(progressFile(), 1200);
  assert.equal(path.resolve(meritline.scan()[0].data.stateFile), own('darner'));
});

test('what several recorders hold adds up: one that starts later never hides the unlocks of another', () => {
  layout({ catalog: false, mod: false });
  write(progressFile(), '# id percent unlocked_unix\n1 100 1765400000\n2 100 1765400100\n14 48 0\n');
  aged(progressFile(), 600);
  write(own('darner'), '# id percent unlocked_unix\n1 100 1765500000\n4 100 0\n14 20 0\n');
  const read = Object.fromEntries(meritline.getAchievements(meritline.scan()[0].data).map((entry) => [entry.id, [entry.achieved, entry.earned_time, entry.CurProgress]]));
  assert.deepEqual(read, { 1: [true, 1765400000, 100], 2: [true, 1765400100, 100], 4: [true, 0, 100], 14: [false, 0, 48] });
});

test('a GTA VI port of another name is read from its own store; its program sets the name', () => {
  layout({ progress: false, mod: false });
  const root = path.join(library, 'sixmoon');
  write(path.join(root, 'SixMoon.exe'), 'MZ');
  const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'library.json'), 'utf8'));
  saved.installed.sixmoon = { id: 'sixmoon', name: 'sixmoon', repo: 'dev/sixmoon', tag: 'v1', path: root, exe: 'SixMoon.exe', files: [] };
  write(path.join(dataDir, 'library.json'), saved);
  const file = write(own('sixmoon'), PROGRESS);
  write(own('zelda64recomp'), PROGRESS);
  assert.ok(!meritline.stateFiles({ ports: true }).map((entry) => path.resolve(entry)).includes(own('zelda64recomp')), 'not a GTA VI port');
  assert.equal(path.resolve(meritline.scan()[0].data.stateFile), file);
});

test('the store of the program the index watches for GTA VI is read; vodka and larp share victory', () => {
  layout({ progress: false, catalog: false, mod: false });
  gameIndex.upsert({ appid: meritline.APPID, name: TITLE, binary: 'gta6-x64.exe', exePath: path.join(envRoot, 'Other', 'gta6-x64.exe'), source: 'Meritline' });
  const files = meritline.stateFiles().map((entry) => path.resolve(entry));
  assert.ok(files.includes(own('gta6-x64')));
  assert.ok(!files.includes(own('vodka')) && !files.includes(own('larp')));
});

test("a Darner store inside a Wine prefix is read on that host", LINUX_ONLY, () =>
  withWinePrefix(({ localAppData, write: put }) => {
    const file = put(path.join(localAppData, 'darner', 'Achievements', 'progress.txt'), PROGRESS);
    assert.equal(meritline.scan()[0].data.stateFile, file);
  }));
