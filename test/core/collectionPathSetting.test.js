'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const settings = require('../../app/settings.js');

const appDir = path.join(__dirname, '..', '..', 'app');
const read = (...parts) => fs.readFileSync(path.join(appDir, ...parts), 'utf8');

function profileWith(achievementLines) {
  const userData = makeTempDir('aw-collection-path-');
  fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'cfg', 'options.ini'), `[achievement]\nlang=english\n${achievementLines}\n`, 'utf8');
  settings.setUserDataPath(userData);
}

test('the collection path stays shown on a new or upgraded profile', () => {
  assert.equal(settings.defaults().achievement.showCollectionPath, true);
  profileWith('');
  assert.equal(settings.load().achievement.showCollectionPath, true);
  profileWith('showCollectionPath=hide');
  assert.equal(settings.load().achievement.showCollectionPath, true, 'a hand-edited non-boolean falls back to shown');
});

test('hiding it survives a save and a reload', async () => {
  profileWith('');
  const config = settings.load();
  config.achievement.showCollectionPath = false;
  await settings.save(config);
  assert.equal(settings.load().achievement.showCollectionPath, false);
});

test('Settings saves the row and the path follows it at once', () => {
  const ui = read('ui', 'settings.js');
  const save = ui.indexOf("settingControls.read($, app.config);");
  assert.ok(save > 0, 'read on save');
  assert.match(read('view', 'app.html'), /id="option_showCollectionPath" data-setting="achievement\.showCollectionPath"/);
  assert.ok(ui.indexOf('window.awCollections?.paintCrumb()', save) > save, 'the path is repainted after the read');
  assert.match(read('ui', 'collections.js'), /showCollectionPath === false/);
});
