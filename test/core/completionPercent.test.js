'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const util = (name) => require(path.join(__dirname, '..', '..', 'app', 'util', name));
const { completionPercent } = util('completionPercent.js');

test('a completion is rounded to the nearest percent', () => {
  assert.equal(completionPercent(4, 15), 27);
  assert.equal(completionPercent(1, 8), 13);
  assert.equal(completionPercent('31', '49'), 63);
});

test('100 is kept for a finished game and 0 for one not begun', () => {
  assert.equal(completionPercent(999, 1000), 99);
  assert.equal(completionPercent(1000, 1000), 100);
  assert.equal(completionPercent(1001, 1000), 100);
  assert.equal(completionPercent(1, 1000), 1);
  assert.equal(completionPercent(0, 1000), 0);
});

test('an unreadable count is no completion', () => {
  for (const [done, total] of [[3, 0], [undefined, 10], [NaN, 10], [5, undefined], [-1, 10]]) assert.equal(completionPercent(done, total), 0);
});

test('the overlay, the statistics and the steps bar say the same figure', () => {
  const list = Array.from({ length: 200 }, (_, i) => ({ Achieved: i < 199 }));
  assert.equal(util('overlayUi.js').buildStats(list).percent, 99);
  const game = { achievement: { unlocked: 199, total: 200 } };
  assert.equal(util('libraryStats.js').calculateLibraryStats([game], { isStarted: () => true }).average, 99);
  assert.equal(util('achievementStepsView.js').barState(null, [{ done: true }, { done: true }, { done: false }], false).percent, 67);
});
