'use strict';

// The title-bar Watchdog indicator has four states, told apart by colour, pulse, label and button.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const appDir = path.join(__dirname, '..', '..', 'app');
const appJs = fs.readFileSync(path.join(appDir, 'app.js'), 'utf8');

test('every Watchdog state maps to a distinct presentation', () => {
  const start = appJs.indexOf('function watchdogPresentation(');
  const source = appJs.slice(start, appJs.indexOf('\n}\n', start) + 2);
  const present = new Function('t', `${source}; return watchdogPresentation;`)((key) => key);
  const states = ['running', 'starting', 'unresponsive', 'stopped'].map(present);
  assert.equal(new Set(states.map((state) => state.label)).size, 4);
  assert.deepEqual(states.map((state) => state.pulse), [false, true, false, false], 'only starting pulses');
  // A wedged monitor holds the port, so it is restarted, not started.
  assert.deepEqual(states.map((state) => state.button), ['', '', 'restart-watchdog', 'start-watchdog']);
});
