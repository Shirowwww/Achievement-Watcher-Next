'use strict';

/*
  Until the page paints (first open, restore from the taskbar) Windows shows the BrowserWindow's
  backgroundColor, so it must be the theme's, never the manifest's default blue. The renderer
  measures the colour it paints; the main process keeps the last one for the next window.
*/

const fs = require('fs');
const path = require('path');

const DEFAULT_BACKGROUND = '#142236';

const hex2 = (n) => n.toString(16).padStart(2, '0');

// '#rrggbb' for an opaque colour in hex or rgb()/rgba() form, null for anything else.
function normalizeColor(value) {
  const raw = String(value == null ? '' : value).trim().toLowerCase();
  let m = /^#([0-9a-f]{3})$/.exec(raw);
  if (m) return '#' + [...m[1]].map((c) => c + c).join('');
  m = /^#([0-9a-f]{6})(ff)?$/.exec(raw);
  if (m) return '#' + m[1];
  m = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(raw);
  if (!m) return null;
  const channels = [m[1], m[2], m[3]].map(Number);
  if (channels.some((c) => c > 255)) return null;
  if (m[4] !== undefined) {
    const alpha = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    if (!(alpha >= 1)) return null;
  }
  return '#' + channels.map(hex2).join('');
}

// Colour of a theme payload (themeLayers.themePayload), for a first run with nothing measured yet.
function fromPayload(payload) {
  const custom = payload && payload.customTheme && payload.customTheme.bg && payload.customTheme.bg.color;
  const builtin = payload && payload.builtinColors && payload.builtinColors.bg;
  return normalizeColor(custom) || normalizeColor(builtin) || DEFAULT_BACKGROUND;
}

// What the page paints behind everything, whichever way the theme set it (renderer only).
function measure(doc) {
  const probe = doc.createElement('div');
  probe.style.cssText = 'position:fixed;width:0;height:0;visibility:hidden;background:var(--bg-base)';
  doc.body.appendChild(probe);
  const painted = doc.defaultView.getComputedStyle(probe).backgroundColor;
  probe.remove();
  return normalizeColor(painted);
}

// Painted from the first frame of a new page, lifted once the theme is on it.
function earlyCss(color) {
  const c = normalizeColor(color) || DEFAULT_BACKGROUND;
  return `html, body { background: ${c} !important; }`;
}

const stateFile = (userData) => path.join(String(userData || ''), 'cfg', 'windowBackground.json');

function readSaved(userData) {
  try {
    return normalizeColor(JSON.parse(fs.readFileSync(stateFile(userData), 'utf8')).color);
  } catch {
    return null;
  }
}

// Returns the colour kept, or null when it was unusable.
function save(userData, color) {
  const clean = normalizeColor(color);
  if (!clean) return null;
  if (readSaved(userData) === clean) return clean;
  try {
    fs.mkdirSync(path.dirname(stateFile(userData)), { recursive: true });
    fs.writeFileSync(stateFile(userData), JSON.stringify({ color: clean }), 'utf8');
  } catch {
    // A colour that cannot be kept only costs the next open its early paint.
  }
  return clean;
}

module.exports = { DEFAULT_BACKGROUND, normalizeColor, fromPayload, measure, earlyCss, readSaved, save };
