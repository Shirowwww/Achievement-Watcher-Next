'use strict';

/*
  The address Settings hands out has to be the one the Watchdog actually answers on.

  Settings builds it from the port constant in app/util/watchdogPipe.js (the renderer cannot require
  watchdog modules). Something has to check it agrees with the listener, which is this - the port
  comes from websocket.js's own defaults and the path from the browser source module itself.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { rendererSource } = require('../helpers/rendererSource.js');

const watchdogDir = path.join(__dirname, '..', '..', 'watchdog');
const websocket = require(path.join(watchdogDir, 'websocket.js'));
const obsSource = require(path.join(watchdogDir, 'notification', 'obsSource.js'));
const { WATCHDOG_PORT } = require(path.join(__dirname, '..', '..', 'app', 'util', 'watchdogPipe.js'));

// Settings builds the address from the shared port constant; resolve it the way the renderer does.
function settingsObsUrl(source) {
  const found = source.match(/const OBS_SOURCE_URL = `([^`]+)`/);
  assert.ok(found, 'Settings must name the browser source address somewhere the user can copy it');
  assert.match(source, /WATCHDOG_PORT: settingsWatchdogPort \} = require\(path\.join\(appPath, 'util\/watchdogPipe\.js'\)\)/);
  return found[1].replace('${settingsWatchdogPort}', String(WATCHDOG_PORT));
}

test('the browser source URL in Settings is the one the Watchdog serves', () => {
  const url = new URL(settingsObsUrl(rendererSource()));
  const options = websocket.resolveOptions();
  assert.equal(url.hostname, websocket.LOOPBACK, 'the feed is bound to loopback, so the address must be too');
  assert.equal(Number(url.port), options.port);
  assert.equal(url.pathname, obsSource.ROUTE);
});

/*
  Preview exists to answer "is any of this working" before OBS is involved, so it has to open the
  page in test mode, and its address has to be the same one Copy hands out rather than a second
  literal that can drift from it.
*/
test('Preview opens the browser source itself, in the mode that shows a sample unlock', () => {
  const source = rendererSource();
  const found = source.match(/#btn-preview-obs-url'\)\.attr\('href', `\$\{OBS_SOURCE_URL\}([^`]*)`\)/);
  assert.ok(found, 'Preview must build its address from OBS_SOURCE_URL');

  const base = settingsObsUrl(source);
  const preview = new URL(`${base}${found[1]}`);
  assert.equal(preview.pathname, `${obsSource.ROUTE}/`, 'a preset loads its files relative to the directory URL');
  assert.equal(preview.searchParams.get('test'), '1');
});

/*
  The regression this guards is the one that shipped: Settings has two test paths, and only one of
  them went through the Watchdog. "Windows notification" ran a real test there and reached the feed;
  every other mode drew the preview in this app's own main process, so the browser source - the very
  thing the user pressed Test to check - stayed empty.
*/
test('the Test buttons reach the feed in every mode, not only Windows notification', () => {
  const source = rendererSource();
  const branch = source.match(/if \(mode === 'toast'\)[\s\S]{0,900}?await new Promise/);
  assert.ok(branch, 'the notification test still branches on the transport');
  assert.match(branch[0], /broadcastNotificationTest\(kind, game\)/, 'the overlay preview must still put the sample on the feed');
  assert.match(source, /cmd: 'broadcast-test'/, 'and speak the command the Watchdog answers');
});
