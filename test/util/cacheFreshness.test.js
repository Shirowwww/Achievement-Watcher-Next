'use strict';

// A scan that runs on its own reads cached network data even past its lifetime; renewing it is the
// refresh pass's job (#269). With nothing cached, it still fetches.

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');

const cacheFreshness = require('../../app/util/cacheFreshness.js');
const steamAccount = require('../../app/parser/steamAccount.js');
const gamesInfosDatas = require('../../app/util/gamesInfosDatas.js');

const HOUR = 60 * 60 * 1000;

test('outside a scan every lifetime applies as before', () => {
  assert.equal(cacheFreshness.keepsExpired(), false);
  assert.equal(cacheFreshness.isFresh(HOUR, 2 * HOUR), true);
  assert.equal(cacheFreshness.isFresh(3 * HOUR, 2 * HOUR), false);
});

test('inside a scan that keeps expired copies, the mode follows every await and timer', async () => {
  const seen = await cacheFreshness.run(true, async () => {
    await new Promise((resolve) => setTimeout(resolve, 1));
    const later = await Promise.resolve().then(() => cacheFreshness.isFresh(3 * HOUR, 2 * HOUR));
    return { later, keeps: cacheFreshness.keepsExpired() };
  });
  assert.deepEqual(seen, { later: true, keeps: true });
  assert.equal(cacheFreshness.keepsExpired(), false, 'the mode ends with the scan');
});

test('a refreshing scan running beside an automatic one keeps its own mode', async () => {
  const both = await Promise.all([
    cacheFreshness.run(true, async () => {
      await new Promise((resolve) => setTimeout(resolve, 2));
      return cacheFreshness.keepsExpired();
    }),
    cacheFreshness.run(false, async () => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      return cacheFreshness.keepsExpired();
    }),
  ]);
  assert.deepEqual(both, [true, false]);
});

// Loads the module the way a window does; asking for AsyncLocalStorage there fails the test.
function loadInRenderer() {
  const file = require.resolve('../../app/util/cacheFreshness.js');
  const loaded = require.cache[file];
  const type = Object.getOwnPropertyDescriptor(process, 'type');
  const load = Module._load;
  delete require.cache[file];
  Object.defineProperty(process, 'type', { value: 'renderer', configurable: true });
  Module._load = function (request, ...rest) {
    assert.ok(!/^(node:)?async_hooks$/.test(request), 'AsyncLocalStorage crashes a window');
    return load.call(this, request, ...rest);
  };
  try {
    return require(file);
  } finally {
    Module._load = load;
    if (type) Object.defineProperty(process, 'type', type);
    else delete process.type;
    require.cache[file] = loaded;
  }
}

test('a window never reads AsyncLocalStorage, and its fallback scan still keeps expired copies', async () => {
  const inWindow = loadInRenderer();
  assert.equal(inWindow.isFresh(3 * HOUR, 2 * HOUR), false);
  const seen = await inWindow.run(true, async () => {
    await new Promise((resolve) => setTimeout(resolve, 1));
    return inWindow.isFresh(3 * HOUR, 2 * HOUR);
  });
  assert.equal(seen, true);
  assert.equal(inWindow.run(true, () => inWindow.keepsExpired()), true);
  assert.equal(inWindow.keepsExpired(), false, 'the mode ends with the scan');
});

test('in a window, a refreshing scan running beside an automatic one still renews', async () => {
  const inWindow = loadInRenderer();
  await inWindow.run(true, async () => {
    assert.equal(inWindow.run(false, () => inWindow.keepsExpired()), false);
    assert.equal(inWindow.keepsExpired(), true);
  });
});

test('in a window, a scan that fails ends its mode too', async () => {
  const inWindow = loadInRenderer();
  await assert.rejects(inWindow.run(true, async () => { throw new Error('scan failed'); }), /scan failed/);
  assert.throws(() => inWindow.run(true, () => { throw new Error('scan failed'); }), /scan failed/);
  assert.equal(inWindow.keepsExpired(), false);
});

function withLibraryCache(savedAt, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-cache-freshness-'));
  const cacheFile = path.join(dir, 'library.json');
  fs.writeFileSync(cacheFile, JSON.stringify({ version: steamAccount.LIBRARY_CACHE_VERSION, savedAt, steamid: '7656', owned: ['10'], family: [], names: {}, owners: {}, playtime: {} }));
  return Promise.resolve(fn(cacheFile)).finally(() => fs.rmSync(dir, { recursive: true, force: true }));
}

test('an automatic scan reads an expired Steam library without asking Steam; the refresh pass renews it', async () => {
  const now = Date.now();
  await withLibraryCache(now - 7 * HOUR, async (cacheFile) => {
    let fetched = 0;
    const fetchLibrary = async () => {
      fetched += 1;
      return { owned: ['10', '20'], family: [], names: new Map(), owners: new Map(), playtime: new Map() };
    };
    const kept = await cacheFreshness.run(true, () => steamAccount.loadLibrary({ cacheFile, steamid: '7656', fetchLibrary, now }));
    assert.equal(fetched, 0);
    assert.deepEqual([...kept.owned], ['10']);
    const renewed = await cacheFreshness.run(false, () => steamAccount.loadLibrary({ cacheFile, steamid: '7656', fetchLibrary, now }));
    assert.equal(fetched, 1);
    assert.deepEqual([...renewed.owned], ['10', '20']);
  });
});

test('with nothing cached, an automatic scan still fetches', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-cache-freshness-'));
  try {
    let fetched = 0;
    const library = await cacheFreshness.run(true, () =>
      steamAccount.loadLibrary({
        cacheFile: path.join(dir, 'library.json'),
        steamid: '7656',
        fetchLibrary: async () => {
          fetched += 1;
          return { owned: ['30'], family: [], names: new Map(), owners: new Map(), playtime: new Map() };
        },
      })
    );
    assert.equal(fetched, 1);
    assert.deepEqual([...library.owned], ['30']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('an expired "not in the repository" answer is honoured by an automatic scan and retried by the pass', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-cache-freshness-'));
  try {
    const miss = path.join(dir, 'steam_cache', 'games-infos-datas', 'steam', '10.json.miss');
    fs.mkdirSync(path.dirname(miss), { recursive: true });
    fs.writeFileSync(miss, '');
    const old = (Date.now() - gamesInfosDatas.TTL_MS - HOUR) / 1000;
    fs.utimesSync(miss, old, old);
    let asked = 0;
    const getJson = async () => {
      asked += 1;
      return { ok: true };
    };
    assert.equal(await cacheFreshness.run(true, () => gamesInfosDatas.readJson('steam/10.json', { cacheDir: dir, getJson })), null);
    assert.equal(asked, 0);
    await cacheFreshness.run(false, () => gamesInfosDatas.readJson('steam/10.json', { cacheDir: dir, getJson }));
    assert.equal(asked, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
