'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createDuplicateGuard } = require('../../app/electron/notificationDuplicates.js');

const secret = (achievementId, fields = {}) => ({ appid: '480', achievementId, displayName: 'Secret achievement', description: '', icon: 'q.png', ...fields });

test('two achievements of one game that read the same are both announced', () => {
  const isDuplicate = createDuplicateGuard({ now: () => 1000 });
  assert.equal(isDuplicate(secret('A')), false);
  assert.equal(isDuplicate(secret('B')), false);
  assert.equal(isDuplicate(secret('A')), true, 'and each only once');
});

test('one unlock reported by two copies of a game is announced once', () => {
  let now = 1000;
  const isDuplicate = createDuplicateGuard({ now: () => now });
  assert.equal(isDuplicate(secret('ACH_1', { displayName: 'The end' })), false);
  assert.equal(isDuplicate(secret('77', { appid: 'gog-1', displayName: 'The end' })), true);
  assert.equal(isDuplicate({ displayName: 'The end', icon: 'q.png' }), true, 'nor when it carries no id');
  now += 6000;
  assert.equal(isDuplicate(secret('ACH_1', { displayName: 'The end' })), false);
});
