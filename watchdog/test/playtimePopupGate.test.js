'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { createPlaytimePopupGate } = require('../playtime/popupGate.js');

// Timers run by hand, so the order and the settle delay are both checked.
function manualTimers() {
  const pending = [];
  return {
    setTimer: (fn, ms) => pending.push({ fn, ms }),
    flush() {
      while (pending.length) pending.shift().fn();
    },
    delays: () => pending.map((p) => p.ms),
  };
}

test('popups wait for startup, then show in order', () => {
  const timers = manualTimers();
  const gate = createPlaytimePopupGate({ setTimer: timers.setTimer, settleMs: 500 });
  const shown = [];
  gate.offer({ appid: '1', exit: false, show: () => shown.push('1 start') });
  gate.offer({ appid: '2', exit: false, show: () => shown.push('2 start') });
  assert.deepEqual(shown, [], 'nothing on screen during startup');
  assert.equal(gate.held(), 2);
  gate.release();
  assert.deepEqual(timers.delays(), [500], 'a short settle after startup');
  timers.flush();
  assert.deepEqual(shown, ['1 start', '2 start']);
});

test('a game that exits during startup shows only its "played for" popup', () => {
  const timers = manualTimers();
  const gate = createPlaytimePopupGate({ setTimer: timers.setTimer });
  const shown = [];
  gate.offer({ appid: '7', exit: false, show: () => shown.push('start') });
  gate.offer({ appid: '7', exit: true, show: () => shown.push('exit') });
  gate.release();
  timers.flush();
  assert.deepEqual(shown, ['exit']);
});

test('after startup popups show at once, and a failing one does not block the rest', () => {
  const timers = manualTimers();
  const gate = createPlaytimePopupGate({ setTimer: timers.setTimer, log: () => {} });
  const shown = [];
  gate.offer({ appid: '1', exit: false, show: () => { throw new Error('boom'); } });
  gate.offer({ appid: '2', exit: false, show: () => shown.push('2') });
  gate.release();
  timers.flush();
  assert.deepEqual(shown, ['2']);
  gate.offer({ appid: '3', exit: false, show: () => shown.push('3') });
  assert.deepEqual(shown, ['2', '3']);
  gate.release();
  assert.equal(gate.isOpen(), true);
});
