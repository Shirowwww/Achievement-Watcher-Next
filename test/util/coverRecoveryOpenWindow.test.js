'use strict';

// A window left open for days: a miss older than its lifetime is looked for again.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createCoverRecovery, createCoverMissStore, MISS_TTL_MS } = require('../../app/util/coverRecovery.js');

const MISSING = { path: null, source: null, reason: 'missing' };

const tempFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aw-cover-open-')), 'cover_misses.json');

test('a miss expires inside a window that stays open, and the cover is looked for again', async () => {
  let clock = 1000;
  const recovery = createCoverRecovery({ store: createCoverMissStore({ file: tempFile(), now: () => clock }) });
  let lookups = 0;
  const run = async () => (lookups += 1, MISSING);

  await recovery.resolve('portrait:1', {}, run);
  await recovery.resolve('portrait:1', {}, run);
  assert.equal(lookups, 1, 'inside the lifetime the miss is served');

  clock += MISS_TTL_MS + 1;
  await recovery.resolve('portrait:1', {}, run);

  assert.equal(lookups, 2);
});

test('the store reports a miss as gone once its lifetime has passed', () => {
  let clock = 1000;
  const store = createCoverMissStore({ file: tempFile(), now: () => clock });
  store.add('portrait:1');
  assert.equal(store.has('portrait:1'), true);

  clock += MISS_TTL_MS + 1;

  assert.equal(store.has('portrait:1'), false);
});
