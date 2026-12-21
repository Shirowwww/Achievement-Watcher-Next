'use strict';

/*
  The look of the Pause and enlarge card ([overlay] notificationExpand* in options.ini), read and
  bounded in one place for Settings, options.ini normalisation and the main process.
*/

const EXPAND_STYLES = Object.freeze(['ps5', 'xbox', 'compact', 'preset']);
const EXPAND_SIZES = Object.freeze(['s', 'm', 'l']);
const EXPAND_BLOCKS = Object.freeze(['description', 'progress', 'rarity', 'keys']);
const EXPAND_OPACITY = Object.freeze({ min: 40, max: 100, fallback: 96 });
// Each style's own accent, used while the colour option is left empty.
const EXPAND_STYLE_ACCENTS = Object.freeze({ ps5: '#4f8ff7', xbox: '#3fb950', compact: '#8ea2ff', preset: '#4f8ff7' });

const EXPAND_DEFAULTS = Object.freeze({
  notificationExpandStyle: 'ps5',
  notificationExpandSize: 'm',
  notificationExpandAccent: '',
  notificationExpandOpacity: EXPAND_OPACITY.fallback,
  notificationExpandBlocks: EXPAND_BLOCKS.join(','),
  notificationExpandAnimation: true,
});

function oneOf(value, allowed, fallback) {
  const text = String(value == null ? '' : value).trim().toLowerCase();
  return allowed.includes(text) ? text : fallback;
}

// '' is the style's own colour; anything but a #rrggbb colour falls back to it.
function accentOf(value) {
  const text = String(value == null ? '' : value).trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(text) ? text : '';
}

function opacityOf(value) {
  const number = Math.round(Number(value));
  if (value === '' || value == null || !Number.isFinite(number)) return EXPAND_OPACITY.fallback;
  return Math.max(EXPAND_OPACITY.min, Math.min(EXPAND_OPACITY.max, number));
}

// A list saved as text; unset means every block, an empty text means none.
function blocksOf(value) {
  if (value == null || (typeof value !== 'string' && !Array.isArray(value))) return [...EXPAND_BLOCKS];
  const asked = (Array.isArray(value) ? value : value.split(',')).map((entry) => String(entry).trim().toLowerCase());
  return EXPAND_BLOCKS.filter((block) => asked.includes(block));
}

// The card options from an [overlay] section, every value bounded.
function readExpandOptions(overlay) {
  const ov = overlay && typeof overlay === 'object' ? overlay : {};
  return {
    style: oneOf(ov.notificationExpandStyle, EXPAND_STYLES, EXPAND_DEFAULTS.notificationExpandStyle),
    size: oneOf(ov.notificationExpandSize, EXPAND_SIZES, EXPAND_DEFAULTS.notificationExpandSize),
    accent: accentOf(ov.notificationExpandAccent),
    opacity: opacityOf(ov.notificationExpandOpacity),
    blocks: blocksOf(ov.notificationExpandBlocks),
    animation: ov.notificationExpandAnimation !== false && String(ov.notificationExpandAnimation) !== 'false',
  };
}

// A Settings test has no game of its own: it shows this sample so the card's progress row can be judged.
const EXPAND_SAMPLE_PROGRESS = Object.freeze({ unlocked: 37, total: 52 });

// The sample game progress a test popup of this kind carries: a platinum is the full count, playtime none.
function sampleGameProgress(kind) {
  if (kind === 'playtime') return null;
  const { unlocked, total } = EXPAND_SAMPLE_PROGRESS;
  return kind === 'platinum' ? { unlocked: total, total } : { unlocked, total };
}

// Writes the bounded values back in options.ini form, leaving other keys alone.
function normalizeExpandOptions(overlay) {
  const read = readExpandOptions(overlay);
  return {
    ...overlay,
    notificationExpandStyle: read.style,
    notificationExpandSize: read.size,
    notificationExpandAccent: read.accent,
    notificationExpandOpacity: read.opacity,
    notificationExpandBlocks: read.blocks.join(','),
    notificationExpandAnimation: read.animation,
  };
}

module.exports = {
  EXPAND_STYLES,
  EXPAND_SIZES,
  EXPAND_BLOCKS,
  EXPAND_OPACITY,
  EXPAND_STYLE_ACCENTS,
  EXPAND_DEFAULTS,
  EXPAND_SAMPLE_PROGRESS,
  sampleGameProgress,
  readExpandOptions,
  normalizeExpandOptions,
};
