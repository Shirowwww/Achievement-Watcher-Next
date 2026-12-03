'use strict';

/*
  Every port RecompLauncher installs is found from its own list of installs, and the program its
  recomplauncher.json says runs the game is what the Watchdog times, whatever the console. The
  program of a PS3 port is a generic Game.exe; AstroHybrid (PS5) starts a launcher that runs the
  game it built from the player's dump as another program.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { peBytes } = require('../helpers/fakePe.js');
const ps5Fixture = require('../helpers/ps5Recomp.js');
const ps3Fixture = require('../helpers/ps3Recomp.js');

const realUserData = process.env.AW_USER_DATA;
process.env.AW_USER_DATA = makeTempDir('aw-recomplauncher-userdata-');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
const gameIndex = require('../../app/parser/gameIndex.js');
const ps3Recomp = require('../../app/parser/ps3Recomp.js');
const ps5Recomp = require('../../app/parser/ps5Recomp.js');
const launcher = require('../../app/util/recompLauncher.js');
const { buildSeededSessions, claimsProcess } = require('../../watchdog/playtime/seed.js');
achievements.initDebug({ isDev: false, userDataPath: makeTempDir('aw-recomplauncher-logs-') });
test.after(() => {
  Module._load = originalLoad;
  if (realUserData === undefined) delete process.env.AW_USER_DATA;
  else process.env.AW_USER_DATA = realUserData;
});

const OPTION = { achievement: { lang: 'english', showHidden: true }, achievement_source: {}, steam: {}, fastStart: true };

function put(file, bytes) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
}

async function seed(record) {
  await achievements.getSavedAchievementsForAppid(OPTION, record, [record]);
  return gameIndex.get(record.appid);
}

// What the release zip holds, plus the game its setup builds (prepare.done): AstroHybrid.
function astroHybrid({ built = true } = {}) {
  const install = makeTempDir('aw-recomplauncher-astro-');
  const { run } = ps5Fixture.makeLauncherInstall(install, makeTempDir('aw-recomplauncher-dump-'));
  fs.rmSync(path.join(run, 'AstroBot.exe'), { force: true });
  const file = path.join(install, 'recomplauncher.json');
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  manifest.prepare = { program: ['AstroHybrid.exe'], args: ['--setup', '{game}'], done: ['{install}/Build/RunHybrid/AstroBot.exe', '{install}/Build/RunHybrid/kyty_gpu.dll'] };
  manifest.start = { program: ['AstroHybrid.exe'], args: ['--play'] };
  fs.writeFileSync(file, JSON.stringify(manifest));
  put(path.join(install, 'AstroHybrid.exe'), peBytes(745472));
  put(path.join(install, 'Tools', 'relinker.exe'), peBytes(2 * 1024 * 1024));
  const game = path.join(run, 'AstroBot.exe');
  if (built) put(game, peBytes(8 * 1024 * 1024));
  return { install, run, game };
}

test('the installs of RecompLauncher come from its library.json and its library folders, on Windows and Linux', () => {
  const library = makeTempDir('aw-recomplauncher-lib-');
  const recorded = path.join(library, 'Recorded');
  const unrecorded = path.join(library, 'Unrecorded');
  for (const dir of [recorded, unrecorded]) put(path.join(dir, 'recomplauncher.json'), '{}');
  put(path.join(library, 'NotAGame', 'readme.txt'), 'x');
  const elsewhere = makeTempDir('aw-recomplauncher-other-');
  put(path.join(elsewhere, 'recomplauncher.json'), '{}');
  const state = JSON.stringify({ installed: { a: { id: 'a', path: elsewhere }, b: { id: 'b', path: path.join(library, 'gone') } }, settings: { library_dir: library } });

  const appdata = makeTempDir('aw-recomplauncher-appdata-');
  put(path.join(appdata, 'com.recomplauncher.app', 'library.json'), state);
  const windows = launcher.installFolders({ platform: 'win32', env: { APPDATA: appdata, SystemDrive: 'Z:' }, home: appdata });
  assert.deepEqual(windows.sort(), [elsewhere, recorded, unrecorded].map((dir) => path.resolve(dir)).sort());

  const home = makeTempDir('aw-recomplauncher-home-');
  put(path.join(home, '.local', 'share', 'com.recomplauncher.app', 'library.json'), state);
  assert.equal(launcher.installFolders({ platform: 'linux', env: {}, home }).length, 3);
  const flatpak = makeTempDir('aw-recomplauncher-flatpak-');
  put(path.join(flatpak, '.var', 'app', 'com.recomplauncher.RecompLauncher', 'data', 'com.recomplauncher.app', 'library.json'), state);
  assert.equal(launcher.installFolders({ platform: 'linux', env: {}, home: flatpak }).length, 3);
  assert.deepEqual(launcher.installFolders({ platform: 'linux', env: {}, home: makeTempDir('aw-recomplauncher-none-') }), []);
});

test('a manifest with a generic start program gives its game a row, tied to its own install', async () => {
  const library = makeTempDir('aw-recomplauncher-ps3-');
  const root = path.join(library, 'First');
  ps3Fixture.makeLauncherPort(root);
  const exe = path.join(root, 'Game.exe');
  put(exe, peBytes(3 * 1024 * 1024));
  assert.equal(launcher.gameProgram(root), exe);

  const [record] = ps3Recomp.scan(root);
  const row = await seed(record);
  assert.equal(row.binary, 'Game.exe');
  assert.equal(row.exePath, exe);
  const sessions = buildSeededSessions({ gameIndex: [row], processes: [{ pid: 7, process: 'Game.exe', filepath: exe }], exePathFor: () => exe });
  assert.deepEqual(sessions.map((session) => session.appid), [row.appid]);
  assert.equal(claimsProcess(row, path.join(library, 'Other game', 'Game.exe'), { exePathFor: () => exe }), false, 'a Game.exe from another folder is not this port');
});

test('a start program that leaves the install, or is not there, names nothing', () => {
  const root = path.join(makeTempDir('aw-recomplauncher-escape-'), 'port');
  put(path.join(root, 'recomplauncher.json'), JSON.stringify({ start: { program: ['../outside.exe', 'missing.exe'] } }));
  put(path.join(path.dirname(root), 'outside.exe'), 'MZ');
  assert.equal(launcher.gameProgram(root), '');
});

test('AstroHybrid: the game it built is timed, the launcher beside it is not, and a bigger program cannot take over', async () => {
  const { install, game } = astroHybrid({ built: false });
  assert.equal(launcher.gameProgram(install), path.join(install, 'AstroHybrid.exe'), 'before setup only the start program exists');
  put(path.join(install, 'Tools', 'relinker.exe'), peBytes(40 * 1024 * 1024));
  put(game, peBytes(2 * 1024 * 1024));
  assert.equal(launcher.gameProgram(install), game);

  const [record] = ps5Recomp.scan(install);
  const row = await seed(record);
  assert.equal(row.binary, 'AstroBot.exe');
  assert.equal(row.exePath, game);

  const launcherExe = path.join(install, 'AstroHybrid.exe');
  assert.deepEqual(buildSeededSessions({ gameIndex: [row], processes: [{ pid: 1, process: 'AstroHybrid.exe', filepath: launcherExe }] }), []);
  const running = buildSeededSessions({
    gameIndex: [row],
    processes: [{ pid: 1, process: 'AstroHybrid.exe', filepath: launcherExe }, { pid: 2, process: 'AstroBot.exe', filepath: game }],
  });
  assert.deepEqual(running.map((session) => [session.appid, [...session.pids]]), [[row.appid, [2]]]);
});
