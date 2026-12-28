'use strict';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');
const { useAccount, claimLibrary, holdsAccount } = require('../../app/util/accountShelf.js');

let root;
beforeEach(() => {
  root = makeTempDir('aw-shelf-');
});

const save = (title, text, file = 'state.json') => {
  fs.mkdirSync(path.join(root, title), { recursive: true });
  fs.writeFileSync(path.join(root, title, file), text);
};
const read = (title, file = 'state.json') => (fs.existsSync(path.join(root, title, file)) ? fs.readFileSync(path.join(root, title, file), 'utf8') : null);

test("another account starts empty, and the first one's games come back with it", () => {
  save('1', 'first');
  assert.equal(useAccount(root, 'A'), 0, 'data saved before accounts were told apart stays with the one signed in');
  assert.equal(useAccount(root, 'B'), 1);
  assert.equal(read('1'), null);
  save('1', 'second');
  save('2', 'second');

  assert.equal(useAccount(root, 'a'), 3, 'an id is the same whatever its case');
  assert.deepEqual([read('1'), read('2')], ['first', null]);
  useAccount(root, 'B');
  assert.deepEqual([read('1'), read('2')], ['second', 'second']);
});

test('a switch that a locked folder stopped is finished by the next one, without mixing the two', () => {
  useAccount(root, 'A');
  save('1', 'first');
  save('2', 'first');
  const rename = fs.renameSync;
  fs.renameSync = (from, to) => {
    if (path.basename(path.normalize(from)) === '2') throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
    return rename(from, to);
  };
  try {
    assert.throws(() => useAccount(root, 'B'), { code: 'EBUSY' });
  } finally {
    fs.renameSync = rename;
  }
  assert.equal(holdsAccount(root, 'A'), true, 'nothing of B may be written yet');
  useAccount(root, 'B');
  assert.deepEqual([read('1'), read('2')], [null, null]);
  useAccount(root, 'A');
  assert.deepEqual([read('1'), read('2')], ['first', 'first']);
});

test('only what came from the account moves', () => {
  useAccount(root, 'A', { file: 'account.json' });
  save('1', 'log');
  save('1', 'first', 'account.json');
  useAccount(root, 'B', { file: 'account.json' });
  assert.deepEqual([read('1'), read('1', 'account.json')], ['log', null]);

  const other = makeTempDir('aw-shelf-kept-');
  root = other;
  useAccount(root, 'A');
  save('own', 'account');
  save('console', 'console');
  useAccount(root, 'B', { belongs: (name) => name !== 'console' });
  assert.deepEqual([read('own'), read('console')], [null, 'console']);
});

test('games nobody signed go to the account that leaves, not to the next one', () => {
  save('1', 'first');
  claimLibrary(root, 'A');
  assert.equal(useAccount(root, 'B'), 1);
  claimLibrary(root, 'C');
  assert.equal(holdsAccount(root, 'B'), true, 'a signed library keeps its owner');
  claimLibrary(path.join(root, 'none'), 'A');
  assert.equal(fs.existsSync(path.join(root, 'none')), false);
});

test('a game the shelf already holds still leaves with its account, in its newer copy', () => {
  useAccount(root, 'A');
  save('1', 'old');
  useAccount(root, 'B');
  save('1', 'added by hand');
  useAccount(root, 'A', { belongs: () => false });
  assert.equal(read('1'), 'added by hand', 'what is nobody\'s stays where it is');
  save('1', 'new');
  useAccount(root, 'B');
  assert.equal(read('1'), null);
  useAccount(root, 'A');
  assert.equal(read('1'), 'new');
});
