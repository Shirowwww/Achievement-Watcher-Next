'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');

const { achievementType, pointsSummary, gameStatus } = require(path.join(__dirname, '..', '..', 'app', 'util', 'retroAchievementsStatus.js'));

const row = (type, achieved, hardcore, points = 5) => ({ type, Achieved: achieved, Hardcore: hardcore, points });

test('a type is read whatever its case or separator, and unknown ones are dropped', () => {
  assert.equal(achievementType('Win-Condition'), 'win_condition');
  assert.equal(achievementType(' missable '), 'missable');
  assert.equal(achievementType('progression'), 'progression');
  assert.equal(achievementType('bonus'), '');
  assert.equal(achievementType(undefined), '');
});

test('points add up earned and total, ignoring rows without points', () => {
  const list = [row('', true, true, 10), row('', false, false, 25), { Achieved: true }];
  assert.deepEqual(pointsSummary(list), { earned: 10, total: 35 });
  assert.deepEqual(pointsSummary(null), { earned: 0, total: 0 });
});

test('every achievement earned in hardcore is mastered', () => {
  assert.equal(gameStatus([row('progression', true, true), row('', true, true)]), 'mastered');
});

test('every achievement earned with one in softcore is completed, not mastered', () => {
  assert.equal(gameStatus([row('progression', true, true), row('', true, false)]), 'completed');
});

test('completed and mastered win over beaten when everything is earned', () => {
  assert.equal(gameStatus([row('progression', true, true), row('win_condition', true, true)]), 'mastered');
  assert.equal(gameStatus([row('progression', true, true), row('win_condition', true, false)]), 'completed');
});

test('all progression and one win condition earned is beaten while others are missing', () => {
  const list = [row('progression', true, true), row('progression', true, false), row('win_condition', true, false), row('win_condition', false), row('', false)];
  assert.equal(gameStatus(list), 'beaten');
});

test('a missing progression achievement keeps the game from being beaten', () => {
  assert.equal(gameStatus([row('progression', true, true), row('progression', false), row('win_condition', true, true)]), '');
});

test('a set with win conditions needs one of them: progression alone is not beaten there', () => {
  assert.equal(gameStatus([row('progression', true, true), row('win_condition', false), row('', false)]), '');
});

test('a set without any win condition is beaten once every progression achievement is earned', () => {
  assert.equal(gameStatus([row('progression', true, true), row('progression', true, false), row('', false)]), 'beaten');
  assert.equal(gameStatus([row('progression', true, true), row('progression', false), row('', false)]), '');
});

test('a game with no progression or win condition types is never beaten', () => {
  assert.equal(gameStatus([row('', true, true), row('missable', false)]), '');
});

test('an empty list has no status', () => {
  assert.equal(gameStatus([]), '');
  assert.equal(gameStatus(undefined), '');
});
