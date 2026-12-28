'use strict';

/*
  GTA VI with the Meritline mod runs as larp.exe, the LARP runtime, from a folder no record names, and
  launchers install the mod in different places (mods\, bin\plugins\dlls\). A larp.exe is that game
  when Meritline's folder, %LOCALAPPDATA%\victory\Achievements, exists on its host: the mod creates it
  as it loads. A fork under another name (RecompLauncher's VODKA runs vodka.exe) is, with the mod in
  its mods folder. Any LARP-family runtime is GTA VI by its folder alone, Meritline or not: its
  compiled replacement shaders sit beside it in shader-replace. The runtimes below live in the temp
  folder, which the monitor mutes for other games.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const { EventEmitter } = require('node:events');
const { withWinePrefix, LINUX_ONLY } = require('../../test/helpers/winePrefix.js');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-meritline-playtime-'));
const saved = Object.fromEntries(['AW_USER_DATA', 'LOCALAPPDATA', 'HOME', 'XDG_DATA_HOME', 'WINEPREFIX'].map((name) => [name, process.env[name]]));
process.env.AW_USER_DATA = path.join(temp, 'userData');
process.env.LOCALAPPDATA = path.join(temp, 'Local');
process.env.HOME = path.join(temp, 'home');
for (const name of ['XDG_DATA_HOME', 'WINEPREFIX']) delete process.env[name];
fs.mkdirSync(process.env.AW_USER_DATA, { recursive: true });

// The process list, the playtime store and the poller, replaced so the test drives the events itself.
const tracked = [];
const running = new Set();
let poller = null;
// Seconds the session clock is moved ahead, so a session lasts without the test waiting for it.
const Timer = require('../playtime/timer.js');
let ahead = 0;
class AheadTimer extends Timer {
  elapsed() {
    return this.stopped ? this.played : super.elapsed() + ahead;
  }
}
async function until(condition) {
  for (const end = Date.now() + 5000; Date.now() < end && !condition(); ) await new Promise((resolve) => setTimeout(resolve, 20));
}
const stubs = {
  './timer.js': AheadTimer,
  '../util/tasklist': {
    list: async () => [],
    getProcessPath: () => '',
    getLaunchAppid: () => '',
    usingNativeSnapshot: () => true,
    isProcessRunning: async (pid) => running.has(pid),
    pidsWithLaunchAppid: () => [],
  },
  './track.js': async (appid, seconds) => {
    tracked.push({ appid, seconds });
  },
  './pollingProcessMonitor.js': {
    createPollingProcessMonitor: () => {
      poller = Object.assign(new EventEmitter(), { close() {}, poll: async () => {} });
      return poller;
    },
  },
};
const monitorFile = path.join(__dirname, '..', 'playtime', 'monitor.js');
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (parent && parent.filename === monitorFile && Object.hasOwn(stubs, request)) return stubs[request];
  return originalLoad.call(this, request, parent, isMain);
};
const monitor = require('../playtime/monitor.js');
Module._load = originalLoad;
const meritline = require(path.join(__dirname, '..', '..', 'app', 'parser', 'meritline.js'));

// Meritline's folder on this machine's host.
const victory = path.dirname(meritline.stateFiles()[0]);

test.after(() => {
  for (const [name, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  fs.rmSync(temp, { recursive: true, force: true });
});

// Meritline's DLL as AW tells it apart: the variable every build reads, among other bytes.
const MERITLINE_DLL = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(2048), Buffer.from('VICTORY_ACH_DIR'), Buffer.alloc(32)]);

function meritlineDll(target) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, MERITLINE_DLL);
  return target;
}

function file(target) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, 'MZ');
  return target;
}

// Meritline has run on this host (true) or never (false).
function modFolder(present) {
  fs.rmSync(path.join(victory, '..'), { recursive: true, force: true });
  if (present) file(path.join(victory, 'achievements.log'));
}

test('larp.exe is GTA VI while Meritline keeps its folder, wherever the runtime sits', () => {
  modFolder(true);
  const binned = file(path.join(temp, 'Ignition', 'bin', 'larp.exe'));
  for (const exe of [binned, file(path.join(temp, 'Portable', 'LARP.EXE')), '']) {
    assert.equal(meritline.runsGta6(path.basename(exe) || 'larp.exe', exe), true, exe || 'unreadable path');
  }
  const game = monitor.findMeritlineRuntime('larp.exe', binned, [], true);
  assert.deepEqual(game, { appid: 'meritline-gta6', name: 'Grand Theft Auto VI', binary: 'larp.exe', source: 'Meritline' });
  const row = { appid: 'meritline-gta6', name: 'Grand Theft Auto VI', binary: '', icon: 'x' };
  assert.equal(monitor.findMeritlineRuntime('larp.exe', binned, [row], true), row, 'the library row, when the index has one');
});

test('no other program is taken for it: no Meritline folder, another name, or the switch off', () => {
  const exe = file(path.join(temp, 'Runtime', 'larp.exe'));
  const other = file(path.join(temp, 'Runtime', 'larp64.exe'));
  modFolder(false);
  assert.equal(monitor.findMeritlineRuntime('larp.exe', exe, [], true), null, 'the runtime without the mod');
  modFolder(true);
  assert.equal(monitor.findMeritlineRuntime('larp64.exe', other, [], true), null);
  assert.equal(monitor.findMeritlineRuntime('notepad.exe', exe, [], true), null);
  assert.equal(monitor.findMeritlineRuntime('larp.exe', exe, [], false), null, 'the game-fix switch off');
});

test('a fork of the runtime under another name is GTA VI with Meritline in its mods folder', () => {
  modFolder(true);
  const exe = file(path.join(temp, 'RecompLauncher', 'vodka', 'vodka.exe'));
  assert.equal(monitor.findMeritlineRuntime('vodka.exe', exe, [], true), null, 'no mod beside it');
  file(path.join(temp, 'RecompLauncher', 'vodka', 'mods', 'Achievements.dll'));
  assert.equal(monitor.findMeritlineRuntime('vodka.exe', exe, [], true), null, 'another mod of that name');
  meritlineDll(path.join(temp, 'RecompLauncher', 'vodka', 'mods', 'Achievements.dll'));
  assert.equal(monitor.findMeritlineRuntime('vodka.exe', exe, [], true).appid, 'meritline-gta6');
  const binned = file(path.join(temp, 'Fork', 'bin', 'fork.exe'));
  meritlineDll(path.join(temp, 'Fork', 'mods', 'Achievements.dll'));
  assert.equal(meritline.runsGta6('fork.exe', binned), true, 'the mods folder above a bin folder');
  assert.equal(meritline.runsGta6('vodka.exe', ''), false, 'no path, no mod to see');
  modFolder(false);
  assert.equal(monitor.findMeritlineRuntime('vodka.exe', exe, [], true), null, 'the mod never loaded on this host');
});

// A LARP-family runtime folder: the program and its compiled replacement shaders.
function runtimeFolder(dir, program) {
  file(path.join(dir, 'shader-replace', '0123456789abcdef.compute.dxil'));
  return file(path.join(dir, program));
}

test('a LARP-family runtime is GTA VI by its shaders, without Meritline; its launcher is not', () => {
  modFolder(false);
  const vodka = runtimeFolder(path.join(temp, 'Hand', 'VODKA'), 'vodka.exe');
  const launcher = file(path.join(temp, 'Hand', 'VODKA', 'vodka-launcher.exe'));
  const larp = runtimeFolder(path.join(temp, 'Hand', 'Larp', 'bin'), 'larp.exe');
  assert.equal(monitor.findMeritlineRuntime('vodka.exe', vodka, [], true).appid, 'meritline-gta6');
  assert.equal(monitor.findMeritlineRuntime('larp.exe', larp, [], true).appid, 'meritline-gta6');
  assert.equal(monitor.findMeritlineRuntime('vodka-launcher.exe', launcher, [], true), null);
  const stray = file(path.join(temp, 'Hand', 'Other', 'game.exe'));
  file(path.join(temp, 'Hand', 'Other', 'shader-replace', 'notes.txt'));
  assert.equal(monitor.findMeritlineRuntime('game.exe', stray, [], true), null, 'a shader-replace folder without its shaders');
  assert.equal(monitor.findMeritlineRuntime('vodka.exe', vodka, [], false), null, 'the game-fix switch off');
});

test('a larp.exe already running when the Watchdog starts is one GTA VI session', () => {
  modFolder(true);
  const exe = file(path.join(temp, 'Running', 'bin', 'larp.exe'));
  const processes = [
    { process: 'larp.exe', pid: 10 },
    { process: 'larp.exe', pid: 11 },
    { process: 'notepad.exe', pid: 12 },
  ];
  const [session, ...others] = monitor.seedMeritlineSessions(processes, [], { resolvePath: () => exe, list: [], tracked: true });
  assert.equal(others.length, 0);
  assert.equal(session.appid, 'meritline-gta6');
  assert.deepEqual([...session.pids], [10, 11]);
  assert.equal(session.exePath, exe);
  assert.deepEqual(monitor.seedMeritlineSessions(processes, [session], { resolvePath: () => exe, list: [], tracked: true }), [], 'not twice');
  modFolder(false);
  assert.deepEqual(monitor.seedMeritlineSessions(processes, [], { resolvePath: () => exe, list: [], tracked: true }), []);
});

let emitter = null;
test('a larp.exe started with Meritline accrues playtime to GTA VI; larp64.exe does not', async () => {
  modFolder(true);
  const exe = file(path.join(temp, 'Session', 'bin', 'larp.exe'));
  const other = file(path.join(temp, 'Session', 'bin', 'larp64.exe'));
  emitter = await monitor.init();
  const started = [];
  emitter.on('notify', ([game, played]) => {
    if (played === undefined) started.push(game.appid);
  });
  assert.ok(poller, 'the monitor listens to the process poller');

  running.add(100);
  poller.emit('creation', ['larp64.exe', 100, other]);
  running.add(200);
  poller.emit('creation', ['larp.exe', 200, exe]);
  await until(() => started.length > 0);
  assert.deepEqual(started, ['meritline-gta6']);
  assert.deepEqual(
    emitter.getActiveGames().map((game) => game.appid),
    ['meritline-gta6']
  );

  ahead += 60;
  running.delete(200);
  poller.emit('deletion', ['larp.exe', 200]);
  poller.emit('deletion', ['larp64.exe', 100]);
  await until(() => tracked.length > 0);
  assert.equal(tracked.length, 1);
  assert.equal(tracked[0].appid, 'meritline-gta6');
  assert.ok(tracked[0].seconds >= 60, `${tracked[0].seconds}s played`);
});

test('vodka.exe started with Meritline in its mods folder accrues playtime to GTA VI', async () => {
  assert.ok(emitter, 'the monitor of the test above');
  modFolder(true);
  const exe = file(path.join(temp, 'Launcher', 'vodka', 'vodka.exe'));
  meritlineDll(path.join(temp, 'Launcher', 'vodka', 'mods', 'Achievements.dll'));
  tracked.length = 0;
  running.add(300);
  const seen = [];
  emitter.on('notify', ([game, played]) => {
    if (played === undefined) seen.push(game.appid);
  });
  poller.emit('creation', ['vodka.exe', 300, exe]);
  await until(() => seen.length > 0);
  ahead += 60;
  running.delete(300);
  poller.emit('deletion', ['vodka.exe', 300]);
  await until(() => tracked.length > 0);
  assert.deepEqual(tracked.map((entry) => entry.appid), ['meritline-gta6']);
});

test("a GTA VI launcher opens no session, its row healed, live or already running", async (t) => {
  modFolder(true);
  const dir = path.join(temp, 'Reported', 'vodka');
  const exe = file(path.join(dir, 'vodka.exe'));
  const launcher = file(path.join(dir, 'vodka-launcher.exe'));
  meritlineDll(path.join(dir, 'mods', 'Achievements.dll'));
  assert.equal(monitor.findMeritlineRuntime('vodka-launcher.exe', launcher, [], true), null, 'the mod beside it does not make it the game');
  const index = file(path.join(process.env.AW_USER_DATA, 'cfg', 'gameIndex.json'));
  t.after(() => fs.rmSync(index, { force: true }));
  fs.writeFileSync(index, JSON.stringify([{ appid: 'meritline-gta6', name: 'Grand Theft Auto VI', binary: 'vodka-launcher.exe', exePath: launcher, source: 'Meritline' }]));
  stubs['../util/tasklist'].list = async () => [{ process: 'vodka-launcher.exe', pid: 400, filepath: launcher }];
  t.after(() => {
    stubs['../util/tasklist'].list = async () => [];
  });
  const watching = await monitor.init();
  const active = () => watching.getActiveGames().map((game) => game.binary);
  assert.deepEqual(active(), [], 'already running at startup');
  running.add(401).add(402);
  poller.emit('creation', ['vodka-launcher.exe', 401, launcher]);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(active(), [], 'started while AW runs');
  poller.emit('creation', ['vodka.exe', 402, exe]);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(active(), ['vodka.exe']);
  running.delete(402);
  poller.emit('deletion', ['vodka.exe', 402]);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(active(), [], 'the launcher left open does not hold the session');
});

test('under Wine, the prefix the runtime runs in is the one that must hold the folder', LINUX_ONLY, () =>
  withWinePrefix(({ driveC, localAppData, write }) => {
    const exe = write(path.join(driveC, 'Games', 'LARP', 'bin', 'larp.exe'), 'MZ');
    assert.equal(meritline.runsGta6('larp.exe', exe), false);
    write(path.join(localAppData, 'victory', 'Achievements', 'achievements.log'), '');
    assert.equal(meritline.runsGta6('larp.exe', exe), true);
    const shaders = write(path.join(driveC, 'Games', 'Ocean', 'shader-replace', '0123456789abcdef.mesh.dxil'), 'DXBC');
    assert.equal(meritline.runsGta6('ocean.exe', path.join(path.dirname(path.dirname(shaders)), 'ocean.exe')), true, 'a runtime by its folder, inside the prefix');
    const fork = write(path.join(driveC, 'Games', 'vodka', 'vodka.exe'), 'MZ');
    assert.equal(meritline.runsGta6('vodka.exe', fork), false);
    write(path.join(driveC, 'Games', 'vodka', 'mods', 'Achievements.dll'), MERITLINE_DLL);
    assert.equal(meritline.runsGta6('vodka.exe', fork), true);
  }));
