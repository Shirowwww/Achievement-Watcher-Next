'use strict';

// The new-game detector diffs discovery against the previous discovery, not against the rendered
// list: merged, hidden or schema-less appids are discovered forever and rendered never.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { lift } = require('../helpers/liftSource.js');

const root = path.join(__dirname, '..', '..');
const appUi = fs.readFileSync(path.join(root, 'app', 'app.js'), 'utf8');
const refreshUi = fs.readFileSync(path.join(root, 'app', 'ui', 'refresh.js'), 'utf8');

// The two real functions over a fake renderer: discovery answers `found`, a refresh is recorded.
function detector() {
  const world = { found: [], refreshes: [] };
  const fns = lift(
    appUi,
    ['runNewGameScan', 'seedNewGameScanBaseline', 'isPersistentlyUnrenderable'],
    {
      $: () => Object.assign([], { is: () => false }),
      performance,
      isDev: false,
      debug: { log: (line) => assert.doesNotMatch(String(line), /failed/) },
      movedFolders: async () => null,
      logMovedFolders: () => {},
      noteFruitlessWalk: async () => {},
      checkLauncherDatabases: async () => {},
      armFolderWatch: () => {},
      seedLauncherDatabaseBaseline: async () => {},
      scanHost: { detectInstalledAppids: async () => world.found },
      app: { config: {}, onStart: (options) => world.refreshes.push(options) },
    },
    ['FULL_DISCOVERY_EVERY_TICKS', 'newGameScanTicks', 'scanInFlight', 'knownDiscoveredAppids', 'unrenderableAppids', 'UNRENDERABLE_MISS_LIMIT']
  );
  return Object.assign(world, fns);
}

test('the first tick only establishes a baseline, so a cold start cannot refresh on nothing', async () => {
  const world = detector();
  world.found = ['480'];
  await world.runNewGameScan();
  assert.deepEqual(world.refreshes, []);
});

test('only a genuinely new appid refreshes, even when the list never rendered an old one', async () => {
  const world = detector();
  world.found = ['480', '620'];
  // 620 is discovered and never rendered (merged, hidden or without a list).
  await world.seedNewGameScanBaseline([{ appid: '480' }]);
  await world.runNewGameScan();
  assert.deepEqual(world.refreshes, [], 'an install made before the seed is not new');
  world.found = ['480', '620', '730'];
  await world.runNewGameScan();
  assert.deepEqual(world.refreshes, [{ cacheFirst: true }], 'which re-seeds the watchdog index');
  await world.runNewGameScan();
  assert.equal(world.refreshes.length, 1, 'once');
});

test('a completed scan seeds the baseline', () => {
  assert.match(appUi, /self\.hasCompletedFirstScan = true;[\s\S]*?seedNewGameScanBaseline\(list\);/);
});

test('a manual refresh clears the resolve caches without touching the baseline', () => {
  assert.match(refreshUi, /forgetScanCaches\(\);/);
  assert.match(appUi, /function forgetScanCaches\(\)[\s\S]*?steamParser\.forgetUnresolved\(\)[\s\S]*?steamParser\.forgetLocalSchemaLocations\(\)/);
  // The miss counter that survives it exists for a different failure - discovery itself dropping a
  // phantom appid and re-finding it - and a manual refresh must reset it, or a game the user just
  // fixed by hand would stay suppressed.
  assert.match(appUi, /function forgetScanCaches\(\)[\s\S]{0,300}unrenderableAppids\.clear\(\)/);
});
