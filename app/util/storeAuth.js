'use strict';

/*
  What the store accounts share: a sign-in kept in one encrypted file of cfg (util/aes.js, the
  installation key), and the checks on what a store's page hands over. Nothing here touches Electron.
*/

const fs = require('fs');
const path = require('path');
const { writeFileAtomicSync } = require('./replaceFile.js');
const { STORE_ACCOUNTS } = require('./storeAccounts.js');

const MAX_NAME = 64;
const MAX_COOKIES = 100;
const MAX_COOKIE_VALUE = 8192;

/*
  The saved sign-in of one store, in the file util/storeAccounts.js names. `isValid(state)` says a file still holds one. With `unsealedError`,
  nothing the installation key did not seal is written: the legacy format's key is public, and a session
  readable by anybody holding the file is worse than signing in again (no keyring on Linux).
*/
function authStore({ id, isValid, unsealedError = '' }) {
  const { file: relative } = STORE_ACCOUNTS.find((account) => account.id === id);
  const authFile = (userDataDir) => path.join(userDataDir, ...relative.split('/'));
  const settings = (options = {}) => ({
    file: authFile(options.userDataDir || require('./userDataPath.js').userDataDir()),
    cipher: options.cipher || require('./aes.js'),
  });

  function readState(options) {
    const { file, cipher } = settings(options);
    try {
      const state = JSON.parse(cipher.decrypt(fs.readFileSync(file, 'utf8')));
      return state && isValid(state) ? state : null;
    } catch {
      return null;
    }
  }

  function writeState(options, state) {
    const { file, cipher } = settings(options);
    const sealed = cipher.encrypt(JSON.stringify(state));
    if (unsealedError && !String(sealed).startsWith('v2:')) throw Object.assign(new Error(unsealedError), { code: unsealedError });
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

  return { authFile, readState, writeState, clear, status };
}

const cleanName = (value) =>
  Array.from(String(value || ''))
    .filter((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127)
    .join('')
    .trim()
    .slice(0, MAX_NAME);

const bareDomain = (domain) => String(domain || '').replace(/^\./, '').toLowerCase();

/*
  The cookies worth keeping, from an Electron cookie list: those of `owner` and its subdomains, with only
  the fields needed to put them back. Anything else the sign-in pages set (analytics, captcha) is dropped.
*/
function cookiesOfDomain(cookies, owner) {
  const isOwn = (domain) => domain === owner || domain.endsWith(`.${owner}`);
  return (Array.isArray(cookies) ? cookies : [])
    .filter((c) => c && typeof c.name === 'string' && c.name && typeof c.value === 'string' && c.value.length <= MAX_COOKIE_VALUE && isOwn(bareDomain(c.domain)))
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

module.exports = { authStore, bareDomain, cleanName, cookiesOfDomain };
