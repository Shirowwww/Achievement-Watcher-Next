'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { STORAGE_KEY, MAX_ENTRIES, groupKey, listKey, parse, serialize } = require('../../app/util/foldState.js');

test('a folded section survives the round trip through the stored text', () => {
  const folded = new Set([groupKey('620', 'unlock', 'Stranded DLC'), groupKey('620', 'lock', ''), listKey('lock')]);
  const again = parse(serialize(folded));
  assert.deepEqual([...again], [...folded]);
});

test('a DLC group is keyed by game, list and name, so two games never share a fold', () => {
  assert.notEqual(groupKey('1', 'unlock', 'DLC'), groupKey('2', 'unlock', 'DLC'));
  assert.notEqual(groupKey('1', 'unlock', 'DLC'), groupKey('1', 'lock', 'DLC'));
  assert.notEqual(groupKey('1', 'unlock', ''), listKey('unlock'));
});

test('missing, damaged or foreign stored text reads as nothing folded', () => {
  for (const raw of [null, undefined, '', 'not json', '{"a":1}', '42']) assert.equal(parse(raw).size, 0, String(raw));
  assert.deepEqual([...parse('["a", 3, null, "b"]')], ['a', 'b']);
});

test('the stored list is capped and drops the oldest entries first', () => {
  const folded = new Set();
  for (let i = 0; i < MAX_ENTRIES + 10; i++) folded.add(`g${i}`);
  const kept = JSON.parse(serialize(folded));
  assert.equal(kept.length, MAX_ENTRIES);
  assert.equal(kept[0], 'g10');
  assert.equal(kept.at(-1), `g${MAX_ENTRIES + 9}`);
});

test('the storage key is stable', () => {
  assert.equal(STORAGE_KEY, 'foldedAchievementSections');
});
