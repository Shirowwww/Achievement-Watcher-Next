'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { ensureToastRegistration, registrationKey } = require(path.join(__dirname, '..', '..', 'app', 'util', 'toastRegistration.js'));

const AUMID = 'io.github.shirowwww.achievement.watcher';
const KEY = 'Software\\Classes\\AppUserModelId\\io.github.shirowwww.achievement.watcher';

function fakeRegistry(initial = {}) {
  const values = { ...initial };
  const writes = [];
  return {
    writes,
    readRegistryString: (hive, key, name) => (hive === 'HKCU' && key === KEY && name in values ? values[name] : null),
    writeRegistryString: (hive, key, name, value) => {
      writes.push({ hive, key, name, value });
      values[name] = value;
    },
  };
}

const wanted = { aumid: AUMID, displayName: 'AW Next', iconPath: 'C:\\AW\\watchdog\\notification\\icon\\icon.png', platform: 'win32' };

test('the registration key sits under the current user AppUserModelId classes', () => {
  assert.equal(registrationKey(AUMID), KEY);
});

test('an absent key is written with the display name and the icon path', () => {
  const reg = fakeRegistry();
  assert.equal(ensureToastRegistration({ ...wanted, reg }), 'written');
  assert.deepEqual(reg.writes, [
    { hive: 'HKCU', key: KEY, name: 'DisplayName', value: 'AW Next' },
    { hive: 'HKCU', key: KEY, name: 'IconUri', value: wanted.iconPath },
  ]);
});

test('a key that already holds the same values is left alone', () => {
  const reg = fakeRegistry({ DisplayName: 'AW Next', IconUri: wanted.iconPath });
  assert.equal(ensureToastRegistration({ ...wanted, reg }), 'unchanged');
  assert.deepEqual(reg.writes, []);
});

test('a moved portable copy rewrites only the icon path', () => {
  const reg = fakeRegistry({ DisplayName: 'AW Next', IconUri: 'D:\\old\\watchdog\\notification\\icon\\icon.png' });
  assert.equal(ensureToastRegistration({ ...wanted, reg }), 'written');
  assert.deepEqual(reg.writes, [{ hive: 'HKCU', key: KEY, name: 'IconUri', value: wanted.iconPath }]);
});

test('off Windows nothing is read or written', () => {
  const reg = {
    readRegistryString: () => assert.fail('no registry read off Windows'),
    writeRegistryString: () => assert.fail('no registry write off Windows'),
  };
  assert.equal(ensureToastRegistration({ ...wanted, platform: 'linux', reg }), 'skipped');
});

test('an id Windows would reject is never written', () => {
  const reg = fakeRegistry();
  assert.equal(ensureToastRegistration({ ...wanted, aumid: 'has space', reg }), 'skipped');
  assert.equal(ensureToastRegistration({ ...wanted, aumid: 'x\\..\\..\\Run', reg }), 'skipped');
  assert.deepEqual(reg.writes, []);
});
