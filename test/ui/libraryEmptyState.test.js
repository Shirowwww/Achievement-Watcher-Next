'use strict';

/*
  "No game matches these filters." is for a loaded library whose filters hide every game. While the
  library is still loading it read as "my games are gone", so loading wins, and the placeholders
  that say so are never hidden by a collection or a search.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const appDir = path.join(__dirname, '..', '..', 'app');
const { filteredEmptyState } = require(path.join(appDir, 'util', 'libraryEmptyState.js'));
const collectionFilter = require(path.join(appDir, 'util', 'collectionFilter.js'));
const librarySearch = require(path.join(appDir, 'util', 'librarySearch.js'));

test('nothing delivered yet is loading, even with every tile filtered out', () => {
  assert.equal(filteredEmptyState({ pending: true, tiles: 0, visible: 0 }), 'loading');
  assert.equal(filteredEmptyState({ pending: true, tiles: 4, visible: 0 }), 'loading');
});

test('placeholders on screen mean more games are coming, so no filtered message yet', () => {
  assert.equal(filteredEmptyState({ placeholders: 6, tiles: 0 }), 'loading');
  assert.equal(filteredEmptyState({ placeholders: 2, tiles: 3, visible: 0 }), 'loading');
});

test('once loaded, filters that hide every game say so', () => {
  assert.equal(filteredEmptyState({ tiles: 12, visible: 0 }), 'filtered');
  assert.equal(filteredEmptyState({ tiles: 12, visible: 3 }), 'shown');
});

test('a loaded library with no tile leaves the "no games" state to the scan', () => {
  assert.equal(filteredEmptyState({ tiles: 0, visible: 0 }), 'none');
  assert.equal(filteredEmptyState(), 'none');
});

// The DOM members the two filters read, so this runs without a browser.
function tile(appid, { placeholder = false, title = '' } = {}) {
  const classes = new Set();
  const box = { getAttribute: (name) => (name === 'data-appid' ? String(appid) : null) };
  const titleEl = { textContent: title, getAttribute: () => null };
  return {
    tagName: 'LI',
    querySelector: (selector) => {
      if (selector === '.game-box.skeleton') return placeholder ? box : null;
      if (selector === '.game-box') return box;
      if (selector === '.game-box .info .title') return titleEl;
      return null;
    },
    classList: { toggle: (name, force) => (force ? classes.add(name) : classes.delete(name)), contains: (name) => classes.has(name) },
  };
}

test('an active collection never hides the loading placeholders', () => {
  const list = { children: [tile('', { placeholder: true }), tile('', { placeholder: true }), tile('7')] };
  collectionFilter.applyToList(list, new Set(['1']));
  assert.deepEqual(
    list.children.map((li) => li.classList.contains(collectionFilter.HIDDEN_CLASS)),
    [false, false, true]
  );
});

test('a typed search never hides the loading placeholders', () => {
  const list = { children: [tile('', { placeholder: true }), tile('9', { title: 'Portal' })] };
  librarySearch.applyToList(list, 'HALO');
  assert.deepEqual(
    list.children.map((li) => li.classList.contains(librarySearch.HIDDEN_CLASS)),
    [false, true]
  );
});

test('the page starts in the loading state and app.js ends it on every way the load finishes', () => {
  const html = fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8');
  assert.match(html, /<section id="home" class="library-pending">/);
  const renderer = fs.readFileSync(path.join(appDir, 'app.js'), 'utf8');
  // Stored library painted, scan settled, empty scan, failed scan.
  assert.ok((renderer.match(/markLibraryDelivered\(\);/g) || []).length >= 4);
  assert.match(renderer, /const settleLibrary = \(list\) => \{\s*clearSkeletonTiles\(\);\s*markLibraryDelivered\(\);\s*updateInstalledEmptyState\(\);/);
  // A full rescan empties the list, so it is loading again until it delivers.
  assert.match(renderer, /if \(!backgroundRefresh\) \{[^}]*\$\('#home'\)\.addClass\('library-pending'\);/);
  const sort = fs.readFileSync(path.join(appDir, 'ui', 'sort.js'), 'utf8');
  assert.match(sort, /libraryEmptyState\.filteredEmptyState\(\{\s*pending: \$\('#home'\)\.hasClass\('library-pending'\)/);
});
