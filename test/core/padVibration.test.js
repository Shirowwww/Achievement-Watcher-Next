'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { STRENGTH, SECONDS, vibrationOf } = require('../../app/util/padVibration.js');

test('the vibration follows the two settings', () => {
  assert.deepEqual(vibrationOf({ rumbleStrength: '80', rumbleSeconds: '1.25' }), { strength: 80, durationMs: 1300 });
});

test('a value out of the sliders is brought back to their ends', () => {
  assert.deepEqual(vibrationOf({ rumbleStrength: 0, rumbleSeconds: 0 }), { strength: STRENGTH.min, durationMs: SECONDS.min * 1000 });
  assert.deepEqual(vibrationOf({ rumbleStrength: 900, rumbleSeconds: 900 }), { strength: STRENGTH.max, durationMs: SECONDS.max * 1000 });
});

test('a missing or unreadable value is the usual vibration', () => {
  const usual = { strength: STRENGTH.initial, durationMs: 600 };
  for (const value of [undefined, null, '', true, 'strong', NaN]) assert.deepEqual(vibrationOf({ rumbleStrength: value, rumbleSeconds: value }), usual);
  assert.deepEqual(vibrationOf(), usual);
});
