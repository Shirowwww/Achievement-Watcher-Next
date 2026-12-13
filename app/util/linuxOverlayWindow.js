'use strict';

/*
  Linux-only hardening for the in-game overlay window, kept apart from init.js. Under X11 (or AW
  relaunched through XWayland) KWin can re-place a notification-type window after it is mapped, and a
  window that takes focus pulls the game out of fullscreen; these helpers keep both from happening.
*/

const RECONCILE_DELAYS_MS = [0, 75, 200, 500, 1000];

// Electron goes native Wayland only on this variable without --ozone-platform=x11 (linuxSession.js).
function displayBackend({ env = process.env, argv = process.argv } = {}) {
  if (argv.includes('--ozone-platform=x11')) return 'x11';
  if (argv.includes('--ozone-platform=wayland')) return 'wayland';
  return env.XDG_SESSION_TYPE === 'wayland' ? 'wayland' : 'x11';
}

function isKde(env) {
  return /kde|plasma/i.test(`${env.XDG_CURRENT_DESKTOP || ''} ${env.DESKTOP_SESSION || ''}`);
}

/*
  Keeps the overlay from ever taking focus from the game: blur if it got it, then not focusable.
  Returns what it did for the log, or null off Linux (Windows keeps its own focus handling).
*/
function keepFromFocus(win, { platform = process.platform } = {}) {
  if (platform !== 'linux' || !win || win.isDestroyed()) return null;
  const hadFocus = win.isFocused();
  if (hadFocus) win.blur();
  win.setFocusable(false);
  return { hadFocus, focused: win.isFocused() };
}

function pointOf(bounds) {
  return bounds && Number.isFinite(bounds.x) && Number.isFinite(bounds.y) ? { x: Math.round(bounds.x), y: Math.round(bounds.y) } : null;
}

function samePoint(a, b) {
  return Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1;
}

/*
  Puts the window back where AW asked after KWin moved it on map, a few times over one second, and
  stops as soon as the user drags it (will-move). Only on KDE under X11, where the move was seen.
*/
function createPlacementKeeper({ platform = process.platform, env = process.env, argv = process.argv, log = () => {}, timers = { setTimeout, clearTimeout } } = {}) {
  const states = new WeakMap();
  const supported = platform === 'linux' && isKde(env) && displayBackend({ env, argv }) === 'x11';

  function cancel(win) {
    const state = states.get(win);
    if (!state) return;
    for (const timer of state.timers) timers.clearTimeout(timer);
    state.timers = [];
  }

  function check(win, state, last, reason) {
    if (win.isDestroyed() || !win.isVisible()) return cancel(win);
    const actual = pointOf(win.getBounds());
    if (actual && !samePoint(actual, state.target)) {
      win.setPosition(state.target.x, state.target.y, false);
      log(`[overlay] Linux placement restored after ${reason}: compositor put it at ${actual.x},${actual.y}`);
    }
    if (!last) return;
    state.timers = [];
    const result = pointOf(win.getBounds());
    if (result && !samePoint(result, state.target)) log(`[overlay] Linux placement unconfirmed: asked ${state.target.x},${state.target.y}, got ${result.x},${result.y}`);
  }

  function reconcile(win, requested, reason = 'resize') {
    const state = states.get(win);
    const target = pointOf(requested);
    if (!state || !target) return;
    cancel(win);
    state.target = target;
    if (win.isDestroyed() || !win.isVisible()) return;
    RECONCILE_DELAYS_MS.forEach((delay, index) => {
      const timer = timers.setTimeout(() => {
        try {
          check(win, state, index === RECONCILE_DELAYS_MS.length - 1, reason);
        } catch (err) {
          cancel(win);
          log(`[overlay] Linux placement failed: ${err && err.message}`);
        }
      }, delay);
      if (timer && typeof timer.unref === 'function') timer.unref();
      state.timers.push(timer);
    });
  }

  function attach(win, requested) {
    const target = pointOf(requested);
    if (!supported || !target || states.has(win)) return false;
    const state = { target, timers: [] };
    states.set(win, state);
    win.on('show', () => reconcile(win, state.target, 'show'));
    win.on('hide', () => {
      // A hide during the first placement must not keep the compositor's temporary spot.
      try {
        const actual = pointOf(win.getBounds());
        if (actual && (state.timers.length === 0 || samePoint(actual, state.target))) state.target = actual;
      } catch {
        // A window torn down while hiding has no bounds to keep.
      }
      cancel(win);
    });
    win.on('will-move', () => cancel(win));
    win.once('closed', () => {
      cancel(win);
      states.delete(win);
    });
    return true;
  }

  return { supported, attach, reconcile, cancel };
}

module.exports = { displayBackend, keepFromFocus, createPlacementKeeper, RECONCILE_DELAYS_MS };
