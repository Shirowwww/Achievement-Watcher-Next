'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ubisoftAuth = require('../../app/util/ubisoftAuth.js');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ubisoft-auth-'));
after(() => fs.rmSync(temp, { recursive: true, force: true }));

// Synthetic values only: shaped like Ubisoft's, tied to no account.
const USER = '0f1e2d3c-4b5a-4968-8776-655443322110';
const SESSION = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const TICKET = 'ew0KICAidmVyIjogIjEiLAogICJhaWQiOiAidGVzdCIKfQ.synthetic-ticket-0001';
const REMEMBER = 'ew0KICAicm0iOiAidGVzdCIKfQ.synthetic-remember-0001';
const NOW = Date.parse('2026-12-06T12:00:00Z');
const inHours = (h) => new Date(NOW + h * 3600 * 1000).toISOString();

// A reversible stand-in for util/aes.js that writes the sealed format, so a test can read the disk.
const sealing = {
  encrypt: (text) => 'v2:' + Buffer.from(text, 'utf8').toString('base64'),
  decrypt: (text) => Buffer.from(String(text).slice(3), 'base64').toString('utf8'),
};
// What aes.js writes when no installation key exists: a public-key format.
const legacy = { encrypt: (text) => 'legacy:' + text, decrypt: (text) => String(text).slice(7) };

function profile(name, cipher = sealing) {
  const userDataDir = path.join(temp, name);
  fs.mkdirSync(path.join(userDataDir, 'cfg'), { recursive: true });
  return { userDataDir, cipher };
}

const record = (extra = {}) => ({ ticket: TICKET, sessionId: SESSION, userId: USER, nameOnPlatform: 'Tester', expiration: inHours(3), ...extra });

// A fetch stand-in answering each call from a list and recording what was asked.
function fakeFetch(answers) {
  const calls = [];
  const impl = async (url, init = {}) => {
    calls.push({ url, init });
    const next = answers.shift();
    if (!next) throw new Error('unexpected call');
    if (next instanceof Error) throw next;
    return { ok: next.status >= 200 && next.status < 300, status: next.status, json: async () => next.body };
  };
  return { impl, calls };
}

test('the page storage becomes a session with its remember-me ticket', () => {
  const session = ubisoftAuth.sessionFromStorage({
    PRODloginData: JSON.stringify(record()),
    PRODrememberMe: JSON.stringify({ rememberMeTicket: REMEMBER }),
  });
  assert.equal(session.ticket, TICKET);
  assert.equal(session.userId, USER);
  assert.equal(session.displayName, 'Tester');
  assert.equal(session.rememberMeTicket, REMEMBER);
  assert.equal(session.expiresAt, NOW + 3 * 3600 * 1000);
});

test('storage that is missing, malformed or carries a bad field gives no session', () => {
  assert.equal(ubisoftAuth.sessionFromStorage({ PRODloginData: null }), null);
  assert.equal(ubisoftAuth.sessionFromStorage({ PRODloginData: '{not json' }), null);
  assert.equal(ubisoftAuth.sessionFromStorage({ PRODloginData: JSON.stringify(record({ ticket: 'short' })) }), null);
  assert.equal(ubisoftAuth.sessionFromStorage({ PRODloginData: JSON.stringify(record({ sessionId: 'x"; alert(1)' })) }), null);
  assert.equal(ubisoftAuth.sessionFromStorage({ PRODloginData: JSON.stringify(record({ expiration: 'soon' })) }), null);
});

test('the display name loses control characters and is cut to 64 characters', () => {
  const session = ubisoftAuth.parseSession(record({ nameOnPlatform: 'A\u0007B' + 'x'.repeat(100) }));
  assert.equal(session.displayName.startsWith('AB'), true);
  assert.equal(session.displayName.length, 64);
});

test('a stored session reaches the disk only sealed and reads back', () => {
  const options = profile('roundtrip');
  ubisoftAuth.writeState(options, { userId: USER, displayName: 'Tester', ticket: TICKET, sessionId: SESSION, expiresAt: NOW });
  const onDisk = fs.readFileSync(path.join(options.userDataDir, 'cfg', 'ubisoft-auth.json'), 'utf8');
  assert.equal(onDisk.includes(TICKET), false);
  assert.equal(ubisoftAuth.readState(options).ticket, TICKET);
  assert.deepEqual(ubisoftAuth.status(options), { connected: true, displayName: 'Tester', needsReconnect: false });
});

test('a session is not written when only the public legacy key could seal it', () => {
  const options = profile('nokeyring', legacy);
  assert.throws(() => ubisoftAuth.writeState(options, { userId: USER, ticket: TICKET }), { code: 'ubisoft-no-keyring' });
  assert.equal(fs.existsSync(path.join(options.userDataDir, 'cfg', 'ubisoft-auth.json')), false);
});

test('clearing the sign-in deletes the file and reads as not connected', () => {
  const options = profile('clear');
  ubisoftAuth.writeState(options, { userId: USER, ticket: TICKET });
  ubisoftAuth.clear(options);
  assert.deepEqual(ubisoftAuth.status(options), { connected: false });
});

test('a live ticket is re-issued for the client application and kept with the remember-me ticket', async () => {
  const fake = fakeFetch([{ status: 200, body: record({ ticket: TICKET + 'b', expiration: inHours(4) }) }]);
  const state = { ...ubisoftAuth.parseSession(record()), rememberMeTicket: REMEMBER };
  const res = await ubisoftAuth.openSession(fake.impl, state, { now: NOW });
  assert.equal(res.ok, true);
  assert.equal(res.state.ticket, TICKET + 'b');
  assert.equal(res.state.rememberMeTicket, REMEMBER);
  assert.equal(fake.calls.length, 1);
  assert.equal(fake.calls[0].init.method, 'PUT');
  assert.equal(fake.calls[0].init.headers.Authorization, `ubi_v1 t=${TICKET}`);
  assert.equal(fake.calls[0].init.headers['Ubi-AppId'], ubisoftAuth.APP_ID);
});

test('an expired ticket is renewed from the remember-me ticket, then re-issued', async () => {
  const fake = fakeFetch([
    { status: 200, body: record({ ticket: TICKET + 'r', rememberMeTicket: REMEMBER + 'n' }) },
    { status: 200, body: record({ ticket: TICKET + 'c' }) },
  ]);
  const state = { ...ubisoftAuth.parseSession(record({ expiration: inHours(-1) })), rememberMeTicket: REMEMBER };
  const res = await ubisoftAuth.openSession(fake.impl, state, { now: NOW });
  assert.equal(res.ok, true);
  assert.equal(fake.calls[0].init.method, 'POST');
  assert.equal(fake.calls[0].init.headers.Authorization, `rm_v1 t=${REMEMBER}`);
  assert.equal(res.state.ticket, TICKET + 'c');
  assert.equal(res.state.rememberMeTicket, REMEMBER + 'n');
});

test('a refused ticket falls back to the remember-me ticket', async () => {
  const fake = fakeFetch([{ status: 401 }, { status: 200, body: record({ ticket: TICKET + 'r' }) }, { status: 200, body: record({ ticket: TICKET + 'c' }) }]);
  const state = { ...ubisoftAuth.parseSession(record()), rememberMeTicket: REMEMBER };
  const res = await ubisoftAuth.openSession(fake.impl, state, { now: NOW });
  assert.equal(res.ok, true);
  assert.equal(res.state.ticket, TICKET + 'c');
  assert.equal(res.state.rememberMeTicket, REMEMBER);
});

test('an expired ticket with no remember-me ticket asks for a new sign-in without a request', async () => {
  const fake = fakeFetch([]);
  const res = await ubisoftAuth.openSession(fake.impl, ubisoftAuth.parseSession(record({ expiration: inHours(-1) })), { now: NOW });
  assert.deepEqual(res, { ok: false, error: 'ubisoft-reconnect' });
  assert.equal(fake.calls.length, 0);
});

test('a refused remember-me ticket asks for a new sign-in', async () => {
  const fake = fakeFetch([{ status: 401 }]);
  const state = { ...ubisoftAuth.parseSession(record({ expiration: inHours(-1) })), rememberMeTicket: REMEMBER };
  const res = await ubisoftAuth.openSession(fake.impl, state, { now: NOW });
  assert.equal(res.error, 'ubisoft-reconnect');
});

test('a network failure is not taken for a refused sign-in', async () => {
  const fake = fakeFetch([new Error('offline')]);
  const res = await ubisoftAuth.openSession(fake.impl, ubisoftAuth.parseSession(record()), { now: NOW });
  assert.equal(res.error, 'ubisoft-unreachable');
});

test('a renewal answering for another account is refused', async () => {
  const fake = fakeFetch([{ status: 200, body: record({ userId: '11111111-2222-4333-8444-555555555555' }) }]);
  const res = await ubisoftAuth.openSession(fake.impl, ubisoftAuth.parseSession(record()), { now: NOW });
  assert.equal(res.error, 'ubisoft-reconnect');
});

test('requests go only to the ubiservices hosts over https', async () => {
  const fake = fakeFetch([]);
  assert.equal((await ubisoftAuth.apiRequest(fake.impl, 'https://evil.example/v1')).error, 'ubisoft-bad-host');
  assert.equal((await ubisoftAuth.apiRequest(fake.impl, 'http://public-ubiservices.ubi.com/v1')).error, 'ubisoft-bad-host');
  assert.equal(fake.calls.length, 0);
});
