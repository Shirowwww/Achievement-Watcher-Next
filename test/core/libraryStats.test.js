'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { calculateLibraryStats, calculateDetailedLibraryStats, sortGroups, isInstalled } = require('../../app/util/libraryStats.js');

const games = [
  { appid: 1, installed: true, achievement: { unlocked: 5, total: 10 } },
  { appid: 2, installed: false, achievement: { unlocked: 10, total: 10 } },
  { appid: 3, installed: '1', achievement: { unlocked: 0, total: 0 } },
  { appid: 4, installed: true },
];

test('library statistics include only games with an achievement set by default', () => {
  assert.deepEqual(calculateLibraryStats(games), {
    totalUnlocked: 15,
    completed: 1,
    total: 2,
    started: 2,
    average: 75,
  });
});

test('installed-only statistics match the visible installed library', () => {
  assert.deepEqual(calculateLibraryStats(games, { installedOnly: true }), {
    totalUnlocked: 5,
    completed: 0,
    total: 1,
    started: 1,
    average: 50,
  });
  assert.equal(isInstalled(games[0]), true);
  assert.equal(isInstalled(games[1]), false);
  assert.equal(isInstalled(games[2]), true);
});

test('achievement-less games never affect completed, unlocked, total or average stats', () => {
  const baseline = calculateLibraryStats(games.slice(0, 2));
  const withAchievementlessGames = calculateLibraryStats([
    ...games.slice(0, 2),
    { appid: 391540, name: 'UNDERTALE', installed: true, achievement: { unlocked: 0, total: 0, list: [] } },
    { appid: 'manual-local', manual: true, installed: true, achievement: { unlocked: 0, total: 0, list: [] } },
  ]);
  assert.deepEqual(withAchievementlessGames, baseline);
});

test('counting every game widens the game count only, within the installed-only scope', () => {
  const library = [
    ...games,
    { appid: 220, name: 'Half-Life 2', source: 'Steam', installed: false, playtime: 7200, achievement: { unlocked: 0, total: 0, list: [] } },
    { appid: 'manual-local', manual: true, installed: true },
    null,
  ];
  const tracked = calculateLibraryStats(library);
  const all = calculateLibraryStats(library, { countAllGames: true });
  assert.equal(tracked.total, 2);
  assert.equal(all.total, 6, 'every game in scope, with or without achievements');
  assert.deepEqual({ ...all, total: tracked.total }, tracked, 'unlocked, completed, started and average are unchanged');

  const installed = calculateLibraryStats(library, { installedOnly: true, countAllGames: true });
  assert.equal(installed.total, 4, 'the installed-only filter still applies');
  assert.equal(installed.completed, 0);
  assert.equal(installed.average, 50);
});

test('counting every game is off by default and an empty library still counts zero', () => {
  assert.equal(calculateLibraryStats([{ appid: 7, installed: true }]).total, 0);
  assert.equal(calculateLibraryStats([], { countAllGames: true }).total, 0);
  assert.equal(calculateLibraryStats(null, { countAllGames: true }).total, 0);
});

test('empty and invalid libraries produce a stable zero summary', () => {
  const empty = { totalUnlocked: 0, completed: 0, total: 0, started: 0, average: 0 };
  assert.deepEqual(calculateLibraryStats([]), empty);
  assert.deepEqual(calculateLibraryStats(null, { installedOnly: true }), empty);
});

const detailedGames = [
  { appid: 1, source: 'Steam', installed: true, playtime: 3600, achievement: { unlocked: 5, total: 10 } },
  { appid: 2, source: 'Steam', installed: false, achievement: { unlocked: 10, total: 10 } },
  { appid: 3, source: 'GOG Galaxy', installed: true, playtime: 1800, achievement: { unlocked: 0, total: 4 } },
  { appid: 4, source: 'Steam', installed: true, achievement: { unlocked: 0, total: 0 } },
  { appid: 5, source: 'Xenia Emulator', installed: true, achievement: { unlocked: 12, total: 12 } },
];

test('the detailed breakdown splits the library into perfect, started and untouched games', () => {
  const stats = calculateDetailedLibraryStats(detailedGames);
  assert.deepEqual(stats.library, { total: 5, tracked: 4, untracked: 1, installed: 4 });
  assert.deepEqual(stats.games, { perfect: 2, inProgress: 1, notStarted: 1 });
  assert.deepEqual(stats.achievements, { unlocked: 27, total: 36, locked: 9 });
  assert.equal(Math.round(stats.completion.overall), 75);
  assert.equal(stats.completion.average, 62);
});

test('overall completion weighs achievements, the header average weighs games', () => {
  // One 1/100 game next to one 1/1 game: half of all games are complete, 2% of all achievements are.
  const stats = calculateDetailedLibraryStats([
    { appid: 1, achievement: { unlocked: 1, total: 100 } },
    { appid: 2, achievement: { unlocked: 1, total: 1 } },
  ]);
  assert.equal(Math.round(stats.completion.overall), 2);
  assert.equal(stats.completion.average, 50);
});

test('the platform breakdown uses the caller classification and is ordered by size', () => {
  const stats = calculateDetailedLibraryStats(detailedGames, {
    groupOf: (game) => ({ key: game.source === 'Xenia Emulator' ? 'xbox' : game.source.toLowerCase(), label: game.source }),
  });
  assert.deepEqual(
    stats.groups.map((group) => [group.key, group.games, group.unlocked, group.total, group.perfect]),
    [
      ['steam', 2, 15, 20, 1],
      ['xbox', 1, 12, 12, 1],
      ['gog galaxy', 1, 0, 4, 0],
    ]
  );
  assert.equal(Math.round(stats.groups[0].completion), 75);
});

test('an untracked game keeps its playtime but never enters an achievement denominator', () => {
  const stats = calculateDetailedLibraryStats(detailedGames);
  assert.deepEqual(stats.playtime, { seconds: 5400, games: 2 });
  assert.equal(stats.library.tracked, 4);
});

test('installed-only narrows every section, not just the counts', () => {
  const stats = calculateDetailedLibraryStats(detailedGames, { installedOnly: true });
  assert.equal(stats.library.total, 4);
  assert.deepEqual(stats.games, { perfect: 1, inProgress: 1, notStarted: 1 });
  assert.deepEqual(stats.achievements, { unlocked: 17, total: 26, locked: 9 });
});

test('an empty library reports zeroes instead of dividing by nothing', () => {
  const stats = calculateDetailedLibraryStats([]);
  assert.equal(stats.completion.overall, 0);
  assert.equal(stats.completion.average, 0);
  assert.deepEqual(stats.groups, []);
});

const bySource = (game) => ({ key: game.source.toLowerCase(), label: game.source });

test('each platform row counts its perfect, in progress and not started games', () => {
  const stats = calculateDetailedLibraryStats(detailedGames, { groupOf: bySource });
  const steam = stats.groups.find((group) => group.key === 'steam');
  assert.deepEqual([steam.perfect, steam.inProgress, steam.notStarted], [1, 1, 0]);
  const gog = stats.groups.find((group) => group.key === 'gog galaxy');
  assert.deepEqual([gog.perfect, gog.inProgress, gog.notStarted], [0, 0, 1]);
});

test('a platform filter narrows every figure but keeps every platform on offer', () => {
  const stats = calculateDetailedLibraryStats(detailedGames, { groupOf: bySource, platform: 'steam' });
  assert.deepEqual(stats.library, { total: 3, tracked: 2, untracked: 1, installed: 2 });
  assert.deepEqual(stats.games, { perfect: 1, inProgress: 1, notStarted: 0 });
  assert.deepEqual(stats.achievements, { unlocked: 15, total: 20, locked: 5 });
  assert.deepEqual(stats.groups.map((group) => group.key), ['steam']);
  assert.deepEqual(stats.platforms.map((p) => p.key), ['gog galaxy', 'steam', 'xenia emulator']);

  const none = calculateDetailedLibraryStats(detailedGames, { groupOf: bySource, platform: 'nothing-like-this' });
  assert.equal(none.library.tracked, 0);
  assert.equal(none.completion.overall, 0);
  assert.equal(none.platforms.length, 3);
});

test('the platform table sorts by any column, both ways, with the name breaking ties', () => {
  const { groups } = calculateDetailedLibraryStats(detailedGames, { groupOf: bySource });
  assert.deepEqual(sortGroups(groups, 'label', true).map((g) => g.key), ['gog galaxy', 'steam', 'xenia emulator']);
  assert.deepEqual(sortGroups(groups, 'completion', false).map((g) => g.key), ['xenia emulator', 'steam', 'gog galaxy']);
  assert.deepEqual(sortGroups(groups, 'games', true).map((g) => g.key), ['gog galaxy', 'xenia emulator', 'steam']);
  assert.deepEqual(sortGroups(groups, 'nonsense').map((g) => g.key), sortGroups(groups, 'games').map((g) => g.key));
  assert.deepEqual(sortGroups(null), []);
});
