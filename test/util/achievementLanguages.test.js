'use strict';

// Translations a silent English answer would have overwritten.
const test = require('node:test');
const assert = require('node:assert/strict');

const { keepSavedTranslations } = require('../../app/util/achievementLanguages.js');

test('a text that came back in English keeps the saved translation; a real change is taken', () => {
  const english = [
    { name: 'A', displayName: 'First Blood', description: 'Win a fight' },
    { name: 'B', displayName: 'Explorer', description: 'Find every map' },
  ];
  const saved = [
    { name: 'A', displayName: 'Premier sang', description: 'Gagner un combat' },
    { name: 'B', displayName: 'Explorateur', description: 'Trouver toutes les cartes' },
  ];
  const fresh = [
    { name: 'A', displayName: 'First Blood', description: 'Win a fight' },
    { name: 'B', displayName: 'Grand explorateur', description: 'Find every map' },
  ];
  const result = keepSavedTranslations(fresh, saved, english);
  assert.deepEqual(result[0], saved[0]);
  assert.deepEqual(result[1], { name: 'B', displayName: 'Grand explorateur', description: 'Trouver toutes les cartes' });
  assert.equal(fresh[0].displayName, 'First Blood', 'the input is not changed');
  assert.equal(keepSavedTranslations(fresh, null, english), fresh);
});
