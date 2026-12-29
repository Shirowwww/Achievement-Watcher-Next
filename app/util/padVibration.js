'use strict';

/*
  How a controller vibrates on an unlock: Settings > Notifications > Vibration strength and length,
  read by options.ini's schema and by the Watchdog, which also takes them from the sliders' preview.
*/

// The strength both systems always had: XInput ran at half, the Linux kernel effect at full.
const STRENGTH = Object.freeze({ min: 10, max: 100, initial: process.platform === 'linux' ? 100 : 50 });
const SECONDS = Object.freeze({ min: 0.2, max: 3, initial: 0.6 });

function within({ min, max, initial }, value, decimals) {
  const read = value === '' || value === null || typeof value === 'boolean' ? NaN : Number(value);
  if (!Number.isFinite(read)) return initial;
  const unit = 10 ** decimals;
  return Math.min(max, Math.max(min, Math.round(read * unit) / unit));
}

const normalizeStrength = (value) => within(STRENGTH, value, 0);
const normalizeSeconds = (value) => within(SECONDS, value, 1);

// What the two rumble modules take, from the [notification] section or the same two keys.
function vibrationOf(notification) {
  const { rumbleStrength, rumbleSeconds } = notification || {};
  return { strength: normalizeStrength(rumbleStrength), durationMs: Math.round(normalizeSeconds(rumbleSeconds) * 1000) };
}

module.exports = { STRENGTH, SECONDS, normalizeStrength, normalizeSeconds, vibrationOf };
