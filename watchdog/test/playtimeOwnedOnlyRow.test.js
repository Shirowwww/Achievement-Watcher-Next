'use strict';

/*
  #262: starting Rocket League from Epic opened a session for METAL GEAR SOLID 2, a game the Steam
  account owns but that is not installed. Its row (binary launcher.exe, from the store's launch
  data) claimed Rocket League's Launcher.exe by name alone. A row with no known install must find
  evidence on this machine before it claims a generic executable name, in the live monitor and in
  the sessions seeded at startup.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildBinaryIndex, buildSeededSessions } = require('../playtime/seed.js');
const { gameMatchesForProcess } = require('../playtime/monitor.js');

const ROCKET_LEAGUE_LAUNCHER = 'D:\\Games\\Epic Games\\rocketleague\\Binaries\\Win64\\Launcher.exe';
const noneIgnored = () => false;
const noInstall = () => '';
const noConfiguredExe = () => '';

const mgs2 = (extra = {}) => ({
  appid: '2131640',
  name: 'METAL GEAR SOLID 2: Sons of Liberty - Master Collection Version',
  binary: 'launcher.exe',
  source: 'Steam (VinnyLux)',
  ...extra,
});

function match(rows, process, filepath, options = {}) {
  const index = buildBinaryIndex(rows);
  return gameMatchesForProcess(index, process, filepath, { isIgnored: noneIgnored, exePathFor: noConfiguredExe, installDirFor: noInstall, ...options }).map((game) => game.appid);
}

function installFolder(t, ...parts) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-owned-only-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, ...parts);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, 'MZ');
  return { root, file };
}

test('an owned-only row does not claim another game\'s Launcher.exe (#262)', () => {
  assert.deepEqual(match([mgs2()], 'Launcher.exe', ROCKET_LEAGUE_LAUNCHER), []);
});

test('the other generic names are refused the same way', () => {
  for (const name of ['setup.exe', 'game.exe', 'start.exe']) {
    assert.deepEqual(match([mgs2({ binary: name })], name, `D:\\Games\\Epic Games\\rocketleague\\${name}`), [], name);
  }
});

test('an owned row claims a process running from the folder Steam installed it in', () => {
  const installed = 'E:\\SteamLibrary\\steamapps\\common\\MGS2';
  const found = match([mgs2()], 'launcher.exe', `${installed}\\launcher.exe`, { installDirFor: () => installed });
  assert.deepEqual(found, ['2131640']);
  assert.deepEqual(match([mgs2()], 'launcher.exe', ROCKET_LEAGUE_LAUNCHER, { installDirFor: () => installed }), []);
});

test('a row without a recorded install claims a generic exe from a folder named like the game', () => {
  const found = match([mgs2({ name: 'Rocket League' })], 'Launcher.exe', 'D:\\Games\\Rocket League\\Launcher.exe');
  assert.deepEqual(found, ['2131640']);
});

test('a loader or launcher in a subfolder of the game counts by the game\'s folder', () => {
  const rocket = mgs2({ name: 'Rocket League®' });
  assert.deepEqual(match([rocket], 'Launcher.exe', ROCKET_LEAGUE_LAUNCHER), ['2131640']);
  const yakuza = mgs2({ name: "Yakuza 0 Director's Cut", binary: 'steamclient_loader_x64.exe' });
  const loader = 'steamclient_loader_x64.exe';
  assert.deepEqual(match([yakuza], loader, `D:\\SteamLibrary\\steamapps\\common\\Yakuza 0\\_ColdClient\\${loader}`), ['2131640']);
  assert.deepEqual(match([yakuza], loader, `D:\\SteamLibrary\\steamapps\\common\\AO Tennis\\_ColdClient\\${loader}`), []);
});

test('an installed game with launcher.exe in its own folder is still tracked', (t) => {
  const { file } = installFolder(t, 'MGS2', 'launcher.exe');
  const row = mgs2({ exePath: file });
  assert.deepEqual(match([row], 'launcher.exe', file), ['2131640']);
  assert.deepEqual(match([row], 'Launcher.exe', ROCKET_LEAGUE_LAUNCHER), [], 'a copy elsewhere is another program');
});

test('a game whose exe the user configured is tracked from that folder', (t) => {
  const { file } = installFolder(t, 'Chosen', 'Launcher.exe');
  assert.deepEqual(match([mgs2()], 'Launcher.exe', file, { exePathFor: () => file }), ['2131640']);
});

test('a hand-added game whose recorded exe has moved is still tracked by name', () => {
  const row = mgs2({ source: 'Manual', exePath: 'D:\\gone\\launcher.exe' });
  assert.deepEqual(match([row], 'launcher.exe', 'E:\\moved\\launcher.exe'), ['2131640']);
});

test('a distinctive executable name is the game\'s wherever it runs', () => {
  const row = mgs2({ binary: 'METAL GEAR SOLID2.exe' });
  assert.deepEqual(match([row], 'METAL GEAR SOLID2.exe', 'F:\\Backup\\MGS2\\METAL GEAR SOLID2.exe'), ['2131640']);
});

test('a process whose path is unreadable keeps matching by name', () => {
  assert.deepEqual(match([mgs2()], 'launcher.exe', ''), ['2131640']);
});

test('startup seeding skips an owned-only row on a stranger\'s Launcher.exe', () => {
  const processes = [{ pid: 18780, process: 'Launcher.exe', filepath: ROCKET_LEAGUE_LAUNCHER }];
  const seeded = buildSeededSessions({ gameIndex: [mgs2()], processes, installDirFor: noInstall });
  assert.deepEqual(seeded, []);
});

test('startup seeding still follows a launch appid for the owned row', () => {
  const processes = [{ pid: 18780, process: 'Launcher.exe', filepath: ROCKET_LEAGUE_LAUNCHER }];
  const seeded = buildSeededSessions({ gameIndex: [mgs2()], processes, installDirFor: noInstall, launchAppidFor: () => '2131640' });
  assert.deepEqual(
    seeded.map((session) => [session.appid, session.launchAppid]),
    [['2131640', '2131640']]
  );
});

test('startup seeding tracks an installed row on its own launcher.exe', () => {
  const installed = 'E:\\SteamLibrary\\steamapps\\common\\MGS2';
  const processes = [{ pid: 7, process: 'launcher.exe', filepath: `${installed}\\launcher.exe` }];
  const seeded = buildSeededSessions({ gameIndex: [mgs2()], processes, installDirFor: () => installed });
  assert.deepEqual(
    seeded.map((session) => session.appid),
    ['2131640']
  );
});
