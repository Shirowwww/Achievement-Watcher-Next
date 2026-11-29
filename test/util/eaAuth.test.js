'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const eaAuth = require('../../app/util/eaAuth.js');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ea-auth-'));
after(() => fs.rmSync(temp, { recursive: true, force: true }));

// A reversible stand-in for util/aes.js, so a test can tell what reached the disk.
const cipher = {
  encrypt: (text) => 'enc:' + Buffer.from(text, 'utf8').toString('base64'),
  decrypt: (text) => Buffer.from(String(text).slice(4), 'base64').toString('utf8'),
};

function profile(name) {
  const userDataDir = path.join(temp, name);
  fs.mkdirSync(path.join(userDataDir, 'cfg'), { recursive: true });
  return { userDataDir, cipher };
}

// A fetch stand-in that answers each call from a list and records what was asked.
function fakeFetch(answers) {
  const calls = [];
  const impl = async (url, init = {}) => {
    calls.push({ url, init });
    const next = answers.shift();
    if (next instanceof Error) throw next;
    return {
      ok: next.status >= 200 && next.status < 300,
      status: next.status,
      json: async () => {
        if (next.body === undefined) throw new SyntaxError('not json');
        return next.body;
      },
    };
  };
  return { impl, calls };
}

test('only the EA cookies are kept, with the fields needed to put them back', () => {
  const kept = eaAuth.keepCookies([
    { name: 'remid', value: 'long', domain: 'accounts.ea.com', path: '/connect', secure: true, httpOnly: true, expirationDate: 2e9, sameSite: 'no_restriction' },
    { name: '_nx_mpcid', value: 'id', domain: '.ea.com', path: '/' },
    { name: 'sid', value: 'short', domain: 'accounts.ea.com', path: '/connect' },
    { name: '_ga', value: 'tracker', domain: '.google.com', path: '/' },
    { name: 'evil', value: 'x', domain: 'ea.com.attacker.net', path: '/' },
    { name: 'evil2', value: 'x', domain: 'notea.com', path: '/' },
    { name: 'huge', value: 'a'.repeat(9000), domain: 'accounts.ea.com', path: '/' },
    null,
  ]);
  assert.deepEqual(
    kept.map((c) => c.name),
    ['remid', '_nx_mpcid', 'sid']
  );
  assert.deepEqual(kept[0], { name: 'remid', value: 'long', domain: 'accounts.ea.com', path: '/connect', secure: true, httpOnly: true, expirationDate: 2e9 });
});

test('a token answer gives the token and its end, and a refused sign-in asks for a reconnect', () => {
  const now = 1_000_000;
  assert.deepEqual(eaAuth.parseTokenAnswer({ access_token: 'QVQwOk.abc', token_type: 'Bearer', expires_in: '14399' }, now), {
    token: 'QVQwOk.abc',
    expiresAt: now + 14399 * 1000,
  });
  assert.deepEqual(eaAuth.parseTokenAnswer({ error_code: 'login_required', error: 'login_required', error_number: '102100' }, now), { error: 'ea-reconnect' });
  assert.deepEqual(eaAuth.parseTokenAnswer({ access_token: 'has spaces in it' }, now), { error: 'ea-token-invalid' });
  assert.deepEqual(eaAuth.parseTokenAnswer(null, now), { error: 'ea-token-invalid' });
  // No lifetime given: a short one, so the next request mints again rather than using a dead token.
  assert.equal(eaAuth.parseTokenAnswer({ access_token: 'abc' }, now).expiresAt, now + eaAuth.DEFAULT_TOKEN_LIFETIME_MS);
});

test('minting asks the token address with the sign-in cookies, never following a redirect', async () => {
  const { impl, calls } = fakeFetch([{ status: 200, body: { access_token: 'tok', expires_in: 3600 } }]);
  const result = await eaAuth.mintToken(impl, { now: () => 0 });
  assert.deepEqual(result, { token: 'tok', expiresAt: 3600 * 1000 });
  assert.equal(calls[0].url, eaAuth.TOKEN_URL);
  assert.equal(calls[0].init.credentials, 'include');
  assert.equal(calls[0].init.redirect, 'manual');
});

test('minting tells a refusal from EA being out of reach', async () => {
  assert.deepEqual(await eaAuth.mintToken(fakeFetch([{ status: 200, body: { error: 'login_required' } }]).impl), { error: 'ea-reconnect' });
  assert.deepEqual(await eaAuth.mintToken(fakeFetch([new TypeError('fetch failed')]).impl), { error: 'ea-unreachable' });
  assert.deepEqual(await eaAuth.mintToken(fakeFetch([{ status: 503, body: undefined }]).impl), { error: 'ea-unreachable' });
  // A redirect to the sign-in page is EA saying the cookies are gone.
  assert.deepEqual(await eaAuth.mintToken(fakeFetch([{ status: 302, body: undefined }]).impl), { error: 'ea-reconnect' });
});

test('the identity answer gives the persona id and name, and nothing for a malformed id', () => {
  const body = { data: { me: { player: { pd: '1000123456789', psd: '1000987654321', displayName: 'Player' } } } };
  assert.deepEqual(eaAuth.identityFromAnswer(body), { psd: '1000987654321', displayName: 'Player' });
  assert.equal(eaAuth.identityFromAnswer({ data: { me: { player: { psd: '12"; drop' } } } }), null);
  assert.equal(eaAuth.identityFromAnswer({ data: null }), null);
  assert.equal(eaAuth.identityFromAnswer(undefined), null);
});

test('a GraphQL request sends the bearer token and returns the data', async () => {
  const { impl, calls } = fakeFetch([{ status: 200, body: { data: { me: { player: { psd: '1' } } } } }]);
  const result = await eaAuth.graphql(impl, 'tok', 'query { me { player { psd } } }', { a: 1 });
  assert.deepEqual(result, { ok: true, data: { me: { player: { psd: '1' } } } });
  assert.equal(calls[0].url, eaAuth.GRAPHQL_URL);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer tok');
  assert.deepEqual(JSON.parse(calls[0].init.body), { query: 'query { me { player { psd } } }', variables: { a: 1 } });
});

test('a GraphQL answer is sorted into reconnect, unreachable and refused', async () => {
  const run = (answer) => eaAuth.graphql(fakeFetch([answer]).impl, 'tok', '{x}');
  assert.deepEqual(await run({ status: 401, body: { errors: [{ message: 'Not authenticated.', extensions: { code: 'UNAUTHENTICATED' } }] } }), { ok: false, error: 'ea-reconnect' });
  assert.deepEqual(await run({ status: 200, body: { errors: [{ message: 'x', extensions: { code: 'UNAUTHENTICATED' } }], data: null } }), { ok: false, error: 'ea-reconnect' });
  assert.deepEqual(await run({ status: 403, body: undefined }), { ok: false, error: 'ea-reconnect' });
  assert.deepEqual(await run({ status: 429, body: undefined }), { ok: false, error: 'ea-unreachable' });
  assert.deepEqual(await run({ status: 502, body: undefined }), { ok: false, error: 'ea-unreachable' });
  assert.deepEqual(await run({ status: 400, body: { errors: [{ message: 'Graphql validation error' }] } }), { ok: false, error: 'ea-refused' });
  assert.deepEqual(await run(new TypeError('fetch failed')), { ok: false, error: 'ea-unreachable' });
  assert.deepEqual(await run({ status: 200, body: undefined }), { ok: false, error: 'ea-refused' });
});

test('the saved sign-in is encrypted, read back, and reported without the account id', () => {
  const options = profile('state');
  assert.deepEqual(eaAuth.status(options), { connected: false });
  const state = { cookies: [{ name: 'remid', value: 'r', domain: 'accounts.ea.com', path: '/' }], psd: '1000987654321', displayName: 'Player' };
  eaAuth.writeState(options, state);
  const raw = fs.readFileSync(eaAuth.authFile(options.userDataDir), 'utf8');
  assert.ok(raw.startsWith('enc:'));
  assert.ok(!raw.includes('remid'));
  assert.deepEqual(eaAuth.readState(options), state);
  assert.deepEqual(eaAuth.status(options), { connected: true, displayName: 'Player', needsReconnect: false });
  eaAuth.writeState(options, { ...state, needsReconnect: true });
  assert.equal(eaAuth.status(options).needsReconnect, true);
  eaAuth.clear(options);
  assert.equal(fs.existsSync(eaAuth.authFile(options.userDataDir)), false);
  assert.deepEqual(eaAuth.status(options), { connected: false });
});

test('a sign-in file that cannot be decrypted or has no persona reads as not connected', () => {
  const options = profile('broken');
  fs.writeFileSync(eaAuth.authFile(options.userDataDir), 'garbage');
  assert.equal(eaAuth.readState(options), null);
  eaAuth.writeState(options, { cookies: [{ name: 'sid', value: 's', domain: 'accounts.ea.com' }] });
  assert.equal(eaAuth.readState(options), null);
});

test('the EA locale follows the app language, English when unknown', () => {
  assert.equal(eaAuth.localeFor('french'), 'fr-fr');
  assert.equal(eaAuth.localeFor('brazilian'), 'pt-br');
  assert.equal(eaAuth.localeFor('english'), 'en-us');
  assert.equal(eaAuth.localeFor('klingon'), 'en-us');
  assert.equal(eaAuth.localeFor(undefined), 'en-us');
});
