'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { rumble, DURATION_MS, REPEAT_MS } = require('../util/xinputRumble.js');

// `connected` maps a slot to how many orders its pad takes before it goes away.
function fakePads(connected) {
  const sent = [];
  const asked = [];
  return {
    sent,
    asked,
    of: (slot) => sent.filter((order) => order[2] === slot),
    setState: async (low, high, { dwUserIndex }) => {
      asked.push(dwUserIndex);
      const left = connected[dwUserIndex] ?? 0;
      if (left <= 0 && low > 0) throw new Error('ERROR_DEVICE_NOT_CONNECTED');
      if (low > 0) connected[dwUserIndex] = left - 1;
      sent.push([low, high, dwUserIndex]);
    },
  };
}
const noWait = { wait: async () => {} };

test('the vibration is repeated at a steady pace for its whole length, then stopped', async () => {
  const pads = fakePads({ 0: Infinity });
  const waits = [];
  await rumble(pads, { wait: async (ms) => waits.push(ms) });
  assert.equal(waits.reduce((sum, ms) => sum + ms, 0), DURATION_MS);
  assert.equal(pads.sent.length, Math.ceil(DURATION_MS / REPEAT_MS) + 1, 'one order per pause, plus the stop');
  assert.deepEqual(pads.sent.at(-1), [0, 0, 0]);
});

test('every connected pad vibrates and stops, whatever slot it took', async () => {
  const pads = fakePads({ 1: Infinity, 2: Infinity });
  await rumble(pads, noWait);
  for (const slot of [1, 2]) {
    assert.ok(pads.of(slot).length > 2, `slot ${slot} vibrates`);
    assert.deepEqual(pads.of(slot).at(-1), [0, 0, slot]);
  }
  assert.equal(pads.asked.filter((slot) => slot === 0 || slot === 3).length, 2, 'an empty slot is asked once');
});

test('a pad that leaves midway does not cut the others short', async () => {
  const pads = fakePads({ 0: 2, 1: Infinity });
  await rumble(pads, noWait);
  assert.equal(pads.of(1).length, Math.ceil(DURATION_MS / REPEAT_MS) + 1);
  assert.deepEqual(pads.of(0).at(-1), [0, 0, 0], 'and is still told to stop');
});

test('no pad left is reported, after the motors were told to stop', async () => {
  const pads = fakePads({ 0: 2 });
  await assert.rejects(rumble(pads, noWait), /NOT_CONNECTED/);
  assert.deepEqual(pads.sent.at(-1), [0, 0, 0]);
  await assert.rejects(rumble(fakePads({}), noWait), /NOT_CONNECTED/);
});
