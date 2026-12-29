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

/*
  One press shows the window, the next hides it. Windows may refuse the focus to a window raised
  from a gamepad, so one this toggle raised counts as in front until it is hidden, loses the focus or
  is `covered` by the window in use: a game clicked again never takes a focus this one did not have.
*/
function createWindowToggle({ current, open, hide, covered = () => false, log = () => {} }) {
  let raised = null;

  return function toggle() {
    const win = current();
    const usable = win && !win.isDestroyed();
    if (usable && win.isVisible() && !win.isMinimized() && (win.isFocused() || (raised === win && !covered(win)))) {
      raised = null;
      log('hidden');
      hide(win);
      return;
    }
    open();
    const shown = current();
    if (!shown || shown.isDestroyed()) {
      log('opening');
      return;
    }
    raised = shown;
    const forget = () => {
      if (raised === shown) raised = null;
      shown.removeListener('blur', forget);
      shown.removeListener('hide', forget);
    };
    shown.on('blur', forget);
    shown.on('hide', forget);
    if (shown.isVisible() && !shown.isFocused()) {
      // Above the others for a moment is enough to end on top without the focus.
      shown.setAlwaysOnTop(true);
      shown.setAlwaysOnTop(false);
    }
    log(`shown: visible=${shown.isVisible()} focused=${shown.isFocused()} covered=${covered(shown)}`);
  };
}

module.exports = { stayQuiet, surface, createWindowToggle };
