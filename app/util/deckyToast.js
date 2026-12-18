'use strict';

/*
  Linux only: the look of the Steam toasts the Decky plugin draws in Game Mode, from the
  `[notification_decky]` section. Steam owns the frame; these only change what the plugin puts inside.
  The accent is stored by name, since a bare `#` starts a comment in options.ini.
*/

const ACCENTS = { blue: '#67baf0', emerald: '#2ecc71', gold: '#f1c40f', magenta: '#e84393', orange: '#fd9644' };
const DEFAULT_ACCENT = 'default';
const MIN_SECONDS = 1;
const MAX_SECONDS = 60;
const DEFAULT_SECONDS = 5;

function normalizeSeconds(value) {
  const seconds = Math.round(Number(value));
  if (value === '' || value == null || !Number.isFinite(seconds)) return DEFAULT_SECONDS;
  return Math.max(MIN_SECONDS, Math.min(MAX_SECONDS, seconds));
}

// The section filled and kept valid; an empty one gives the toasts AW always showed.
function normalizeDeckyToast(section) {
  const source = section && typeof section === 'object' && !Array.isArray(section) ? section : {};
  const accent = String(source.accent || '').toLowerCase();
  return {
    accent: Object.hasOwn(ACCENTS, accent) ? accent : DEFAULT_ACCENT,
    rarity: source.rarity !== false,
    progressBar: source.progressBar !== false,
    duration: normalizeSeconds(source.duration),
  };
}

// The fields one notice carries to the plugin; '' as accent keeps the plugin's own colours.
function noticeStyle(section) {
  const style = normalizeDeckyToast(section);
  return {
    accent: ACCENTS[style.accent] || '',
    showRarity: style.rarity,
    showProgress: style.progressBar,
    duration: style.duration * 1000,
  };
}

module.exports = { ACCENTS, DEFAULT_ACCENT, MIN_SECONDS, MAX_SECONDS, DEFAULT_SECONDS, normalizeDeckyToast, noticeStyle };
