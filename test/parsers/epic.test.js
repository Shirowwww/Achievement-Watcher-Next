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

test('no cache file yet: no Steam id is known', () => {
  epic.setUserDataPath(temp);
  assert.strictEqual(epic.steamIdForEpicId('BOTH'), undefined);
});

test('only a title mapped to Steam answers with its Steam id', () => {
  writeCache();
  assert.strictEqual(epic.steamIdForEpicId('BOTH'), '12345');
  assert.strictEqual(epic.steamIdForEpicId('EPIC-ONLY'), undefined);
  assert.strictEqual(epic.steamIdForEpicId('NOPE'), undefined);
});
