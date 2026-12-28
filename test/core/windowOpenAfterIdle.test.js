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
const vm = require('node:vm');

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

test('the reported opening reuses the stored library, however old: nothing it was read from moved', async () => {
  const refusal = await libraryReuse.refuseReason(storedLibrary(), {}, { now: OPENED_AT, appVersion: VERSION, inputsUnchanged: () => true });
  assert.equal(refusal, '');
});

test('the window asks for the Watchdog state as it loads instead of waiting for the first push', () => {
  assert.match(initJs, /ipcMain\.handle\('get-watchdog-status'/);
  const renderer = rendererSource();
  const ask = renderer.indexOf(".invoke('get-watchdog-status')");
  assert.ok(ask > 0);
  // A push that landed first is newer than the answer and wins.
  assert.match(renderer.slice(ask), /if \(lastWatchdogState !== null /);
});

test('opening Settings does not wait for a library scan', () => {
  const renderer = rendererSource();
  const start = renderer.indexOf("$('title-bar').on('open-settings', function () {");
  assert.ok(start > 0);
  const handler = renderer.slice(start, renderer.indexOf('\n    });', start));
  assert.doesNotMatch(handler, /listLoadInFlight|hasCompletedFirstScan|listLoadPromise|scanHost/);
});

test('a theme fade skipped by a busy window is not an unhandled rejection', async () => {
  const renderer = rendererSource();
  const fade = renderer.slice(renderer.indexOf('function fadeTheme('), renderer.indexOf('const PRIMARY_THEMES'));
  let handled = false;
  const context = vm.createContext({
    document: {
      visibilityState: 'visible',
      startViewTransition: (apply) => {
        apply();
        return { ready: { catch: () => (handled = true) }, finished: Promise.resolve() };
      },
    },
    window: { matchMedia: () => ({ matches: false }) },
    matchMedia: () => ({ matches: false }),
  });
  vm.runInContext(fade, context);
  context.fadeTheme(() => {});
  assert.ok(handled, 'the skipped transition has a catch');
});
