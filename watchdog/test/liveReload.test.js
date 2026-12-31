'use strict';

// The real Watchdog, reloaded by a settings save while a game is played.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { createProfile, startWatchdog, until, sleep, nowSeconds } = require('../../test/helpers/liveWatchdog.js');
const { baselineDir, baselineName } = require('../../app/parser/watchdog.js');

// The reload starts 1.5 s after the save of the settings: these writes land right before, during and after it.
const AFTER_SETTINGS_MS = [1350, 1450, 1500, 1550, 1600, 1650, 1700, 1800];

test('an unlock written while the settings reload is announced once', async (t) => {
  const profiles = AFTER_SETTINGS_MS.map(() => createProfile());
  const results = await Promise.all(
    AFTER_SETTINGS_MS.map(async (delay, index) => {
      const profile = profiles[index];
      profile.save({});
      const watchdog = await startWatchdog(profile);
      t.after(() => watchdog.stop());
      fs.appendFileSync(profile.optionsFile, '\n; saved again\n');
      await sleep(delay);
      profile.save({ 0: nowSeconds() });
      await watchdog.waitForPopups(1, 5000);
      await watchdog.waitForPass(2);
      await sleep(700);
      return watchdog.popups();
    })
  );
  assert.deepEqual(results, AFTER_SETTINGS_MS.map(() => ['Name 0']));
});

test('an emulator that rewrites its dates does not move the date of an earlier unlock', async (t) => {
  const profile = createProfile();
  profile.save({});
  const watchdog = await startWatchdog(profile);
  t.after(() => watchdog.stop());
  const first = nowSeconds() - 5;
  profile.save({ 0: first });
  await watchdog.waitForPopups(1);
  await sleep(500);
  profile.save({ 0: first + 3, 1: nowSeconds() });
  await watchdog.waitForPopups(2);

  assert.deepEqual(watchdog.popups(), ['Name 0', 'Name 1']);
  const baseline = path.join(baselineDir(profile.userData), baselineName('4242'));
  const kept = (name) => JSON.parse(fs.readFileSync(baseline, 'utf8')).find((entry) => entry.name === name);
  await until(() => kept('ACH_1')?.Achieved, 5000);
  assert.equal(kept('ACH_0').UnlockTime, first);
});

// Without a list in the new language, Steam is asked, and the tests have no network.
for (const [what, translated, expected] of [
  ['a language changed while a game runs is the language of its next popup', true, 'Nom 1'],
  ['a language changed offline to one never read still announces, in the old one', false, 'Name 1'],
]) test(what, async (t) => {
  const profile = createProfile();
  if (translated) profile.writeSchema('french', 'Nom');
  // This very process stands for the running game.
  const index = [{ appid: '4242', name: 'Live Game', binary: path.basename(process.execPath), exePath: process.execPath }];
  fs.writeFileSync(path.join(profile.userData, 'cfg', 'gameIndex.json'), JSON.stringify(index));
  profile.save({});
  const watchdog = await startWatchdog(profile);
  t.after(() => watchdog.stop());
  const first = nowSeconds();
  profile.save({ 0: first });
  await watchdog.waitForPopups(1);

  fs.writeFileSync(profile.optionsFile, fs.readFileSync(profile.optionsFile, 'utf8').replace('lang=english', 'lang=french'));
  await watchdog.waitForPass(2);
  await sleep(500);
  profile.save({ 0: first, 1: nowSeconds() });
  await watchdog.waitForPopups(2);

  assert.deepEqual(watchdog.popups(), ['Name 0', expected]);
});
