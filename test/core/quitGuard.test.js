'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { dropWindowsOpenedWhileQuitting } = require('../../app/electron/quitGuard.js');
const { mainProcessSource } = require('../helpers/mainProcessSource.js');

const nextTurn = () => new Promise((resolve) => setImmediate(resolve));

function open(app) {
  const win = { destroyed: false, isDestroyed: () => win.destroyed, destroy: () => (win.destroyed = true) };
  app.emit('browser-window-created', {}, win);
  return win;
}

test('a window opened while the app quits is dropped, so the quit goes to its end', async () => {
  const app = new EventEmitter();
  dropWindowsOpenedWhileQuitting(app);
  const before = open(app);
  await nextTurn();
  app.isQuiting = true;

  const late = open(app);
  assert.equal(late.destroyed, false, 'its caller can still set it up');
  await nextTurn();

  assert.equal(late.destroyed, true);
  assert.equal(before.destroyed, false);
});

test('the app installs that guard at start', () => {
  assert.match(mainProcessSource(), /dropWindowsOpenedWhileQuitting\(app\);/);
});
