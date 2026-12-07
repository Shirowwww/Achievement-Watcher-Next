'use strict';

// Settings > Appearance > Square corners: app.css zeroes the corner radii under this attribute on <html>.
const ATTRIBUTE = 'data-square-corners';

function isSquare(general) {
  return Boolean(general) && general.squareCorners === true;
}

function apply(doc, square) {
  if (!doc || !doc.documentElement) return;
  doc.documentElement.toggleAttribute(ATTRIBUTE, square === true);
}

module.exports = { ATTRIBUTE, isSquare, apply };
