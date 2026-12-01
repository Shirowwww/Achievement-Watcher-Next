'use strict';

// One scan asked the same game folder for its crack loader up to four times (discovery, the game's
// load, its emulator check), and with no loader found each ask walked up to 400 subfolders: tens of
// thousands of folder reads per scan on a library of hard drives (#244).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const crackLoaderDetect = require('../../app/util/crackLoaderDetect.js');

const SCAN = { scanMemo: true };

function gameWithDeepTree() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-crack-memo-'));
  const gameDir = path.join(root, 'Game');
  for (let i = 0; i < 4; i++) fs.mkdirSync(path.join(gameDir, 'data', `pack${i}`, 'deeper'), { recursive: true });
  fs.writeFileSync(path.join(gameDir, 'Game.exe'), 'x');
  return { root, gameDir };
}

function countListings(gameDir, run) {
  const original = fs.readdirSync;
  const key = path.resolve(gameDir).toLowerCase();
  let listings = 0;
  fs.readdirSync = function spied(dir, ...rest) {
    if (path.resolve(String(dir)).toLowerCase().startsWith(key)) listings += 1;
    return original.call(this, dir, ...rest);
  };
  try {
    run();
  } finally {
    fs.readdirSync = original;
  }
  return listings;
}

test("inside a scan memo the scan's own asks search a folder once, however often they ask", (t) => {
  const { root, gameDir } = gameWithDeepTree();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const once = countListings(gameDir, () => crackLoaderDetect.detectWorkingCrackLoader(gameDir));
  assert.ok(once > 1, 'the search walks the tree');

  const memoized = countListings(gameDir, () =>
    crackLoaderDetect.withScanMemo(() => {
      for (let i = 0; i < 4; i++) assert.equal(crackLoaderDetect.detectWorkingCrackLoader(gameDir, SCAN), null);
    })
  );
  assert.equal(memoized, once, 'four asks cost one search');
});

test('an ask that is not the scan reads the disk even while a scan holds the memo', (t) => {
  // A repair checking the folder it just wrote, or a window sharing the process with a local scan.
  const { root, gameDir } = gameWithDeepTree();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const once = countListings(gameDir, () => crackLoaderDetect.detectWorkingCrackLoader(gameDir));
  let duringScan = 0;
  crackLoaderDetect.withScanMemo(() => {
    crackLoaderDetect.detectWorkingCrackLoader(gameDir, SCAN);
    duringScan = countListings(gameDir, () => {
      crackLoaderDetect.detectWorkingCrackLoader(gameDir);
      crackLoaderDetect.detectWorkingCrackLoader(gameDir);
    });
  });
  assert.equal(duringScan, 2 * once);
});

test('outside a scan memo every ask reads the folder again, so a change made since is seen', (t) => {
  const { root, gameDir } = gameWithDeepTree();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  crackLoaderDetect.withScanMemo(() => crackLoaderDetect.detectWorkingCrackLoader(gameDir, SCAN));
  const once = countListings(gameDir, () => crackLoaderDetect.detectWorkingCrackLoader(gameDir, SCAN));
  const twice = countListings(gameDir, () => {
    crackLoaderDetect.detectWorkingCrackLoader(gameDir, SCAN);
    crackLoaderDetect.detectWorkingCrackLoader(gameDir, SCAN);
  });
  assert.equal(twice, 2 * once);
});

test('an async scan keeps the memo until it settles, and nested scopes share it', async (t) => {
  const { root, gameDir } = gameWithDeepTree();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const once = countListings(gameDir, () => crackLoaderDetect.detectWorkingCrackLoader(gameDir));
  let inside = 0;
  await crackLoaderDetect.withScanMemo(async () => {
    inside += countListings(gameDir, () => crackLoaderDetect.detectWorkingCrackLoader(gameDir, SCAN));
    await new Promise((resolve) => setTimeout(resolve, 5));
    await crackLoaderDetect.withScanMemo(async () => {
      inside += countListings(gameDir, () => crackLoaderDetect.detectWorkingCrackLoader(gameDir, SCAN));
    });
    inside += countListings(gameDir, () => crackLoaderDetect.detectWorkingCrackLoader(gameDir, SCAN));
  });
  assert.equal(inside, once);
});
