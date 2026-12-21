'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { crc32 } = require('crc');
const {
  buildSchemaIndex,
  findSchemaAchievement,
  buildPreviousAchievementIndex,
  seedPreviewNames,
  requiredCount,
  requiredUnlockedCount,
  freshRequiredUnlocks,
  platinumLastOrder,
  newUnknownUnlocks,
} = require('../util/achievementIndex.js');

// A DLC unlock the cached list lacks makes the Watchdog re-check that list; one already in the
// baseline does not, or every save write of that game would wait on Steam.
test('only an unlock the schema lacks and the baseline never recorded counts as new and unknown', () => {
  const index = buildSchemaIndex([{ name: 'Base' }]);
  const previous = buildPreviousAchievementIndex([{ name: 'OldUnknown', Achieved: true }, { name: 'Pending', Achieved: false }]);
  const read = [
    { name: 'base', Achieved: true },
    { name: 'DLC_1', Achieved: true },
    { name: 'OldUnknown', Achieved: true },
    { name: 'Pending', Achieved: true },
    { name: 'Locked', Achieved: false },
  ];

  assert.deepEqual(
    newUnknownUnlocks(read, index, previous).map((a) => a.name),
    ['DLC_1', 'Pending']
  );
  assert.deepEqual(newUnknownUnlocks(null, index, previous), []);
});

// On PlayStation the platinum pops after the trophy that earns it (#215): a game's own "every
// achievement" one written in the same save as the last regular unlock pops after it, whatever the
// save's order.
test('platinum last order moves the platinum after the other unlocks of the read', () => {
  const index = buildSchemaIndex([{ name: 'Alpha' }, { name: 'AllDone' }, { name: 'Beta' }]);
  const read = [{ name: 'alpha' }, { name: 'ALLDONE' }, { name: 'beta' }];

  assert.deepEqual(platinumLastOrder(read, index, ['AllDone']), [0, 2, 1]);
  assert.deepEqual(platinumLastOrder(read, index, [null, '']), [0, 1, 2], 'no platinum keeps the save order');
});

test('schema index keeps the first case-insensitive name match, like Array.find', () => {
  const first = { name: 'Achievement_One' };
  const later = { name: 'ACHIEVEMENT_ONE' };
  const index = buildSchemaIndex([first, later], { includeCrc: true });

  assert.strictEqual(findSchemaAchievement(index, { name: 'ACHIEVEMENT_ONE' }), first);
});

test('schema index resolves CRC records without changing their first-match order', () => {
  const first = { name: 'Alpha' };
  const later = { name: 'Beta' };
  const index = buildSchemaIndex([first, later], { includeCrc: true });
  const crc = `${crc32('Alpha').toString(16)}:${crc32('Beta').toString(16)}`;

  assert.strictEqual(findSchemaAchievement(index, { crc }), first);
});

test('schema index skips the unused CRC table on normal save formats', () => {
  const index = buildSchemaIndex([{ name: 'Alpha' }]);

  assert.equal(index.crcEntries.length, 0);
});

test('previous-state index keeps the first duplicate unless a later one is unlocked', () => {
  const first = { name: 'A', Achieved: 0 };
  const later = { name: 'A', Achieved: 1 };
  const last = { name: 'a', Achieved: 1 };
  const index = buildPreviousAchievementIndex([first, later, last, { name: 'B', Achieved: 1 }]);

  assert.strictEqual(index.get('A'), later);
});

// TF2 archived four Replay achievements in October 2026: 100% must not wait for them.
test('100% leaves out archived achievements unless they were earned', () => {
  const schema = [{ name: 'A' }, { name: 'B' }, { name: 'OLD', archived: true }];
  const index = buildSchemaIndex(schema);

  assert.equal(requiredCount(schema), 2);
  assert.equal(requiredUnlockedCount([{ name: 'a', Achieved: 1 }, { name: 'B', Achieved: 1 }], index), 2);
  assert.equal(requiredUnlockedCount([{ name: 'A', Achieved: 1 }, { name: 'OLD', Achieved: 1 }], index), 1);
  // A save entry the schema does not know still counts, as it always did.
  assert.equal(requiredUnlockedCount([{ name: 'UNKNOWN', Achieved: 1 }, { name: 'B', Achieved: 0 }], index), 1);
  assert.equal(requiredCount(null), 0);
});

// Digimon Story Time Stranger kept six achievements Steam had removed: 100% must not wait for them.
test('100% leaves out achievements Steam removed, earned or not', () => {
  const schema = [{ name: 'A' }, { name: 'DLC_01', removed: true }];
  const index = buildSchemaIndex(schema);
  assert.equal(requiredCount(schema), 1);
  assert.equal(requiredUnlockedCount([{ name: 'A', Achieved: 1 }, { name: 'DLC_01', Achieved: 1 }], index), 1);
});

// The base-game platinum: the popup fires once the base game is done, the DLC left for later.
test('a platinum scope counts only what it waits for', () => {
  const schema = [{ name: 'A' }, { name: 'B' }, { name: 'DLC', category: 'Episode 1' }];
  const index = buildSchemaIndex(schema);
  const inScope = (achievement) => !achievement.category;
  assert.equal(requiredCount(schema, inScope), 2);
  assert.equal(requiredUnlockedCount([{ name: 'A', Achieved: 1 }, { name: 'B', Achieved: 1 }], index, inScope), 2);
  assert.equal(requiredUnlockedCount([{ name: 'A', Achieved: 1 }, { name: 'DLC', Achieved: 1 }], index, inScope), 1);
  // A save entry the schema does not know may be DLC: it no longer counts once the scope narrows.
  assert.equal(requiredUnlockedCount([{ name: 'UNKNOWN', Achieved: 1 }], index, inScope), 0);
});

// SmartSteamEmu's stats.bin names nothing: its records are keyed by crc32, and their parsed name is
// the record index. The latest unlocks of a first observation must be named as the schema names them.
test('seed preview names the latest unlocks by their schema name, CRC records included', () => {
  const index = buildSchemaIndex([{ name: 'Alpha' }, { name: 'Beta' }, { name: 'Gamma' }], { includeCrc: true });
  const unlocked = [
    { name: '0', crc: crc32('Alpha').toString(16).padStart(8, '0'), UnlockTime: 10 },
    { name: '1', crc: crc32('Beta').toString(16).padStart(8, '0'), UnlockTime: 30 },
    { name: 'gamma', UnlockTime: 20 },
  ];

  assert.deepEqual([...seedPreviewNames(unlocked, index, 2)], ['BETA', 'GAMMA']);
});

// A save that sat empty when watching started and then got four unlocks in one write: all four are
// new, while a full save first read after startup still surfaces only its latest few.
test('a first read previews every unlock stamped after watching started, and only the latest few before', () => {
  const index = buildSchemaIndex([{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }, { name: 'E' }]);
  const fresh = ['A', 'B', 'C', 'D'].map((name, i) => ({ name, Achieved: true, UnlockTime: 2000 + i }));
  assert.deepEqual([...seedPreviewNames(fresh, index, 3, { since: 1500 })].sort(), ['A', 'B', 'C', 'D']);

  const old = ['A', 'B', 'C', 'D', 'E'].map((name, i) => ({ name, Achieved: true, UnlockTime: 100 + i }));
  assert.deepEqual([...seedPreviewNames(old, index, 3, { since: 1500 })].sort(), ['C', 'D', 'E']);

  // No time in the save: nothing proves when it was unlocked, so the cap holds.
  const timeless = ['A', 'B', 'C', 'D'].map((name) => ({ name, Achieved: true, UnlockTime: 0 }));
  assert.equal(seedPreviewNames(timeless, index, 3, { since: 1500 }).size, 3);
});

test('a read lists the unlocks it adds among those the platinum waits for', () => {
  const schema = [{ name: 'A' }, { name: 'B' }, { name: 'DLC', category: 'dlc' }, { name: 'OLD', archived: true }];
  const index = buildSchemaIndex(schema);
  const previous = buildPreviousAchievementIndex([{ name: 'A', Achieved: true }]);
  const read = ['A', 'B', 'DLC', 'OLD'].map((name) => ({ name, Achieved: 1 }));
  assert.deepEqual(freshRequiredUnlocks(read, index, previous).map((a) => a.name), ['B', 'DLC']);
  const baseOnly = (a) => !a.category;
  assert.deepEqual(freshRequiredUnlocks(read, index, previous, baseOnly).map((a) => a.name), ['B']);
});
