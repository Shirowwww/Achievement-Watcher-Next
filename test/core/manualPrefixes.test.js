'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const manualPrefixes = require('../../app/util/manualPrefixes.js');
const { whileLocked } = require('../helpers/failingFile.js');
const { discoverPrefixes } = require('../../app/util/winePrefixes.js');

function makePrefix(root) {
  fs.mkdirSync(path.join(root, 'drive_c', 'users'), { recursive: true });
  fs.writeFileSync(path.join(root, 'user.reg'), 'WINE REGISTRY Version 2\n');
  return fs.realpathSync(root);
}

function sandbox(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-prefixes-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return { root, userData: path.join(root, 'profile') };
}

test('a picked prefix is saved once, and picking its drive_c means the prefix', (t) => {
  const { root, userData } = sandbox(t);
  const prefix = makePrefix(path.join(root, 'games', 'odd-launcher'));

  assert.deepEqual(manualPrefixes.add(prefix, { userData }), { ok: true, path: prefix, added: true });
  assert.deepEqual(manualPrefixes.add(path.join(prefix, 'drive_c', 'users'), { userData }), { ok: true, path: prefix, added: false });
  assert.deepEqual(manualPrefixes.list({ userData }), [prefix]);
});

test('a folder that is not a prefix is refused and nothing is written', (t) => {
  const { root, userData } = sandbox(t);
  fs.mkdirSync(path.join(root, 'drive_c'), { recursive: true });

  assert.deepEqual(manualPrefixes.add(root, { userData }), { ok: false, reason: 'not-a-prefix' });
  assert.equal(fs.existsSync(manualPrefixes.listFile(userData)), false);
  assert.deepEqual(manualPrefixes.add(root, { userData: null }), { ok: false, reason: 'no-profile' });
});

test('a broken or foreign list file reads as no saved prefix', (t) => {
  const { userData } = sandbox(t);
  fs.mkdirSync(path.dirname(manualPrefixes.listFile(userData)), { recursive: true });
  fs.writeFileSync(manualPrefixes.listFile(userData), '{not json');
  assert.deepEqual(manualPrefixes.list({ userData }), []);
  fs.writeFileSync(manualPrefixes.listFile(userData), JSON.stringify(['relative/dir', 42, { a: 1 }]));
  assert.deepEqual(manualPrefixes.list({ userData }), []);
  assert.deepEqual(manualPrefixes.list({ userData: null }), []);
});

test('discovery lists the saved prefixes and drops the ones that are gone', (t) => {
  const { root } = sandbox(t);
  const prefix = makePrefix(path.join(root, 'kept'));
  const gone = path.join(root, 'gone');
  const found = discoverPrefixes({ env: {}, home: path.join(root, 'home'), manual: () => [prefix, gone] });
  assert.deepEqual(
    found.filter((entry) => entry.kind === 'manual').map((entry) => fs.realpathSync(entry.path)),
    [prefix]
  );
});

test('a list locked for a moment keeps the prefixes it holds', (t) => {
  const { root, userData } = sandbox(t);
  const first = makePrefix(path.join(root, 'first'));
  const second = makePrefix(path.join(root, 'second'));
  manualPrefixes.add(first, { userData });

  assert.throws(() => whileLocked(manualPrefixes.listFile(userData), () => manualPrefixes.add(second, { userData })));

  assert.deepEqual(manualPrefixes.list({ userData }), [first]);
});
