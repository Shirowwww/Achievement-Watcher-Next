'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { pinLastPlayed } = require('../playtime/monitor.js');

test('a last played date set during a session pins that session only', () => {
  const playing = [{ appid: '400' }, { appid: '500' }];
  assert.equal(pinLastPlayed(playing, 400, 1_700_000_000), true, 'matched whatever the appid type');
  assert.equal(playing[0].lastPlayedPin, 1_700_000_000);
  assert.equal(playing[1].lastPlayedPin, undefined);
});

test('no running session, or an invalid date, pins nothing', () => {
  const playing = [{ appid: '400' }];
  assert.equal(pinLastPlayed(playing, '999', 1_700_000_000), false);
  for (const bad of [0, -5, 1.5, 'x', null]) assert.equal(pinLastPlayed(playing, '400', bad), false);
  assert.equal(playing[0].lastPlayedPin, undefined);
});
