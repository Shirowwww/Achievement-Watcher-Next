'use strict';

/*
  The GOG account, connected from Settings > Accounts in one of two ways: GOG's own sign-in page in a
  sandboxed window (the OAuth code flow GOG Galaxy uses, the code read off GOG's redirect, the
  window's data wiped after), or Heroic's GOG sign-in, read where Heroic keeps it and never written.
  Tokens never leave this process: the renderer gets a status and counts back. The library itself is
  asked for by a click or a scan (libraryImport.js).
*/

const { app, ipcMain, session, shell } = require('electron');
const path = require('path');
const { createLibraryImport } = require('./libraryImport.js');
const { createSignIn, errorCode, httpsHost } = require('./signInWindow.js');

const PARTITION = 'gog-login';
const LOGIN_TIMEOUT_MS = 10 * 60 * 1000;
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
const coded = (code) => Object.assign(new Error(code), { code });

function register(context) {
  ({ userData, debug, t, getMainWindow } = context);
  if (typeof context.getConfig === 'function') getConfig = context.getConfig;
}

const allowedInWindow = (url) => {
  const host = httpsHost(url);
  return !!host && (GOG_HOST.test(host) || PROVIDER_HOSTS.has(host));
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
  if (!/(^|\.)gog\.com$/i.test(httpsHost(url))) return { ok: false, error: 'gog-bad-host' };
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

async function fetchLibrary(tokens, options) {
  const state = auth().readState(authOptions());
  const owned = state.kind === 'heroic' ? heroic().ownedGames(state.heroicDir) : null;
  try {
    return await library().importLibrary({ ...options, client: importClient(tokens), userId: tokens.userId, owned });
  } catch (err) {
    const now = auth().readState(authOptions());
    if (now && errorCode(err) === 'gog-reconnect') markReconnect(now);
    throw err;
  }
}

const libraryImport = createLibraryImport({
  store: 'gog',
  channels: { changed: 'gog:library-changed', progress: 'gog:import-progress' },
  auth,
  library,
  userData: () => userData,
  lang: () => getConfig()?.achievement?.lang || 'english',
  getMainWindow: () => getMainWindow(),
  log: (line) => debug.log(`[gog-account] ${line}`),
  async connect() {
    const tokens = await accountTokens();
    if (!tokens.ok) throw coded(tokens.error);
    return tokens;
  },
  fetchLibrary,
});

ipcMain.handle('gog:account-refresh', libraryImport.onRefresh);
ipcMain.handle('gog:import', libraryImport.onImport);

// The account's state, and whether Heroic holds a GOG sign-in this card could use instead.
ipcMain.handle('gog:status', () => {
  try {
    const found = heroic().detect();
    return { ...auth().status(authOptions()), heroicFound: found.length > 0, heroicName: found.length ? found[0].displayName : '' };
  } catch (err) {
    return { connected: false, error: errorCode(err) };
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
    libraryImport.notifyChanged();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

const webPreferences = () => ({ nodeIntegration: false, contextIsolation: true, sandbox: true, webviewTag: false, partition: PARTITION });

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

const signIn = createSignIn(() => getMainWindow());

// Handed GOG's redirect with the code, and nothing else (isCallback below).
async function captureSignIn({ url, trade }) {
  const read = auth().codeFromRedirect(url);
  if (!read || read.error) return { ok: false, error: read ? read.error : 'gog-login-refused' };
  trade();
  try {
    const res = await completeSignIn(read.code);
    if (res.ok) debug.log('[gog-account] account connected');
    return res;
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
}

const clearWindowData = () => loginSession().clearStorageData().catch(() => {});

ipcMain.handle('gog:login', () =>
  signIn(() => ({
    url: auth().SIGN_IN_URL,
    title: t('gog-connect', 'Connect GOG account', 'Connecter le compte GOG'),
    size: [520, 760],
    webPreferences,
    allowed: allowedInWindow,
    isCallback: (url) => !!auth().codeFromRedirect(url),
    timeoutMs: LOGIN_TIMEOUT_MS,
    // A reconnect starts from an empty session, so a previous sign-in is never taken for the new one.
    prepare: clearWindowData,
    capture: captureSignIn,
    onCaptureError: (err) => debug.log(`[gog-account] sign-in not complete: ${errorCode(err)}`),
    // AW keeps its own copy: the window's cookies and storage are not needed any more.
    onEnd: clearWindowData,
  }))
);

module.exports = { register, _internal: { allowedInWindow, importClient } };
