'use strict';

/*
  Steam's Game Mode toast shows the title and one line of body, so the Windows wording
  ("Achievement unlocked", then name and description) left the description out (#298).
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildNotice } = require('../decky/notice.js');

const options = { lang: 'english', toast: {} };
const iconFor = () => '';

test('an achievement toast puts its name in the title and its description in the body', () => {
  const { notice } = buildNotice(
    { appid: '400', gameDisplayName: 'Portal', achievementName: 'LAB_RAT', achievementDisplayName: 'Lab Rat', achievementDescription: 'Pass a test' },
    options,
    iconFor
  );
  assert.equal(notice.title, 'Lab Rat');
  assert.equal(notice.body, 'Pass a test');
});

test('an achievement without a description still names it', () => {
  const { notice } = buildNotice({ appid: '400', achievementDisplayName: 'Lab Rat', achievementDescription: '' }, options, iconFor);
  assert.equal(notice.title, 'Lab Rat');
  assert.equal(notice.body, '');
});

test('a platinum toast shows its description first, the game going to the meta line', () => {
  const { notice } = buildNotice(
    { appid: '400', notificationType: 'platinum', gameDisplayName: 'Portal', achievementDisplayName: 'Platinum', achievementDescription: 'Every achievement' },
    options,
    iconFor
  );
  assert.equal(notice.body.split('\n')[0], 'Every achievement');
});
