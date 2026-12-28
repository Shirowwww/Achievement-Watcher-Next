'use strict';

/*
  PSN sign-in for the official trophy rates. The tokens and the NPSSO cookie are kept together,
  encrypted under the installation key (util/aes.js), and never logged. The refresh token lasts days,
  the NPSSO about 60: when the first runs out, new tokens are minted from the second. Sony rates only
  lists on the signed-in account: any other game keeps the Exophase figure.
*/

const fs = require('fs');
const path = require('path');
const { writeFileAtomicSync } = require('./replaceFile.js');

const AUTH_BASE_URL = 'https://ca.account.sony.com/api/authz/v3/oauth';
const SIGN_IN_URL = 'https://www.playstation.com/';
const TROPHY_API = 'https://m.np.playstation.com/api/trophy/v1';
const PROFILE_API = 'https://m.np.playstation.com/api/userProfile/v1/internal/users';
// The PlayStation App's own public client, which every PSN client signs in as: not a user secret.
const CLIENT_ID = '09515159-7237-4370-9b40-3806e67c0891';
const CLIENT_BASIC = 'MDk1MTUxNTktNzIzNy00MzcwLTliNDAtMzgwNmU2N2MwODkxOnVjUGprYTV0bnRCMktxc1A=';
const REDIRECT_URI = 'com.scee.psxandroid.scecompcall://redirect';
const SCOPE = 'psn:mobile.v2.core psn:clientapp';

const NPSSO_RE = /^[A-Za-z0-9]{64}$/;
const NPCOMMID_RE = /^NPWR\d{5}_\d{2}$/;
const ACCOUNT_ID_RE = /^\d{1,20}$/;
const ONLINE_ID_RE = /^[A-Za-z0-9_-]{3,16}$/;
const SERVICES = new Set(['trophy', 'trophy2']);
const TIMEOUT_MS = 15000;
// The account name is only a label, and the Settings card waits for it: it gets less patience.
const NAME_TIMEOUT_MS = 4000;
// Renewed this long before it runs out, so a request never leaves with a token about to expire.
const EXPIRY_MARGIN_MS = 60 * 1000;
// A refresh token this close to its end is renewed while it still works.
const REFRESH_DUE_MS = 24 * 60 * 60 * 1000;
// After a network failure the session is left alone for a while instead of retried on every call.
const OFFLINE_RETRY_MS = 5 * 60 * 1000;

const authFile = (userDataDir) => path.join(userDataDir, 'cfg', 'psn-auth.json');

function settings(options = {}) {
  return {
    file: authFile(options.userDataDir || require('./userDataPath.js').userDataDir()),
    cipher: options.cipher || require('./aes.js'),
    fetchImpl: options.fetchImpl || fetch,
    now: options.now || Date.now,
  };
}

function readTokens({ file, cipher }) {
  try {
    const tokens = JSON.parse(cipher.decrypt(fs.readFileSync(file, 'utf8')));
    return tokens && tokens.refresh_token ? tokens : null;
  } catch {
    return null;
  }
}

function writeTokens({ file, cipher }, tokens) {
  writeFileAtomicSync(file, cipher.encrypt(JSON.stringify(tokens)));
}

function withLifetimes(body, now) {
  if (!body || !body.access_token || !body.refresh_token) throw new Error('psn-token-refused');
  return {
    access_token: String(body.access_token),
    refresh_token: String(body.refresh_token),
    expires_at: now + Number(body.expires_in || 0) * 1000,
    refresh_expires_at: now + Number(body.refresh_token_expires_in || 0) * 1000,
  };
}

async function requestTokens(config, fields) {
  const res = await config.fetchImpl(`${AUTH_BASE_URL}/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${CLIENT_BASIC}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...fields, token_format: 'jwt' }).toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error([400, 401, 403].includes(res.status) ? 'psn-token-refused' : 'psn-unreachable');
  return withLifetimes(await res.json(), config.now());
}

// The code Sony hands back in the redirect to the PlayStation App, read without following it.
async function codeFromNpsso(config, npsso) {
  const query = new URLSearchParams({ access_type: 'offline', client_id: CLIENT_ID, redirect_uri: REDIRECT_URI, response_type: 'code', scope: SCOPE });
  const res = await config.fetchImpl(`${AUTH_BASE_URL}/authorize?${query}`, {
    headers: { Cookie: `npsso=${npsso}` },
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status >= 500 || res.status === 429) throw new Error('psn-unreachable');
  const location = String((res.headers && res.headers.get('location')) || '');
  const at = location.indexOf('?');
  return at >= 0 ? new URLSearchParams(location.slice(at + 1)).get('code') || '' : '';
}

function npssoFromCookies(cookies) {
  const cookie = (Array.isArray(cookies) ? cookies : []).find((entry) => entry && entry.name === 'npsso');
  const value = String((cookie && cookie.value) || '');
  return NPSSO_RE.test(value) ? value : '';
}

// Sony's ssocookie page shows {"npsso":"..."}: the user may paste that whole text or the value alone.
const SSOCOOKIE_URL = 'https://ca.account.sony.com/api/v1/ssocookie';
const PASTE_MAX_LENGTH = 1024;
function npssoFromInput(input) {
  const text = typeof input === 'string' && input.length <= PASTE_MAX_LENGTH ? input.trim() : '';
  let value = text;
  if (text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      value = parsed && typeof parsed.npsso === 'string' ? parsed.npsso.trim() : '';
    } catch {
      value = '';
    }
  }
  return NPSSO_RE.test(value) ? value : '';
}

async function signIn(npsso, options = {}) {
  if (!NPSSO_RE.test(String(npsso || ''))) return { ok: false, error: 'psn-npsso-invalid' };
  const config = settings(options);
  try {
    const code = await codeFromNpsso(config, npsso);
    if (!code) return { ok: false, error: 'psn-code-refused' };
    const tokens = await requestTokens(config, { code, redirect_uri: REDIRECT_URI, grant_type: 'authorization_code' });
    writeTokens(config, { ...tokens, npsso, ...(await fetchIdentity(config, tokens.access_token)) });
    retryAfter.delete(config.file);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err && String(err.message).startsWith('psn-') ? err.message : 'psn-unreachable' };
  }
}

// Only a session holding its NPSSO can get a refresh token with a new lifetime; without one, an
// early renewal would ask Sony again on every call for the token's last day.
const refreshDue = (tokens, now) => !!tokens.npsso && tokens.refresh_expires_at - REFRESH_DUE_MS <= now;
const canRenew = (tokens, now) => tokens.refresh_expires_at > now || !!tokens.npsso;
const isRefusal = (err) => !!err && err.message === 'psn-token-refused';

const inFlight = new Map();
const retryAfter = new Map();

// New tokens from the refresh token, else from the stored NPSSO; null once Sony refuses both (the
// session is then marked ended on disk). A network failure throws and leaves the file untouched.
async function renew(config, tokens) {
  const fromRefresh = async () => {
    if (tokens.refresh_expires_at <= config.now()) return null;
    try {
      return await requestTokens(config, { refresh_token: tokens.refresh_token, grant_type: 'refresh_token', scope: SCOPE });
    } catch (err) {
      if (!isRefusal(err)) throw err;
      return null;
    }
  };
  // A refused NPSSO is dropped, else a refresh token near its end would ask Sony again on every call.
  let npsso = tokens.npsso;
  const fromNpsso = async () => {
    if (!npsso) return null;
    try {
      const code = await codeFromNpsso(config, npsso);
      if (!code) npsso = undefined;
      return code ? await requestTokens(config, { code, redirect_uri: REDIRECT_URI, grant_type: 'authorization_code' }) : null;
    } catch (err) {
      if (!isRefusal(err)) throw err;
      npsso = undefined;
      return null;
    }
  };
  // Near its end the refresh token is replaced through the NPSSO, which starts a new lifetime.
  const fresh = refreshDue(tokens, config.now()) ? (await fromNpsso()) || (await fromRefresh()) : (await fromRefresh()) || (await fromNpsso());
  // A disconnect, or a new sign-in, while Sony answered wins: the answer is not written back.
  const current = readTokens(config);
  if (current?.refresh_token !== tokens.refresh_token) return current;
  if (!fresh) {
    writeTokens(config, { ...tokens, npsso: undefined, refresh_expires_at: 0 });
    return null;
  }
  const renewed = { ...fresh, npsso, online_id: tokens.online_id, account_id: tokens.account_id };
  writeTokens(config, renewed);
  return renewed;
}

// One renewal at a time per account file, and none during the pause that follows a network failure.
function renewShared(config, tokens) {
  if ((retryAfter.get(config.file) || 0) > config.now()) return Promise.reject(new Error('psn-unreachable'));
  if (inFlight.has(config.file)) return inFlight.get(config.file);
  const job = renew(config, tokens)
    .catch((err) => {
      retryAfter.set(config.file, config.now() + OFFLINE_RETRY_MS);
      throw err;
    })
    .finally(() => inFlight.delete(config.file));
  inFlight.set(config.file, job);
  return job;
}

// A usable access token, renewed first when it has run out or the refresh token is about to; ''
// once the account must sign in again. A due renewal that fails offline keeps a still-valid token.
async function accessToken(options = {}) {
  const config = settings(options);
  const tokens = readTokens(config);
  if (!tokens) return '';
  const now = config.now();
  const accessValid = tokens.expires_at - EXPIRY_MARGIN_MS > now;
  if (accessValid && !refreshDue(tokens, now)) return tokens.access_token;
  if (!canRenew(tokens, now)) return accessValid ? tokens.access_token : '';
  try {
    const renewed = await renewShared(config, tokens);
    return renewed ? renewed.access_token : '';
  } catch (err) {
    if (accessValid) return tokens.access_token;
    throw err;
  }
}

// Sony's number for the account, which never changes, and its online id, for the "Connected: <name>"
// line. Two requests, so both are kept with the tokens; what Sony did not say is left out.
async function fetchIdentity(config, token) {
  const identity = {};
  const get = async (url) => {
    const res = await config.fetchImpl(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(NAME_TIMEOUT_MS) });
    return res.ok ? res.json() : null;
  };
  try {
    const summary = await get(`${TROPHY_API}/users/me/trophySummary`);
    const number = String((summary && summary.accountId) || '');
    if (!ACCOUNT_ID_RE.test(number)) return identity;
    identity.account_id = number;
    const profile = await get(`${PROFILE_API}/${number}/profiles`);
    const onlineId = String((profile && profile.onlineId) || '');
    if (ONLINE_ID_RE.test(onlineId)) identity.online_id = onlineId;
  } catch {
    /* offline: asked again later */
  }
  return identity;
}

async function learnIdentity(config, options) {
  const token = await accessToken(options).catch(() => '');
  const identity = token ? await fetchIdentity(config, token) : {};
  const current = readTokens(config);
  if (!current || (current.account_id && identity.account_id && current.account_id !== identity.account_id)) return {};
  const known = { online_id: current.online_id, account_id: current.account_id, ...identity };
  if (Object.keys(identity).length) writeTokens(config, { ...current, ...known });
  return known;
}

// Who the saved sign-in belongs to, as far as it is known without asking Sony.
function savedIdentity(options = {}) {
  const tokens = readTokens(settings(options));
  return { saved: !!tokens, accountId: tokens?.account_id || '', onlineId: tokens?.online_id || '' };
}

// Sony's number for the account. Without it an import could not tell whose trophies it writes.
async function accountId(options = {}) {
  const id = savedIdentity(options).accountId || (await learnIdentity(settings(options), options)).account_id;
  if (!id) throw new Error((await accessToken(options)) ? 'psn-unreachable' : 'psn-not-connected');
  return id;
}

// Accounts connected before the name was kept are asked once per run, so a failing lookup is not retried on every repaint.
const identityLookedUp = new Set();

async function status(options = {}) {
  const config = settings(options);
  let tokens = readTokens(config);
  let offline = false;
  if (tokens && refreshDue(tokens, config.now()) && canRenew(tokens, config.now())) {
    try {
      tokens = (await renewShared(config, tokens)) || { ...tokens, refresh_expires_at: 0 };
    } catch {
      offline = true; // unreachable: the account stays connected while it still can be renewed
    }
  }
  const connected = !!tokens && (tokens.refresh_expires_at > config.now() || (offline && !!tokens.npsso));
  if (!connected) return { connected };
  let onlineId = tokens.online_id || '';
  if (!(onlineId && tokens.account_id) && !identityLookedUp.has(config.file)) {
    identityLookedUp.add(config.file);
    onlineId = (await learnIdentity(config, options)).online_id || onlineId;
  }
  return onlineId ? { connected, onlineId } : { connected };
}

async function clear(options = {}) {
  const { file } = settings(options);
  retryAfter.delete(file);
  fs.rmSync(file, { force: true });
}

// [{ name, percent }] keyed by trophy id, for one trophy list of the signed-in account.
async function trophyRates({ npCommId, service } = {}, options = {}) {
  if (!NPCOMMID_RE.test(String(npCommId || '')) || !SERVICES.has(service)) return { ok: false, error: 'psn-list-invalid' };
  const config = settings(options);
  let token = '';
  try {
    token = await accessToken(options);
  } catch {
    return { ok: false, error: 'psn-unreachable' };
  }
  if (!token) return { ok: false, error: 'psn-not-connected' };
  try {
    const res = await config.fetchImpl(`${TROPHY_API}/users/me/npCommunicationIds/${npCommId}/trophyGroups/all/trophies?npServiceName=${service}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 404) return { ok: false, error: 'psn-not-on-account' };
    if (!res.ok) return { ok: false, error: `psn-http-${res.status}` };
    const body = await res.json();
    const entries = (Array.isArray(body && body.trophies) ? body.trophies : [])
      .map((trophy) => ({ name: String(trophy.trophyId), percent: Number.parseFloat(trophy.trophyEarnedRate) }))
      .filter((entry) => /^\d+$/.test(entry.name) && Number.isFinite(entry.percent) && entry.percent >= 0 && entry.percent <= 100);
    return { ok: true, entries };
  } catch {
    return { ok: false, error: 'psn-unreachable' };
  }
}

module.exports = { SIGN_IN_URL, SSOCOOKIE_URL, authFile, npssoFromCookies, npssoFromInput, signIn, accessToken, accountId, savedIdentity, status, clear, trophyRates };
