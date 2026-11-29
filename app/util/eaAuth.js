'use strict';

/*
  EA account, for the achievements of every EA game the account owns. ea.com mints a bearer token
  from its sign-in cookies (the request the website itself makes to stay signed in), so those
  cookies are what is kept: only the ea.com ones, encrypted under the installation key (util/aes.js),
  with the persona id the achievement queries need. The main process turns them into a token
  (electron/eaAccount.js); nothing here touches Electron, and every request takes its fetch.
*/

const fs = require('fs');
const path = require('path');
const { writeFileAtomicSync } = require('./replaceFile.js');

const SIGN_IN_URL = 'https://www.ea.com/login';
// The implicit grant of EA's own web SDK client: a public client, not a user secret.
const TOKEN_URL = 'https://accounts.ea.com/connect/auth?client_id=ORIGIN_JS_SDK&response_type=token&redirect_uri=nucleus:rest&prompt=none';
const GRAPHQL_URL = 'https://service-aggregation-layer.juno.ea.com/graphql';
const COOKIE_DOMAIN = 'ea.com';
// EA turns away requests that do not look like a browser.
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

const TOKEN_RE = /^[A-Za-z0-9._~+/=-]{1,4096}$/;
const PSD_RE = /^\d{1,20}$/;
const MAX_COOKIES = 100;
const MAX_COOKIE_VALUE = 8192;
const REQUEST_TIMEOUT_MS = 20000;
// Used when EA does not say how long a token lives: short, so a dead token is never reused for long.
const DEFAULT_TOKEN_LIFETIME_MS = 30 * 60 * 1000;

const authFile = (userDataDir) => path.join(userDataDir, 'cfg', 'ea-auth.json');

function settings(options = {}) {
  return {
    file: authFile(options.userDataDir || require('./userDataPath.js').userDataDir()),
    cipher: options.cipher || require('./aes.js'),
  };
}

function readState(options) {
  const { file, cipher } = settings(options);
  try {
    const state = JSON.parse(cipher.decrypt(fs.readFileSync(file, 'utf8')));
    return state && Array.isArray(state.cookies) && state.cookies.length && PSD_RE.test(String(state.psd || '')) ? state : null;
  } catch {
    return null;
  }
}

function writeState(options, state) {
  const { file, cipher } = settings(options);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomicSync(file, cipher.encrypt(JSON.stringify(state)));
}

function clear(options) {
  fs.rmSync(settings(options).file, { force: true });
}

function status(options) {
  const state = readState(options);
  if (!state) return { connected: false };
  return { connected: true, displayName: state.displayName || '', needsReconnect: !!state.needsReconnect };
}

const bareDomain = (domain) => String(domain || '').replace(/^\./, '').toLowerCase();
const isEaDomain = (domain) => {
  const bare = bareDomain(domain);
  return bare === COOKIE_DOMAIN || bare.endsWith(`.${COOKIE_DOMAIN}`);
};

// The cookies worth keeping, from an Electron cookie list: EA's own, with the fields needed to put them back.
function keepCookies(cookies) {
  return (Array.isArray(cookies) ? cookies : [])
    .filter((c) => c && typeof c.name === 'string' && c.name && typeof c.value === 'string' && c.value.length <= MAX_COOKIE_VALUE && isEaDomain(c.domain))
    .slice(0, MAX_COOKIES)
    .map((c) => ({
      name: c.name,
      value: c.value,
      domain: String(c.domain),
      path: String(c.path || '/'),
      secure: c.secure !== false,
      httpOnly: !!c.httpOnly,
      ...(Number.isFinite(c.expirationDate) ? { expirationDate: c.expirationDate } : {}),
    }));
}

// { token, expiresAt } from the token address's answer, or { error } when it gave none.
function parseTokenAnswer(body, now = Date.now()) {
  if (body && (body.error === 'login_required' || body.error_code === 'login_required')) return { error: 'ea-reconnect' };
  const token = String((body && body.access_token) || '');
  if (!TOKEN_RE.test(token)) return { error: 'ea-token-invalid' };
  const seconds = Number(body.expires_in);
  return { token, expiresAt: now + (Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : DEFAULT_TOKEN_LIFETIME_MS) };
}

/*
  A fresh token through `fetchImpl`, which carries the sign-in cookies (the login window's session).
  `ea-reconnect` means EA answered and refused them; `ea-unreachable` that it could not be asked.
*/
async function mintToken(fetchImpl, { now = Date.now } = {}) {
  let res;
  try {
    res = await fetchImpl(TOKEN_URL, {
      headers: { Accept: 'application/json' },
      credentials: 'include',
      redirect: 'manual',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return { error: 'ea-unreachable' };
  }
  // Chromium's fetch shows a redirect it did not follow as status 0: EA sends one to its sign-in page.
  if (res.type === 'opaqueredirect' || res.status === 0 || (res.status >= 300 && res.status < 400)) return { error: 'ea-reconnect' };
  if (!res.ok) return { error: 'ea-unreachable' };
  const body = await res.json().catch(() => null);
  return parseTokenAnswer(body, now());
}

// { psd, displayName } from `me { player { psd displayName } }`, or null.
function identityFromAnswer(body) {
  const player = body && body.data && body.data.me && body.data.me.player;
  const psd = String((player && player.psd) || '');
  if (!PSD_RE.test(psd)) return null;
  return { psd, displayName: String((player && player.displayName) || '').slice(0, 64) };
}

const isUnauthenticated = (errors) => Array.isArray(errors) && errors.some((e) => e && e.extensions && e.extensions.code === 'UNAUTHENTICATED');

// One GraphQL request with the account token: { ok, data } or { ok: false, error }.
async function graphql(fetchImpl, token, query, variables) {
  let res;
  try {
    res = await fetchImpl(GRAPHQL_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': USER_AGENT },
      body: JSON.stringify(variables ? { query, variables } : { query }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, error: 'ea-unreachable' };
  }
  const body = await res.json().catch(() => null);
  if (res.status === 401 || res.status === 403 || isUnauthenticated(body && body.errors)) return { ok: false, error: 'ea-reconnect' };
  if (res.status === 429 || res.status >= 500) return { ok: false, error: 'ea-unreachable' };
  if (!res.ok || !body || !body.data || (Array.isArray(body.errors) && body.errors.length)) return { ok: false, error: 'ea-refused' };
  return { ok: true, data: body.data };
}

// The locale EA localizes names in, from the app language ('fr-fr'); English when unknown.
function localeFor(lang) {
  const tag = require('./intlFormat.js').BCP47[String(lang || '').toLowerCase()] || 'en-US';
  return tag.toLowerCase();
}

module.exports = {
  SIGN_IN_URL,
  TOKEN_URL,
  GRAPHQL_URL,
  DEFAULT_TOKEN_LIFETIME_MS,
  authFile,
  readState,
  writeState,
  clear,
  status,
  keepCookies,
  parseTokenAnswer,
  mintToken,
  identityFromAnswer,
  graphql,
  localeFor,
};
