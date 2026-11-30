'use strict';

/*
  PC ports of PS5 games: an AnyPS5 port (Astro's Playroom, Astro Bot) is found from the folder it
  runs in, by hand or through RecompLauncher, a KytyPS5 build shipped as a port (Demon's Souls PC)
  from its dspc-game.json. The list is the game's trophy2 package, the unlocks the port's own files,
  with their dates. A game dump with no port around it is not a port.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const fixture = require('../helpers/ps5Recomp.js');
const kytyFixture = require('../helpers/kytyps5.js');

const kyty = require('../../app/parser/kytyps5.js');
const parser = require('../../app/parser/ps5Recomp.js');
const portFinder = require('../../app/parser/portFinder.js');

kyty.setIconRoot(makeTempDir('aw-ps5recomp-icons-'));

const unlockedById = (data) => Object.fromEntries(parser.getAchievements(data).map((row) => [row.id, row.earned_time]));

test('a hand-installed AnyPS5 port lists its game with the trophies and dates it saved', async () => {
  const library = makeTempDir('aw-ps5recomp-playroom-');
  const run = fixture.makePlayroom(path.join(library, 'PlayroomNative'), { unlocks: { 1: 1793000000, 2: 1793000500 } });
  fixture.write(path.join(run, '_trophy', `${fixture.USER_ID}_0.stats.txt`), '10 3\n');

  const games = parser.scan(library);
  assert.deepEqual(games.map((g) => [g.appid, g.source, g.data.type]), [[fixture.APPID, 'PS5 Recomp', 'ps5recomp']]);
  const [game] = games;
  assert.equal(game.data.root, run);
  assert.equal(game.data.path, path.join(run, '_trophy'));

  const schema = await parser.getGameData(game.data, 'english');
  assert.equal(schema.appid, fixture.APPID);
  assert.equal(schema.name, "ASTRO's PLAYROOM");
  assert.deepEqual(schema.achievement.list.map((a) => [a.name, a.displayName, a.type, a.hidden]), [
    ['0', 'Playroom Master', 'P', 0],
    ['1', 'First Steps', 'B', 0],
    ['2', 'Secret Room', 'G', 1],
  ]);
  const french = await parser.getGameData(game.data, 'french');
  assert.equal(french.achievement.list[1].displayName, 'Premiers pas', "the user's language comes from the package");

  assert.deepEqual(unlockedById(game.data), { 1: 1793000000, 2: 1793000500 }, 'the stats file is not an unlock file');
});

test('every user and every second run folder of one game merge, the earliest date kept', () => {
  const install = makeTempDir('aw-ps5recomp-runs-');
  const first = fixture.makeRun(path.join(install, 'Build', 'Run'), { unlocks: { 1: 1793000900 } });
  fixture.writeUnlocks(first, { 2: 1793000100 }, { user: 7 });
  fixture.makeRun(path.join(install, 'Build', 'RunHybrid'), { unlocks: { 1: 1793000000 } });

  const games = parser.scan(install);
  assert.equal(games.length, 1, 'one tile for the game');
  assert.equal(games[0].data.stores.length, 2);
  assert.deepEqual(unlockedById(games[0].data), { 1: 1793000000, 2: 1793000100 });
});

test('a port is listed before its first unlock, from its trophy module, at 0%', () => {
  const library = makeTempDir('aw-ps5recomp-fresh-');
  fixture.makePlayroom(path.join(library, 'PlayroomNative'));
  const games = parser.scan(library);
  assert.deepEqual(games.map((g) => g.appid), [fixture.APPID]);
  assert.deepEqual(parser.getAchievements(games[0].data), []);
});

test('a RecompLauncher install finds its run folder and reads the list from the dump it was given', async () => {
  const library = makeTempDir('aw-ps5recomp-launcher-');
  const { run, dump } = fixture.makeLauncherInstall(path.join(library, 'Astro Bot'), makeTempDir('aw-ps5recomp-dumps-'), { unlocks: { 0: 1793001000 } });
  const games = parser.scan(library);
  assert.equal(games.length, 1);
  assert.equal(games[0].data.installRoot, path.join(library, 'Astro Bot'));
  assert.equal(games[0].data.root, run);
  assert.equal(games[0].data.listDir, dump);
  assert.equal((await parser.getGameData(games[0].data)).achievement.total, 3);
  assert.deepEqual(unlockedById(games[0].data), { 0: 1793001000 });
});

test("app0-aliases.txt sends the list to the dump when app0 holds no link to it", () => {
  const run = fixture.makeRun(makeTempDir('aw-ps5recomp-alias-'), { withGame: false });
  const dump = kytyFixture.makeGame(makeTempDir('aw-ps5recomp-alias-dump-'), { folder: 'dump' });
  fixture.write(path.join(run, 'app0-aliases.txt'), `/app0/data=${path.join(dump, 'data')};/app0/sce_sys=${path.join(dump, 'sce_sys')}`);
  const [game] = parser.scan(run);
  assert.equal(game && game.data.listDir, dump);
});

test("a KytyPS5 build shipped as a port reads Kyty's _Trophies files for the game dspc-game.json names", () => {
  const library = makeTempDir('aw-ps5recomp-kyty-');
  const { engine, dump } = fixture.makeKytyPort(path.join(library, 'DemonsSoulsPC'), makeTempDir('aw-ps5recomp-kyty-dump-'), { unlocks: { 1000: { 1: 1700000000, 2: 1700000300 } } });
  const games = parser.scan(library);
  assert.deepEqual(games.map((g) => g.appid), [fixture.APPID]);
  assert.equal(games[0].data.listDir, dump);
  assert.deepEqual(games[0].data.stores.map((s) => [s.kind, s.dir]), [['kyty', path.join(engine, '_Trophies', fixture.TITLE_ID)]]);
  assert.deepEqual(unlockedById(games[0].data), { 1: 1700000000, 2: 1700000300 });
});

test('a game dump, or a folder with app0 but no trophy store, is not a port', () => {
  const library = makeTempDir('aw-ps5recomp-none-');
  kytyFixture.makeGame(library, { folder: 'RawDump' });
  fixture.makeRun(path.join(library, 'NoStore'), { withModule: false });
  fixture.write(path.join(library, 'Other', 'eboot.bin'), 'ELF');
  assert.deepEqual(parser.scan(library), []);
  for (const name of ['RawDump', 'NoStore', 'Other']) assert.equal(parser.isPortFolder(path.join(library, name)), false, name);
  assert.equal(fs.existsSync(path.join(library, 'NoStore', '_trophy')), false);
});

test('a damaged unlock line is skipped, the rest of the file still counts', () => {
  const run = fixture.makeRun(makeTempDir('aw-ps5recomp-damaged-'));
  fixture.write(path.join(run, '_trophy', `${fixture.USER_ID}_0.txt`), `1 ${fixture.unixToTick(1793000000)}\n\nx y\n2 ${fixture.unixToTick(1793000060)}\r\n`);
  const [game] = parser.scan(run);
  assert.deepEqual(unlockedById(game.data), { 1: 1793000000 });
});

test('Smart find points at the run folder from app0/eboot.bin or an unlock file, never from a stats file', () => {
  assert.equal(portFinder.portFolderOf('PlayroomNative/Output/anykyty/app0/eboot.bin'), 'PlayroomNative/Output/anykyty');
  assert.equal(portFinder.portFolderOf('Astro/_trophy/268435456_0.txt'), 'Astro');
  assert.equal(portFinder.portFolderOf('Astro/_trophy/268435456_0.stats.txt'), null);
  assert.equal(parser.isProgressName('268435456_0.txt'), true);
  assert.equal(parser.isProgressName('268435456_0.txt.tmp'), false, 'the half-written copy before its rename');
});
