'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const watch = require('../util/nodeWatch.js');
const { createFreshWrites } = require('../util/freshWrite.js');

const START = 1_800_000_000_000;
const SAVE = 'C:/saves/480/achievements.json';

test('a save reported late because the PC was busy is still read', async (t) => {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'aw-fresh-write-')));
  const file = path.join(dir, 'achievements.json');
  const isFresh = createFreshWrites(Date.now());
  const verdicts = [];
  const watcher = watch(dir, { recursive: true }, (evt, name) => {
    if (evt === 'update' && name === file) verdicts.push(isFresh(name, fs.statSync(name).mtimeMs, Date.now()));
  });
  t.after(() => {
    watcher.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  // The game writes, and this process gets no CPU for a while.
  execFileSync(process.execPath, ['-e', 'require("fs").writeFileSync(process.argv[1], "{}")', file]);
  const until = Date.now() + 1500;
  while (Date.now() < until);
  for (let i = 0; i < 80 && verdicts.length === 0; i += 1) await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(verdicts[0], true);
});

test('a write is read late once: Windows also reports a mere read of the file, ours included', () => {
  const isFresh = createFreshWrites(START);
  assert.equal(isFresh(SAVE, START + 5000, START + 5200), true);
  assert.equal(isFresh(SAVE, START + 5000, START + 9000), false);
  assert.equal(isFresh(SAVE.toUpperCase(), START + 5000, START + 9000), process.platform !== 'win32');
  assert.equal(isFresh(SAVE, START + 9000, START + 12000), true, 'the next write counts');
});

test('a file older than the watch, or written long before its report, is not play', () => {
  const isFresh = createFreshWrites(START);
  assert.equal(isFresh(SAVE, START - 3000, START + 500), false, 'there before the watch');
  assert.equal(isFresh(SAVE, START + 1000, START + 10 * 60 * 1000), false, 'a restored or synced copy');
  assert.equal(isFresh(SAVE, START - 500, START + 400), true, 'within a second, as before');
});
