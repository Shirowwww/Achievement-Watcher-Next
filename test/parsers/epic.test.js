'use strict';

// Covers the synchronous Epic cache lookup.
const test = require('node:test');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const epic = require(path.join(__dirname, '..', '..', 'app', 'parser', 'epic.js'));

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-epic-'));
test.after(() => fs.rmSync(temp, { recursive: true, force: true }));

function writeCache() {
  const cacheDir = path.join(temp, 'steam_cache');
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(
    path.join(cacheDir, 'epic.db'),
    JSON.stringify([
      { epicid: 'EPIC-ONLY' }, // no Steam id: Epic-only
      { epicid: 'BOTH', steamid: '12345' }, // also on Steam
    ])
  );
}

test('uncached appid with no cache file yet → not exclusive', () => {
  epic.setUserDataPath(temp);
  assert.strictEqual(epic.isExclusive('E-none'), false);
});

test('cached Epic-only title (no steamid) → exclusive', () => {
  writeCache();
  assert.strictEqual(epic.isExclusive('EPIC-ONLY'), true);
});
test('cached title that also has a steamid → not exclusive', () => {
  assert.strictEqual(epic.isExclusive('BOTH'), false);
});
test('lookup by the steam id of a dual title → not exclusive', () => {
  assert.strictEqual(epic.isExclusive('12345'), false);
});
test('an appid absent from the cache is not assumed exclusive', () => {
  assert.strictEqual(epic.isExclusive('NOPE'), false);
});
