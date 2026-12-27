'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { rumble, DURATION_MS, REPEAT_MS } = require('../util/xinputRumble.js');

function fakePad({ failAt = Infinity } = {}) {
  const sent = [];
  return {
    sent,
    setState: async (low, high, pad) => {
      if (sent.length === failAt) {
        failAt = Infinity;
        throw new Error('ERROR_DEVICE_NOT_CONNECTED');
      }
      sent.push([low, high, pad.dwUserIndex]);
    },
  };
}

test('the vibration is repeated at a steady pace for its whole length, then stopped', async () => {
  const pad = fakePad();
  const waits = [];
  await rumble(pad, { wait: async (ms) => waits.push(ms) });
  assert.equal(waits.reduce((sum, ms) => sum + ms, 0), DURATION_MS);
  assert.equal(pad.sent.length, Math.ceil(DURATION_MS / REPEAT_MS) + 1, 'one order per pause, plus the stop');
  assert.deepEqual(pad.sent.at(-1), [0, 0, 0]);
});

test('an order that fails midway still tries to stop the motors, and is reported', async () => {
  const pad = fakePad({ failAt: 2 });
  await assert.rejects(rumble(pad, { wait: async () => {} }), /NOT_CONNECTED/);
  assert.deepEqual(pad.sent.at(-1), [0, 0, 0]);
});
