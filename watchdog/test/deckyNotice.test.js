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

test('without Decky toast settings the notice keeps the look the plugin always drew', () => {
  const { notice } = buildNotice({ appid: '400', gameDisplayName: 'Portal', achievementDisplayName: 'Lab Rat', rarityPercent: 2.5 }, options, iconFor);
  assert.deepEqual([notice.duration, notice.accent, notice.showRarity, notice.showProgress], [5000, '', true, true]);
});

test('the Decky toast settings travel inside the notice', () => {
  const look = { accent: 'gold', rarity: false, progressBar: false, duration: 12 };
  const { notice } = buildNotice({ appid: '400', gameDisplayName: 'Portal', achievementDisplayName: 'Lab Rat' }, options, iconFor, look);
  assert.deepEqual([notice.duration, notice.accent, notice.showRarity, notice.showProgress], [12000, '#f1c40f', false, false]);
  const bounded = buildNotice({ appid: '400' }, options, iconFor, { duration: 900, accent: 'nope' }).notice;
  assert.deepEqual([bounded.duration, bounded.accent], [60000, '']);
});

test('an unlock above the rare cut-off still carries its rate as the rarity', () => {
  const { notice } = buildNotice(
    { appid: '400', gameDisplayName: 'Portal', achievementDisplayName: 'Lab Rat', rarityPercent: null, unlockRate: 42.5 },
    options,
    iconFor,
    { rarity: true }
  );
  assert.deepEqual([notice.rarity, notice.showRarity], [42.5, true]);
  const rare = buildNotice({ appid: '400', rarityPercent: 2.5, unlockRate: 2.5 }, options, iconFor).notice;
  assert.equal(rare.rarity, 2.5);
});

test('a progress notice names the achievement, gives its description, the count, the bar and the rarity', () => {
  const message = {
    appid: '400',
    gameDisplayName: 'Portal',
    achievementName: 'LAB_RAT',
    achievementDisplayName: 'Lab Rat',
    achievementDescription: 'Collect 10 cubes',
    unlockRate: 18.2,
    progress: { current: 3, max: 10 },
  };
  const { notice } = buildNotice(message, options, iconFor, { progressBar: true, rarity: true });
  assert.equal(notice.kind, 'progress');
  assert.equal(notice.title, 'Lab Rat');
  assert.equal(notice.body, 'Collect 10 cubes');
  assert.deepEqual(notice.progress, { percent: 30, label: '3/10' });
  assert.deepEqual([notice.rarity, notice.showRarity, notice.showProgress], [18.2, true, true]);
});
