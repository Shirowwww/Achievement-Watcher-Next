'use strict';

// The overlay and the game page share these two helpers, so both lists filter and order alike.

const { test } = require('node:test');
const assert = require('node:assert/strict');

const ui = require('../../app/util/overlayUi.js');

const names = (list) => list.map((a) => a.name);

const fixture = [
  { name: 'done-common', displayName: 'Beta', Achieved: true, UnlockTime: 300, rarityPercent: 80 },
  { name: 'done-rare', displayName: 'alpha', Achieved: true, UnlockTime: 100, rarityPercent: 2 },
  { name: 'counter', displayName: 'Gamma', Achieved: false, MaxProgress: 10, CurProgress: 4, rarityPercent: 30 },
  { name: 'counter-zero', displayName: 'Delta', Achieved: false, MaxProgress: 5, CurProgress: 0 },
  { name: 'flag-only', displayName: 'Epsilon', Achieved: false, MaxProgress: 1, CurProgress: 1, rarityPercent: 50 },
  { name: 'plain', displayName: 'Zeta', Achieved: false },
];

test('the filters keep unlocked, locked or locked rows with a real counter', () => {
  assert.deepEqual(names(fixture.filter((a) => ui.matchesFilter(a, 'all'))), names(fixture));
  assert.deepEqual(names(fixture.filter((a) => ui.matchesFilter(a, 'unlocked'))), ['done-common', 'done-rare']);
  assert.deepEqual(names(fixture.filter((a) => ui.matchesFilter(a, 'locked'))), ['counter', 'counter-zero', 'flag-only', 'plain']);
  // A max of 1 is the locked state, not a counter; an unlocked row with a counter is done, not in progress.
  assert.deepEqual(names(fixture.filter((a) => ui.matchesFilter(a, 'progress'))), ['counter', 'counter-zero']);
  assert.equal(ui.matchesFilter({ Achieved: true, MaxProgress: 10, CurProgress: 10 }, 'progress'), false);
});

test('an unknown filter or a missing row never empties the list', () => {
  assert.equal(ui.matchesFilter({ Achieved: false }, 'bogus'), true);
  assert.equal(ui.matchesFilter(undefined, 'locked'), true);
  assert.equal(ui.matchesFilter(null, 'unlocked'), false);
  assert.deepEqual(ui.ACHIEVEMENT_FILTERS, ['all', 'unlocked', 'locked', 'progress']);
});

test('name sort ignores case in both directions', () => {
  const title = (a) => a.displayName;
  assert.deepEqual(names(ui.sortAchievements(fixture, { achievement: 1 }, title)), ['done-rare', 'done-common', 'counter-zero', 'flag-only', 'counter', 'plain']);
  assert.deepEqual(names(ui.sortAchievements(fixture, { achievement: -1 }, title)), ['plain', 'counter', 'flag-only', 'counter-zero', 'done-common', 'done-rare']);
});

test('rows without rarity go last whatever the direction', () => {
  assert.deepEqual(names(ui.sortAchievements(fixture, { rarity: 1 })), ['done-rare', 'counter', 'flag-only', 'done-common', 'counter-zero', 'plain']);
  assert.deepEqual(names(ui.sortAchievements(fixture, { rarity: -1 })), ['done-common', 'flag-only', 'counter', 'done-rare', 'counter-zero', 'plain']);
});

test('rows without rarity sort by their own trophy grade, after the rated ones', () => {
  const rows = [
    { name: 'bronze', type: 'bronze' },
    { name: 'none' },
    { name: 'gold', type: 'G' },
    { name: 'rated', type: 'bronze', rarityPercent: 80 },
    { name: 'silver', type: 'S' },
    { name: 'platinum', type: 'platinum' },
  ];
  assert.deepEqual(names(ui.sortAchievements(rows, { rarity: 1 })), ['rated', 'platinum', 'gold', 'silver', 'bronze', 'none']);
  assert.deepEqual(names(ui.sortAchievements(rows, { rarity: -1 })), ['rated', 'none', 'bronze', 'silver', 'gold', 'platinum']);
});

test('date sort reads unlocked rows only and leaves the undated last', () => {
  assert.deepEqual(names(ui.sortAchievements(fixture, { time: -1 })).slice(0, 2), ['done-common', 'done-rare']);
  assert.deepEqual(names(ui.sortAchievements(fixture, { time: 1 })).slice(0, 2), ['done-rare', 'done-common']);
  // An unreadable date (the page reads it from an attribute) counts as none.
  const rows = [{ name: 'bad', Achieved: true, UnlockTime: 'undefined' }, { name: 'ok', Achieved: true, UnlockTime: '50' }];
  assert.deepEqual(names(ui.sortAchievements(rows, { time: 1 })), ['ok', 'bad']);
  assert.deepEqual(names(ui.sortAchievements(rows, { time: -1 })), ['ok', 'bad']);
});

test('pinned rows lead every sort and keep their order among themselves', () => {
  const pinned = new Set(['plain', 'counter-zero']);
  const isPinned = (a) => pinned.has(a.name);
  assert.deepEqual(names(ui.sortAchievements(fixture, { rarity: 1 }, undefined, isPinned)).slice(0, 3), ['counter-zero', 'plain', 'done-rare']);
  assert.deepEqual(names(ui.sortAchievements(fixture, { achievement: -1 }, (a) => a.displayName, isPinned)).slice(0, 3), ['plain', 'counter-zero', 'counter']);
});

test('compareAchievements is the sort without pins, and an empty state keeps the order', () => {
  const [a, b] = fixture;
  assert.equal(ui.compareAchievements(a, b, {}), 0);
  assert.equal(ui.compareAchievements(a, b, null), 0);
  assert.ok(ui.compareAchievements(a, b, { rarity: 1 }) > 0);
  assert.ok(ui.compareAchievements(a, b, { rarity: -1 }) < 0);
  assert.ok(ui.compareAchievements(b, a, { achievement: 1 }) < 0, 'default title reads displayName');
  assert.deepEqual(names(ui.sortAchievements(fixture, {})), names(fixture));
});

// The game page's one-list mode orders unlocked and locked rows together with this comparator.
const pageRows = [
  { name: 'done-common', group: -1, index: 0, Achieved: true, UnlockTime: 300, rarityPercent: 80, displayName: 'Beta' },
  { name: 'locked-rare', group: -1, index: 1, Achieved: false, rarityPercent: 1, displayName: 'Omega' },
  { name: 'done-rare', group: -1, index: 2, Achieved: true, UnlockTime: 100, rarityPercent: 5, displayName: 'alpha' },
  { name: 'locked-common', group: -1, index: 3, Achieved: false, rarityPercent: 60, displayName: 'Delta' },
  { name: 'pinned', group: -1, index: 4, Achieved: false, rarityPercent: 90, pinned: true, displayName: 'Pinned' },
  { name: 'removed-rare', group: -1, index: 5, Achieved: true, rarityPercent: 0.1, removed: true, displayName: 'Gone' },
];
const pageOrder = (rows, state) => names(rows.slice().sort((a, b) => ui.comparePageRows(a, b, state)));

test('one list mixes unlocked and locked rows by rarity, pins first and removed rows last', () => {
  assert.deepEqual(pageOrder(pageRows, { rarity: 1 }), ['pinned', 'locked-rare', 'done-rare', 'locked-common', 'done-common', 'removed-rare']);
  assert.deepEqual(pageOrder(pageRows, { rarity: -1 }), ['pinned', 'done-common', 'locked-common', 'done-rare', 'locked-rare', 'removed-rare']);
});

test('one list by name or date, and the list order without a sort', () => {
  assert.deepEqual(pageOrder(pageRows, { achievement: 1 }), ['pinned', 'done-rare', 'done-common', 'locked-common', 'locked-rare', 'removed-rare']);
  // Locked rows have no date and go after every unlocked one, in list order.
  assert.deepEqual(pageOrder(pageRows, { time: -1 }), ['pinned', 'done-common', 'done-rare', 'locked-rare', 'locked-common', 'removed-rare']);
  assert.deepEqual(pageOrder(pageRows, {}), ['pinned', 'done-common', 'locked-rare', 'done-rare', 'locked-common', 'removed-rare']);
});

test('one list keeps each DLC group whole, both states sorted inside it', () => {
  const rows = [
    { name: 'dlc-done', group: 1, index: 0, Achieved: true, rarityPercent: 2 },
    { name: 'base-locked', group: 0, index: 1, Achieved: false, rarityPercent: 50 },
    { name: 'dlc-locked', group: 1, index: 2, Achieved: false, rarityPercent: 1 },
    { name: 'base-done', group: 0, index: 3, Achieved: true, rarityPercent: 10 },
  ];
  assert.deepEqual(pageOrder(rows, { rarity: 1 }), ['base-done', 'base-locked', 'dlc-locked', 'dlc-done']);
});

test('a platinum still to earn leads the page sorted by rarity, both ways, until it is earned', () => {
  const row = (name, index, extra) => ({ name, index, group: -1, ...extra });
  const rows = (platinum) => [row('common', 0, { rarityPercent: 80 }), row('rare', 1, { rarityPercent: 2 }), row('platinum', -1, platinum)];
  const order = (platinum, rarity) => names(rows(platinum).sort((a, b) => ui.comparePageRows(a, b, { rarity })));
  for (const platinum of [{ platinumToEarn: true }, { platinumToEarn: true, rarityPercent: 40 }]) {
    assert.deepEqual(order(platinum, 1), ['platinum', 'rare', 'common']);
    assert.deepEqual(order(platinum, -1), ['platinum', 'common', 'rare']);
  }
  assert.deepEqual(order({ Achieved: true, rarityPercent: 40 }, 1), ['rare', 'platinum', 'common']);
});
