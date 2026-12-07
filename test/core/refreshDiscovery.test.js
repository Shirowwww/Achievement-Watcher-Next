'use strict';

// F5 and the refresh button walk the folders again even right after another scan, while a Settings
// save keeps serving the discovery it ran a moment before (#269).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..', '..', 'app');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('F5 and the refresh button forget the discovery cache before rescanning', () => {
  const refresh = read('ui/refresh.js');
  assert.match(refresh, /e\.preventDefault\(\);\s*refreshLibrary\(\);/);
  assert.match(refresh, /addEventListener\('refresh-library', \(\) => refreshLibrary\(\)\)/);
  assert.match(refresh, /function refreshLibrary\(\) \{\s*forgetDiscoveryCache\(\);\s*resetUI\(\);\s*refreshRetroAchievements\(\);\s*\}/);
});

test('F5 asks a connected RetroAchievements account too, and rescans only when it changed something', () => {
  const refresh = read('ui/refresh.js');
  const check = refresh.slice(refresh.indexOf('async function refreshRetroAchievements()'));
  assert.match(check, /invoke\('retroachievements:status'\)[\s\S]*if \(!status\.connected\) return;/);
  assert.match(check, /invoke\('retroachievements:import'\)/);
  assert.match(check, /\(r\.created \|\| 0\) \+ \(r\.updated \|\| 0\) > 0\) app\.onStart\(\)/);
});

test('resetUI alone, the path of a Settings save, keeps the discovery cache', () => {
  const refresh = read('ui/refresh.js');
  const reset = refresh.slice(refresh.indexOf('function resetUI()'));
  assert.doesNotMatch(reset, /forgetDiscoveryCache/);
});

test('the window clears the cache in the scan host and in its own parser copy', () => {
  const appJs = read('app.js');
  assert.match(appJs, /function forgetDiscoveryCache\(\) \{\s*scanHost\.forgetDiscoveryCache\(\);[\s\S]{0,80}achievements\.forgetDiscoveryCache\(\);/);
  assert.match(read('util/scanHost.js'), /remote\('forgetDiscoveryCache', \[\]\)/);
  assert.match(read('parser/scanWorker.js'), /forgetDiscoveryCache: \(\) => parser\(\)\.forgetDiscoveryCache\(\)/);
  assert.match(read('parser/achievements.js'), /module\.exports\.forgetDiscoveryCache = \(\) => \{\s*_discoverCache = null;\s*\};/);
});
