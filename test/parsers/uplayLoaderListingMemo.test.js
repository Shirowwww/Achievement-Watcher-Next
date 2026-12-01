'use strict';

// Discovery asks every install whether it runs a Uplay R2 loader, a depth-4 walk of the same game
// tree the Goldberg walk has just listed. Read through the scan's listing memo, the second walk costs
// no disk read (#244).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const uplayR2Loader = require('../../app/parser/uplayR2Loader.js');
const dirCache = require('../../app/util/dirCache.js');

test('a Uplay loader search inside a scan reuses the folder listings the scan already read', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-uplay-memo-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const bin = path.join(root, 'Game', 'bin', 'x64');
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, 'uplay_r2_loader64.dll'), 'x');
  const gameDir = path.join(root, 'Game');

  const original = fs.readdirSync;
  let listings = 0;
  fs.readdirSync = function spied(...args) {
    listings += 1;
    return original.apply(this, args);
  };
  t.after(() => {
    fs.readdirSync = original;
  });

  await dirCache.withScope(async () => {
    const first = uplayR2Loader.detectEmulator(gameDir);
    const afterFirst = listings;
    const second = uplayR2Loader.detectEmulator(gameDir);
    assert.equal(first.type, 'uplayR2');
    assert.deepEqual(second, first);
    assert.equal(listings, afterFirst, 'the second search is served from the memo');
  });

  listings = 0;
  uplayR2Loader.detectEmulator(gameDir);
  assert.ok(listings > 0, 'outside a scan it reads the disk');
});
