'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { rumble, REPEAT_MS } = require('../util/xinputRumble.js');
const { vibrationOf } = require('../../app/util/padVibration.js');

const DURATION_MS = vibrationOf().durationMs;

// `connected` maps a slot to how many orders its pad takes before it goes away; the clock only moves
// with the pauses and, for a slow link, with the orders.
function fakePads(connected, { orderMs = 0 } = {}) {
  let clock = 0;
  const sent = [];
  const asked = [];
  return {
    sent,
    timing: { now: () => clock, wait: async (ms) => (clock += ms) },
    asked,
    of: (slot) => sent.filter((order) => order[2] === slot),
    setState: async (low, high, { dwUserIndex }) => {
      asked.push(dwUserIndex);
      clock += orderMs;
      const left = connected[dwUserIndex] ?? 0;
      if (left <= 0 && low > 0) throw new Error('ERROR_DEVICE_NOT_CONNECTED');
      if (low > 0) connected[dwUserIndex] = left - 1;
      sent.push([low, high, dwUserIndex]);
    },
  };
}

test('the vibration is repeated at a steady pace for its whole length, then stopped', async () => {
  const pads = fakePads({ 0: Infinity });
  await rumble(pads, pads.timing);
  assert.equal(pads.timing.now(), DURATION_MS);
  assert.equal(pads.sent.length, Math.ceil(DURATION_MS / REPEAT_MS) + 1, 'one order per pause, plus the stop');
  assert.deepEqual(pads.sent.at(-1), [0, 0, 0]);
});

test('a pad slow to take its orders does not vibrate longer', async () => {
  const pads = fakePads({ 0: Infinity }, { orderMs: 25 });
  await rumble(pads, pads.timing);
  const lastOrderMs = 25;
  assert.ok(pads.timing.now() <= DURATION_MS + REPEAT_MS + lastOrderMs, `stopped after ${pads.timing.now()} ms`);
  assert.deepEqual(pads.sent.at(-1), [0, 0, 0]);
});

test('every connected pad vibrates and stops, whatever slot it took', async () => {
  const pads = fakePads({ 1: Infinity, 2: Infinity });
  await rumble(pads, pads.timing);
  for (const slot of [1, 2]) {
    assert.ok(pads.of(slot).length > 2, `slot ${slot} vibrates`);
    assert.deepEqual(pads.of(slot).at(-1), [0, 0, slot]);
  }
  assert.equal(pads.asked.filter((slot) => slot === 0 || slot === 3).length, 2, 'an empty slot is asked once');
});

test('a pad that leaves midway does not cut the others short', async () => {
  const pads = fakePads({ 0: 2, 1: Infinity });
  await rumble(pads, pads.timing);
  assert.equal(pads.of(1).length, Math.ceil(DURATION_MS / REPEAT_MS) + 1);
  assert.deepEqual(pads.of(0).at(-1), [0, 0, 0], 'and is still told to stop');
});

test('the strength and the length asked for are the ones the pad gets', async () => {
  const pads = fakePads({ 0: Infinity });
  await rumble(pads, { ...pads.timing, strength: 80, durationMs: 1200 });
  assert.deepEqual(pads.sent[0], [80, 40, 0]);
  assert.equal(pads.timing.now(), 1200);
});

test('a newer vibration takes the pad over, and only it stops the motors', async () => {
  const pads = fakePads({ 0: Infinity });
  let next;
  const first = rumble(pads, {
    ...pads.timing,
    strength: 100,
    wait: async (ms) => {
      next ??= rumble(pads, { ...pads.timing, strength: 20 });
      return pads.timing.wait(ms);
    },
  });
  await first;
  await next;
  assert.equal(pads.sent.filter(([low]) => low === 100).length, 1, 'the first one is over');
  assert.equal(pads.sent.filter(([low]) => low === 0).length, 1);
  assert.deepEqual(pads.sent.at(-1), [0, 0, 0]);
});

test('no pad left is reported, after the motors were told to stop', async () => {
  const pads = fakePads({ 0: 2 });
  await assert.rejects(rumble(pads, pads.timing), /NOT_CONNECTED/);
  assert.deepEqual(pads.sent.at(-1), [0, 0, 0]);
  const none = fakePads({});
  await assert.rejects(rumble(none, none.timing), /NOT_CONNECTED/);
});
