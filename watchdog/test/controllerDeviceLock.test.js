'use strict';

/*
  The GameInput backends read one pad at a time and own a COM reference to it: each reference taken
  over is released exactly once, and a pad that went away gives way to any other.
*/

const assert = require('node:assert/strict');
const test = require('node:test');
const { createDeviceLock } = require('../console/controller/controller-input-manager.js');

const GONE = 0x838a0001 | 0;
const NO_READING = 0x838a0003 | 0;
const OTHER_ERROR = 0x80004005 | 0;

function scene() {
  const lines = [];
  const released = [];
  const lock = createDeviceLock({ info: (event, detail) => lines.push([event, detail]) }, { keyOf: (ptr) => (ptr ? ptr.key : null), releasePtr: (ptr) => released.push(ptr) });
  return { lines, released, lock };
}

test('the first pad is held, the same one again only drops the extra reference', () => {
  const { lines, released, lock } = scene();
  const first = { key: 'a' };
  const again = { key: 'a' };
  lock.hold(first);
  lock.hold(again);
  lock.hold(null);
  assert.equal(lock.device(), first);
  assert.equal(lock.key(), 'a');
  assert.deepEqual(released, [again]);
  assert.deepEqual(lines, [['controller:device:locked', { backendType: 'gameinput', deviceKey: 'a' }]]);
});

test('another pad takes over and the previous one is released', () => {
  const { lines, released, lock } = scene();
  const first = { key: 'a' };
  const second = { key: 'b' };
  lock.hold(first);
  lock.hold(second);
  assert.equal(lock.device(), second);
  assert.deepEqual(released, [first]);
  assert.deepEqual(lines.at(-1), ['controller:device:switch', { backendType: 'gameinput', from: 'a', to: 'b' }]);
  lock.release('backend-shutdown');
  lock.release('backend-shutdown');
  assert.deepEqual(released, [first, second], 'released once');
  assert.deepEqual(lines.at(-1), ['controller:device:released', { backendType: 'gameinput', deviceKey: 'b', reason: 'backend-shutdown' }]);
});

test('a pad with no readable address is not held', () => {
  const { released, lock } = scene();
  const unknown = { key: null };
  lock.hold(unknown);
  assert.equal(lock.device(), null);
  assert.deepEqual(released, [unknown]);
});

test('a held pad that went away is let go and any pad is read; another error keeps it', () => {
  for (const hr of [GONE, NO_READING]) {
    const { lines, lock } = scene();
    const pad = { key: 'a' };
    const asked = [];
    lock.hold(pad);
    const attempt = lock.read((device) => (asked.push(device), device ? { hr } : { hr: 0, reading: 'any' }));
    assert.deepEqual(asked, [pad, null]);
    assert.equal(attempt.reading, 'any');
    assert.equal(lock.device(), null);
    assert.equal(lines.at(-1)[1].reason, 'stale-lock');
  }
  const { lock } = scene();
  lock.hold({ key: 'a' });
  assert.equal(lock.read(() => ({ hr: OTHER_ERROR })).hr, OTHER_ERROR);
  assert.equal(lock.key(), 'a');
});

test('with no pad held, one read is enough', () => {
  const { lock } = scene();
  let reads = 0;
  lock.read(() => (reads++, { hr: NO_READING }));
  assert.equal(reads, 1);
});

// Three pads connected, only the one in the player's hands moves (MangoB1's three Xbox pads).
test('a button on another pad takes over from a resting one, and only then', () => {
  const inspect = (reading) => ({ key: reading.pad, pressed: () => reading.buttons !== 0 });
  const read = (held, latest) => {
    const { released, lock } = scene();
    lock.hold({ key: 'a' });
    const attempt = lock.read((device) => ({ hr: 0, reading: device ? held : latest }), inspect);
    return { attempt, released };
  };
  const rest = { pad: 'a', buttons: 0 };
  const down = { pad: 'a', buttons: 4 };
  const otherRest = { pad: 'b', buttons: 0 };
  const otherDown = { pad: 'b', buttons: 4 };

  const over = read(rest, otherDown);
  assert.equal(over.attempt.reading, otherDown);
  assert.deepEqual(over.released, [rest], 'the reading left aside is released');

  for (const [held, latest] of [[rest, otherRest], [down, otherDown], [rest, { pad: 'a', buttons: 4 }]]) {
    const kept = read(held, latest);
    assert.equal(kept.attempt.reading, held);
    assert.deepEqual(kept.released, [latest]);
  }
});
