'use strict';

/*
  The two changes every SAN card stylesheet gets on its way into a preset, shared by
  tools/sync-san-notify.js and the stylesheets a .san brings (see SOURCES.md).
*/

// SAN's window is the card plus 25px of glow room on each side, and its viewport units measure that
// window; base.css defines --sanvw and --sanvh as one hundredth of it.
const CARD_UNITS = {
  vw: 'var(--sanvw)',
  vh: 'var(--sanvh)',
  vmax: 'max(var(--sanvw), var(--sanvh))',
  vmin: 'min(var(--sanvw), var(--sanvh))',
};

function toCardUnits(css) {
  return css.replace(/(-?\d*\.?\d+)(vmax|vmin|vw|vh)\b/g, (m, value, unit) => `calc(${value} * ${CARD_UNITS[unit]})`);
}

// AW Next ships SAN's faces in fonts.css (WOFF2), so a card's own @font-face rules go.
function withoutFontFaces(css) {
  return css.replace(/@font-face\s*\{[^}]*\}\s*/g, '');
}

module.exports = { toCardUnits, withoutFontFaces };
