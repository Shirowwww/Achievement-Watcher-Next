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
  assert.ok(reset.length > 0, 'resetUI was found');
  assert.doesNotMatch(reset, /#game-list ul'\)\.empty\(\)/, 'the grid is not emptied');
  assert.doesNotMatch(reset, /#(user-info|sort-box|search-bar)'\)\.css\('opacity', 0\)/, 'the toolbar stays usable');
  const start = app.slice(app.indexOf('onStart: function (options = {}) {'), app.indexOf('const revalidateKnown = '));
  assert.ok(start.length > 0, 'onStart was found');
  assert.match(start, /const backgroundRefresh = libraryRevalidate\.keepsShownLibrary\(\{/, 'one decision for every rescan');
  assert.doesNotMatch(start, /options\.refreshPass === true && !activeScanScope/, 'no second rule for the refresh pass');
  assert.match(start, /const reloadsLocale = !\(backgroundRefresh && options && options\.refreshPass === true\);/, 'F5 and Settings still apply a new language');
  assert.match(start, /if \(!backgroundRefresh\) \{\s*tileSignatures\.clear\(\);[\s\S]*?\$\('#game-list ul'\)\.empty\(\);[\s\S]*?selectedGames = new Set\(\);[\s\S]*?libraryArtwork = createViewportWork\(\);/, 'only a scan that does not keep resets them');
  assert.match(app, /let revalidating = backgroundRefresh;/);
  assert.match(app, /^const libraryTileSignatures = new Map\(\);$/m, 'signatures outlive one scan, so unchanged kept tiles stay');
  const apply = app.slice(app.indexOf('const applyScannedList = '), app.indexOf('const settled = listLoadPromise'));
  assert.match(apply, /selectedGames = new Set\(\[\.\.\.selectedGames\]\.filter\(\(appid\) => gameElements\.has\(appid\)\)\);/, 'a removed game leaves the selection');
  const revalidate = app.slice(app.indexOf('const revalidateLibrary = async () => {'), app.indexOf('const applyScannedList = '));
  assert.match(revalidate, /if \(!rescan\) reopenKeptGamePage\(\);/, 'an open game page is repainted from the scan data');
  assert.match(
    revalidate,
    /if \(gamePageToKeep === null && \$\('#achievement'\)\.is\(':visible'\)\) keepGamePageOpen\(/,
    'including a page opened from the stored library while the scan ran'
  );
  assert.match(app, /if \(!revalidating\) reopenKeptGamePage\(\);/);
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
  const stage = app.slice(app.indexOf("debug.log(`[library] full scan: ${reuseRefusal}`);"), app.indexOf('scanResult = await scanHost.makeList('));
  assert.ok(stage.length > 0, 'the first stage was found');
  assert.match(stage, /if \(revalidateKnown\) \{\s*revalidating = true;[\s\S]*?return knownGames;/, 'the stored games become the list at once');
  // The page is set up (handlers, library ready) for that list; the guard stays held meanwhile.
  assert.match(app, /if \(!revalidating\) \{\s*const rescan = releaseScanGuard\(\);/);
  assert.match(app, /const settled = listLoadPromise\.then\(\(\) => \(revalidating \? revalidateLibrary\(\) : undefined\)\);/);
  const revalidate = app.slice(app.indexOf('const revalidateLibrary = async () => {'), app.indexOf('const applyScannedList = '));
  assert.match(revalidate, /scanHost\.makeList\([\s\S]*?\(game\) => renderGame\(game\)/, 'games stream into the tiles on screen');
  assert.doesNotMatch(revalidate, /setLibraryBusyCursor\(true\)|showLoadingIndicator\(\)|addSkeletonTiles/, 'nothing blocking while it runs');
  assert.match(revalidate, /const rescan = releaseScanGuard\(\);[\s\S]*?return rescan;/);
  // A reused or revalidated library is never rewritten by the first stage; the background scan writes its own.
  assert.match(app, /if \(!activeScanScope && !reuseLibrary && !revalidating\) \{/);
  const apply = app.slice(app.indexOf('const applyScannedList = '), app.indexOf('const settled = listLoadPromise'));
  assert.match(apply, /librarySnapshot\s*\.writeAsync\(getUserDataPath\(\), scanConfig, list, \{ appVersion: runningVersion\(\), fingerprint, discoveredAppids \}\)/);
  assert.match(apply, /seedNewGameScanBaseline\(list\)/);
  assert.match(apply, /paintLibrarySelection\(\)/, 'a replaced tile keeps its selection');
  assert.match(apply, /\$\(element\)\.removeData\('index'\)/);
});

test('a scan that failed outright lets the next refresh run', () => {
  const start = app.indexOf('.catch((err) => {', app.indexOf('scanResult = await scanHost.makeList('));
  const failure = app.slice(start, app.indexOf('.finally(() => {', start));
  assert.match(failure, /'game-list-generation-failure'/, 'the failure branch was found');
  assert.match(failure, /if \(self\.listLoadInFlight && !revalidating\) releaseScanGuard\(\);/, 'F5 is not swallowed until the guard times out');
});

test('tiles added or replaced by a background scan keep their menu and their click', () => {
  assert.match(app, /\$\('#game-list'\)\.on\('contextmenu\.awLibrary', '\.game-box', function \(e\) \{/);
  assert.doesNotMatch(app, /\$\('#game-list \.game-box'\)\.contextmenu\(/);
  const click = app.slice(app.indexOf('onGameBoxClick: function'), app.indexOf('if (!game) {', app.indexOf('onGameBoxClick: function')));
  assert.match(click, /\|\|\s*list\.find\(\(elem\) => elem\.appid == self\.data\('appid'\)\)/, 'a stale index still finds the game');
});
