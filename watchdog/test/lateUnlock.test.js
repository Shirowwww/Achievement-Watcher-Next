'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createReadMemory, isObservedLateUnlock, LATE_SLACK_S, MAX_LATE_S } = require('../util/lateUnlock.js');
const { keepUnlockRate } = require('../util/unlockRateKeeper.js');
const notificationDedup = require('../util/notificationDedup.js');
const { readUnlockRarity } = require('../../app/util/unlockRarity.js');

const TIME_TRESHOLD = 10;
const FILE = 'C:/Steam/appcache/stats/UserGameStats_1_3228180.bin';
const T0 = 1_900_000_000;

function tempRoot(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-late-unlock-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function row(name, unlockTime) {
  return unlockTime ? { name, Achieved: true, UnlockTime: unlockTime } : { name, Achieved: false, UnlockTime: 0 };
}

/*
  One read of a save file, as the save loop in watchdog.js makes it: the previous read is taken,
  this one remembered, then each row unlocked since the baseline pops when fresh or seen late.
*/
function makeWatchdog({ appid, root, baseline = [] }) {
  const memory = createReadMemory();
  let cache = baseline;
  return function read(save, readAt) {
    const previousRead = memory.previous(FILE);
    memory.remember(FILE, readAt, save.filter((a) => !a.Achieved).map((a) => a.name));
    const result = { notified: [], late: [], live: [] };
    for (const ach of save) {
      const previous = cache.find((entry) => entry.name === ach.name) || { Achieved: false };
      if (previous.Achieved || !ach.Achieved) continue;
      const elapsed = readAt - ach.UnlockTime;
      const inTime = elapsed >= 0 && elapsed <= TIME_TRESHOLD;
      const lateButSeen = !inTime && isObservedLateUnlock(previousRead, ach.name, ach.UnlockTime, readAt);
      if (lateButSeen) result.late.push(`late unlock accepted (written ${elapsed}s after): ${ach.name}`);
      const popsNow = inTime || lateButSeen;
      keepUnlockRate({ appid, source: 'Steam', name: ach.name, rate: 42.5, unlockTime: ach.UnlockTime }, { live: popsNow, since: Infinity, root });
      if (popsNow) result.live.push(ach.name);
      if (popsNow && notificationDedup.shouldNotify({ appid, achievementName: ach.name }, readAt * 1000)) result.notified.push(ach.name);
    }
    cache = save;
    return result;
  };
}

test('a counter unlock Steam writes 290 s late is notified once when the last read saw it locked (#273)', (t) => {
  const root = tempRoot(t);
  const read = makeWatchdog({ appid: 'late-1', root, baseline: [row('CLICK_MAGE')] });

  const first = read([row('WOOD', T0 - 86400), row('CLICK_MAGE')], T0);
  assert.deepEqual(first.notified, []);

  const second = read([row('WOOD', T0 - 86400), row('CLICK_MAGE', T0 + 300 - 290)], T0 + 300);
  assert.deepEqual(second.notified, ['CLICK_MAGE']);
  assert.deepEqual(second.late, ['late unlock accepted (written 290s after): CLICK_MAGE']);
  // Counted as live, so its rate at unlock is kept even with nothing allowed by the watching-since rule.
  assert.equal(readUnlockRarity('late-1', { root }).get('CLICK_MAGE').percent, 42.5);

  const again = read([row('WOOD', T0 - 86400), row('CLICK_MAGE', T0 + 10)], T0 + 600);
  assert.deepEqual(again.notified, [], 'the same file read again does not notify twice');
});

test('a second read racing the baseline save does not take its own previous read for a late unlock', () => {
  const memory = createReadMemory();
  memory.remember(FILE, T0, ['CLICK_MAGE']);
  memory.remember(FILE, T0 + 300, []);
  assert.equal(isObservedLateUnlock(memory.previous(FILE), 'CLICK_MAGE', T0 + 10, T0 + 301), false);
});

test('the first read after the Watchdog starts never announces an old unlock', (t) => {
  const root = tempRoot(t);
  const read = makeWatchdog({ appid: 'late-2', root, baseline: [row('CLICK_MAGE')] });
  const first = read([row('CLICK_MAGE', T0 - 290)], T0);
  assert.deepEqual(first.notified, []);
  assert.deepEqual(first.late, []);
  assert.equal(readUnlockRarity('late-2', { root }).has('CLICK_MAGE'), false);
});

test('a late unlock is not accepted when the last read did not see it locked', () => {
  const memory = createReadMemory();
  memory.remember(FILE, T0, ['OTHER']);
  assert.equal(isObservedLateUnlock(memory.previous(FILE), 'CLICK_MAGE', T0 + 10, T0 + 300), false);
});

test('a late unlock older than the previous read, beyond the slack, is not fresh', () => {
  const memory = createReadMemory();
  memory.remember(FILE, T0, ['CLICK_MAGE']);
  const previous = memory.previous(FILE);
  assert.equal(isObservedLateUnlock(previous, 'CLICK_MAGE', T0 - LATE_SLACK_S, T0 + 300), true);
  assert.equal(isObservedLateUnlock(previous, 'CLICK_MAGE', T0 - LATE_SLACK_S - 1, T0 + 300), false);
});

test('an unlock synced in long after it was earned is not announced however it was observed', () => {
  const memory = createReadMemory();
  memory.remember(FILE, T0, ['CLICK_MAGE']);
  const previous = memory.previous(FILE);
  assert.equal(isObservedLateUnlock(previous, 'CLICK_MAGE', T0 + 60, T0 + 60 + MAX_LATE_S), true);
  assert.equal(isObservedLateUnlock(previous, 'CLICK_MAGE', T0 + 60, T0 + 61 + MAX_LATE_S), false);
});

test('an unlock time missing or ahead of the read is left to the existing rules', () => {
  const memory = createReadMemory();
  memory.remember(FILE, T0, ['CLICK_MAGE']);
  const previous = memory.previous(FILE);
  assert.equal(isObservedLateUnlock(previous, 'CLICK_MAGE', 0, T0 + 300), false);
  assert.equal(isObservedLateUnlock(previous, 'CLICK_MAGE', T0 + 400, T0 + 300), false);
  assert.equal(isObservedLateUnlock(undefined, 'CLICK_MAGE', T0 + 10, T0 + 300), false);
});

test('watchdog.js takes the previous read before remembering this one, and lets a late unlock pop', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'watchdog.js'), 'utf8');
  const previous = source.indexOf('const previousRead = previousSaveReads.previous(readKey);');
  const remember = source.indexOf('previousSaveReads.remember(');
  const loop = source.indexOf('for (const i of platinumLastOrder(achievements');
  assert.ok(previous > 0 && previous < remember && remember < loop);
  const gate = source.slice(loop, source.indexOf("debug.warn('Outatime:'"));
  assert.match(gate, /isObservedLateUnlock\(previousRead, ach\.name, achievements\[i\]\.UnlockTime, readAt\.unix\(\)\)/);
  assert.match(gate, /late unlock accepted \(written \$\{elapsedTime\}s after\)/);
  const pops = gate.slice(gate.indexOf('const popsNow ='), gate.indexOf('keepUnlockRate('));
  assert.match(pops, /lateButSeen \|\|/);
  assert.ok(gate.indexOf('notificationDedup.shouldNotify') > gate.indexOf('if (popsNow) {'), 'a late unlock goes through the dedupe too');
});
