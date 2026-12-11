'use strict';

/*
  A RUNE save still empty after the game ran (#246). Count=0 is RUNE's normal start, but a game that
  reads the list back first finds nothing and never calls SetAchievement. The row names that cause
  and offers to seed the list, which leaves the crack untouched.
*/

const assert = require('node:assert/strict');
const test = require('node:test');

const gameHealth = require('../../app/util/gameHealth.js');

const RUNE_SAVE = 'C:\\Users\\Public\\Documents\\Steam\\RUNE\\3287520';

const signalsFor = (overrides = {}) => ({
  appid: 3287520,
  name: 'NINJA GAIDEN 2 Black',
  gameDir: 'D:\\Games\\NINJA GAIDEN 2 Black',
  gameDirExists: true,
  installed: true,
  exe: 'D:\\Games\\NINJA GAIDEN 2 Black\\NINJAGAIDEN2BLACK.exe',
  exeExists: true,
  emulated: false,
  goldberg: null,
  achievements: { total: 38, unlocked: 0 },
  playtime: { total: 900, lastPlayed: 1789280171 },
  saveSources: [{ source: 'RUNE', path: RUNE_SAVE, exists: true }],
  runeSave: { dir: RUNE_SAVE, listed: 0 },
  ...overrides,
});

const emulatorRow = (signals) => gameHealth.deriveHealth(signals).checks.find((check) => check.id === 'emulator');

test('an empty RUNE list after play is named as the cause and offered the seed', () => {
  const report = gameHealth.deriveHealth(signalsFor());
  const row = emulatorRow(signalsFor());
  assert.equal(row.level, gameHealth.LEVEL.WARN);
  assert.equal(row.params.emptyList, true);
  assert.ok(row.actions.includes(gameHealth.ACTION.SEED_RUNE_LIST));
  assert.equal(report.reason, 'rune-empty-list');
  assert.ok(report.actions.includes(gameHealth.ACTION.SEED_RUNE_LIST));
});

test('the empty list outranks the hour-long "records nothing" sentence on a detected loader', () => {
  const report = gameHealth.deriveHealth(signalsFor({ crackLoader: { name: 'CODEX / RUNE / scene emulator', replaceable: true }, playtime: { total: 7200, lastPlayed: 1 } }));
  assert.equal(report.reason, 'rune-empty-list');
  const row = report.checks.find((check) => check.id === 'emulator');
  assert.ok(row.actions.includes(gameHealth.ACTION.SEED_RUNE_LIST));
  assert.ok(row.actions.includes(gameHealth.ACTION.SWITCH_RUNTIME), 'the switch stays available as the heavier option');
});

test('#278: a list holding only some names is named and offered the seed, unlocks or not', () => {
  const signals = signalsFor({ achievements: { total: 55, unlocked: 8 }, runeSave: { dir: RUNE_SAVE, listed: 10, missing: 45 } });
  const row = emulatorRow(signals);
  assert.equal(row.level, gameHealth.LEVEL.WARN);
  assert.equal(row.params.partialList, true);
  assert.equal(row.params.missing, 45);
  assert.ok(row.actions.includes(gameHealth.ACTION.SEED_RUNE_LIST));
  assert.equal(gameHealth.deriveHealth(signals).reason, 'rune-empty-list');
});

test('a seeded list, an unlock already seen, or a game never played is left alone', () => {
  for (const signals of [
    signalsFor({ runeSave: { dir: RUNE_SAVE, listed: 38 } }),
    signalsFor({ runeSave: { dir: RUNE_SAVE, listed: 38, missing: 0 }, achievements: { total: 38, unlocked: 5 } }),
    signalsFor({ achievements: { total: 38, unlocked: 2 } }),
    signalsFor({ playtime: { total: 0, lastPlayed: 0 } }),
    signalsFor({ runeSave: null }),
  ]) {
    const row = emulatorRow(signals);
    assert.ok(!row || !row.actions.includes(gameHealth.ACTION.SEED_RUNE_LIST));
    assert.notEqual(gameHealth.deriveHealth(signals).reason, 'rune-empty-list');
  }
});
