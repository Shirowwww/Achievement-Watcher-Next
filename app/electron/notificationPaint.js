'use strict';

/*
  When an overlay popup can be photographed or clipped. A preset's render-ready call only says its
  payload is in place, and most presets send it as their entry animation starts, so the page is then
  measured: its text must really be painted, then stop moving. A popup that paints nothing within
  PREPARE_TIMEOUT_MS of its window is reported as failed, and no souvenir is taken of it.
*/

const { randomUUID } = require('crypto');

// How long a preset may take to send its own call; past that the page is examined anyway.
const SIGNAL_WAIT_MS = 4000;
// How long the page may keep moving once examined: one that never settles is shot as it is.
const SETTLE_LIMIT_MS = 3000;
// From the window's creation to visible text: past that the popup has failed for the souvenirs.
const PREPARE_TIMEOUT_MS = 15000;
// Consecutive checks text must stay visible to count as painted, not a frame caught mid-fade.
const PAINTED_CHECKS = 2;

/*
  Runs inside the popup page (serialised by watchPaint), so it must not close over anything. What
  is on screen is measured rather than read from keyframes: an implicit keyframe reports the base
  style, not the value it really starts from, and a slow background drift never moves the text.
*/
function settleProbe(limitMs, visibleLimitMs, paintedChecks) {
  const STABLE_CHECKS = 3;
  const STEP_MS = 40;
  // A delayed animation starting this soon is an entry still to come, not an exit planned for later.
  const IMMINENT_MS = 400;

  const opacityOf = (element) => {
    let value = 1;
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return 0;
      value *= Number(style.opacity);
    }
    return value;
  };

  // The part of the element its clipping ancestors and the window leave visible.
  const visibleBox = (element) => {
    let { left, top, right, bottom } = element.getBoundingClientRect();
    for (let node = element.parentElement; node && node !== document.documentElement; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.overflowX === 'visible' && style.overflowY === 'visible' && style.clipPath === 'none') continue;
      const clip = node.getBoundingClientRect();
      left = Math.max(left, clip.left);
      top = Math.max(top, clip.top);
      right = Math.min(right, clip.right);
      bottom = Math.min(bottom, clip.bottom);
    }
    return [Math.max(left, 0), Math.max(top, 0), Math.min(right, innerWidth), Math.min(bottom, innerHeight)];
  };

  // Text scrolled by a marquee, or anything under an endless glow, moves on purpose and forever.
  const animatesForever = (element) => {
    for (let node = element; node; node = node.parentElement) {
      if (node.getAnimations().some((animation) => animation.playState === 'running' && animation.effect && animation.effect.getComputedTiming().iterations === Infinity)) return true;
    }
    return false;
  };

  const textElements = () => {
    const found = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement;
      if (node.nodeValue.trim() && element && !element.closest('script,style,template')) found.add(element);
    }
    return [...found];
  };

  const fingerprint = (element) => {
    const opacity = opacityOf(element);
    if (opacity < 0.05) return '';
    const [left, top, right, bottom] = visibleBox(element);
    if (right - left < 1 || bottom - top < 1) return '';
    const shade = opacity.toFixed(2);
    return animatesForever(element) ? shade : [left, top, right, bottom].map((value) => Math.round(value * 2)).join(',') + ':' + shade;
  };

  // Null while no text is visible: an empty card is never what the souvenir is for.
  const snapshot = () => {
    const text = textElements().map(fingerprint).filter(Boolean);
    if (text.length === 0) return null;
    return text.concat([...document.images].map(fingerprint).filter(Boolean)).join('|');
  };

  const imminent = () =>
    document.getAnimations().some((animation) => {
      if (animation.playState !== 'running' || !animation.effect) return false;
      const local = Number(animation.currentTime) - (Number(animation.effect.getTiming().delay) || 0);
      return local < 0 && -local < IMMINENT_MS;
    });

  // A web font still on its way swaps in later and moves every line of text it reaches.
  const fontsLoading = () => document.fonts && document.fonts.status === 'loading';

  // 'settled', 'moving' (painted, never still within limitMs) or 'not-visible' (no text painted in time).
  return new Promise((resolve) => {
    const started = performance.now();
    let paintedAt = 0;
    let painted = 0;
    let previous = null;
    let stable = 0;
    const check = () => {
      const current = snapshot();
      const now = performance.now();
      if (!paintedAt) {
        painted = current !== null ? painted + 1 : 0;
        if (painted >= paintedChecks) paintedAt = now;
        else if (now - started >= visibleLimitMs) return resolve('not-visible');
      }
      stable = current !== null && current === previous && !imminent() && !fontsLoading() ? stable + 1 : 0;
      previous = current;
      if (paintedAt && stable >= STABLE_CHECKS) return resolve('settled');
      if (paintedAt && now - paintedAt >= limitMs) return resolve('moving');
      setTimeout(check, STEP_MS);
    };
    check();
  });
}

// The probe as a script for executeJavaScript; visibleLimitMs defaults to limitMs.
function probeSource(limitMs = SETTLE_LIMIT_MS, visibleLimitMs = limitMs) {
  const limit = Number(limitMs) || SETTLE_LIMIT_MS;
  const visible = Math.max(0, Number(visibleLimitMs) || limit);
  return `(${settleProbe.toString()})(${limit}, ${visible}, ${PAINTED_CHECKS})`;
}

// A string literal safe inside injected script: JSON plus the characters JSON leaves raw.
const SCRIPT_UNSAFE = { '<': '\\u003C', '>': '\\u003E', '/': '\\u002F', '\u2028': '\\u2028', '\u2029': '\\u2029' };
function scriptString(value) {
  return JSON.stringify(String(value)).replace(/[<>/\u2028\u2029]/g, (char) => SCRIPT_UNSAFE[char]);
}

// The probe tagged with the attempt it belongs to, so a reloaded page cannot answer for the one before.
function tokenProbeSource(token, limitMs, visibleLimitMs) {
  return `${probeSource(limitMs, visibleLimitMs)}.then((state) => ({ token: ${scriptString(token)}, state }))`;
}

const PAINTED_STATES = new Set(['settled', 'moving']);

/*
  The popup's lifecycle for its souvenirs: prepared (window made), visible (text painted, then
  settled or still moving at the limit) or failed (no paint within prepareMs, load failure, closed).
  Calls report(reason, ok) exactly once; each page load is an attempt with its own token.
*/
function watchPaint({
  win,
  ipcMain,
  report,
  signalWaitMs = SIGNAL_WAIT_MS,
  settleLimitMs = SETTLE_LIMIT_MS,
  prepareMs = PREPARE_TIMEOUT_MS,
  newToken = randomUUID,
  now = Date.now,
}) {
  const contents = win.webContents;
  const createdAt = now();
  let finished = false;
  let attempt = null;
  let signalTimer = null;
  const finish = (reason, ok) => {
    if (finished) return;
    finished = true;
    clearTimeout(signalTimer);
    clearTimeout(prepareTimer);
    ipcMain.removeListener('notification-render-ready', onSignal);
    report(reason, ok);
  };
  const prepareTimer = setTimeout(() => finish('timeout', false), prepareMs);
  const examine = (cause) => {
    if (finished || !attempt || attempt.examining) return;
    attempt.examining = true;
    clearTimeout(signalTimer);
    if (win.isDestroyed()) return finish('closed', false);
    const token = attempt.token;
    const visibleBudget = Math.max(0, prepareMs - (now() - createdAt));
    contents.executeJavaScript(tokenProbeSource(token, settleLimitMs, visibleBudget), true).then(
      (result) => {
        if (!attempt || !result || result.token !== attempt.token) return;
        finish(`${cause}:${result.state}`, PAINTED_STATES.has(result.state));
      },
      () => {
        if (attempt && attempt.token === token) finish(`${cause}:probe-failed`, false);
      }
    );
  };
  function onSignal(event) {
    if (event && event.sender === contents) examine('preset');
  }
  ipcMain.on('notification-render-ready', onSignal);
  win.once('closed', () => finish('closed', false));
  contents.on('did-finish-load', () => {
    attempt = { token: newToken(), examining: false };
    clearTimeout(signalTimer);
    signalTimer = setTimeout(() => examine('no-signal'), signalWaitMs);
  });
  contents.once('did-fail-load', (_event, code, description, _url, mainFrame) => {
    if (mainFrame !== false) finish('load-failed', false);
  });
}

module.exports = { watchPaint, probeSource, tokenProbeSource, PREPARE_TIMEOUT_MS };
