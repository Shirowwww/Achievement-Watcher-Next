'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

// init.js is the Electron main process and cannot be required here, so the supervisor's two functions
// are lifted out and run together: the bug lived in what they share.
const { lift } = require('../helpers/liftSource.js');
const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'init.js'), 'utf8');

test('a manual restart during a pending respawn leaves the scheduler armed', () => {
  // Cancelling the timer without nulling its handle left the scheduler "busy" for the rest of the
  // session: the next monitor crash silently ended notifications and playtime tracking.
  let launches = 0;
  let nextId = 1;
  const timers = new Map();
  const supervisor = lift(source, ['scheduleMonitorRespawn', 'launchWatchdog'], {
    app: { isQuiting: false },
    monitorProc: null,
    registerToastIdentity() {},
    // Counted, then stopped at the first missing folder: nothing is spawned.
    watchdogDir: () => ((launches += 1), path.join(__dirname, 'no-such-watchdog')),
    path,
    fs,
    debug: { log() {} },
    setTimeout: (fn, ms) => (timers.set(nextId, { fn, ms }), nextId++),
    clearTimeout: (id) => timers.delete(id),
  }, ['monitorRespawnTimer', 'monitorRespawnDelay']);

  supervisor.scheduleMonitorRespawn();
  assert.equal(timers.size, 1, 'a respawn should be pending');

  // The user hits "Restart monitor" before it fires.
  supervisor.launchWatchdog();
  assert.equal(launches, 1);
  assert.equal(timers.size, 0, 'the pending respawn timer must have been cancelled');

  // The monitor crashes again - supervision must still work.
  supervisor.scheduleMonitorRespawn();
  assert.equal(timers.size, 1, 'the supervisor must still be able to queue a respawn');
  [...timers.values()][0].fn();
  assert.equal(launches, 2, 'the queued respawn must actually relaunch the monitor');
});

test('the main window renderer PID reaches the watchdog even when it does not exist yet at spawn time', () => {
  // launchWatchdog() runs before createMainWindow() on a fresh launch, so AW_APP_PIDS alone can only
  // carry the browser-process PID at that point. createMainWindow() must separately push the
  // renderer PID over IPC once it exists, or "send Escape to the game, never to AW" never protects
  // the main window until the watchdog happens to respawn.
  assert.match(
    source,
    /AW_APP_PIDS:\s*\[String\(process\.pid\),\s*getRendererPid\(\)\]/,
    'AW_APP_PIDS should still cover the common respawn case'
  );
  assert.match(source, /function notifyWatchdogOfAppPid\(\)/);
  assert.match(source, /monitorProc\.send\(\{\s*appPid:\s*rendererPid\s*\}\)/);

  const createMainWindowBody = /function createMainWindow\(\) \{([\s\S]*?)\n {4}\/\/ A download started/.exec(source);
  assert.ok(createMainWindowBody, 'createMainWindow() preamble not found');
  assert.match(
    createMainWindowBody[1],
    /MainWin = new BrowserWindow\(options\);[\s\S]*notifyWatchdogOfAppPid\(\);/,
    'the renderer PID must be pushed right after MainWin is created, not deferred to a later event'
  );

  const launchWatchdogIndex = source.indexOf('launchWatchdog();');
  const createMainWindowCallIndex = source.indexOf('parseArgs(startupArgs)');
  assert.ok(launchWatchdogIndex >= 0 && createMainWindowCallIndex >= 0);
  assert.ok(
    launchWatchdogIndex < createMainWindowCallIndex,
    'documents why AW_APP_PIDS alone is insufficient: the watchdog spawns before the window does'
  );
});

test('the watchdog applies a late-arriving appPid instead of only trusting AW_APP_PIDS', () => {
  const watchdogSource = fs.readFileSync(path.join(__dirname, '..', '..', 'watchdog', 'watchdog.js'), 'utf8');
  assert.match(watchdogSource, /if \(msg\.appPid !== undefined\) \{/);
  assert.match(watchdogSource, /addExcludedPid\(msg\.appPid\)/);
});
