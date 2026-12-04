'use strict';

/*
  A native port on a shadPS4 fork (GR2port, installed by RecompLauncher) keeps shadPS4's user tree in
  its own folder: userdata beside its program, or a global folder named after it in the application
  data. The library lists the game from that tree with its trophies and unlocks, wherever the port
  came from (launcher record, watched folder, game library, the exe added by hand), never also as a
  RecompLauncher game without achievements, and a port another reader owns is left to it.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const port = require('../helpers/shadps4Port.js');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

const ENV_KEYS = ['AW_USER_DATA', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PUBLIC', 'PROGRAMDATA', 'HOME', 'XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX'];
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const envRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-shadps4port-env-'));
for (const key of ['XDG_CONFIG_HOME', 'WINEPREFIX']) delete process.env[key];
Object.assign(process.env, {
  AW_USER_DATA: path.join(envRoot, 'userData'),
  USERPROFILE: envRoot,
  HOME: envRoot,
  APPDATA: path.join(envRoot, 'AppData', 'Roaming'),
  LOCALAPPDATA: path.join(envRoot, 'AppData', 'Local'),
  PUBLIC: path.join(envRoot, 'Public'),
  PROGRAMDATA: path.join(envRoot, 'ProgramData'),
  XDG_DATA_HOME: path.join(envRoot, 'AppData', 'Roaming'),
});
for (const dir of [process.env.APPDATA, process.env.LOCALAPPDATA, path.join(process.env.PUBLIC, 'Desktop'), process.env.PROGRAMDATA]) fs.mkdirSync(dir, { recursive: true });

const achievements = require('../../app/parser/achievements.js');
const libraryDirs = require('../../app/parser/libraryDirs.js');
const gameIndex = require('../../app/parser/gameIndex.js');
const recomp = require('../../app/parser/recompAchievements.js');
const shadps4Ports = require('../../app/parser/shadps4Ports.js');
const launcher = require('../../app/util/recompLauncher.js');
const ps4Fixture = require('../helpers/ps4Recomp.js');

test.after(() => {
  Module._load = originalLoad;
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(envRoot, { recursive: true, force: true });
});

const SOURCE = { steamEmu: true, pcports: true, ps3recomp: true, ps4recomp: true, ps5recomp: true, shadps4: true };
const OPTION = { achievement: { lang: 'english', showHidden: true }, achievement_source: SOURCE, steam: { main: null }, fastStart: true };
const UNLOCKED_AT = 1764500000;

// RecompLauncher's library.json with the record it writes for GR2port (mode own, its program as exe).
function recordInstall(root, id = 'gr2port') {
  const dataDir = launcher.dataFolders()[0];
  const installed = { [id]: { id, name: 'GR2port', repo: 'junminlee2004/GR2port', tag: 'v1.19', path: root, exe: port.PROGRAM, mode: 'own', set_up: 'v1.19' } };
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'library.json'), JSON.stringify({ format: 4, installed, settings: { library_dir: path.dirname(root), library_dirs: [] } }));
}

function libraryFolder() {
  return path.join(makeTempDir('aw-shadps4port-'), 'Games+', '_PC Ports', '_RecompLauncher');
}

async function loaded(record) {
  return achievements.getSavedAchievementsForAppid(OPTION, record, [record]);
}

test('a GR2port RecompLauncher installed is listed from its userdata with its trophies and its unlock', async () => {
  achievements.initDebug({ isDev: false, userDataPath: makeTempDir('aw-shadps4port-logs-') });
  const installed = port.makePort(path.join(libraryFolder(), 'gr2port'), { unlocked: { '001': UNLOCKED_AT } });
  recordInstall(installed.root);
  await libraryDirs.save([]);

  achievements.forgetInstallScanCache();
  const ids = await achievements.detectInstalledAppids(OPTION);
  assert.ok(ids.includes(port.NPCOMMID), 'the game is found from the launcher record alone');
  assert.ok(!ids.includes('recomplauncher-gr2port'), 'and not also as a RecompLauncher game without achievements');

  const records = achievements._internal.launcherGames(SOURCE, []);
  assert.deepEqual(records.map((record) => record.appid), [port.NPCOMMID]);
  const [record] = records;
  assert.equal(record.source, 'PS4 Recomp', 'a recompiled port, not a game run in the emulator');
  assert.equal(record.data.type, 'shadps4', 'read by the shadPS4 readers');
  assert.equal(record.data.installRoot, installed.root);
  assert.equal(record.data.statePath, installed.statePath);
  assert.deepEqual(recomp.withoutNativeDuplicates(recomp.scan(), records), [], 'the launcher record gives way to the port');

  const game = await loaded(record);
  assert.equal(game.name, port.TITLE);
  assert.equal(game.installed, true);
  assert.equal(game.achievement.total, port.TROPHIES.length);
  assert.equal(game.achievement.unlocked, 1);
  const byName = Object.fromEntries(game.achievement.list.map((entry) => [String(entry.name), entry]));
  assert.equal(byName['1'].Achieved, true);
  assert.equal(Number(byName['1'].UnlockTime), UNLOCKED_AT);
  assert.equal(Boolean(byName['0'].Achieved), false);
  assert.equal(gameIndex.get(port.NPCOMMID).exePath, installed.exe, 'timed by its own program');
});

test('the global user folder named after the port is read when the port keeps none beside it', () => {
  const root = path.join(libraryFolder(), 'gr2port');
  const global = path.join(process.env.APPDATA, 'GR2port');
  try {
    const installed = port.makePort(root, { unlocked: { '002': UNLOCKED_AT }, userDir: global });
    fs.writeFileSync(path.join(global, 'global_userdata.txt'), '');
    const [found] = shadps4Ports.scan(root);
    assert.equal(found.appid, port.NPCOMMID);
    assert.equal(found.data.statePath, installed.statePath);
    assert.equal(found.data.installRoot, root);
  } finally {
    fs.rmSync(global, { recursive: true, force: true });
  }
});

test('a port in both folders is read where it saved last', () => {
  const root = path.join(libraryFolder(), 'gr2port');
  const global = path.join(process.env.APPDATA, 'GR2port');
  try {
    const portable = port.makePort(root);
    const moved = port.writeUserFolder(global, { '001': UNLOCKED_AT });
    const older = new Date(Date.now() - 60000);
    fs.utimesSync(portable.statePath, older, older);
    assert.equal(shadps4Ports.scan(root)[0].data.statePath, moved.statePath);
  } finally {
    fs.rmSync(global, { recursive: true, force: true });
  }
});

test('the port is found from a watched folder above it, a game library and its exe added by hand', async () => {
  const library = libraryFolder();
  const installed = port.makePort(path.join(library, 'gr2port'), { unlocked: { '001': UNLOCKED_AT } });

  const watched = path.dirname(path.dirname(library));
  const preview = await achievements.previewWatchedFolder(watched, SOURCE);
  assert.deepEqual(preview.filter((game) => game.data.type === 'shadps4').map((game) => [game.appid, game.data.installRoot]), [[port.NPCOMMID, installed.root]]);

  const fromExeFolder = await achievements.previewWatchedFolder(installed.root, SOURCE);
  assert.deepEqual(fromExeFolder.map((game) => game.appid), [port.NPCOMMID]);

  await libraryDirs.save([{ path: library, origin: 'manual', enabled: true }]);
  const ported = await achievements._internal.libraryPortGames(SOURCE, [], null);
  assert.deepEqual(ported.filter((game) => game.data.type === 'shadps4').map((game) => game.appid), [port.NPCOMMID]);
  await libraryDirs.save([]);
});

test('the userdata folder added by hand reads the unlocks the port keeps beside its list', async () => {
  const installed = port.makePort(path.join(libraryFolder(), 'gr2port'), { unlocked: { '001': UNLOCKED_AT } });
  const [found] = await require('../../app/parser/shadps4.js').scan(installed.userDir);
  assert.equal(found.data.statePath, installed.statePath);
});

test('no port without its lists, and shadPS4 itself or a port another reader owns is left to that reader', () => {
  const library = libraryFolder();
  const bare = path.join(library, 'bare');
  fs.mkdirSync(path.join(bare, 'userdata', 'trophy'), { recursive: true });
  fs.writeFileSync(path.join(bare, 'Game.exe'), '');
  assert.deepEqual(shadps4Ports.scan(bare), [], 'a user folder before the first boot holds no list');

  const emulator = path.join(library, 'shadPS4');
  port.writeUserFolder(path.join(emulator, 'user'));
  fs.writeFileSync(path.join(emulator, 'shadPS4.exe'), '');
  assert.deepEqual(shadps4Ports.scan(emulator), [], 'the emulator folder is the emulator reader');

  // A native PS4 port the PS4 Recomp reader knows, with a shadPS4-style user tree beside it.
  const native = path.join(library, 'native-port');
  ps4Fixture.makeCollectionPort(native);
  port.writeUserFolder(path.join(native, 'user'), { '001': UNLOCKED_AT });
  recordInstall(native, 'native-port');
  const games = achievements._internal.launcherGames(SOURCE, []);
  assert.ok(games.some((game) => game.data.type === 'ps4recomp'), 'the PS4 Recomp reader reads it');
  assert.equal(games.filter((game) => game.data.type === 'shadps4').length, 0);
});

test('on Linux the global folder is the one in the XDG data folder, matched whatever its case', { skip: process.platform === 'win32' && 'Linux-only' }, () => {
  const root = path.join(libraryFolder(), 'gr2port');
  const global = path.join(process.env.XDG_DATA_HOME, 'GR2port');
  try {
    fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(path.join(root, 'AppRun'), '');
    const { statePath } = port.writeUserFolder(global, { '001': UNLOCKED_AT });
    assert.equal(shadps4Ports.scan(root)[0].data.statePath, statePath);
  } finally {
    fs.rmSync(global, { recursive: true, force: true });
  }
});

test('a shadPS4 port wears the PS4 recomp identity, a plain shadPS4 game keeps the emulator one', () => {
  const { platformGroupOf } = require('../../app/util/platformGroups.js');
  const identity = require('../../app/util/sourceIdentity.js');
  const { deriveHealth } = require('../../app/util/gameHealth.js');
  const portSource = shadps4Ports.SOURCE;
  assert.equal(portSource, 'PS4 Recomp');
  assert.equal(platformGroupOf('playstation', portSource).key, 'recomp');
  assert.equal(platformGroupOf('playstation', 'ShadPS4 Emulator').key, 'playstation-4');
  assert.equal(identity.libraryBadgeOf(portSource), identity.libraryBadgeOf('PS4 Recomp'));
  assert.equal(identity.emulatorPlatformOf(portSource), 'shadps4');

  const tracking = (source) => deriveHealth({ source, achievementCount: 3, exe: process.execPath, exeExists: true }).checks.find((check) => check.id === 'tracking');
  assert.equal(tracking('ShadPS4 Emulator').params.binary, 'shad_log.txt', 'the emulator is followed through its log');
  assert.notEqual(tracking(portSource).params.binary, 'shad_log.txt', 'a port is followed as a program');
});

test('a shadPS4 port is relocked and reset through its trophy XML like the emulator, a GOW3 port is still refused', (t) => {
  const installed = port.makePort(path.join(libraryFolder(), 'gr2port'), { unlocked: { '001': UNLOCKED_AT } });
  const game = { appid: port.NPCOMMID, source: 'PS4 Recomp', dataPaths: [{ source: 'PS4 Recomp', path: installed.trophyDir }, { source: 'PS4 Recomp', path: installed.statePath }] };
  const relock = require('../../app/parser/achievementRelock.js');
  const plan = relock.plan(game, '1', { gameRunning: false });
  assert.equal(plan.refusal, null, JSON.stringify(plan.refusal));
  assert.ok(plan.edits.some((edit) => edit.path === installed.statePath));

  const targets = require('../../app/util/achievementResetTargets.js');
  assert.equal(targets.resetActionFor(path.basename(installed.statePath), 'PS4 Recomp', path.dirname(installed.statePath)), targets.ACTION.CLEAR_SHADPS4_XML);

  const rehooked = { appid: 'ps4recomp-NPWR08268_00', source: 'PS4 Recomp', dataPath: path.join(libraryFolder(), 'user') };
  assert.equal(relock.plan(rehooked, '1', { gameRunning: false }).refusal.reason, 'unsupported');
  t.diagnostic('relock refusal kept for ports with no trophy XML');
});
