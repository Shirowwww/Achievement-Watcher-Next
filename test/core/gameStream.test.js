'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { createGameStream, unpack } = require('../../app/util/gameStream.js');

function recorded(options) {
  const groups = [];
  const stream = createGameStream(({ packed, progress }) => groups.push({ games: packed ? unpack(packed) : [], bytes: packed ? packed.length : 0, progress }), options);
  return { groups, stream };
}
const ids = (group) => group.games.map((game) => game.appid);

test('the first game leaves at once and the others wait for their group', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { groups, stream } = recorded({ intervalMs: 60000 });

  for (const appid of ['a', 'b', 'c']) stream.onGame({ appid });
  assert.deepEqual(groups.map(ids), [['a']]);

  t.mock.timers.tick(60000);
  assert.deepEqual(groups.map(ids), [['a'], ['b', 'c']]);
});

test('a scan of many games sends few messages, and the end sends what is left, in order', () => {
  const { groups, stream } = recorded({ intervalMs: 60000 });

  for (let index = 0; index < 500; index += 1) {
    stream.onGame({ appid: String(index) });
    stream.onProgress(index / 5, 500);
  }
  stream.close();

  assert.equal(groups.length, 2);
  assert.deepEqual(groups.flatMap(ids), Array.from({ length: 500 }, (_, index) => String(index)));
  assert.deepEqual(groups.at(-1).progress, { percent: 99.8, total: 500 });
});

test('a group is far smaller than its games, and they come out unchanged', () => {
  const { groups, stream } = recorded({ intervalMs: 60000 });
  const list = Array.from({ length: 80 }, (_, index) => ({ name: `ACH_${index}`, displayName: 'Été à 東京', Achieved: index % 2 === 0, UnlockTime: undefined, icon: 'https://cdn.example/steam/apps/1/icon.jpg' }));
  const games = Array.from({ length: 20 }, (_, index) => ({ appid: String(index), achievement: { list } }));

  for (const game of games) stream.onGame(game);
  stream.close();

  assert.deepEqual(groups.flatMap((group) => group.games), games);
  const sent = groups.reduce((total, group) => total + group.bytes, 0);
  assert.ok(sent * 5 < JSON.stringify(games).length, `${sent} bytes sent`);
});

test('the opening report leaves before any game, and nothing is sent for nothing', () => {
  const { groups, stream } = recorded({ intervalMs: 60000 });

  stream.onProgress(0, 1600);
  stream.close();

  assert.deepEqual(groups, [{ games: [], bytes: 0, progress: { percent: 0, total: 1600 } }]);
});
