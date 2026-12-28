'use strict';

/*
  The GOG account, connected from Settings > Accounts in one of two ways: GOG's own sign-in page in a
  sandboxed window (the OAuth code flow GOG Galaxy uses, the code read off GOG's redirect, the
  window's data wiped after), or Heroic's GOG sign-in, read where Heroic keeps it and never written.
  Tokens never leave this process: the renderer gets a status and counts back. No timer: a scan asks
  for the library (gog:account-refresh), fetched again only when the cached copy is older than
  LIBRARY_TTL_MS and the scan is the refresh pass's own.
*/

const { app, ipcMain, BrowserWindow, session, shell } = require('electron');
const path = require('path');
const { loadSignInPage } = require('./signInWindow.js');
const { isDue } = require('../util/accountStamp.js');

const PARTITION = 'gog-login';
const LOGIN_TIMEOUT_MS = 10 * 60 * 1000;
const LIBRARY_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_MANIFEST_BYTES = 16 * 1024 * 1024;
// A game token is used while it has this long left.
const GAME_TOKEN_MARGIN_MS = 60 * 1000;
// GOG's sign-in, and the identity providers its "sign in with" buttons send to.
const GOG_HOST = /(^|\.)(gog\.com|gog-statics\.com)$/i;
const PROVIDER_HOSTS = new Set(['accounts.google.com', 'www.facebook.com', 'm.facebook.com', 'discord.com', 'appleid.apple.com']);

let userData = '';
let debug = null;
let t = null;
let getConfig = () => null;
let getMainWindow = () => null;

const auth = () => require(path.join(app.getAppPath(), 'util/gogAuth.js'));
const heroic = () => require(path.join(app.getAppPath(), 'util/heroicGog.js'));
const library = () => require(path.join(app.getAppPath(), 'parser/gogAccount.js'));
const authOptions = () => ({ userDataDir: userData });
const errorCode = (err) => String((err && (err.code || err.message)) || err);
const coded = (code) => Object.assign(new Error(code), { code });
const lang = () => getConfig()?.achievement?.lang || 'english';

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
  return !!host && (GOG_HOST.test(host) || PROVIDER_HOSTS.has(host));
};
const openOutside = (url) => {
  if (hostOf(url)) shell.openExternal(url).catch(() => {});
};

function markReconnect(state) {
  try {
    auth().writeState(authOptions(), { ...state, needsReconnect: true });
  } catch (err) {
    debug.log(`[gog-account] could not record the reconnect: ${errorCode(err)}`);
  }
}

// Heroic's tokens, read again on every use: Heroic renews them on its own schedule.
function heroicTokens(state) {
  const known = heroic().heroicDirs().includes(state.heroicDir);
  const read = known ? heroic().readGalaxyAuth(state.heroicDir) : null;
  if (!read || read.userId !== state.userId) {
    markReconnect(state);
    return { ok: false, error: 'gog-reconnect' };
  }
  return { ok: true, userId: read.userId, galaxyToken: auth().isUsable(read) ? read.accessToken : '', refreshToken: read.refreshToken };
}

const tokensOf = (state) => ({ ok: true, userId: state.userId, galaxyToken: state.accessToken, refreshToken: state.refreshToken });

let renewing = null;
// The account's tokens, AW's own renewed first when close to their end; one renewal at a time.
function accountTokens() {
  const state = auth().readState(authOptions());
  if (!state) return Promise.resolve({ ok: false, error: 'gog-not-connected' });
  if (state.needsReconnect) return Promise.resolve({ ok: false, error: 'gog-reconnect' });
  if (state.kind === 'heroic') return Promise.resolve(heroicTokens(state));
  if (auth().isUsable(state)) return Promise.resolve(tokensOf(state));
  if (!renewing) {
    renewing = auth()
      .refreshSession(fetch, state)
      .then((res) => {
        // A sign-out while GOG answered wins: the answer is not written back.
        const still = auth().readState(authOptions());
        if (!still || still.userId !== state.userId || still.kind !== 'aw') return { ok: false, error: 'gog-not-connected' };
        if (res.ok) {
          auth().writeState(authOptions(), res.state);
          return tokensOf(res.state);
        }
        if (res.error === 'gog-reconnect') markReconnect(state);
        return res;
      })
      .catch((err) => ({ ok: false, error: errorCode(err) }))
      .finally(() => (renewing = null));
  }
  return renewing;
}

// A build manifest, from GOG's CDN only, size-capped.
async function fetchBytes(url) {
  if (!/(^|\.)gog\.com$/i.test(hostOf(url))) return { ok: false, error: 'gog-bad-host' };
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(30000) });
    if (!res.ok || Number(res.headers.get('content-length') || 0) > MAX_MANIFEST_BYTES) return { ok: false, error: 'gog-unreachable' };
    const bytes = Buffer.from(await res.arrayBuffer());
    return bytes.length > MAX_MANIFEST_BYTES ? { ok: false, error: 'gog-unreachable' } : { ok: true, bytes };
  } catch {
    return { ok: false, error: 'gog-unreachable' };
  }
}

// What parser/gogAccount.js asks through: the account's token is attached here and never handed over.
function importClient(tokens) {
  const gameTokens = new Map();
  return {
    hasGalaxyToken: !!tokens.galaxyToken,
    get(url, { auth: mode = 'none', locale = '' } = {}) {
      if (mode === 'galaxy' && !tokens.galaxyToken) return Promise.resolve({ ok: false, error: 'gog-reconnect' });
      const token = mode === 'galaxy' ? tokens.galaxyToken : mode === 'none' ? '' : mode;
      return auth().apiRequest(fetch, url, { token, locale });
    },
    getBytes: fetchBytes,
    async gameToken(clientId, clientSecret) {
      const cached = gameTokens.get(clientId);
      if (cached && cached.expiresAt - GAME_TOKEN_MARGIN_MS > Date.now()) return cached;
      const res = await auth().gameToken(fetch, tokens.refreshToken, clientId, clientSecret);
      if (res.ok) gameTokens.set(clientId, res);
      return res;
    },
  };
}

function notifyLibraryChanged() {
  const win = getMainWindow();
  if (win && !win.isDestroyed()) win.webContents.send('gog:library-changed');
}

async function importNow(sender) {
  const tokens = await accountTokens();
  if (!tokens.ok) throw coded(tokens.error);
  const state = auth().readState(authOptions());
  const owned = state.kind === 'heroic' ? heroic().ownedGames(state.heroicDir) : null;
  const previous = library().readLibrary(userData);
  const result = await library().importLibrary({
    client: importClient(tokens),
    userId: tokens.userId,
    owned,
    lang: lang(),
    previous,
    onProgress: (p) => {
      if (sender && !sender.isDestroyed()) sender.send('gog:import-progress', p);
    },
  });
  // Signed out (or into another account) while this ran: what it fetched belongs to nobody now.
  const now = auth().readState(authOptions());
  if (!now || now.userId !== tokens.userId) throw coded('gog-not-connected');
  const changed = library().libraryDigest(result) !== library().libraryDigest(previous);
  library().writeLibrary(userData, result);
  debug.log(`[gog-account] library: ${result.owned} owned game(s), ${result.games.length} with achievements${changed ? '' : ', unchanged'}`);
  return { owned: result.owned, games: result.games.length, changed };
}

let importing = null;
// A second click, or a scan asking while an import runs, joins it.
function runImport(sender) {
  if (!importing) {
    importing = importNow(sender)
      .catch((err) => {
        if (errorCode(err) === 'gog-reconnect') {
          const state = auth().readState(authOptions());
          if (state) markReconnect(state);
        }
        throw err;
      })
      .finally(() => {
        importing = null;
      });
  }
  return importing;
}

// Fetched again only when stale, for another account or another language (`keepExpired`: see ubisoftAccount.js).
async function refreshLibrary({ keepExpired = false } = {}) {
  const state = auth().readState(authOptions());
  if (!state || state.needsReconnect || importing) return { ok: true, skipped: true };
  const cached = library().readLibrary(userData);
  const usable = cached && cached.userId === state.userId && cached.locale === library().localeFor(lang());
  if (usable && (keepExpired || !isDue(cached.fetchedAt, LIBRARY_TTL_MS))) return { ok: true, skipped: true };
  const result = await runImport(null);
  if (result.changed) notifyLibraryChanged();
  return { ok: true, result };
}

ipcMain.handle('gog:account-refresh', async (_event, options) => {
  try {
    return await refreshLibrary({ keepExpired: !!(options && options.keepExpired === true) });
  } catch (err) {
    debug.log(`[gog-account] refresh stopped: ${errorCode(err)}`);
    return { ok: false, error: errorCode(err) };
  }
});

// The account's state, and whether Heroic holds a GOG sign-in this card could use instead.
ipcMain.handle('gog:status', () => {
  try {
    const found = heroic().detect();
    return { ...auth().status(authOptions()), heroicFound: found.length > 0, heroicName: found.length ? found[0].displayName : '' };
  } catch (err) {
    return { connected: false, error: errorCode(err) };
  }
});

ipcMain.handle('gog:import', async (event) => {
  try {
    return { ok: true, result: await runImport(event.sender) };
  } catch (err) {
    debug.log(`[gog-account] import stopped: ${errorCode(err)}`);
    return { ok: false, error: errorCode(err) };
  }
});

// The first Heroic signed in to GOG (native before Flatpak). Only where its file is, and who, is kept.
ipcMain.handle('gog:use-heroic', () => {
  try {
    const found = heroic().detect()[0];
    if (!found) return { ok: false, error: 'gog-heroic-missing' };
    const previous = auth().readState(authOptions());
    if (previous && previous.userId !== found.userId) library().clearLibrary(userData);
    auth().writeState(authOptions(), { kind: 'heroic', heroicDir: found.dir, userId: found.userId, displayName: found.displayName });
    debug.log('[gog-account] using the GOG sign-in of Heroic');
    return { ok: true, displayName: found.displayName };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

let sessionReady = false;
/*
  No Chrome user agent here, unlike the EA and Ubisoft windows: GOG's sign-in form carries a
  Cloudflare Turnstile check that passes on its own with Electron's own agent and turns into a
  checkbox that never clears when the agent claims a Chrome the client hints do not back up.
*/
function loginSession() {
  const ses = session.fromPartition(PARTITION);
  if (!sessionReady) {
    sessionReady = true;
    ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    ses.on('will-download', (event) => event.preventDefault());
  }
  return ses;
}

ipcMain.handle('gog:logout', async () => {
  try {
    auth().clear(authOptions());
    library().clearLibrary(userData);
    await loginSession().clearStorageData();
    debug.log('[gog-account] account disconnected');
    notifyLibraryChanged();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

const webPreferences = () => ({ nodeIntegration: false, contextIsolation: true, sandbox: true, webviewTag: false, partition: PARTITION });

function lockWindow(win, onRedirect) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!allowedInWindow(url)) {
      openOutside(url);
      return { action: 'deny' };
    }
    return { action: 'allow', overrideBrowserWindowOptions: { parent: win, autoHideMenuBar: true, webPreferences: webPreferences() } };
  });
  const guard = (isRedirect) => (event, url) => {
    // GOG's redirect carries the code: read it, never load it.
    if (auth().codeFromRedirect(url)) {
      event.preventDefault();
      onRedirect(url);
    } else if (!allowedInWindow(url)) {
      event.preventDefault();
      if (!isRedirect) openOutside(url);
    }
  };
  win.webContents.on('will-navigate', guard(false));
  win.webContents.on('will-redirect', guard(true));
  win.webContents.on('did-navigate', (_event, url) => auth().codeFromRedirect(url) && onRedirect(url));
}

// The code traded for tokens, the account's name asked once, everything kept encrypted.
async function completeSignIn(code) {
  const res = await auth().exchangeCode(fetch, code);
  if (!res.ok) return res;
  const who = await auth().apiRequest(fetch, `https://users.gog.com/users/${res.token.userId}`, { token: res.token.accessToken });
  const displayName = auth().cleanName(who.ok && who.body && who.body.username);
  const previous = auth().readState(authOptions());
  if (previous && previous.userId !== res.token.userId) library().clearLibrary(userData);
  auth().writeState(authOptions(), { kind: 'aw', ...res.token, displayName, needsReconnect: false });
  return { ok: true, displayName };
}

// The way in nothing can block: GOG's sign-in in the user's own browser, then its final address pasted back.
ipcMain.handle('gog:browser-login', async () => {
  try {
    await shell.openExternal(auth().SIGN_IN_URL);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

// What the user pasted is a secret for a few minutes: checked, traded, never logged.
ipcMain.handle('gog:submit-code', async (_event, pasted) => {
  const read = auth().codeFromPasted(pasted);
  if (!read) return { ok: false, error: 'gog-bad-code' };
  try {
    const res = await completeSignIn(read.code);
    if (res.ok) debug.log('[gog-account] account connected from the browser');
    return res;
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

let loginWindow = null;
let loginOpening = false;
ipcMain.handle('gog:login', async () => {
  if (loginOpening || (loginWindow && !loginWindow.isDestroyed())) {
    if (loginWindow && !loginWindow.isDestroyed()) loginWindow.focus();
    return { ok: false, error: 'login-already-open' };
  }
  loginOpening = true;
  // A reconnect starts from an empty session, so a previous sign-in is never taken for the new one.
  await loginSession().clearStorageData().catch(() => {});
  return new Promise((resolve) => {
    let settled = false;
    let exchanging = false;
    let timeoutTimer = null;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      loginOpening = false;
      clearTimeout(timeoutTimer);
      if (loginWindow && !loginWindow.isDestroyed()) loginWindow.destroy();
      loginWindow = null;
      // AW keeps its own copy: the window's cookies and storage are not needed any more.
      loginSession().clearStorageData().catch(() => {});
      resolve(result);
    };
    const onRedirect = (url) => {
      if (settled || exchanging) return;
      const read = auth().codeFromRedirect(url);
      if (!read || read.error) {
        finish({ ok: false, error: read ? read.error : 'gog-login-refused' });
        return;
      }
      exchanging = true;
      completeSignIn(read.code)
        .then((res) => {
          if (res.ok) debug.log('[gog-account] account connected');
          finish(res);
        })
        .catch((err) => finish({ ok: false, error: errorCode(err) }));
    };
    loginWindow = new BrowserWindow({
      width: 520,
      height: 760,
      title: t('gog-connect', 'Connect GOG account', 'Connecter le compte GOG'),
      parent: getMainWindow() && !getMainWindow().isDestroyed() ? getMainWindow() : undefined,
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
    lockWindow(loginWindow, onRedirect);
    timeoutTimer = setTimeout(() => finish({ ok: false, error: 'login-timeout' }), LOGIN_TIMEOUT_MS);
    // Once the sign-in is being traded the account connects whatever the window does: its result is the answer.
    loginWindow.on('closed', () => {
      if (!exchanging) finish({ ok: false, error: 'window-closed' });
    });
    // The load is cut short on purpose when GOG redirects to the code.
    loadSignInPage(loginWindow, auth().SIGN_IN_URL, () => exchanging && !settled, (err) => finish({ ok: false, error: errorCode(err) }));
  });
});

module.exports = { register, _internal: { allowedInWindow, importClient } };
