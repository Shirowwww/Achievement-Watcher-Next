'use strict';

/*
  How a library tile is sized and which parts of it are drawn (issue #56: "there's a ton of wasted
  space... an option to hide the progress bar, the platform, the game health and the game name, each
  one independently").

  Two multipliers and a set of flags, shared by the settings normalizer (which writes options.ini) and
  the renderer (which turns them into CSS custom properties and classes on #game-list), so a value
  can never be clamped one way when saved and another way when applied.

  The scale bounds are deliberately narrow: below 0.7 the cover art stops being readable at the
  title level, above 1.6 a default-width window fits two columns. Density goes down to 0 - "no gap
  at all" is a look people ask for - but not above 1.5, past which the grid reads as unrelated
  cards rather than one library.
*/

const TILE_SCALE = Object.freeze({ min: 0.7, max: 1.6, default: 1, step: 0.05 });
const DENSITY = Object.freeze({ min: 0, max: 1.5, default: 1, step: 0.05 });

// Which piece of tile chrome each flag draws, and the class that hides it. The renderer iterates
// this list, so adding a toggle is one entry here plus one CSS rule plus one Settings row.
const TOGGLES = Object.freeze([
  Object.freeze({ key: 'libraryShowTitle', hiddenClass: 'hide-tile-title' }),
  Object.freeze({ key: 'libraryShowProgress', hiddenClass: 'hide-tile-progress' }),
  // The "No achievements" bar of a game Steam confirmed has none: left out unless asked for (#123).
  Object.freeze({ key: 'libraryShowEmptyProgress', hiddenClass: 'hide-tile-empty-progress', shownByDefault: false }),
  Object.freeze({ key: 'libraryShowSource', hiddenClass: 'hide-tile-source' }),
  Object.freeze({ key: 'libraryShowHealth', hiddenClass: 'hide-tile-health' }),
  // The "i" of a game the store or an account vouches for (#300), apart from the health dot.
  Object.freeze({ key: 'libraryShowOwnership', hiddenClass: 'hide-tile-ownership' }),
  // The crossed-out bell of a game whose own notifications are off.
  Object.freeze({ key: 'libraryShowMuted', hiddenClass: 'hide-tile-muted' }),
  Object.freeze({ key: 'libraryShowAchievementButton', hiddenClass: 'hide-tile-achievement-button' }),
  Object.freeze({ key: 'libraryShowConfigButton', hiddenClass: 'hide-tile-config-button' }),
  // Older options.ini files call this one showPlayButton, so the key keeps its historical name
  // rather than gaining a library prefix: renaming it would silently reset everyone's choice.
  Object.freeze({ key: 'showPlayButton', hiddenClass: 'hide-play-button' }),
]);

// Where the platform icon and the marks beside it sit: under the artwork, or in its
// corner all the time or while the tile is hovered. Same place in every view that is a grid.
const COVER_ICONS = Object.freeze({
  off: Object.freeze([]),
  always: Object.freeze(['tile-icons-on-cover']),
  hover: Object.freeze(['tile-icons-on-cover', 'tile-icons-on-hover']),
});

const normalizeCoverIcons = (value) => (Object.hasOwn(COVER_ICONS, value) ? value : 'off');

// The hover depth of ui/libraryDepth.js: the tile's lean and the cover behind the library. On
// unless switched off, like the toggles, but kept apart from them because they hide nothing.
const EFFECTS = Object.freeze([
  Object.freeze({ key: 'libraryTilt', offClass: 'no-tile-tilt' }),
  Object.freeze({ key: 'libraryAmbient', offClass: 'no-library-ambient' }),
]);

// How strong each effect is. options.ini keeps true for Normal, so a file written before the levels
// existed reads as it did; false stays "off" and is handled by EFFECTS above.
const EFFECT_LEVELS = Object.freeze(['subtle', 'normal', 'strong']);
const TILT_DEG = Object.freeze({ subtle: 3, normal: 5, strong: 8 });
// veil: how much of the theme lies over the cover; panel: how opaque the grid's own fill stays.
const AMBIENT_MIX = Object.freeze({
  subtle: Object.freeze({ veil: 0.84, panel: 76 }),
  normal: Object.freeze({ veil: 0.7, panel: 62 }),
  strong: Object.freeze({ veil: 0.5, panel: 44 }),
});

function effectLevel(value) {
  return EFFECT_LEVELS.includes(value) ? value : 'normal';
}

// The Settings dropdown and options.ini: false is off, true is Normal, the other two keep their name.
function effectFromSelect(value) {
  if (value === 'false') return false;
  return value === 'subtle' || value === 'strong' ? value : true;
}

function effectToSelect(value) {
  if (value === false || value === 'false') return 'false';
  return value === 'subtle' || value === 'strong' ? value : 'true';
}

// A value out of range is clamped, not rejected: options.ini is hand-editable, and a 5 there should
// mean "as big as it goes", not "reset everything I chose".
function clamp(value, { min, max, default: fallback }) {
  // Number(null) and Number('') are both 0, so an absent value would be clamped to the minimum
  // rather than left at the default: an options.ini that never mentioned the setting would come
  // back as the smallest tiles in the range. Absent is decided before the conversion.
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return fallback;
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

// Rounded to the step the slider uses, so a saved value and a slider position always agree. The
// trailing toFixed drops binary-float noise (0.7 comes back as 0.7000000000000001 otherwise), which
// would land in options.ini and read as a hand-edited value on the next load.
function quantize(value, step) {
  return Number((Math.round(value / step) * step).toFixed(4));
}

function normalizeTileScale(value) {
  return quantize(clamp(value, TILE_SCALE), TILE_SCALE.step);
}

// Width or height of a tile on its own, on top of the tile size.
const normalizeTileStretch = normalizeTileScale;

function normalizeDensity(value) {
  return quantize(clamp(value, DENSITY), DENSITY.step);
}

/*
  The achievement settings block -> what the renderer needs: the two CSS custom properties and the
  list of classes to put on #game-list. Missing keys mean "shipped default" (true / 1), so an
  options.ini written by an older version needs no migration.
*/
// Only an explicit false hides a toggle that is shown by default, and only an explicit true shows
// one that is not, so an older options.ini without the key keeps each toggle's shipped default.
function isShown(settings, toggle) {
  const value = settings[toggle.key];
  if (toggle.shownByDefault === false) return value === true || value === 'true';
  return value !== false;
}

function resolve(achievement) {
  const settings = achievement && typeof achievement === 'object' ? achievement : {};
  const hiddenClasses = TOGGLES.filter((toggle) => !isShown(settings, toggle)).map((toggle) => toggle.hiddenClass);
  return {
    tileScale: normalizeTileScale(settings.libraryTileScale),
    tileWidth: normalizeTileStretch(settings.libraryTileWidth),
    tileHeight: normalizeTileStretch(settings.libraryTileHeight),
    density: normalizeDensity(settings.libraryDensity),
    hiddenClasses,
    // Every class this module owns, so the renderer can clear them before applying the current set
    // without knowing which ones it added last time.
    allClasses: TOGGLES.map((toggle) => toggle.hiddenClass),
    iconClasses: [...COVER_ICONS[normalizeCoverIcons(settings.libraryCoverIcons)]],
    allIconClasses: [...COVER_ICONS.hover],
    offEffects: EFFECTS.filter((effect) => settings[effect.key] === false).map((effect) => effect.offClass),
    allEffects: EFFECTS.map((effect) => effect.offClass),
    tiltDeg: TILT_DEG[effectLevel(settings.libraryTilt)],
    ambientMix: AMBIENT_MIX[effectLevel(settings.libraryAmbient)],
  };
}

// How a tile writes its playtime: 'auto' turns a long one into days and hours, 'hours' never does,
// 'seconds' is 'hours' down to the second.
const PLAYTIME_UNITS = Object.freeze(['auto', 'hours', 'seconds']);
const UNITS_BY_MODE = Object.freeze({ hours: ['hours', 'minutes'], seconds: ['hours', 'minutes', 'seconds'] });

function normalizePlaytimeUnits(value) {
  return PLAYTIME_UNITS.includes(value) ? value : 'auto';
}

// The units to write `seconds` with, or null for the shared default (under a minute: seconds alone).
function playtimeUnits(seconds, mode) {
  const units = UNITS_BY_MODE[normalizePlaytimeUnits(mode)];
  return units && Number(seconds) >= 60 ? [...units] : null;
}

module.exports = {
  TILE_SCALE,
  DENSITY,
  TOGGLES,
  COVER_ICONS,
  EFFECTS,
  EFFECT_LEVELS,
  TILT_DEG,
  AMBIENT_MIX,
  effectFromSelect,
  effectToSelect,
  PLAYTIME_UNITS,
  UNITS_BY_MODE,
  normalizeTileScale,
  normalizeTileStretch,
  normalizeDensity,
  normalizeCoverIcons,
  normalizePlaytimeUnits,
  playtimeUnits,
  resolve,
};
