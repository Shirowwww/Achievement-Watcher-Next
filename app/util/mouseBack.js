'use strict';

/*
  The mouse Back button, one step at a time (ui/game.js). It reaches the page twice on some systems:
  as a mouseup with button 3 and as the window's `browser-backward` app command (Electron sends both on
  Linux, mouse software can on Windows), so the second copy of one press is dropped.
*/
const ECHO_MS = 500;

// 'settings', 'overview', 'library' or null: what Back closes or goes back to.
function mouseBackAction({ onboardingOpen, dialogOpen, settingsOpen, gamePageOpen, overviewButtonShown } = {}) {
  // A dialog over the page (a prompt, Game Health, the capture viewer...) is left to its own buttons.
  if (onboardingOpen || dialogOpen) return null;
  if (settingsOpen) return 'settings';
  if (!gamePageOpen) return null;
  return overviewButtonShown ? 'overview' : 'library';
}

// True when `source` repeats a press the other source has just delivered.
function isEchoOfLastPress(last, source, now) {
  return Boolean(last) && last.source !== source && now - last.at >= 0 && now - last.at < ECHO_MS;
}

module.exports = { mouseBackAction, isEchoOfLastPress, ECHO_MS };
