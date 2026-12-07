'use strict';

// #269: the icon cache prune walked thousands of files synchronously on the main process (about
// 3 s on a cold disk). It is asynchronous now, with the same plan, and gives way to a game.

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { pruneIconCache } = require('../../app/util/iconCache.js');

// Three appid folders of 60, 30 and 30 bytes, accessed in that order (oldest first).
function makeCache() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-icon-prune-'));
  const folders = [
    ['old', 60, 1000],
    ['mid', 30, 2000],
    ['new', 30, 3000],
  ];
  for (const [name, size, seconds] of folders) {
    const dir = path.join(root, name);
    fs.mkdirSync(path.join(dir, 'nested'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'a.jpg'), Buffer.alloc(size - 10));
    fs.writeFileSync(path.join(dir, 'nested', 'b.jpg'), Buffer.alloc(10));
    fs.utimesSync(dir, seconds, seconds);
  }
  fs.writeFileSync(path.join(root, 'stray.json'), '{}');
  return root;
}

test('the prune is asynchronous and keeps the least recently used folders under the cap', async () => {
  const root = makeCache();
  try {
    const pending = pruneIconCache(root, 50);
    assert.ok(pending instanceof Promise, 'the caller is not held while the disk is read');
    const result = await pending;
    assert.deepEqual(
      { ...result, deleted: result.deleted.map((dir) => path.basename(dir)) },
      { before: 120, after: 30, freed: 90, count: 2, deleted: ['old', 'mid'], stopped: false }
    );
    assert.deepEqual(fs.readdirSync(root).sort(), ['new', 'stray.json']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a dry run or a cache under the cap deletes nothing', async () => {
  const root = makeCache();
  try {
    const dry = await pruneIconCache(root, 100, { dryRun: true });
    assert.equal(dry.count, 1);
    assert.equal(dry.freed, 60);
    const under = await pruneIconCache(root, 1000);
    assert.deepEqual(under, { before: 120, after: 120, freed: 0, count: 0, deleted: [], stopped: false });
    assert.equal(fs.readdirSync(root).length, 4);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a game starting during the walk abandons the pass before anything is deleted', async () => {
  const root = makeCache();
  try {
    let asked = 0;
    const result = await pruneIconCache(root, 0, { shouldStop: () => ++asked > 1 });
    assert.equal(result.stopped, true);
    assert.equal(result.count, 0);
    assert.equal(fs.readdirSync(root).length, 4);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a missing cache folder is an empty cache', async () => {
  const result = await pruneIconCache(path.join(os.tmpdir(), 'aw-icon-prune-missing-' + process.pid), 0);
  assert.deepEqual(result, { before: 0, after: 0, freed: 0, count: 0, deleted: [], stopped: false });
});
