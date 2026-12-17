'use strict';

/*
  The saved theme, put on the main window's page from <head> (ui/earlyTheme.js) before anything
  paints. app.js applies it again once it runs; this only makes the first frames match it, on a
  cold start and on a reopen from the tray alike. The main process builds it, the page applies it.
*/

const userThemes = require('./userThemes.js');

// The id userThemes.applyCss() uses, so app.js later replaces this element instead of adding one.
const STYLE_ID = 'aw-user-theme';

// Same rule as settings.js: an unknown value falls back to the default theme.
function themeName(general, builtinNames) {
  const raw = general && typeof general.theme === 'string' ? general.theme.trim() : '';
  if (!raw) return 'default';
  if (userThemes.usesInjectedCss(raw) || builtinNames.includes(raw)) return raw;
  return 'default';
}

// From options.ini's [general] and, for an injected theme, its payload (themeLayers.themePayload).
function bootTheme(general, payload, builtinNames) {
  const name = themeName(general, builtinNames);
  const injected = userThemes.usesInjectedCss(name);
  const css = injected && payload ? [payload.appCss || '', payload.userCss || ''].join('\n').trim() : '';
  const square = Boolean(general) && (general.squareCorners === true || general.squareCorners === 'true');
  return { name, theme: injected ? 'default' : name, css, square };
}

// Renderer side. Anything malformed leaves the page as it is: app.js still applies the theme.
function applyBootTheme(doc, boot) {
  if (!doc || !doc.documentElement || !boot || typeof boot !== 'object') return false;
  const root = doc.documentElement;
  root.dataset.theme = typeof boot.theme === 'string' && boot.theme ? boot.theme : 'default';
  root.toggleAttribute('data-square-corners', boot.square === true);
  if (typeof boot.css === 'string' && boot.css && doc.head) {
    let style = doc.getElementById(STYLE_ID);
    if (!style) {
      style = doc.createElement('style');
      style.id = STYLE_ID;
      doc.head.appendChild(style);
    }
    style.textContent = boot.css;
  }
  return true;
}

module.exports = { STYLE_ID, themeName, bootTheme, applyBootTheme };
