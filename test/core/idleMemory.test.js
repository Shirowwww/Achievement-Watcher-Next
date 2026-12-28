'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const init = fs.readFileSync(path.join(root, 'app', 'electron', 'init.js'), 'utf8');
const watchdog = fs.readFileSync(path.join(root, 'watchdog', 'watchdog.js'), 'utf8');
const workingSet = fs.readFileSync(path.join(root, 'watchdog', 'util', 'workingSet.js'), 'utf8');

// What the tray daemon holds while nobody is looking: memory and disk belong to whatever the user
// is actually running, and a background tracker is not entitled to either until it has work to do.

test('idle memory is handed back on a transition, never on a timer', () => {
  for (const reason of ['game-started', 'window-released', 'overlay-released']) {
    assert.ok(init.includes(`scheduleIdleTrim('${reason}')`), `the ${reason} transition does not release memory`);
  }
  // Trimming over and over makes the machine thrash.
  assert.match(init, /Date\.now\(\) - lastIdleTrimAt < IDLE_TRIM_MIN_INTERVAL_MS/, 'the floor is not enforced');
  assert.ok(!/setInterval\([^)]*scheduleIdleTrim/.test(init), 'the trim must never be driven by an interval');
});

test('the trim request reaches the Watchdog, which makes a native call', () => {
  assert.match(init, /send\(\{ trimWorkingSets: /);
  assert.match(watchdog, /if \(msg\.trimWorkingSets\)/, 'the Watchdog ignores the request');
  assert.match(watchdog, /require\('\.\/util\/workingSet\.js'\)\.trim\(pids\)/, 'the request does not reach the native call');
  // -1 for both bounds empties the working set; any other value sets a quota.
  assert.match(workingSet, /const EMPTY = 0xffffffffffffffffn;/);
  assert.ok(!/powershell/i.test(workingSet), 'the trim must not shell out');
});
