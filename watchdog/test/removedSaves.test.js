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
