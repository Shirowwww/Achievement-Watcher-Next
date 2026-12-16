'use strict';

/*
  A game that changes card takes its playtime with it, once: every scan asks again, so the move is
  noted in cfg/playtimeCarried.json and a later call only finishes what failed. Run on the registry
  path (Windows, reg.js replaced by a map that can refuse a write) and on cfg/playtime.json (Linux).
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

process.env.AW_USER_DATA = makeTempDir('aw-carry-userdata-');
const ROOT = 'Software/Achievement Watcher Next/Playtime/Steam/';
const FROM = 'recomplauncher-vodka';
const TO = 'meritline-gta6';

// reg.js as a map; `refuse(key, name)` makes one write fail as a locked key would.
const registry = new Map();
let refuse = () => false;
const regFile = require.resolve('../../app/util/reg.js');
require.cache[regFile] = {
  id: regFile,
  filename: regFile,
  loaded: true,
  exports: {
    readRegistryInteger: (hive, key, name) => (registry.get(key) || {})[name] ?? null,
    readRegistryIntegers: (hive, key, names) => Object.fromEntries(names.map((name) => [name, (registry.get(key) || {})[name] ?? null])),
    writeRegistryDword: async (hive, key, name, value) => {
      if (refuse(key, name)) throw new Error(`access denied: ${key}\\${name}`);
      registry.set(key, { ...registry.get(key), [name]: Number(value) });
    },
  },
};
const playtime = require('../../app/parser/playtime.js');
const playtimeFile = require('../../app/util/playtimeFile.js');

const counterFile = playtimeFile.playtimeFile(process.env.AW_USER_DATA);
const noteFile = path.join(process.env.AW_USER_DATA, 'cfg', 'playtimeCarried.json');
const platform = Object.getOwnPropertyDescriptor(process, 'platform');

function on(name, t) {
  Object.defineProperty(process, 'platform', { value: name });
  t.after(() => Object.defineProperty(process, 'platform', platform));
  registry.clear();
  refuse = () => false;
  fs.rmSync(path.join(process.env.AW_USER_DATA, 'cfg'), { recursive: true, force: true });
}

// The two stores behind one face: seed a game's counters, read its total.
const stores = {
  registry: {
    platform: 'win32',
    seed: (appid, { total, last, first }) => registry.set(ROOT + appid, { total, last, first }),
    total: (appid) => (registry.get(ROOT + appid) || {}).total || 0,
    failClear: () => {
      refuse = (key) => key === ROOT + FROM;
    },
  },
  file: {
    platform: 'linux',
    seed: (appid, counters) => playtimeFile.write(counterFile, appid, counters),
    total: (appid) => playtimeFile.read(counterFile, appid).total,
    failClear: () => {
      const write = playtimeFile.write;
      playtimeFile.write = (file, appid, counters) => {
        if (appid === FROM) throw new Error('EBUSY: the file is locked');
        return write(file, appid, counters);
      };
      return () => {
        playtimeFile.write = write;
      };
    },
  },
};

const scans = async (times) => {
  for (let scan = 0; scan < times; scan += 1) await playtime.carryOver(FROM, TO);
};

test('the sum of counters keeps the latest date and session and the earliest first launch', () => {
  assert.equal(playtime.carriedPlaytime({ total: 0, last: 0 }, { total: 50, last: 9 }), null);
  assert.deepEqual(playtime.carriedPlaytime({ total: 6240, last: 1765900000, first: 1765880000, session: 15 }, { total: 600, last: 1765800000, first: 1765700000, session: 300 }), {
    total: 6840,
    last: 1765900000,
    first: 1765700000,
    session: 15,
  });
});

for (const [name, store] of Object.entries(stores)) {
  test(`${name}: the playtime moves once across repeated scans`, async (t) => {
    on(store.platform, t);
    store.seed(FROM, { total: 6240, last: 1765900000, first: 1765880000 });
    store.seed(TO, { total: 120, last: 1765000000, first: 1764000000 });
    assert.equal(await playtime.carryOver(FROM, TO), true);
    await scans(3);
    assert.equal(store.total(TO), 6360);
    assert.equal(store.total(FROM), 0);
  });

  test(`${name}: a source that cannot be cleared is retried, never added again`, async (t) => {
    on(store.platform, t);
    store.seed(FROM, { total: 6240, last: 1765900000, first: 1765880000 });
    store.seed(TO, { total: 120, last: 1765000000, first: 1764000000 });
    const restore = store.failClear();
    await assert.rejects(playtime.carryOver(FROM, TO), /access denied|EBUSY/);
    await assert.rejects(playtime.carryOver(FROM, TO), /access denied|EBUSY/, 'still locked on the next scan');
    assert.equal(store.total(TO), 6360, 'added once while the clear keeps failing');
    if (restore) restore();
    refuse = () => false;
    await scans(2);
    assert.equal(store.total(TO), 6360);
    assert.equal(store.total(FROM), 0, 'cleared once the source can be written');
  });

  test(`${name}: time written to the source after the move is cleared, not added twice`, async (t) => {
    on(store.platform, t);
    store.seed(FROM, { total: 6240, last: 1765900000, first: 1765880000 });
    store.seed(TO, { total: 120, last: 1765000000, first: 1764000000 });
    await playtime.carryOver(FROM, TO);
    // A session still running on the old card when the move ran: the Watchdog added to what it read.
    store.seed(FROM, { total: 6240 + 900, last: 1765990000, first: 1765880000 });
    await scans(3);
    assert.equal(store.total(TO), 6360);
    assert.equal(store.total(FROM), 0);
  });

  test(`${name}: a target write that failed is finished by the next scan, once`, async (t) => {
    on(store.platform, t);
    store.seed(FROM, { total: 6240, last: 1765900000, first: 1765880000 });
    store.seed(TO, { total: 120, last: 1765000000, first: 1764000000 });
    if (name === 'registry') refuse = (key) => key === ROOT + TO;
    const write = playtimeFile.write;
    if (name === 'file') {
      playtimeFile.write = (file, appid, counters) => {
        if (appid === TO) throw new Error('EBUSY: the file is locked');
        return write(file, appid, counters);
      };
    }
    await assert.rejects(playtime.carryOver(FROM, TO));
    playtimeFile.write = write;
    refuse = () => false;
    assert.equal(store.total(FROM), 6240, 'nothing cleared before the target holds the sum');
    await scans(3);
    assert.equal(store.total(TO), 6360);
    assert.equal(store.total(FROM), 0);
    assert.equal(JSON.parse(fs.readFileSync(noteFile, 'utf8'))[FROM].state, 'applied');
  });
}

test('an unreadable note stops the move instead of letting it run twice', async (t) => {
  on('linux', t);
  stores.file.seed(FROM, { total: 60, last: 10 });
  fs.mkdirSync(path.dirname(noteFile), { recursive: true });
  fs.writeFileSync(noteFile, '{ truncated');
  await assert.rejects(playtime.carryOver(FROM, TO));
  assert.equal(stores.file.total(TO), 0);
});
