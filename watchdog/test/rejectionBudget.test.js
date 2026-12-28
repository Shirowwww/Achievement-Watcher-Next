'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createRejectionBudget } = require('../util/rejectionBudget.js');

const HOUR = 60 * 60 * 1000;

test('failures hours apart never add up to an exit', () => {
  const spent = createRejectionBudget();
  for (let i = 0; i < 20; i += 1) assert.equal(spent(i * HOUR), false, `failure ${i + 1}`);
});

test('three failures close together still end the Watchdog', () => {
  const spent = createRejectionBudget();
  assert.deepEqual([0, 1000, 2000].map((at) => spent(at)), [false, false, true]);
});
