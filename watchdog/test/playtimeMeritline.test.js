'use strict';

/*
  GTA VI with the Meritline mod runs as larp.exe, the LARP runtime, from a folder no record names, and
  launchers install the mod in different places (mods\, bin\plugins\dlls\). A larp.exe is that game
  when Meritline's folder, %LOCALAPPDATA%\victory\Achievements, exists on its host: the mod creates it
  as it loads. The runtimes below live in the temp folder, which the monitor mutes for other games.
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
const stubs = {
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
    assert.equal(meritline.runsMeritline(path.basename(exe) || 'larp.exe', exe), true, exe || 'unreadable path');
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

test('a larp.exe started with Meritline accrues playtime to GTA VI; larp64.exe does not', async () => {
  modFolder(true);
  const exe = file(path.join(temp, 'Session', 'bin', 'larp.exe'));
  const other = file(path.join(temp, 'Session', 'bin', 'larp64.exe'));
  const emitter = await monitor.init();
  const started = [];
  emitter.on('notify', ([game, played]) => {
    if (played === undefined) started.push(game.appid);
  });
  assert.ok(poller, 'the monitor listens to the process poller');

  running.add(100);
  poller.emit('creation', ['larp64.exe', 100, other]);
  running.add(200);
  poller.emit('creation', ['larp.exe', 200, exe]);
  await new Promise((resolve) => setTimeout(resolve, 1300));
  assert.deepEqual(started, ['meritline-gta6']);
  assert.deepEqual(
    emitter.getActiveGames().map((game) => game.appid),
    ['meritline-gta6']
  );

  running.delete(200);
  poller.emit('deletion', ['larp.exe', 200]);
  poller.emit('deletion', ['larp64.exe', 100]);
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(tracked.length, 1);
  assert.equal(tracked[0].appid, 'meritline-gta6');
  assert.ok(tracked[0].seconds >= 1, `${tracked[0].seconds}s played`);
});

test('under Wine, the prefix the runtime runs in is the one that must hold the folder', LINUX_ONLY, () =>
  withWinePrefix(({ driveC, localAppData, write }) => {
    const exe = write(path.join(driveC, 'Games', 'LARP', 'bin', 'larp.exe'), 'MZ');
    assert.equal(meritline.runsMeritline('larp.exe', exe), false);
    write(path.join(localAppData, 'victory', 'Achievements', 'achievements.log'), '');
    assert.equal(meritline.runsMeritline('larp.exe', exe), true);
  }));
