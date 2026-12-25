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

test('the row closes the Profile card, shown in Simple mode, on until chosen', () => {
  const html = read('view', 'app.html');
  const start = html.indexOf('<div id="profile-band"');
  const card = html.slice(start, html.indexOf('</ul>', start));
  const rows = card.split('<li').slice(1);
  const row = rows[rows.length - 1];
  assert.ok(row.includes('id="option_showCollectionPath"'));
  assert.ok(!row.includes('data-advanced'), 'not an Advanced-only row');
  assert.match(row, /<option value="true" selected>/);
  // Bound by id, so it moves no nth-child binding.
  assert.match(read('locale', 'loader.js'), /\$\('#collection-path-label'\)\.text\(clear\(band\.collectionPath\.name\)\)/);
});

test('Settings saves the row and the path follows it at once', () => {
  const ui = read('ui', 'settings.js');
  const save = ui.indexOf("app.config.achievement.showCollectionPath = $('#option_showCollectionPath').val() !== 'false'");
  assert.ok(save > 0, 'read on save');
  assert.ok(ui.indexOf('window.awCollections?.paintCrumb()', save) > save, 'the path is repainted after the read');
  const collections = read('ui', 'collections.js');
  const paint = collections.slice(collections.indexOf('function paintCrumb('), collections.indexOf('function applyFilter('));
  assert.match(paint, /pathOff = window\.app\?\.config\?\.achievement\?\.showCollectionPath === false;/);
  assert.match(paint, /crumb\.hidden = !active \|\| \(pathOff && !attentionOpen\);/, 'Needs attention keeps its Fix all button');
  assert.match(read('resources', 'css', 'app.css'), /#collection-crumb\.is-path-off > :not\(\.library-crumb-action\) \{\s*display: none;/);
  assert.match(collections, /window\.awCollections = \{[^}]*paintCrumb/);
});
