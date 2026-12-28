'use strict';

/*
  The window every store's sign-in runs in, from the click to its answer: one per store at a time, kept
  under its own title, looked at after each navigation and on a timer, closed once with one result.
  What a store does differently is the object it hands to `open`:

    url, title, size [width, height], webPreferences()
    prepare()           run before the window opens
    capture(signIn)     looks for a finished sign-in; what it returns closes the window, undefined waits on.
                        { contents, url, trade(), over() }: `trade()` claims the exchange with the store,
                        false when another look already has it; `over()` says the window has answered
    onCaptureError(err) capture threw: the window waits for another try
    onEnd(result)
    pollMs, timeoutMs, closedError, describeError(err)
    allowed(url)        https pages the window may load; any other opens in the user's browser
    isCallback(url)     the redirect that carries the code: handed to capture, never loaded
    popup               options of a popup beside the session it shares; null leaves Electron's own
    capturePopups       a popup can carry the sign-in too
    watchRedirects      capture also sees the addresses about to load
    showAtOnce          before the page has painted
*/

const { BrowserWindow, shell } = require('electron');

// How long a signed-in window waits before asking again a store that could not be reached.
const TRADE_RETRY_MS = 10 * 1000;

const errorCode = (err) => String((err && (err.code || err.message)) || err);
const errorMessage = (err) => String(err && err.message ? err.message : err);

// The host of an https address, '' for anything else.
function httpsHost(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.hostname.toLowerCase() : '';
  } catch {
    return '';
  }
}

const openOutside = (url) => {
  if (httpsHost(url)) shell.openExternal(url).catch(() => {});
};

/*
  Opens a sign-in page. Chromium also calls a load failed (ERR_ABORTED) when another navigation took
  its place: a click before the page had finished, or a redirect made by its script. The sign-in goes
  on in the window then, so only a real failure is reported.
*/
function loadSignInPage(win, url, onFailure) {
  win.loadURL(url).catch((err) => {
    if (!err || err.code !== 'ERR_ABORTED') return onFailure(err);
    // Shown now: were the next page never to paint, there would be no window left to close.
    if (!win.isDestroyed()) win.show();
  });
}

function createWindow({ title, size: [width, height], webPreferences, showAtOnce }, parent) {
  const win = new BrowserWindow({
    width,
    height,
    title,
    parent: parent && !parent.isDestroyed() ? parent : undefined,
    autoHideMenuBar: true,
    ...(showAtOnce ? {} : { show: false }),
    webPreferences: webPreferences(),
  });
  // The sign-in page sets its own title (EA's reads "CONNEXION"): keep the one that names the account.
  win.on('page-title-updated', (event) => event.preventDefault());
  if (!showAtOnce) {
    win.once('ready-to-show', () => {
      if (win.isDestroyed()) return;
      win.show();
      win.focus();
    });
  }
  return win;
}

// A popup the store opens (social sign-in) stays in the same session.
function answerPopups(win, { popup = {}, webPreferences, allowed }) {
  if (!popup) return;
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (allowed && !allowed(url)) {
      openOutside(url);
      return { action: 'deny' };
    }
    return { action: 'allow', overrideBrowserWindowOptions: { parent: win, autoHideMenuBar: true, ...popup, webPreferences: webPreferences() } };
  });
}

function keepOnAllowedPages(contents, { allowed, isCallback = () => false }, onCallback) {
  const guard = (isRedirect) => (event, url) => {
    if (isCallback(url)) {
      event.preventDefault();
      onCallback(url);
    } else if (!allowed(url)) {
      event.preventDefault();
      if (!isRedirect) openOutside(url);
    }
  };
  contents.on('will-navigate', guard(false));
  contents.on('will-redirect', guard(true));
  contents.on('did-navigate', (_event, url) => isCallback(url) && onCallback(url));
}

// Runs `look(contents, url)` after each navigation of the window, and of its popups when they count.
function watchNavigation(win, { capturePopups, watchRedirects }, look) {
  const watched = new Set();
  const watch = (contents) => {
    watched.add(contents);
    contents.on('destroyed', () => watched.delete(contents));
    contents.on('did-navigate', () => look(contents));
    contents.on('did-navigate-in-page', () => look(contents));
    if (!watchRedirects) return;
    // Never prevented: the callback has to load, even as a failed localhost page, for getURL() to show it.
    contents.on('will-navigate', (_event, url) => look(contents, url));
    contents.on('will-redirect', (_event, url) => look(contents, url));
  };
  if (capturePopups) win.webContents.on('did-create-window', (child) => watch(child.webContents));
  watch(win.webContents);
  return watched;
}

function runSignIn(spec, parent, onWindow) {
  const { capture, closedError = 'window-closed', describeError = errorCode } = spec;
  return new Promise((resolve) => {
    let settled = false;
    let looking = false;
    let trading = false;
    let pollTimer = null;
    let timeoutTimer = null;
    // How the window ended while a trade ran: the answer, should the store refuse it.
    let endedBy = null;
    const win = createWindow(spec, parent);
    onWindow(win);

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearInterval(pollTimer);
      clearTimeout(timeoutTimer);
      if (!win.isDestroyed()) win.destroy();
      if (spec.onEnd) spec.onEnd(result);
      resolve(result);
    };

    const look = async (from, url = '') => {
      const contents = from.isDestroyed() ? !win.isDestroyed() && win.webContents : from;
      // A window and its popups can report at once: there only the trade itself is exclusive.
      if (settled || !contents || (looking && !spec.capturePopups)) return;
      looking = true;
      let mine = false;
      const trade = () => {
        if (trading) return false;
        trading = mine = true;
        return true;
      };
      try {
        const result = await capture({ contents, url, trade, over: () => settled });
        if (result) finish(result);
      } catch (err) {
        spec.onCaptureError(err);
      } finally {
        looking = false;
        if (mine) {
          trading = false;
          if (endedBy) finish(endedBy);
        }
      }
    };

    answerPopups(win, spec);
    if (spec.allowed) keepOnAllowedPages(win.webContents, spec, (url) => look(win.webContents, url));
    const watched = spec.isCallback ? [] : watchNavigation(win, spec, look);
    if (spec.pollMs) pollTimer = setInterval(() => [...watched].forEach((contents) => look(contents)), spec.pollMs);
    if (spec.timeoutMs) timeoutTimer = setTimeout(() => finish({ ok: false, error: 'login-timeout' }), spec.timeoutMs);
    // Once the sign-in is being traded the account connects whatever the window does: its result is the answer.
    const end = (error) => {
      endedBy = { ok: false, error };
      if (!trading) finish(endedBy);
    };
    win.on('closed', () => end(closedError));
    loadSignInPage(win, spec.url, (err) => end(describeError(err)));
  });
}

// One store's sign-in: `open(build)` runs what `build()` describes, or brings the window already open forward.
function createSignIn(getMainWindow) {
  let busy = false;
  let win = null;
  return async function open(build) {
    if (busy) {
      if (win && !win.isDestroyed()) win.focus();
      return { ok: false, error: 'login-already-open' };
    }
    // Set before the first await: two clicks can ask at once.
    busy = true;
    try {
      const spec = build();
      if (spec.prepare) await spec.prepare();
      return await runSignIn(spec, getMainWindow(), (opened) => (win = opened));
    } finally {
      busy = false;
      win = null;
    }
  };
}

module.exports = { TRADE_RETRY_MS, createSignIn, errorCode, errorMessage, httpsHost };
