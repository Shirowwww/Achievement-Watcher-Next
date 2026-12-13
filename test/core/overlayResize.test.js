'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Layout = require('../../app/util/overlayLayout.js');
const { createOverlayResizer } = require('../../app/electron/overlayResize.js');
const { createTracker, POLL_MS } = require('../../app/util/overlayResizePointer.js');

const WORK = { x: 0, y: 0, width: 1920, height: 1040 };

function fakeWindow(bounds) {
  const win = {
    bounds: { ...bounds },
    destroyed: false,
    visible: true,
    isDestroyed: () => win.destroyed,
    isVisible: () => win.visible,
    getBounds: () => ({ ...win.bounds }),
    setBounds: (next) => {
      win.bounds = { ...next };
    },
  };
  return win;
}

function fakeScreen(start) {
  const screen = {
    point: { ...start },
    getCursorScreenPoint: () => ({ ...screen.point }),
    getDisplayMatching: () => ({ workArea: WORK }),
  };
  return screen;
}

test('a corner drag moves only the edges it names', () => {
  const next = Layout.resizeBounds({ x: 100, y: 100, width: 600, height: 500 }, 'se', 40, -30, WORK, 1);
  assert.deepEqual(next, { x: 100, y: 100, width: 640, height: 470 });
  const west = Layout.resizeBounds({ x: 100, y: 100, width: 600, height: 500 }, 'w', -50, 99, WORK, 1);
  assert.deepEqual(west, { x: 50, y: 100, width: 650, height: 500 });
});

test('the window keeps its minimum size, scaled with the overlay zoom, and stays in the work area', () => {
  const small = Layout.resizeBounds({ x: 100, y: 100, width: 600, height: 500 }, 'nw', 900, 900, WORK, 1);
  assert.equal(small.width, Layout.MIN_WIDTH);
  assert.equal(small.height, Layout.MIN_HEIGHT);
  assert.equal(small.x + small.width, 700, 'the right edge stays put');
  const zoomed = Layout.resizeBounds({ x: 100, y: 100, width: 600, height: 500 }, 'e', -900, 0, WORK, 1.5);
  assert.equal(zoomed.width, Math.ceil(Layout.MIN_WIDTH * 1.5));
  const past = Layout.resizeBounds({ x: 1500, y: 100, width: 400, height: 500 }, 'e', 500, 0, WORK, 1);
  assert.equal(past.x + past.width, WORK.width);
});

test('a malformed direction, move or scale changes nothing', () => {
  assert.equal(Layout.resizeBounds({ x: 0, y: 0, width: 400, height: 400 }, 'up', 1, 1, WORK, 1), null);
  assert.equal(Layout.resizeBounds({ x: 0, y: 0, width: 400, height: 400 }, 'e', Number.NaN, 1, WORK, 1), null);
  assert.equal(Layout.normalizeScale('abc'), 1);
  assert.equal(Layout.normalizeScale(9), 2);
  assert.equal(Layout.normalizeScale(0.1), 0.5);
});

test('the resizer sets the bounds from where the gesture started and persists once it ends', () => {
  const win = fakeWindow({ x: 100, y: 100, width: 600, height: 500 });
  const screen = fakeScreen({ x: 700, y: 600 });
  const ended = [];
  const resizer = createOverlayResizer({ getWindow: () => win, screen, onEnd: (token) => ended.push(token) });

  const gesture = resizer.begin('se', 1);
  assert.equal(gesture.nativePointer, false);
  screen.point = { x: 760, y: 650 };
  resizer.move(gesture.token);
  screen.point = { x: 780, y: 640 };
  resizer.move(gesture.token);
  assert.deepEqual(win.bounds, { x: 100, y: 100, width: 680, height: 540 });

  resizer.move(gesture.token + 1);
  assert.deepEqual(win.bounds, { x: 100, y: 100, width: 680, height: 540 }, 'a stale token moves nothing');
  assert.equal(resizer.end(gesture.token), true);
  assert.deepEqual(ended, [gesture.token]);
  assert.equal(resizer.end(gesture.token), false, 'a second end is ignored');
});

test('no gesture starts on a hidden window or with an unknown handle', () => {
  const win = fakeWindow({ x: 0, y: 0, width: 600, height: 500 });
  const resizer = createOverlayResizer({ getWindow: () => win, screen: fakeScreen({ x: 1, y: 1 }) });
  assert.equal(resizer.begin('middle', 1), null);
  win.visible = false;
  assert.equal(resizer.begin('e', 1), null);
});

test('the Windows tracker follows the cursor past the window and ends when the button comes up', async () => {
  const win = fakeWindow({ x: 0, y: 0, width: 600, height: 500 });
  let held = true;
  let cursor = { x: 10, y: 10 };
  const moves = [];
  const ends = [];
  const tracker = createTracker({
    platform: 'win32',
    getWindow: () => win,
    getCursor: () => cursor,
    onMove: (token) => moves.push(token),
    onEnd: (token, reason) => ends.push([token, reason]),
    load: () => () => held,
  });
  assert.equal(tracker.start(win, 3), true);
  cursor = { x: 2000, y: 10 };
  await new Promise((resolve) => setTimeout(resolve, POLL_MS * 4));
  assert.ok(moves.includes(3), 'a move past the window edge is seen');
  held = false;
  await new Promise((resolve) => setTimeout(resolve, POLL_MS * 4));
  assert.deepEqual(ends, [[3, 'released']]);
  assert.equal(tracker.isActive(), false);
});

test('the tracker leaves the gesture to the page off Windows, or when the reader cannot load', () => {
  const win = fakeWindow({ x: 0, y: 0, width: 600, height: 500 });
  const base = { getWindow: () => win, getCursor: () => ({ x: 1, y: 1 }), onMove() {}, onEnd() {} };
  assert.equal(createTracker({ ...base, platform: 'linux', load: () => () => true }).start(win, 1), false);
  const failing = createTracker({
    ...base,
    platform: 'win32',
    load: () => {
      throw new Error('no koffi');
    },
  });
  assert.equal(failing.start(win, 1), false);
  assert.equal(createTracker({ ...base, platform: 'win32', load: () => () => false }).start(win, 1), false, 'button already up');
});
