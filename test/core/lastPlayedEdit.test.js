'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const playtimeFile = require('../../app/util/playtimeFile.js');
const playtime = require('../../app/parser/playtime.js');

function store(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-last-played-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return playtimeFile.playtimeFile(dir);
}

test('setting the last played date leaves the total and the first launch alone', (t) => {
  const file = store(t);
  playtimeFile.addSession(file, '400', 3600, 1_700_003_600_000);
  playtimeFile.setLast(file, '400', 1_650_000_000);
  assert.deepEqual(playtimeFile.read(file, '400'), { total: 3600, last: 1_650_000_000 });
  assert.equal(playtimeFile.readFirst(file, '400'), 1_700_000_000);
});

test('a session the user re-dated keeps that date when it saves, and adds its time', (t) => {
  const file = store(t);
  playtimeFile.addSession(file, '400', 60, 1_700_000_060_000);
  playtimeFile.addSession(file, '400', 120, 1_800_000_000_000, 1_750_000_000);
  assert.deepEqual(playtimeFile.read(file, '400'), { total: 180, last: 1_750_000_000 });
  playtimeFile.addSession(file, '400', 60, 1_800_000_060_000);
  assert.equal(playtimeFile.read(file, '400').last, 1_800_000_060, 'the next session is dated as usual');
});

test('invalid last played dates are refused before anything is written', async () => {
  const now = Math.floor(Date.now() / 1000);
  assert.equal(playtime.validLastPlayed(now), true);
  for (const bad of [now + 3600, 0, -1, 1.5, NaN, '1700000000', 0x100000000]) {
    assert.equal(playtime.validLastPlayed(bad), false, `refused ${String(bad)}`);
    await assert.rejects(playtime.setLastPlayed('4294967000', bad), RangeError);
  }
});
