'use strict';

// #269: a stored library the reuse check refused used to stay unusable for the whole scan (2 min on
// an HDD with 310 games). It is now shown and usable at once, and the scan is merged in behind it.

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const { revalidates, pruneToScan } = require('../../app/util/libraryRevalidate.js');

const app = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'app.js'), 'utf8');

test("only a window's first scan, over a painted stored library, runs in the background", () => {
  assert.equal(revalidates({ fastStart: true, scoped: false, shown: 310 }), true);
  assert.equal(revalidates({ fastStart: false, scoped: false, shown: 310 }), false, 'F5 and Settings rescans start from memory');
  assert.equal(revalidates({ fastStart: true, scoped: true, shown: 310 }), false, 'a scoped scan replaces part of the list');
  assert.equal(revalidates({ fastStart: true, scoped: false, shown: 0 }), false, 'nothing stored: the scan is all there is');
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
  assert.match(revalidate, /return releaseScanGuard\(\);/);
  // A reused or revalidated library is never rewritten by the first stage; the background scan writes its own.
  assert.match(app, /if \(!activeScanScope && !reuseLibrary && !revalidating\) \{/);
  const apply = app.slice(app.indexOf('const applyScannedList = '), app.indexOf('const settled = listLoadPromise'));
  assert.match(apply, /librarySnapshot\.write\(getUserDataPath\(\), scanConfig, list, \{ appVersion: runningVersion\(\), fingerprint, discoveredAppids \}\)/);
  assert.match(apply, /seedNewGameScanBaseline\(list\)/);
  assert.match(apply, /paintLibrarySelection\(\)/, 'a replaced tile keeps its selection');
  assert.match(apply, /\$\(element\)\.removeData\('index'\)/);
});

test('tiles added or replaced by a background scan keep their menu and their click', () => {
  assert.match(app, /\$\('#game-list'\)\.on\('contextmenu\.awLibrary', '\.game-box', function \(e\) \{/);
  assert.doesNotMatch(app, /\$\('#game-list \.game-box'\)\.contextmenu\(/);
  const click = app.slice(app.indexOf('onGameBoxClick: function'), app.indexOf('if (!game) {', app.indexOf('onGameBoxClick: function')));
  assert.match(click, /\|\|\s*list\.find\(\(elem\) => elem\.appid == self\.data\('appid'\)\)/, 'a stale index still finds the game');
});
