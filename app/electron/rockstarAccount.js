'use strict';

/*
  The Rockstar Games account, connected from Settings or the first-start guide. Rockstar's sign-in
  runs in a session kept in memory only; the cookies it leaves are saved encrypted (util/rockstarAuth.js)
  and put back into that session when a token is needed again. The token lives five minutes and
  never leaves this process: a scan asks `rockstar:awarded` for one game's unlocks and gets the
  unlock times only. The last answer for each title is kept, so a scan offline shows the same.
*/

const { app, ipcMain, BrowserWindow, session } = require('electron');
const fs = require('fs');
const path = require('path');
const { writeFileAtomicSync } = require('../util/replaceFile.js');
const { createCookieSession } = require('./cookieSession.js');
const { createSignIn, errorCode } = require('./signInWindow.js');

const PARTITION = 'rockstar-login';
const POLL_MS = 500;
const MINT_TIMEOUT_MS = 20000;
const REQUEST_TIMEOUT_MS = 15000;
// Renewed this long before it runs out, so a request never leaves with a token about to expire.
const EXPIRY_MARGIN_MS = 60 * 1000;

let userData = '';
let debug = null;
let t = null;
let getMainWindow = () => null;

const rockstarAuth = () => require(path.join(app.getAppPath(), 'util/rockstarAuth.js'));
const authOptions = () => ({ userDataDir: userData });
const loginSession = () => session.fromPartition(PARTITION);
const webPreferences = () => ({ nodeIntegration: false, contextIsolation: true, sandbox: true, partition: PARTITION });

function register(context) {
  ({ userData, debug, t, getMainWindow } = context);
}

const cookieSession = createCookieSession({ loginSession, auth: rockstarAuth, authOptions, idKey: 'rockstarId' });

// A token that still has a minute to live, from the session as it is now; '' otherwise.
async function liveToken() {
  const token = rockstarAuth().bearerFromCookies(await cookieSession.cookies());
  return token && rockstarAuth().jwtExpiry(token) - EXPIRY_MARGIN_MS > Date.now() ? token : '';
}

async function waitForToken(isDone) {
  const deadline = Date.now() + MINT_TIMEOUT_MS;
  while (Date.now() < deadline && !isDone()) {
    const token = await liveToken();
    if (token) return token;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  return '';
}

/*
  The light renewal the website itself makes: the old token plus the sign-in cookies. `reached`
  says Rockstar answered at all, so a renewal that fails offline is not taken for a refusal.
*/
async function refreshAccess(oldToken) {
  let reached = false;
  try {
    await loginSession().fetch(rockstarAuth().REFRESH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=utf-8', 'X-Requested-With': 'XMLHttpRequest' },
      body: new URLSearchParams({ accessToken: oldToken }).toString(),
      credentials: 'include',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    reached = true;
  } catch (err) {
    debug.log(`[rockstar] token renewal request failed: ${errorCode(err)}`);
  }
  return { token: await liveToken(), reached };
}

// Chromium's code for a load replaced by a redirect: the sign-in page does that, it is no failure.
const ERR_ABORTED = -3;

// The full renewal: the sign-in page mints a token by itself while the year-long session holds.
async function mintInHiddenWindow() {
  const win = new BrowserWindow({ show: false, width: 520, height: 760, webPreferences: webPreferences() });
  let failed = false;
  let answered = false;
  win.webContents.on('did-fail-load', (_event, code, _description, _url, isMainFrame) => {
    if (isMainFrame && code !== ERR_ABORTED) failed = true;
  });
  // An outage page loads like any other: only its status tells it from a refused sign-in.
  win.webContents.on('did-navigate', (_event, _url, status) => {
    if (status === 429 || status >= 500) failed = true;
    else answered = true;
  });
  try {
    win.loadURL(rockstarAuth().SIGN_IN_URL).catch(() => {});
    const token = await waitForToken(() => win.isDestroyed() || failed);
    return { token, reached: answered && !failed };
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

async function renewToken(state) {
  await cookieSession.seed(state);
  const current = await liveToken();
  if (current) return current;
  const old = rockstarAuth().bearerFromCookies(await cookieSession.cookies());
  let { token, reached } = old ? await refreshAccess(old) : { token: '', reached: false };
  if (!token) ({ token, reached } = await mintInHiddenWindow());
  if (!cookieSession.stillSignedIn(state)) return '';
  if (token) await cookieSession.save(state);
  else if (reached) {
    cookieSession.markReconnect(state);
    debug.log('[rockstar] the saved sign-in no longer gives a token: reconnect needed');
  } else debug.log('[rockstar] Rockstar could not be reached: unlocks kept for the next scan');
  return token;
}

const ensureToken = (state) => cookieSession.renewOnce(() => renewToken(state));

async function scapiJson(url, token) {
  const res = await loginSession().fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) return { status: res.status, body: null };
  return { status: res.status, body: await res.json().catch(() => null) };
}

const keptDir = () => path.join(userData, 'cache', 'rockstarAccount');
const keptFile = () => path.join(keptDir(), 'awarded.json');

// { "<title>/<platform>": awarded } as last answered for this account.
function keptAnswers(rockstarId) {
  try {
    const kept = JSON.parse(fs.readFileSync(keptFile(), 'utf8'));
    return kept.rockstarId === rockstarId ? kept.titles || {} : {};
  } catch {
    return {};
  }
}

function keepAnswer(state, key, awarded) {
  const titles = keptAnswers(state.rockstarId);
  if (!cookieSession.stillSignedIn(state) || JSON.stringify(titles[key]) === JSON.stringify(awarded)) return;
  try {
    fs.mkdirSync(keptDir(), { recursive: true });
    writeFileAtomicSync(keptFile(), JSON.stringify({ rockstarId: state.rockstarId, titles: { ...titles, [key]: awarded } }));
  } catch (err) {
    debug.log(`[rockstar] unlocks for ${key} not kept: ${errorCode(err)}`);
  }
}

ipcMain.handle('rockstar:status', () => {
  try {
    return rockstarAuth().status(authOptions());
  } catch (err) {
    return { connected: false, error: errorCode(err) };
  }
});

ipcMain.handle('rockstar:logout', async () => {
  try {
    await cookieSession.signOut();
    fs.rmSync(keptDir(), { recursive: true, force: true });
    debug.log('[rockstar] account disconnected');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

// One game's unlock times, { "<achievement id>": seconds }, for the signed-in account.
ipcMain.handle('rockstar:awarded', async (_event, request = {}) => {
  const state = rockstarAuth().readState(authOptions());
  if (!state) return { ok: false, error: 'rockstar-not-connected' };
  const title = String(request.title || '');
  const platform = String(request.platform || '');
  const url = rockstarAuth().awardedUrl({ title, platform }, state.rockstarId);
  if (!url) return { ok: false, error: 'rockstar-title-invalid' };
  const key = `${title}/${platform}`;
  const lastKnown = (error) => {
    const awarded = keptAnswers(state.rockstarId)[key];
    if (awarded) debug.log(`[rockstar] ${key}: last known unlocks shown (${error})`);
    return awarded ? { ok: true, awarded } : { ok: false, error };
  };
  // A sign-in Rockstar refused stays refused until the user reconnects: no renewal on every scan.
  if (state.needsReconnect) return lastKnown('rockstar-reconnect');
  try {
    const token = await ensureToken(state);
    if (!token) return lastKnown('rockstar-reconnect');
    const { status, body } = await scapiJson(url, token);
    if (status === 401 || status === 403) return lastKnown('rockstar-reconnect');
    if (!body) return lastKnown(`rockstar-http-${status}`);
    const awarded = rockstarAuth().parseAwarded(body);
    keepAnswer(state, key, awarded);
    return { ok: true, awarded };
  } catch (err) {
    debug.log(`[rockstar] unlocks for ${key} failed: ${errorCode(err)}`);
    return lastKnown('rockstar-unreachable');
  }
});

const signIn = createSignIn(() => getMainWindow());

async function captureSignIn({ trade, over }) {
  const token = await liveToken();
  if (over() || !token) return undefined;
  trade();
  const { body } = await scapiJson(`${rockstarAuth().SCAPI}/profile/getbasicprofile`, token);
  const profile = rockstarAuth().profileFromBasic(body);
  if (!profile) return undefined;
  await cookieSession.save({}, profile);
  debug.log('[rockstar] account connected');
  return { ok: true, displayName: profile.displayName };
}

ipcMain.handle('rockstar:login', () =>
  signIn(() => ({
    url: rockstarAuth().SIGN_IN_URL,
    title: t('connect-rockstar-account', 'Connect Rockstar Games account', 'Connecter le compte Rockstar Games'),
    size: [560, 780],
    webPreferences,
    // The token is set by the page's script, which moves no page: the cookie jar is also looked at.
    pollMs: POLL_MS * 2,
    prepare: cookieSession.startSignIn,
    capture: captureSignIn,
    onCaptureError: (err) => debug.log(`[rockstar] sign-in not complete yet: ${errorCode(err)}`),
    onEnd: cookieSession.endSignIn,
  }))
);

module.exports = { register };
