'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const readAhead = require('../../app/util/readAhead.js');
const { makeTempDir } = require('../helpers/tempDir');

function library(count) {
  const dir = makeTempDir('aw-readahead-');
  const items = Array.from({ length: count }, (_, id) => ({ id, file: path.join(dir, `${id}.json`) }));
  for (const item of items) fs.writeFileSync(item.file, `{"id":${item.id}}`);
  return items;
}

// What `fn` opens on the disk itself, whatever it is served from memory.
function opened(t, fn) {
  const real = fs.readFileSync;
  const files = [];
  t.mock.method(fs, 'readFileSync', (file, ...rest) => (files.push(file), real(file, ...rest)));
  const value = fn();
  t.mock.restoreAll();
  return { value, files };
}

test('a file read ahead is served from memory, as a string or as bytes', async (t) => {
  const [item] = library(1);
  const ahead = readAhead.start([item], async () => [item.file]);
  t.after(() => ahead.stop());
  await ahead.ready(item);

  const read = opened(t, () => [readAhead.readFileSync(item.file, 'utf8'), readAhead.readFileSync(item.file)]);

  assert.deepEqual(read.files, []);
  assert.equal(read.value[0], '{"id":0}');
  assert.deepEqual(read.value[1], Buffer.from('{"id":0}'));
});

test('a file saved after it was read ahead is opened again', async (t) => {
  const [item] = library(1);
  const ahead = readAhead.start([item], async () => [item.file]);
  t.after(() => ahead.stop());
  await ahead.ready(item);
  fs.writeFileSync(item.file, '{"id":0,"unlocked":true}');

  assert.equal(readAhead.readFileSync(item.file, 'utf8'), '{"id":0,"unlocked":true}');
});

test('the next items are read while one loads, and no further than the window', async (t) => {
  const items = library(readAhead.WINDOW + 10);
  const asked = [];
  const ahead = readAhead.start(items, async (item) => (asked.push(item.id), [item.file]));
  t.after(() => ahead.stop());

  await ahead.ready(items[0]);
  assert.equal(asked.length, readAhead.WINDOW + 1);
  await ahead.ready(items[2]);
  assert.equal(asked.length, readAhead.WINDOW + 3);
});

test('a loaded item keeps nothing in memory, and neither does a loop that ends early', async (t) => {
  const items = library(3);
  const ahead = readAhead.start(items, async (item) => [item.file]);
  await Promise.all(items.map((item) => ahead.ready(item)));

  ahead.done(items[0]);
  assert.deepEqual(opened(t, () => readAhead.readFileSync(items[0].file)).files, [items[0].file]);
  ahead.stop();
  assert.deepEqual(opened(t, () => readAhead.readFileSync(items[2].file)).files, [items[2].file]);
});

test('a missing file, or a list of files that cannot be made, is left to the loop', async (t) => {
  const items = library(2);
  fs.rmSync(items[0].file);
  const ahead = readAhead.start(items, (item) => {
    if (item.id === 1) throw new Error('no such folder');
    return Promise.resolve([item.file]);
  });
  t.after(() => ahead.stop());

  await Promise.all(items.map((item) => ahead.ready(item)));

  assert.throws(() => readAhead.readFileSync(items[0].file), { code: 'ENOENT' });
  assert.equal(readAhead.readFileSync(items[1].file, 'utf8'), '{"id":1}');
});
