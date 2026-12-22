'use strict';

/*
  PC ports with no achievements AW can read are still known by their own program and a file only
  they ship: a game library holding one lists it under the game's title and console, never under a
  folder name ("Ocarina of Times - Longshot" was listed as is, platform PC).
*/
const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');
const { peBytes } = require('../helpers/fakePe.js');

const library = makeTempDir('aw-known-ports-');
const userData = makeTempDir('aw-known-ports-data-');
// Before any require: the index the Watchdog reads resolves the data folder once.
process.env.AW_USER_DATA = userData;
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
const { knownPortIn, KNOWN_PORTS } = require('../../app/parser/knownPorts.js');
const { platformChoiceOf } = require('../../app/util/platformGroups.js');
const { crc32 } = require('../../app/util/crc32.js');
const { startCommand, timedProgram, launcherVersionFolders } = require('../../app/parser/longshotPort.js');
const recompLauncher = require('../../app/util/recompLauncher.js');
const { buildSeededSessions } = require('../../watchdog/playtime/seed.js');
achievements.initDebug({ isDev: false, userDataPath: userData });
test.after(() => {
  Module._load = originalLoad;
});

// A program is a small real PE: the scan's executable search reads the header.
function write(file, text = null) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text === null ? peBytes(4096) : text);
  return file;
}

const listing = (dir) => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
};

// The layout Longshot's launcher leaves: itself on top, the built game in bin, its data beside.
function longshot(root) {
  write(path.join(root, 'longshot.exe'));
  write(path.join(root, 'bin', 'longshot.exe'));
  write(path.join(root, 'longshot_version.txt'), 'version=nightly-1\n');
  write(path.join(root, 'romfs', 'Actor', 'Link.bin'), 'data');
  return root;
}

test('a Longshot folder is the Switch 2 Ocarina of Time, its game program in bin', () => {
  const root = longshot(path.join(makeTempDir('aw-known-ports-one-'), 'Some Folder'));
  const port = knownPortIn(root, listing);
  assert.equal(port.key, 'longshot');
  assert.equal(port.title, 'The Legend of Zelda: Ocarina of Time');
  assert.equal(port.console, 'Nintendo Switch 2');
  assert.equal(port.platform, 'nintendo');
  assert.equal(port.exe, path.join(root, 'bin', 'longshot.exe'));
});

test('a program named like a port is not one without the file its release ships', () => {
  const base = makeTempDir('aw-known-ports-bare-');
  assert.equal(knownPortIn(path.dirname(write(path.join(base, 'a', 'longshot.exe'))), listing), null, 'longshot.exe alone');
  assert.equal(knownPortIn(path.dirname(write(path.join(base, 'b', 'Starship.exe'))), listing), null, 'Starship.exe alone');
  assert.equal(knownPortIn(path.dirname(write(path.join(base, 'c', 'soh.exe'))), listing), null, 'soh.exe alone');
  assert.equal(knownPortIn(path.dirname(write(path.join(base, 'd', 'starship.o2r'), 'o2r')), listing), null, 'the archive alone');
});

test('the Nintendo 64 ports are known by their program and archive', () => {
  const base = makeTempDir('aw-known-ports-n64-');
  const cases = [
    ['soh', ['soh.exe', 'soh.o2r'], 'The Legend of Zelda: Ocarina of Time'],
    ['soh-old', ['soh.exe', 'soh.otr'], 'The Legend of Zelda: Ocarina of Time'],
    ['2ship', ['2ship.exe', '2ship.o2r'], "The Legend of Zelda: Majora's Mask"],
    ['starship', ['Starship.exe', 'starship.o2r'], 'Star Fox 64'],
    ['kart', ['Spaghettify.exe', 'spaghetti.o2r'], 'Mario Kart 64'],
    ['recomp', ['Zelda64Recompiled.exe'], "The Legend of Zelda: Majora's Mask"],
  ];
  for (const [folder, files, title] of cases) {
    const dir = path.join(base, folder);
    for (const file of files) write(path.join(dir, file));
    const port = knownPortIn(dir, listing);
    assert.equal(port && port.title, title, folder);
    assert.equal(port.console, 'Nintendo 64', folder);
    assert.equal(port.platform, 'nintendo', folder);
  }
  assert.ok(KNOWN_PORTS.every((port) => port.title && port.console && port.exe instanceof RegExp));
});

test('a known port in a game library is listed under its game and console, keeping its folder id', async () => {
  const root = longshot(path.join(library, 'Ocarina of Times - Longshot'));
  write(path.join(library, 'Plain Game', 'PlainGame.exe'));

  const found = await achievements._internal.scanUnconfiguredInstalls([], { libraryDirs: [library], userDirs: [] });
  const port = found.find((record) => record.data.gameDir === root);
  assert.ok(port, 'the port folder is listed');
  assert.equal(port.name, 'The Legend of Zelda: Ocarina of Time');
  assert.equal(port.data.knownPort, 'longshot');
  assert.equal(port.data.platform, 'Nintendo Switch 2');
  // The id stays the folder's, so a rename or a playtime already kept under it still applies.
  assert.equal(port.appid, 'local-' + (crc32(path.resolve(root).toLowerCase()) >>> 0).toString(16));
  assert.equal(port.data.exe, path.join(root, 'bin', 'longshot.exe'), 'the Watchdog follows the game, not its launcher');

  const plain = found.find((record) => record.data.gameDir === path.join(library, 'Plain Game'));
  assert.ok(plain && !plain.data.knownPort && !plain.data.platform, 'any other game is left as it was');
});

test('a known port is in the index the Watchdog times, on its game program', () => {
  const gameIndex = require('../../app/parser/gameIndex.js');
  const root = longshot(path.join(makeTempDir('aw-known-ports-index-'), 'Longshot'));
  const exe = path.join(root, 'bin', 'longshot.exe');
  achievements._internal.seedKnownPortPlaytime({ appid: 'local-abc123', source: 'Unconfigured', data: { knownPort: 'longshot', exe } }, 'The Legend of Zelda: Ocarina of Time');
  const row = gameIndex.get('local-abc123');
  assert.equal(row.binary, 'longshot.exe');
  assert.equal(row.exePath, exe);
  assert.equal(row.name, 'The Legend of Zelda: Ocarina of Time');
});

test('a known port is grouped and badged under its console', () => {
  assert.equal(platformChoiceOf({ knownPort: 'longshot', platform: 'Nintendo Switch 2' }, null), 'nintendo');
  assert.equal(platformChoiceOf({ knownPort: 'longshot', platform: 'Nintendo Switch 2' }, 'pc'), 'pc', 'a platform picked by hand still wins');
  assert.equal(platformChoiceOf({ unconfigured: true, platform: 'Nintendo Switch 2' }, null), '', 'only a known port names its console');
});

test('art is searched under the name the user gave a game first, then its own', () => {
  const game = { appid: 'local-1234abcd', source: 'Unconfigured' };
  fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'cfg', 'gameTitles.json'), JSON.stringify({ 'steam:local-1234abcd': 'Ocarina of Time' }));
  assert.deepEqual(achievements._internal.artSearchNames({ appid: 'local-99', source: 'Unconfigured' }, 'Other Game'), ['Other Game'], 'no rename, one name');
  assert.deepEqual(achievements._internal.artSearchNames(game, 'Ocarina of Times - Longshot'), ['Ocarina of Time', 'Ocarina of Times - Longshot']);
  assert.deepEqual(achievements._internal.artSearchNames(game, 'ocarina of time'), ['ocarina of time'], 'a rename that only changes the case asks once');
  assert.deepEqual(achievements._internal.artSearchNames({ appid: 'local-1234abcd', source: 'Unconfigured', system: 'nintendo' }, 'X'), ['X'], 'a rename is keyed on its family');
});

// ---------------------------------------------------------------- Longshot 4: a starter and the game it builds

const TITLE = 'The Legend of Zelda: Ocarina of Time';
const idOf = (dir) => 'local-' + (crc32(path.resolve(dir).toLowerCase()) >>> 0).toString(16);

// One version folder: the starter, and the built game in builds/default. `linux`: the names it has there.
function version(dir, { linux = false, built = true, builtAt = 0, record = false } = {}) {
  write(path.join(dir, linux ? 'Longshot' : 'Longshot.exe'));
  fs.mkdirSync(path.join(dir, 'builds'), { recursive: true });
  if (record) write(path.join(dir, 'version.json'), '{"format":1,"id":"x","version":"v4.2.0"}');
  const game = path.join(dir, 'builds', 'default', linux ? 'longshot-game' : 'longshot-game.exe');
  if (!built) return game;
  write(game);
  write(path.join(path.dirname(game), 'longshot_version.txt'), 'version=v4.2.0\n');
  write(path.join(path.dirname(game), 'longshot_build.json'), '{"format":1}');
  if (builtAt) fs.utimesSync(game, builtAt, builtAt);
  return game;
}

// The launcher's data folder with one version in it.
function launcherData(dir, id = '0123456789abcdef', options = {}) {
  write(path.join(dir, 'profiles', 'default', 'profile.json'), '{"v":1}');
  return version(path.join(dir, 'versions', id), { record: true, builtAt: 1766000000, ...options });
}

const scanned = async (root) => (await achievements._internal.scanUnconfiguredInstalls([], { libraryDirs: [root], userDirs: [] })).map((record) => ({
  appid: record.appid,
  name: record.name,
  console: record.data.platform,
  gameDir: record.data.gameDir,
  exe: record.data.exe,
}));

const tile = (gameDir, exe) => ({ appid: idOf(gameDir), name: TITLE, console: 'Nintendo Switch 2', gameDir, exe });

test('each Longshot 4 layout in a library is one tile, timed on the built game', async () => {
  for (const linux of [false, true]) {
    const base = makeTempDir('aw-longshot-layouts-');
    const alone = path.join(base, 'alone', 'Zelda');
    const aloneGame = version(alone, { linux });
    assert.deepEqual(await scanned(path.join(base, 'alone')), [tile(alone, aloneGame)], 'a version folder');

    const data = path.join(base, 'data', 'My Longshot');
    const dataGame = launcherData(data, undefined, { linux });
    assert.deepEqual(await scanned(path.join(base, 'data')), [tile(path.join(data, 'versions'), dataGame)], 'the launcher data folder');

    const portable = path.join(base, 'portable', 'Ports', 'Zelda');
    write(path.join(portable, linux ? 'LongshotLauncher-v2-linux-x64.AppImage' : 'LongshotLauncher-v2-windows-x64.exe'));
    write(path.join(portable, 'Longshot', '.portable'), '');
    const portableData = path.join(portable, 'Longshot', 'data');
    const portableGame = launcherData(portableData, undefined, { linux });
    assert.deepEqual(await scanned(path.join(base, 'portable')), [tile(path.join(portableData, 'versions'), portableGame)], 'the portable launcher');

    const built = path.join(base, 'built', 'default');
    const builtGame = path.join(built, linux ? 'longshot-game' : 'longshot-game.exe');
    write(builtGame);
    write(path.join(built, 'longshot_build.json'), '{}');
    // On Windows a program with no extension is not listed by any other rule: this one names it.
    assert.deepEqual(await scanned(path.join(base, 'built')), [tile(built, builtGame)], 'the built game folder');
  }
});

test('the same launcher gives the same tile whichever of its folders is watched', async () => {
  const base = makeTempDir('aw-longshot-watched-');
  const data = path.join(base, 'Longshot', 'data');
  const game = launcherData(data);
  launcherData(data, 'fedcba9876543210', { builtAt: 1765000000 });
  const expected = [tile(path.join(data, 'versions'), game)];
  for (const root of [base, path.join(base, 'Longshot'), data, path.join(data, 'versions')]) assert.deepEqual(await scanned(root), expected, root);
  const alone = path.join(base, 'alone');
  version(alone);
  assert.deepEqual(await scanned(alone), [tile(alone, path.join(alone, 'builds', 'default', 'longshot-game.exe'))], 'a version folder watched itself');
});

test('a version added by an update keeps the tile and its id, and the newest build is the one timed', async () => {
  const base = makeTempDir('aw-longshot-update-');
  const data = path.join(base, 'Longshot');
  const first = launcherData(data);
  const [before] = await scanned(base);
  assert.equal(before.exe, first);
  const second = launcherData(data, 'fedcba9876543210', { builtAt: 1766200000 });
  assert.deepEqual(await scanned(base), [{ ...before, exe: second }]);
  // A build for a profile's code mods sits beside the default one.
  const modded = path.join(path.dirname(path.dirname(second)), '20261222', 'longshot-game.exe');
  write(modded);
  write(path.join(path.dirname(modded), 'longshot_build.json'), '{}');
  fs.utimesSync(modded, 1766300000, 1766300000);
  assert.deepEqual(await scanned(base), [{ ...before, exe: modded }]);
});

test('a versions folder of its own, and one whose first build is not done', async () => {
  const base = makeTempDir('aw-longshot-custom-');
  const custom = path.join(base, 'library', 'Zelda builds');
  const game = version(path.join(custom, '0123456789abcdef'), { record: true, builtAt: 1766000000 });
  version(path.join(custom, 'fedcba9876543210'), { record: true, built: false });
  assert.deepEqual(await scanned(path.join(base, 'library')), [tile(custom, game)]);

  launcherData(path.join(base, 'building', 'Longshot'), undefined, { built: false });
  version(path.join(base, 'building', 'Alone'), { built: false });
  assert.deepEqual(await scanned(path.join(base, 'building')), [], 'nothing to play yet, and no tile that would change id');
});

test('folders that only look alike are left to the other rules', () => {
  const base = makeTempDir('aw-longshot-alike-');
  fs.mkdirSync(path.join(base, 'minecraft', 'versions', '1.21'), { recursive: true });
  write(path.join(base, 'other', 'builds', 'default', 'longshot-game.exe'));
  write(path.join(base, 'bare', 'longshot-game.exe'));
  for (const name of ['minecraft', 'other', 'bare']) assert.equal(knownPortIn(path.join(base, name), listing), null, name);
});

test('the Watchdog times the built game, not the starter that waits for it', () => {
  const gameIndex = require('../../app/parser/gameIndex.js');
  const root = path.join(makeTempDir('aw-longshot-watchdog-'), 'Longshot');
  const exe = launcherData(root);
  achievements._internal.seedKnownPortPlaytime({ appid: 'local-10045407', source: 'Unconfigured', data: { knownPort: 'longshot', exe } }, TITLE);
  const row = gameIndex.get('local-10045407');
  assert.deepEqual([row.binary, row.exePath], ['longshot-game.exe', exe]);
  const starter = path.join(root, 'versions', '0123456789abcdef', 'Longshot.exe');
  const sessions = (processes) => buildSeededSessions({ gameIndex: [row], processes }).map((session) => [session.appid, [...session.pids]]);
  assert.deepEqual(sessions([{ pid: 5, process: 'Longshot.exe', filepath: starter }]), []);
  assert.deepEqual(sessions([{ pid: 5, process: 'Longshot.exe', filepath: starter }, { pid: 6, process: 'longshot-game.exe', filepath: exe }]), [['local-10045407', [6]]]);
});

test('a starter picked by hand still has the built game timed, another program picked is kept', () => {
  assert.equal(timedProgram('/v/builds/default/longshot-game', '/v/Longshot'), '/v/builds/default/longshot-game');
  assert.equal(timedProgram('/v/builds/default/longshot-game', '/l/LongshotLauncher.AppImage'), '/v/builds/default/longshot-game');
  assert.equal(timedProgram('/v/builds/default/longshot-game', '/t/Mine'), '/t/Mine');
  assert.equal(timedProgram('/old/bin/longshot.exe', '/old/longshot.exe'), '/old/longshot.exe', 'the old layout is as before');
});

test('the Play button asks what starts a Longshot copy before any way of starting it', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'app.js'), 'utf8');
  const play = source.slice(source.indexOf('onPlayButtonClick: async function'), source.indexOf('onConfigButtonClick: async function'));
  const asked = play.indexOf('longshotPort.startCommand(');
  assert.ok(asked > 0 && asked < play.indexOf('recompLauncher.playCommand(cfg.exe'));
});

test('the library game carries the built game for Play to start from, with no search of the folder', async () => {
  const base = makeTempDir('aw-longshot-library-');
  const exe = launcherData(path.join(base, 'Longshot'));
  const [record] = await achievements._internal.scanUnconfiguredInstalls([], { libraryDirs: [base], userDirs: [] });
  const option = { achievement: { lang: 'english', showHidden: true }, achievement_source: {}, steam: {}, fastStart: true };
  const game = await achievements.getSavedAchievementsForAppid(option, record, [record]);
  assert.deepEqual([game.name, game.installed, game.exe, game.exeConfident], [TITLE, true, exe, true]);
});

// ---------------------------------------------------------------- Longshot 4: what Play starts

function pc() {
  const local = makeTempDir('aw-longshot-pc-');
  const hosts = [{ id: 'native', kind: 'native', env: { LOCALAPPDATA: local } }];
  const launcher = path.join(local, 'Programs', 'LongshotLauncher', 'LongshotLauncher.exe');
  const settings = (value) => write(path.join(local, 'LongshotLauncher', 'launcher-settings.json'), JSON.stringify(value));
  return { local, hosts, launcher, settings };
}

test('Play on a version folder of its own starts its starter, with the arguments set for the game', () => {
  const { hosts } = pc();
  const dir = path.join(makeTempDir('aw-longshot-play-'), 'Zelda');
  const exe = version(dir);
  const starter = path.join(dir, 'Longshot.exe');
  assert.deepEqual(startCommand({ exe, gameDir: dir }, { hosts }), { file: starter, args: null });
  assert.deepEqual(startCommand({ exe }, { hosts }), { file: starter, args: null }, 'a card added by hand on the built game');
  assert.deepEqual(startCommand({ exe, picked: true, gameDir: dir }, { hosts }), { file: starter, args: null }, 'even picked, the built game cannot start');
});

test("Play on the launcher's versions goes through the launcher, for the profile it selected", () => {
  const { local, hosts, launcher, settings } = pc();
  const data = path.join(local, 'Longshot', 'data');
  const exe = launcherData(data);
  const gameDir = path.join(data, 'versions');
  assert.throws(() => startCommand({ exe, gameDir }, { hosts }), /Longshot Launcher/, 'no launcher: nothing started on an empty profile');
  write(launcher);
  assert.deepEqual(startCommand({ exe, gameDir }, { hosts }), { file: launcher, args: '--play' });
  const starter = path.join(gameDir, '0123456789abcdef', 'Longshot.exe');
  assert.deepEqual(startCommand({ exe: starter, picked: true, gameDir }, { hosts }), { file: launcher, args: '--play' }, 'a starter picked by hand');

  const moved = path.join(makeTempDir('aw-longshot-moved-'), 'Longshot');
  const movedExe = launcherData(moved);
  const asked = { exe: movedExe, gameDir: path.join(moved, 'versions') };
  assert.deepEqual(startCommand(asked, { hosts }), { file: launcher, args: '' }, 'versions the launcher does not use: its window only');
  settings({ format: 2, dataFolder: moved });
  assert.deepEqual(startCommand(asked, { hosts }), { file: launcher, args: '--play' }, 'the data folder moved in its settings');
  settings({ format: 2, buildsFolder: path.join(moved, 'versions') });
  assert.deepEqual(startCommand(asked, { hosts }), { file: launcher, args: '--play' }, 'only the versions moved');
});

test('Play on a portable launcher starts the program beside its folder', () => {
  const { hosts } = pc();
  const root = makeTempDir('aw-longshot-portable-');
  const program = write(path.join(root, 'LongshotLauncher-v2-windows-x64.exe'));
  write(path.join(root, 'Longshot', '.portable'), '');
  const exe = launcherData(path.join(root, 'Longshot', 'data'));
  assert.deepEqual(startCommand({ exe, gameDir: path.join(root, 'Longshot', 'data', 'versions') }, { hosts }), { file: program, args: '--play' });
});

test('Play on Linux uses the AppImage and its settings folder', () => {
  const data = makeTempDir('aw-longshot-linux-');
  const hosts = [{ id: 'linux', kind: 'linux', env: { LOCALAPPDATA: data } }];
  const exe = launcherData(path.join(data, 'longshot'), undefined, { linux: true });
  const program = write(path.join(data, 'longshot', 'LongshotLauncher.AppImage'));
  assert.deepEqual(startCommand({ exe, gameDir: path.join(data, 'longshot', 'versions') }, { hosts }), { file: program, args: '--play' });
});

test('Play leaves every other program, and the old Longshot layout, as they were', () => {
  const { hosts } = pc();
  const root = longshot(path.join(makeTempDir('aw-longshot-old-'), 'Longshot'));
  assert.equal(startCommand({ exe: path.join(root, 'longshot.exe'), gameDir: root }, { hosts }), null);
  assert.equal(startCommand({ exe: path.join(root, 'bin', 'longshot.exe'), gameDir: root }, { hosts }), null);
  const dir = path.join(root, '..', 'new');
  version(dir);
  assert.equal(startCommand({ exe: 'C:\\Tools\\Mine.exe', picked: true, gameDir: dir }, { hosts }), null, 'a program picked by hand');
  assert.equal(startCommand({ exe: 'C:\\Games\\Other\\Other.exe' }, { hosts }), null);
});

test('a built game with no starter around it never starts by itself', () => {
  const { hosts, launcher } = pc();
  const dir = path.join(makeTempDir('aw-longshot-bare-'), 'default');
  const exe = write(path.join(dir, 'longshot-game.exe'));
  write(path.join(dir, 'longshot_build.json'), '{}');
  assert.throws(() => startCommand({ exe, gameDir: dir }, { hosts }), /Longshot Launcher/);
  write(launcher);
  assert.deepEqual(startCommand({ exe, gameDir: dir }, { hosts }), { file: launcher, args: '' });
});

test('the starter of a RecompLauncher install is still handed to RecompLauncher', () => {
  const { local } = pc();
  const appData = path.join(local, 'Roaming');
  const hosts = [{ id: 'native', kind: 'native', env: { LOCALAPPDATA: local, APPDATA: appData } }];
  const root = path.join(local, 'Recomp Library', 'longshot');
  const exe = version(root);
  write(path.join(root, 'recomplauncher.json'), '{"start":{"program":["Longshot.exe","Longshot"]}}');
  write(path.join(appData, 'com.recomplauncher.app', 'library.json'), JSON.stringify({ installed: { longshot: { path: root, name: 'Longshot', exe: 'Longshot.exe' } } }));
  const program = write(path.join(local, 'RecompLauncher', 'recomplauncher.exe'));
  const start = startCommand({ exe, gameDir: root }, { hosts });
  assert.deepEqual(recompLauncher.playCommand(start.file, { hosts }), { file: program, args: ['--play', 'longshot'], id: 'longshot' });
  assert.equal(achievements._internal.launchedPortProgram(root), exe, 'timed on the built game');
});

// ---------------------------------------------------------------- Longshot 4: found with no watched folder

async function withLocalData(local, run) {
  const keys = ['LOCALAPPDATA', 'XDG_DATA_HOME'];
  const saved = keys.map((key) => process.env[key]);
  for (const key of keys) process.env[key] = local;
  try {
    return await run();
  } finally {
    keys.forEach((key, i) => (saved[i] === undefined ? delete process.env[key] : (process.env[key] = saved[i])));
  }
}

const linuxHere = process.platform === 'linux';
const defaultData = (local) => (linuxHere ? path.join(local, 'longshot') : path.join(local, 'Longshot', 'data'));
const found = async (scope) => (await achievements._internal.scanUnconfiguredInstalls([], scope)).filter((record) => record.data.knownPort === 'longshot');

test("the launcher's own versions are listed with no watched folder, once, under the same id", async () => {
  const local = makeTempDir('aw-longshot-unwatched-');
  await withLocalData(local, async () => {
    assert.deepEqual(await found(null), [], 'no launcher, no tile');
    const data = defaultData(local);
    const exe = launcherData(data, undefined, { linux: linuxHere });
    const gameDir = path.join(data, 'versions');
    const records = await found(null);
    assert.deepEqual(records.map((record) => [record.appid, record.data.gameDir, record.data.exe]), [[idOf(gameDir), gameDir, exe]]);
    assert.deepEqual(await found({ libraryDirs: [local], userDirs: [] }).then((list) => list.map((record) => record.appid)), [idOf(gameDir)], 'a parent watched: one tile');
  });
});

test('the versions folder the launcher settings name is found, on Windows and Linux hosts', () => {
  for (const kind of ['native', 'linux']) {
    const local = makeTempDir('aw-longshot-settings-');
    const hosts = [{ id: kind, kind, env: { LOCALAPPDATA: local } }];
    assert.deepEqual(launcherVersionFolders(hosts), []);
    const moved = path.join(makeTempDir('aw-longshot-builds-'), 'versions');
    fs.mkdirSync(moved, { recursive: true });
    const control = kind === 'linux' ? path.join(local, 'longshot', 'launcher') : path.join(local, 'LongshotLauncher');
    write(path.join(control, 'launcher-settings.json'), JSON.stringify({ buildsFolder: moved }));
    assert.deepEqual(launcherVersionFolders(hosts), [moved]);
  }
});

test('a launcher kept in a watched folder starts the game installed in the default place', () => {
  const { local, hosts } = pc();
  const data = path.join(local, 'Longshot', 'data');
  const exe = launcherData(data);
  const gameDir = path.join(data, 'versions');
  const library = makeTempDir('aw-longshot-loose-');
  const program = write(path.join(library, 'Longshot', 'LongshotLauncher-v2.2.1-windows-x64.exe'));
  assert.throws(() => startCommand({ exe, gameDir }, { hosts }), /Longshot Launcher/);
  assert.deepEqual(startCommand({ exe, gameDir }, { hosts, folders: [library] }), { file: program, args: '--play' });
  write(path.join(library, 'Longshot', 'Longshot', '.portable'), '');
  assert.throws(() => startCommand({ exe, gameDir }, { hosts, folders: [library] }), /Longshot Launcher/, 'a portable one plays its own data');
});
