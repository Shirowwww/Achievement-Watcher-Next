'use strict';

// The achievement languages kept (English always), and translations a silent English answer
// would have overwritten.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { requestedLanguages, keepSavedTranslations } = require('../../app/util/achievementLanguages.js');
const dataOptions = require('../../app/util/dataOptions.js');

test('English comes first, then the interface language and the listed ones, unknown names dropped', () => {
  assert.deepEqual(requestedLanguages('french', ''), ['english', 'french']);
  assert.deepEqual(requestedLanguages('french', 'German, japanese;klingon french'), ['english', 'french', 'german', 'japanese']);
  assert.deepEqual(requestedLanguages('', ''), ['english']);
});

test('the list is read from options.ini when not given', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-langs-'));
  t.after(() => {
    dataOptions.setOptionsFile(null);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const file = path.join(dir, 'options.ini');
  fs.writeFileSync(file, '[achievement]\nlanguages=german,polish\n');
  dataOptions.setOptionsFile(file);
  assert.deepEqual(requestedLanguages('english'), ['english', 'german', 'polish']);
});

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
