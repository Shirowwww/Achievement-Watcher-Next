'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const sortState = require(path.join(__dirname, '..', '..', 'app', 'util', 'librarySortState.js'));

test('a new or unreadable sort reads as names A to Z', () => {
  assert.deepEqual(sortState.normalize(undefined), { mode: 'alpha', direction: 'asc' });
  assert.deepEqual(sortState.normalize({ mode: 'rating', direction: 'up' }), { mode: 'alpha', direction: 'asc' });
  assert.deepEqual(sortState.normalize({ mode: 'played' }), { mode: 'played', direction: 'desc' }, 'a criterion without direction takes its own');
  assert.deepEqual(sortState.normalize({ mode: 'none', direction: 'asc' }), { mode: 'none', direction: null });
});

test('picking another criterion starts it in its own direction', () => {
  const byName = { mode: 'alpha', direction: 'desc' };
  assert.deepEqual(sortState.choose(byName, 'percent'), { mode: 'percent', direction: 'desc' });
  assert.deepEqual(sortState.choose(byName, 'time'), { mode: 'time', direction: 'desc' });
  assert.deepEqual(sortState.choose({ mode: 'played', direction: 'asc' }, 'alpha'), { mode: 'alpha', direction: 'asc' });
  assert.deepEqual(sortState.choose({ mode: 'none' }, 'played'), { mode: 'played', direction: 'desc' });
});

test('picking the checked criterion again flips it, it never clears', () => {
  const once = sortState.choose({ mode: 'percent', direction: 'desc' }, 'percent');
  assert.deepEqual(once, { mode: 'percent', direction: 'asc' });
  assert.deepEqual(sortState.choose(once, 'percent'), { mode: 'percent', direction: 'desc' });
});

test('"No sort" clears, and an unknown row changes nothing', () => {
  assert.deepEqual(sortState.choose({ mode: 'time', direction: 'asc' }, 'none'), { mode: 'none', direction: null });
  assert.deepEqual(sortState.choose({ mode: 'time', direction: 'asc' }, 'rating'), { mode: 'time', direction: 'asc' });
});

test('the reverse button flips the criterion and has nothing to flip without one', () => {
  assert.deepEqual(sortState.flip({ mode: 'alpha', direction: 'asc' }), { mode: 'alpha', direction: 'desc' });
  assert.deepEqual(sortState.flip({ mode: 'none' }), { mode: 'none', direction: null });
});

test('the arrow marks a reversed order, not a descending one', () => {
  assert.equal(sortState.isReversed({ mode: 'alpha', direction: 'asc' }), false);
  assert.equal(sortState.isReversed({ mode: 'played', direction: 'desc' }), false, 'most recent first is the default');
  assert.equal(sortState.isReversed({ mode: 'played', direction: 'asc' }), true);
  assert.equal(sortState.isReversed({ mode: 'none' }), false);
});

test('the state turns into the options sort() takes, as the old buttons passed them', () => {
  assert.deepEqual(sortState.sortOptions({ mode: 'percent', direction: 'asc' }), { alpha: false, percent: true, time: false, played: false, direction: 'asc' });
  assert.deepEqual(sortState.sortOptions({ mode: 'none' }), { alpha: false, percent: false, time: false, played: false, direction: 'desc' });
});
