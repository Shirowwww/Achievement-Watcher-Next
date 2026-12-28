'use strict';

// A hidden-games list that cannot be read right now is left alone: it is never rewritten from nothing.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');
const { whileDiskFull } = require('../helpers/failingFile.js');

const blacklist = require('../../app/parser/blacklist.js');

function freshProfile({ hidden, aliases }) {
  const userDataPath = makeTempDir('aw-blacklist-');
  const cfg = path.join(userDataPath, 'cfg');
  fs.mkdirSync(cfg, { recursive: true });
  fs.writeFileSync(path.join(cfg, 'exclusion.db'), JSON.stringify(hidden));
  if (aliases) fs.writeFileSync(path.join(cfg, 'exclusion-aliases.json'), JSON.stringify(aliases));
  blacklist.initDebug({ isDev: false, userDataPath });
  return { exclusion: path.join(cfg, 'exclusion.db'), aliases: path.join(cfg, 'exclusion-aliases.json') };
}

// What an antivirus holding a file open looks like to readFileSync.
async function whileLocked(file, fn) {
  const real = fs.readFileSync;
  fs.readFileSync = (target, ...rest) => {
    if (path.resolve(String(target)) === path.resolve(file)) throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' });
    return real(target, ...rest);
  };
  try {
    return await fn();
  } finally {
    fs.readFileSync = real;
  }
}

test('hiding a game while the exclusion list is locked keeps the hidden games', async () => {
  const files = freshProfile({ hidden: [111, 222] });
  const before = fs.readFileSync(files.exclusion, 'utf8');

  await assert.rejects(whileLocked(files.exclusion, () => blacklist.add(333, 'Three')));

  assert.equal(fs.readFileSync(files.exclusion, 'utf8'), before);
});

test('hiding a game while the aliases file is locked keeps the aliases', async () => {
  const files = freshProfile({ hidden: [111], aliases: { 111: ['local-abc'] } });
  const before = fs.readFileSync(files.aliases, 'utf8');

  await assert.rejects(whileLocked(files.aliases, () => blacklist.add(222, 'Two', ['local-def'])));

  assert.equal(fs.readFileSync(files.aliases, 'utf8'), before);
});

test('a locked aliases file never empties the list of hidden games the scan reads', async () => {
  const files = freshProfile({ hidden: [111, 222], aliases: { 111: ['local-abc'] } });

  const ids = await whileLocked(files.aliases, () => blacklist.get());

  assert.ok(ids.includes(111) && ids.includes(222));
});

test('hiding a first game with no list yet creates it, and leaves no temporary file behind', async () => {
  const files = freshProfile({ hidden: [] });
  fs.rmSync(files.exclusion);

  await blacklist.add(111, 'One');

  assert.deepEqual(JSON.parse(fs.readFileSync(files.exclusion, 'utf8')), [111]);
  assert.deepEqual(fs.readdirSync(path.dirname(files.exclusion)).filter((name) => name.endsWith('.tmp')), []);
});

test('the names of the hidden games survive a full disk and a locked file', async () => {
  const files = freshProfile({ hidden: [111] });
  const names = path.join(path.dirname(files.exclusion), 'exclusion-names.json');
  await blacklist.setName(111, 'One');

  await whileDiskFull(() => blacklist.setName(222, 'Two'));
  await whileLocked(names, () => blacklist.setName(333, 'Three'));

  assert.deepEqual(JSON.parse(fs.readFileSync(names, 'utf8')), { 111: 'One' });
});
