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

test('a window opening lets an overdue pass catch up', () => {
  const create = initJs.slice(initJs.indexOf('function createMainWindow('));
  assert.ok((create.match(/refreshPass\.noteWindowOpened\(\)/g) || []).length >= 2, 'a new window and a hidden one shown again');
});

test('the library step reaches the window when it is open, and runs headless when it is not', () => {
  const step = initJs.slice(initJs.indexOf('async function refreshLibraryForPass('), initJs.indexOf('async function refreshGbeOfficialBuild('));
  assert.match(step, /executeJavaScript\('window\.awRefreshPassLibrary/);
  assert.match(step, /runHeadlessScan\('refresh-pass', \{ refresh: true \}\)/);
  assert.match(rendererSource(), /window\.awRefreshPassLibrary = /);
});

test('scans started on their own read caches; the pass, F5 and a recheck renew them', () => {
  assert.match(rendererSource(), /const cacheFirst = fastStart \|\| \(options && options\.cacheFirst === true\);/);
  assert.match(read('parser/achievements.js'), /cacheFreshness\.run\(!!\(option && option\.fastStart === true && option\.forceAchievementRecheck !== true\)/);
  // The main process is told which kind of scan asked.
  assert.match(read('parser/ubisoftOfficial.js'), /ipcInvoke\('ubisoft:account-refresh', \{ keepExpired: cacheFreshness\.keepsExpired\(\) \}\)/);
  assert.match(read('parser/gogAccount.js'), /ipcInvoke\('gog:account-refresh', \{ keepExpired: cacheFreshness\.keepsExpired\(\) \}\)/);
});
