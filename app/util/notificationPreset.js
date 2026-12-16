'use strict';

/*
  Overlay notification preset resolution. Priority: per-game override > platform preset
  (Xenia/RPCS3/ShadPS4) > main preset. No per-type preset for unlocks: a rare unlock or 100%
  completion is a STATE every preset paints itself (`state-rare`/`tier-*`/`state-platinum`), so a
  second preset for them would be a second way to express the same thing - one that could disagree
  with itself. Playtime is not an unlock state, so its popups may have a preset of their own (one
  for both, or one each for the launch and the end), which then comes first for every game.
*/

const { emulatorPlatformOf } = require('./sourceIdentity.js');

// The preset a fresh install uses, and the one every fallback lands on.
const DEFAULT_PRESET = 'AW Next';

// Scratch preset the builder's Preview button renders through. It is a real preset folder (so the
// preview goes through the exact same notification path as a saved one) but a reserved name, hidden
// from every list so it can never be picked, exported or left behind as a "preset" the user made.
const PREVIEW_PRESET_NAME = '__aw-preview__';

/*
  Bundled presets that no longer ship, mapped to the redesigned preset carrying the same idea.
  This is a FALLBACK, never a rewrite: resolvePresetFolder() looks the saved name up across every
  preset root first, so a user preset under one of these names keeps winning. Only a name that
  resolves to nothing (a removed bundled preset) lands here.
*/
const LEGACY_PRESET_ALIASES = {
  // The former default, and the name it carried before that.
  Shirow: DEFAULT_PRESET,
  Raposo: DEFAULT_PRESET,
  Default: DEFAULT_PRESET,
  Midnight: DEFAULT_PRESET,
  xqjan: DEFAULT_PRESET,
  // Console looks. The platform keeps its own name, so these are the older spellings of it.
  PS4: 'PlayStation',
  'PS5 enhanced': 'PlayStation',
  Trophy: 'PlayStation',
  'Xbox 360': 'Xbox',
  'Xbox One': 'Xbox',
  Orbit: 'Xbox',
  Deck: 'Steam Modern',
  // Renamed when Steam Original joined it, so the two Steam looks read apart.
  Steam: 'Steam Modern',
  // Artwork behind the text.
  'Game Cover': 'Cover',
  Sunset: 'Cover',
  // Quiet, uncoloured cards.
  Clean: 'Glass',
  Modern: 'Glass',
  'Smooth Pop': 'Glass',
  // Loud, high-contrast cards.
  'Neon Future': 'Arcade',
  LAZ0RBOX: 'Arcade',
  /*
    The Xbox Series family: its rare/100% variants existed only for the per-type preset settings,
    which no longer exist (a preset paints those states itself now), so they fold back into one.
  */
  'Xbox Series - Purple': 'Xbox Series',
  'Xbox Series Rare': 'Xbox Series',
  'Xbox Series Rare - Purple': 'Xbox Series',
  'Xbox Series Platinum': 'Xbox Series',
  'Xbox Series Platinum - Purple': 'Xbox Series',
  // Community presets renamed for what they look like rather than who submitted them.
  ArmsofGod: 'Pantheon',
  'Epic Preset': 'Onyx',
  'TigerDX Award': DEFAULT_PRESET,
  mudoss: 'Outline',
  // Community presets dropped for their look; nothing close enough replaces them.
  Hexagon: DEFAULT_PRESET,
  Indiana: DEFAULT_PRESET,
};

// The preset a removed bundled name stands in for, or '' when the name is not one of them.
function legacyPresetAlias(name) {
  const raw = String(name == null ? '' : name).trim();
  return Object.prototype.hasOwnProperty.call(LEGACY_PRESET_ALIASES, raw) ? LEGACY_PRESET_ALIASES[raw] : '';
}

// The emulator whose preset and sound a source follows; a recompiled game follows its console's.
const sourcePlatform = emulatorPlatformOf;

/*
  Every preset this notification may use, most specific first.

  A caller that can check whether a name still resolves to a folder walks the list and takes the
  first that does, so a per-game override naming a preset that was since deleted or renamed falls
  back to the platform/global choice instead of jumping straight to the default.
*/
function presetPriority({ presets = {}, source = '', kind = '' } = {}) {
  const platform = sourcePlatform(source);
  return [
    String(kind || '').toLowerCase() === 'playtime' ? presets.playtime || '' : '',
    // One game, chosen in its own panel: more specific than anything else, so it wins.
    presets.game || '',
    platform ? presets[platform] || '' : '',
    presets.main || DEFAULT_PRESET,
  ].filter(Boolean);
}

// Whether the preset that paints a popup is the one picked for playtime (or what its old name became).
function isPlaytimePreset(resolvedName, pickedName) {
  const picked = String(pickedName == null ? '' : pickedName).trim();
  if (!picked || !resolvedName) return false;
  return resolvedName === picked || legacyPresetAlias(picked) === resolvedName;
}

// The two playtime popups, and the [overlay] key of each one's own preset ('' = the shared one).
const PLAYTIME_PRESET_KEYS = Object.freeze({
  launch: 'notificationPresetPlaytimeLaunch',
  end: 'notificationPresetPlaytimeEnd',
});

function playtimePhaseOf(value) {
  const phase = String(value == null ? '' : value).toLowerCase();
  return Object.hasOwn(PLAYTIME_PRESET_KEYS, phase) ? phase : '';
}

/*
  The preset picked for one playtime popup: its own, else the one both share, else '' (the unlock
  preset). An unknown phase takes the shared one, as every popup did before they were told apart.
*/
function playtimePresetFor(overlay, phase) {
  const ov = overlay && typeof overlay === 'object' ? overlay : {};
  const key = PLAYTIME_PRESET_KEYS[playtimePhaseOf(phase)];
  const own = key && typeof ov[key] === 'string' ? ov[key].trim() : '';
  const shared = typeof ov.notificationPresetPlaytime === 'string' ? ov.notificationPresetPlaytime.trim() : '';
  return own || shared;
}

/*
  What Settings saves from its two menus: one shared preset while both popups use the same, else
  each its own with nothing shared, so a popup left on "Same as unlocks" stays on the unlock preset.
*/
function playtimePresetValues(launch, end) {
  const launchName = String(launch == null ? '' : launch).trim();
  const endName = String(end == null ? '' : end).trim();
  const same = launchName === endName;
  return {
    notificationPresetPlaytime: same ? launchName : '',
    [PLAYTIME_PRESET_KEYS.launch]: same ? '' : launchName,
    [PLAYTIME_PRESET_KEYS.end]: same ? '' : endName,
  };
}

function resolvePreset(args) {
  return presetPriority(args)[0] || DEFAULT_PRESET;
}

/*
  First candidate that still exists in the shared preset catalog. Each saved name wins over its
  legacy alias, so a user-created preset that reused an old bundled name remains authoritative.
*/
function resolveAvailablePresetName(names, isAvailable) {
  const available = typeof isAvailable === 'function' ? isAvailable : () => true;
  for (const name of Array.isArray(names) ? names : []) {
    if (available(name)) return name;
    const alias = legacyPresetAlias(name);
    if (alias && available(alias)) return alias;
  }
  return DEFAULT_PRESET;
}

function resolveAvailablePreset(args, isAvailable) {
  return resolveAvailablePresetName(presetPriority(args), isAvailable);
}

module.exports = {
  DEFAULT_PRESET,
  PREVIEW_PRESET_NAME,
  LEGACY_PRESET_ALIASES,
  legacyPresetAlias,
  sourcePlatform,
  presetPriority,
  isPlaytimePreset,
  PLAYTIME_PRESET_KEYS,
  playtimePhaseOf,
  playtimePresetFor,
  playtimePresetValues,
  resolvePreset,
  resolveAvailablePresetName,
  resolveAvailablePreset,
};
