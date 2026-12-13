'use strict';

// The Settings rows for the data options util/dataOptions.js reads: PocketPSN and the extra
// achievement languages. Saved through settings.js without touching the other keys.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const settings = require('../../app/settings.js');
const dataOptions = require('../../app/util/dataOptions.js');
const { parseLanguageList } = require('../../app/util/achievementLanguages.js');

const appDir = path.join(__dirname, '..', '..', 'app');
const appHtml = fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8');

function profile(lines) {
  const userData = makeTempDir('aw-data-options-');
  fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
  const file = path.join(userData, 'cfg', 'options.ini');
  fs.writeFileSync(file, `[achievement]\nlang=english\n${lines}\n`, 'utf8');
  settings.setUserDataPath(userData);
  return file;
}

test('the field keeps known Steam names once, leaves English out and reports the rest', () => {
  assert.deepEqual(parseLanguageList(' French, german;GERMAN english klingon, '), { value: 'french, german', unknown: ['klingon'] });
  assert.deepEqual(parseLanguageList(''), { value: '', unknown: [] });
  assert.deepEqual(parseLanguageList(null), { value: '', unknown: [] });
  assert.equal(parseLanguageList('french german italian spanish polish russian japanese koreana').value.split(', ').length, 7, 'English plus seven fill the eight kept');
});

test('a profile without the keys gets their documented defaults', () => {
  profile('');
  const config = settings.load();
  assert.equal(config.achievement_source.pocketpsn, true);
  assert.equal(config.achievement.languages, '');
  assert.equal(settings.defaults().achievement_source.pocketpsn, true);
  assert.equal(settings.defaults().achievement.languages, '');
});

test('saving writes both options where dataOptions reads them, and keeps the other keys', async (t) => {
  const file = profile('hideZero=true\n[achievement_source]\npsnLibrary=false\n[custom]\nkept=yes');
  t.after(() => dataOptions.setOptionsFile(null));
  const config = settings.load();
  config.achievement_source.pocketpsn = false;
  config.achievement.languages = parseLanguageList('german, polish').value;
  await settings.save(config);
  dataOptions.setOptionsFile(file);
  assert.equal(dataOptions.dataOption('achievement_source.pocketpsn'), false);
  assert.equal(dataOptions.dataOption('achievement.languages'), 'german, polish');
  const again = settings.load();
  assert.equal(again.achievement.hideZero, true);
  assert.equal(again.achievement_source.psnLibrary, false);
  assert.equal(again.custom && again.custom.kept, 'yes');
});

test('the rows are appended after the positional ones and bound by id', () => {
  const stores = appHtml.slice(appHtml.indexOf('<ul id="options-source-stores"'));
  const storesList = stores.slice(0, stores.indexOf('</ul>'));
  assert.ok(storesList.lastIndexOf('<li') === storesList.indexOf('<li', storesList.indexOf('id="option_psnLibrary"')), 'PocketPSN is the last row of the official platforms card');
  assert.ok(storesList.includes('id="option_pocketpsn"'));
  const general = appHtml.slice(appHtml.indexOf('<div id="options-ui"'));
  const generalList = general.slice(0, general.indexOf('</ul>'));
  assert.ok(generalList.lastIndexOf('<li') < generalList.indexOf('id="option_achievementLanguages"'), 'the languages field is the last General row');
  const loader = fs.readFileSync(path.join(appDir, 'locale', 'loader.js'), 'utf8');
  assert.match(loader, /'pocketpsn'\]\) \{/);
  assert.match(loader, /#achievement-languages-label/);
});
