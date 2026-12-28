'use strict';

// Epic OAuth for "Connect Epic": public launcher client id, authorization-code grant, refresh-token
// loop, tokens stored AES-256-GCM encrypted. Uses the runtime's global fetch (no axios dependency).

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { writeFileAtomicSync } = require('./replaceFile.js');
const crypto = require('crypto');

const EPIC_ACCOUNT_AUTH_BASE = 'https://account-public-service-prod03.ol.epicgames.com/account/api';
const EPIC_AUTHORIZATION_URL = 'https://www.epicgames.com/id/authorize';
const EPIC_LOGIN_URL = 'https://www.epicgames.com/id/login';
const EPIC_AUTH_REDIRECT_URL = 'https://www.epicgames.com/id/api/redirect';
const DEFAULT_EPIC_REDIRECT_URI = 'https://www.epicgames.com/id/api/redirect';
const DEFAULT_EPIC_TOKEN_SECRET = 'epic_default_passphrase';
// Public EpicGamesLauncher OAuth client (identical to what the desktop launcher presents).
const EPIC_CLIENT_ID = '34a02cf8f4414e29b15921876da36f9a';
const EPIC_BASIC_TOKEN = 'MzRhMDJjZjhmNDQxNGUyOWIxNTkyMTg3NmRhMzZmOWE6ZGFhZmJjY2M3Mzc3NDUwMzlkZmZlNTNkOTRmYzc2Y2Y=';

function firstNonEmpty(...values) {
  for (const value of values) {
    const text = String(value || '').trim();
    if (text) return text;
  }
  return '';
}

function resolveEpicTokensFile(userDataDir = '', explicitPath = '') {
  const fromFlag = String(explicitPath || '').trim();
  if (fromFlag) return path.resolve(fromFlag);
  const base = String(userDataDir || '').trim();
  if (base) return path.join(path.resolve(base), 'epic_tokens.enc');
  return path.join(process.cwd(), 'epic_tokens.enc');
}

function normalizeEpicAccountId(value) {
  const raw = String(value || '').trim();
  return /^[0-9a-f-]{16,64}$/i.test(raw) ? raw : '';
}

function normalizeTokenLifetimes(token = {}) {
  const out = { ...token };
  out.expires_at = Date.now() + Math.max(0, (Number(out.expires_in) || 3600) - 60) * 1000;
  return out;
}

function encryptTokens(payload, tokenSecret) {
  const secret = String(tokenSecret || DEFAULT_EPIC_TOKEN_SECRET);
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(secret, salt, 32);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const raw = Buffer.from(JSON.stringify(payload || {}), 'utf8');
  const encrypted = Buffer.concat([cipher.update(raw), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.from(
    JSON.stringify({
      v: 1,
      s: salt.toString('base64'),
      i: iv.toString('base64'),
      t: tag.toString('base64'),
      c: encrypted.toString('base64'),
    }),
    'utf8'
  );
}

function decryptTokensWith(payload, secret) {
  const key = crypto.scryptSync(secret, Buffer.from(payload.s, 'base64'), 32);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(payload.i, 'base64'));
  decipher.setAuthTag(Buffer.from(payload.t, 'base64'));
  const decoded = Buffer.concat([decipher.update(Buffer.from(payload.c, 'base64')), decipher.final()]);
  return JSON.parse(decoded.toString('utf8'));
}

function decryptTokens(buffer, tokenSecret) {
  if (!buffer) return null;
  const secret = String(tokenSecret || DEFAULT_EPIC_TOKEN_SECRET);
  const payload = JSON.parse(Buffer.isBuffer(buffer) ? buffer.toString('utf8') : String(buffer));
  try {
    return decryptTokensWith(payload, secret);
  } catch (err) {
    // Tokens written before the installation key existed are encrypted under the constant below.
    // Read them once with it so the move to a per-machine key does not disconnect the account; the
    // next refresh writes them back under the real secret.
    if (secret === DEFAULT_EPIC_TOKEN_SECRET) throw err;
    return decryptTokensWith(payload, DEFAULT_EPIC_TOKEN_SECRET);
  }
}

function getEpicAuthConfig(options = {}) {
  const optionBasicToken = firstNonEmpty(options?.basicToken).replace(/^Basic\s+/i, '');
  const envClientId = firstNonEmpty(process.env.EPIC_CLIENT_ID);
  const envBasicToken = firstNonEmpty(process.env.EPIC_BASIC_TOKEN).replace(/^Basic\s+/i, '');
  const allowFallback = options?.allowFallback !== false && String(process.env.EPIC_DISABLE_OAUTH || '').trim() !== '1';
  const clientId = firstNonEmpty(options?.clientId, envClientId, allowFallback ? EPIC_CLIENT_ID : '');
  const basicToken = firstNonEmpty(optionBasicToken, envBasicToken, allowFallback ? EPIC_BASIC_TOKEN : '');
  const redirectUri = firstNonEmpty(options?.redirectUri, process.env.EPIC_REDIRECT_URI, DEFAULT_EPIC_REDIRECT_URI);
  const usingFallback = basicToken === EPIC_BASIC_TOKEN && !optionBasicToken && !envBasicToken;
  const source = optionBasicToken ? 'options' : envClientId || envBasicToken ? 'env' : usingFallback ? 'epic' : '';
  return {
    clientId,
    basicToken,
    redirectUri,
    tokenType: firstNonEmpty(options?.tokenType, process.env.EPIC_TOKEN_TYPE, usingFallback ? 'eg1' : ''),
    configured: !!clientId && !!basicToken,
    source,
  };
}

// The URL to open in a BrowserWindow so the user can sign in; the login page redirects to
// EPIC_AUTH_REDIRECT_URL which returns { authorizationCode }.
function buildEpicLoginUrl(options = {}) {
  const cfg = getEpicAuthConfig(options);
  if (!cfg.clientId) throw new Error('epic-auth-client-missing');
  if (cfg.source === 'epic' && !options?.forceAuthorizeEndpoint) {
    const login = new URL(EPIC_LOGIN_URL);
    login.searchParams.set('responseType', 'code');
    return login.toString();
  }
  const url = new URL(EPIC_AUTHORIZATION_URL);
  url.searchParams.set('client_id', cfg.clientId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', cfg.redirectUri);
  if (options?.state) url.searchParams.set('state', String(options.state));
  return url.toString();
}

// The redirect endpoint that yields the { authorizationCode } JSON once the user is signed in.
function buildEpicAuthCodeUrl(options = {}) {
  const cfg = getEpicAuthConfig(options);
  if (!cfg.clientId) throw new Error('epic-auth-client-missing');
  const url = new URL(EPIC_AUTH_REDIRECT_URL);
  url.searchParams.set('clientId', cfg.clientId);
  url.searchParams.set('responseType', 'code');
  return url.toString();
}

async function loadEpicTokensEncrypted(filePath, tokenSecret) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return null;
    return decryptTokens(await fsp.readFile(filePath), tokenSecret);
  } catch {
    return null;
  }
}

async function saveEpicTokensEncrypted(filePath, token, tokenSecret) {
  if (!filePath || !token) return;
  // Atomic: tokens torn by a crash fail to decrypt and silently sign the user out.
  writeFileAtomicSync(filePath, encryptTokens(normalizeTokenLifetimes(token), tokenSecret));
}

async function clearEpicTokens(options = {}) {
  const filePath = resolveEpicTokensFile(options?.userDataDir, options?.tokensFile);
  try {
    if (filePath && fs.existsSync(filePath)) await fsp.unlink(filePath);
  } catch {}
}

// The account has to be connected again: Epic itself is not at fault, so it is not taken for down.
function signedOut(message) {
  return Object.assign(new Error(message), { signedOut: true });
}

async function requestEpicToken(grant, options = {}) {
  const cfg = getEpicAuthConfig(options);
  if (!cfg.configured) throw new Error('epic-auth-client-missing');
  const bodyParams = { ...grant };
  if (bodyParams.grant_type === 'authorization_code' && (cfg.source !== 'epic' || options?.forceRedirectUri === true)) {
    bodyParams.redirect_uri = cfg.redirectUri;
  }
  if (cfg.tokenType && !bodyParams.token_type) bodyParams.token_type = cfg.tokenType;
  const basicToken = cfg.basicToken;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Number(options?.timeoutMs) > 0 ? Number(options.timeoutMs) : 15000);
  let res;
  let data;
  try {
    res = await fetch(`${EPIC_ACCOUNT_AUTH_BASE}/oauth/token`, {
      method: 'POST',
      headers: { Authorization: `basic ${basicToken}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(bodyParams).toString(),
      signal: controller.signal,
    });
    // Read inside the timeout too: a server that sends headers and then stalls must not hang forever.
    data = await res.json().catch(() => ({}));
  } finally {
    clearTimeout(timer);
  }
  if (res.status >= 400) {
    const details = data?.errorMessage || data?.error_description || data?.error || data?.message || '';
    const message = details ? `Epic token ${res.status}: ${details}` : `Epic token ${res.status}`;
    throw [400, 401, 403].includes(res.status) ? signedOut(message) : new Error(message);
  }
  return normalizeTokenLifetimes(data || {});
}

// Exchange the authorization code captured from the redirect page for a token set and persist it.
async function authenticateEpicWithCode(code, options = {}) {
  const authCode = String(code || '').trim();
  if (!authCode) throw new Error('epic-auth-code-missing');
  const token = await requestEpicToken({ grant_type: 'authorization_code', code: authCode }, options);
  const filePath = resolveEpicTokensFile(options?.userDataDir, options?.tokensFile);
  const tokenSecret = String(options?.tokenSecret || process.env.EPIC_TOKEN_SECRET || DEFAULT_EPIC_TOKEN_SECRET);
  await saveEpicTokensEncrypted(filePath, token, tokenSecret);
  return token;
}

// Return a valid access token, refreshing (and re-persisting) it when expired. Throws when no
// stored token exists - callers treat that as "not connected".
async function ensureEpicAccessToken(options = {}) {
  const filePath = resolveEpicTokensFile(options?.userDataDir, options?.tokensFile);
  const tokenSecret = String(options?.tokenSecret || process.env.EPIC_TOKEN_SECRET || DEFAULT_EPIC_TOKEN_SECRET);
  const token = await loadEpicTokensEncrypted(filePath, tokenSecret);
  if (!token) throw signedOut('epic-token-missing');
  if (options?.forceRefresh !== true && token?.access_token && token?.expires_at && Date.now() < token.expires_at) {
    return token;
  }
  if (!token?.refresh_token) throw signedOut('epic-refresh-token-missing');
  const refreshed = await requestEpicToken({ grant_type: 'refresh_token', refresh_token: token.refresh_token }, options);
  if (!refreshed.account_id && token.account_id) refreshed.account_id = token.account_id;
  if (!refreshed.displayName && token.displayName) refreshed.displayName = token.displayName;
  // A sign-out, or another account, while the refresh ran: what it got is not written back.
  const stored = await loadEpicTokensEncrypted(filePath, tokenSecret);
  if (!fs.existsSync(filePath) || (stored?.account_id && token.account_id && stored.account_id !== token.account_id)) throw signedOut('epic-token-missing');
  await saveEpicTokensEncrypted(filePath, refreshed, tokenSecret);
  return refreshed;
}

async function getEpicAuthStatus(options = {}) {
  const filePath = resolveEpicTokensFile(options?.userDataDir, options?.tokensFile);
  const tokenSecret = String(options?.tokenSecret || process.env.EPIC_TOKEN_SECRET || DEFAULT_EPIC_TOKEN_SECRET);
  const token = await loadEpicTokensEncrypted(filePath, tokenSecret);
  const cfg = getEpicAuthConfig(options);
  const accountId = normalizeEpicAccountId(token?.account_id);
  return {
    configured: cfg.configured,
    connected: !!token?.access_token && !!accountId,
    accountId,
    displayName: String(token?.displayName || token?.display_name || '').trim(),
    expiresAt: Number(token?.expires_at || 0) || 0,
    needsRefresh: !!token?.refresh_token && Date.now() >= Number(token?.expires_at || 0),
    tokensFile: filePath,
  };
}

module.exports = {
  encryptTokens,
  decryptTokens,
  getEpicAuthConfig,
  buildEpicLoginUrl,
  buildEpicAuthCodeUrl,
  normalizeEpicAccountId,
  saveEpicTokensEncrypted,
  clearEpicTokens,
  authenticateEpicWithCode,
  ensureEpicAccessToken,
  getEpicAuthStatus,
};
