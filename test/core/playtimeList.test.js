'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  playtimeEntryOf,
  buildPlaytimeList,
  playtimeTotals,
  sortPlaytimeList,
  filterPlaytimeList,
  nextPlaytimeSort,
} = require('../../app/util/playtimeList.js');

const counters = {
  10: { playtime: 3600, lastplayed: 1700000000 },
  20: { playtime: 120, lastplayed: 1750000000 },
  30: { playtime: 0, lastplayed: 1600000000 },
  40: { playtime: 86400, lastplayed: 0 },
  50: { playtime: 7200, lastplayed: 1720000000 },
};
const readPlaytime = (appid) => {
  if (appid === 99) throw new Error('unreadable counter');
  return counters[appid] || { playtime: 0, lastplayed: 0 };
};
const titleOf = (game) => game.displayName || game.name;

const games = [
  { appid: 10, name: 'Zelda', installed: true, achievement: { total: 10, unlocked: 2 } },
  { appid: 20, name: 'Pokémon Red', installed: false, achievement: { total: 0 } },
  { appid: 30, name: 'Never Played', installed: true, achievement: { total: 5, unlocked: 0 } },
  { appid: 40, name: 'achievement-less tool', installed: true },
  null,
  { appid: 99, name: 'Broken counter', installed: true },
  { appid: 50, name: 'alpha', displayName: 'Alpha Protocol', installed: true },
];
const options = { readPlaytime, titleOf };

// The tile's former loop, kept verbatim as the reference the list has to match.
function referenceTotal(list) {
  let seconds = 0;
  let played = 0;
  for (const game of list) {
    let playtime = 0;
    try {
      playtime = Number(readPlaytime(game.appid).playtime) || 0;
    } catch {
      playtime = 0;
    }
    if (playtime <= 0) continue;
    seconds += playtime;
    played += 1;
  }
  return { seconds, played };
}

test('the list holds one row per game with tracked time, achievement-less games included', () => {
  const list = buildPlaytimeList(games, options);
  assert.deepEqual(
    list.map((entry) => entry.appid),
    ['10', '20', '40', '50']
  );
  assert.deepEqual(list[3], { appid: '50', name: 'Alpha Protocol', seconds: 7200, lastPlayed: 1720000000 });
});

test('the list sums exactly to the tile total, over every scope the panel passes', () => {
  const scopes = [games.filter(Boolean), games.filter((game) => game && game.installed), games.filter((game) => game && game.appid === 30)];
  for (const scope of scopes) {
    assert.deepEqual(playtimeTotals(buildPlaytimeList(scope, options)), referenceTotal(scope));
  }
});

test('a game whose counter cannot be read or is null is skipped, not thrown', () => {
  assert.equal(playtimeEntryOf({ appid: 99 }, options), null);
  assert.equal(playtimeEntryOf(null, options), null);
  assert.deepEqual(playtimeTotals([]), { seconds: 0, played: 0 });
  assert.deepEqual(buildPlaytimeList(undefined, options), []);
});

test('sorting by playtime, name and last played, both ways', () => {
  const list = buildPlaytimeList(games, options);
  const ids = (sorted) => sorted.map((entry) => entry.appid);
  assert.deepEqual(ids(sortPlaytimeList(list, 'playtime', false)), ['40', '50', '10', '20']);
  assert.deepEqual(ids(sortPlaytimeList(list, 'playtime', true)), ['20', '10', '50', '40']);
  assert.deepEqual(ids(sortPlaytimeList(list, 'name', true)), ['40', '50', '20', '10']);
  assert.deepEqual(ids(sortPlaytimeList(list, 'name', false)), ['10', '20', '50', '40']);
  // No known last session (40) stays last whichever way the dates run.
  assert.deepEqual(ids(sortPlaytimeList(list, 'lastPlayed', false)), ['20', '50', '10', '40']);
  assert.deepEqual(ids(sortPlaytimeList(list, 'lastPlayed', true)), ['10', '50', '20', '40']);
  assert.deepEqual(ids(sortPlaytimeList(list, 'bogus')), ids(sortPlaytimeList(list, 'playtime')));
  assert.notEqual(sortPlaytimeList(list), list, 'sorting returns a new array');
});

test('the name filter ignores case and accents and keeps the order it was given', () => {
  const list = sortPlaytimeList(buildPlaytimeList(games, options), 'playtime');
  assert.deepEqual(
    filterPlaytimeList(list, '  POKEMON ').map((entry) => entry.appid),
    ['20']
  );
  assert.deepEqual(
    filterPlaytimeList(list, 'al').map((entry) => entry.appid),
    ['50']
  );
  assert.deepEqual(filterPlaytimeList(list, ''), list);
  assert.deepEqual(filterPlaytimeList(list, 'nothing like this'), []);
});

test('a header click flips the active column and starts a new one in its natural order', () => {
  assert.deepEqual(nextPlaytimeSort({ key: 'playtime', ascending: false }, 'playtime'), { key: 'playtime', ascending: true });
  assert.deepEqual(nextPlaytimeSort({ key: 'playtime', ascending: false }, 'name'), { key: 'name', ascending: true });
  assert.deepEqual(nextPlaytimeSort({ key: 'name', ascending: true }, 'lastPlayed'), { key: 'lastPlayed', ascending: false });
});
