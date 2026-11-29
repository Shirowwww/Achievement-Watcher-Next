'use strict';

/*
  Epic splits a game's achievements into a base set and DLC sets, and its platinum needs the base set
  only: Alan Wake 2 has 66 base achievements and 22 from its expansions. AW counted all 88, so a player
  with Epic's platinum never got AW's. The schema now asks Epic which set each achievement is in.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { makeTempDir } = require('../helpers/tempDir');

const epicOfficial = require('../../app/parser/epicOfficial.js');
const { platinumFilter } = require('../../app/util/platinumScope.js');

const row = (name, isBase) => ({ achievement: { name, unlockedDisplayName: name, unlockedDescription: `${name} text`, hidden: false, isBase, rarity: { percent: 10 } } });

function stubEpic(t, achievements) {
  const bodies = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    bodies.push(String((init && init.body) || ''));
    return {
      ok: true,
      status: 200,
      json: async () => ({ data: { Achievement: { productAchievementsRecordBySandbox: { productId: 'p1', sandboxId: 'sb', achievements } } } }),
    };
  });
  return bodies;
}

test('an achievement outside the base set is marked as DLC, the base ones are not', async (t) => {
  epicOfficial.setUserDataPath(makeTempDir('aw-epic-dlc-'));
  const bodies = stubEpic(t, [row('base1', true), row('base2', true), row('dlc1', false), row('old', undefined)]);

  const schema = await epicOfficial._internal.resolveSchema('sandbox-dlc', 'english');

  assert.match(bodies[0], /\bisBase\b/, 'the schema query asks Epic for the set');
  const byName = Object.fromEntries(schema.list.map((entry) => [entry.name, entry]));
  assert.equal(byName.dlc1.category, 'DLC');
  assert.equal(byName.dlc1.dlc, true);
  assert.equal(byName.base1.category, undefined);
  assert.equal(byName.old.category, undefined, 'no answer about the set means the base game');
});

test('the game data keeps the mark, so the platinum waits for the base game only', async (t) => {
  epicOfficial.setUserDataPath(makeTempDir('aw-epic-dlc-game-'));
  stubEpic(t, [row('base1', true), row('base2', true), row('dlc1', false), row('dlc2', false)]);

  const game = await epicOfficial.getGameData({ appid: 'sandbox-game', data: { namespace: 'sandbox-game', title: 'Alan Wake 2' } }, 'english');

  const inScope = platinumFilter(game.achievement.list);
  assert.ok(inScope, 'a game with DLC sets has a narrower platinum');
  assert.deepEqual(
    game.achievement.list.filter(inScope).map((entry) => entry.name),
    ['base1', 'base2']
  );
});
