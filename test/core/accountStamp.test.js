'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { isDue, stampTime, createRetries, RETRY_MS } = require('../../app/util/accountStamp.js');

const EVERY = 6 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 24);
const dueIn = (result) => stampTime(result, EVERY, NOW) + EVERY - NOW;

test('a complete import waits the full period', () => {
  assert.equal(dueIn({ historyTotal: 12, failed: 0 }), EVERY);
  assert.equal(dueIn({ total: 3, failed: 0, rateLimited: false }), EVERY);
});

test('an import that found nothing, failed in part or was rate limited is due again in an hour', () => {
  assert.equal(dueIn({ historyTotal: 0, failed: 0 }), RETRY_MS);
  assert.equal(dueIn({ historyTotal: 12, failed: 1 }), RETRY_MS);
  assert.equal(dueIn({ total: 3, failed: 0, rateLimited: true }), RETRY_MS);
  assert.equal(dueIn(undefined), RETRY_MS);
});

test('a bad import is retried once per account, after its stamp has expired', async () => {
  const timers = [];
  const logs = [];
  let runs = 0;
  const retryLater = createRetries({ setTimer: (fn, ms) => void timers.push({ fn, ms }), log: (line) => logs.push(line) });
  const job = async () => {
    runs += 1;
    throw new Error('offline');
  };
  retryLater('xbox', job);
  retryLater('xbox', job);
  retryLater('psn', async () => {});
  assert.equal(timers.length, 2);
  assert.ok(NOW + timers[0].ms - stampTime({ failed: 1 }, EVERY, NOW) > EVERY);
  timers[0].fn();
  await new Promise(setImmediate);
  assert.equal(runs, 1);
  assert.deepEqual(logs, ['[accounts] xbox retry failed: offline']);
});

test('an import stamped while the clock was ahead is due again', () => {
  assert.equal(isDue(NOW - EVERY + 1, EVERY, NOW), false);
  assert.equal(isDue(NOW - EVERY, EVERY, NOW), true);
  assert.equal(isDue(NOW + 60 * 1000, EVERY, NOW), false, 'a minute of drift is no reason to ask');
  assert.equal(isDue(NOW + 365 * 24 * 60 * 60 * 1000, EVERY, NOW), true);
  assert.equal(isDue(undefined, EVERY, NOW), true);
});
