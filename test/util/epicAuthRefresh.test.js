'use strict';

/*
  A refresh that ends after the user disconnected, or signed in to another account, keeps its tokens
  to itself: written back, they would connect the account again.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const epicAuth = require('../../app/util/epicAuth.js');

const ACCOUNT = '0123456789abcdef0123456789abcdef';
const OTHER = 'fedcba9876543210fedcba9876543210';
const tokenSet = (account, name) => ({ access_token: `access-${name}`, refresh_token: `refresh-${name}`, account_id: account, displayName: name, expires_in: 3600 });

// `during` runs while the refresh request is on its way.
async function refreshWhile(t, during) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-epic-auth-'));
  t.after(() => fs.rmSync(userDataDir, { recursive: true, force: true }));
  const options = { userDataDir, tokenSecret: 'synthetic' };
  const save = (token) => epicAuth.saveEpicTokensEncrypted(path.join(userDataDir, 'epic_tokens.enc'), token, options.tokenSecret);
  await save(tokenSet(ACCOUNT, 'old'));
  t.mock.method(globalThis, 'fetch', async () => {
    await during({ options, save });
    return { status: 200, json: async () => tokenSet(ACCOUNT, 'new') };
  });
  const result = await epicAuth.ensureEpicAccessToken({ ...options, forceRefresh: true }).catch((err) => err);
  return { result, status: await epicAuth.getEpicAuthStatus(options) };
}

test('a refreshed token is kept for the account that asked for it', async (t) => {
  const { result, status } = await refreshWhile(t, async () => {});
  assert.equal(result.access_token, 'access-new');
  assert.deepEqual([status.connected, status.displayName], [true, 'new']);
});

test('a refresh that ends after a disconnect does not connect the account again', async (t) => {
  const { result, status } = await refreshWhile(t, ({ options }) => epicAuth.clearEpicTokens(options));
  assert.equal(result.message, 'epic-token-missing');
  assert.equal(status.connected, false);
});

test('a refresh that ends after another account signed in leaves that account in place', async (t) => {
  const { result, status } = await refreshWhile(t, ({ save }) => save(tokenSet(OTHER, 'other')));
  assert.equal(result.message, 'epic-token-missing');
  assert.equal(status.accountId, OTHER);
});
