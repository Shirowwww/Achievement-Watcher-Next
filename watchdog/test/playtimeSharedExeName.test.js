'use strict';

/*
  #250: two RPG Maker games both start a Game.exe. Running Look Outside's opened a session for BLACK
  SOULS, a manual game whose executable is in another folder, because the name alone matched. A row
  that knows its install claims only processes from that install, in every place that maps a process
  to a game: the live monitor, the sessions seeded at startup and the unlock notification's guard.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildBinaryIndex, buildSeededSessions, claimsProcess, runsGame } = require('../playtime/seed.js');
const { gameMatchesForProcess } = require('../playtime/monitor.js');

function installs(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-shared-exe-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const exe = (...parts) => {
    const file = path.join(root, ...parts, 'Game.exe');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'MZ');
    return file;
  };
  return {
    blackSouls: exe('RPG', 'BLACK-SOULS-AnkerGames', 'BLACK SOULS'),
    lookOutside: exe('horror', 'Look-Outside-AnkerGames', 'Look Outside'),
  };
}

function blackSoulsRow(exePath = '') {
  return { appid: 'manual-672147e6ace4', name: 'BLACK SOULS', binary: 'Game.exe', source: 'Manual', ...(exePath ? { exePath } : {}) };
}

const noneIgnored = () => false;

test('a Game.exe from another folder does not match a manual game whose exe is configured elsewhere', (t) => {
  const exes = installs(t);
  const index = buildBinaryIndex([blackSoulsRow()]);
  const exePathFor = (appid) => (appid === 'manual-672147e6ace4' ? exes.blackSouls : '');

  const fromLookOutside = gameMatchesForProcess(index, 'Game.exe', exes.lookOutside, { isIgnored: noneIgnored, exePathFor });
  const fromBlackSouls = gameMatchesForProcess(index, 'Game.exe', exes.blackSouls, { isIgnored: noneIgnored, exePathFor });

  assert.deepEqual(fromLookOutside, [], 'Look Outside is left to the appid lookup, not filed under BLACK SOULS');
  assert.deepEqual(
    fromBlackSouls.map((game) => game.appid),
    ['manual-672147e6ace4']
  );
});

test('with both games indexed, each Game.exe goes to its own game', (t) => {
  const exes = installs(t);
  const lookOutside = { appid: '3373660', name: 'Look Outside', binary: 'Game.exe', exePath: exes.lookOutside };
  const index = buildBinaryIndex([blackSoulsRow(exes.blackSouls), lookOutside]);

  const matched = gameMatchesForProcess(index, 'Game.exe', exes.lookOutside, { isIgnored: noneIgnored, exePathFor: () => '' });

  assert.deepEqual(
    matched.map((game) => game.appid),
    ['3373660']
  );
});

test('a recorded exe that is gone, or a process path that cannot be read, still matches by name', (t) => {
  const exes = installs(t);
  const moved = blackSoulsRow(path.join(path.dirname(exes.blackSouls), 'gone', 'Game.exe'));

  assert.equal(claimsProcess(moved, exes.lookOutside), true, 'a moved game is still tracked');
  assert.equal(claimsProcess(blackSoulsRow(exes.blackSouls), ''), true, 'no path, nothing to tell them apart');
  assert.equal(claimsProcess(blackSoulsRow(exes.blackSouls), exes.lookOutside), false);
});

test('a process below the known install is that game (a launcher starting Binaries/Win64)', (t) => {
  const exes = installs(t);
  const nested = path.join(path.dirname(exes.blackSouls), 'Binaries', 'Win64', 'Game-Win64-Shipping.exe');

  assert.equal(claimsProcess(blackSoulsRow(exes.blackSouls), nested), true);
});

// Cases replayed from users' playtime logs (#250 regressions check).
test('a bare process name, a path Windows would not give, still matches', (t) => {
  const exes = installs(t);
  assert.equal(claimsProcess(blackSoulsRow(exes.blackSouls), 'Game.exe'), true);
});

test('an Unreal launcher at the root is the game whose exe sits in Binaries/Win64', () => {
  const root = path.join(os.tmpdir(), 'Lies.of.P-InsaneRamZes');
  const row = { appid: '1627720', name: 'Lies of P', binary: 'LOP.exe', exePath: path.join(root, 'LiesofP', 'Binaries', 'Win64', 'LOP-Win64-Shipping.exe') };
  assert.equal(claimsProcess(row, path.join(root, 'LOP.exe'), { exists: () => true }), true);
});

test('a distinctive exe in a second install of the game is still the game', () => {
  const row = { appid: '1072500', name: 'AO Tennis 2', binary: 'tennis2.exe', exePath: 'D:\\Games\\AO Tennis 2\\tennis2.exe' };
  const other = 'D:\\SteamLibrary\\steamapps\\common\\AO International Tennis 2\\tennis2.exe';
  assert.equal(claimsProcess(row, other, { exists: () => true }), true);
});

test('a shared loader or launcher name in another game folder is not the game', () => {
  const yakuza = { appid: '638970', name: 'Yakuza 0', binary: 'steamclient_loader_x64.exe', exePath: 'D:\\SteamLibrary\\steamapps\\common\\Yakuza 0\\_ColdClient\\steamclient_loader_x64.exe' };
  const heavyCargo = 'D:\\SteamLibrary\\steamapps\\common\\Heavy Cargo\\_ColdClient\\steamclient_loader_x64.exe';
  assert.equal(claimsProcess(yakuza, heavyCargo, { exists: () => true }), false);
  const rocketLeague = { appid: '252950', name: 'Rocket League', binary: 'Launcher.exe', exePath: 'F:\\Epic Games\\rocketleague\\Binaries\\Win64\\Launcher.exe' };
  assert.equal(claimsProcess(rocketLeague, 'F:\\SteamLibrary\\steamapps\\common\\Resident Evil 5\\Launcher.exe', { exists: () => true }), false);
});

test('a distinctive name several rows answer to is told apart by folder', () => {
  const row = { appid: '1', name: 'A', binary: 'same.exe', exePath: 'C:\\A\\same.exe' };
  assert.equal(claimsProcess(row, 'C:\\B\\same.exe', { exists: () => true }), true);
  assert.equal(claimsProcess(row, 'C:\\B\\same.exe', { exists: () => true, shared: true }), false);
});

test('Linux paths: a Wine Game.exe in another prefix folder is not the game', (t) => {
  const exes = installs(t);
  const row = blackSoulsRow(exes.blackSouls);
  const other = exes.lookOutside.replace(/\\/g, '/');

  assert.equal(claimsProcess(row, other), false, 'forward slashes compare the same');
  assert.equal(claimsProcess(row, exes.blackSouls.replace(/\\/g, '/').toUpperCase()), true, 'Wine paths ignore case');
});

test('a game already running at startup is seeded only from its own install', (t) => {
  const exes = installs(t);
  const paths = { 11: exes.lookOutside, 12: exes.blackSouls };
  const seed = (pids) =>
    buildSeededSessions({
      gameIndex: [blackSoulsRow(exes.blackSouls)],
      processes: pids.map((pid) => ({ pid, process: 'Game.exe' })),
      resolvePath: (pid) => paths[pid],
    });

  assert.deepEqual(seed([11]), [], 'Look Outside running at startup is not BLACK SOULS');
  const [session] = seed([11, 12]);
  assert.deepEqual([...session.pids], [12]);
  assert.equal(session.exePath, exes.blackSouls);
});

test('the unlock guard sees BLACK SOULS running only when its own Game.exe runs', (t) => {
  const exes = installs(t);
  const row = blackSoulsRow(exes.blackSouls);
  const paths = { 11: exes.lookOutside, 12: exes.blackSouls };
  const resolvePath = (pid) => paths[pid];

  assert.equal(runsGame(row, [{ pid: 11, process: 'Game.exe' }], { resolvePath }), false);
  assert.equal(runsGame(row, [{ pid: 11, process: 'Game.exe' }, { pid: 12, process: 'GAME.EXE' }], { resolvePath }), true);
  assert.equal(runsGame({ ...row, exePath: '' }, [{ pid: 11, process: 'Game.exe' }], { resolvePath }), true, 'no known install: the name decides, as before');
});

test('the program of a hand-added game counts for its card, even when the card names the launcher', (t) => {
  const { libraryCopyOf } = require('../playtime/seed.js');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-hand-added-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const launcher = path.join(root, 'Red Dead Redemption 2', 'Launcher.exe');
  const program = path.join(root, 'Red Dead Redemption 2', 'RDR2.exe');
  const elsewhere = path.join(root, 'Other', 'RDR2.exe');
  fs.mkdirSync(path.dirname(launcher), { recursive: true });
  fs.writeFileSync(launcher, 'MZ');
  const card = { appid: 'manual-c19fddba6f07', steamappid: '1174180', name: 'Red Dead Redemption 2', binary: 'Launcher.exe', source: 'Manual', exePath: launcher };
  const catalogue = { appid: '1174180', name: 'Red Dead Redemption 2', binary: 'RDR2.exe', catalogueOnly: true };

  assert.equal(libraryCopyOf(catalogue, [catalogue, card], program), card);
  assert.equal(libraryCopyOf(catalogue, [catalogue, card], elsewhere), catalogue, 'another copy is not the hand-added one');
  assert.equal(libraryCopyOf({ ...catalogue, exePath: program }, [card], program).appid, '1174180', 'a row installed there keeps its game');
  const [session] = buildSeededSessions({ gameIndex: [catalogue, card], processes: [{ process: 'RDR2.exe', pid: 7, filepath: program }] });
  assert.equal(session.appid, card.appid);
});
