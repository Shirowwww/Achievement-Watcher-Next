'use strict';

/*
  The EA account, connected from Settings. EA's sign-in runs in a session kept in memory only; the
  ea.com cookies it leaves are saved encrypted (util/eaAuth.js) and put back into that session when
  a token is needed again. The token never leaves this process: the renderer asks for an import
  and gets counts back, and the games land in the EA cache that parser/ea.js reads.
*/

const { app, ipcMain, session } = require('electron');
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
const { createCookieSession } = require('./cookieSession.js');
const { createSignIn, errorCode, TRADE_RETRY_MS } = require('./signInWindow.js');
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

function register(context) {
  ({ userData, debug, t, getMainWindow } = context);
  if (typeof context.getConfig === 'function') getConfig = context.getConfig;
}

const cookieSession = createCookieSession({ loginSession, auth: eaAuth, authOptions, idKey: 'psd' });
const { stillSignedIn } = cookieSession;
const notConnected = () => Object.assign(new Error('ea-not-connected'), { code: 'ea-not-connected' });

let live = null; // { token, expiresAt }, in this process only

async function renewToken(state) {
  if (!stillSignedIn(state)) return '';
  await cookieSession.seed(state);
  const minted = await eaAuth().mintToken(sessionFetch);
  if (!stillSignedIn(state)) return '';
  if (minted.token) {
    live = minted;
    await cookieSession.save(state);
    return minted.token;
  }
  if (minted.error === 'ea-reconnect') {
    cookieSession.markReconnect(state);
    debug.log('[ea-account] the saved sign-in no longer gives a token: reconnect needed');
  } else debug.log(`[ea-account] no token: ${minted.error}`);
  return '';
}

function ensureToken(state, { force = false } = {}) {
  if (!force && live && live.expiresAt - EXPIRY_MARGIN_MS > Date.now()) return Promise.resolve(live.token);
  live = null;
  return cookieSession.renewOnce(() => renewToken(state));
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
    cookieSession.markReconnect(state);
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
    live = null;
    await cookieSession.signOut();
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

const signIn = createSignIn(() => getMainWindow());

// Signed in once EA mints a token from the window's cookies and names the player behind it.
function captureSignIn() {
  // EA is only asked again once its cookies changed, or a little after it could not be reached.
  let lastJar = '';
  let retryAt = Infinity;
  return async ({ trade, over }) => {
    const jar = JSON.stringify(eaAuth().keepCookies(await cookieSession.cookies()).map((c) => [c.name, c.value]));
    if (jar === '[]' || (jar === lastJar && Date.now() < retryAt)) return undefined;
    lastJar = jar;
    retryAt = Infinity;
    const minted = await eaAuth().mintToken(sessionFetch);
    if (minted.error === 'ea-unreachable') retryAt = Date.now() + TRADE_RETRY_MS;
    if (over() || !minted.token) return undefined;
    trade();
    const res = await eaAuth().graphql(fetch, minted.token, 'query { me { player { psd displayName } } }');
    if (res.error === 'ea-unreachable') retryAt = Date.now() + TRADE_RETRY_MS;
    const identity = res.ok ? eaAuth().identityFromAnswer({ data: res.data }) : null;
    if (!identity) return undefined;
    live = minted;
    claimLibrary();
    await cookieSession.save({}, identity);
    importing = null; // an import still running is the previous account's
    debug.log('[ea-account] account connected');
    return { ok: true, displayName: identity.displayName };
  };
}

ipcMain.handle('ea:login', () =>
  signIn(() => ({
    url: eaAuth().SIGN_IN_URL,
    title: t('ea-connect', 'Connect EA account', 'Connecter le compte EA'),
    size: [560, 780],
    webPreferences,
    pollMs: POLL_MS,
    async prepare() {
      await cookieSession.startSignIn();
      live = null;
    },
    capture: captureSignIn(),
    onCaptureError: (err) => debug.log(`[ea-account] sign-in not complete yet: ${errorCode(err)}`),
    onEnd: cookieSession.endSignIn,
  }))
);

module.exports = { register, refreshInBackground };
