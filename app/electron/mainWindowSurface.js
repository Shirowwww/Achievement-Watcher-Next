'use strict';

// A toast or notification click opens the game page, but while a game runs the window may only be
// prepared: taking the foreground costs the player the game's input (exclusive fullscreen included).
function stayQuiet({ fromNotification, gameRunning }) {
  return fromNotification === true && gameRunning === true;
}

// Brings the main window up. Returns true when it was hidden and is now shown.
function surface(win, { inactive = false } = {}) {
  const wasHidden = !win.isVisible();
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
