'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

/*
  A single gamepad listener or getGamepads() call anywhere in the main window wakes Chromium's pad
  reading, and an Xbox Wireless Adapter pad then drops on restore (#217). Settings and Help kept
  doing both after controller.js was gated, so every other script goes through its gate.
*/
test('no app source other than controller.js and the overlay window touches the Gamepad API (#217)', () => {
  const appDir = path.join(__dirname, '..', '..', 'app');
  const skipped = new Set(['node_modules', 'dist']);
  const allowed = new Set([path.join('ui', 'controller.js'), path.join('view', 'overlay.js')]);
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!skipped.has(entry.name)) walk(full);
      } else if (/\.(c|m)?js$|\.html?$/i.test(entry.name) && !allowed.has(path.relative(appDir, full))) {
        if (/getGamepads|gamepadconnected|gamepaddisconnected/.test(fs.readFileSync(full, 'utf8'))) offenders.push(path.relative(appDir, full));
      }
    }
  };
  walk(appDir);
  assert.deepEqual(offenders, [], 'these read the pads outside the gate in controller.js');
  const controller = fs.readFileSync(path.join(appDir, 'ui', 'controller.js'), 'utf8');
  assert.match(controller, /window\.AWGamepads = /, 'controller.js hands the gated reading to the other scripts');
});

test('renderer-side controller polling follows the main tray-window visibility signal', () => {
  const init = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'init.js'), 'utf8');
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'ui', 'controller.js'), 'utf8');

  // The handlers also drive the idle renderer release (see backgroundFootprint.test.js), so match
  // the contract - show reports visible, hide reports hidden - rather than a one-line body.
  assert.match(init, /MainWin\.on\('show',[\s\S]{0,200}?sendMainWindowVisibility\(true\)/);
  assert.match(init, /MainWin\.on\('hide',[\s\S]{0,200}?sendMainWindowVisibility\(false\)/);
  assert.match(init, /did-finish-load', \(\) => sendMainWindowVisibility\(MainWin\.isVisible\(\)\)/);
  assert.match(source, /main-window-visibility/);
  assert.ok(
    source.includes("return padConnected && isAppControllerEnabled() && mainWindowVisible && document.visibilityState === 'visible';"),
    'polling stays gated on a connected pad, the tray-window signal and page visibility'
  );
  // No pad, no loop: the rAF poll is what the idle renderer was spending its frames on.
  assert.ok(source.includes("target.addEventListener('gamepadconnected', connected)"), 'the loop starts from the connect event');
  // ...and that event is only listened to while navigation by pad is on (#217).
  assert.match(source, /watching = isAppControllerEnabled\(\);\s*watchGamepads\(watching\);/, 'the pads are watched only with navigation on');
  assert.match(source, /controller-settings-changed/);
});
