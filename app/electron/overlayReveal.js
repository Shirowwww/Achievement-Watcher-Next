'use strict';

// The page answers after two frames; one that never does must not leave the overlay invisible.
const PAINT_TIMEOUT_MS = 500;
// Measured: right after the two frames the lower half can still be missing, two frames later never.
const SETTLE_MS = 34;
const FADE_MS = 120;
const FADE_STEP_MS = 15;
const TWO_FRAMES = 'new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const latest = new WeakMap();

// Windows can draw a window just shown with only its top part painted, for one frame: it is shown
// transparent and made visible once the page has drawn it whole.
async function showPainted(win, show, { platform = process.platform, timeoutMs = PAINT_TIMEOUT_MS, settleMs = SETTLE_MS } = {}) {
  if (platform !== 'win32') {
    show();
    return;
  }
  const turn = {};
  latest.set(win, turn);
  win.setOpacity(0);
  try {
    show();
    await Promise.race([win.webContents.executeJavaScript(TWO_FRAMES).catch(() => {}), wait(timeoutMs)]);
    await wait(settleMs);
  } finally {
    // A later opening of the same window makes it visible itself.
    if (latest.get(win) === turn && !win.isDestroyed()) win.setOpacity(1);
  }
}

// Windows fades a shown window in but cuts a hidden one. `hide` runs once, at the end of the fade or
// when the returned function is called, for a window needed again before that.
function fadeOut(win, hide, { platform = process.platform, animated = true, durationMs = FADE_MS } = {}) {
  let timer = null;
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearInterval(timer);
    if (win.isDestroyed()) return;
    hide();
    if (platform === 'win32') win.setOpacity(1);
  };
  // An opening still waiting for its page must not make the window visible again.
  latest.set(win, {});
  if (platform !== 'win32' || !animated) {
    finish();
    return finish;
  }
  const from = win.getOpacity();
  const start = performance.now();
  timer = setInterval(() => {
    const left = 1 - (performance.now() - start) / durationMs;
    if (left <= 0 || win.isDestroyed()) finish();
    else win.setOpacity(from * left);
  }, FADE_STEP_MS);
  return finish;
}

module.exports = { showPainted, fadeOut };
