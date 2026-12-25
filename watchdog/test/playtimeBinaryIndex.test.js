'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { binaryMatchesProcess, buildBinaryIndex } = require('../playtime/seed.js');
const {
  getTrackableGameMatches,
  isOfficialSteamLibraryGame,
  filterGamesByAchievementSources,
  isInterpreterProcess,
  findGameForInterpreterChild,
  findGameForPortRuntime,
  shouldMuteBinary,
  candidateConfigDirs,
  relatedToFolder,
} = require('../playtime/monitor.js');

function legacyTrackableMatches(gameIndex, process, isIgnored) {
  return gameIndex.filter(
    (game) => binaryMatchesProcess(game.binary, process) && !isIgnored(game.appid) && !String(game.name || '').toLowerCase().includes('demo')
  );
}

test('indexed live matches preserve Unreal aliases, collisions, and game-index order', () => {
  const gameIndex = [
    { appid: 'first', name: 'First', binary: 'shared.exe' },
    { appid: 'second', name: 'Second', binary: 'shared.exe' },
    { appid: 'unreal-base', name: 'Unreal base', binary: 'unreal.exe' },
    { appid: 'unreal-shipping', name: 'Unreal shipping', binary: 'unreal-Win64-Shipping.exe' },
    { appid: 'portable', name: 'Portable', binary: 'portable-game' },
    { appid: 'trimmed', name: 'Trimmed', binary: ' padded.exe ' },
  ];
  const index = buildBinaryIndex(gameIndex);
  const neverIgnored = () => false;

  assert.deepEqual(getTrackableGameMatches(index, 'shared.exe', neverIgnored).map((game) => game.appid), ['first', 'second']);
  assert.deepEqual(getTrackableGameMatches(index, 'unreal-Win64-Shipping.exe', neverIgnored).map((game) => game.appid), ['unreal-base', 'unreal-shipping']);
  assert.deepEqual(getTrackableGameMatches(index, 'portable-game', neverIgnored).map((game) => game.appid), ['portable']);
  assert.deepEqual(getTrackableGameMatches(index, 'padded.exe', neverIgnored).map((game) => game.appid), ['trimmed']);
});

test('indexed live matches remain equivalent to the legacy scan while filters change', () => {
  const binaries = ['alpha.exe', 'beta.exe', 'unreal.exe', 'portable-game', ' spaced.exe ', 'alpha-Win64-Shipping.exe', null, ''];
  const gameIndex = Array.from({ length: 128 }, (_, index) => ({
    appid: String(index),
    name: index % 13 === 0 ? `Demo ${index}` : `Game ${index}`,
    binary: binaries[index % binaries.length],
  }));
  const binaryIndex = buildBinaryIndex(gameIndex);
  const processes = [
    'alpha.exe',
    'ALPHA.EXE',
    'alpha-Win64-Shipping.exe',
    'unreal-Win64-Shipping.exe',
    'portable-game',
    'spaced.exe',
    ' spaced.exe',
    'unknown.exe',
    '',
    null,
  ];
  const ignored = new Set(['1', '3', '7']);
  const isIgnored = (appid) => ignored.has(String(appid));

  for (const process of processes) {
    assert.deepEqual(
      getTrackableGameMatches(binaryIndex, process, isIgnored).map((game) => game.appid),
      legacyTrackableMatches(gameIndex, process, isIgnored).map((game) => game.appid),
      `matches ${String(process)}`
    );
  }

  // The index intentionally contains only binary candidates. Exclusions are evaluated on each
  // event, so a changed exclusion list takes effect without an index rebuild.
  ignored.add('0');
  ignored.add('8');
  assert.deepEqual(
    getTrackableGameMatches(binaryIndex, 'alpha.exe', isIgnored).map((game) => game.appid),
    legacyTrackableMatches(gameIndex, 'alpha.exe', isIgnored).map((game) => game.appid)
  );
});

test('disabled official Steam games are excluded from the playtime index while emulator entries remain trackable', () => {
  const games = [
    { appid: '1812620', name: 'DSX', binary: 'DSX.exe', source: 'Steam (Shirow)' },
    { appid: 'goldberg', name: 'Emulated game', binary: 'game.exe', source: 'Goldberg' },
  ];

  assert.equal(isOfficialSteamLibraryGame(games[0]), true);
  assert.equal(isOfficialSteamLibraryGame(games[1]), false);
  assert.deepEqual(
    filterGamesByAchievementSources(games, { achievement_source: { legitSteam: 0 } }).map((game) => game.appid),
    ['goldberg']
  );
  assert.deepEqual(
    filterGamesByAchievementSources(games, { achievement_source: { legitSteam: 1 } }).map((game) => game.appid),
    ['1812620', 'goldberg']
  );
});

// A Java game's launcher spawns javaw.exe and exits; the process name never matches gameIndexByBinary
// (java.exe/javaw.exe are excluded from exe-detection on purpose), so the install folder is what has
// to identify it instead.
test('a bundled JRE is attributed to the known game whose install folder contains it', () => {
  const gameIndex = [
    { appid: '111', name: "Lenna's Inception", exePath: path.join('C:', 'Games', 'Lenna', 'LennaLauncher.exe') },
    { appid: '222', name: 'Unrelated', exePath: path.join('C:', 'Games', 'Other', 'Other.exe') },
  ];
  const javaw = path.join('C:', 'Games', 'Lenna', 'jre', 'bin', 'javaw.exe');

  assert.equal(isInterpreterProcess('javaw.exe'), true);
  assert.equal(isInterpreterProcess('java.exe'), true);
  assert.equal(isInterpreterProcess('notepad.exe'), false);

  const match = findGameForInterpreterChild('javaw.exe', javaw, gameIndex);
  assert.equal(match && match.appid, '111');

  // A non-interpreter process is never matched this way, even from inside the same folder.
  assert.equal(findGameForInterpreterChild('somehelper.exe', javaw, gameIndex), null);

  // A JRE outside every known game's folder (a system-wide install) matches nothing here.
  const systemJavaw = path.join('C:', 'Program Files', 'Java', 'bin', 'javaw.exe');
  assert.equal(findGameForInterpreterChild('javaw.exe', systemJavaw, gameIndex), null);
});

test("a console port's runtime counts as its game, its tools and other games' programs do not", () => {
  const root = path.join('C:', 'Games', 'The Order 1886');
  const rows = [
    { appid: 'ps4recomp-NPWR06616_00', name: 'The Order: 1886', source: 'PS4 Recomp', exePath: path.join(root, 'The Order 1886.exe') },
    { appid: '10', name: 'Other', source: 'Steam', exePath: path.join('C:', 'Games', 'Other', 'Other.exe') },
  ];
  const appidOf = (...parts) => findGameForPortRuntime(parts.at(-1), path.join(...parts), rows)?.appid;
  assert.equal(appidOf(root, 'bin', 'order1886-runtime.exe'), 'ps4recomp-NPWR06616_00');
  assert.equal(appidOf(root, 'bin', 'order1886'), 'ps4recomp-NPWR06616_00', 'a native Linux build');
  assert.equal(appidOf(root, 'build', 'x-probe.exe'), 'ps4recomp-NPWR06616_00');
  assert.equal(appidOf(root, 'bin', 'ffmpeg.exe'), undefined);
  assert.equal(appidOf(root, 'tools', 'shader.exe'), undefined);
  assert.equal(appidOf('C:', 'Games', 'Other', 'bin', 'other-runtime.exe'), undefined);
});

// #154: Steam starts Slay the Spire as <game>\jre\bin\javaw.exe, and the shipped mute list names javaw.exe.
test('a muted javaw.exe under a known game folder is kept, anywhere else it stays muted', () => {
  const muted = ['java.exe', 'javaw.exe', 'Updater.exe'];
  const gameIndex = [{ appid: '646570', name: 'Slay the Spire', exePath: path.join('C:', 'Games', 'SlayTheSpire', 'SlayTheSpire.exe') }];
  const bundled = path.join('C:', 'Games', 'SlayTheSpire', 'jre', 'bin', 'javaw.exe');
  const system = path.join('C:', 'Program Files', 'Java', 'bin', 'javaw.exe');

  assert.equal(shouldMuteBinary('javaw.exe', bundled, muted, gameIndex), false);
  assert.equal(shouldMuteBinary('javaw.exe', system, muted, gameIndex), true);
  assert.equal(shouldMuteBinary('javaw.exe', '', muted, gameIndex), true);
  // A native exe in the list stays muted, even from inside a game's folder.
  assert.equal(shouldMuteBinary('updater.exe', path.join('C:', 'Games', 'SlayTheSpire', 'Updater.exe'), muted, gameIndex), true);
  assert.equal(shouldMuteBinary('notepad.exe', system, muted, gameIndex), false);
});

test('candidateConfigDirs climbs above a bundled interpreter but never above an ordinary exe', () => {
  const jreBin = path.join('C:', 'Games', 'Foo', 'jre', 'bin');
  const dirs = candidateConfigDirs(jreBin, 'javaw.exe');
  assert.ok(dirs.includes(jreBin));
  assert.ok(dirs.includes(path.join('C:', 'Games', 'Foo')), 'must climb up to the install root');
  assert.ok(dirs.length > 1);

  assert.deepEqual(candidateConfigDirs(jreBin, 'FooLauncher.exe'), [jreBin]);
});

test('candidateConfigDirs stops below a folder shared by many installs', () => {
  // A system JRE must not glob Program Files, a library root or the whole drive for a marker.
  const systemBin = path.join('C:\\', 'Program Files', 'Eclipse Adoptium', 'jdk-21', 'bin');
  const dirs = candidateConfigDirs(systemBin, 'javaw.exe');
  assert.ok(!dirs.includes(path.join('C:\\', 'Program Files')));
  assert.ok(!dirs.includes('C:\\'));
  assert.ok(dirs.includes(path.join('C:\\', 'Program Files', 'Eclipse Adoptium')));

  const libraryBin = path.join('D:\\', 'SteamLibrary', 'steamapps', 'common', 'Foo', 'jre', 'bin');
  assert.deepEqual(candidateConfigDirs(libraryBin, 'javaw.exe'), [
    libraryBin,
    path.join('D:\\', 'SteamLibrary', 'steamapps', 'common', 'Foo', 'jre'),
    path.join('D:\\', 'SteamLibrary', 'steamapps', 'common', 'Foo'),
  ]);
});

// steam_cache/schema/gameIndex.json is a stale, uncurated catalogue: a single hit from it alone must
// not hijack a game just because it happens to share an exe name.
test('relatedToFolder rejects an unrelated legacy-catalogue title but accepts a matching one', () => {
  const khazanPath = path.join('C:', 'Games', 'Khazan', 'Khazan.exe');
  assert.equal(relatedToFolder('Waifu BBQ Simulator', khazanPath), false, 'a catalogue-only match with no folder relation must not be trusted');
  assert.equal(relatedToFolder('Khazan', khazanPath), true);
  assert.equal(relatedToFolder('The First Berserker: Khazan', khazanPath), true);
});
