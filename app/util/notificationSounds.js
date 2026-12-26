'use strict';

// Shared sound-file helpers for notification audio: .wav/.mp3/.ogg now also accept .flac/.m4a/.aac,
// which Windows Media Foundation can play.

const fs = require('fs');
const path = require('path');

const SOUND_EXT_RE = /\.(?:wav|mp3|ogg|flac|m4a|aac)$/i;

/*
  Bundled sounds renamed in 3.9.3 for a consistent dropdown ("Playstation5" -> "PlayStation 5",
  "Xbox.v1" -> "Xbox Classic"). A settings file written before that still names the old file, so the
  old name has to keep resolving or every one of those users silently loses their sound.
*/
const RENAMED_SOUNDS = {
  'Playstation.wav': 'PlayStation.wav',
  'Playstation5.wav': 'PlayStation 5.wav',
  'Playstation5 Platinum.wav': 'PlayStation 5 Platinum.wav',
  'Xbox.v1.wav': 'Xbox Classic.wav',
  // "Steam" and "Steam Original" were the same sound twice; only Steam Original ships now.
  'Steam.wav': 'Steam Original.wav',
};

// Current name for a sound the user may have picked under an older name; '' when it was not renamed.
function renamedSound(name) {
  return RENAMED_SOUNDS[String(name || '')] || '';
}

// List sound files across the given directories. User-imported dirs listed AFTER bundled dirs shadow
// same-named bundled files (callers pass [bundledSoundsDir, userSoundsDir]).
function listSoundFiles(dirs) {
  const byName = new Map();
  for (const dir of [].concat(dirs || [])) {
    if (!dir) continue;
    let entries = [];
    try {
      entries = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of entries) {
      if (!SOUND_EXT_RE.test(name)) continue;
      byName.set(name, path.join(dir, name));
    }
  }
  return [...byName.entries()]
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
    .map(([name, file]) => ({ name, file }));
}

// Pick a uniformly random sound file from the merged list; '' when none are available.
function pickRandomSound(dirs) {
  const list = listSoundFiles(dirs);
  if (list.length === 0) return '';
  return list[Math.floor(Math.random() * list.length)].file;
}

// NO_SOUND means silent; '' means "same as the next one".
const NO_SOUND = '__none__';

const TIER_SOUND_KEYS = {
  rare: 'notificationSoundRare',
  bronze: 'notificationSoundBronze',
  silver: 'notificationSoundSilver',
  gold: 'notificationSoundGold',
  platinum: 'notificationSoundPlatinum',
  progress: 'notificationSoundProgress',
};
const UNLOCK_TIERS = ['bronze', 'silver', 'gold'];

/*
  The kinds one notification counts as, most specific first. `tier` is the one its popup shows, from
  rarityTiers.notificationTier: the callers grade it, since the gallery service copies this file alone.
*/
function kindsOf({ notificationType = '', rarityPercent = null, tier = '' } = {}) {
  const type = String(notificationType || '').toLowerCase();
  if (type === 'platinum' || type === 'progress') return [type];
  if (type === 'playtime') return [];
  const rare = rarityPercent != null && rarityPercent !== '' && Number.isFinite(Number(rarityPercent));
  return [...UNLOCK_TIERS.filter((name) => name === tier), ...(rare ? ['rare'] : [])];
}

// The sound picked for this kind of notification: its tier's, then the rare one. '' when none is.
function tierSound(overlay, context) {
  const picked = kindsOf(context).map((kind) => String((overlay || {})[TIER_SOUND_KEYS[kind]] || ''));
  return picked.find(Boolean) || '';
}

// The sound picked for one emulator (notificationPreset.sourcePlatform), standing in for the main
// unlock sound. '' means "same as the main one", NO_SOUND means silent.
const EMULATOR_SOUND_KEYS = {
  xenia: 'notificationSoundXenia',
  rpcs3: 'notificationSoundRpcs3',
  shadps4: 'notificationSoundShadps4',
  kytyps5: 'notificationSoundKytyps5',
};

function emulatorSound(overlay, platform) {
  const key = EMULATOR_SOUND_KEYS[String(platform || '')];
  return key ? String((overlay || {})[key] || '') : '';
}

// A game's own panel can ask for a fresh random pick on each unlock.
const RANDOM_SOUND = '__random__';

/*
  Which sound one notification plays, for the overlay popup (app) and the Windows toast (Watchdog),
  which find files in their own folders (`resolve`, `pickRandom`). A silent event, then the game's own
  choice, a tier/rare/100%/progress sound, then the main one: the emulator's, a random one, the preset's
  own (the popup only knows its preset) or the main sound. A named file that is gone falls back to
  the main one; NO_SOUND anywhere on the way means silence.
*/
function chooseSound(
  { silent = false, gameSound = '', tier = '', emulator = '', random = false, presetSound = '', mainSound = '', progress = false },
  { resolve, pickRandom }
) {
  if (silent || gameSound === NO_SOUND) return '';
  const main = emulator ? (emulator === NO_SOUND ? [] : [emulator, mainSound]) : random ? [RANDOM_SOUND, mainSound] : [presetSound || mainSound];
  const tierWins = !gameSound || progress;
  if (tierWins && tier === NO_SOUND) return '';
  const candidates = tierWins && tier ? [tier, ...main] : gameSound ? [gameSound, ...main] : main;
  for (const name of candidates) {
    if (!name) continue;
    const file = name === RANDOM_SOUND ? pickRandom() : resolve(name);
    if (file) return file;
  }
  return '';
}

/*
  The volume of one notification, in percent (0-200): the tier, rare, 100% or progress volume, then the
  emulator's, then the main one. '' anywhere means "follow the next one", so a settings file without
  these keys plays every notification at the main volume, as before.
*/
const TIER_VOLUME_KEYS = {
  rare: 'notificationVolumeRare',
  bronze: 'notificationVolumeBronze',
  silver: 'notificationVolumeSilver',
  gold: 'notificationVolumeGold',
  platinum: 'notificationVolumePlatinum',
  progress: 'notificationVolumeProgress',
};
const EMULATOR_VOLUME_KEYS = {
  xenia: 'notificationVolumeXenia',
  rpcs3: 'notificationVolumeRpcs3',
  shadps4: 'notificationVolumeShadps4',
  kytyps5: 'notificationVolumeKytyps5',
};
const PROFILE_VOLUME_KEYS = [...Object.values(TIER_VOLUME_KEYS), ...Object.values(EMULATOR_VOLUME_KEYS)];

// A percent between 0 and 200, or '' for "same as the next one".
function normalizeProfileVolume(value) {
  if (value === '' || value == null || typeof value === 'boolean') return '';
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(200, Math.round(n))) : '';
}

function profileVolume(overlay, context = {}, mainVolume = (overlay || {}).notificationVolume) {
  const ov = overlay || {};
  for (const key of [...kindsOf(context).map((kind) => TIER_VOLUME_KEYS[kind]), EMULATOR_VOLUME_KEYS[String(context.platform || '')]]) {
    const value = key ? normalizeProfileVolume(ov[key]) : '';
    if (value !== '') return value;
  }
  const main = Number(mainVolume);
  return Number.isFinite(main) ? Math.max(0, Math.min(200, main)) : 100;
}

// Playback volume between 0 and 1, the middle when the value is unusable.
function clampVolume(volume) {
  const n = Number(volume);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0.5;
}

module.exports = {
  SOUND_EXT_RE,
  RENAMED_SOUNDS,
  NO_SOUND,
  RANDOM_SOUND,
  EMULATOR_SOUND_KEYS,
  renamedSound,
  listSoundFiles,
  pickRandomSound,
  TIER_SOUND_KEYS,
  tierSound,
  emulatorSound,
  chooseSound,
  clampVolume,
  TIER_VOLUME_KEYS,
  EMULATOR_VOLUME_KEYS,
  PROFILE_VOLUME_KEYS,
  normalizeProfileVolume,
  profileVolume,
};
