'use strict';

// A cold scan (empty cache) hits the network for everything at once - a real 215-game run showed
// serialized SteamDB lookups re-paying an uncached miss every scan, a rate-limited store endpoint
// whose refusals were parsed as schema and aborted resolution, and offline hosts retried with no
// breaker. init.js cannot be required outside Electron: its functions are lifted or read as text.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lift } = require('../helpers/liftSource.js');
const { createNetworkCircuit } = require('../../app/util/networkCircuit.js');

const initSource = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'init.js'), 'utf8');

function sliceFunction(name, source = initSource) {
  const start = source.indexOf(name);
  assert.ok(start !== -1, `${name} not found`);
  const rest = source.slice(start);
  const end = rest.indexOf('\n}\n');
  return rest.slice(0, end === -1 ? rest.length : end);
}

test('a SteamDB cover page that lists nothing is cached as the answer it is', () => {
  const covers = sliceFunction('async function fetchSteamDbAssets');
  const write = covers.indexOf('fs.writeFileSync(cacheFile');
  assert.ok(write !== -1, 'the scrape must persist its result');
  const guard = covers.slice(covers.lastIndexOf('if (', write), write);
  assert.ok(
    !/urls\.length/.test(guard),
    'the cache write must not be conditional on finding assets - an empty list is a real answer and re-scraping it costs 8s a game, every scan'
  );
  assert.ok(guard.includes('generation === artworkCacheGeneration'), 'but a cleared cache must still discard an in-flight result');
});

test('an empty SteamDB answer is asked again after a week, a full one kept a month', async () => {
  const DAY = 24 * 60 * 60 * 1000;
  const asksAgain = async (cached, ageInDays) => {
    let asked = false;
    const { fetchSteamDbAssets } = lift(
      initSource,
      ['fetchSteamDbAssets'],
      {
        fs: { promises: { readFile: async () => JSON.stringify(cached), stat: async () => ({ mtimeMs: Date.now() - ageInDays * DAY }) } },
        userData: 'profile',
        artworkCacheGeneration: 0,
        dataLayout: { steamDbCoversFile: () => 'covers.json' },
        // Open: the visit stops here, once the cache was judged too old.
        steamdbCoversCircuit: { unavailable: () => (asked = true) },
      },
      ['steamdbCoversInFlight', 'STEAMDB_COVERS_TTL', 'STEAMDB_COVERS_MISS_TTL']
    );
    await fetchSteamDbAssets('480');
    return asked;
  };

  assert.equal(await asksAgain({ urls: [] }, 6), false);
  assert.equal(await asksAgain({ urls: [] }, 8), true);
  assert.equal(await asksAgain({ urls: ['cover'] }, 8), false);
  assert.equal(await asksAgain({ urls: ['cover'] }, 31), true);
});

test('a SteamDB page that refuses the visit is not remembered as a game without covers', async () => {
  const visit = async (status) => {
    const written = [];
    const visits = [];
    const page = {
      setUserAgent: async () => {},
      goto: async (url) => {
        visits.push(url);
        return { ok: () => status < 400, status: () => status };
      },
      waitForSelector: async () => {},
      evaluate: async () => ({ assets: '', full: '<title>Just a moment...</title>' }),
      close: async () => {},
    };
    const missing = async () => Promise.reject(new Error('ENOENT'));
    const { fetchSteamDbAssets } = lift(
      initSource,
      ['fetchSteamDbAssets'],
      {
        fs: { promises: { readFile: missing, stat: missing }, mkdirSync() {}, writeFileSync: (file) => written.push(file) },
        path,
        app: { getAppPath: () => path.join(__dirname, '..', '..', 'app') },
        require,
        userData: 'profile',
        artworkCacheGeneration: 0,
        dataLayout: { steamDbCoversFile: () => 'covers.json' },
        STEAMDB_COVERS_COOLDOWN_MS: 60000,
        steamdbCoversCircuit: createNetworkCircuit(),
        steamdbCoversQueue: Promise.resolve(),
        acquirePuppeteerSlot: async () => () => {},
        startPuppeteer: async () => ({ context: { newPage: async () => page } }),
        blockHeavyResources: async () => {},
        debug: { log() {} },
      },
      ['steamdbCoversInFlight']
    );
    const { failed } = await fetchSteamDbAssets('480');
    await fetchSteamDbAssets('570');
    return { failed: failed === true, written: written.length, visits: visits.length };
  };

  assert.deepEqual(await visit(403), { failed: true, written: 0, visits: 1 }, 'and the next game is not asked right after');
  assert.deepEqual(await visit(200), { failed: false, written: 2, visits: 2 });
});

test('the SteamDB cover scrape has its own breaker and only a reached page writes a miss', () => {
  const covers = sliceFunction('async function fetchSteamDbAssets');
  const guardAt = covers.indexOf('steamdbCoversCircuit.unavailable()');
  const scrapeAt = covers.indexOf('const scrape =');
  assert.ok(guardAt !== -1 && guardAt < scrapeAt, 'an unreachable host must be answered from the breaker, not by opening a page per game');

  const failure = covers.slice(covers.indexOf('} catch (err) {'));
  assert.ok(failure.includes('steamdbCoversCircuit.recordFailure(err)'), 'a failed navigation opens it');
  assert.ok(!failure.includes('writeFileSync'), 'and must never write a miss - a navigation that never landed proves nothing about the game');
});

test('a refused store lookup is never parsed as a schema, and stops being asked', async () => {
  let reply;
  let asked = 0;
  let failures = 0;
  const { fetchStoreAppDetails } = lift(initSource, ['fetchStoreAppDetails'], {
    storeAppDetailsCircuit: { unavailable: () => failures >= 3, recordFailure: () => void (failures += 1), recordSuccess: () => {} },
    steamGates: { store: { run: (task) => task() } },
    fetch: async () => ((asked += 1), reply),
    STEAM_KEYLESS_TIMEOUT_MS: 1000,
    STORE_APPDETAILS_COOLDOWN_MS: 60000,
    debug: { log: () => {} },
  });
  const answer = (ok, type, json) => ({ ok, status: ok ? 200 : 429, headers: { get: () => type }, json });
  const unanswered = { data: null, answered: false };
  for (const refused of [
    answer(false, 'application/json', async () => ({})),
    answer(true, 'text/html', async () => ({})),
    // A throttled call answers with a bare null body: dereferencing it was 162 TypeErrors.
    answer(true, 'application/json', async () => null),
  ]) {
    reply = refused;
    assert.deepEqual(await fetchStoreAppDetails(480), unanswered);
  }
  assert.equal(failures, 3, 'each refusal counts towards the breaker');
  assert.deepEqual(await fetchStoreAppDetails(480), unanswered);
  assert.equal(asked, 3, 'an open breaker stops the calls');
});

test('concurrent identical metadata lookups share one answer, each caller with its own copy', async () => {
  const asked = [];
  const { getSteamData } = lift(
    initSource,
    ['getSteamData', 'copySteamData'],
    { resolveSteamData: async (request) => (asked.push(request.type), { name: 'Game' }) },
    ['COALESCED_STEAM_TYPES', 'steamDataInFlight']
  );
  const request = { type: 'name', appid: '480' };
  const [first, second] = await Promise.all([getSteamData(request), getSteamData(request)]);
  assert.deepEqual(asked, ['name']);
  assert.notEqual(first, second, 'callers mutate what they receive');
  await getSteamData(request);
  assert.equal(asked.length, 2, 'the answer is shared only while in flight');
  // 'user' depends on which profile is asked.
  await Promise.all([getSteamData({ type: 'user', appid: '480' }), getSteamData({ type: 'user', appid: '480' })]);
  assert.equal(asked.length, 4);
});

test('SteamGridDB gets the same breaker treatment as the Steam hosts', () => {
  assert.ok(initSource.includes('sgdbCircuit = createNetworkCircuit('), 'artwork is requested per game; offline that is one timeout each');
  assert.ok(initSource.includes('shouldCount: isSteamTransportFailure'), 'only transport failures count - an HTTP answer means the host is up');

  const byAppid = sliceFunction('async function fetchSteamGridDbGameIdBySteamAppid');
  assert.ok(byAppid.includes('steamGridDbUnavailable()'), 'the appid lookup must consult the breaker');
  assert.ok(
    byAppid.includes('{ value: null, networkError: true }'),
    'and report the skip as the network error it is, so the caller keeps the tile recoverable'
  );
  assert.ok(byAppid.includes('sgdbCircuit.recordSuccess()'), 'a reachable host closes it again');
});

test('clearing caches retries every host immediately', () => {
  const reset = sliceFunction('function resetArtworkLookupCaches');
  for (const circuit of ['resetSteamTransportCircuit()', 'sgdbCircuit.reset()', 'steamdbCoversCircuit.reset()']) {
    assert.ok(reset.includes(circuit), `clearing caches is an explicit request to try again - ${circuit} must run`);
  }
});

/*
  Measured on a real cold scan of a 215-game library: all eight scan workers blocked on Steam's
  product info at the same instant and were killed together by the 30s per-game budget - 24 real
  installs reduced to provisional tiles in one run, then stalled again on the next scan. Nothing on
  our side bounded that call.
*/
test('product info cannot hold a scan worker indefinitely', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let failures = 0;
  const { fetchSteamProductInfo } = lift(initSource, ['fetchSteamProductInfo'], {
    productInfoCircuit: { unavailable: () => failures >= 1, recordFailure: () => void (failures += 1), recordSuccess: () => {} },
    steamSession: { use: () => new Promise(() => {}) },
    STEAM_PRODUCT_INFO_TIMEOUT_MS: 12000,
    STEAM_PRODUCT_INFO_COOLDOWN_MS: 60000,
    debug: { log: () => {} },
  });
  const pending = fetchSteamProductInfo(480);
  t.mock.timers.tick(12000);
  assert.equal(await pending, null, 'a connection that never answers ends on the deadline');
  assert.equal(failures, 1);
  assert.equal(await fetchSteamProductInfo(480), null, 'and is not asked again while the breaker is open');
});

test('the per-game deadline stays comfortably above the lookups it contains', () => {
  const budget = 30000; // GAME_LOAD_TIMEOUT_MS in app/parser/achievements.js
  const numeric = (name) => {
    const match = new RegExp(`const ${name} = ([0-9]+)`).exec(initSource);
    assert.ok(match, `${name} must be a plain millisecond literal so this bound can be read`);
    return Number(match[1]);
  };
  for (const name of ['STEAM_PRODUCT_INFO_TIMEOUT_MS', 'STEAM_KEYLESS_TIMEOUT_MS', 'SGDB_FETCH_TIMEOUT_MS']) {
    assert.ok(numeric(name) < budget / 2, `${name} must leave room for the rest of the chain inside the 30s per-game budget`);
  }
});
