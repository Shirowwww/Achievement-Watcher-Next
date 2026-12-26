'use strict';

/*
  #109: a rare unlock and a 100% completion can each have their own sound. The overlay (app) and
  the Windows toast (Watchdog) pick it through two copies of one rule, so both are run here.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const appSounds = require('../../app/util/notificationSounds.js');
const watchdogSounds = require('../../watchdog/util/notificationSound.js');
const settings = require('../../app/settings.js');
const ini = require('../../app/util/ini.js');
const rarityTiers = require('../../app/util/rarityTiers.js');

const root = path.join(__dirname, '..', '..');
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8');
const overlay = { notificationSound: 'Base.wav', notificationSoundRare: 'Rare.wav', notificationSoundPlatinum: 'Fanfare.wav' };

for (const [label, sounds] of [
  ['app', appSounds],
  ['watchdog', watchdogSounds],
]) {
  test(`${label}: rare and 100% popups take their own sound`, () => {
    assert.equal(sounds.tierSound(overlay, { notificationType: 'platinum' }), 'Fanfare.wav');
    assert.equal(sounds.tierSound(overlay, { rarityPercent: 4.2 }), 'Rare.wav');
    assert.equal(sounds.tierSound(overlay, { rarityPercent: '0' }), 'Rare.wav');
  });

  test(`${label}: ordinary, progress and playtime popups keep the unlock sound`, () => {
    assert.equal(sounds.tierSound(overlay, {}), '');
    assert.equal(sounds.tierSound(overlay, { rarityPercent: null }), '');
    assert.equal(sounds.tierSound(overlay, { rarityPercent: '' }), '');
    assert.equal(sounds.tierSound(overlay, { notificationType: 'progress', rarityPercent: 3 }), '');
    assert.equal(sounds.tierSound(overlay, { notificationType: 'playtime' }), '');
    assert.equal(sounds.tierSound({}, { notificationType: 'platinum' }), '');
    assert.equal(sounds.tierSound(undefined, { rarityPercent: 2 }), '');
  });

  test(`${label}: "None" is passed through for the caller to stay silent`, () => {
    assert.equal(sounds.NO_SOUND, '__none__');
    assert.equal(sounds.tierSound({ notificationSoundRare: '__none__' }, { rarityPercent: 1 }), '__none__');
  });

  test(`${label}: progress popups take the progress sound, never the rare one`, () => {
    const withProgress = { ...overlay, notificationSoundProgress: 'Tick.wav' };
    assert.equal(sounds.tierSound(withProgress, { notificationType: 'progress', rarityPercent: 3 }), 'Tick.wav');
    assert.equal(sounds.tierSound({ notificationSoundProgress: '__none__' }, { notificationType: 'progress' }), '__none__');
    assert.equal(sounds.tierSound(withProgress, { notificationType: 'playtime' }), '');
    assert.equal(sounds.tierSound(withProgress, {}), '');
  });
}

const TIERS = { notificationSoundBronze: 'B.wav', notificationSoundSilver: 'S.wav', notificationSoundGold: 'G.wav' };
// An unlock as both processes describe it, graded by the popup's own rule.
function graded(mode, percent, { grade = '', rare = false } = {}) {
  const { thresholds } = rarityTiers.gradingFrom({ rarityMode: mode });
  const tier = rarityTiers.notificationTier({ percent, type: 'achievement', mode, thresholds, grade });
  return { notificationType: 'achievement', rarityPercent: rare ? percent : null, tier };
}

for (const [label, sounds] of [
  ['app', appSounds],
  ['watchdog', watchdogSounds],
]) {
  test(`${label}: bronze, silver and gold follow the tier the popup shows, in both modes`, () => {
    const play = (...args) => sounds.tierSound({ ...overlay, ...TIERS }, graded(...args));
    assert.deepEqual([3, 8, 13].map((rate) => play('rare', rate, { rare: true })), ['G.wav', 'S.wav', 'B.wav']);
    assert.equal(play('rare', 60), '', 'a common unlock has no tier in rare mode');
    assert.deepEqual([10, 40, 80, null].map((rate) => play('trophy', rate)), ['G.wav', 'S.wav', 'B.wav', 'B.wav']);
    assert.equal(play('rare', 60, { grade: 'gold' }), 'G.wav', 'a real trophy keeps its own grade');
    assert.equal(play('trophy', 2, { grade: 'B' }), 'B.wav');
  });

  test(`${label}: an unset tier falls back to the rare sound, then to the main one`, () => {
    const rareOnly = { ...overlay, notificationSoundSilver: 'S.wav' };
    assert.equal(sounds.tierSound(rareOnly, graded('rare', 3, { rare: true })), 'Rare.wav');
    assert.equal(sounds.tierSound(rareOnly, graded('trophy', 80)), '', 'not rare: the main sound plays');
    assert.equal(sounds.tierSound({ ...rareOnly, notificationSoundGold: '__none__' }, graded('rare', 3, { rare: true })), '__none__');
  });

  test(`${label}: 100%, progress and playtime never take a tier sound`, () => {
    for (const notificationType of ['platinum', 'progress', 'playtime']) assert.equal(sounds.tierSound(TIERS, { notificationType, tier: 'gold' }), '');
    assert.equal(sounds.tierSound({ ...TIERS, ...overlay }, { tier: 'platinum' }), '', 'a platinum-grade trophy keeps the sound it had');
  });

  test(`${label}: a tier volume comes before the rare and the emulator ones`, () => {
    const volumes = { notificationVolume: 100, notificationVolumeRare: 50, notificationVolumeGold: 0, notificationVolumeXenia: 25 };
    const at = (context) => sounds.profileVolume(volumes, { platform: 'xenia', ...context });
    assert.equal(at({ tier: 'gold', rarityPercent: 3 }), 0);
    assert.equal(at({ tier: 'silver', rarityPercent: 8 }), 50);
    assert.equal(at({ tier: 'silver' }), 25);
  });
}

function quietLoad() {
  const log = console.log;
  try {
    console.log = () => {};
    return settings.load();
  } finally {
    console.log = log;
  }
}

test('the rare and 100% sounds default to the unlock sound and survive a save', async (t) => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-tier-sound-'));
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));
  settings.setUserDataPath(userData);

  const config = quietLoad();
  assert.equal(config.overlay.notificationSoundRare, '');
  assert.equal(config.overlay.notificationSoundPlatinum, '');
  assert.equal(config.overlay.notificationSoundProgress, '');
  for (const tier of ['Bronze', 'Silver', 'Gold']) assert.equal(config.overlay[`notificationSound${tier}`], '');

  config.overlay.notificationSoundRare = 'Rare.wav';
  config.overlay.notificationSoundPlatinum = '__none__';
  config.overlay.notificationSoundProgress = '__none__';
  config.overlay.notificationSoundGold = 'Gold.wav';
  config.overlay.notificationVolumeGold = '125';
  await settings.save(config);
  const saved = ini.parse(fs.readFileSync(path.join(userData, 'cfg', 'options.ini'), 'utf8'));
  assert.equal(saved.overlay.notificationSoundRare, 'Rare.wav');

  const reloaded = quietLoad();
  assert.equal(reloaded.overlay.notificationSoundRare, 'Rare.wav');
  assert.equal(reloaded.overlay.notificationSoundPlatinum, '__none__');
  assert.equal(reloaded.overlay.notificationSoundProgress, '__none__');
  assert.equal(reloaded.overlay.notificationSoundGold, 'Gold.wav');
  assert.equal(reloaded.overlay.notificationSoundSilver, '');
  assert.equal(reloaded.overlay.notificationVolumeGold, 125);
});

test('the tier sound rows sit in the Sounds card, advanced only, and both delivery paths use the rule', () => {
  const html = read('app', 'view', 'app.html');
  const overlayList = html.match(/<ul id="options-notify-sounds">([\s\S]*?)<\/ul>/)[1];
  for (const id of Object.values(appSounds.TIER_SOUND_KEYS).map((key) => `option_overlay${key.slice('notification'.length)}`)) {
    const row = overlayList.match(new RegExp(`<li[^>]*>(?:(?!<li)[\\s\\S])*?id="${id}"`));
    assert.ok(row, `${id} lives in the Sounds card`);
    assert.match(row[0], /data-advanced="1"/, `${id} is an Advanced row`);
  }
  assert.match(read('app', 'electron', 'init.js'), /soundContext = \{ notificationType, rarityPercent: args\.rarityPercent, tier: sanTier\.tier,[\s\S]{0,300}notificationSounds\.tierSound\(ov, soundContext\)/);
  assert.match(read('watchdog', 'notification', 'toaster.js'), /notificationSound\.tierSound\(overlay,/);
  assert.match(read('watchdog', 'watchdog.js'), /notify\.setRarityGrading\(rarityTiers\.gradingFrom\(self\.options\.achievement\)\)/);
});

test('each emulator can have its own sound, read the same way by the overlay and the toast', () => {
  const ov = { notificationSoundXenia: 'X360.wav', notificationSoundRpcs3: '__none__' };
  for (const sounds of [appSounds, watchdogSounds]) {
    assert.equal(sounds.emulatorSound(ov, 'xenia'), 'X360.wav');
    assert.equal(sounds.emulatorSound(ov, 'rpcs3'), '__none__');
    assert.equal(sounds.emulatorSound(ov, 'shadps4'), '', 'unset follows the main sound');
    assert.equal(sounds.emulatorSound(ov, null), '', 'a game outside an emulator has none');
  }
  const html = read('app', 'view', 'app.html');
  const card = html.match(/<ul id="options-notify-emulators">([\s\S]*?)<\/ul>/)[1];
  for (const emu of ['Xenia', 'Rpcs3', 'Shadps4', 'Kytyps5']) {
    const line = new RegExp(`<li class="emu-notify-row">(?:(?!</li>)[\\s\\S])*option_overlayPreset${emu}(?:(?!</li>)[\\s\\S])*option_overlaySound${emu}`);
    assert.match(card, line, `${emu}: its preset and its sound share one line`);
  }
  assert.match(read('app', 'electron', 'init.js'), /notificationSounds\.emulatorSound\(ov, sourcePlatform\(args\.source\)\)/);
});
