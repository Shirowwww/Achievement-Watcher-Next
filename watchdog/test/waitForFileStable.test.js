'use strict';

const test = require('node:test');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const waitForFileStable = require('../util/waitForFileStable.js');

const tmp = (suffix) => path.join(os.tmpdir(), `aw-wffs-${process.pid}-${suffix}`);

test('waitForFileStable behaves as documented', async () => {
  await test('does not return until a file still being written has stopped growing', async () => {
    const file = tmp('growing.json');
    const chunk = '"a":1,';
    const total = 6;
    fs.writeFileSync(file, '{');
    // Writer appends on a cadence faster than the settle poll interval, then stops, so consecutive
    // samples keep differing until the last chunk lands. (Content assertion, not timing - a settle
    // that returned mid-write would observe fewer than `total` chunks.)
    let chunks = 0;
    const timer = setInterval(() => {
      chunks += 1;
      fs.appendFileSync(file, chunk);
      if (chunks >= total) clearInterval(timer);
    }, 20);

    await waitForFileStable(file, { intervalMs: 50, maxWaitMs: 3000 });

    clearInterval(timer);
    const got = fs.readFileSync(file, 'utf8');
    fs.rmSync(file, { force: true });
    const seen = (got.match(/"a":1,/g) || []).length;
    assert.strictEqual(seen, total, `settle returned mid-write: saw ${seen}/${total} chunks`);
  });

  await test('returns immediately (well under maxWait) for an already-stable file', async () => {
    const file = tmp('stable.json');
    fs.writeFileSync(file, '{"done":true}');
    const start = Date.now();
    await waitForFileStable(file, { intervalMs: 40, maxWaitMs: 2000 });
    const elapsed = Date.now() - start;
    fs.rmSync(file, { force: true });
    assert.ok(elapsed < 1000, `stable file should settle fast, took ${elapsed}ms`);
  });

  await test('waits for another program to let go of the file, though not for ever', async (t) => {
    const file = tmp('locked.json');
    fs.writeFileSync(file, '{}');
    const { open } = fs.promises;
    let refusals = 0;
    let locked = 3;
    t.mock.method(fs.promises, 'open', async (...args) => {
      if (locked <= 0) return open(...args);
      locked -= 1;
      refusals += 1;
      throw Object.assign(new Error('EBUSY: simulated'), { code: 'EBUSY' });
    });

    await waitForFileStable(file, { intervalMs: 10, maxWaitMs: 5000 });
    assert.strictEqual(refusals, 3, 'returned once it could be read');

    locked = Infinity;
    await waitForFileStable(file, { intervalMs: 10, maxWaitMs: 100, lockedMaxWaitMs: 200 });
    fs.rmSync(file, { force: true });
  });

  await test('a file held past the usual wait is waited for, and says how long it was held', async (t) => {
    const file = tmp('held.json');
    fs.writeFileSync(file, '{}');
    const { open } = fs.promises;
    const freeAt = Date.now() + 900;
    t.mock.method(fs.promises, 'open', async (...args) => {
      if (Date.now() >= freeAt) return open(...args);
      throw Object.assign(new Error('EBUSY: simulated'), { code: 'EBUSY' });
    });

    const heldMs = await waitForFileStable(file, { intervalMs: 10, maxWaitMs: 400 });
    assert.ok(Date.now() >= freeAt, 'returned only once it could be read');
    assert.ok(heldMs >= 700, `held ${heldMs}ms`);
    fs.rmSync(file, { force: true });
  });

  await test('bails out (does not hang) when the file does not exist', async () => {
    const start = Date.now();
    await waitForFileStable(tmp('missing.json'), { intervalMs: 40, maxWaitMs: 2000 });
    const elapsed = Date.now() - start;
    assert.ok(elapsed < 200, `missing file should return promptly, took ${elapsed}ms`);
  });
});
