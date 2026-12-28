'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createOverlayView } = require('../../app/electron/overlayView.js');

const LEFT = { appid: '400', filter: 'locked', sort: { rarity: -1 }, scroll: 320 };

test('the overlay opened again finds the list as it was left, for that game alone', () => {
  const view = createOverlayView({ isGameRunning: () => true });
  view.remember(LEFT);
  assert.deepEqual(view.recall('400'), { filter: 'locked', sort: { status: null, achievement: null, rarity: -1, time: null }, scroll: 320 });
  assert.equal(view.recall('500'), null);
  view.forget();
  assert.equal(view.recall('400'), null, 'the game ended');
});

test('nothing is kept with no game running, and an unknown value falls back', () => {
  const idle = createOverlayView({ isGameRunning: () => false });
  idle.remember(LEFT);
  assert.equal(idle.recall('400'), null);
  const view = createOverlayView({ isGameRunning: () => true });
  view.remember({ appid: '400', filter: 'x', sort: { rarity: 7 }, scroll: 'NaN' });
  assert.deepEqual(view.recall('400'), { filter: 'all', sort: { status: null, achievement: null, rarity: null, time: null }, scroll: 0 });
});
