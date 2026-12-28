'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');
const { lift } = require('../helpers/liftSource.js');

// init.js is the Electron main entry: the two real functions are lifted out of it, over a fake
// Steam and a fake browser.
const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'init.js'), 'utf8');
const HOUR = 60 * 60 * 1000;

function launchLookup({ appInfo = null, scraped = null, productInfo = async () => ({ apps: {} }), browserFails = false } = {}) {
  const userData = makeTempDir('aw-steamdb-cache-');
  const world = { launches: 0, file: path.join(userData, 'steam_cache', 'steamdb_launch', '480.json') };
  const page = { setUserAgent: async () => {}, goto: async () => {}, waitForSelector: async () => {}, evaluate: async () => '', close: async () => {} };
  const { fetchSteamDbLaunch } = lift(
    source,
    ['fetchSteamDbLaunch', 'launchMetadataFromAppInfo'],
    {
      fs,
      path,
      userData,
      require: () => ({ launchMetadataFromAppInfo: () => appInfo, launchMetadataFromHtml: () => scraped }),
      app: { getAppPath: () => userData },
      clientLogOn: async () => {},
      steamSession: { use: productInfo },
      acquirePuppeteerSlot: async () => () => {},
      startPuppeteer: async () => {
        world.launches += 1;
        if (browserFails) throw new Error('no browser');
        return { context: { newPage: async () => page } };
      },
      blockHeavyResources: async () => {},
      STEAM_APPINFO_LAUNCH_TIMEOUT_MS: 20,
      debug: { log: () => {} },
    },
    ['steamdbLaunchInFlight']
  );
  world.ask = () => fetchSteamDbLaunch('480');
  world.age = (ms) => fs.utimesSync(world.file, new Date(Date.now() - ms), new Date(Date.now() - ms));
  return world;
}

const HIT = { best_process_name: 'game.exe', process_name: 'game.exe' };

test('product info is asked before any browser, and its answer is kept like any other', async () => {
  const world = launchLookup({ appInfo: HIT });
  assert.deepEqual(await world.ask(), HIT);
  world.age(7 * HOUR);
  assert.deepEqual(await world.ask(), HIT, 'a hit outlives the TTL of a miss');
  assert.equal(world.launches, 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(world.file, 'utf8')), HIT);
});

// Field logs showed one appid relaunching a doomed headless browser on every rescan.
test('a miss is remembered for a few hours, whether the page had nothing or never loaded', async () => {
  for (const browserFails of [false, true]) {
    const world = launchLookup({ browserFails });
    assert.equal(await world.ask(), null);
    assert.equal(await world.ask(), null);
    assert.equal(world.launches, 1);
    world.age(7 * HOUR);
    await world.ask();
    assert.equal(world.launches, 2, 'a stale miss is retried');
  }
});

test('a refresh that finds nothing keeps the launch options already known, and is not repeated at once', async () => {
  const world = launchLookup({ browserFails: true });
  fs.mkdirSync(path.dirname(world.file), { recursive: true });
  fs.writeFileSync(world.file, JSON.stringify(HIT));
  world.age(31 * 24 * HOUR);

  assert.deepEqual(await world.ask(), HIT);
  assert.deepEqual(await world.ask(), HIT);
  assert.equal(world.launches, 1);
  assert.deepEqual(JSON.parse(fs.readFileSync(world.file, 'utf8')), HIT);
  world.age(31 * 24 * HOUR);
  await world.ask();
  assert.equal(world.launches, 2, 'asked again once the wait is over');
});

// clientLogOn() and product info have no timeout of their own.
test('a Steam that never answers, or fails, falls through to the browser', async () => {
  for (const productInfo of [() => new Promise(() => {}), async () => Promise.reject(new Error('offline'))]) {
    const world = launchLookup({ productInfo, scraped: HIT });
    assert.deepEqual(await world.ask(), HIT);
    assert.equal(world.launches, 1);
  }
});
