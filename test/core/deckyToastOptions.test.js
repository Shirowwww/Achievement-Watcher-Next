'use strict';

/*
  The `[notification_decky]` section: the look of the Decky plugin's Steam toasts, set on Linux and
  sent inside each notice by the Watchdog (#298).
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');

const ini = require('../../app/util/ini.js');
const settings = require('../../app/settings.js');
const { normalizeDeckyToast, noticeStyle } = require('../../app/util/deckyToast.js');

function withPlatform(platform, run) {
  const real = Object.getOwnPropertyDescriptor(process, 'platform');
  Object.defineProperty(process, 'platform', { ...real, value: platform });
  try {
    return run();
  } finally {
    Object.defineProperty(process, 'platform', real);
  }
}

test('an empty section gives the toasts AW always sent', () => {
  assert.deepEqual(normalizeDeckyToast(undefined), { accent: 'default', rarity: true, progressBar: true, duration: 5 });
  assert.deepEqual(noticeStyle(undefined), { accent: '', showRarity: true, showProgress: true, duration: 5000 });
});

test('a corrupt section lands on the defaults and the duration stays between 1 and 60 seconds', () => {
  assert.deepEqual(normalizeDeckyToast({ accent: 'chartreuse', rarity: 'yes', duration: 'soon' }), { accent: 'default', rarity: true, progressBar: true, duration: 5 });
  assert.equal(normalizeDeckyToast({ duration: 0 }).duration, 1);
  assert.equal(normalizeDeckyToast({ duration: 600 }).duration, 60);
  assert.equal(normalizeDeckyToast({ duration: '12' }).duration, 12);
  assert.equal(normalizeDeckyToast({ accent: 'GOLD' }).accent, 'gold');
  assert.equal(normalizeDeckyToast({ accent: 'constructor' }).accent, 'default');
});

test('the chosen look survives a round trip through options.ini', () => {
  const saved = { notification_decky: normalizeDeckyToast({ accent: 'magenta', rarity: false, progressBar: false, duration: 12 }) };
  const read = ini.parse(ini.stringify(saved));
  assert.deepEqual(normalizeDeckyToast(read.notification_decky), { accent: 'magenta', rarity: false, progressBar: false, duration: 12 });
  assert.deepEqual(noticeStyle(read.notification_decky), { accent: '#e84393', showRarity: false, showProgress: false, duration: 12000 });
});

test('the settings schema fills the section on Linux and never on Windows', () => {
  const text = '[notification_decky]\naccent=gold\nrarity=false\nduration=99\n';
  const linux = withPlatform('linux', () => settings.normalize(ini.parse(text)));
  assert.deepEqual(linux.notification_decky, { accent: 'gold', rarity: false, progressBar: true, duration: 60 });
  const fresh = withPlatform('linux', () => settings.normalize({}));
  assert.deepEqual(fresh.notification_decky, { accent: 'default', rarity: true, progressBar: true, duration: 5 });
  const windows = withPlatform('win32', () => settings.normalize({}));
  assert.equal(windows.notification_decky, undefined);
});
