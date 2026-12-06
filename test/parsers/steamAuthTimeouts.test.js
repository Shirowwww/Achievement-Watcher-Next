'use strict';

// A hung Steam host must not leave an IPC handler pending forever: every call carries a deadline.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const steamAuth = require('../../app/util/steamAuth.js');

const STEAMID = '76561198000000001';

// A session whose fetch records the init it was given, then refuses so the caller stops there.
function recordingSession() {
  const inits = [];
  return {
    inits,
    fetch: async (url, init) => {
      inits.push(init || {});
      return { ok: false, status: 503 };
    },
  };
}

const hasDeadline = (init) => init.signal instanceof AbortSignal && !init.signal.aborted;

test('the ajaxrefresh call carries a deadline', async () => {
  const session = recordingSession();
  await assert.rejects(steamAuth.refreshViaSite(session));
  assert.equal(session.inits.length, 1);
  assert.ok(hasDeadline(session.inits[0]));
});

test('the finalizelogin call carries a deadline', async () => {
  const session = recordingSession();
  await assert.rejects(steamAuth.refreshWebSession(session, 'nonce', STEAMID));
  assert.equal(session.inits.length, 1);
  assert.ok(hasDeadline(session.inits[0]));
});

test('the persona reads, through the public API and through the profile page, carry a deadline', async () => {
  const session = recordingSession();
  const apiInits = [];
  const fetchImpl = async (url, init) => {
    apiInits.push(init || {});
    return { ok: false, status: 503 };
  };
  assert.equal(await steamAuth.fetchPersona('T', STEAMID, { fetchImpl, session }), '');
  assert.equal(apiInits.length, 1);
  assert.ok(hasDeadline(apiInits[0]));
  assert.equal(session.inits.length, 1);
  assert.ok(hasDeadline(session.inits[0]));
});
