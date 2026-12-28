'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { MAX_LEVEL, pointsForUnlock, pointsForPopup, levelFor, rankFor } = require('../../app/util/profileLevel.js');
const { createProfileLevelStore } = require('../../app/electron/profileLevelStore.js');
const { calculateTrophyStats, gamePoints } = require('../../app/util/trophyStats.js');

const game = (appid, list, extra = {}) => ({
  appid,
  achievement: { total: list.length, unlocked: list.filter((a) => a.Achieved).length, list },
  ...extra,
});
const ach = (name, Achieved, extra = {}) => ({ name, Achieved, UnlockTime: Achieved ? 1700000000 : 0, ...extra });

test('a rarer unlock is worth more, and an unknown rate counts as a common one', () => {
  assert.deepEqual([5, 12, 20, 60, null].map((percent) => pointsForUnlock(null, percent)), [90, 30, 30, 15, 15]);
});

test('under 5% the points climb with the rarity, never as far as a platinum', () => {
  assert.deepEqual([4.9, 3, 2, 1, 0.5, 0.3, 0].map((percent) => pointsForUnlock(null, percent)), [91, 116, 142, 201, 285, 285, 285]);
  assert.equal(pointsForUnlock(null, '1.0'), 201, 'Steam sends its rates as text');
});

test("a PlayStation trophy's own grade wins over its unlock rate", () => {
  assert.equal(pointsForUnlock('bronze', 1), 15);
  assert.equal(pointsForUnlock('gold', 80), 90);
});

test('levels follow the PlayStation scale, band after band', () => {
  assert.deepEqual(levelFor(0), { level: 1, progress: 0, missing: 60 });
  assert.deepEqual(levelFor(90), { level: 2, progress: 0.5, missing: 30 });
  assert.equal(levelFor(99 * 60 - 1).level, 99);
  assert.deepEqual(levelFor(99 * 60), { level: 100, progress: 0, missing: 90 });
  assert.deepEqual(levelFor(99 * 60 + 100 * 90), { level: 200, progress: 0, missing: 450 });
});

test('the rank climbs from Bronze IV to Diamond I, each step longer than the last', () => {
  const name = (points) => `${rankFor(points).tier} ${rankFor(points).division}`;
  assert.deepEqual([0, 2499, 2500, 22500, 40000, 160000, 360000, 640000].map(name), ['bronze IV', 'bronze IV', 'bronze III', 'bronze I', 'silver IV', 'gold IV', 'platinum IV', 'diamond IV']);
  assert.deepEqual(rankFor(6250), { tier: 'bronze', division: 'III', progress: 0.5, missing: 3750, next: { tier: 'bronze', division: 'II' } });
  assert.deepEqual(rankFor(1e9), { tier: 'diamond', division: 'I', progress: 1, missing: 0, next: null });
  assert.equal(name(NaN), 'bronze IV');
});

test('the level stops at the top instead of running past it', () => {
  assert.deepEqual(levelFor(1e9), { level: MAX_LEVEL, progress: 1, missing: 0 });
  assert.equal(levelFor(NaN).level, 1);
});

test('the library adds up its unlocks and its platinums, a platinum trophy only once', () => {
  const steam = game(1, [ach('a', 1), ach('b', 1)]);
  const console_ = game(2, [ach('p', 1, { type: 'P' }), ach('s', 1, { type: 'S' }), ach('b', 0, { type: 'B', category: 'dlc' })]);
  const rarityOf = ({ appid }) => (appid === 1 ? new Map([['a', 2], ['b', 60]]) : null);
  assert.equal(calculateTrophyStats([steam], { rarityOf }).points, 142 + 15 + 300);
  assert.equal(calculateTrophyStats([console_], { rarityOf }).points, 30 + 300);
});

test('the points of each game add up to the profile total, whatever its platinum waits for', () => {
  const solo = game(3, [ach('a', 1), ach('b', 1), ach('online', 0), ach('versus', 1)]);
  const games = [
    game(1, [ach('a', 1), ach('b', 0)]),
    game(2, [ach('p', 1, { type: 'P' }), ach('s', 1, { type: 'S' }), ach('b', 0, { type: 'B', category: 'dlc' })]),
    solo,
    game(4, [ach('base', 1), ach('extra', 0, { category: 'dlc' })]),
    game(5, [ach('a', 0)]),
  ];
  const options = {
    rarityOf: ({ appid }) => (appid === 1 ? new Map([['a', 2], ['b', 12]]) : null),
    asideOf: (entry) => (entry === solo ? new Set(['online', 'versus']) : null),
  };
  const each = games.map((entry) => gamePoints(entry, options));
  assert.deepEqual(each, [
    { earned: 142, total: 142 + 30 + 300 },
    { earned: 30 + 300, total: 30 + 15 + 300 },
    { earned: 45 + 300, total: 45 + 300 },
    { earned: 15 + 300, total: 30 + 300 },
    { earned: 0, total: 15 + 300 },
  ]);
  for (const scope of ['base', 'all']) {
    const sum = games.reduce((points, entry) => points + gamePoints(entry, { ...options, scope }).earned, 0);
    assert.equal(sum, calculateTrophyStats(games, { ...options, scope }).points, scope);
  }
  assert.deepEqual(gamePoints(null), { earned: 0, total: 0 });
});

test('the display thresholds never change the points', () => {
  const games = [game(1, [ach('a', 1), ach('b', 0)])];
  const rarityOf = () => new Map([['a', 12]]);
  const rare = calculateTrophyStats(games, { rarityOf, mode: 'rare' }).points;
  const trophy = calculateTrophyStats(games, { rarityOf, mode: 'trophy', thresholds: { goldBelow: 40, silverBelow: 80 } }).points;
  assert.deepEqual([rare, trophy], [30, 30]);
});

test('a popup brings the points of its unlock, and none for progress or playtime', () => {
  assert.equal(pointsForPopup({ notificationType: 'achievement', unlockRate: 3 }), 116);
  assert.equal(pointsForPopup({ unlockRate: null, rarityPercent: '' }), 15);
  assert.equal(pointsForPopup({ trophyGrade: 'silver', unlockRate: 1 }), 30);
  assert.equal(pointsForPopup({ notificationType: 'platinum' }), 300);
  assert.equal(pointsForPopup({ notificationType: 'progress', unlockRate: 3 }), 0);
  assert.equal(pointsForPopup({ notificationType: 'playtime' }), 0);
});

test('popups say no level until the library was counted, then add their points to it', (t) => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-level-'));
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));
  const store = createProfileLevelStore({ userData });
  store.gain(90);
  assert.equal(store.level(), null);
  assert.equal(store.rank(), null);
  store.set(50);
  store.gain(15);
  assert.equal(store.level(), 2);
  assert.equal(createProfileLevelStore({ userData }).level(), 2, 'kept for the next start');
  store.set(50);
  assert.equal(store.level(), 1, "the library's own count wins");
  store.set('999999');
  store.set(NaN);
  assert.equal(store.level(), 1);
  store.set(null);
  store.gain(90);
  assert.equal(store.level(), null, 'turned off: the popups say no level');
  assert.equal(createProfileLevelStore({ userData }).level(), null, 'and still none at the next start');
});
