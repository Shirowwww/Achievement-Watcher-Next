'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { profileVolume, normalizeProfileVolume, PROFILE_VOLUME_KEYS } = require('../../app/util/notificationSounds.js');

const root = path.join(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('a settings file without per-kind volumes plays everything at the main volume', () => {
  const overlay = { notificationVolume: 140 };
  for (const context of [
    {},
    { notificationType: 'achievement', rarityPercent: 3 },
    { notificationType: 'platinum' },
    { notificationType: 'progress' },
    { notificationType: 'achievement', platform: 'rpcs3' },
  ]) {
    assert.equal(profileVolume(overlay, context), 140);
  }
  assert.equal(profileVolume({}, {}), 100);
});

test('the rare, 100% and progress volumes win over the emulator one, which wins over the main one', () => {
  const overlay = {
    notificationVolume: 100,
    notificationVolumeRare: 50,
    notificationVolumePlatinum: '175',
    notificationVolumeProgress: 0,
    notificationVolumeXenia: 25,
    notificationVolumeRpcs3: '',
  };
  assert.equal(profileVolume(overlay, { notificationType: 'achievement', rarityPercent: 4.2, platform: 'xenia' }), 50);
  assert.equal(profileVolume(overlay, { notificationType: 'platinum', platform: 'xenia' }), 175);
  assert.equal(profileVolume(overlay, { notificationType: 'progress' }), 0, 'a muted kind stays muted');
  assert.equal(profileVolume(overlay, { notificationType: 'achievement', platform: 'xenia' }), 25);
  assert.equal(profileVolume(overlay, { notificationType: 'achievement', platform: 'rpcs3' }), 100);
  assert.equal(profileVolume(overlay, { notificationType: 'achievement' }, 80), 80, 'the caller may pass the main volume');
});

test('per-kind volumes are bounded and an unusable value follows the main volume', () => {
  assert.equal(normalizeProfileVolume(''), '');
  assert.equal(normalizeProfileVolume(null), '');
  assert.equal(normalizeProfileVolume(true), '');
  assert.equal(normalizeProfileVolume('abc'), '');
  assert.equal(normalizeProfileVolume('-5'), 0);
  assert.equal(normalizeProfileVolume(999), 200);
  assert.equal(normalizeProfileVolume('62.6'), 63);
  assert.equal(PROFILE_VOLUME_KEYS.length, 10);
});

test('the toast, the popup and the Settings rows all go through the per-kind volume', () => {
  assert.match(read('watchdog/notification/toaster.js'), /options\.toast\.volume = toastVolume\(message, soundOverlay, options\.toast\.volume\)/);
  assert.match(read('app/electron/init.js'), /soundContext = \{ notificationType, rarityPercent: args\.rarityPercent, tier: sanTier\.tier, platform: sourcePlatform\(args\.source\) \};[\s\S]*volume: notificationSounds\.profileVolume\(ov, soundContext\)/);
  const html = read('app/view/app.html');
  for (const id of ['Rare', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Progress', 'Xenia', 'Rpcs3', 'Shadps4', 'Kytyps5']) {
    assert.match(html, new RegExp(`id="option_overlayVolume${id}"`));
  }
  const { normalize } = require('../../app/settings.js');
  const saved = normalize({ overlay: Object.fromEntries(PROFILE_VOLUME_KEYS.map((key) => [key, '999'])) }).overlay;
  for (const key of PROFILE_VOLUME_KEYS) assert.equal(saved[key], 200, `${key} is cleaned when it is read`);
});
