'use strict';

/*
  Settings draws its overlay preview in the app's own main process, so pressing Test in any mode but
  "Windows notification" never entered the Watchdog at all - and the OBS browser source, which
  renders whatever the notification feed carries, stayed empty for exactly the button a user presses
  to find out whether it works. `broadcast-test` is the missing half: the same sample payload on the
  feed, and the vibration a real unlock gives.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../../test/helpers/tempDir');

// Before anything reads it: the Watchdog resolves its config from this, and a test must not load,
// let alone rewrite, the real profile's options.ini.
process.env.AW_USER_DATA = makeTempDir('aw-broadcast-');
fs.mkdirSync(path.join(process.env.AW_USER_DATA, 'cfg'), { recursive: true });

const websocket = require('../websocket.js');
const notificationTest = require('../notification-test.js');
const { feedPayload } = require('../notification/feed.js');
// A pad left connected to the machine running the tests stays still.
notificationTest.vibratePad = async () => {};

function captureBroadcast(run) {
  const original = websocket.broadcast;
  const seen = [];
  websocket.broadcast = (message) => seen.push(message);
  return Promise.resolve()
    .then(run)
    .finally(() => {
      websocket.broadcast = original;
    })
    .then(() => seen);
}

test('a preview that the app renders itself still reaches the notification feed', async () => {
  const seen = await captureBroadcast(() => notificationTest.besidePopup('rare'));

  assert.equal(seen.length, 1, 'one press is one event on the feed, never two');
  const [message] = seen;
  assert.ok(message.game, 'a client paints the game name');
  assert.ok(message.displayName, 'and what was unlocked');
  assert.ok(message.icon, 'and its artwork');
  assert.equal(message.test, true, 'a client written against the feed can tell a rehearsal apart');
  assert.ok(Number.isFinite(Number(message.rarityPercent)), 'the rare sample carries a rate, or no preset can paint the tier');
});

test('each kind of test puts its own kind on the feed', async () => {
  for (const [kind, expected] of [
    ['toast', 'achievement'],
    ['progress', 'progress'],
    ['playtime', 'playtime'],
    ['platinum', 'platinum'],
  ]) {
    const [message] = await captureBroadcast(() => notificationTest.besidePopup(kind));
    assert.equal(message.notificationType, expected, `${kind} must announce itself as ${expected}`);
  }

  // Playtime is the one that must never make a sound, on any transport.
  const [playtime] = await captureBroadcast(() => notificationTest.besidePopup('playtime'));
  assert.equal(playtime.silent, true);
});

test('a test beside a popup vibrates the pad as a real unlock would', async (t) => {
  const pad = t.mock.method(notificationTest, 'vibratePad', async () => {});
  for (const kind of ['toast', 'bronze', 'rare', 'platinum']) await captureBroadcast(() => notificationTest.besidePopup(kind));
  assert.equal(pad.mock.callCount(), 4);
  assert.deepEqual(Object.keys(pad.mock.calls[0].arguments[0]), ['strength', 'durationMs'], 'as strong and as long as the settings say');
  for (const kind of ['progress', 'playtime']) await captureBroadcast(() => notificationTest.besidePopup(kind));
  assert.equal(pad.mock.callCount(), 4, 'progress and playtime never vibrate');

  const settings = require('../settings.js');
  const load = settings.load;
  t.mock.method(settings, 'load', async (...args) => {
    const options = await load(...args);
    return { ...options, notification: { ...options.notification, rumble: false } };
  });
  await captureBroadcast(() => notificationTest.besidePopup('toast'));
  assert.equal(pad.mock.callCount(), 4, 'nor does anything once vibration is off');
});

test('a Windows notification test plays at the volume of its tier or kind', () => {
  const options = { overlay: { notificationVolume: 100, notificationVolumeGold: 40, notificationVolumeProgress: 20 }, achievement: { rarityMode: 'rare' } };
  assert.equal(notificationTest.testSound({ rarityPercent: 2 }, options).volume, 40);
  assert.equal(notificationTest.testSound({ rarityPercent: 9 }, options).volume, 100);
  assert.equal(notificationTest.testSound({ progress: { current: 3, max: 10 } }, options).volume, 20);
});

test('a bronze, silver or gold test takes the sound and the volume of its tier, in both rarity modes', () => {
  for (const rarityMode of ['rare', 'trophy']) {
    const options = {
      notification_transport: {},
      notification_toast: {},
      achievement: { rarityMode },
      overlay: {
        notificationSoundBronze: 'Xbox.wav', notificationSoundSilver: 'PlayStation.wav', notificationSoundGold: 'PlayStation 5.wav',
        notificationVolumeBronze: 10, notificationVolumeSilver: 20, notificationVolumeGold: 30,
      },
    };
    for (const [tier, volume, sound] of [['bronze', 10, 'Xbox.wav'], ['silver', 20, 'PlayStation.wav'], ['gold', 30, 'PlayStation 5.wav']]) {
      const [message] = notificationTest.testMessageAndOptions(tier, options);
      assert.equal(message.trophyGrade, tier);
      const played = notificationTest.testSound(message, options);
      assert.equal(played.volume, volume, `${rarityMode} ${tier}`);
      assert.equal(path.basename(played.soundFile), sound);
    }
  }
});

test('a test fired from one game carries that game, not the sample', async () => {
  const game = { appid: 480, name: 'Spacewar', icon: 'https://example.invalid/spacewar.jpg' };
  const [message] = await captureBroadcast(() => notificationTest.besidePopup('toast', { game }));
  assert.equal(message.appID, 480);
  assert.equal(message.game, 'Spacewar');
});

test('a test and a real unlock share one payload, the test only marked as such', async () => {
  const [message] = await captureBroadcast(() => notificationTest.besidePopup('progress'));
  const { test: marked, ...rest } = message;
  const [sample] = notificationTest.testMessageAndOptions('progress', await require('../settings.js').load(path.join(process.env.AW_USER_DATA, 'cfg', 'options.ini')));
  assert.equal(marked, true);
  assert.deepEqual({ ...rest, time: 0 }, feedPayload({ ...sample, time: 0 }));
  assert.deepEqual(message.progress, { current: 3, max: 10, percent: 30 });
});
