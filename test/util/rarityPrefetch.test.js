'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  prefetchRouteOf,
  prefetchRarity,
  createExophaseMissStore,
  exophaseSummaryLine,
  EXOPHASE_PREFETCH_GAP_MS,
  EXOPHASE_MISS_TTL_MS,
} = require('../../app/util/rarityPrefetch.js');

function game(appid, source, unlocked = true) {
  return { appid, name: `Game ${appid}`, source, achievement: { list: [{ name: 'a', Achieved: unlocked }, { name: 'b', Achieved: false }] } };
}

const emulatorContext = (g) => ({ kind: 'emulator', source: g.source, cacheId: String(g.appid) });
const steamContext = (g) => ({ kind: 'steam', appid: String(g.appid), cacheId: String(g.appid) });

function memoryMisses() {
  const keys = new Set();
  return { has: (key) => keys.has(key), add: (key) => keys.add(key), keys };
}

function deps(overrides = {}) {
  const waits = [];
  const asked = [];
  return {
    waits,
    asked,
    contextOf: (g) => (g.source === 'Steam' ? steamContext(g) : emulatorContext(g)),
    hasSidecar: () => false,
    tried: new Set(),
    misses: memoryMisses(),
    fetchRates: async (g) => (asked.push(g.appid), { entries: [{ name: 'a', percent: 12 }] }),
    exophaseUnavailable: () => '',
    wait: async (ms) => waits.push(ms),
    ...overrides,
  };
}

test('console sources whose rates come from Exophase are prefetched, Xbox PC and unlockless games are not', () => {
  for (const source of ['Xbox 360 Profile', 'Xenia Emulator', 'RPCS3 Emulator', 'ShadPS4 Emulator']) {
    assert.equal(prefetchRouteOf(game('X1', source), emulatorContext(game('X1', source))), 'exophase', source);
  }
  assert.equal(prefetchRouteOf(game('X1', 'Xenia Emulator', false), emulatorContext(game('X1', 'Xenia Emulator'))), '');
  assert.equal(prefetchRouteOf(game('X1', 'Xbox (PC)'), { kind: 'xbox' }), '');
  assert.equal(prefetchRouteOf(game('X1', 'xlivelessness'), { kind: 'emulator', source: 'xlivelessness', cacheId: 'X1' }), '');
  assert.equal(prefetchRouteOf(game(480, 'Steam'), steamContext(game(480, 'Steam'))), 'direct');
});

test('an Exophase game is fetched under the game appid the game page and overlay read', async () => {
  const d = deps();
  const summary = await prefetchRarity([game('4D5307E6', 'Xbox 360 Profile')], d);
  assert.deepEqual(summary.fetchedIds, ['4D5307E6']);
  assert.deepEqual(d.waits, [EXOPHASE_PREFETCH_GAP_MS]);
});

test('a pause stops the Exophase part of the run and leaves the cut game for the next run', async () => {
  let paused = '';
  const d = deps({
    fetchRates: async (g) => {
      d.asked.push(g.appid);
      paused = 'paused';
      return { entries: [], error: new Error('Exophase answered 403') };
    },
    exophaseUnavailable: () => paused,
  });
  const games = [game('A', 'Xenia Emulator'), game('B', 'RPCS3 Emulator'), game(480, 'Steam'), game('C', 'Xbox 360 Profile')];
  const summary = await prefetchRarity(games, d);
  assert.deepEqual(d.asked, ['A', 480]);
  assert.equal(summary.exophase.stopped, 'paused');
  assert.equal(d.tried.has('A'), false);
  assert.equal(d.misses.keys.size, 0);
  assert.match(exophaseSummaryLine(summary), /stopped, Exophase paused/);
});

test('an unreachable Exophase is not asked at all', async () => {
  const d = deps({ exophaseUnavailable: () => 'unreachable' });
  const summary = await prefetchRarity([game('A', 'Xenia Emulator'), game('B', 'Xenia Emulator')], d);
  assert.deepEqual(d.asked, []);
  assert.deepEqual(d.waits, []);
  assert.equal(summary.exophase.stopped, 'unreachable');
});

test('a list Exophase does not have is remembered; a failed lookup is not', async () => {
  const d = deps({
    fetchRates: async (g) => (g.appid === 'NOLIST' ? { entries: [] } : { entries: [], error: new Error('browser failed') }),
  });
  const summary = await prefetchRarity([game('NOLIST', 'Xenia Emulator'), game('FAIL', 'Xenia Emulator')], d);
  assert.deepEqual([...d.misses.keys], ['NOLIST']);
  assert.equal(summary.exophase.noList, 1);
  assert.equal(summary.exophase.failed, 1);

  const next = deps({ misses: d.misses });
  const again = await prefetchRarity([game('NOLIST', 'Xenia Emulator'), game('FAIL', 'Xenia Emulator')], next);
  assert.deepEqual(next.asked, ['FAIL']);
  assert.equal(again.exophase.knownMiss, 1);
});

// The first run comes seconds after the start, which with Windows is often before the network.
test('a Steam game asked for offline is asked again by the next run, a refused one is not', async () => {
  const errors = { 480: new TypeError('fetch failed'), 481: new Error('HTTP 403') };
  const d = deps({ fetchRates: async (g) => (d.asked.push(g.appid), { entries: [], error: errors[g.appid] }) });
  const games = [game(480, 'Steam'), game(481, 'Steam')];
  await prefetchRarity(games, d);
  await prefetchRarity(games, d);
  assert.deepEqual(d.asked, [480, 481, 480]);
});

test('games with rates on disk or already tried this session are skipped', async () => {
  const d = deps({ hasSidecar: (id) => id === 'ONDISK' });
  d.tried.add('TRIED');
  const summary = await prefetchRarity([game('ONDISK', 'Xenia Emulator'), game('TRIED', 'Xenia Emulator')], d);
  assert.deepEqual(d.asked, []);
  assert.equal(exophaseSummaryLine(summary), '');
});

test('the no-list memory expires after its lifetime', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aw-exophase-miss-')), 'misses.json');
  let clock = 1000;
  createExophaseMissStore({ file, now: () => clock }).add('4D5307E6');
  assert.equal(createExophaseMissStore({ file, now: () => clock }).has('4D5307E6'), true);
  clock += EXOPHASE_MISS_TTL_MS + 1;
  assert.equal(createExophaseMissStore({ file, now: () => clock }).has('4D5307E6'), false);
});
