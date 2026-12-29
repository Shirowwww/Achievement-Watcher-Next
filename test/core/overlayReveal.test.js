'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { showPainted } = require('../../app/electron/overlayReveal.js');

const fast = { platform: 'win32', timeoutMs: 20, settleMs: 1 };

function fakeWindow(paint) {
  const steps = [];
  return {
    steps,
    destroyed: false,
    setOpacity: (value) => steps.push(value),
    isDestroyed() {
      return this.destroyed;
    },
    webContents: { executeJavaScript: () => paint().then(() => steps.push('painted')) },
  };
}

test('the overlay stays transparent until its page has painted', async () => {
  const win = fakeWindow(async () => {});
  await showPainted(win, () => win.steps.push('shown'), fast);
  assert.deepEqual(win.steps, [0, 'shown', 'painted', 1]);
});

test('a page that never paints, or fails, still ends visible', async () => {
  for (const paint of [() => new Promise(() => {}), () => Promise.reject(new Error('gone'))]) {
    const win = fakeWindow(paint);
    await showPainted(win, () => {}, fast);
    assert.equal(win.steps.at(-1), 1);
  }
});

test('an earlier opening does not reveal the window for a later one', async () => {
  let release;
  const gates = [Promise.resolve(), new Promise((resolve) => (release = resolve))];
  const win = fakeWindow(() => gates.shift());
  const first = showPainted(win, () => {}, { ...fast, timeoutMs: 1000 });
  const second = showPainted(win, () => {}, { ...fast, timeoutMs: 1000 });
  await first;
  assert.ok(!win.steps.includes(1));
  release();
  await second;
  assert.equal(win.steps.at(-1), 1);
});

test('a window destroyed meanwhile is left alone, and Linux shows it directly', async () => {
  const win = fakeWindow(async () => {});
  await showPainted(win, () => (win.destroyed = true), fast);
  assert.ok(!win.steps.includes(1));
  const linux = fakeWindow(async () => {});
  await showPainted(linux, () => linux.steps.push('shown'), { platform: 'linux' });
  assert.deepEqual(linux.steps, ['shown']);
});
