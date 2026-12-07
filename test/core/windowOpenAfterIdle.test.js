'use strict';

/*
  #244: the window opened from the tray after a night idle showed the Watchdog as "starting" for
  seconds, and scanned the whole library in front of the user because the stored one was 8.9 hours
  old, although the tray had been running all along. The library's age is now the refresh pass's
  business (util/refreshPass.js). init.js and the page scripts do not load outside Electron, so their
  wiring is checked on the source, as elsewhere.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const libraryReuse = require('../../app/util/libraryReuse.js');
const { mainProcessSource } = require('../helpers/mainProcessSource');
const { rendererSource } = require('../helpers/rendererSource');

const VERSION = '3.12.10-nightly.25';
// The reporter's night: the tray's headless scan stored the library at 21:57, the window opened at 06:51.
const STORED_AT = Date.parse('2026-12-02T21:57:00.329Z');
const OPENED_AT = Date.parse('2026-12-03T06:51:02.198Z');

function storedLibrary(overrides = {}) {
  return {
    games: [{ appid: '480', name: 'Spacewar', img: {}, achievement: { list: [] } }],
    fingerprint: { dirs: [['F:/Games', 1]], files: [] },
    appVersion: VERSION,
    discoveredAppids: ['480'],
    savedAt: STORED_AT,
    ...overrides,
  };
}

const initJs = mainProcessSource();
const backgroundScan = initJs.slice(initJs.indexOf('async function runBackgroundAutoFix'), initJs.indexOf('async function runHeadlessScan'));

test('the reported opening reuses the stored library, however old: nothing it was read from moved', async () => {
  const refusal = await libraryReuse.refuseReason(storedLibrary(), {}, { now: OPENED_AT, appVersion: VERSION, inputsUnchanged: () => true });
  assert.equal(refusal, '');
});

test('a quiet background tick never rescans the library; only a new install does', () => {
  assert.ok(backgroundScan.length > 0, 'the tick was found');
  assert.match(backgroundScan, /const fresh = await backgroundNewInstalls\(reason\);\s*if \(fresh\.length === 0\) return;/);
  assert.match(backgroundScan, /await runHeadlessScan\(reason, \{ refresh: false \}\);/);
  // The game-running hold and the open-window check still come first.
  assert.ok(backgroundScan.indexOf('if (isGameRunning() &&') < backgroundScan.indexOf('runHeadlessScan('));
  assert.ok(backgroundScan.indexOf('if (MainWin) return;') < backgroundScan.indexOf('runHeadlessScan('));
});

test('the first tick compares with what the stored library discovered instead of rescanning everything', () => {
  assert.match(backgroundScan, /if \(bgKnownAppids === null\) bgKnownAppids = storedDiscoveryBaseline\(\);/);
  const baseline = initJs.slice(initJs.indexOf('function storedDiscoveryBaseline'), initJs.indexOf('async function runBackgroundAutoFix'));
  assert.match(baseline, /getScanHost\(\)\.hintScanFolders\(entry\.fingerprint\)/, 'the folders it read are compared, not walked');
});

test('the refresh pass rebuilds the library headless once after the window is put away, never for a tray-only user', () => {
  const used = initJs.slice(initJs.indexOf('function windowUsedSinceStoredLibrary'), initJs.indexOf('function storedDiscoveryBaseline'));
  assert.match(used, /if \(!\(windowLeftAt > 0\)\) return false;/);
  // A library saved after the window was last put away (the rebuild itself) is not rebuilt again.
  assert.match(used, /return windowLeftAt > fs\.statSync\(librarySnapshot\.snapshotFile\(userData\)\)\.mtimeMs;/);
  assert.match(initJs, /name: 'library', when: \(\) => !!MainWin \|\| windowUsedSinceStoredLibrary\(\), run: refreshLibraryForPass/);
  assert.match(initJs, /let windowLeftAt = 0;/);
  // Closing to the tray and a destroyed window both count as putting it away.
  const closeHandler = initJs.slice(initJs.indexOf("MainWin.on('close', (event)"), initJs.indexOf("MainWin.on('closed'"));
  assert.match(closeHandler, /event\.preventDefault\(\);\s*windowLeftAt = Date\.now\(\);/);
  assert.match(initJs, /MainWin\.on\('closed', \(\) => \{\s*MainWin = null;\s*windowLeftAt = Date\.now\(\);/);
});

test('the window asks for the Watchdog state as it loads instead of waiting for the first push', () => {
  assert.match(initJs, /ipcMain\.handle\('get-watchdog-status', \(\) => currentWatchdogStatus\(\)\);/);
  // The push and the answer come from the same place, so they cannot disagree.
  assert.match(initJs, /watchdogStatusInterval = setInterval\(\(\) => \{\s*currentWatchdogStatus\(\)\.then\(sendWatchdogStatus\);/);
  const renderer = rendererSource();
  const ask = renderer.slice(renderer.indexOf(".invoke('get-watchdog-status')"));
  assert.ok(ask.length > 0 && renderer.includes(".invoke('get-watchdog-status')"));
  // A push that landed first is newer than the answer and wins.
  assert.match(ask, /if \(lastWatchdogState !== null \|\| typeof state !== 'string'\) return;\s*lastWatchdogState = state;\s*renderWatchdogStatus\(state\);/);
});

test('opening Settings does not wait for a library scan', () => {
  const renderer = rendererSource();
  const start = renderer.indexOf("$('title-bar').on('open-settings', function () {");
  assert.ok(start > 0);
  const handler = renderer.slice(start, renderer.indexOf('\n    });', start));
  assert.doesNotMatch(handler, /listLoadInFlight|hasCompletedFirstScan|listLoadPromise|scanHost/);
  const titleBar = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'components', 'titleBar', 'titleBar.js'), 'utf8');
  assert.match(titleBar, /this\.onSettings = \(\) => \{\s*if \(!this\.inSettings\) this\.settings\(\);\s*\};/);
});

test('a theme fade skipped by a busy window is not an unhandled rejection', () => {
  const renderer = rendererSource();
  const fade = renderer.slice(renderer.indexOf('function fadeTheme('), renderer.indexOf('const PRIMARY_THEMES'));
  assert.match(fade, /transition\.ready\.catch\(/);
});
