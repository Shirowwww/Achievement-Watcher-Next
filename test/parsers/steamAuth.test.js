'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const steamAuth = require('../../app/util/steamAuth.js');

const tmp = makeTempDir('aw-steam-auth-');
const STEAMID = '76561198235048344';

// Synthetic JWT: header and signature are never verified, only the payload is read.
function fakeJwt(payload) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${b64({ typ: 'JWT', alg: 'none' })}.${b64(payload)}.signature`;
}

async function savedSession(name, payload) {
  const sessionFile = path.join(tmp, name);
  await steamAuth.saveSessionEncrypted(sessionFile, payload, 'passphrase');
  return { sessionFile, tokenSecret: 'passphrase' };
}

const stored = (opts) => steamAuth.loadSession(opts);

test('the expiry is read from the JWT payload', () => {
  const token = fakeJwt({ exp: 1800000000, sub: STEAMID });
  assert.equal(steamAuth.parseJwtExpiry(token), 1800000000 * 1000);
  assert.equal(steamAuth.parseJwtExpiry('pas-un-jwt'), 0);
  assert.equal(steamAuth.parseJwtExpiry(''), 0);
});

test('the steamid is extracted from the login cookie', () => {
  assert.equal(steamAuth.steamIdFromLoginCookie(`${STEAMID}%7C%7Cabcdef`), STEAMID);
  assert.equal(steamAuth.steamIdFromLoginCookie(`${STEAMID}||abcdef`), STEAMID);
  assert.equal(steamAuth.steamIdFromLoginCookie('nawak'), '');
  assert.equal(steamAuth.steamIdFromLoginCookie(''), '');
});

test('encryption round-trips and fails with the wrong secret', () => {
  const payload = { steamid: STEAMID, persona: 'Shirow', refresh_token: 'REFRESH' };
  const blob = steamAuth.encryptSession(payload, 'passphrase');
  assert.notEqual(String(blob), '');
  assert.ok(!String(blob).includes('REFRESH'));
  const back = steamAuth.decryptSession(blob, 'passphrase');
  assert.equal(back.refresh_token, 'REFRESH');
  assert.equal(back.persona, 'Shirow');
  assert.throws(() => steamAuth.decryptSession(blob, 'mauvais'));
});

/*
  Since 2026-12-02 Steam gives web pages no token: a sign-in is the steamid and its cookies. The
  account only needs a new sign-in once Steam refused the session and no renewal got past it.
*/
test('the status follows the saved sign-in, not a token', async () => {
  const opts = { sessionFile: path.join(tmp, 'status.enc'), tokenSecret: 'passphrase' };
  assert.equal((await steamAuth.getSteamAuthStatus(opts)).connected, false);

  await steamAuth.saveSessionEncrypted(opts.sessionFile, { steamid: STEAMID, persona: 'Shirow', refresh_token: 'R' }, 'passphrase');
  const fresh = await steamAuth.getSteamAuthStatus(opts);
  assert.equal(fresh.connected, true);
  assert.equal(fresh.steamid, STEAMID);
  assert.equal(fresh.persona, 'Shirow');
  assert.equal(fresh.needsReconnect, false);

  await steamAuth.saveSessionEncrypted(opts.sessionFile, { steamid: STEAMID, signedOut: true }, 'passphrase');
  assert.equal((await steamAuth.getSteamAuthStatus(opts)).needsReconnect, true);

  // A sign-in saved before the change, with its long-dead token, is still the same account.
  await steamAuth.saveSessionEncrypted(opts.sessionFile, { webapi_token: 'OLD', steamid: STEAMID, expiresAt: Date.now() - 1000 }, 'passphrase');
  const legacy = await steamAuth.getSteamAuthStatus(opts);
  assert.equal(legacy.connected, true);
  assert.equal(legacy.needsReconnect, false, 'an expired token no longer means anything');

  await steamAuth.clearSteamSession({ sessionFile: opts.sessionFile });
  assert.equal((await steamAuth.getSteamAuthStatus(opts)).connected, false);
});

function siteResponse({ status = 200, eresult = '1', body = [1, 2, 3] } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => (name.toLowerCase() === 'x-eresult' ? eresult : null) },
    arrayBuffer: async () => Uint8Array.from(body).buffer,
  };
}

test('a store call goes to /um/ with the request in protobuf, signed by the session alone', async () => {
  const seen = [];
  const session = {
    fetch: async (url, init) => {
      seen.push({ url, init });
      return siteResponse({ body: [8, 1] });
    },
  };

  const reply = await steamAuth.siteCall(session, 'Player/GetOwnedGames', Uint8Array.from([8, 2]));

  assert.deepEqual([...reply], [8, 1]);
  assert.equal(seen[0].url, `https://store.steampowered.com/um/Player/GetOwnedGames/?input_protobuf_encoded=${encodeURIComponent(Buffer.from([8, 2]).toString('base64'))}`);
  assert.ok(!/token|key=/.test(seen[0].url), 'no token or key ever goes in the address');
  assert.ok(seen[0].init.signal, 'a hung call is cut short');
});

/*
  Steam answered 403 to the bare main-process call of a reporter signed in through AW's window,
  while the same call from a store page works: the call has to look like the store's own.
*/
test('a store call presents itself as the store page making it, in a plain browser', async () => {
  let init = null;
  const session = {
    fetch: async (_url, options) => {
      init = options;
      return siteResponse();
    },
  };

  await steamAuth.siteCall(session, 'Player/GetOwnedGames', []);

  assert.equal(init.headers.origin, 'https://store.steampowered.com');
  assert.equal(init.headers.referer, 'https://store.steampowered.com/');
  assert.match(init.headers['user-agent'], /^Mozilla\/5\.0 .* Chrome\/\d/);
  assert.doesNotMatch(init.headers['user-agent'], /Electron|achievement/i);
});

test('Steam refusing a store call says so with its eresult, even on a 200', async () => {
  const refused = { fetch: async () => siteResponse({ eresult: '21', body: [] }) };
  await assert.rejects(() => steamAuth.siteCall(refused, 'Player/GetOwnedGames', []), /steam-site-eresult-21/);

  const silent = { fetch: async () => siteResponse({ eresult: null, body: [] }) };
  await assert.rejects(() => steamAuth.siteCall(silent, 'Player/GetOwnedGames', []), /steam-site-eresult-none/);

  const down = { fetch: async () => siteResponse({ status: 503 }) };
  await assert.rejects(() => steamAuth.siteCall(down, 'Player/GetOwnedGames', []), /steam-site-http-503/);

  await assert.rejects(() => steamAuth.siteCall(null, 'Player/GetOwnedGames', []), /steam-site-no-session/);
});

test('the persona is extracted from the profile, with or without CDATA', () => {
  assert.equal(steamAuth.personaFromProfileXml('<profile><steamID><![CDATA[Shirow]]></steamID></profile>'), 'Shirow');
  assert.equal(steamAuth.personaFromProfileXml('<profile><steamID>Shirow</steamID></profile>'), 'Shirow');
  assert.equal(steamAuth.personaFromProfileXml('<profile></profile>'), '');
  assert.equal(steamAuth.personaFromProfileXml(''), '');
});

/*
  The public API does not always answer a webapi_token, and the steamid shown in place of the
  persona name is a meaningless string of digits. The profile read by the logged-in session takes
  over.
*/
test('the persona falls back to the profile when the public API does not answer', async () => {
  const fetchImpl = async () => ({ ok: false, status: 403, json: async () => ({}) });
  const session = { fetch: async () => ({ ok: true, text: async () => '<profile><steamID><![CDATA[Shirow]]></steamID></profile>' }) };
  assert.equal(await steamAuth.fetchPersona('T', STEAMID, { fetchImpl, session }), 'Shirow');
});

test('a sign-in with no token reads its name from its own profile, without asking the public API', async () => {
  let askedApi = false;
  const fetchImpl = async () => {
    askedApi = true;
    return { ok: true, json: async () => ({ response: { players: [{ personaname: 'FromApi' }] } }) };
  };
  const session = { fetch: async () => ({ ok: true, text: async () => '<steamID>Shirow</steamID>' }) };

  assert.equal(await steamAuth.fetchPersona('', STEAMID, { fetchImpl, session }), 'Shirow');
  assert.equal(askedApi, false);
});

test('the public API persona is preferred when there is one', async () => {
  const fetchImpl = async () => ({ ok: true, json: async () => ({ response: { players: [{ personaname: 'DepuisAPI' }] } }) });
  let usedSession = false;
  const session = {
    fetch: async () => {
      usedSession = true;
      return { ok: true, text: async () => '<steamID>DepuisProfil</steamID>' };
    },
  };
  assert.equal(await steamAuth.fetchPersona('T', STEAMID, { fetchImpl, session }), 'DepuisAPI');
  assert.equal(usedSession, false);
});

test('both sources going quiet yields an empty string, never an error', async () => {
  const fetchImpl = async () => {
    throw new Error('offline');
  };
  assert.equal(await steamAuth.fetchPersona('T', STEAMID, { fetchImpl, session: null }), '');
});

/*
  Steam does not always name the account while the sign-in window is still open, and the card then
  reads "Connected: 76561198…", which names nobody. The name is asked for again later and kept.
*/
test('a persona missing from the session is resolved once and written back', async () => {
  const opts = await savedSession('persona-refresh.enc', { steamid: STEAMID, persona: '' });
  let calls = 0;
  const session = {
    fetch: async () => {
      calls += 1;
      return { ok: true, text: async () => '<steamID>Shirow</steamID>' };
    },
  };

  assert.equal(await steamAuth.refreshPersona({ ...opts, session }), 'Shirow');
  assert.equal(calls, 1);
  assert.equal((await steamAuth.getSteamAuthStatus(opts)).persona, 'Shirow', 'the name has to survive a restart');

  // A name already known is never asked for again.
  assert.equal(await steamAuth.refreshPersona({ ...opts, session }), 'Shirow');
  assert.equal(calls, 1);
});

test('a persona Steam will not give is not an error, and writes nothing', async () => {
  const opts = await savedSession('persona-quiet.enc', { webapi_token: fakeJwt({ exp: 1800000000 }), steamid: STEAMID, persona: '' });
  const fetchImpl = async () => ({ ok: false, status: 401, json: async () => ({}) });
  assert.equal(await steamAuth.refreshPersona({ ...opts, fetchImpl }), '');
  assert.equal((await steamAuth.getSteamAuthStatus(opts)).connected, true, 'a nameless account is still a connected one');
});

/*
  The owned-games call is refused without a steamid, so a session file that lost it leaves ownership
  and playtime silently dead for an account that looks perfectly connected. The sign-in cookie is
  still there and still says who it is.
*/
test('a steamid missing from the session is recovered from the login cookie', async () => {
  const opts = await savedSession('steamid-recover.enc', { webapi_token: fakeJwt({ exp: 1800000000 }), steamid: '', persona: '' });
  const session = { cookies: { get: async () => [{ value: `${STEAMID}%7C%7Cabcdef` }] } };
  assert.equal(await steamAuth.recoverSteamId({ ...opts, session }), STEAMID);
  assert.equal((await steamAuth.getSteamAuthStatus(opts)).steamid, STEAMID, 'the id has to survive a restart');
});

test('no cookie means a real disconnection, and nothing is invented', async () => {
  const opts = await savedSession('steamid-none.enc', { webapi_token: fakeJwt({ exp: 1800000000 }), steamid: '', persona: '' });
  assert.equal(await steamAuth.recoverSteamId({ ...opts, session: { cookies: { get: async () => [] } } }), '');
  assert.equal(await steamAuth.recoverSteamId({ ...opts, session: null }), '');
});

/*
  The sign-in cookie is only valid for a day. Steam keeps a separate refresh cookie for months, and
  this is the whole reason AW does not ask for a sign-in every morning.
*/
test('the refresh cookie yields both the refresh token and the steamid', () => {
  assert.deepEqual(steamAuth.refreshSessionFromCookie(`${STEAMID}%7C%7CREFRESH`), { refreshToken: 'REFRESH', steamid: STEAMID });
  assert.deepEqual(steamAuth.refreshSessionFromCookie(`${STEAMID}||REFRESH`), { refreshToken: 'REFRESH', steamid: STEAMID });
  assert.deepEqual(steamAuth.refreshSessionFromCookie(''), { refreshToken: '', steamid: '' });
});

test('a session Steam accepts is used as it is, with nothing renewed or written', async () => {
  const opts = await savedSession('run-ok.enc', { steamid: STEAMID, refresh_token: 'R' });
  const before = fs.readFileSync(opts.sessionFile, 'utf8');
  let renewed = false;
  const session = {
    fetch: async () => {
      renewed = true;
      throw new Error('must not be called');
    },
  };

  assert.equal(await steamAuth.runSignedIn({ ...opts, session, run: async () => 'LIBRARY' }), 'LIBRARY');
  assert.equal(renewed, false);
  assert.equal(fs.readFileSync(opts.sessionFile, 'utf8'), before);
});

test('a request that ends after a disconnect does not sign the account back in', async () => {
  const refusal = () => Promise.reject(new Error('steam-site-eresult-5'));
  const opts = await savedSession('run-signed-out.enc', { steamid: STEAMID, refresh_token: 'R', signedOut: true });
  const leaving = async (answer) => {
    await steamAuth.clearSteamSession(opts);
    return answer();
  };
  const session = { cookies: { get: async () => [] }, fetch: async () => ({ ok: false, status: 500, json: async () => ({}), text: async () => '' }) };

  assert.equal(await steamAuth.runSignedIn({ ...opts, session, run: () => leaving(async () => 'LIBRARY') }), null);
  assert.equal((await steamAuth.getSteamAuthStatus(opts)).connected, false, 'after an accepted call');

  await steamAuth.saveSessionEncrypted(opts.sessionFile, { steamid: STEAMID, refresh_token: 'R' }, opts.tokenSecret);
  assert.equal(await steamAuth.runSignedIn({ ...opts, session, run: () => leaving(refusal) }), null);
  assert.equal((await steamAuth.getSteamAuthStatus(opts)).connected, false, 'after a refused one');

  await steamAuth.saveSessionEncrypted(opts.sessionFile, { steamid: STEAMID, persona: '' }, opts.tokenSecret);
  const profile = { fetch: () => leaving(async () => ({ ok: true, text: async () => '<steamID>Tester</steamID>' })) };
  await steamAuth.refreshPersona({ ...opts, session: profile });
  assert.equal((await steamAuth.getSteamAuthStatus(opts)).connected, false, 'after the name was read');
});

test('with no saved sign-in, Steam is not asked', async () => {
  let ran = false;
  const result = await steamAuth.runSignedIn({
    sessionFile: path.join(tmp, 'absent.enc'),
    tokenSecret: 'passphrase',
    session: null,
    run: async () => {
      ran = true;
    },
  });
  assert.equal(result, null);
  assert.equal(ran, false);
});

/*
  The refresh every Steam store page runs for itself: ajaxrefresh spends the HttpOnly refresh cookie,
  login_url puts a new sign-in cookie back. It needs nothing read out of the jar, so it is tried first.
*/
test('a refused session is renewed the way the Steam site renews itself, then asked again', async () => {
  const opts = await savedSession('run-site.enc', { steamid: STEAMID, refresh_token: 'REFRESH', signedOut: true });
  const calls = [];
  let cookieBack = false;
  const session = {
    cookies: { get: async () => [] },
    fetch: async (url, init = {}) => {
      calls.push({ url, body: String(init.body || '') });
      if (url === steamAuth.STEAM_AJAX_REFRESH_URL) {
        return {
          ok: true,
          json: async () => ({ success: true, login_url: 'https://store.steampowered.com/login/settoken', steamID: STEAMID, nonce: 'N', auth: 'A' }),
        };
      }
      if (url === 'https://store.steampowered.com/login/settoken') {
        cookieBack = true;
        return { ok: true, json: async () => ({ result: 1 }) };
      }
      throw new Error(`unexpected ${url}`);
    },
  };
  const run = async () => {
    if (!cookieBack) throw new Error('steam-site-eresult-21');
    return 'LIBRARY';
  };

  assert.equal(await steamAuth.runSignedIn({ ...opts, session, run }), 'LIBRARY');

  const settoken = new URLSearchParams(calls.find((c) => c.url.endsWith('/login/settoken')).body);
  assert.equal(settoken.get('nonce'), 'N');
  assert.equal(settoken.get('auth'), 'A');
  assert.ok(!calls.some((c) => c.url === steamAuth.STEAM_FINALIZE_URL), 'no need to spend the refresh token');
  assert.equal((await steamAuth.getSteamAuthStatus(opts)).needsReconnect, false, 'a session that works again is not signed out');
});

/*
  The sign-in cookie dies after a day while the refresh token lives for months. When the site's own
  refresh has nothing to work with, the session is signed back in through finalizelogin, exactly as
  the website does for itself.
*/
test('a refused session is signed back in with the stored refresh token', async () => {
  const opts = await savedSession('run-finalize.enc', { steamid: STEAMID, refresh_token: 'REFRESH-OLD' });
  const posted = [];
  let signedIn = false;
  const session = {
    cookies: { get: async () => [{ value: `${STEAMID}||${signedIn ? 'REFRESH-NEW' : 'REFRESH-OLD'}` }] },
    fetch: async (url, init = {}) => {
      if (url === steamAuth.STEAM_AJAX_REFRESH_URL) return { ok: true, json: async () => ({ success: false, error: 21 }) };
      posted.push({ url, body: String(init.body || ''), type: String((init.headers || {})['content-type'] || ''), origin: (init.headers || {}).origin });
      if (url === steamAuth.STEAM_FINALIZE_URL) {
        return {
          ok: true,
          json: async () => ({
            steamID: STEAMID,
            transfer_info: [
              { url: 'https://store.steampowered.com/login/settoken', params: { nonce: 'N1', auth: 'A1' } },
              { url: 'https://steamcommunity.com/login/settoken', params: { nonce: 'N2', auth: 'A2' } },
            ],
          }),
        };
      }
      signedIn = true;
      return { ok: true, json: async () => ({ result: 1 }) };
    },
  };
  const run = async () => {
    if (!signedIn) throw new Error('steam-site-eresult-21');
    return 'LIBRARY';
  };

  assert.equal(await steamAuth.runSignedIn({ ...opts, session, run }), 'LIBRARY');

  const finalize = posted.find((call) => call.url === steamAuth.STEAM_FINALIZE_URL);
  assert.ok(finalize.type.startsWith('multipart/form-data; boundary='), 'Steam only reads a multipart form here');
  assert.ok(finalize.body.includes('REFRESH-OLD'), 'the refresh token is the nonce');
  assert.equal(finalize.origin, 'https://steamcommunity.com', 'finalizelogin is sent as the community page sends it');
  assert.equal(posted.filter((call) => call.url.endsWith('/login/settoken')).length, 2, 'every domain gets its cookie back');
  // Signing back in retires the old refresh token, so keeping it would break the next renewal.
  assert.equal((await stored(opts)).refresh_token, 'REFRESH-NEW');
});

/*
  A sign-in saved before AW kept refresh tokens has none in its file. The cookie jar still holds
  one, so those sessions heal on their own instead of asking for a sign-in.
*/
test('a session file with no refresh token falls back to the cookie jar, then stores it', async () => {
  const opts = await savedSession('run-jar.enc', { webapi_token: 'OLD', steamid: '' });
  let finalizedWith = '';
  let signedIn = false;
  const session = {
    cookies: { get: async () => [{ value: `${STEAMID}%7C%7CFROMJAR` }] },
    fetch: async (url, init = {}) => {
      if (url === steamAuth.STEAM_AJAX_REFRESH_URL) return { ok: true, json: async () => ({ success: false, error: 21 }) };
      if (url === steamAuth.STEAM_FINALIZE_URL) {
        finalizedWith = String(init.body || '');
        return { ok: true, json: async () => ({ steamID: STEAMID, transfer_info: [{ url: 'https://store.steampowered.com/login/settoken', params: {} }] }) };
      }
      signedIn = true;
      return { ok: true, json: async () => ({ result: 1 }) };
    },
  };
  const run = async () => {
    if (!signedIn) throw new Error('steam-site-eresult-21');
    return 'LIBRARY';
  };

  assert.equal(await steamAuth.runSignedIn({ ...opts, session, run }), 'LIBRARY');
  assert.ok(finalizedWith.includes('FROMJAR'));
  const after = await stored(opts);
  assert.equal(after.refresh_token, 'FROMJAR', 'the next renewal must not depend on the cookie jar again');
  assert.equal(after.steamid, STEAMID);
});

test('a session no renewal gets past needs a real sign-in, and the log says why each step gave up', async () => {
  const opts = await savedSession('run-dead.enc', { steamid: STEAMID, refresh_token: 'DEAD' });
  const session = {
    cookies: { get: async () => [] },
    fetch: async (url) => {
      if (url === steamAuth.STEAM_AJAX_REFRESH_URL) return { ok: true, json: async () => ({ success: false, error: 21 }) };
      // Steam reports a dead refresh token as an eresult in a 200 body.
      if (url === steamAuth.STEAM_FINALIZE_URL) return { ok: true, json: async () => ({ error: 15 }) };
      throw new Error(`unexpected ${url}`);
    },
  };
  let reasons = null;

  const result = await steamAuth.runSignedIn({
    ...opts,
    session,
    run: async () => {
      throw new Error('steam-site-eresult-21');
    },
    onFailure: (r) => (reasons = r),
  });

  assert.equal(result, null);
  assert.deepEqual(reasons, ['steam-site-eresult-21', 'steam-ajaxrefresh-eresult-21', 'steam-finalize-eresult-15']);
  assert.ok(!reasons.join(' ').includes('DEAD'), 'no token ever reaches the log');
  assert.equal((await steamAuth.getSteamAuthStatus(opts)).needsReconnect, true);
});

test('Steam not answering at all is an outage, not a sign-out', async () => {
  const opts = await savedSession('run-offline.enc', { steamid: STEAMID, refresh_token: 'R' });
  let renewed = false;
  const session = {
    fetch: async () => {
      renewed = true;
      throw new Error('must not be called');
    },
  };
  let reasons = null;

  const result = await steamAuth.runSignedIn({
    ...opts,
    session,
    run: async () => {
      throw new Error('fetch failed');
    },
    onFailure: (r) => (reasons = r),
  });

  assert.equal(result, null);
  assert.equal(renewed, false, 'a renewal cannot help a network that is down');
  assert.deepEqual(reasons, ['fetch failed']);
  assert.equal((await steamAuth.getSteamAuthStatus(opts)).needsReconnect, false);
});

test('finalizelogin answering with no usable transfer is a failure, not a signed-in session', async () => {
  const session = {
    fetch: async () => ({ ok: true, json: async () => ({ steamID: STEAMID, transfer_info: [] }) }),
  };
  await assert.rejects(() => steamAuth.refreshWebSession(session, 'REFRESH', STEAMID), /steam-finalize-no-transfer/);
});

test('a transfer no domain accepts leaves no cookie, and says so', async () => {
  const session = {
    fetch: async (url) => {
      if (url === steamAuth.STEAM_FINALIZE_URL) {
        return { ok: true, json: async () => ({ steamID: '7656119', transfer_info: [{ url: 'https://store.steampowered.com/login/settoken', params: {} }] }) };
      }
      return { ok: false, status: 503, json: async () => ({}) };
    },
  };
  await assert.rejects(() => steamAuth.refreshWebSession(session, 'REFRESH', '7656119'), /steam-finalize-no-cookie/);
});

test('a grant pointing off Steam is never followed', async () => {
  const session = {
    fetch: async (url) => {
      if (url === steamAuth.STEAM_AJAX_REFRESH_URL) return { ok: true, json: async () => ({ success: true, login_url: 'https://evil.example/settoken' }) };
      throw new Error('followed');
    },
  };
  await assert.rejects(() => steamAuth.refreshViaSite(session, 'OLD'), /steam-ajaxrefresh-bad-login-url/);
});
