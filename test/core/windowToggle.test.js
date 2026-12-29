'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('events');
const { createWindowToggle } = require('../../app/electron/mainWindowSurface.js');
const settings = require('../../app/settings.js');

class FakeWindow extends EventEmitter {
  constructor({ visible = false, focusAllowed = true } = {}) {
    super();
    Object.assign(this, { visible, focused: false, focusAllowed, minimized: false, onTop: [] });
  }
  isDestroyed = () => false;
  isVisible = () => this.visible;
  isMinimized = () => this.minimized;
  isFocused = () => this.focused;
  setAlwaysOnTop = (value) => this.onTop.push(value);
  open() {
    this.visible = true;
    this.minimized = false;
    this.focused = this.focusAllowed;
  }
  hide() {
    this.visible = false;
    this.focused = false;
    this.emit('hide');
  }
}

function harness(options) {
  const win = new FakeWindow(options);
  return { win, toggle: createWindowToggle({ current: () => win, open: () => win.open(), hide: () => win.hide(), covered: () => win.covered }) };
}

test('the first press shows the window and the next one hides it', () => {
  const { win, toggle } = harness();
  toggle();
  assert.equal(win.visible, true);
  toggle();
  assert.equal(win.visible, false);
  toggle();
  assert.equal(win.visible, true);
});

test('a window open behind another one comes forward instead of hiding', () => {
  const { win, toggle } = harness({ visible: true });
  toggle();
  assert.deepEqual([win.visible, win.focused], [true, true]);
});

test('a window Windows refused the focus to ends on top, and still hides on the next press', () => {
  const { win, toggle } = harness({ focusAllowed: false });
  toggle();
  assert.deepEqual(win.onTop, [true, false]);
  toggle();
  assert.equal(win.visible, false);
});

test('a window raised without the focus then covered by the game comes back on the next press', () => {
  const { win, toggle } = harness({ focusAllowed: false });
  toggle();
  win.covered = true;
  toggle();
  assert.equal(win.visible, true);
  assert.deepEqual(win.onTop, [true, false, true, false]);
  win.covered = false;
  toggle();
  assert.equal(win.visible, false);
});

test('once the user moved to another window, a press brings this one back', () => {
  const { win, toggle } = harness();
  toggle();
  win.focused = false;
  win.emit('blur');
  toggle();
  assert.deepEqual([win.visible, win.focused], [true, true]);
  assert.equal(win.listenerCount('blur') + win.listenerCount('hide'), 2, 'listeners do not pile up');
});

test('no window shortcut is set by default, and an unusable one is dropped', () => {
  const fresh = settings.normalize({});
  assert.equal(fresh.general.windowHotkey, '');
  assert.equal(fresh.controller.windowBinding, '');
  const stored = settings.normalize({ general: { windowHotkey: 'Ctrl + Alt + W' }, controller: { windowBinding: 'GUIDE+Y' } });
  assert.deepEqual([stored.general.windowHotkey, stored.controller.windowBinding], ['Ctrl + Alt + W', 'GUIDE+Y']);
  assert.equal(settings.normalize({ general: { windowHotkey: 'Ctrl' } }).general.windowHotkey, '');
});
