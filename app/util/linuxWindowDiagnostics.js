'use strict';

/*
  Where a Linux compositor really put a popup or the overlay, for the log: AW asks for a position,
  but under Wayland or a compositor rule the window can land elsewhere, and a report of "the popup
  is in the wrong corner" needs both boxes. Read a moment after the window is shown, a few times at
  most per window; a window that takes the focus it should not is reported too.
*/

const SETTLE_MS = 120;
const MAX_SAMPLES = 4;
const TOLERANCE_PX = 2;

function sameBox(a, b) {
  return ['x', 'y', 'width', 'height'].every((key) => Math.abs(Number(a[key]) - Number(b[key])) <= TOLERANCE_PX);
}

function createWindowDiagnostics({ log, session = () => ({}), settleMs = SETTLE_MS, platform = process.platform }) {
  const tracked = new WeakSet();

  function track(win, { kind, requested, display = null, interactive = () => false }) {
    if (platform !== 'linux' || !win || tracked.has(win)) return;
    tracked.add(win);
    let samples = 0;
    let timer = null;
    const report = () => {
      if (win.isDestroyed() || samples >= MAX_SAMPLES) return;
      samples += 1;
      try {
        const actual = win.getBounds();
        const facts = session();
        log(
          `[window] ${kind} placed: asked ${JSON.stringify(requested)}, got ${JSON.stringify(actual)}` +
            ` (${sameBox(actual, requested) ? 'as asked' : 'moved by the compositor'}${display ? `, work area ${JSON.stringify(display.workArea)}` : ''}` +
            `, focused ${win.isFocused()}, session ${facts.sessionType || '?'} through ${facts.ozonePlatform || '?'})`
        );
      } catch (err) {
        log(`[window] ${kind} placement unreadable: ${err.message || err}`);
      }
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(report, settleMs);
      if (typeof timer.unref === 'function') timer.unref();
    };
    win.on('show', schedule);
    win.on('focus', () => {
      if (!interactive()) log(`[window] ${kind} took the keyboard focus, which it should not`);
    });
    win.once('closed', () => clearTimeout(timer));
    if (win.isVisible()) schedule();
  }

  return { track };
}

module.exports = { createWindowDiagnostics, sameBox };
