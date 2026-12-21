'use strict';

/*
  GOG account, for the library and achievements of every game it owns. The user signs in on GOG's
  own page (electron/gogAccount.js) with the OAuth code flow GOG Galaxy uses; the tokens are kept
  here, encrypted under the installation key (util/aes.js). Heroic's own GOG sign-in can stand in
  for it (util/heroicGog.js): then only a pointer to Heroic's file is kept here. Nothing here
  touches Electron; every request takes its fetch.
*/

const fs = require('fs');
const path = require('path');
const { writeFileAtomicSync } = require('./replaceFile.js');

// GOG Galaxy's own client: public values every Galaxy install, gogdl and lgogdownloader ship.
const GALAXY_CLIENT_ID = '46899977096215655';
const GALAXY_CLIENT_SECRET = '9d85c43b1482497dbbce61f6e4aa173a433796eeae2ca8c5f6129f2dc4de46d9';
const REDIRECT_URI = 'https://embed.gog.com/on_login_success?origin=client';
const SIGN_IN_URL = `https://auth.gog.com/auth?client_id=${GALAXY_CLIENT_ID}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&response_type=code&layout=galaxy`;
const TOKEN_URL = 'https://auth.gog.com/token';
// The only hosts a token is ever sent to.
const API_HOSTS = new Set(['auth.gog.com', 'embed.gog.com', 'galaxy-library.gog.com', 'gameplay.gog.com', 'content-system.gog.com', 'users.gog.com', 'api.gog.com']);

const TOKEN_RE = /^[A-Za-z0-9._~+/=-]{20,8192}$/;
const CODE_RE = /^[A-Za-z0-9._~+/=-]{8,4096}$/;
// A bare pasted code: URL-safe characters only, so a half-copied address is never taken for one.
const PASTED_CODE_RE = /^[A-Za-z0-9_-]{16,1024}$/;
const MAX_PASTE = 8192;
const USER_ID_RE = /^\d{1,20}$/;
const CLIENT_ID_RE = /^\d{1,20}$/;
const CLIENT_SECRET_RE = /^[0-9a-f]{16,128}$/i;
const MAX_NAME = 64;
const REQUEST_TIMEOUT_MS = 20000;
// A token this close to its end is renewed first, so a request never leaves with a dying one.
const EXPIRY_MARGIN_MS = 2 * 60 * 1000;
const MAX_LIFETIME_S = 30 * 24 * 3600;

const authFile = (userDataDir) => path.join(userDataDir, 'cfg', 'gog-auth.json');

function settings(options = {}) {
  return {
    file: authFile(options.userDataDir || require('./userDataPath.js').userDataDir()),
    cipher: options.cipher || require('./aes.js'),
  };
}

const cleanName = (value) =>
  Array.from(String(value || ''))
    .filter((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127)
    .join('')
    .trim()
    .slice(0, MAX_NAME);

// The `code` GOG's sign-in hands to its redirect, { error } when the user refused, or null.
function codeFromRedirect(rawUrl) {
  let url;
  try {
    url = new URL(String(rawUrl || ''));
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.hostname !== 'embed.gog.com' || url.pathname !== '/on_login_success') return null;
  const code = url.searchParams.get('code') || '';
  if (CODE_RE.test(code)) return { code };
  return url.searchParams.get('error') ? { error: 'gog-login-refused' } : null;
}

/*
  What the user pasted after signing in in a browser: the address GOG landed on (with or without
  its https://) or the bare code. Anything else is refused, so a stray paste is never sent to GOG.
*/
function codeFromPasted(value) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw || raw.length > MAX_PASTE) return null;
  if (PASTED_CODE_RE.test(raw)) return { code: raw };
  const url = /^embed\.gog\.com\//i.test(raw) ? `https://${raw}` : raw;
  const read = codeFromRedirect(url);
  return read && read.code ? read : null;
}

/*
  A token answer to { accessToken, refreshToken, userId, expiresAt }, or null. Every field is checked:
  this came over the network, or out of another program's file.
*/
function parseToken(body, now = Date.now()) {
  if (!body || typeof body !== 'object') return null;
  const accessToken = String(body.access_token || '');
  const refreshToken = String(body.refresh_token || '');
  const userId = String(body.user_id == null ? '' : body.user_id);
  const lifetime = Number(body.expires_in);
  if (!TOKEN_RE.test(accessToken) || !TOKEN_RE.test(refreshToken) || !USER_ID_RE.test(userId)) return null;
  if (!Number.isFinite(lifetime) || lifetime <= 0 || lifetime > MAX_LIFETIME_S) return null;
  return { accessToken, refreshToken, userId, expiresAt: now + lifetime * 1000 };
}

const isUsable = (token, now = Date.now()) => !!(token && TOKEN_RE.test(String(token.accessToken || '')) && Number(token.expiresAt) - EXPIRY_MARGIN_MS > now);

function readState(options) {
  const { file, cipher } = settings(options);
  try {
    const state = JSON.parse(cipher.decrypt(fs.readFileSync(file, 'utf8')));
    return state && USER_ID_RE.test(String(state.userId || '')) && (state.kind === 'aw' || state.kind === 'heroic') ? state : null;
  } catch {
    return null;
  }
}

/*
  Refuses to write what the installation key did not seal: the legacy format's key is public, and a
  session readable by anybody holding the file is worse than signing in again (no keyring on Linux).
*/
function writeState(options, state) {
  const { file, cipher } = settings(options);
  const sealed = cipher.encrypt(JSON.stringify(state));
  if (!String(sealed).startsWith('v2:')) throw Object.assign(new Error('gog-no-keyring'), { code: 'gog-no-keyring' });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomicSync(file, sealed);
}

function clear(options) {
  fs.rmSync(settings(options).file, { force: true });
}

function status(options) {
  const state = readState(options);
  if (!state) return { connected: false };
  return { connected: true, kind: state.kind, displayName: state.displayName || '', needsReconnect: !!state.needsReconnect };
}

function allowedApiUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && API_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

/*
  One GET to a GOG API host. Answers { ok, body } or { ok: false, error, status }: 'gog-reconnect' when
  GOG refused the token, 'gog-not-found' on 404, 'gog-unreachable' otherwise.
*/
async function apiRequest(fetchImpl, url, { token = '', locale = '' } = {}) {
  if (!allowedApiUrl(url)) return { ok: false, error: 'gog-bad-host' };
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (locale) headers['X-Gog-Lc'] = locale;
  let res;
  try {
    res = await fetchImpl(url, { headers, redirect: 'error', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch {
    return { ok: false, error: 'gog-unreachable' };
  }
  if (res.status === 401) return { ok: false, error: 'gog-reconnect', status: 401 };
  if (res.status === 403) return { ok: false, error: 'gog-forbidden', status: 403 };
  if (res.status === 404) return { ok: false, error: 'gog-not-found', status: 404 };
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) return { ok: false, error: 'gog-unreachable', status: res.status };
  return { ok: true, body };
}

// GOG's token endpoint. A refused grant (400, 401, 403) means the refresh token is no longer good.
async function requestToken(fetchImpl, params) {
  const url = `${TOKEN_URL}?${new URLSearchParams(params).toString()}`;
  let res;
  try {
    res = await fetchImpl(url, { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch {
    return { ok: false, error: 'gog-unreachable' };
  }
  if (res.status === 400 || res.status === 401 || res.status === 403) return { ok: false, error: 'gog-reconnect', status: res.status };
  const token = res.ok ? parseToken(await res.json().catch(() => null)) : null;
  return token ? { ok: true, token } : { ok: false, error: 'gog-unreachable', status: res.status };
}

function exchangeCode(fetchImpl, code) {
  if (!CODE_RE.test(String(code || ''))) return Promise.resolve({ ok: false, error: 'gog-login-refused' });
  return requestToken(fetchImpl, {
    client_id: GALAXY_CLIENT_ID,
    client_secret: GALAXY_CLIENT_SECRET,
    grant_type: 'authorization_code',
    code: String(code),
    redirect_uri: REDIRECT_URI,
  });
}

// AW's own session renewed. The user must stay the same, and a missing new refresh token keeps the old one.
async function refreshSession(fetchImpl, state) {
  if (!state || !TOKEN_RE.test(String(state.refreshToken || ''))) return { ok: false, error: 'gog-reconnect' };
  const res = await requestToken(fetchImpl, {
    client_id: GALAXY_CLIENT_ID,
    client_secret: GALAXY_CLIENT_SECRET,
    grant_type: 'refresh_token',
    refresh_token: state.refreshToken,
  });
  if (!res.ok) return res;
  if (res.token.userId !== String(state.userId)) return { ok: false, error: 'gog-reconnect' };
  const next = { ...state, accessToken: res.token.accessToken, refreshToken: res.token.refreshToken || state.refreshToken, expiresAt: res.token.expiresAt, needsReconnect: false };
  return { ok: true, state: next };
}

/*
  A token for one game's own Galaxy client, as the Galaxy client and comet get it: the account's
  refresh token traded with the game's client id and secret, without opening a new session, so the
  account's own tokens (AW's, or Heroic's) stay as they are.
*/
async function gameToken(fetchImpl, refreshToken, clientId, clientSecret) {
  if (!TOKEN_RE.test(String(refreshToken || ''))) return { ok: false, error: 'gog-reconnect' };
  if (!CLIENT_ID_RE.test(String(clientId || '')) || !CLIENT_SECRET_RE.test(String(clientSecret || ''))) return { ok: false, error: 'gog-bad-client' };
  const res = await requestToken(fetchImpl, {
    client_id: String(clientId),
    client_secret: String(clientSecret),
    grant_type: 'refresh_token',
    refresh_token: String(refreshToken),
    without_new_session: '1',
  });
  // A refusal for one game's client may be about that game (not owned, a stale secret): the importer
  // decides it is about the account only when every game is refused.
  if (!res.ok && res.error === 'gog-reconnect') return { ok: false, error: 'gog-game-refused' };
  return res.ok ? { ok: true, accessToken: res.token.accessToken, expiresAt: res.token.expiresAt } : res;
}

module.exports = {
  API_HOSTS,
  CLIENT_ID_RE,
  CLIENT_SECRET_RE,
  GALAXY_CLIENT_ID,
  REDIRECT_URI,
  SIGN_IN_URL,
  TOKEN_RE,
  USER_ID_RE,
  allowedApiUrl,
  apiRequest,
  cleanName,
  clear,
  codeFromRedirect,
  codeFromPasted,
  exchangeCode,
  gameToken,
  isUsable,
  parseToken,
  readState,
  refreshSession,
  status,
  writeState,
};
