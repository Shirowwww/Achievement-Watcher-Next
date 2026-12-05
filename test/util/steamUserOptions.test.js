'use strict';

// Issue #261: "Filter by user" listed "All accounts" six times and "0" twice.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { steamUserOptions, realAccountIds } = require('../../app/util/steamUserOptions.js');

const ALICE = { user: '274782616', name: 'alice' };

test('an empty or zero steamId is never listed', () => {
  const rows = steamUserOptions([{ user: '0', name: '0' }, { user: '', name: '' }, { user: null, name: 'x' }, ALICE], '0');
  assert.deepEqual(rows.map((row) => row.value), ['0', '274782616']);
});

test('rebuilding from the same list gives the same rows, with one "all accounts" row', () => {
  const list = [ALICE, { user: '0', name: '0' }, { ...ALICE }];
  const first = steamUserOptions(list, '274782616');
  assert.deepEqual(steamUserOptions(list, '274782616'), first);
  assert.equal(first.filter((row) => row.value === '0').length, 1);
  assert.equal(first.filter((row) => row.value === '274782616').length, 1);
  assert.equal(first.find((row) => row.selected).value, '274782616');
});

test('the saved account stays selectable offline, and "all accounts" is selected by default', () => {
  const offline = steamUserOptions([], '555');
  assert.deepEqual(offline.map((row) => [row.value, row.selected]), [['0', false], ['555', true]]);
  assert.equal(steamUserOptions(null, '0')[0].selected, true);
});

test('local account ids drop the zero placeholder and repeats', () => {
  assert.deepEqual(realAccountIds(['0', '', '274782616', '274782616', ' 5 ']), ['274782616', '5']);
});
