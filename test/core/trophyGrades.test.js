'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { gradeBreakdown, sumGradeBreakdowns } = require('../../app/util/trophyStats.js');

const ach = (name, achieved, type) => ({ name, Achieved: achieved ? 1 : 0, ...(type ? { type } : {}) });
const game = (appid, list, extra = {}) => ({ appid, achievement: { total: list.length, unlocked: list.filter((a) => a.Achieved).length, list }, ...extra });

const ps = game('ps', [ach('p', false, 'P'), ach('g1', true, 'G'), ach('g2', false, 'G'), ach('s', true, 'S'), ach('b1', true, 'B'), ach('b2', true, 'b')]);

test('a PlayStation game is broken down by grade, earned of total', () => {
  assert.deepEqual(gradeBreakdown(ps), {
    platinum: { earned: 0, total: 1 },
    gold: { earned: 1, total: 2 },
    silver: { earned: 1, total: 1 },
    bronze: { earned: 2, total: 2 },
  });
});

test('a game without grades has no breakdown, unless a linked PlayStation release grades it', () => {
  const steam = game('steam', [ach('a', true), ach('b', false)]);
  assert.equal(gradeBreakdown(steam), null);
  assert.equal(gradeBreakdown(null), null);
  const linked = gradeBreakdown(steam, (g, a) => (a.name === 'a' ? 'G' : 'B'));
  assert.deepEqual([linked.gold, linked.bronze], [{ earned: 1, total: 1 }, { earned: 0, total: 1 }]);
});

test('the library total adds up graded games only, and follows the installed filter', () => {
  const other = game('ps2', [ach('p', true, 'P')], { installed: true });
  const steam = game('steam', [ach('a', true)]);
  const sum = sumGradeBreakdowns([ps, other, steam]);
  assert.equal(sum.games, 2);
  assert.deepEqual(sum.platinum, { earned: 1, total: 2 });
  assert.deepEqual(sumGradeBreakdowns([ps, other], { installedOnly: true }).games, 1);
  assert.equal(sumGradeBreakdowns([steam]), null);
  assert.equal(sumGradeBreakdowns(undefined), null);
});
