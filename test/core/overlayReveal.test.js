'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { showPainted, fadeOut } = require('../../app/electron/overlayReveal.js');

const fast = { platform: 'win32', timeoutMs: 20, settleMs: 1 };

function fakeWindow(paint) {
  const steps = [];
  return {
    steps,
    destroyed: false,
    setOpacity: (value) => steps.push(value),
    getOpacity: () => 1,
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

test('closing fades the overlay, then hides it once and leaves it opaque for the next opening', async () => {
  const win = fakeWindow(async () => {});
  await new Promise((resolve) => fadeOut(win, () => (win.steps.push('hidden'), setImmediate(resolve)), { platform: 'win32', durationMs: 60 }));
  const fade = win.steps.slice(0, win.steps.indexOf('hidden'));
  assert.ok(fade.length > 0 && fade.every((value, i) => value < 1 && (i === 0 || value < fade[i - 1])));
  assert.deepEqual(win.steps.slice(fade.length), ['hidden', 1]);
});

test('an opening during the fade ends it at once, and it does not hide the window again', async () => {
  const win = fakeWindow(async () => {});
  const finish = fadeOut(win, () => win.steps.push('hidden'), { platform: 'win32', durationMs: 30 });
  finish();
  await showPainted(win, () => win.steps.push('shown'), fast);
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.deepEqual(win.steps, ['hidden', 1, 0, 'shown', 'painted', 1]);
});

test('without animations, and on Linux, closing hides at once', () => {
  for (const options of [{ platform: 'win32', animated: false }, { platform: 'linux' }]) {
    const win = fakeWindow(async () => {});
    fadeOut(win, () => win.steps.push('hidden'), options);
    assert.equal(win.steps[0], 'hidden');
  }
});
