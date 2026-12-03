'use strict';

/*
  #244: the window opened from the tray after a night idle showed the Watchdog as "starting" for
  seconds, and scanned the whole library in front of the user because the stored one was 8.9 hours
  old, although the tray had been running all along. init.js and the page scripts do not load
  outside Electron, so their wiring is checked on the source, as elsewhere.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const libraryReuse = require('../../app/util/libraryReuse.js');
const { mainProcessSource } = require('../helpers/mainProcessSource');
const { rendererSource } = require('../helpers/rendererSource');

const VERSION = '3.12.10-nightly.25';
const HOUR = 60 * 60 * 1000;
const TICK = 15 * 60 * 1000;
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
const backgroundScan = initJs.slice(initJs.indexOf('async function runBackgroundAutoFix'), initJs.indexOf('function scheduleBackgroundAutoFix'));

test('the reported opening scanned everything because the stored library had aged out', async () => {
  const refusal = await libraryReuse.refuseReason(storedLibrary(), {}, { now: OPENED_AT, appVersion: VERSION, inputsUnchanged: () => true });
  assert.equal(refusal, 'the last scan is 8.9h old');
});

test('the tray rebuilds the stored library on the tick before it would age out', () => {
  const lastTickBefore = STORED_AT + libraryReuse.REUSE_TTL_MS - TICK + 60_000;
  assert.equal(libraryReuse.expiresWithin(storedLibrary(), { now: lastTickBefore, appVersion: VERSION, leadMs: TICK }), true);
  assert.equal(libraryReuse.expiresWithin(storedLibrary(), { now: STORED_AT + HOUR, appVersion: VERSION, leadMs: TICK }), false);
});

test('only an aging library of the running version is rebuilt, never a missing or foreign one', () => {
  const late = { now: OPENED_AT, appVersion: VERSION, leadMs: TICK };
  assert.equal(libraryReuse.expiresWithin(null, late), false);
  assert.equal(libraryReuse.expiresWithin(storedLibrary({ games: [] }), late), false);
  assert.equal(libraryReuse.expiresWithin(storedLibrary({ fingerprint: null }), late), false);
  assert.equal(libraryReuse.expiresWithin(storedLibrary({ appVersion: '3.12.9' }), late), false);
  assert.equal(libraryReuse.expiresWithin(storedLibrary({ savedAt: OPENED_AT + HOUR }), late), false, 'dated in the future');
});

test('the library the tray rebuilt is reused by the window that opens next', async () => {
  const rebuiltAt = STORED_AT + libraryReuse.REUSE_TTL_MS - TICK + 60_000;
  const refusal = await libraryReuse.refuseReason(storedLibrary({ savedAt: rebuiltAt }), {}, {
    now: OPENED_AT,
    appVersion: VERSION,
    inputsUnchanged: () => true,
  });
  assert.equal(refusal, '');
});

test('a quiet background tick still rebuilds a library about to expire, on the same timer', () => {
  assert.match(
    backgroundScan,
    /if \(fresh\.length > 0\) debug\.log\([^\n]*\);\s*else if \(await storedLibraryExpiring\(\)\) debug\.log\([^\n]*\);\s*else return;/
  );
  // The game-running hold and the open-window check still come first.
  assert.ok(backgroundScan.indexOf('if (isGameRunning() &&') < backgroundScan.indexOf('storedLibraryExpiring()'));
  assert.ok(backgroundScan.indexOf('if (MainWin) return;') < backgroundScan.indexOf('storedLibraryExpiring()'));
  const expiring = initJs.slice(initJs.indexOf('async function storedLibraryExpiring'), initJs.indexOf('async function runBackgroundAutoFix'));
  // The file date spares parsing the library on every tick.
  assert.ok(expiring.indexOf('fs.promises.stat(') < expiring.indexOf('readEntry('));
  assert.match(expiring, /leadMs: BG_AUTOFIX_INTERVAL_MS/);
});

test('the library is rebuilt once after the window is put away, never for a tray-only user', () => {
  const expiring = initJs.slice(initJs.indexOf('async function storedLibraryExpiring'), initJs.indexOf('async function runBackgroundAutoFix'));
  // A library saved after the window was last put away (the rebuild itself) is not rebuilt again.
  assert.match(expiring, /if \(!entry \|\| !\(windowLeftAt > Number\(entry\.savedAt \|\| 0\)\)\) return false;/);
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
