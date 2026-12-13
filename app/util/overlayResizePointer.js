'use strict';

/*
  Follows the mouse during an overlay resize on Windows, once the pointer has left the window and the
  page no longer gets its moves. It only reads the button state and the cursor while a gesture lasts:
  no input hook, no pointer grab, no focus request. koffi comes through the Watchdog, as in
  overlayZOrder.js.
*/
const SM_SWAPBUTTON = 23;
const VK_LBUTTON = 1;
const VK_RBUTTON = 2;
const POLL_MS = 16;

function buttonReader(koffiPath) {
  const koffi = require(koffiPath);
  const user32 = koffi.load('user32.dll');
  const held = user32.func('short __stdcall GetAsyncKeyState(int key)');
  const metrics = user32.func('int __stdcall GetSystemMetrics(int index)');
  // GetAsyncKeyState reads the physical button, so a left-handed mouse presses the right one.
  return () => Boolean(held(metrics(SM_SWAPBUTTON) ? VK_RBUTTON : VK_LBUTTON) & 0x8000);
}

function createTracker({ platform = process.platform, getWindow, getCursor, onMove, onEnd, load, log = () => {} } = {}) {
  let active = null;
  let timer = null;
  let readButton = null;

  function stop(token) {
    if (!active || (token != null && active.token !== token)) return;
    active = null;
    clearInterval(timer);
    timer = null;
  }

  function finish(reason) {
    const old = active;
    if (!old) return;
    stop(old.token);
    log(`[overlay] resize pointer ended (${reason})`);
    onEnd(old.token, reason);
  }

  function tick() {
    const state = active;
    if (!state) return;
    try {
      if (getWindow() !== state.window || state.window.isDestroyed() || !state.window.isVisible()) return finish('unavailable');
      if (!readButton()) {
        // The last position counts: the button may come up after a move the timer has not seen.
        onMove(state.token);
        if (active === state) finish('released');
        return;
      }
      const point = getCursor();
      if (!Number.isFinite(point && point.x) || !Number.isFinite(point && point.y)) return finish('no-cursor');
      if (point.x !== state.point.x || point.y !== state.point.y) {
        state.point = point;
        onMove(state.token);
      }
    } catch (err) {
      log(`[overlay] resize pointer failed: ${err.message || err}`);
      if (active === state) finish('error');
    }
  }

  return {
    // True when the main process follows the gesture; false leaves it to the page.
    start(window, token) {
      if (platform !== 'win32' || !Number.isSafeInteger(token) || token < 1) return false;
      if (!window || window !== getWindow() || window.isDestroyed() || !window.isVisible()) return false;
      stop();
      try {
        readButton = readButton || load();
        if (!readButton()) return false;
        const point = getCursor();
        if (!Number.isFinite(point && point.x) || !Number.isFinite(point && point.y)) return false;
        active = { window, token, point };
        timer = setInterval(tick, POLL_MS);
        if (typeof timer.unref === 'function') timer.unref();
        return true;
      } catch (err) {
        stop();
        log(`[overlay] resize pointer unavailable: ${err.message || err}`);
        return false;
      }
    },
    stop,
    isActive: () => active !== null,
  };
}

module.exports = { createTracker, buttonReader, POLL_MS };
