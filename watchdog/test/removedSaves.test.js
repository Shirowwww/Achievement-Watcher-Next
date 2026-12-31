'use strict';

// A save deleted to start a game over, then earned again.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { makeTempDir } = require('../../test/helpers/tempDir.js');
const { createProfile, startWatchdog, sleep, nowSeconds } = require('../../test/helpers/liveWatchdog.js');
const { createRemovedSaves, withoutRemoved } = require('../util/removedSaves.js');

const DAY = 24 * 3600;

async function playedThenDeleted(t, remove) {
  const profile = createProfile();
  profile.save({});
  const watchdog = await startWatchdog(profile);
  t.after(() => watchdog.stop());
  const earned = { 0: nowSeconds() };
  profile.save(earned);
  await watchdog.waitForPopups(1);
  await sleep(500);
  remove(profile.saveFile);
  await sleep(2500);
  return { profile, watchdog, earned };
}

// Four Watchdogs, each on its own profile, that mostly wait: side by side.
test('a save deleted while the Watchdog runs', { concurrency: true }, async (t) => {
  const cases = [];
  for (const [what, remove] of Object.entries({
    'a deleted save': (file) => fs.rmSync(file),
    'a deleted game folder': (file) => fs.rmSync(path.dirname(file), { recursive: true }),
    'a game folder moved to the bin': (file) => fs.renameSync(path.dirname(file), path.join(makeTempDir('aw-bin-'), 'gone')),
  })) {
    cases.push(t.test(`${what}: the same achievement earned again is announced again, once`, async (t) => {
      const { profile, watchdog } = await playedThenDeleted(t, remove);
      const again = nowSeconds();
      profile.save({ 0: again });
      await watchdog.waitForPopups(2);
      await sleep(500);
      profile.save({ 0: again, 1: nowSeconds() });
      await watchdog.waitForPopups(3);
      await sleep(500);
      assert.deepEqual(watchdog.popups(), ['Name 0', 'Name 0', 'Name 1']);
    }));
  }

  cases.push(t.test('a deleted save put back from a copy announces nothing old', async (t) => {
    const { profile, watchdog } = await playedThenDeleted(t, (file) => fs.rmSync(file));
    profile.save({ 0: nowSeconds() - DAY, 1: nowSeconds() - 2 * DAY, 2: nowSeconds() - 3 * DAY });
    await sleep(2000);
    profile.save({ 0: nowSeconds() - DAY, 1: nowSeconds() - 2 * DAY, 2: nowSeconds() - 3 * DAY, 3: nowSeconds() });
    await watchdog.waitForPopups(2);
    await sleep(500);
    assert.deepEqual(watchdog.popups(), ['Name 0', 'Name 3']);
  }));
  await Promise.all(cases);
});

test('a save rewritten at once, or gone with its whole drive, was not removed', async () => {
  const root = path.join(makeTempDir('aw-removed-'), 'saves');
  const save = path.join(root, '42', 'achievements.json');
  fs.mkdirSync(path.dirname(save), { recursive: true });
  fs.writeFileSync(save, '{}');
  const removed = createRemovedSaves({ confirmMs: 20 });

  removed.note(save, root);
  await sleep(100);
  assert.equal(removed.take(save), false, 'still there');

  fs.rmSync(root, { recursive: true });
  removed.note(save, root);
  await sleep(100);
  assert.equal(removed.take(save), false, 'its root is gone too');
});

test('an unlock with no date of its own stays known, a dated one or one the new save lacks does not', () => {
  const baseline = ['A', 'B', 'C'].map((name) => ({ name, Achieved: true, UnlockTime: 5, CurProgress: 1 }));
  const save = [{ name: 'a', Achieved: true, UnlockTime: 9 }, { name: 'B', Achieved: true, UnlockTime: 0 }, { name: 'C', Achieved: false }];
  assert.deepEqual(withoutRemoved(baseline, save).map((entry) => entry.Achieved), [false, true, false]);
});

const iniSave = (names, earned) =>
  `[SteamAchievements]\nCount=${names.length}\n${names.map((name, i) => `[${name}]\nAchieved=${i in earned ? 1 : 0}\nCurProgress=0\nMaxProgress=0\nUnlockTime=${earned[i] || 0}\n`).join('')}`;

// This root announces an unlock whatever its date, so an old save must be told from a new unlock otherwise.
test('ProgramData\\Steam saves', { concurrency: true }, async (t) => {
  const NAMES = Array.from({ length: 5 }, (_, i) => `ACH_${i}`);
  const old = Object.fromEntries(NAMES.map((_, i) => [i, nowSeconds() - (9 - i) * DAY]));
  const saveOf = (profile) => path.join(profile.root, 'ProgramData', 'Steam', 'user', '4242', 'stats', 'achievements.ini');
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };

  const restored = t.test('a save reset then restored announces nothing old', async (t) => {
    const profile = createProfile();
    const file = saveOf(profile);
    write(file, iniSave(NAMES, {}));
    const watchdog = await startWatchdog(profile);
    t.after(() => watchdog.stop());
    write(file, iniSave(NAMES, { 0: nowSeconds() }));
    await watchdog.waitForPopups(1);
    fs.unlinkSync(file);
    await sleep(2500);
    write(file, iniSave(NAMES, old));
    await sleep(3000);
    write(file, iniSave(NAMES, old));
    await sleep(2000);
    assert.deepEqual(watchdog.popups(), ['Name 0']);
  });

  // Version 3.13.2 cut "ACH.PART_1" at the dot and kept the whole save as one entry named "ACH".
  const dotted = t.test('a baseline that names none of the game achievements counts as a first look', async (t) => {
    const profile = createProfile();
    const names = NAMES.map((_, i) => `ACH.PART_${i}`);
    const schemaFile = path.join(profile.userData, 'steam_cache', 'schema', 'english', '4242.db');
    const schema = JSON.parse(fs.readFileSync(schemaFile, 'utf8'));
    schema.achievement.list.forEach((entry, i) => (entry.name = names[i]));
    fs.writeFileSync(schemaFile, JSON.stringify(schema));
    write(path.join(profile.userData, 'steam_cache', 'data', '4242.db'), JSON.stringify([{ name: 'ACH', Achieved: false, CurProgress: 0, MaxProgress: 0, UnlockTime: 0 }]));
    const file = saveOf(profile);
    // One is still locked: a finished game would add its platinum.
    const earned = { ...old };
    delete earned[0];
    write(file, iniSave(names, earned));
    const watchdog = await startWatchdog(profile);
    t.after(() => watchdog.stop());
    write(file, iniSave(names, earned));
    await sleep(4000);
    assert.deepEqual(watchdog.popups(), ['Name 4', 'Name 3', 'Name 2'], 'the latest three, not the whole save');
  });
  await Promise.all([restored, dotted]);
});
