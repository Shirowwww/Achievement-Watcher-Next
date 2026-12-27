'use strict';

/*
  Optional Steam web session. AW never opens the login page on its own and never reads the
  installed Steam client's session: it has its own Electron partition, whose cookies sign the
  store's /um/ calls. The file kept beside it, encrypted as in epicAuth.js, only holds who is
  signed in and the refresh token that reopens the session.
*/

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { writeFileAtomicSync } = require('./replaceFile.js');
const { isSteamId64 } = require('./steamId64.js');
const crypto = require('node:crypto');

const DEFAULT_TOKEN_SECRET = 'steam_default_passphrase';
const STEAM_LOGIN_URL = 'https://store.steampowered.com/login/';
const STEAM_SESSION_PARTITION = 'persist:aw-steam';
const STEAM_LOGIN_COOKIE = 'steamLoginSecure';
const STEAM_REFRESH_COOKIE = 'steamRefresh_steam';
const STEAM_LOGIN_DOMAIN = 'https://login.steampowered.com';
const STEAM_SITE_CALL_TIMEOUT_MS = 15 * 1000;
const STEAM_FINALIZE_URL = 'https://login.steampowered.com/jwt/finalizelogin';
const STEAM_FINALIZE_REDIR = 'https://steamcommunity.com/login/home/?goto=';
const STEAM_AJAX_REFRESH_URL = 'https://login.steampowered.com/jwt/ajaxrefresh';
const STEAM_STORE_ORIGIN = 'https://store.steampowered.com';
// finalizelogin is only ever called by steamcommunity.com pages, and steam-session sends the same.
const STEAM_FINALIZE_HEADERS = { origin: 'https://steamcommunity.com', referer: 'https://steamcommunity.com/' };

function resolveSteamSessionFile(userDataDir = '', explicitPath = '') {
  const fromFlag = String(explicitPath || '').trim();
  if (fromFlag) return path.resolve(fromFlag);
  const base = String(userDataDir || '').trim();
  if (base) return path.join(path.resolve(base), 'steam_session.enc');
  return path.join(process.cwd(), 'steam_session.enc');
}

// The cookie value is "<steamid64>||<secret>", sometimes percent-encoded.
function steamIdFromLoginCookie(value) {
  const raw = decodeURIComponent(String(value || ''));
  const id = raw.slice(0, 17);
  return isSteamId64(id) ? id : '';
}

// Expiry in milliseconds, read from the payload. The signature is never verified: this token
// comes from Steam via a session we just opened, it isn't external input.
function parseJwtExpiry(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length < 2) return 0;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    const exp = Number(payload && payload.exp);
    return Number.isFinite(exp) && exp > 0 ? exp * 1000 : 0;
  } catch {
    return 0;
  }
}

function encryptSession(payload, tokenSecret) {
  const secret = String(tokenSecret || DEFAULT_TOKEN_SECRET);
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(secret, salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const raw = Buffer.from(JSON.stringify(payload || {}), 'utf8');
  const encrypted = Buffer.concat([cipher.update(raw), cipher.final()]);
  return Buffer.from(
    JSON.stringify({
      v: 1,
      salt: salt.toString('base64'),
      iv: iv.toString('base64'),
      tag: cipher.getAuthTag().toString('base64'),
      data: encrypted.toString('base64'),
    }),
    'utf8'
  ).toString('base64');
}

function decryptWith(envelope, secret) {
  const key = crypto.scryptSync(secret, Buffer.from(envelope.salt, 'base64'), 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
  const raw = Buffer.concat([decipher.update(Buffer.from(envelope.data, 'base64')), decipher.final()]);
  return JSON.parse(raw.toString('utf8'));
}

function decryptSession(blob, tokenSecret) {
  const secret = String(tokenSecret || DEFAULT_TOKEN_SECRET);
  const envelope = JSON.parse(Buffer.from(String(blob || ''), 'base64').toString('utf8'));
  try {
    return decryptWith(envelope, secret);
  } catch (err) {
    // A session written before the installation key existed is still encrypted under the constant
    // below. Read it once with that, so moving to a per-machine key does not sign the user out;
    // the next save rewrites it under the real secret. GCM authenticates, so a wrong key throws
    // rather than returning something plausible.
    if (secret === DEFAULT_TOKEN_SECRET) throw err;
    return decryptWith(envelope, DEFAULT_TOKEN_SECRET);
  }
}

async function saveSessionEncrypted(sessionFile, payload, tokenSecret) {
  // Atomic: a session torn by a crash fails to decrypt and silently signs the user out.
  writeFileAtomicSync(sessionFile, encryptSession(payload, tokenSecret));
}

async function loadSession({ sessionFile, tokenSecret } = {}) {
  try {
    if (!sessionFile || !fs.existsSync(sessionFile)) return null;
    return decryptSession(await fsp.readFile(sessionFile, 'utf8'), tokenSecret);
  } catch {
    // Corrupted file or changed secret: behave as if there's no session, never return
    // questionable data.
    return null;
  }
}

// A sign-in saved before 2026-12-02 names its account by a webapi_token; one saved since, by its steamid.
const isSignedIn = (stored) => !!(stored && (String(stored.steamid || '').trim() || stored.webapi_token));

// Whether the sign-in read before a request is still the saved one: not disconnected, not replaced.
async function stillSignedIn({ sessionFile, tokenSecret }, stored) {
  const current = await loadSession({ sessionFile, tokenSecret });
  return isSignedIn(current) && (!current.steamid || !stored.steamid || String(current.steamid) === String(stored.steamid));
}

async function updateSession({ sessionFile, tokenSecret }, stored, changes) {
  if (!(await stillSignedIn({ sessionFile, tokenSecret }, stored))) return false;
  await saveSessionEncrypted(sessionFile, { ...stored, ...changes }, tokenSecret);
  return true;
}

/*
  Connected while a sign-in is saved. Needs a new sign-in only once Steam refused the session and
  every renewal (runSignedIn) failed: the sign-in cookie dies after a day, but the refresh token
  that reopens it lasts months, so an old cookie alone says nothing.
*/
async function getSteamAuthStatus({ sessionFile, tokenSecret } = {}) {
  const session = await loadSession({ sessionFile, tokenSecret });
  if (!isSignedIn(session)) {
    return { connected: false, steamid: '', persona: '', expiresAt: 0, needsReconnect: false };
  }
  return {
    connected: true,
    steamid: String(session.steamid || ''),
    persona: String(session.persona || ''),
    expiresAt: Number(session.expiresAt) || 0,
    needsReconnect: session.signedOut === true,
  };
}

/*
  Put back a steamid the session file is missing, from the sign-in cookie that carries it. Returns
  the id in use, or '' when the cookie is gone too - which is a real disconnection, not this.
*/
async function recoverSteamId({ sessionFile, tokenSecret, session } = {}) {
  const stored = await loadSession({ sessionFile, tokenSecret });
  if (!isSignedIn(stored)) return '';
  const known = String(stored.steamid || '').trim();
  if (known) return known;
  if (!session || !session.cookies || typeof session.cookies.get !== 'function') return '';

  try {
    const cookies = await session.cookies.get({ name: STEAM_LOGIN_COOKIE });
    const steamid = steamIdFromLoginCookie(cookies && cookies[0] && cookies[0].value);
    if (!steamid) return '';
    return (await updateSession({ sessionFile, tokenSecret }, stored, { steamid })) ? steamid : '';
  } catch {
    return '';
  }
}

/*
  Fill in a persona the sign-in never managed to read, and write it back so the next start does not
  ask again. Returns the name in use, so a caller can answer with it straight away. Never throws and
  never touches the session: a cosmetic label is not worth risking it over.
*/
async function refreshPersona({ sessionFile, tokenSecret, session = null, fetchImpl = globalThis.fetch } = {}) {
  const stored = await loadSession({ sessionFile, tokenSecret });
  if (!isSignedIn(stored) || !stored.steamid) return '';
  if (String(stored.persona || '').trim()) return String(stored.persona).trim();

  const persona = await fetchPersona(stored.webapi_token, stored.steamid, { fetchImpl, session });
  if (!persona) return '';
  try {
    await updateSession({ sessionFile, tokenSecret }, stored, { persona });
  } catch {
    // The name is worth showing even when it could not be written back.
  }
  return persona;
}

async function clearSteamSession({ sessionFile } = {}) {
  try {
    if (sessionFile) await fsp.rm(sessionFile, { force: true });
  } catch {
    /* nothing to clear */
  }
}

/*
  One Steam service call, made the way the store makes it for itself since 2026-12-02, when Steam
  stopped handing web pages a Web API token (pointssummary/ajaxgetasyncconfig now answers a page):
  GET store.steampowered.com/um/<Service>/<Method>/ with the request in protobuf, signed in by the
  partition's cookies. Steam reports the outcome in x-eresult, 1 being success; a session it no
  longer trusts answers 200 with another eresult and no body. `session` is an Electron Session.
*/
const BROWSER_PLATFORM = { win32: 'Windows NT 10.0; Win64; x64', darwin: 'Macintosh; Intel Mac OS X 10_15_7' };

// A plain Chrome user agent: Electron's own names Electron and the app, which a store page never does.
function browserUserAgent() {
  const chrome = process.versions.chrome || '140.0.0.0';
  return `Mozilla/5.0 (${BROWSER_PLATFORM[process.platform] || 'X11; Linux x86_64'}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chrome} Safari/537.36`;
}

async function siteCall(session, method, request) {
  if (!session || typeof session.fetch !== 'function') throw new Error('steam-site-no-session');
  const query = encodeURIComponent(Buffer.from(request || []).toString('base64'));
  // A bare main-process call goes out as "Sec-Fetch-Site: none"; signed in, Steam answered it 403
  // (Zed, 02/12/2026). With the store as origin it leaves as the store page's own same-origin call.
  const response = await session.fetch(`${STEAM_STORE_ORIGIN}/um/${method}/?input_protobuf_encoded=${query}`, {
    method: 'GET',
    headers: { origin: STEAM_STORE_ORIGIN, referer: `${STEAM_STORE_ORIGIN}/`, 'user-agent': browserUserAgent() },
    signal: AbortSignal.timeout(STEAM_SITE_CALL_TIMEOUT_MS),
  });
  if (!response || !response.ok) throw new Error(`steam-site-http-${response ? response.status : 'no-response'}`);
  const eresult = Number((response.headers && response.headers.get('x-eresult')) || 0);
  if (eresult !== 1) throw new Error(`steam-site-eresult-${eresult || 'none'}`);
  return new Uint8Array(await response.arrayBuffer());
}

/*
  Steam issues the refresh cookie in the same "<steamid64>||<jwt>" shape as the login cookie. It is
  the only long-lived part of a web session: the login cookie dies after a day, this one lasts
  months, which is why the Steam website itself never asks for a password every morning.
*/
function refreshSessionFromCookie(value) {
  const raw = decodeURIComponent(String(value || ''));
  const parts = raw.split('||');
  return { refreshToken: parts.length > 1 ? parts[1].trim() : '', steamid: steamIdFromLoginCookie(value) };
}

// The refresh cookie is HttpOnly, which only hides it from page scripts: the main-process cookie
// store hands it over. `session` is an Electron Session.
async function readRefreshSession(session) {
  try {
    if (!session || !session.cookies || typeof session.cookies.get !== 'function') return { refreshToken: '', steamid: '' };
    const cookies = await session.cookies.get({ url: STEAM_LOGIN_DOMAIN, name: STEAM_REFRESH_COOKIE });
    return refreshSessionFromCookie(cookies && cookies[0] && cookies[0].value);
  } catch {
    return { refreshToken: '', steamid: '' };
  }
}

/*
  Steam's sign-in endpoints only read multipart forms, and Electron's fetch does not serialize a
  FormData body, so the parts are written out by hand. The values here are hex nonces and steamids,
  never free text, so no part ever has to be escaped.
*/
function multipartForm(fields) {
  const boundary = `----AchievementWatcher${crypto.randomBytes(16).toString('hex')}`;
  const parts = Object.entries(fields)
    .map(([name, value]) => `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${String(value)}\r\n`)
    .join('');
  return { body: `${parts}--${boundary}--\r\n`, contentType: `multipart/form-data; boundary=${boundary}` };
}

function postForm(session, url, fields, headers = {}) {
  const { body, contentType } = multipartForm(fields);
  return session.fetch(url, {
    method: 'POST',
    headers: { ...headers, 'content-type': contentType },
    body,
    credentials: 'include',
    signal: AbortSignal.timeout(STEAM_SITE_CALL_TIMEOUT_MS),
  });
}

function postUrlEncoded(session, url, fields) {
  return session.fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      origin: STEAM_STORE_ORIGIN,
      referer: `${STEAM_STORE_ORIGIN}/`,
    },
    body: new URLSearchParams(fields).toString(),
    credentials: 'include',
    signal: AbortSignal.timeout(STEAM_SITE_CALL_TIMEOUT_MS),
  });
}

/*
  What every Steam store page does for itself (shared/javascript/auth_refresh.js): ajaxrefresh reads
  the HttpOnly refresh cookie on login.steampowered.com and answers with a one-time grant, and posting
  that grant to login_url puts a new sign-in cookie in the jar (and returned a webapi token too,
  until 2026-12-02: '' now). Nothing is read out of the jar, so it keeps working whatever shape
  Valve gives the refresh token.
*/
async function refreshViaSite(session, priorToken = '') {
  if (!session || typeof session.fetch !== 'function') throw new Error('steam-ajaxrefresh-no-session');
  const response = await postUrlEncoded(session, STEAM_AJAX_REFRESH_URL, { redir: `${STEAM_STORE_ORIGIN}/` });
  if (!response || !response.ok) throw new Error(`steam-ajaxrefresh-http-${response ? response.status : 'no-response'}`);
  const grant = await response.json();
  if (!grant || !grant.success) throw new Error(`steam-ajaxrefresh-eresult-${(grant && grant.error) || 'none'}`);
  const loginUrl = String(grant.login_url || '');
  // The grant names where to spend it; anything off Steam is not followed.
  if (!/^https:\/\/([a-z0-9-]+\.)*(steampowered|steamcommunity)\.com\//i.test(loginUrl)) throw new Error('steam-ajaxrefresh-bad-login-url');

  const fields = {};
  for (const [key, value] of Object.entries(grant)) {
    if (value !== null && typeof value !== 'object') fields[key] = String(value);
  }
  if (priorToken) fields.prior = String(priorToken);
  const settoken = await postUrlEncoded(session, loginUrl, fields);
  if (!settoken || !settoken.ok) throw new Error(`steam-settoken-http-${settoken ? settoken.status : 'no-response'}`);
  const result = await settoken.json();
  if (!result || Number(result.result) !== 1) throw new Error(`steam-settoken-eresult-${(result && result.result) || 'none'}`);
  return String(result.token || '').trim();
}

/*
  Reopens the web session from the refresh token, exactly as the Steam website does for itself:
  finalizelogin trades the refresh token for one short-lived grant per Steam domain, then each
  settoken call puts a fresh sign-in cookie back in our partition. This is the only renewal path
  that works for a session opened in a browser window; GenerateAccessTokenForApp below has been
  answering AccessDenied to browser tokens since 2025, which is why the account looked expired
  every single day even though Steam still trusted it for months.
*/
async function refreshWebSession(session, refreshToken, steamid) {
  if (!session || typeof session.fetch !== 'function') throw new Error('steam-finalize-no-session');
  const nonce = String(refreshToken || '').trim();
  if (!nonce) throw new Error('steam-finalize-no-refresh-token');

  const response = await postForm(
    session,
    STEAM_FINALIZE_URL,
    { nonce, sessionid: crypto.randomBytes(12).toString('hex'), redir: STEAM_FINALIZE_REDIR },
    STEAM_FINALIZE_HEADERS
  );
  if (!response || !response.ok) throw new Error(`steam-finalize-http-${response ? response.status : 'no-response'}`);
  const payload = await response.json();
  // Steam reports a refused refresh token as an eresult in the body, with a 200 status.
  if (payload && payload.error) throw new Error(`steam-finalize-eresult-${payload.error}`);
  const transfers = Array.isArray(payload && payload.transfer_info) ? payload.transfer_info : [];
  if (!transfers.length) throw new Error('steam-finalize-no-transfer');

  const id = String((payload && payload.steamID) || steamid || '');
  let accepted = 0;
  for (const transfer of transfers) {
    const url = String((transfer && transfer.url) || '');
    if (!url) continue;
    try {
      const result = await postForm(session, url, { steamID: id, ...transfer.params });
      // settoken answers 200 with an eresult, so a refused transfer looks fine on the status alone.
      const body = result && result.ok ? await result.json().catch(() => ({})) : null;
      if (body && (body.result === undefined || Number(body.result) === 1)) accepted += 1;
    } catch {
      // help.steampowered.com being unreachable does not make the store session any less valid.
    }
  }
  // Not one domain took the cookie: nothing was signed back in, so say so rather than let the
  // caller read a token that cannot exist yet.
  if (!accepted) throw new Error('steam-finalize-no-cookie');
  return id;
}

// Steam answered and refused the session, as opposed to not answering at all (offline, timed out).
const sessionRefused = (err) => /^steam-site-(eresult-|http-40[13]$)/.test(String((err && err.message) || err));

/*
  Runs `run` (store calls made with the session) and, when Steam refuses the session, reopens it
  and tries again: first the refresh every Steam page runs for itself, then the stored refresh
  token through finalizelogin, which outlives the sign-in cookie by months. Never triggers any UI:
  resolves to run's result, or null. Only a refusal that no renewal could get past marks the
  account as needing a new sign-in; an outage marks nothing. `onFailure` receives the reason each
  step gave up: error codes, never a token.
*/
async function runSignedIn({ sessionFile, tokenSecret, session, run, onFailure = null } = {}) {
  const reasons = [];
  const note = (err) => reasons.push(String((err && err.message) || err));
  const giveUp = () => {
    if (typeof onFailure === 'function') onFailure(reasons);
    return null;
  };
  const stored = await loadSession({ sessionFile, tokenSecret });
  if (!isSignedIn(stored)) return null;
  const save = (extra) => updateSession({ sessionFile, tokenSecret }, stored, extra);
  // Steam took the session: whatever renewal got it there is what the next one starts from.
  const attempt = async (extra = {}) => {
    const result = await run();
    if (!(await stillSignedIn({ sessionFile, tokenSecret }, stored))) return null;
    if (stored.signedOut || Object.keys(extra).length > 0) await save({ ...extra, signedOut: false });
    return result;
  };

  try {
    return await attempt();
  } catch (err) {
    note(err);
    if (!sessionRefused(err)) return giveUp();
  }

  try {
    await refreshViaSite(session);
    const renewed = await readRefreshSession(session);
    return await attempt(renewed.refreshToken ? { refresh_token: renewed.refreshToken } : {});
  } catch (err) {
    note(err);
  }

  // A sign-in saved before AW kept refresh tokens has none stored; the cookie jar usually holds one.
  const fromCookie = await readRefreshSession(session);
  const refreshToken = String(stored.refresh_token || '') || fromCookie.refreshToken;
  const steamid = String(stored.steamid || '') || fromCookie.steamid;
  if (refreshToken) {
    try {
      const id = await refreshWebSession(session, refreshToken, steamid);
      // Signing back in retires the old refresh token, so what is stored is what the jar now holds.
      const renewed = await readRefreshSession(session);
      return await attempt({ refresh_token: renewed.refreshToken || refreshToken, steamid: steamid || id });
    } catch (err) {
      note(err);
    }
  } else {
    note('steam-renew-no-refresh-token');
  }

  try {
    await save({ signedOut: true });
  } catch {
    // Unsaved, the next refusal says the same thing again.
  }
  return giveUp();
}

// The persona name as rendered by the profile page: <steamID>Name</steamID>, sometimes in CDATA.
function personaFromProfileXml(xml) {
  const match = String(xml || '').match(/<steamID>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/steamID>/i);
  return match ? match[1].trim() : '';
}

async function personaFromWebApi(token, steamid, fetchImpl) {
  try {
    const url = `https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?access_token=${encodeURIComponent(
      token
    )}&steamids=${encodeURIComponent(steamid)}`;
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(STEAM_SITE_CALL_TIMEOUT_MS) });
    if (!response || !response.ok) return '';
    const body = await response.json();
    const player = body && body.response && body.response.players && body.response.players[0];
    return String((player && player.personaname) || '').trim();
  } catch {
    return '';
  }
}

// The profile rendered by the logged-in session. Unlike the public API, it responds even for a
// private profile, since it's our own we're requesting.
async function personaFromCommunity(steamid, session) {
  try {
    if (!session || typeof session.fetch !== 'function') return '';
    const response = await session.fetch(`https://steamcommunity.com/profiles/${encodeURIComponent(steamid)}/?xml=1`, {
      signal: AbortSignal.timeout(STEAM_SITE_CALL_TIMEOUT_MS),
    });
    if (!response || !response.ok) return '';
    return personaFromProfileXml(await response.text());
  } catch {
    return '';
  }
}

/*
  The persona name is purely cosmetic: its absence blocks nothing, the UI falls back to the
  steamid, which is just a string of digits and means nothing to anyone. The public API doesn't
  always respond to a webapi_token, hence the fallback to the profile read by the session itself.
*/
async function fetchPersona(token, steamid, { fetchImpl = globalThis.fetch, session = null } = {}) {
  // A sign-in since 2026-12-02 has no token to show the public API, only its own profile page.
  const fromApi = token ? await personaFromWebApi(token, steamid, fetchImpl) : '';
  return fromApi || (await personaFromCommunity(steamid, session));
}

module.exports = {
  DEFAULT_TOKEN_SECRET,
  STEAM_LOGIN_URL,
  STEAM_SESSION_PARTITION,
  STEAM_LOGIN_COOKIE,
  STEAM_REFRESH_COOKIE,
  STEAM_FINALIZE_URL,
  STEAM_AJAX_REFRESH_URL,
  resolveSteamSessionFile,
  steamIdFromLoginCookie,
  parseJwtExpiry,
  encryptSession,
  decryptSession,
  saveSessionEncrypted,
  loadSession,
  getSteamAuthStatus,
  clearSteamSession,
  siteCall,
  runSignedIn,
  refreshSessionFromCookie,
  readRefreshSession,
  refreshWebSession,
  refreshViaSite,
  fetchPersona,
  refreshPersona,
  recoverSteamId,
  personaFromProfileXml,
};
