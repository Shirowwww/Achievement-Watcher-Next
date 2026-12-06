'use strict';

// A platform pick survives a locked file: a read error that is not "no file yet" never wipes the store.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const store = require(path.join(__dirname, '..', '..', 'app', 'util', 'platformOverrideStore.js'));

function storeWith(picks) {
  const file = path.join(makeTempDir('aw-platform-locked-'), 'cfg', store.FILE_NAME);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(picks));
  store.setStoreFile(file);
  return file;
}

// What an antivirus holding the file open looks like to readFileSync.
function whileLocked(file, fn) {
  const real = fs.readFileSync;
  fs.readFileSync = (target, ...rest) => {
    if (path.resolve(String(target)) === path.resolve(file)) throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' });
    return real(target, ...rest);
  };
  try {
    return fn();
  } finally {
    fs.readFileSync = real;
  }
}

test('setting a platform while the file is locked leaves every other pick on disk', () => {
  const file = storeWith({ 10: 'steam', 20: 'xbox' });
  const before = fs.readFileSync(file, 'utf8');

  assert.throws(() => whileLocked(file, () => store.set('30', 'nintendo')));

  assert.equal(fs.readFileSync(file, 'utf8'), before);
});

test('removing a pick while the file is locked leaves the file untouched', () => {
  const file = storeWith({ 10: 'steam', 20: 'xbox' });
  const before = fs.readFileSync(file, 'utf8');

  assert.throws(() => whileLocked(file, () => store.remove('10')));

  assert.equal(fs.readFileSync(file, 'utf8'), before);
});

test('with no file yet, the first pick is stored', () => {
  const file = storeWith({});
  fs.rmSync(file);

  store.set('10', 'steam');

  assert.equal(store.get('10'), 'steam');
});
