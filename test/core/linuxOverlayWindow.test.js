'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const test = require('node:test');

const { displayBackend, keepFromFocus, createPlacementKeeper, RECONCILE_DELAYS_MS } = require('../../app/util/linuxOverlayWindow.js');

const KDE_X11 = { platform: 'linux', env: { XDG_CURRENT_DESKTOP: 'KDE', XDG_SESSION_TYPE: 'x11' }, argv: [] };

function fakeWindow({ x = 100, y = 50, focused = false } = {}) {
  const win = new EventEmitter();
  let bounds = { x, y, width: 400, height: 300 };
  let isFocused = focused;
  win.moves = [];
  win.isDestroyed = () => false;
  win.isVisible = () => true;
  win.isFocused = () => isFocused;
  win.blur = () => {
    isFocused = false;
  };
  win.focusable = true;
  win.setFocusable = (value) => {
    win.focusable = value;
  };
  win.getBounds = () => ({ ...bounds });
  win.setPosition = (nx, ny) => {
    win.moves.push([nx, ny]);
    bounds = { ...bounds, x: nx, y: ny };
  };
  win.compositorMoves = (nx, ny) => {
    bounds = { ...bounds, x: nx, y: ny };
  };
  return win;
}

function manualTimers() {
  const queue = [];
  return {
    queue,
    setTimeout: (fn) => (queue.push(fn), queue.length),
    clearTimeout: (id) => {
      queue[id - 1] = null;
    },
    runAll() {
      for (let i = 0; i < queue.length; i++) if (queue[i]) queue[i]();
    },
  };
}

test('the display backend follows the ozone switch, then the session type', () => {
  assert.equal(displayBackend({ env: { XDG_SESSION_TYPE: 'wayland' }, argv: ['aw', '--ozone-platform=x11'] }), 'x11');
  assert.equal(displayBackend({ env: { XDG_SESSION_TYPE: 'wayland' }, argv: ['aw'] }), 'wayland');
  assert.equal(displayBackend({ env: { XDG_SESSION_TYPE: 'x11' }, argv: ['aw', '--ozone-platform=wayland'] }), 'wayland');
  assert.equal(displayBackend({ env: {}, argv: [] }), 'x11');
});

test('the overlay gives focus back and stops taking it on Linux, and is left alone elsewhere', () => {
  const win = fakeWindow({ focused: true });
  assert.deepEqual(keepFromFocus(win, { platform: 'linux' }), { hadFocus: true, focused: false });
  assert.equal(win.focusable, false);

  const windowsWin = fakeWindow({ focused: true });
  assert.equal(keepFromFocus(windowsWin, { platform: 'win32' }), null);
  assert.equal(windowsWin.focusable, true);
  assert.equal(windowsWin.isFocused(), true);
});

test('on KDE under X11 a window the compositor moved on show goes back where it was asked', () => {
  const timers = manualTimers();
  const logs = [];
  const keeper = createPlacementKeeper({ ...KDE_X11, timers, log: (line) => logs.push(line) });
  const win = fakeWindow({ x: 100, y: 50 });

  assert.equal(keeper.attach(win, { x: 100, y: 50 }), true);
  win.compositorMoves(760, 390);
  win.emit('show');
  assert.equal(timers.queue.length, RECONCILE_DELAYS_MS.length);
  timers.runAll();

  assert.deepEqual(win.moves, [[100, 50]]);
  assert.match(logs[0], /restored after show: compositor put it at 760,390/);
  assert.equal(logs.length, 1, 'confirmed in place, nothing more to say');
});

test('a drag by the user cancels the pending corrections', () => {
  const timers = manualTimers();
  const keeper = createPlacementKeeper({ ...KDE_X11, timers });
  const win = fakeWindow();
  keeper.attach(win, { x: 100, y: 50 });
  win.emit('show');
  win.emit('will-move');
  win.compositorMoves(300, 300);
  timers.runAll();
  assert.deepEqual(win.moves, []);
});

test('nothing is attached off KDE, under Wayland, or off Linux', () => {
  const win = fakeWindow();
  assert.equal(createPlacementKeeper({ ...KDE_X11, env: { XDG_CURRENT_DESKTOP: 'GNOME' } }).attach(win, { x: 1, y: 1 }), false);
  assert.equal(createPlacementKeeper({ ...KDE_X11, env: { XDG_CURRENT_DESKTOP: 'KDE', XDG_SESSION_TYPE: 'wayland' } }).attach(win, { x: 1, y: 1 }), false);
  assert.equal(createPlacementKeeper({ ...KDE_X11, platform: 'win32' }).attach(win, { x: 1, y: 1 }), false);
  assert.equal(win.listenerCount('show'), 0);
});
