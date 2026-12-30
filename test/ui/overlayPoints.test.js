'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { attachPoints } = require('../../app/electron/overlayPoints.js');
const { gamePoints } = require('../../app/util/trophyStats.js');

const gameOf = () => ({
  appid: '400',
  achievement: {
    total: 3,
    list: [
      { name: 'RARE', displayName: 'Rare', description: 'Hard', Achieved: true, rarityPercent: 5 },
      { name: 'EASY', displayName: 'Easy', description: 'Easy', Achieved: true, rarityPercent: 60 },
      { name: 'ALL', displayName: 'Completionist', description: 'Unlock all achievements', Achieved: false, rarityPercent: 1 },
    ],
  },
});
const config = (showLevel) => ({ achievement: { showLevel, lang: 'english' } });

test('each row carries what it brings to the level, the platinum what the whole one is worth', (t) => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-overlay-points-'));
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));
  const game = gameOf();
  attachPoints(game, { config: config(true), userData });
  assert.deepEqual(game.achievement.list.map((a) => a.levelPoints), [90, 15, 300]);

  const total = gamePoints(game, {
    rarityOf: () => new Map(game.achievement.list.map((a) => [a.name, a.rarityPercent])),
    trophyTypeOf: (_game, a) => (a.name === 'ALL' ? 'P' : undefined),
  }).total;
  assert.equal(game.achievement.list.reduce((sum, a) => sum + a.levelPoints, 0), total, 'the rows add up to the total of the game page');
  assert.deepEqual(game.levelTotal, { earned: 105, total: 405 }, 'the header counts what is unlocked out of it all');
});

test('an easy platinum is one here too, as on the game page, whose list has no rates', () => {
  const game = gameOf();
  game.achievement.list[2].rarityPercent = 55;
  attachPoints(game, { config: config(true), userData: os.tmpdir() });
  assert.equal(game.achievement.list[2].levelPoints, 300);
});

test('no points while the level is off', () => {
  const game = gameOf();
  attachPoints(game, { config: config(false), userData: os.tmpdir() });
  assert.ok(game.achievement.list.every((a) => a.levelPoints === undefined));
  assert.equal(game.levelTotal, undefined);
});

test('what a solo platinum leaves out is not in the total until it is earned, and the rest done brings the platinum', () => {
  const game = gameOf();
  game.achievement.list[2] = { name: 'ONLINE', displayName: 'Online', description: 'Win a match', Achieved: false, rarityPercent: 60, soloAside: true };
  attachPoints(game, { config: config(true), userData: os.tmpdir() });
  assert.deepEqual(game.levelTotal, { earned: 405, total: 405 });
});
