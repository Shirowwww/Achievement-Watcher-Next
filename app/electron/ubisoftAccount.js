'use strict';

/*
  The Ubisoft account, connected from Settings > Accounts. The sign-in is Ubisoft's own page in a
  sandboxed window with a session kept in memory only; once the page has stored its session, that
  session is read from the page's storage, kept encrypted (util/ubisoftAuth.js) and the window's
  data wiped. The ticket never leaves this process: the renderer gets a status and counts back.
  The library itself is asked for by a click or a scan (libraryImport.js).
*/

const { app, ipcMain, session } = require('electron');
const path = require('path');
const { chromeUserAgent } = require('./chromeUserAgent.js');
const { createLibraryImport } = require('./libraryImport.js');
const { createSignIn, errorCode, httpsHost, TRADE_RETRY_MS } = require('./signInWindow.js');

const PARTITION = 'ubisoft-login';
const POLL_MS = 1500;
const LOGIN_TIMEOUT_MS = 10 * 60 * 1000;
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
const coded = (code) => Object.assign(new Error(code), { code });
const authOptions = () => ({ userDataDir: userData });

function register(context) {
  ({ userData, debug, t, getMainWindow } = context);
  if (typeof context.getConfig === 'function') getConfig = context.getConfig;
}

const allowedInWindow = (url) => {
  const host = httpsHost(url);
  return !!host && (UBISOFT_HOST.test(host) || PROVIDER_HOSTS.has(host));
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

const libraryImport = createLibraryImport({
  store: 'ubisoft',
  channels: { changed: 'ubisoft:library-changed', progress: 'ubisoft:import-progress' },
  auth,
  library,
  userData: () => userData,
  lang: () => getConfig()?.achievement?.lang || 'english',
  getMainWindow: () => getMainWindow(),
  log: (line) => debug.log(`[ubisoft-account] ${line}`),
  async connect() {
    const state = auth().readState(authOptions());
    if (!state) throw coded('ubisoft-not-connected');
    if (state.needsReconnect) throw coded('ubisoft-reconnect');
    return state;
  },
  fetchLibrary: ({ userId }, { previous, ...options }) =>
    library().importLibrary({ ...options, call, userId, previous: previous && previous.userId === userId ? previous : null }),
});

ipcMain.handle('ubisoft:account-refresh', libraryImport.onRefresh);
ipcMain.handle('ubisoft:import', libraryImport.onImport);

ipcMain.handle('ubisoft:status', () => {
  try {
    return auth().status(authOptions());
  } catch (err) {
    return { connected: false, error: errorCode(err) };
  }
});

ipcMain.handle('ubisoft:logout', async () => {
  try {
    auth().clear(authOptions());
    live = null;
    library().clearLibrary(userData);
    await loginSession().clearStorageData();
    debug.log('[ubisoft-account] account disconnected');
    libraryImport.notifyChanged();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

const webPreferences = () => ({ nodeIntegration: false, contextIsolation: true, sandbox: true, webviewTag: false, partition: PARTITION });

const signIn = createSignIn(() => getMainWindow());

function captureSignIn() {
  let lastTried = '';
  let retryAt = Infinity;
  return async ({ contents, trade, over }) => {
    if (httpsHost(contents.getURL()) !== 'connect.ubisoft.com') return undefined;
    const values = await contents.executeJavaScriptInIsolatedWorld(READ_WORLD_ID, [{ code: READ_STORAGE }]);
    const captured = auth().sessionFromStorage(values);
    if (over() || !captured || !auth().isUsable(captured)) return undefined;
    // A ticket Ubisoft refused once is not sent again on every poll; one it never saw is, a little later.
    if (captured.ticket === lastTried && Date.now() < retryAt) return undefined;
    lastTried = captured.ticket;
    retryAt = Infinity;
    trade();
    const opened = await auth().openSession(fetch, { ...captured, needsReconnect: false });
    if (!opened.ok) {
      if (opened.error === 'ubisoft-unreachable') retryAt = Date.now() + TRADE_RETRY_MS;
      debug.log(`[ubisoft-account] sign-in read but not accepted: ${opened.error}`);
      return undefined;
    }
    try {
      auth().writeState(authOptions(), opened.state);
    } catch (err) {
      return { ok: false, error: errorCode(err) };
    }
    live = opened.session;
    debug.log(`[ubisoft-account] account connected${opened.state.rememberMeTicket ? '' : ' (no remember-me ticket: a new sign-in will be needed once the session ends)'}`);
    return { ok: true, displayName: opened.state.displayName || '' };
  };
}

const clearWindowData = () => loginSession().clearStorageData().catch(() => {});

ipcMain.handle('ubisoft:login', () =>
  signIn(() => ({
    url: auth().SIGN_IN_URL,
    title: t('ubisoft-connect', 'Connect Ubisoft account', 'Connecter le compte Ubisoft'),
    size: [520, 760],
    webPreferences,
    allowed: allowedInWindow,
    pollMs: POLL_MS,
    timeoutMs: LOGIN_TIMEOUT_MS,
    // A reconnect starts from an empty session, so a previous sign-in is never taken for the new one.
    prepare: clearWindowData,
    capture: captureSignIn(),
    onCaptureError: (err) => debug.log(`[ubisoft-account] sign-in not complete yet: ${errorCode(err)}`),
    // AW keeps its own copy: the window's cookies and storage are not needed any more.
    onEnd: clearWindowData,
  }))
);

module.exports = { register, _internal: { allowedInWindow } };
