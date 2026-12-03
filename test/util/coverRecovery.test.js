'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createCoverRecovery, createCoverMissStore, MISS_TTL_MS } = require('../../app/util/coverRecovery.js');

const MISSING = { path: null, source: null, reason: 'missing' };
const FAILED = { path: null, source: null, reason: 'failed' };

function tempFile() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aw-cover-miss-')), 'steam_cache', 'cover_misses.json');
}

// A new instance on the same file is a new window opening: nothing survives but the disk.
function opening(file, now) {
  return createCoverRecovery({ store: createCoverMissStore({ file, now }) });
}

test('a game every source answered "none" for costs no lookup at the next opening', async () => {
  const file = tempFile();
  let lookups = 0;
  const run = async () => (lookups += 1, MISSING);
  assert.equal((await opening(file).resolve('portrait:4437370', {}, run)).reason, 'missing');
  assert.equal((await opening(file).resolve('portrait:4437370', {}, run)).reason, 'missing');
  assert.equal(lookups, 1);
});

test('a failure is retried: at once in the session, and at the next opening', async () => {
  const file = tempFile();
  let lookups = 0;
  const run = async () => (lookups += 1, FAILED);
  const recovery = opening(file);
  await recovery.resolve('portrait:1', {}, run);
  await recovery.resolve('portrait:1', {}, run);
  await opening(file).resolve('portrait:1', {}, run);
  assert.equal(lookups, 3);
});

test('two concurrent requests for one id run one lookup', async () => {
  let lookups = 0;
  const run = async () => (lookups += 1, await new Promise((resolve) => setImmediate(resolve)), MISSING);
  const recovery = opening(tempFile());
  const [first, second] = await Promise.all([recovery.resolve('portrait:7', {}, run), recovery.resolve('portrait:7', {}, run)]);
  assert.equal(lookups, 1);
  assert.equal(first, second);
});

test('a found cover is never remembered as a miss', async () => {
  const file = tempFile();
  const found = { path: 'C:/cover.jpg', source: 'https://x/y.jpg', reason: null };
  await opening(file).resolve('portrait:2', {}, async () => found);
  assert.equal(createCoverMissStore({ file }).has('portrait:2'), false);
});

test('a forced retry ignores the remembered miss', async () => {
  const file = tempFile();
  let lookups = 0;
  const run = async () => (lookups += 1, MISSING);
  await opening(file).resolve('portrait:3', {}, run);
  await opening(file).resolve('portrait:3', { force: true }, run);
  assert.equal(lookups, 2);
});

test('a miss expires after its time to live, and clear forgets all of them', async () => {
  const file = tempFile();
  let at = 1000;
  const store = createCoverMissStore({ file, now: () => at });
  store.add('landscape:5');
  at += MISS_TTL_MS - 1;
  assert.equal(createCoverMissStore({ file, now: () => at }).has('landscape:5'), true);
  at += 2;
  assert.equal(createCoverMissStore({ file, now: () => at }).has('landscape:5'), false);
  store.add('landscape:6');
  store.clear();
  assert.equal(createCoverMissStore({ file }).has('landscape:6'), false);
});

test('a corrupt memo reads as empty and a rejected lookup is not remembered', async () => {
  const file = tempFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '{not json');
  const recovery = opening(file);
  await assert.rejects(recovery.resolve('portrait:9', {}, async () => { throw new Error('boom'); }));
  let lookups = 0;
  await recovery.resolve('portrait:9', {}, async () => (lookups += 1, FAILED));
  assert.equal(lookups, 1);
});
