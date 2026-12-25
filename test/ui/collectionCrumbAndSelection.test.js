'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { selectionSummary } = require('../../app/util/librarySelection.js');

const root = path.join(__dirname, '..', '..', 'app');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('the selection bar counts only the picked tiles still on screen', () => {
  const picked = new Set(['10', '20', '30']);
  assert.deepEqual(selectionSummary(picked, ['30', '10', '99']), { ids: ['10', '30'], count: 2, hiddenCount: 1 });
  assert.deepEqual(selectionSummary(new Set(), ['1']), { ids: [], count: 0, hiddenCount: 0 });
  assert.deepEqual(selectionSummary(null, []), { ids: [], count: 0, hiddenCount: 0 });
});

test('the breadcrumb names the active collection and leads back to all games', () => {
  const html = read('view/app.html');
  const crumb = html.indexOf('id="collection-crumb"');
  assert.ok(crumb > 0 && crumb < html.indexOf('<div id="game-list">'), 'the breadcrumb sits over the grid');
  assert.match(html, /<nav id="collection-crumb" class="library-crumb" hidden>/, 'hidden until a collection is active');
  const ui = read('ui/collections.js');
  assert.match(ui, /function paintCrumb\(\)[\s\S]*crumb\.hidden = !active \|\| [^;]*showCollectionPath === false;[\s\S]*name\.textContent = active\.name;/);
  assert.match(ui, /paintButton\(\);\s*paintCrumb\(\);/, 'every filter change repaints it');
  assert.match(ui, /\$\('#collection-crumb-all'\)\.on\('click', \(\) => setActive\(''\)\)/);
});

test('the selection bar hides the picked games through the Hidden view and can be cleared', () => {
  const html = read('view/app.html');
  for (const id of ['library-selection-count', 'library-selection-collections', 'library-selection-hide', 'library-selection-clear']) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  const app = read('app.js');
  assert.match(app, /function paintLibrarySelection\(\)[\s\S]*?paintSelectionBar\(\);\s*\}/);
  assert.match(app, /bar\.hidden = summary\.count === 0;/);
  assert.match(app, /window\.awCollections\.hideMany\(selectedVisibleGames\(\)\)\) clearLibrarySelection\(\)/);
  const ui = read('ui/collections.js');
  assert.match(ui, /function hideMany\(appids\)[\s\S]*store\.hideGames\(keys\)/);
});
