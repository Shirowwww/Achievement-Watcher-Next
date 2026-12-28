'use strict';

const { fitWindowBoundsToWorkArea } = require('../util/windowBounds.js');

// A toast or notification click opens the game page, but while a game runs the window may only be
// prepared: taking the foreground costs the player the game's input (exclusive fullscreen included).
function stayQuiet({ fromNotification, gameRunning }) {
  return fromNotification === true && gameRunning === true;
}

// Windows moves the open windows off a screen that goes away, never a hidden one: shown again it
// would sit where no screen is. One still partly on a screen is where the user left it.
function bringOntoScreen(win, workAreaFor) {
  const bounds = win.getBounds();
  const area = workAreaFor(bounds);
  const seen = bounds.x < area.x + area.width && bounds.x + bounds.width > area.x && bounds.y < area.y + area.height && bounds.y + bounds.height > area.y;
  if (!seen) win.setBounds(fitWindowBoundsToWorkArea(bounds, area));
}

// Brings the main window up. Returns true when it was hidden and is now shown.
function surface(win, { inactive = false, workAreaFor = null } = {}) {
  const wasHidden = !win.isVisible();
  if (wasHidden && workAreaFor && !win.isMinimized()) bringOntoScreen(win, workAreaFor);
  if (inactive) {
    if (wasHidden) win.showInactive();
    return wasHidden;
  }
  if (win.isMinimized()) win.restore();
  if (wasHidden) win.show();
  win.focus();
  return wasHidden;
}

module.exports = { stayQuiet, surface };
