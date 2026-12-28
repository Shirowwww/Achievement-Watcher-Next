'use strict';

/*
  The Ubisoft account, connected from Settings > Accounts. The sign-in is Ubisoft's own page in a
  sandboxed window with a session kept in memory only; once the page has stored its session, that
  session is read from the page's storage, kept encrypted (util/ubisoftAuth.js) and the window's
  data wiped. The ticket never leaves this process: the renderer gets a status and counts back.
  No timer: a scan asks for the library (ubisoft:account-refresh), which is fetched again only
  when the cached copy is older than LIBRARY_TTL_MS and the scan is the refresh pass's own.
*/

const { app, ipcMain, BrowserWindow, session, shell } = require('electron');
const path = require('path');
const { chromeUserAgent } = require('./chromeUserAgent.js');
const { loadSignInPage, TRADE_RETRY_MS } = require('./signInWindow.js');
const { isDue } = require('../util/accountStamp.js');

const PARTITION = 'ubisoft-login';
const POLL_MS = 1500;
const LOGIN_TIMEOUT_MS = 10 * 60 * 1000;
const LIBRARY_TTL_MS = 6 * 60 * 60 * 1000;
// Ubisoft's sign-in, and the identity providers its "sign in with" buttons send to.
const UBISOFT_HOST = /(^|\.)(ubisoft\.com|ubi\.com|ubisoftconnect\.com)$/i;
const PROVIDER_HOSTS = new Set([
  'accounts.google.com',
  'appleid.apple.com',
  'www.facebook.com',
  'm.facebook.com',
  'login.live.com',
  'login.microsoftonline.com',
  'steamcommunity.com',
  'ca.account.sony.com',
  'my.account.sony.com',
  'id.twitch.tv',
]);
// A fixed script, nothing spliced in: it only reads the two keys Ubisoft's page keeps.
const READ_STORAGE =
  "(() => { const out = {}; for (const key of ['PRODloginData', 'PRODrememberMe']) { try { out[key] = localStorage.getItem(key); } catch { out[key] = null; } } return out; })()";
// A world of its own, so the page's scripts cannot stand in for localStorage when it is read.
const READ_WORLD_ID = 1907;

let userData = '';
let debug = null;
let t = null;
let getConfig = () => null;
let getMainWindow = () => null;

const auth = () => require(path.join(app.getAppPath(), 'util/ubisoftAuth.js'));
const library = () => require(path.join(app.getAppPath(), 'parser/ubisoftAccount.js'));
const authOptions = () => ({ userDataDir: userData });
const errorCode = (err) => String((err && (err.code || err.message)) || err);

function register(context) {
  ({ userData, debug, t, getMainWindow } = context);
  if (typeof context.getConfig === 'function') getConfig = context.getConfig;
}

function hostOf(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.hostname.toLowerCase() : '';
  } catch {
    return '';
  }
}
const allowedInWindow = (url) => {
  const host = hostOf(url);
  return !!host && (UBISOFT_HOST.test(host) || PROVIDER_HOSTS.has(host));
};
const openOutside = (url) => {
  if (hostOf(url)) shell.openExternal(url).catch(() => {});
};

let sessionReady = false;
function loginSession() {
  const ses = session.fromPartition(PARTITION);
  if (!sessionReady) {
    sessionReady = true;
    // Ubisoft's edge challenges Electron's own user agent, like EA's and Sony's.
    ses.setUserAgent(chromeUserAgent());
    ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    ses.on('will-download', (event) => event.preventDefault());
  }
  return ses;
}

function parentWindow() {
  const win = getMainWindow();
  return win && !win.isDestroyed() ? win : undefined;
}

let live = null; // the open session, in this process only
let opening = null;

// One renewal at a time; a refused or unrenewable sign-in is marked so the card asks for a new one.
function currentSession({ force = false } = {}) {
  const state = auth().readState(authOptions());
  if (!state) return Promise.resolve({ ok: false, error: 'ubisoft-not-connected' });
  if (state.needsReconnect) return Promise.resolve({ ok: false, error: 'ubisoft-reconnect' });
  if (!force && live && auth().isUsable(live)) return Promise.resolve({ ok: true, session: live });
  live = null;
  if (!opening) {
    opening = auth()
      .openSession(fetch, state)
      .then((res) => {
        // A sign-out while Ubisoft answered wins: the answer is not written back.
        const still = auth().readState(authOptions());
        if (!still || still.userId !== state.userId) return { ok: false, error: 'ubisoft-not-connected' };
        if (res.ok) {
          live = res.session;
          auth().writeState(authOptions(), res.state);
        } else if (res.error === 'ubisoft-reconnect') {
          auth().writeState(authOptions(), { ...state, needsReconnect: true });
          debug.log('[ubisoft-account] Ubisoft refused the saved sign-in: reconnect needed');
        } else debug.log(`[ubisoft-account] no session: ${res.error}`);
        return res;
      })
      .catch((err) => ({ ok: false, error: errorCode(err) }))
      .finally(() => (opening = null));
  }
  return opening;
}

// The request the import runs on: a refused session is renewed once before giving up.
async function call(url, { method = 'GET', body, locale } = {}) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const opened = await currentSession({ force: attempt > 0 });
    if (!opened.ok) return opened;
    const headers = auth().apiHeaders(opened.session, { 'Ubi-LocaleCode': locale || 'en-US', ...(body ? { 'Content-Type': 'application/json' } : {}) });
    const res = await auth().apiRequest(fetch, url, { method, headers, body });
    if (res.ok || res.error !== 'ubisoft-reconnect') return res;
  }
  const state = auth().readState(authOptions());
  if (state) auth().writeState(authOptions(), { ...state, needsReconnect: true });
  return { ok: false, error: 'ubisoft-reconnect' };
}

function notifyLibraryChanged() {
  const win = getMainWindow();
  if (win && !win.isDestroyed()) win.webContents.send('ubisoft:library-changed');
}

let importing = null;
// A second click, or a scan asking while an import runs, joins it.
function runImport(sender) {
  if (importing) return importing;
  const state = auth().readState(authOptions());
  if (!state) return Promise.reject(Object.assign(new Error('ubisoft-not-connected'), { code: 'ubisoft-not-connected' }));
  if (state.needsReconnect) return Promise.reject(Object.assign(new Error('ubisoft-reconnect'), { code: 'ubisoft-reconnect' }));
  const previous = library().readLibrary(userData);
  importing = library()
    .importLibrary({
      call,
      userId: state.userId,
      lang: getConfig()?.achievement?.lang || 'english',
      previous: previous && previous.userId === state.userId ? previous : null,
      onProgress: (p) => {
        if (sender && !sender.isDestroyed()) sender.send('ubisoft:import-progress', p);
      },
    })
    .then((result) => {
      // Signed out (or into another account) while this ran: what it fetched belongs to nobody now.
      const now = auth().readState(authOptions());
      if (!now || now.userId !== state.userId) throw Object.assign(new Error('ubisoft-not-connected'), { code: 'ubisoft-not-connected' });
      const changed = library().libraryDigest(result) !== library().libraryDigest(previous);
      library().writeLibrary(userData, result);
      debug.log(`[ubisoft-account] library: ${result.owned} owned game(s), ${result.games.length} with achievements${changed ? '' : ', unchanged'}`);
      return { owned: result.owned, games: result.games.length, changed };
    })
    .finally(() => {
      importing = null;
    });
  return importing;
}

/*
  Fetched again only when stale, for another account or another language. A scan that keeps expired
  copies (`keepExpired`) leaves a stale but usable copy to the refresh pass's own scan.
*/
async function refreshLibrary({ keepExpired = false } = {}) {
  const state = auth().readState(authOptions());
  // An import already running (a sign-in, a click) reports its own result.
  if (!state || state.needsReconnect || importing) return { ok: true, skipped: true };
  const cached = library().readLibrary(userData);
  const usable = cached && cached.userId === state.userId && cached.locale === library().localeFor(getConfig()?.achievement?.lang);
  if (usable && (keepExpired || !isDue(cached.fetchedAt, LIBRARY_TTL_MS))) return { ok: true, skipped: true };
  const result = await runImport(null);
  if (result.changed) notifyLibraryChanged();
  return { ok: true, result };
}

ipcMain.handle('ubisoft:account-refresh', async (event, options) => {
  try {
    return await refreshLibrary({ keepExpired: !!(options && options.keepExpired === true) });
  } catch (err) {
    debug.log(`[ubisoft-account] refresh stopped: ${errorCode(err)}`);
    return { ok: false, error: errorCode(err) };
  }
});

ipcMain.handle('ubisoft:status', () => {
  try {
    return auth().status(authOptions());
  } catch (err) {
    return { connected: false, error: errorCode(err) };
  }
});

ipcMain.handle('ubisoft:import', async (event) => {
  try {
    return { ok: true, result: await runImport(event.sender) };
  } catch (err) {
    debug.log(`[ubisoft-account] import stopped: ${errorCode(err)}`);
    return { ok: false, error: errorCode(err) };
  }
});

ipcMain.handle('ubisoft:logout', async () => {
  try {
    auth().clear(authOptions());
    live = null;
    library().clearLibrary(userData);
    await loginSession().clearStorageData();
    debug.log('[ubisoft-account] account disconnected');
    notifyLibraryChanged();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

function lockWindow(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!allowedInWindow(url)) {
      openOutside(url);
      return { action: 'deny' };
    }
    return {
      action: 'allow',
      overrideBrowserWindowOptions: { parent: win, autoHideMenuBar: true, webPreferences: webPreferences() },
    };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (allowedInWindow(url)) return;
    event.preventDefault();
    openOutside(url);
  });
  win.webContents.on('will-redirect', (event, url) => {
    if (!allowedInWindow(url)) event.preventDefault();
  });
}

const webPreferences = () => ({ nodeIntegration: false, contextIsolation: true, sandbox: true, webviewTag: false, partition: PARTITION });

let loginWindow = null;
let loginOpening = false;
ipcMain.handle('ubisoft:login', async () => {
  if (loginOpening || (loginWindow && !loginWindow.isDestroyed())) {
    if (loginWindow && !loginWindow.isDestroyed()) loginWindow.focus();
    return { ok: false, error: 'login-already-open' };
  }
  loginOpening = true;
  // A reconnect starts from an empty session, so a previous sign-in is never taken for the new one.
  await loginSession().clearStorageData().catch(() => {});
  return new Promise((resolve) => {
    let settled = false;
    let reading = false;
    let exchanging = false;
    let lastTried = '';
    let retryAt = Infinity;
    let pollTimer = null;
    let timeoutTimer = null;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      loginOpening = false;
      clearInterval(pollTimer);
      clearTimeout(timeoutTimer);
      if (loginWindow && !loginWindow.isDestroyed()) loginWindow.destroy();
      loginWindow = null;
      // AW keeps its own copy: the window's cookies and storage are not needed any more.
      loginSession().clearStorageData().catch(() => {});
      resolve(result);
    };

    const tryCapture = async () => {
      if (settled || reading || !loginWindow || loginWindow.isDestroyed()) return;
      const contents = loginWindow.webContents;
      if (hostOf(contents.getURL()) !== 'connect.ubisoft.com') return;
      reading = true;
      try {
        const values = await contents.executeJavaScriptInIsolatedWorld(READ_WORLD_ID, [{ code: READ_STORAGE }]);
        const captured = auth().sessionFromStorage(values);
        if (settled || !captured || !auth().isUsable(captured)) return;
        // A ticket Ubisoft refused once is not sent again on every poll; one it never saw is, a little later.
        if (captured.ticket === lastTried && Date.now() < retryAt) return;
        lastTried = captured.ticket;
        retryAt = Infinity;
        exchanging = true;
        const opened = await auth().openSession(fetch, { ...captured, needsReconnect: false });
        if (!opened.ok) {
          if (opened.error === 'ubisoft-unreachable') retryAt = Date.now() + TRADE_RETRY_MS;
          debug.log(`[ubisoft-account] sign-in read but not accepted: ${opened.error}`);
          return;
        }
        try {
          auth().writeState(authOptions(), opened.state);
        } catch (err) {
          finish({ ok: false, error: errorCode(err) });
          return;
        }
        live = opened.session;
        debug.log(`[ubisoft-account] account connected${opened.state.rememberMeTicket ? '' : ' (no remember-me ticket: a new sign-in will be needed once the session ends)'}`);
        finish({ ok: true, displayName: opened.state.displayName || '' });
      } catch (err) {
        debug.log(`[ubisoft-account] sign-in not complete yet: ${errorCode(err)}`);
      } finally {
        reading = false;
        exchanging = false;
        if (!loginWindow || loginWindow.isDestroyed()) finish({ ok: false, error: 'window-closed' });
      }
    };

    loginWindow = new BrowserWindow({
      width: 520,
      height: 760,
      title: t('ubisoft-connect', 'Connect Ubisoft account', 'Connecter le compte Ubisoft'),
      parent: parentWindow(),
      autoHideMenuBar: true,
      show: false,
      webPreferences: webPreferences(),
    });
    loginWindow.on('page-title-updated', (event) => event.preventDefault());
    loginWindow.once('ready-to-show', () => {
      if (loginWindow && !loginWindow.isDestroyed()) {
        loginWindow.show();
        loginWindow.focus();
      }
    });
    lockWindow(loginWindow);
    loginWindow.webContents.on('did-navigate', tryCapture);
    loginWindow.webContents.on('did-navigate-in-page', tryCapture);
    pollTimer = setInterval(tryCapture, POLL_MS);
    timeoutTimer = setTimeout(() => finish({ ok: false, error: 'login-timeout' }), LOGIN_TIMEOUT_MS);
    // Once the sign-in is being traded the account connects whatever the window does: its result is the answer.
    loginWindow.on('closed', () => {
      if (!exchanging) finish({ ok: false, error: 'window-closed' });
    });
    loadSignInPage(loginWindow, auth().SIGN_IN_URL, () => exchanging && !settled, (err) => finish({ ok: false, error: errorCode(err) }));
  });
});

module.exports = { register, _internal: { allowedInWindow } };
