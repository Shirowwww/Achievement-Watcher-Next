'use strict';

/*
  Quiver Launcher installs community ports into its own apps folder and records each one in its data
  folder (installs.json for Quiver 4, apps.json for Quiver 3). Every port AW reads is found there as
  installed, wherever Quiver put it, and the program Quiver records for it is the one the Watchdog
  times. Layouts from tgeorgiadis/quiver-launcher: src-tauri/src/lib.rs (data folder, portable copy),
  apps_folder.rs (apps-folder.json), v3.rs (apps.json) and apps/launcher/src/store.tsx (Install).
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { peBytes } = require('../helpers/fakePe.js');
const ps3Fixture = require('../helpers/ps3Recomp.js');

const saved = { AW_USER_DATA: process.env.AW_USER_DATA, APPDATA: process.env.APPDATA, LOCALAPPDATA: process.env.LOCALAPPDATA };
process.env.AW_USER_DATA = makeTempDir('aw-quiver-userdata-');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
const gameIndex = require('../../app/parser/gameIndex.js');
const quiver = require('../../app/parser/quiver.js');
const portLaunchers = require('../../app/util/portLaunchers.js');
const recompPorts = require('../../app/parser/recompPorts.js');
const { pathKey } = require('../../app/util/winHosts.js');
const { buildSeededSessions } = require('../../watchdog/playtime/seed.js');
achievements.initDebug({ isDev: false, userDataPath: makeTempDir('aw-quiver-logs-') });
test.after(() => {
  Module._load = originalLoad;
  for (const [name, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

const OPTION = { achievement: { lang: 'english', showHidden: true }, achievement_source: {}, steam: {}, fastStart: true };
const SOURCE = { ps3recomp: true, ps4recomp: false, ps5recomp: false, x360recomp: false };

function put(file, bytes) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
}

const writeJson = (file, value) => put(file, JSON.stringify(value));

// A fresh profile whose roaming and local app data hold only what the test writes.
function profile() {
  const home = makeTempDir('aw-quiver-profile-');
  process.env.APPDATA = path.join(home, 'Roaming');
  process.env.LOCALAPPDATA = path.join(home, 'Local');
  return { v4: path.join(process.env.APPDATA, 'com.quiverlauncher.app'), v3: path.join(process.env.LOCALAPPDATA, 'QuiverLauncher') };
}

// A shipped PS3 port as Quiver unpacks it, with a bigger program beside it that a guess would take.
function ps3Port(root) {
  ps3Fixture.makePort(root);
  put(path.join(root, 'Game.exe'), peBytes(3 * 1024 * 1024));
  put(path.join(root, 'Tools', 'shader-cache-builder.exe'), peBytes(40 * 1024 * 1024));
  put(path.join(root, '.quiver-version'), '1.2.0');
  return path.join(root, 'Game.exe');
}

const isMine = (root) => (record) => record.data && pathKey(record.data.gameDir || record.data.root || '') === pathKey(root);

// The game as the library shows it (its installed flag) and its row in the index the Watchdog times from.
async function seed(record) {
  const game = await achievements.getSavedAchievementsForAppid(OPTION, record, [record]);
  return { game, row: gameIndex.get(record.appid) };
}

// The scan finds the port, its row is installed and tied to the program Quiver records, which the Watchdog times.
async function assertTimed(root, program) {
  const found = achievements._internal.launcherGames(SOURCE, []).filter(isMine(root));
  assert.equal(found.length, 1, `the scan finds the port in ${root}`);
  const { game, row } = await seed(found[0]);
  assert.equal(game.installed, true);
  assert.equal(row.exePath, program);
  assert.equal(row.binary, path.basename(program));
  const sessions = buildSeededSessions({ gameIndex: [row], processes: [{ pid: 9, process: path.basename(program), filepath: program }], exePathFor: () => program });
  assert.deepEqual(sessions.map((session) => session.appid), [row.appid]);
  return row;
}

test('Quiver 4: a port in the default apps folder is found and the program of its record is timed', async () => {
  const { v4 } = profile();
  const root = path.join(v4, 'apps', 'Demon Port');
  const program = ps3Port(root);
  writeJson(path.join(v4, 'installs.json'), { 'github:someone/demon-port': { version: '1.2.0', folder: 'Demon Port', executables: ['Game*.exe'] } });

  assert.deepEqual(portLaunchers.installFolders().filter((dir) => pathKey(dir) === pathKey(root)), [path.resolve(root)]);
  assert.equal(portLaunchers.gameProgram(root), program);
  await assertTimed(root, program);
});

test('Quiver 4: an apps folder moved through apps-folder.json, in a console folder, with the program chosen in Launch options', async () => {
  const { v4 } = profile();
  const moved = makeTempDir('aw-quiver-moved-apps-');
  const root = path.join(moved, 'Ports', 'PS3', 'Demon Port');
  ps3Port(root);
  const chosen = path.join(root, 'bin', 'DemonPort.exe');
  put(chosen, peBytes(2 * 1024 * 1024));
  writeJson(path.join(v4, 'apps-folder.json'), { path: moved });
  writeJson(path.join(v4, 'installs.json'), {
    demon: { version: '1.2.0', folder: 'Demon Port', group: 'Ports/PS3', executables: ['Game.exe'], launch: { executable: 'bin/DemonPort.exe' } },
  });

  await assertTimed(root, chosen);
});

test('Quiver 3: apps.json in its local data folder, its apps in the folder its settings name', async () => {
  const { v3 } = profile();
  const apps = makeTempDir('aw-quiver3-apps-');
  const root = path.join(apps, 'DemonPort');
  ps3Port(root);
  writeJson(path.join(v3, 'settings.json'), { AppsPath: apps });
  writeJson(path.join(v3, 'apps.json'), { Apps: [{ Name: 'Demon Port', Repository: 'someone/demon-port', FolderName: 'DemonPort' }] });

  const found = achievements._internal.launcherGames(SOURCE, []).filter(isMine(root));
  assert.equal(found.length, 1);
  const { game, row } = await seed(found[0]);
  assert.equal(game.installed, true);
  // Quiver 3 records no program: AW's own guess, the biggest one, stays inside the install.
  assert.equal(row.exePath, path.join(root, 'Tools', 'shader-cache-builder.exe'));
});

test('an N64 recompilation Quiver installed is read by the PC Port source, its recorded program timed', () => {
  const { v4 } = profile();
  const root = path.join(v4, 'apps', 'Road Rash 64');
  const program = path.join(root, 'RoadRash64Recompiled.exe');
  put(program, peBytes(4 * 1024 * 1024));
  put(path.join(root, 'crashpad_handler.exe'), peBytes(9 * 1024 * 1024));
  writeJson(path.join(v4, 'installs.json'), { rr64: { version: '1.0.0', folder: 'Road Rash 64', executables: ['RoadRash64Recompiled*.exe'] } });

  const entry = recompPorts.knownEntries().find((candidate) => candidate.data.port === 'rr64');
  assert.ok(entry, 'found without any folder from the user');
  assert.equal(pathKey(entry.data.root), pathKey(root));
  assert.equal(portLaunchers.gameProgram(root), program);
});

test('a Windows installer port is found where its program is, and a program outside the install is never timed', () => {
  const { v4 } = profile();
  const elsewhere = makeTempDir('aw-quiver-msi-');
  const program = path.join(elsewhere, 'Port.exe');
  put(program, peBytes(1024 * 1024));
  const loose = path.join(v4, 'apps', 'Loose');
  put(path.join(loose, 'Loose.exe'), 'MZ');
  const outside = path.join(makeTempDir('aw-quiver-outside-'), 'Other.exe');
  put(outside, 'MZ');
  writeJson(path.join(v4, 'installs.json'), {
    msi: { version: '1', folder: 'Msi', installer: 'msi', program, executables: [] },
    loose: { version: '1', folder: 'Loose', executables: [], launch: { executable: outside } },
    climb: { version: '1', folder: 'Loose', executables: [], launch: { executable: '../../escape.exe' } },
  });

  const dirs = quiver.installedFolders().map((install) => pathKey(install.dir));
  assert.ok(dirs.includes(pathKey(elsewhere)));
  assert.equal(portLaunchers.gameProgram(elsewhere), program);
  assert.equal(portLaunchers.gameProgram(loose), '', 'a full path outside the install, or one that climbs out, names nothing');
});

test('a missing, partial or corrupt Quiver file is ignored and the scan goes on', () => {
  const { v4, v3 } = profile();
  put(path.join(v4, 'installs.json'), '{ "half": ');
  put(path.join(v4, 'apps-folder.json'), 'not json');
  put(path.join(v3, 'apps.json'), '[');
  assert.deepEqual(quiver.installedFolders(), []);
  assert.doesNotThrow(() => achievements._internal.launcherGames(SOURCE, []));

  writeJson(path.join(v4, 'installs.json'), { a: null, b: 'text', c: { folder: 7, executables: 'x' }, d: { folder: 'Gone', executables: [] } });
  writeJson(path.join(v3, 'apps.json'), { apps: [null, { folderName: 'Unfinished' }] });
  put(path.join(v3, 'Apps', 'Unfinished', 'install-incomplete.txt'), '');
  assert.deepEqual(quiver.installedFolders(), [], 'no folder, a folder that is gone, an install not finished');
});

test('a portable copy in a watched folder is found, and its ports know their program without it', () => {
  profile();
  const watched = makeTempDir('aw-quiver-watched-');
  const copy = path.join(watched, 'QuiverLauncher-win-Portable');
  put(path.join(copy, 'QuiverLauncher.exe'), 'MZ');
  put(path.join(copy, 'portable.txt'), '');
  const data = path.join(copy, 'data');
  const root = path.join(data, 'apps', 'Demon Port');
  const program = ps3Port(root);
  writeJson(path.join(data, 'installs.json'), { demon: { version: '1', folder: 'Demon Port', executables: ['Game.exe'] } });

  assert.equal(quiver.installedFolders().length, 0, 'not searched for outside the watched folders');
  assert.deepEqual(quiver.installedFolders(undefined, { near: [watched] }).map((install) => install.dir), [root]);
  assert.equal(portLaunchers.gameProgram(root), program, 'found from the port folder up');
});

test('on Linux the XDG data folder, the old Flatpak one and Quiver 3 are read', () => {
  const home = makeTempDir('aw-quiver-home-');
  const xdg = path.join(home, '.local', 'share');
  const host = { id: 'linux', kind: 'linux', env: { APPDATA: xdg, LOCALAPPDATA: xdg, USERPROFILE: home }, localPath: (p) => (path.isAbsolute(p) ? p : null) };
  const v4 = path.join(xdg, 'com.quiverlauncher.app');
  const flatpak = path.join(home, '.var', 'app', 'com.quiverlauncher.QuiverLauncher', 'data', 'com.quiverlauncher.app');
  const v3 = path.join(xdg, 'QuiverLauncher');
  writeJson(path.join(v4, 'installs.json'), { a: { folder: 'A', executables: [] } });
  writeJson(path.join(flatpak, 'installs.json'), { b: { folder: 'B', executables: [] } });
  writeJson(path.join(v3, 'apps.json'), { apps: [{ name: 'C', folderName: 'C' }] });
  for (const dir of [path.join(v4, 'apps', 'A'), path.join(flatpak, 'apps', 'B'), path.join(v3, 'Apps', 'C')]) fs.mkdirSync(dir, { recursive: true });

  const dirs = quiver.installedFolders([host], { env: {} }).map((install) => install.dir);
  assert.deepEqual(dirs.sort(), [path.join(v4, 'apps', 'A'), path.join(flatpak, 'apps', 'B'), path.join(v3, 'Apps', 'C')].sort());
});
