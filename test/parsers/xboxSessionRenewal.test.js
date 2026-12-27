'use strict';

/*
  What a renewal of the Xbox session leaves on disk. Only Microsoft refusing the account ends it: a
  PC that is offline when the background import runs keeps it, and a disconnect is never undone.
*/

const { test, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { makeTempDir } = require('../helpers/tempDir');

process.env.AW_SECRET = 'ab'.repeat(32);
const xboxPc = require('../../app/parser/xboxPc.js');

const expired = (xuid = '1000000000000001') => ({ clientId: 'synthetic', refreshToken: `refresh-${xuid}`, accessToken: 'a', xstsToken: 'old', xstsExpiresAt: Date.now() - 1000, xuid, uhs: 'uhs', gamertag: 'Tester' });
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const realFetch = globalThis.fetch;
after(() => {
  globalThis.fetch = realFetch;
});
beforeEach(() => {
  xboxPc.setUserDataPath(makeTempDir('aw-xbox-renewal-'));
  xboxPc.saveAuth(expired());
});

// Microsoft renews the token, then Xbox Live hands out a session for the same account.
async function renewing(url) {
  if (String(url).includes('login.live.com')) return json(200, { access_token: 'a2', refresh_token: 'refresh-new', expires_in: 3600 });
  if (String(url).includes('user.auth.xboxlive.com')) return json(200, { Token: 'user' });
  return json(200, { Token: 'new', NotAfter: new Date(Date.now() + 3600000).toISOString(), DisplayClaims: { xui: [{ xid: '1000000000000001', uhs: 'uhs', gtg: 'Tester' }] } });
}

test('a renewed session replaces the stored one', async () => {
  globalThis.fetch = renewing;
  assert.equal((await xboxPc.ensureXboxDirectSession()).xstsToken, 'new');
  assert.equal(xboxPc.loadAuth().refreshToken, 'refresh-new');
});

test('no network, or Microsoft being down, keeps the account connected', async () => {
  for (const outage of [async () => Promise.reject(new TypeError('fetch failed')), async () => json(503, {})]) {
    globalThis.fetch = outage;
    await assert.rejects(xboxPc.ensureXboxDirectSession());
    assert.equal(xboxPc.status().connected, true);
  }
});

test('a refresh token Microsoft refuses disconnects the account', async () => {
  globalThis.fetch = async () => json(400, { error: 'invalid_grant' });
  await assert.rejects(xboxPc.ensureXboxDirectSession());
  assert.equal(xboxPc.status().connected, false);
});

test('a renewal that ends after a disconnect does not connect the account again', async () => {
  globalThis.fetch = async (url) => {
    xboxPc.clearAuth();
    return renewing(url);
  };
  await assert.rejects(xboxPc.ensureXboxDirectSession(), /xbox-pc-microsoft-login-required/);
  assert.equal(xboxPc.status().connected, false);
});

test('a renewal that ends after another account signed in leaves that account in place', async () => {
  for (const answer of [renewing, async () => json(400, { error: 'invalid_grant' })]) {
    xboxPc.saveAuth(expired());
    globalThis.fetch = async (url) => {
      xboxPc.saveAuth(expired('1000000000000002'));
      return answer(url);
    };
    await assert.rejects(xboxPc.ensureXboxDirectSession());
    assert.equal(xboxPc.loadAuth().xuid, '1000000000000002');
  }
});
