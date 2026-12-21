'use strict';

/*
  #269: the periodic network jobs each had their own timer. They are now steps of one refresh pass
  (util/refreshPass.js, behaviour tested in test/util/refreshPass.test.js). init.js and the page
  scripts do not load outside Electron, so their wiring is checked on the source, as elsewhere.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { mainProcessSource } = require('../helpers/mainProcessSource');
const { rendererSource } = require('../helpers/rendererSource');

const appRoot = path.join(__dirname, '..', '..', 'app');
const read = (rel) => fs.readFileSync(path.join(appRoot, rel), 'utf8');
const initJs = mainProcessSource();

test('one pass runs the network jobs in order: updates, accounts, tools, then the library', () => {
  const start = initJs.slice(initJs.indexOf('function startRefreshPass('), initJs.indexOf('async function runPassJobs('));
  assert.ok(start.length > 0, 'startRefreshPass was found');
  const order = ["name: 'updates'", "name: 'accounts'", "name: 'tools'", "name: 'library'"].map((marker) => start.indexOf(marker));
  assert.ok(order.every((at) => at > 0), 'every step is declared');
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.match(start, /isGameRunning,/, 'the pass knows when a game runs');
  assert.match(initJs, /startRefreshPass\(\);/);
});

test('no job keeps a timer of its own any more', () => {
  assert.doesNotMatch(initJs, /UPDATE_RECHECK_MS|GBE_UPDATE_POLL_MS|EXTENSION_UPDATE_DELAY_MS|scheduleUpdateCheck\(8000\)/);
  assert.doesNotMatch(initJs, /function scheduleGbeOfficialUpdate|function scheduleExtensionUpdate|storedLibraryExpiring/);
  for (const rel of ['electron/accounts.js', 'electron/eaAccount.js', 'electron/ubisoftAccount.js', 'electron/gogAccount.js']) {
    const source = read(rel);
    assert.doesNotMatch(source, /setInterval\(tick|setTimeout\(\(\) => \{\s*tick\(\)/, `${rel} schedules its own refresh`);
  }
});

test('a game end and a window opening let an overdue pass catch up', () => {
  const activity = initJs.slice(initJs.indexOf('function setGameActivity('), initJs.indexOf('const minimist'));
  assert.match(activity, /if \(refreshPass\) refreshPass\.noteGameEnded\(\);/);
  // Above the isPackaged gate: a development run follows the same rhythm.
  assert.ok(activity.indexOf('refreshPass.noteGameEnded()') < activity.indexOf('if (!app.isPackaged) return;'));
  const create = initJs.slice(initJs.indexOf('function createMainWindow('));
  assert.equal((create.match(/refreshPass\.noteWindowOpened\(\)/g) || []).length >= 2, true, 'a new window and a hidden one shown again');
});

test('what the user asks for runs at once, never through the pass', () => {
  assert.match(initJs, /ipcMain\.handle\('check-for-updates', checkForUpdatesManually\)/);
  const manual = initJs.slice(initJs.indexOf('async function checkForUpdatesManually('), initJs.indexOf('async function checkForUpdatesManually(') + 3000);
  assert.doesNotMatch(manual, /refreshPass/);
  assert.match(read('electron/eaAccount.js'), /ipcMain\.handle\('ea:import', async \(event\) => \{\s*try \{\s*return \{ ok: true, result: await runImport\(event\.sender\) \};/);
});

test('with the window open the library step rescans behind the tiles on screen', () => {
  const step = initJs.slice(initJs.indexOf('async function refreshLibraryForPass('), initJs.indexOf('async function refreshGbeOfficialBuild('));
  assert.match(step, /executeJavaScript\('window\.awRefreshPassLibrary/);
  assert.match(step, /runHeadlessScan\('refresh-pass', \{ refresh: true \}\)/, 'with the window released it runs headless');
  const renderer = rendererSource();
  assert.match(renderer, /await app\.onStart\(gameElements\.size > 0 \? \{ refreshPass: true \} : \{\}\);/);
  // The page is left as it is: no wipe, no handler reset, only the scan that merges into it.
  assert.match(renderer, /if \(!backgroundRefresh\) \{\s*tileSignatures\.clear\(\);\s*\/\/ Reset the list and handlers/);
  assert.match(renderer, /const listLoadPromise = backgroundRefresh\s*\? Promise\.resolve\(\)/);
  assert.match(renderer, /let revalidating = backgroundRefresh;/);
});

test('scans started on their own read caches; the pass, F5 and a recheck renew them', () => {
  const renderer = rendererSource();
  assert.match(renderer, /const cacheFirst = fastStart \|\| \(options && options\.cacheFirst === true\);/);
  assert.equal((read('app.js').match(/app\.onStart\(\{ cacheFirst: true \}\)/g) || []).length, 2, 'both new-install paths');
  assert.equal((read('ui/settings.js').match(/library-changed', \(\) => app\.onStart\(\{ cacheFirst: true \}\)\)/g) || []).length, 6, 'every account import');
  const achievements = read('parser/achievements.js');
  assert.match(achievements, /cacheFreshness\.run\(!!\(option && option\.fastStart === true && option\.forceAchievementRecheck !== true\), \(\) => inScan\(fn\)\)/);
  assert.match(achievements, /module\.exports\.makeList = \(option, callbackProgress, onGame\) => inScanMode\(option,/);
  assert.match(achievements, /await inScanMode\(option, \(\) =>/, 'reloadGames too');
  // The main process is told which kind of scan asked.
  assert.match(read('parser/ubisoftOfficial.js'), /ipcInvoke\('ubisoft:account-refresh', \{ keepExpired: cacheFreshness\.keepsExpired\(\) \}\)/);
  assert.match(read('parser/gogAccount.js'), /ipcInvoke\('gog:account-refresh', \{ keepExpired: cacheFreshness\.keepsExpired\(\) \}\)/);
  assert.match(read('electron/accounts.js'), /\.run\(keepExpired, \(\) => linkPsnGames\(/);
});
