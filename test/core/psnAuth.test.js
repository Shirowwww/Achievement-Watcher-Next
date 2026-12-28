'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const psnAuth = require('../../app/util/psnAuth.js');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-psn-auth-'));
after(() => fs.rmSync(temp, { recursive: true, force: true }));

// A reversible stand-in for util/aes.js, so a test can tell what reached the disk.
const cipher = {
  encrypt: (text) => 'enc:' + Buffer.from(text, 'utf8').toString('base64'),
  decrypt: (text) => Buffer.from(String(text).slice(4), 'base64').toString('utf8'),
};

const NPSSO = 'a'.repeat(64);
const NOW = Date.UTC(2026, 9, 21, 12);

function profile(name) {
  const userDataDir = path.join(temp, name);
  fs.mkdirSync(path.join(userDataDir, 'cfg'), { recursive: true });
  return { userDataDir, cipher, now: () => NOW };
}

function response(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Map(Object.entries(headers)),
    json: async () => body,
  };
}

const tokenBody = (access, refresh) => ({ access_token: access, refresh_token: refresh, expires_in: 3600, refresh_token_expires_in: 5184000, token_type: 'bearer' });

test('signing in trades the NPSSO for a code, then for tokens kept encrypted, and keeps no NPSSO', async () => {
  const options = profile('sign-in');
  const calls = [];
  options.fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('/authorize?')) return response(302, null, { location: 'com.scee.psxandroid.scecompcall://redirect/?code=v3.CODE&cid=x' });
    return response(200, tokenBody('ACCESS-1', 'REFRESH-1'));
  };

  assert.deepEqual(await psnAuth.signIn(NPSSO, options), { ok: true });

  assert.equal(calls[0].init.headers.Cookie, `npsso=${NPSSO}`);
  assert.equal(calls[0].init.redirect, 'manual');
  assert.match(calls[1].url, /\/oauth\/token$/);
  assert.equal(new URLSearchParams(calls[1].init.body).get('code'), 'v3.CODE');
  const stored = fs.readFileSync(psnAuth.authFile(options.userDataDir), 'utf8');
  assert.ok(!stored.includes('ACCESS-1') && !stored.includes('REFRESH-1') && !stored.includes(NPSSO), 'nothing readable on disk');
  assert.deepEqual(await psnAuth.status(options), { connected: true });
});

function namedAccount(calls) {
  return async (url) => {
    const target = String(url);
    calls.push(target);
    if (target.includes('/authorize?')) return response(302, null, { location: 'x://redirect/?code=v3.N' });
    if (target.endsWith('/trophySummary')) return response(200, { accountId: '1234567890123456789' });
    if (target.endsWith('/1234567890123456789/profiles')) return response(200, { onlineId: 'Shirowww_' });
    return response(200, tokenBody('ACCESS-N', 'REFRESH-N'));
  };
}

test('signing in keeps the online id with the tokens, so the status names the account without asking again', async () => {
  const options = profile('named');
  const calls = [];
  options.fetchImpl = namedAccount(calls);

  await psnAuth.signIn(NPSSO, options);
  const asked = calls.length;

  assert.deepEqual(await psnAuth.status(options), { connected: true, onlineId: 'Shirowww_' });
  assert.equal(calls.length, asked, 'the name comes from the stored tokens');
});

test('an account connected before the name was kept is asked for it once', async () => {
  const options = profile('named-later');
  options.fetchImpl = async (url) => (String(url).includes('/authorize?') ? response(302, null, { location: 'x://redirect/?code=v3.L' }) : response(200, tokenBody('ACCESS-L', 'REFRESH-L')));
  await psnAuth.signIn(NPSSO, options);

  const calls = [];
  options.fetchImpl = namedAccount(calls);
  assert.deepEqual(await psnAuth.status(options), { connected: true, onlineId: 'Shirowww_' });
  assert.deepEqual(await psnAuth.status(options), { connected: true, onlineId: 'Shirowww_' });
  assert.equal(calls.length, 2, 'summary and profile, asked once');
});

test("the account's number is asked again until Sony gives it, and an import cannot do without", async () => {
  const options = profile('numbered');
  options.fetchImpl = async (url) => (String(url).includes('/authorize?') ? response(302, null, { location: 'x://redirect/?code=v3.M' }) : response(200, tokenBody('ACCESS-M', 'REFRESH-M')));
  await psnAuth.signIn(NPSSO, options);
  assert.deepEqual(psnAuth.savedIdentity(options), { saved: true, accountId: '', onlineId: '' });
  await assert.rejects(psnAuth.accountId(options), /psn-unreachable/);

  options.fetchImpl = namedAccount([]);
  assert.equal(await psnAuth.accountId(options), '1234567890123456789');
  assert.deepEqual(psnAuth.savedIdentity(options), { saved: true, accountId: '1234567890123456789', onlineId: 'Shirowww_' });
  await psnAuth.clear(options);
  await assert.rejects(psnAuth.accountId(options), /psn-not-connected/);
});

test('a malformed NPSSO or a refused code stops before anything is stored', async () => {
  const options = profile('refused');
  let asked = 0;
  options.fetchImpl = async () => {
    asked += 1;
    return response(302, null, { location: 'com.scee.psxandroid.scecompcall://redirect/?error=login_required' });
  };
  assert.deepEqual(await psnAuth.signIn('not-a-token', options), { ok: false, error: 'psn-npsso-invalid' });
  assert.equal(asked, 0);
  assert.deepEqual(await psnAuth.signIn(NPSSO, options), { ok: false, error: 'psn-code-refused' });
  assert.equal(fs.existsSync(psnAuth.authFile(options.userDataDir)), false);
});

test('an expired access token is renewed with the refresh token, and the new pair replaces it', async () => {
  const options = profile('refresh');
  options.fetchImpl = async (url) => (String(url).includes('/authorize?') ? response(302, null, { location: 'x://redirect/?code=v3.A' }) : response(200, tokenBody('OLD', 'REFRESH-OLD')));
  await psnAuth.signIn(NPSSO, options);

  const later = { ...options, now: () => NOW + 2 * 3600 * 1000 };
  const bodies = [];
  later.fetchImpl = async (url, init) => {
    bodies.push(new URLSearchParams(init.body));
    return response(200, tokenBody('NEW', 'REFRESH-NEW'));
  };
  assert.equal(await psnAuth.accessToken(later), 'NEW');
  assert.equal(bodies[0].get('grant_type'), 'refresh_token');
  assert.equal(bodies[0].get('refresh_token'), 'REFRESH-OLD');
  later.fetchImpl = async () => assert.fail('a fresh token is not renewed again');
  assert.equal(await psnAuth.accessToken(later), 'NEW');
});

test('a renewal that ends after a disconnect does not connect the account again', async () => {
  const connectedAs = async (name) => {
    const options = profile(name);
    options.fetchImpl = async (url) => (String(url).includes('/authorize?') ? response(302, null, { location: 'x://redirect/?code=v3.A' }) : response(200, tokenBody('OLD', 'REFRESH-OLD')));
    await psnAuth.signIn(NPSSO, options);
    return { ...options, now: () => NOW + 2 * 3600 * 1000 };
  };

  const renewed = await connectedAs('disconnect-renewed');
  renewed.fetchImpl = async () => {
    await psnAuth.clear(renewed);
    return response(200, tokenBody('NEW', 'REFRESH-NEW'));
  };
  assert.equal(await psnAuth.accessToken(renewed), '');
  assert.deepEqual(await psnAuth.status(renewed), { connected: false });

  const refused = await connectedAs('disconnect-refused');
  refused.fetchImpl = async (url) => {
    await psnAuth.clear(refused);
    return String(url).includes('/authorize?') ? response(302, null, { location: 'x://redirect/?error=login_required' }) : response(400, {});
  };
  assert.equal(await psnAuth.accessToken(refused), '');
  assert.equal(fs.existsSync(psnAuth.authFile(refused.userDataDir)), false, 'nothing is written back');
});

test('a sign-in made while the old session is being renewed is the one kept and used', async () => {
  const options = profile('signed-in-again');
  const signInAs = (access) => async (url) => (String(url).includes('/authorize?') ? response(302, null, { location: 'x://redirect/?code=v3.A' }) : response(200, tokenBody(access, `REFRESH-${access}`)));
  await psnAuth.signIn(NPSSO, { ...options, fetchImpl: signInAs('OLD') });
  const later = { ...options, now: () => NOW + 2 * 3600 * 1000 };
  later.fetchImpl = async () => {
    await psnAuth.signIn(NPSSO, { ...later, fetchImpl: signInAs('AGAIN') });
    return response(200, tokenBody('NEW', 'REFRESH-NEW'));
  };
  assert.equal(await psnAuth.accessToken(later), 'AGAIN');
  assert.equal((await psnAuth.status(later)).connected, true);
});

test('trophy rates come back by trophy id, for a valid list id only', async () => {
  const options = profile('rates');
  options.fetchImpl = async (url) => (String(url).includes('/authorize?') ? response(302, null, { location: 'x://redirect/?code=v3.A' }) : response(200, tokenBody('ACCESS', 'REFRESH')));
  await psnAuth.signIn(NPSSO, options);

  const seen = [];
  options.fetchImpl = async (url, init) => {
    seen.push({ url: String(url), auth: init.headers.Authorization });
    return response(200, { trophies: [{ trophyId: 0, trophyEarnedRate: '36.1', trophyRare: 2 }, { trophyId: 1, trophyEarnedRate: '4.5' }, { trophyId: 2 }] });
  };
  assert.deepEqual(await psnAuth.trophyRates({ npCommId: 'NPWR05818_00', service: 'trophy' }, options), {
    ok: true,
    entries: [
      { name: '0', percent: 36.1 },
      { name: '1', percent: 4.5 },
    ],
  });
  assert.equal(seen[0].url, 'https://m.np.playstation.com/api/trophy/v1/users/me/npCommunicationIds/NPWR05818_00/trophyGroups/all/trophies?npServiceName=trophy');
  assert.equal(seen[0].auth, 'Bearer ACCESS');

  assert.deepEqual(await psnAuth.trophyRates({ npCommId: '../users/me', service: 'trophy' }, options), { ok: false, error: 'psn-list-invalid' });
  assert.deepEqual(await psnAuth.trophyRates({ npCommId: 'NPWR05818_00', service: 'other' }, options), { ok: false, error: 'psn-list-invalid' });
  assert.equal(seen.length, 1, 'an invalid request never leaves the app');

  options.fetchImpl = async () => response(404, { error: { message: 'Resource not found' } });
  assert.deepEqual(await psnAuth.trophyRates({ npCommId: 'NPWR99999_00', service: 'trophy2' }, options), { ok: false, error: 'psn-not-on-account' });
});

test('without an account, or once it is disconnected, nothing is asked', async () => {
  const options = profile('none');
  options.fetchImpl = async () => assert.fail('no request without an account');
  assert.deepEqual(await psnAuth.status(options), { connected: false });
  assert.deepEqual(await psnAuth.trophyRates({ npCommId: 'NPWR05818_00', service: 'trophy' }, options), { ok: false, error: 'psn-not-connected' });

  options.fetchImpl = async (url) => (String(url).includes('/authorize?') ? response(302, null, { location: 'x://redirect/?code=v3.A' }) : response(200, tokenBody('A', 'R')));
  await psnAuth.signIn(NPSSO, options);
  await psnAuth.clear(options);
  assert.deepEqual(await psnAuth.status(options), { connected: false });
  assert.equal(fs.existsSync(psnAuth.authFile(options.userDataDir)), false);
});

test('the NPSSO is read from the sign-in session cookies, nothing else', () => {
  assert.equal(psnAuth.npssoFromCookies([{ name: 'other', value: 'x' }, { name: 'npsso', value: NPSSO }]), NPSSO);
  assert.equal(psnAuth.npssoFromCookies([{ name: 'npsso', value: 'short' }]), '');
  assert.equal(psnAuth.npssoFromCookies(null), '');
});

const DAY = 24 * 3600 * 1000;

async function signedIn(name) {
  const options = profile(name);
  options.fetchImpl = async (url) => (String(url).includes('/authorize?') ? response(302, null, { location: 'x://redirect/?code=v3.S' }) : response(200, tokenBody('OLD-ACCESS', 'OLD-REFRESH')));
  await psnAuth.signIn(NPSSO, options);
  return options;
}

const at = (options, offsetMs) => ({ ...options, now: () => NOW + offsetMs });
const stored = (options) => JSON.parse(cipher.decrypt(fs.readFileSync(psnAuth.authFile(options.userDataDir), 'utf8')));

test('the NPSSO is kept with the tokens, encrypted, never readable on disk', async () => {
  const options = await signedIn('npsso-kept');
  assert.ok(!fs.readFileSync(psnAuth.authFile(options.userDataDir), 'utf8').includes(NPSSO));
  assert.equal(stored(options).npsso, NPSSO);
});

test('an expired refresh token is replaced silently from the stored NPSSO', async () => {
  const options = at(await signedIn('npsso-renews'), 61 * DAY);
  const calls = [];
  options.fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('/authorize?')) return response(302, null, { location: 'x://redirect/?code=v3.NEW' });
    return response(200, tokenBody('FRESH-ACCESS', 'FRESH-REFRESH'));
  };

  assert.deepEqual(await psnAuth.status(options), { connected: true });
  assert.equal(calls[0].init.headers.Cookie, `npsso=${NPSSO}`);
  assert.equal(new URLSearchParams(calls[1].init.body).get('grant_type'), 'authorization_code');
  options.fetchImpl = async () => assert.fail('the renewed session needs no further request');
  assert.equal(await psnAuth.accessToken(options), 'FRESH-ACCESS');
  assert.equal(stored(options).npsso, NPSSO, 'the NPSSO stays for the next time');
});

test('a refresh token refused by Sony falls back to the NPSSO', async () => {
  const options = at(await signedIn('refresh-refused'), 2 * DAY);
  options.fetchImpl = async (url, init = {}) => {
    if (String(url).includes('/authorize?')) return response(302, null, { location: 'x://redirect/?code=v3.NEW' });
    if (new URLSearchParams(init.body).get('grant_type') === 'refresh_token') return response(400, { error: 'invalid_grant' });
    return response(200, tokenBody('FALLBACK-ACCESS', 'FALLBACK-REFRESH'));
  };
  assert.equal(await psnAuth.accessToken(options), 'FALLBACK-ACCESS');
});

test('a refresh token about to expire is renewed ahead of time, with the access token still valid', async () => {
  const options = profile('proactive');
  options.fetchImpl = async (url) =>
    String(url).includes('/authorize?') ? response(302, null, { location: 'x://redirect/?code=v3.S' }) : response(200, { ...tokenBody('SHORT-ACCESS', 'SHORT-REFRESH'), refresh_token_expires_in: 12 * 3600 });
  await psnAuth.signIn(NPSSO, options);
  options.now = () => NOW + 10 * 60 * 1000;
  const grants = [];
  options.fetchImpl = async (url, init = {}) => {
    if (!init.body) return response(404, null); // the account-name lookup, not a token request
    grants.push(new URLSearchParams(init.body).get('grant_type'));
    return response(200, tokenBody('AHEAD-ACCESS', 'AHEAD-REFRESH'));
  };
  assert.deepEqual(await psnAuth.status(options), { connected: true });
  assert.deepEqual(grants, ['refresh_token']);
  assert.equal(await psnAuth.accessToken(options), 'AHEAD-ACCESS');
});

test('a dead NPSSO near the end of the refresh token is dropped, so Sony is not asked on every call', async () => {
  const options = profile('npsso-dead-early');
  options.fetchImpl = async (url) =>
    String(url).includes('/authorize?') ? response(302, null, { location: 'x://redirect/?code=v3.S' }) : response(200, { ...tokenBody('A', 'R'), refresh_token_expires_in: 12 * 3600 });
  await psnAuth.signIn(NPSSO, options);
  options.now = () => NOW + 10 * 60 * 1000;
  let asked = 0;
  options.fetchImpl = async (url, init = {}) => {
    asked += 1;
    if (String(url).includes('/authorize?')) return response(302, null, { location: 'x://redirect/?error=login_required' });
    if (!init.body) return response(404, null);
    // The refresh grant works but does not lengthen the refresh token's life.
    return response(200, { ...tokenBody('B', 'R2'), refresh_token_expires_in: 12 * 3600 - 600 });
  };
  assert.equal(await psnAuth.accessToken(options), 'B');
  const afterFirst = asked;
  assert.equal(await psnAuth.accessToken(options), 'B');
  assert.equal(asked, afterFirst, 'no request once the dead NPSSO is known');
  assert.equal(stored(options).npsso, undefined);
});

test('a refused NPSSO ends the session, and nothing is asked again afterwards', async () => {
  const options = at(await signedIn('npsso-refused'), 61 * DAY);
  let asked = 0;
  options.fetchImpl = async () => {
    asked += 1;
    return response(302, null, { location: 'com.scee.psxandroid.scecompcall://redirect/?error=login_required' });
  };
  assert.deepEqual(await psnAuth.status(options), { connected: false });
  assert.equal(await psnAuth.accessToken(options), '');
  assert.equal(asked, 1);
  assert.deepEqual(await psnAuth.status(options), { connected: false });
  assert.equal(asked, 1);
  assert.equal(stored(options).npsso, undefined, 'a dead NPSSO is not kept');
});

test('without a network the stored session is kept as it is, and renewed once the network is back', async () => {
  const options = at(await signedIn('offline'), 61 * DAY);
  const file = psnAuth.authFile(options.userDataDir);
  const before = fs.readFileSync(file, 'utf8');
  options.fetchImpl = async () => {
    throw new TypeError('fetch failed');
  };
  assert.deepEqual(await psnAuth.status(options), { connected: true });
  await assert.rejects(() => psnAuth.accessToken(options));
  assert.equal(fs.readFileSync(file, 'utf8'), before, 'the file is untouched');

  const later = { ...options, now: () => NOW + 61 * DAY + 10 * 60 * 1000 };
  later.fetchImpl = async (url) => (String(url).includes('/authorize?') ? response(302, null, { location: 'x://redirect/?code=v3.BACK' }) : response(200, tokenBody('BACK-ACCESS', 'BACK-REFRESH')));
  assert.equal(await psnAuth.accessToken(later), 'BACK-ACCESS');
});

test('a Sony server error is not mistaken for a refusal', async () => {
  const options = at(await signedIn('server-error'), 61 * DAY);
  options.fetchImpl = async () => response(503, null);
  assert.deepEqual(await psnAuth.status(options), { connected: true });
  assert.equal(stored(options).npsso, NPSSO);
});
