'use strict';

// #269: a stored library the reuse check refused used to stay unusable for the whole scan (2 min on
// an HDD with 310 games). It is now shown and usable at once, and the scan is merged in behind it.

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const { revalidates, keepsShownLibrary, pruneToScan } = require('../../app/util/libraryRevalidate.js');

const app = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'app.js'), 'utf8');
const refreshUi = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'ui', 'refresh.js'), 'utf8');

test("a window's first scan over a painted stored library runs in the background", () => {
  assert.equal(revalidates({ fastStart: true, scoped: false, shown: 310 }), true);
  assert.equal(revalidates({ fastStart: false, scoped: false, shown: 310 }), false, 'later scans go through keepsShownLibrary');
  assert.equal(revalidates({ fastStart: true, scoped: true, shown: 310 }), false, 'a scoped scan replaces part of the list');
  assert.equal(revalidates({ fastStart: true, scoped: false, shown: 0 }), false, 'nothing stored: the scan is all there is');
});

test('every full rescan over a library on screen keeps it, sources and folders changed or not', () => {
  assert.equal(keepsShownLibrary({ fastStart: false, scoped: false, preserveOnFailure: false, shown: 310 }), true);
  assert.equal(keepsShownLibrary({ fastStart: true, scoped: false, preserveOnFailure: false, shown: 310 }), false, 'the first scan goes through the stored library');
  assert.equal(keepsShownLibrary({ fastStart: false, scoped: true, preserveOnFailure: false, shown: 310 }), false, 'a scoped retry replaces its own part');
  assert.equal(keepsShownLibrary({ fastStart: false, scoped: false, preserveOnFailure: true, shown: 310 }), false, 'the recheck keeps its fallback to the previous list');
  assert.equal(keepsShownLibrary({ fastStart: false, scoped: false, preserveOnFailure: false, shown: 0 }), false, 'nothing on screen to keep');
});

test('F5, Settings, imports and the refresh pass share one path that keeps the tiles and merges the scan', () => {
  const reset = refreshUi.slice(refreshUi.indexOf('function resetUI()'));
  assert.doesNotMatch(reset, /#game-list ul'\)\.empty\(\)/, 'the grid is not emptied');
  const start = app.slice(app.indexOf('onStart: function (options = {}) {'), app.indexOf('const revalidateKnown = '));
  assert.ok(start.length > 0, 'onStart was found');
  assert.match(start, /libraryRevalidate\.keepsShownLibrary\(\{/);
  assert.match(start, /if \(!backgroundRefresh\) \{[\s\S]*?\$\('#game-list ul'\)\.empty\(\);/, 'only a scan that does not keep empties it');
  const apply = app.slice(app.indexOf('const applyScannedList = '), app.indexOf('const settled = listLoadPromise'));
  assert.match(apply, /selectedGames = new Set\(\[\.\.\.selectedGames\]\.filter\(/, 'a removed game leaves the selection');
});

test('the scan result removes what it no longer lists and reindexes the rest, updates stay in place', () => {
  const removedTiles = [];
  const elements = new Map([
    ['10', { id: 'tile-10' }],
    ['20', { id: 'tile-20' }],
    ['30', { id: 'tile-30' }],
    ['40', { id: 'tile-40' }],
  ]);
  const updated = { appid: '30', name: 'Thirty', achievement: { unlocked: 2 } };
  // The list as the stream left it: 30 replaced in place by its new record, 40 added at the end.
  const games = [{ appid: '10' }, { appid: '20' }, updated, { appid: '40' }];
  const kept = new Set(['10', '30', '40']);

  const result = pruneToScan({ games, elements, kept, removeElement: (element) => removedTiles.push(element.id) });

  assert.deepEqual(removedTiles, ['tile-20']);
  assert.equal(result.removed, 1);
  assert.deepEqual([...elements.keys()], ['10', '30', '40']);
  assert.deepEqual(result.games.map((game) => game.appid), ['10', '30', '40']);
  assert.equal(result.games[1], updated, 'the updated record is the one kept');
  assert.deepEqual([...result.index], [['10', 0], ['30', 1], ['40', 2]]);
});

test('an empty scan result empties the library, as a full scan would', () => {
  const elements = new Map([['10', {}]]);
  const result = pruneToScan({ games: [{ appid: '10' }], elements, kept: new Set(), removeElement: () => {} });
  assert.equal(result.games.length, 0);
  assert.equal(elements.size, 0);
});

test('the stored library is handed to the page before the scan starts, and the scan runs after it', () => {
  assert.match(app, /const settled = listLoadPromise\.then\(\(\) => \(revalidating \? revalidateLibrary\(\) : undefined\)\);/);
  const revalidate = app.slice(app.indexOf('const revalidateLibrary = async () => {'), app.indexOf('const applyScannedList = '));
  assert.ok(revalidate.length > 0, 'the second stage was found');
  assert.doesNotMatch(revalidate, /setLibraryBusyCursor\(true\)|showLoadingIndicator\(\)|addSkeletonTiles/, 'nothing blocking while it runs');
  // A reused or revalidated library is never rewritten by the first stage.
  assert.match(app, /if \(!activeScanScope && !reuseLibrary && !revalidating\) \{/);
});

test('a scan that failed outright lets the next refresh run', () => {
  assert.match(app, /if \(self\.listLoadInFlight && !revalidating\) releaseScanGuard\(\);/);
});

test('tiles added or replaced by a background scan keep their menu and their click', () => {
  // Delegated on the list, so a tile added later is covered; a stale index still finds its game.
  assert.match(app, /\$\('#game-list'\)\.on\('contextmenu\.awLibrary', '\.game-box'/);
  assert.match(app, /list\.find\(\(elem\) => elem\.appid == self\.data\('appid'\)\)/);
});
