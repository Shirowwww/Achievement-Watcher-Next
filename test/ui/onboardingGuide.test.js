'use strict';

// The markup contract of the first-run guide: what onboarding.js looks up must exist, and every
// string it reads must be a real English key (the other 27 locales are held to the same keys by
// test/core/locales.test.js). A typo in a key name otherwise ships as blank UI.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const appDir = path.join(__dirname, '..', '..', 'app');
const htmlParser = require(path.join(appDir, 'node_modules', 'node-html-parser'));
const document = htmlParser.parse(fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8'));
const source = fs.readFileSync(path.join(appDir, 'ui', 'onboarding.js'), 'utf8');
const english = JSON.parse(fs.readFileSync(path.join(appDir, 'locale', 'lang', 'english.json'), 'utf8'));

// Keys localizedText() fills in from the Settings translations instead of the onboarding block.
const DERIVED = ['theme', 'themeHint', 'preset', 'presetHint', 'manualSource', 'notificationAuto', 'sourceText'];

test('every onboarding string the script reads exists in english.json', () => {
  const used = new Set([...source.matchAll(/(?<![\w./])t\.([A-Za-z]+)\b/g)].map((match) => match[1]));
  used.delete('steps');
  const missing = [...used].filter((key) => !DERIVED.includes(key) && !(key in english.onboarding));
  assert.deepEqual(missing, [], `missing onboarding keys: ${missing.join(', ')}`);
});

test('every id the script fills with text is in the markup', () => {
  const ids = new Set([...source.matchAll(/\$\('#(onboard[\w-]*|onboarding[\w-]*)'\)/g)].map((match) => match[1]));
  const absent = [...ids].filter((id) => !document.querySelector(`#${id}`));
  assert.deepEqual(absent, [], `ids missing from app.html: ${absent.join(', ')}`);
});
