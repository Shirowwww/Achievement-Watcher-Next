'use strict';

/*
  "Platinum requires: DLC included" on a game whose own achievement asks for the original list only
  (Rocket League's shape: 88 achievements, that one earned, two DLC ones left).
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { platinumNameOf } = require('../../app/util/platinumLike.js');
const { trophyTypeInScope } = require('../../app/util/platinumScope.js');
const { calculateTrophyStats, gradeBreakdown, listUnlockedByRarity, platinumEarnedAt, sumGradeBreakdowns } = require('../../app/util/trophyStats.js');

const OWN = 'Virtuoso';
const OWN_TIME = 500;
function rocketGame({ locked = ['DLC_1', 'DLC_2'], own = true } = {}) {
  const base = Array.from({ length: 57 }, (_, i) => ({ name: `BASE_${i}`, displayName: `Base ${i}`, description: 'Score a goal' }));
  const dlc = Array.from({ length: 30 }, (_, i) => ({ name: `DLC_${i}`, displayName: `Extra ${i}`, description: 'Win a match', category: i < 15 ? 'Set A' : 'Set B' }));
  const list = [...base, { name: OWN, displayName: OWN, description: 'Unlock All Original Achievements' }, ...dlc].map((entry, i) => {
    const earned = entry.name === OWN ? own : !locked.includes(entry.name);
    return { ...entry, Achieved: earned ? 1 : 0, UnlockTime: earned ? (entry.name === OWN ? OWN_TIME : 600 + i) : 0 };
  });
  return { appid: 'rocket', installed: true, achievement: { list, total: list.length, unlocked: list.filter((a) => a.Achieved).length } };
}

const typeIn = (scope) => (game, achievement) => trophyTypeInScope(platinumNameOf(game) === achievement.name ? 'P' : undefined, achievement, game.achievement.list, scope);
const statsIn = (scope, game, extra = {}) => calculateTrophyStats([game], { scope, trophyTypeOf: typeIn(scope), rarityOf: () => new Map([[OWN, 12]]), ...extra });

test('at 86 of 88, "DLC included" gives no platinum and grades the achievement by its rarity', () => {
  const game = rocketGame();
  assert.equal(game.achievement.total, 88);
  assert.equal(platinumNameOf(game), OWN);
  assert.equal(platinumEarnedAt(game, typeIn('all'), undefined, null, 'all'), null);
  const stats = statsIn('all', game);
  assert.deepEqual([stats.platinum, stats.gold, stats.bronze], [0, 0, 1]);
  assert.equal(gradeBreakdown(game, typeIn('all')), null);
  assert.equal(sumGradeBreakdowns([game], { trophyTypeOf: typeIn('all') }), null);
  assert.equal(listUnlockedByRarity([game], { trophyTypeOf: typeIn('all'), rarityOf: () => new Map([[OWN, 12]]) })[0].tier, 'bronze');
});

test('the default scope still gives the platinum with that achievement', () => {
  const game = rocketGame();
  assert.equal(platinumEarnedAt(game, typeIn('base')), OWN_TIME);
  assert.deepEqual([statsIn('base', game).platinum, statsIn('base', game).gold], [1, 1]);
  assert.equal(statsIn(undefined, game).platinum, 1);
  assert.deepEqual(gradeBreakdown(game, typeIn('base')).platinum, { earned: 1, total: 1 });
});

test('the whole list done, the achievement is the platinum again, dated by the last unlock', () => {
  const game = rocketGame({ locked: [] });
  assert.equal(platinumEarnedAt(game, typeIn('all'), undefined, null, 'all'), 600 + 87);
  assert.equal(statsIn('all', game).platinum, 1);
  assert.deepEqual(gradeBreakdown(game, typeIn('all')).platinum, { earned: 1, total: 1 });
});

test('a base game done without DLC is not enough, and a locked one keeps its trophy as the goal', () => {
  const game = rocketGame({ own: false, locked: ['DLC_1'] });
  assert.equal(platinumEarnedAt(game, typeIn('all'), undefined, null, 'all'), null);
  assert.deepEqual(gradeBreakdown(game, typeIn('all')).platinum, { earned: 0, total: 1 });
});

test('a removed achievement does not hold the platinum back', () => {
  const earned = { name: OWN, Achieved: 1 };
  assert.equal(trophyTypeInScope('P', earned, [earned, { name: 'OLD', removed: true, Achieved: 0 }], 'all'), 'P');
  assert.equal(trophyTypeInScope('P', earned, [earned, { name: 'DLC', Achieved: 0 }], 'all'), undefined);
  assert.equal(trophyTypeInScope('G', earned, [earned, { name: 'DLC', Achieved: 0 }], 'all'), 'G', 'other grades stay');
});

test('a console list keeps its own platinum in both scopes', () => {
  const list = [{ name: '0', type: 'P', Achieved: 1, UnlockTime: 40 }, { name: '1', type: 'B', Achieved: 1, UnlockTime: 30 }, { name: '2', type: 'B', category: 'DLC', Achieved: 0 }];
  const game = { appid: 'NPWR1', system: 'playstation', achievement: { list, total: 3, unlocked: 2 } };
  for (const scope of ['base', 'all']) {
    assert.equal(platinumEarnedAt(game, null, undefined, null, scope), 40);
    assert.equal(calculateTrophyStats([game], { scope }).platinum, 1);
  }
});

test('a solo platinum waits for the DLC too, and only for what is not left out', () => {
  const game = rocketGame();
  assert.equal(platinumEarnedAt(game, typeIn('all'), undefined, new Set([OWN, 'BASE_0']), 'all'), null, 'two DLC ones left');
  assert.notEqual(platinumEarnedAt(game, typeIn('all'), undefined, new Set([OWN, 'DLC_1', 'DLC_2']), 'all'), null);
});

test('the page, the stats and the tiles all pass through the scoped type', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'app.js'), 'utf8');
  assert.match(source, /platinumScope\.trophyTypeInScope\(ownTrophyType\(game, achievement\), achievement, game\.achievement\.list, platinumScopeSetting\(\)\)/);
  assert.equal((source.match(/\bownTrophyType\(/g) || []).length, 1, 'nothing on the page reads the unscoped type');
  for (const [call] of source.matchAll(/platinumEarnedAt\(.*?\) [!&:?]/g)) assert.match(call, /platinumScopeSetting\(\)/);
});
