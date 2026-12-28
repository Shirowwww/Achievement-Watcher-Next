'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..', '..');
const appDir = path.join(root, 'app');
const htmlParser = require(path.join(appDir, 'node_modules', 'node-html-parser'));
const settings = require(path.join(appDir, 'settings.js'));
const libraryLayout = require(path.join(appDir, 'util', 'libraryLayout.js'));
const html = fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8');
const { rendererSource } = require('../helpers/rendererSource.js');
// app.js and the ui/*.js scripts share one global scope, so the renderer's source is all of them.
const appSource = rendererSource();

test('library layout state defaults safely and retains the portrait preference from older configs', async (t) => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-library-layout-'));
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));
  settings.setUserDataPath(userData);

  const log = console.log;
  let config;
  try {
    console.log = () => {};
    config = settings.load();
  } finally {
    console.log = log;
  }

  assert.equal(config.achievement.libraryLayout, 'default');
  assert.equal(config.achievement.thumbnailPortrait, false);

  config.achievement.libraryLayout = 'details';
  await settings.save(config);
  let loaded = settings.load();
  assert.equal(loaded.achievement.libraryLayout, 'details');
  assert.equal(loaded.achievement.thumbnailPortrait, false);

  delete loaded.achievement.libraryLayout;
  loaded.achievement.thumbnailPortrait = true;
  await settings.save(loaded);
  loaded = settings.load();
  assert.equal(loaded.achievement.libraryLayout, 'portrait');
  assert.equal(loaded.achievement.thumbnailPortrait, true);
});

test('only supported layouts enter renderer state', () => {
  assert.deepEqual(libraryLayout.MODES, ['default', 'portrait', 'compact', 'portrait-compact', 'list', 'details']);
  for (const mode of libraryLayout.MODES) assert.equal(libraryLayout.normalize(mode), mode);
  assert.equal(libraryLayout.isPortrait('portrait-compact'), true);
  assert.equal(libraryLayout.normalize('mosaic'), 'default');
  assert.equal(libraryLayout.normalize('mosaic', true), 'portrait');
});

test('the settings control exposes all layouts without adding a positional settings row', () => {
  const document = htmlParser.parse(html);
  const generalRows = document.querySelectorAll('#options-ui > ul > li');
  const control = document.querySelector('#option_libraryLayout');
  const toolbarControl = document.querySelector('#library-layout-select');
  const searchBar = document.querySelector('#search-bar');
  assert.ok(control);
  assert.ok(toolbarControl);
  assert.equal(searchBar.querySelector('#library-layout-select'), toolbarControl);
  assert.equal(document.querySelector('#sort-box #library-layout-select'), null);
  assert.ok(
    searchBar.innerHTML.indexOf('library-layout-select') < searchBar.innerHTML.indexOf('add-game-manually'),
    'the view menu should sit to the left of Add game'
  );
  assert.equal(generalRows[1].querySelector('#option_libraryLayout'), control);
  for (const select of [control, toolbarControl]) {
    assert.deepEqual(
      select.querySelectorAll('option').map((option) => option.getAttribute('value')),
      libraryLayout.MODES
    );
  }
});

test('hovering a profile row scrolls its text, not the array index forEach passes', () => {
  assert.doesNotMatch(appSource, /forEach\(startLibraryTextScroll\)/);
});

test('a library tile paints its own shape, then recovers it, and only then takes the other shape', () => {
  const scheduler = appSource.slice(appSource.indexOf('function scheduleLibraryCover'), appSource.indexOf('function refreshLibraryCovers'));
  const firstPass = scheduler.indexOf('sameShapeOnly: true');
  const recoveryCall = scheduler.indexOf('recoverLibraryCover(game, tileOrientation');
  const crossShapePass = scheduler.indexOf('const crossShape =');
  assert.ok(firstPass !== -1 && firstPass < recoveryCall && recoveryCall < crossShapePass);
});

/*
  Issue #56 also asked for the health dot to become "a right click option". Hiding it from the tile
  is only half of that: the report it points at has to stay reachable, and the right-click menu is
  where it now lives. Pinned against app.js because a native Menu cannot be built outside Electron.
*/
test('Game health has its own right-click entry', () => {
  const menu = appSource.slice(appSource.indexOf('const gameSettingsMenu = new Menu();'));
  assert.notEqual(menu.indexOf("t('game-health-title'"), -1);
});
