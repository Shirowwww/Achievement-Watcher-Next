'use strict';

// The Settings row for the data option util/dataOptions.js reads, PocketPSN. Saved through settings.js without touching the other keys.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const settings = require('../../app/settings.js');
const dataOptions = require('../../app/util/dataOptions.js');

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


test('a profile without the key gets its documented default', () => {
  profile('');
  const config = settings.load();
  assert.equal(config.achievement_source.pocketpsn, true);
  assert.equal(settings.defaults().achievement_source.pocketpsn, true);
});

test('saving writes the option where dataOptions reads it, and keeps the other keys', async (t) => {
  const file = profile('hideZero=true\n[achievement_source]\npsnLibrary=false\n[custom]\nkept=yes');
  t.after(() => dataOptions.setOptionsFile(null));
  const config = settings.load();
  config.achievement_source.pocketpsn = false;
  await settings.save(config);
  dataOptions.setOptionsFile(file);
  assert.equal(dataOptions.dataOption('achievement_source.pocketpsn'), false);
  const again = settings.load();
  assert.equal(again.achievement.hideZero, true);
  assert.equal(again.achievement_source.psnLibrary, false);
  assert.equal(again.custom && again.custom.kept, 'yes');
});

test('the PocketPSN row is appended after the positional ones', () => {
  const stores = appHtml.slice(appHtml.indexOf('<ul id="options-source-stores"'));
  const storesList = stores.slice(0, stores.indexOf('</ul>'));
  assert.ok(storesList.lastIndexOf('<li') === storesList.indexOf('<li', storesList.indexOf('id="option_psnLibrary"')), 'PocketPSN is the last row of the official platforms card');
  assert.ok(storesList.includes('id="option_pocketpsn"'));
});
