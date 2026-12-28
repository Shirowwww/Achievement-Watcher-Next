'use strict';

/*
  The EA account, connected from Settings. EA's sign-in runs in a session kept in memory only; the
  ea.com cookies it leaves are saved encrypted (util/eaAuth.js) and put back into that session when
  a token is needed again. The token never leaves this process: the renderer asks for an import
  and gets counts back, and the games land in the EA cache that parser/ea.js reads.
*/

const { app, ipcMain, BrowserWindow, session } = require('electron');
const path = require('path');

const PARTITION = 'ea-login';
const POLL_MS = 2000;
// Renewed this long before it runs out, so a request never leaves with a token about to expire.
const EXPIRY_MARGIN_MS = 60 * 1000;
// The refresh pass follows the account every six hours at most; the import only fetches the games
// whose achievements moved, so a quiet account costs little.
const IMPORT_EVERY_MS = 6 * 60 * 60 * 1000;

let userData = '';
let debug = null;
let t = null;
let getConfig = () => null;
let getMainWindow = () => null;

const eaAuth = () => require(path.join(app.getAppPath(), 'util/eaAuth.js'));
const authOptions = () => ({ userDataDir: userData });
const { chromeUserAgent } = require('./chromeUserAgent.js');
const { loadSignInPage, TRADE_RETRY_MS } = require('./signInWindow.js');
const { isDue } = require('../util/accountStamp.js');

/*
  ea.com's edge refuses Electron's own user agent outright (ERR_HTTP2_PROTOCOL_ERROR on the sign-in
  page), so this session presents itself as the Chrome it is built on.
*/
let agentSet = false;
function loginSession() {
  const ses = session.fromPartition(PARTITION);
  if (!agentSet) {
    agentSet = true;
    ses.setUserAgent(chromeUserAgent());
  }
  return ses;
}
const sessionFetch = (url, init) => loginSession().fetch(url, init);
const webPreferences = () => ({ nodeIntegration: false, contextIsolation: true, sandbox: true, partition: PARTITION });
const errorCode = (err) => String((err && (err.code || err.message)) || err);

function register(context) {
  ({ userData, debug, t, getMainWindow } = context);
  if (typeof context.getConfig === 'function') getConfig = context.getConfig;
}

function parentWindow() {
  const win = getMainWindow();
  return win && !win.isDestroyed() ? win : undefined;
}

// The saved cookies back into the in-memory session, once per run.
let seeded = false;
async function seedSession(state) {
  if (seeded) return;
  seeded = true;
  const jar = loginSession().cookies;
  for (const cookie of state.cookies) {
    const host = cookie.domain.replace(/^\./, '');
    // A cookie Chromium refuses (expired, malformed) is simply not there: the renewal says if it mattered.
    await jar
      .set({ url: `https://${host}${cookie.path || '/'}`, ...cookie, domain: cookie.domain.startsWith('.') ? cookie.domain : undefined })
      .catch(() => {});
  }
}

// A sign-out, or another account, while a request ran for this one: what it got is not written back.
const stillSignedIn = (state) => eaAuth().readState(authOptions())?.psd === state.psd;
const notConnected = () => Object.assign(new Error('ea-not-connected'), { code: 'ea-not-connected' });

// EA rotates its session cookie on nearly every token: the jar as it is now is what gets saved.
async function saveSession(state, extra = {}) {
  const cookies = eaAuth().keepCookies(await loginSession().cookies.get({}).catch(() => []));
  if (state.cookies && !stillSignedIn(state)) return;
  if (cookies.length) eaAuth().writeState(authOptions(), { ...state, ...extra, cookies, needsReconnect: false });
}

let live = null; // { token, expiresAt }, in this process only
let renewing = null;

async function renewToken(state) {
  if (!stillSignedIn(state)) return '';
  await seedSession(state);
  const minted = await eaAuth().mintToken(sessionFetch);
  if (!stillSignedIn(state)) return '';
  if (minted.token) {
    live = minted;
    await saveSession(state);
    return minted.token;
  }
  if (minted.error === 'ea-reconnect') {
    eaAuth().writeState(authOptions(), { ...state, needsReconnect: true });
    debug.log('[ea-account] the saved sign-in no longer gives a token: reconnect needed');
  } else debug.log(`[ea-account] no token: ${minted.error}`);
  return '';
}

// One renewal at a time: an import asks for several things at once.
function ensureToken(state, { force = false } = {}) {
  if (!force && live && live.expiresAt - EXPIRY_MARGIN_MS > Date.now()) return Promise.resolve(live.token);
  live = null;
  if (!renewing) renewing = renewToken(state).finally(() => (renewing = null));
  return renewing;
}

// The authenticated GraphQL request the import runs on. A refused token is minted again once.
function accountQuery(state) {
  return async (query, variables) => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const token = await ensureToken(state, { force: attempt > 0 });
      if (!stillSignedIn(state)) return { ok: false, error: 'ea-not-connected' };
      if (!token) return { ok: false, error: eaAuth().readState(authOptions())?.needsReconnect ? 'ea-reconnect' : 'ea-unreachable' };
      const res = await eaAuth().graphql(fetch, token, query, variables);
      if (res.ok || res.error !== 'ea-reconnect') return res;
    }
    if (!stillSignedIn(state)) return { ok: false, error: 'ea-not-connected' };
    eaAuth().writeState(authOptions(), { ...state, needsReconnect: true });
    return { ok: false, error: 'ea-reconnect' };
  };
}

function eaLibrary() {
  const ea = require(path.join(__dirname, '../parser/ea.js'));
  ea.setUserDataPath(userData);
  return ea;
}

// Signs the games of the account about to be replaced or signed out, so the next one does not take them.
function claimLibrary() {
  try {
    eaLibrary().claimLibrary(eaAuth().readState(authOptions())?.psd);
  } catch (err) {
    debug.log(`[ea-account] could not note whose library this is: ${errorCode(err)}`);
  }
}

function announceLibraryChange() {
  const win = getMainWindow();
  if (win && !win.isDestroyed()) win.webContents.send('ea:library-changed');
}

let importing = null;
// A second click, or the background check, while an import runs joins it rather than doubling every request.
function runImport(sender) {
  if (importing) return importing;
  const state = eaAuth().readState(authOptions());
  if (!state) return Promise.reject(notConnected());
  if (state.needsReconnect) return Promise.reject(Object.assign(new Error('ea-reconnect'), { code: 'ea-reconnect' }));
  eaLibrary();
  const running = require(path.join(__dirname, '../parser/eaAccount.js'))
    .importLibrary({
      gql: accountQuery(state),
      playerPsd: state.psd,
      lang: getConfig()?.achievement?.lang || 'english',
      onProgress: (p) => {
        if (sender && !sender.isDestroyed()) sender.send('ea:import-progress', p);
      },
      onSwitched: announceLibraryChange,
    })
    .then((result) => {
      if (!stillSignedIn(state)) throw notConnected();
      eaAuth().writeState(authOptions(), { ...eaAuth().readState(authOptions()), importedAt: Date.now() });
      debug.log(`[ea-account] import: ${result.games} game(s), ${result.created} new, ${result.updated} changed`);
      return result;
    })
    .finally(() => {
      if (importing === running) importing = null;
    });
  importing = running;
  return running;
}

// A step of the refresh pass (util/refreshPass.js).
async function refreshInBackground() {
  const eaSource = getConfig()?.achievement_source?.ea;
  if (eaSource === false || String(eaSource) === '0') return;
  const state = eaAuth().readState(authOptions());
  if (!state || state.needsReconnect || !isDue(state.importedAt, IMPORT_EVERY_MS)) return;
  const result = await runImport(null);
  if (result.created + result.updated > 0) announceLibraryChange();
}

ipcMain.handle('ea:status', () => {
  try {
    return eaAuth().status(authOptions());
  } catch (err) {
    return { connected: false, error: errorCode(err) };
  }
});

ipcMain.handle('ea:logout', async () => {
  try {
    claimLibrary();
    eaAuth().clear(authOptions());
    live = null;
    seeded = false;
    await loginSession().clearStorageData();
    debug.log('[ea-account] account disconnected');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

ipcMain.handle('ea:import', async (event) => {
  try {
    return { ok: true, result: await runImport(event.sender) };
  } catch (err) {
    debug.log(`[ea-account] import stopped: ${errorCode(err)}`);
    return { ok: false, error: errorCode(err) };
  }
});

let loginWindow = null;
// Set before the first await: two clicks can ask at once.
let loginOpening = false;
ipcMain.handle('ea:login', async () => {
  if (loginOpening || (loginWindow && !loginWindow.isDestroyed())) {
    if (loginWindow && !loginWindow.isDestroyed()) loginWindow.focus();
    return { ok: false, error: 'login-already-open' };
  }
  loginOpening = true;
  // A reconnect starts from a clean session, so an old sign-in is not taken for the new one.
  await loginSession().clearStorageData().catch(() => {});
  live = null;
  seeded = true;
  return new Promise((resolve) => {
    let settled = false;
    let capturing = false;
    let exchanging = false;
    let pollTimer = null;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      loginOpening = false;
      clearInterval(pollTimer);
      if (loginWindow && !loginWindow.isDestroyed()) loginWindow.destroy();
      loginWindow = null;
      // A cancelled reconnect emptied the session: the saved one goes back in at the next need.
      if (!result.ok) seeded = false;
      resolve(result);
    };
    // Signed in once EA mints a token from the window's cookies and names the player behind it.
    // EA is only asked again once its cookies changed, or a little after it could not be reached.
    let lastJar = '';
    let retryAt = Infinity;
    const tryCapture = async () => {
      if (settled || capturing) return;
      capturing = true;
      try {
        const jar = JSON.stringify(eaAuth().keepCookies(await loginSession().cookies.get({}).catch(() => [])).map((c) => [c.name, c.value]));
        if (jar === '[]' || (jar === lastJar && Date.now() < retryAt)) return;
        lastJar = jar;
        retryAt = Infinity;
        const minted = await eaAuth().mintToken(sessionFetch);
        if (minted.error === 'ea-unreachable') retryAt = Date.now() + TRADE_RETRY_MS;
        if (settled || !minted.token) return;
        exchanging = true;
        const res = await eaAuth().graphql(fetch, minted.token, 'query { me { player { psd displayName } } }');
        if (res.error === 'ea-unreachable') retryAt = Date.now() + TRADE_RETRY_MS;
        const identity = res.ok ? eaAuth().identityFromAnswer({ data: res.data }) : null;
        if (!identity) return;
        live = minted;
        claimLibrary();
        await saveSession({}, identity);
        importing = null; // an import still running is the previous account's
        debug.log('[ea-account] account connected');
        finish({ ok: true, displayName: identity.displayName });
      } catch (err) {
        debug.log(`[ea-account] sign-in not complete yet: ${errorCode(err)}`);
      } finally {
        capturing = false;
        exchanging = false;
        if (!loginWindow || loginWindow.isDestroyed()) finish({ ok: false, error: 'window-closed' });
      }
    };

    loginWindow = new BrowserWindow({
      width: 560,
      height: 780,
      title: t('ea-connect', 'Connect EA account', 'Connecter le compte EA'),
      parent: parentWindow(),
      autoHideMenuBar: true,
      show: false,
      webPreferences: webPreferences(),
    });
    // The sign-in page sets its own title (EA's reads "CONNEXION"): keep the one that names the account.
    loginWindow.on('page-title-updated', (event) => event.preventDefault());
    loginWindow.once('ready-to-show', () => {
      if (loginWindow && !loginWindow.isDestroyed()) {
        loginWindow.show();
        loginWindow.focus();
      }
    });
    // A popup EA opens (social sign-in) stays in the same session.
    loginWindow.webContents.setWindowOpenHandler(() => ({
      action: 'allow',
      overrideBrowserWindowOptions: { parent: loginWindow, autoHideMenuBar: true, webPreferences: webPreferences() },
    }));
    loginWindow.webContents.on('did-navigate', tryCapture);
    loginWindow.webContents.on('did-navigate-in-page', tryCapture);
    pollTimer = setInterval(tryCapture, POLL_MS);
    // Once the sign-in is being traded the account connects whatever the window does: its result is the answer.
    loginWindow.on('closed', () => {
      if (!exchanging) finish({ ok: false, error: 'window-closed' });
    });
    loadSignInPage(loginWindow, eaAuth().SIGN_IN_URL, () => exchanging && !settled, (err) => finish({ ok: false, error: errorCode(err) }));
  });
});

module.exports = { register, refreshInBackground };
