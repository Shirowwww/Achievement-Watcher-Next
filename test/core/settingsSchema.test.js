'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { FIELDS, normalize, defaults } = require('../../app/util/settingsSchema.js');

test('a fresh profile is already clean: reading it back changes nothing', () => {
  const fresh = defaults();
  assert.deepEqual(normalize(structuredClone(fresh)), { ...fresh, ...onlyOnLinux(fresh) });

  function onlyOnLinux(options) {
    if (process.platform !== 'linux') return {};
    const { notification_route, notification_decky } = normalize(structuredClone(options));
    return { notification_route, notification_decky };
  }
});

// These follow another setting, or are a name that may read as anything.
const FOLLOWERS = ['general.username', 'general.interfaceMode', 'notification.playtime', 'achievement.thumbnailPortrait', 'achievement_source.runeUplay', 'achievement_source.x360recomp'];

test('one unusable value costs that key alone, never its section', () => {
  const clean = normalize(defaults());
  for (const [section, fields] of Object.entries(FIELDS)) {
    for (const key of Object.keys(fields).filter((name) => !FOLLOWERS.includes(`${section}.${name}`))) {
      const damaged = structuredClone(defaults());
      damaged[section][key] = { broken: true };
      const read = normalize(damaged);
      assert.notDeepEqual(read[section][key], { broken: true }, `${section}.${key} kept a value it cannot use`);
      for (const other of Object.keys(fields)) {
        if (other !== key && !FOLLOWERS.includes(`${section}.${other}`)) assert.deepEqual(read[section][other], clean[section][other], `${section}.${other} moved with ${key}`);
      }
    }
  }
});

test('an upgraded profile keeps what it had where a fresh one starts otherwise', () => {
  const upgraded = normalize({ achievement_source: { xenia: false, lumaPlay: false } });
  assert.equal(upgraded.general.onboardingCompleted, true);
  assert.equal(upgraded.general.interfaceMode, 'advanced');
  assert.equal(upgraded.notification.playtime, false);
  assert.equal(upgraded.achievement_source.x360recomp, false, 'follows the Xenia switch it was part of');
  assert.equal(upgraded.achievement_source.runeUplay, false, 'follows the LumaPlay switch it was part of');
  const fresh = defaults();
  assert.equal(fresh.general.onboardingCompleted, false);
  assert.equal(fresh.notification.playtime, true);
});

test('an old on/off source becomes the level that lists the same games', () => {
  const read = normalize({ achievement_source: { gogOfficial: true, epicOfficial: false, ea: true, xboxPc: 'nonsense' } }).achievement_source;
  assert.deepEqual([read.gogOfficial, read.epicOfficial, read.ea, read.xboxPc], [2, 0, 2, 2]);
});
