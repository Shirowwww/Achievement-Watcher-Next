'use strict';

// The index of the games AW showed with unlocks, which keeps them listed once their folder is gone.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');
const { whileLocked } = require('../helpers/failingFile.js');

const rememberedGames = require('../../app/parser/rememberedGames.js');

test('an index locked for a moment keeps the games it lists', () => {
  const userData = makeTempDir('aw-remembered-');
  const file = rememberedGames.indexFile(userData);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(['10', '20']));

  whileLocked(file, () => {
    try {
      rememberedGames.record(userData, '30');
    } catch {
      /* the caller logs it */
    }
  });

  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), ['10', '20']);
  assert.equal(rememberedGames.isRecorded(userData, '10'), true, 'the failed read is not kept as an empty index');
});

function readIndex(userData) {
  return JSON.parse(fs.readFileSync(rememberedGames.indexFile(userData), 'utf8'));
}

test('a scan writes the index once, however many games it finds', async (t) => {
  const userData = makeTempDir('aw-remembered-');
  const file = rememberedGames.indexFile(userData);
  rememberedGames.record(userData, '10');
  const rename = fs.renameSync;
  const writes = [];
  t.mock.method(fs, 'renameSync', (from, to) => {
    if (to === file) writes.push(to);
    return rename(from, to);
  });

  await rememberedGames.writeTogether(async () => {
    for (const id of ['20', '30', '40']) rememberedGames.record(userData, id);
    assert.equal(rememberedGames.isRecorded(userData, '30'), true, 'known before the scan ends');
    assert.equal(rememberedGames.record(userData, '30'), false);
  });

  assert.equal(writes.length, 1);
  assert.deepEqual(readIndex(userData), ['10', '20', '30', '40']);
});

test('a scan that fails half way keeps the games it had shown', async () => {
  const userData = makeTempDir('aw-remembered-');

  await assert.rejects(
    rememberedGames.writeTogether(async () => {
      rememberedGames.record(userData, '20');
      throw new Error('scan stopped');
    }),
    /scan stopped/
  );

  assert.deepEqual(readIndex(userData), ['20']);
});

test('an index locked as a scan ends is completed by the next one', async (t) => {
  const userData = makeTempDir('aw-remembered-');
  const file = rememberedGames.indexFile(userData);
  rememberedGames.record(userData, '10');
  const read = fs.readFileSync;
  let locked = false;
  t.mock.method(fs, 'readFileSync', (target, ...rest) => {
    if (locked && target === file) throw Object.assign(new Error('EBUSY: simulated'), { code: 'EBUSY' });
    return read(target, ...rest);
  });

  await rememberedGames.writeTogether(async () => {
    rememberedGames.record(userData, '20');
    // Written by another process meanwhile, so it has to be read again.
    fs.writeFileSync(file, JSON.stringify(['10', '15']));
    fs.utimesSync(file, 1700000000, 1700000000);
    locked = true;
  });
  locked = false;
  assert.deepEqual(readIndex(userData), ['10', '15'], 'never overwritten unread');

  await rememberedGames.writeTogether(async () => {});
  assert.deepEqual(readIndex(userData), ['10', '15', '20']);
});
