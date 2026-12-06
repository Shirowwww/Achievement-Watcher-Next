'use strict';

/*
  Ubisoft account, for the achievements of every game the account owns. The user signs in on
  Ubisoft's own page (electron/ubisoftAccount.js), which stores its session in its local storage;
  that session is read once and kept here, encrypted under the installation key (util/aes.js), and
  renewed through Ubisoft's sessions service. Nothing here touches Electron; every request takes its fetch.
*/

const fs = require('fs');
const path = require('path');
const { writeFileAtomicSync } = require('./replaceFile.js');

// The Ubisoft Connect desktop client's application: the entitlements service only accepts its tickets.
const APP_ID = 'f68a4bb5-608a-4ff2-8123-be8ef797e0a6';
const GENOME_ID = '954e66a0-be1b-4aa0-9690-fb75201e4e9e';
// sdk.html does not redirect away, so the origin holding the session's storage stays loaded.
const SIGN_IN_URL = `https://connect.ubisoft.com/login?appId=${APP_ID}&genomeId=${GENOME_ID}&lang=en-US&nextUrl=${encodeURIComponent('https://connect.ubisoft.com/sdk.html')}`;
const SESSIONS_URL = 'https://public-ubiservices.ubi.com/v3/profiles/sessions';
const API_HOSTS = new Set(['public-ubiservices.ubi.com', 'api-ubiservices.ubi.com']);
// ubiservices turns away requests that do not look like the browser the session came from.
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const WEB_ORIGIN = 'https://connect.ubisoft.com';

const TICKET_RE = /^[A-Za-z0-9._~+/=-]{20,8192}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_NAME = 64;
const REQUEST_TIMEOUT_MS = 20000;
// A ticket this close to its end is renewed first, so a request never leaves with a dying one.
const EXPIRY_MARGIN_MS = 2 * 60 * 1000;

const authFile = (userDataDir) => path.join(userDataDir, 'cfg', 'ubisoft-auth.json');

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

/*
  A session record (the page's PRODloginData, its PRODrememberMe, or a sessions answer) to
  { ticket, sessionId, userId, displayName, expiresAt, rememberMeTicket }, or null. Every field is
  checked: this text came from a web page.
*/
function parseSession(record, { rememberMe = null } = {}) {
  if (!record || typeof record !== 'object') return null;
  const ticket = String(record.ticket || '');
  const sessionId = String(record.sessionId || '');
  const userId = String(record.userId || record.profileId || '');
  const expiresAt = Date.parse(String(record.expiration || ''));
  if (!TICKET_RE.test(ticket) || !UUID_RE.test(sessionId) || !UUID_RE.test(userId) || !Number.isFinite(expiresAt)) return null;
  const remember = [record.rememberMeTicket, rememberMe && rememberMe.rememberMeTicket].map((v) => String(v || '')).find((v) => TICKET_RE.test(v)) || '';
  return {
    ticket,
    sessionId,
    userId: userId.toLowerCase(),
    displayName: cleanName(record.nameOnPlatform || record.username || (rememberMe && rememberMe.nameOnPlatform)),
    expiresAt,
    rememberMeTicket: remember,
  };
}

// The values read from the sign-in page's storage ({ PRODloginData: '<json>', ... }) to a session, or null.
function sessionFromStorage(values) {
  const parse = (text) => {
    try {
      return typeof text === 'string' && text.length < 65536 ? JSON.parse(text) : null;
    } catch {
      return null;
    }
  };
  if (!values || typeof values !== 'object') return null;
  return parseSession(parse(values.PRODloginData), { rememberMe: parse(values.PRODrememberMe) });
}

const isUsable = (state, now = Date.now()) => !!(state && TICKET_RE.test(String(state.ticket || '')) && Number(state.expiresAt) - EXPIRY_MARGIN_MS > now);

function readState(options) {
  const { file, cipher } = settings(options);
  try {
    const state = JSON.parse(cipher.decrypt(fs.readFileSync(file, 'utf8')));
    return state && UUID_RE.test(String(state.userId || '')) ? state : null;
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
  if (!String(sealed).startsWith('v2:')) throw Object.assign(new Error('ubisoft-no-keyring'), { code: 'ubisoft-no-keyring' });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomicSync(file, sealed);
}

function clear(options) {
  fs.rmSync(settings(options).file, { force: true });
}

function status(options) {
  const state = readState(options);
  if (!state) return { connected: false };
  return { connected: true, displayName: state.displayName || '', needsReconnect: !!state.needsReconnect };
}

// The headers every ubiservices call carries. `session` is { ticket, sessionId }.
function apiHeaders(session, extra = {}) {
  return {
    Accept: 'application/json',
    'User-Agent': USER_AGENT,
    'Ubi-AppId': APP_ID,
    Authorization: `ubi_v1 t=${session.ticket}`,
    'Ubi-SessionId': session.sessionId,
    ...extra,
  };
}

/*
  One call to ubiservices, only ever to its two API hosts. Answers { ok, body } or { ok: false, error }:
  'ubisoft-reconnect' when Ubisoft refused the session, 'ubisoft-unreachable' otherwise.
*/
async function apiRequest(fetchImpl, url, init = {}) {
  let host = '';
  try {
    const parsed = new URL(url);
    host = parsed.protocol === 'https:' ? parsed.hostname : '';
  } catch {
    host = '';
  }
  if (!API_HOSTS.has(host)) return { ok: false, error: 'ubisoft-bad-host' };
  let res;
  try {
    res = await fetchImpl(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch {
    return { ok: false, error: 'ubisoft-unreachable' };
  }
  if (res.status === 401 || res.status === 403) return { ok: false, error: 'ubisoft-reconnect', status: res.status };
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) return { ok: false, error: 'ubisoft-unreachable', status: res.status };
  return { ok: true, body };
}

const sessionsHeaders = (extra) => ({
  Accept: 'application/json',
  'Content-Type': 'application/json',
  'User-Agent': USER_AGENT,
  Origin: WEB_ORIGIN,
  Referer: `${WEB_ORIGIN}/`,
  'Ubi-AppId': APP_ID,
  'Ubi-RequestedPlatformType': 'uplay',
  ...extra,
});

// The live ticket re-issued (and extended) for the desktop client's application.
async function reissue(fetchImpl, state) {
  const res = await apiRequest(fetchImpl, SESSIONS_URL, {
    method: 'PUT',
    headers: sessionsHeaders({ Authorization: `ubi_v1 t=${state.ticket}`, 'Ubi-SessionId': state.sessionId }),
    body: JSON.stringify({ rememberMe: false }),
  });
  if (!res.ok) return res;
  const session = parseSession(res.body);
  return session ? { ok: true, session } : { ok: false, error: 'ubisoft-reconnect' };
}

// A new session from the remember-me ticket, once the ticket itself has run out.
async function resume(fetchImpl, state) {
  const res = await apiRequest(fetchImpl, SESSIONS_URL, {
    method: 'POST',
    headers: sessionsHeaders({ Authorization: `rm_v1 t=${state.rememberMeTicket}` }),
    body: JSON.stringify({ rememberMe: true }),
  });
  if (!res.ok) return res;
  const session = parseSession(res.body);
  return session ? { ok: true, session } : { ok: false, error: 'ubisoft-reconnect' };
}

/*
  A usable session for `state`: the stored ticket re-issued while it lives, else a new one from the
  remember-me ticket. Answers { ok, session, state } where `state` is what to store now (the newest
  ticket, and the remember-me ticket kept when Ubisoft sends no new one), or { ok: false, error }.
*/
async function openSession(fetchImpl, state, { now = Date.now() } = {}) {
  if (!state) return { ok: false, error: 'ubisoft-not-connected' };
  let renewed = null;
  if (isUsable(state, now)) {
    renewed = await reissue(fetchImpl, state);
    if (!renewed.ok && renewed.error !== 'ubisoft-reconnect') return renewed;
  }
  if (!renewed || !renewed.ok) {
    if (!state.rememberMeTicket) return { ok: false, error: 'ubisoft-reconnect' };
    const resumed = await resume(fetchImpl, state);
    if (!resumed.ok) return resumed;
    const reissued = await reissue(fetchImpl, resumed.session);
    renewed = reissued.ok ? { ok: true, session: { ...reissued.session, rememberMeTicket: resumed.session.rememberMeTicket } } : resumed;
  }
  const session = renewed.session;
  if (session.userId !== String(state.userId).toLowerCase()) return { ok: false, error: 'ubisoft-reconnect' };
  const next = {
    ...state,
    ticket: session.ticket,
    sessionId: session.sessionId,
    expiresAt: session.expiresAt,
    displayName: session.displayName || state.displayName || '',
    rememberMeTicket: session.rememberMeTicket || state.rememberMeTicket || '',
    needsReconnect: false,
  };
  return { ok: true, session: next, state: next };
}

module.exports = {
  APP_ID,
  API_HOSTS,
  SIGN_IN_URL,
  apiHeaders,
  apiRequest,
  clear,
  isUsable,
  openSession,
  parseSession,
  readState,
  sessionFromStorage,
  status,
  writeState,
};
