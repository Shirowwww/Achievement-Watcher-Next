'use strict';

/*
  The GOG account's sign-in and tokens (util/gogAuth.js) against a mocked fetch: the code read off
  GOG's redirect, the token answer checked field by field, the session sealed or refused, renewed
  only for the same user, and a game token minted without a new session. Nothing reaches GOG.
*/

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.AW_SECRET = 'cd'.repeat(32);
const gogAuth = require('../../app/util/gogAuth.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gog-auth-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const ACCESS = 'a'.repeat(40);
const REFRESH = 'r'.repeat(40);
const tokenBody = (extra = {}) => ({ access_token: ACCESS, refresh_token: REFRESH, user_id: '48628349957132247', expires_in: 3600, ...extra });

function fakeFetch(answers) {
  const calls = [];
  const fn = async (url) => {
    calls.push(url);
    const next = answers.shift();
    if (next instanceof Error) throw next;
    return { status: next.status || 200, ok: (next.status || 200) < 400, json: async () => next.body };
  };
  fn.calls = calls;
  return fn;
}

test('the code is read only off GOG’s own redirect', () => {
  assert.deepEqual(gogAuth.codeFromRedirect('https://embed.gog.com/on_login_success?origin=client&code=abcdefgh1234'), { code: 'abcdefgh1234' });
  assert.deepEqual(gogAuth.codeFromRedirect('https://embed.gog.com/on_login_success?error=access_denied'), { error: 'gog-login-refused' });
  assert.equal(gogAuth.codeFromRedirect('https://evil.example/on_login_success?code=abcdefgh1234'), null);
  assert.equal(gogAuth.codeFromRedirect('http://embed.gog.com/on_login_success?code=abcdefgh1234'), null);
  assert.equal(gogAuth.codeFromRedirect('https://embed.gog.com/account?code=abcdefgh1234'), null);
  assert.equal(gogAuth.codeFromRedirect('not a url'), null);
});

test('a pasted sign-in is taken from GOG’s landing address or a bare code, nothing else', () => {
  const code = 'AbC_def-1234567890xyz';
  assert.deepEqual(gogAuth.codeFromPasted(`https://embed.gog.com/on_login_success?origin=client&code=${code}`), { code });
  assert.deepEqual(gogAuth.codeFromPasted(`embed.gog.com/on_login_success?origin=client&code=${code}`), { code }, 'copied without its https://');
  assert.deepEqual(gogAuth.codeFromPasted(`  ${code}\n`), { code }, 'spaces around a bare code');
  for (const bad of [
    `https://evil.example/on_login_success?code=${code}`,
    `http://embed.gog.com/on_login_success?code=${code}`,
    `https://embed.gog.com/account?code=${code}`,
    'https://embed.gog.com/on_login_success?error=access_denied',
    'embed.gog.com/on_login_success',
    'short',
    'two words but long enough',
    `${code}/../x`,
    'x'.repeat(9000),
    '',
    null,
    undefined,
    { code },
  ]) {
    assert.equal(gogAuth.codeFromPasted(bad), null, `refused: ${String(bad).slice(0, 40)}`);
  }
});

test('a token answer is kept only when every field is sound', () => {
  assert.deepEqual(gogAuth.parseToken(tokenBody(), 1000), { accessToken: ACCESS, refreshToken: REFRESH, userId: '48628349957132247', expiresAt: 1000 + 3600e3 });
  assert.equal(gogAuth.parseToken(tokenBody({ user_id: '12a' })), null);
  assert.equal(gogAuth.parseToken(tokenBody({ access_token: 'short' })), null);
  assert.equal(gogAuth.parseToken(tokenBody({ expires_in: -1 })), null);
  assert.equal(gogAuth.parseToken(tokenBody({ refresh_token: 'x y'.repeat(10) })), null);
  assert.equal(gogAuth.parseToken(null), null);
});

test('the session is stored sealed, and refused when no installation key can seal it', () => {
  const options = { userDataDir: tmp };
  gogAuth.writeState(options, { kind: 'aw', userId: '42', accessToken: ACCESS, refreshToken: REFRESH, expiresAt: Date.now() + 3600e3, displayName: 'Tester' });
  const raw = fs.readFileSync(path.join(tmp, 'cfg', 'gog-auth.json'), 'utf8');
  assert.match(raw, /^v2:/);
  assert.equal(raw.includes(ACCESS), false, 'the token never sits in clear on disk');
  assert.deepEqual(gogAuth.status(options), { connected: true, kind: 'aw', displayName: 'Tester', needsReconnect: false });

  const legacy = { encrypt: (s) => `v1:${s}`, decrypt: (s) => s.slice(3) };
  const other = fs.mkdtempSync(path.join(tmp, 'nokey-'));
  assert.throws(() => gogAuth.writeState({ userDataDir: other, cipher: legacy }, { kind: 'aw', userId: '42' }), /gog-no-keyring/);
  assert.equal(fs.existsSync(path.join(other, 'cfg', 'gog-auth.json')), false);

  gogAuth.clear(options);
  assert.deepEqual(gogAuth.status(options), { connected: false });
});

test('a renewal keeps the session only for the same user', async () => {
  const state = { kind: 'aw', userId: '48628349957132247', accessToken: 'o'.repeat(40), refreshToken: 'p'.repeat(40), expiresAt: 0, displayName: 'T' };
  const ok = await gogAuth.refreshSession(fakeFetch([{ body: tokenBody() }]), state);
  assert.equal(ok.ok, true);
  assert.equal(ok.state.accessToken, ACCESS);
  assert.equal(ok.state.refreshToken, REFRESH);
  assert.equal(ok.state.displayName, 'T');

  const fetchOther = fakeFetch([{ body: tokenBody({ user_id: '1' }) }]);
  assert.deepEqual(await gogAuth.refreshSession(fetchOther, state), { ok: false, error: 'gog-reconnect' });
  assert.match(fetchOther.calls[0], /grant_type=refresh_token/);

  assert.equal((await gogAuth.refreshSession(fakeFetch([{ status: 400, body: {} }]), state)).error, 'gog-reconnect');
  assert.equal((await gogAuth.refreshSession(fakeFetch([new Error('offline')]), state)).error, 'gog-unreachable');
});

test('a game token is minted without a new session, and a refusal stays the game’s', async () => {
  const fetchOk = fakeFetch([{ body: tokenBody() }]);
  const res = await gogAuth.gameToken(fetchOk, REFRESH, '50225266424144145', 'f'.repeat(64));
  assert.equal(res.ok, true);
  assert.equal(res.accessToken, ACCESS);
  const url = new URL(fetchOk.calls[0]);
  assert.equal(url.hostname, 'auth.gog.com');
  assert.equal(url.searchParams.get('without_new_session'), '1');
  assert.equal(url.searchParams.get('client_id'), '50225266424144145');

  assert.deepEqual(await gogAuth.gameToken(fakeFetch([{ status: 401, body: {} }]), REFRESH, '5', 'f'.repeat(64)), { ok: false, error: 'gog-game-refused' });
  assert.deepEqual(await gogAuth.gameToken(fakeFetch([]), REFRESH, 'abc', 'f'.repeat(64)), { ok: false, error: 'gog-bad-client' });
});

test('API requests reach GOG hosts only and say why they failed', async () => {
  assert.deepEqual(await gogAuth.apiRequest(fakeFetch([]), 'https://evil.example/x', { token: ACCESS }), { ok: false, error: 'gog-bad-host' });
  const f = fakeFetch([{ body: { username: 'Tester' } }, { status: 401 }, { status: 500, body: null }]);
  assert.deepEqual(await gogAuth.apiRequest(f, 'https://users.gog.com/users/42', { token: ACCESS }), { ok: true, body: { username: 'Tester' } });
  assert.equal((await gogAuth.apiRequest(f, 'https://gameplay.gog.com/x')).error, 'gog-reconnect');
  assert.equal((await gogAuth.apiRequest(f, 'https://gameplay.gog.com/x')).error, 'gog-unreachable');
});
