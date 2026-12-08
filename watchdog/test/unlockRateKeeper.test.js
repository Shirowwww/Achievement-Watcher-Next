'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { keepUnlockRate, keepPayloadRate } = require('../util/unlockRateKeeper.js');
const { unlockRarity, createUnlockNotify } = require('../notification/notifyOptions.js');
const { readUnlockRarity } = require('../../app/util/unlockRarity.js');

const APPID = '3228180';
const WATCHING_SINCE = 1_800_000_000;
const TIME_TRESHOLD = 10;
const options = { achievement: {}, souvenir: null, notification: { platinum: false } };

function tempRoot(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-unlock-rate-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

/*
  The save loop's decision for one scan, as watchdog.js makes it: a row unlocked since the baseline
  pops only when it is fresh, and keeps its rate either way when it happened while watching.
*/
function replayScan({ baseline, save, readAt, rarityMap, root }) {
  const popped = [];
  for (const row of save) {
    const previous = baseline.find((entry) => entry.name === row.name) || { Achieved: false };
    if (previous.Achieved || !row.Achieved) continue;
    const popsNow = readAt - row.UnlockTime >= 0 && readAt - row.UnlockTime <= TIME_TRESHOLD;
    const { unlockRate } = unlockRarity(rarityMap.get(row.name), options);
    keepUnlockRate(
      { appid: APPID, source: 'Steam', name: row.name, rate: unlockRate, unlockTime: row.UnlockTime },
      { live: popsNow, since: WATCHING_SINCE, root }
    );
    if (popsNow) popped.push(row.name);
  }
  return popped;
}

test('a counter unlock written to the save minutes late keeps its rate next to a plain unlock (#273)', (t) => {
  const root = tempRoot(t);
  const readAt = WATCHING_SINCE + 3600;
  const rarityMap = new Map([
    ['MASTER', 73.44],
    ['IRON_ORE', 87.7],
  ]);
  const baseline = [
    { name: 'MASTER', Achieved: false, CurProgress: 2400, MaxProgress: 2500, UnlockTime: 0 },
    { name: 'IRON_ORE', Achieved: false, CurProgress: 0, MaxProgress: 0, UnlockTime: 0 },
  ];
  // The stat crossed 2500 five minutes before Steam flushed the stats file: too old to pop.
  const save = [
    { name: 'MASTER', Achieved: true, CurProgress: 2500, MaxProgress: 2500, UnlockTime: readAt - 300 },
    { name: 'IRON_ORE', Achieved: true, CurProgress: 0, MaxProgress: 0, UnlockTime: readAt - 2 },
  ];

  const popped = replayScan({ baseline, save, readAt, rarityMap, root });

  assert.deepEqual(popped, ['IRON_ORE']);
  const rates = readUnlockRarity([`manual-${APPID}`, APPID], { root });
  assert.deepEqual(rates.get('MASTER'), { percent: 73.4, at: readAt - 300 });
  assert.deepEqual(rates.get('IRON_ORE'), { percent: 87.7, at: readAt - 2 });
});

test('an unlock that does not pop and predates the Watchdog gets no rate', (t) => {
  const root = tempRoot(t);

  const kept = keepUnlockRate({ appid: APPID, name: 'OLD', rate: 50, unlockTime: WATCHING_SINCE - 86400 }, { since: WATCHING_SINCE, root });

  assert.equal(kept, false);
  assert.equal(readUnlockRarity(APPID, { root }).size, 0);
});

test('an unlock that pops keeps its rate whatever its stamp, as before', (t) => {
  const root = tempRoot(t);

  const kept = keepUnlockRate({ appid: APPID, name: 'SEEDED', rate: 12.5, unlockTime: WATCHING_SINCE - 86400 }, { live: true, since: WATCHING_SINCE, root });

  assert.equal(kept, true);
  assert.equal(readUnlockRarity(APPID, { root }).get('SEEDED').percent, 12.5);
});

test('no rate known at the unlock means nothing is recorded', (t) => {
  const root = tempRoot(t);

  const kept = keepUnlockRate({ appid: APPID, name: 'UNRATED', rate: null, unlockTime: WATCHING_SINCE + 5 }, { live: true, since: WATCHING_SINCE, root });

  assert.equal(kept, false);
  assert.equal(fs.existsSync(path.join(root, 'cfg', 'unlock-rarity.json')), false);
});

test('a live watcher unlock (Xbox PC, RetroAchievements) keeps its rate through the shared notify', async (t) => {
  const root = tempRoot(t);
  const notify = createUnlockNotify(async () => {}, {
    getOptions: () => options,
    report: () => {},
    keepRate: (payload) => keepPayloadRate(payload, { since: WATCHING_SINCE, root }),
  });

  await notify({ source: 'Xbox PC', appid: '1234', achievementName: 'a1', unlockRate: 4.3, time: WATCHING_SINCE + 60 }, {});
  await notify({ source: 'Xbox PC', appid: '1234', achievementName: 'a2', unlockRate: null, time: WATCHING_SINCE + 61 }, {});

  const rates = readUnlockRarity('1234', { root });
  assert.deepEqual([...rates.keys()], ['a1']);
  assert.equal(rates.get('a1').percent, 4.3);
});

test('the save loop keeps the rate before its popup gates, once', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'watchdog.js'), 'utf8');
  const loop = source.slice(source.indexOf('for (const i of platinumLastOrder(achievements'), source.indexOf("debug.warn('Outatime:'"));
  const keep = loop.indexOf('keepUnlockRate(');
  assert.ok(keep > loop.indexOf('reportUnlockToApp('), 'after the seeding skip, with the library report');
  assert.ok(keep < loop.indexOf('if (popsNow) {'), 'before the timestamp gate, or a late counter unlock loses it');
  assert.match(loop.slice(keep, loop.indexOf('if (popsNow) {')), /live: popsNow/);
  assert.equal(loop.split('keepUnlockRate(').length - 1, 1);
  assert.equal((source.match(/keepRate: keepWatcherRate/g) || []).length, 2, 'Xbox PC and the live watchers');
});
