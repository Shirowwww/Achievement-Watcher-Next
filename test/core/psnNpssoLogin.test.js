'use strict';

/*
  The PlayStation way in for users whose sign-in window Sony turns away (#257): the NPSSO pasted
  from their own browser. The real ipcMain handler runs here against a stubbed Electron and a
  stubbed signIn, so nothing reaches Sony.
*/

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const appDir = path.join(__dirname, '..', '..', 'app');
const psnAuth = require(path.join(appDir, 'util', 'psnAuth.js'));

const NPSSO = 'Ab3'.repeat(21) + 'Z';
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-psn-npsso-'));
after(() => fs.rmSync(userData, { recursive: true, force: true }));

const handlers = new Map();
const logged = [];
const originalLoad = Module._load;
Module._load = function withFakeElectron(request, parent, isMain) {
  if (request !== 'electron') return originalLoad.call(this, request, parent, isMain);
  return {
    app: { getAppPath: () => appDir },
    ipcMain: { handle: (channel, fn) => handlers.set(channel, fn), on() {} },
    BrowserWindow: function BrowserWindow() {},
    session: {},
  };
};
const accounts = require(path.join(appDir, 'electron', 'accounts.js'));
Module._load = originalLoad;
accounts.register({
  userData,
  debug: { log: (line) => logged.push(String(line)) },
  t: (_key, english) => english,
  appSecret: () => '',
  getConfig: () => null,
  getMainWindow: () => null,
});

const realSignIn = psnAuth.signIn;
after(() => {
  psnAuth.signIn = realSignIn;
});

// Replaces signIn for one call and records what it was given.
function stubSignIn(result) {
  const calls = [];
  psnAuth.signIn = async (npsso, options) => {
    calls.push({ npsso, options });
    return result;
  };
  return calls;
}

const login = (input) => handlers.get('psn:login-npsso')({}, input);

test('the pasted code is read bare or as the whole JSON Sony shows, and nothing else', () => {
  assert.equal(psnAuth.npssoFromInput(NPSSO), NPSSO);
  assert.equal(psnAuth.npssoFromInput(`  ${NPSSO}\n`), NPSSO);
  assert.equal(psnAuth.npssoFromInput(`{"npsso":"${NPSSO}"}`), NPSSO);
  assert.equal(psnAuth.npssoFromInput(`\n{ "npsso": "${NPSSO}" }\n`), NPSSO);

  assert.equal(psnAuth.npssoFromInput(NPSSO.slice(1)), '', 'one character short');
  assert.equal(psnAuth.npssoFromInput(NPSSO + 'a'), '', 'one character long');
  assert.equal(psnAuth.npssoFromInput(`${NPSSO.slice(0, 63)}!`), '', 'a character Sony never uses');
  assert.equal(psnAuth.npssoFromInput(`{"npsso":"short"}`), '');
  assert.equal(psnAuth.npssoFromInput(`{"npsso":${JSON.stringify(NPSSO)}`), '', 'cut JSON');
  assert.equal(psnAuth.npssoFromInput(`{"other":"${NPSSO}"}`), '');
  assert.equal(psnAuth.npssoFromInput(`npsso=${NPSSO}`), '');
  assert.equal(psnAuth.npssoFromInput(`${' '.repeat(2000)}${NPSSO}`), '', 'oversized input is not even trimmed');
  for (const value of [undefined, null, 42, {}, [NPSSO], '']) assert.equal(psnAuth.npssoFromInput(value), '');
});

test('a bare code and a pasted JSON each sign in once, through the stored-session path', async () => {
  for (const input of [NPSSO, `{"npsso":"${NPSSO}"}`]) {
    const calls = stubSignIn({ ok: true });
    assert.deepEqual(await login(input), { ok: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].npsso, NPSSO);
    assert.equal(calls[0].options.userDataDir, userData);
  }
  assert.equal(logged.at(-1), '[psn] account connected');
});

test('garbage or a wrong length is refused without asking Sony', async () => {
  for (const input of ['hello', NPSSO.slice(2), `${NPSSO}xx`, '{"npsso":', undefined, { npsso: NPSSO }]) {
    const calls = stubSignIn({ ok: true });
    assert.deepEqual(await login(input), { ok: false, error: 'psn-npsso-invalid' });
    assert.equal(calls.length, 0);
  }
  assert.equal(logged.at(-1), '[psn] sign-in failed: psn-npsso-invalid');
});

test('a code Sony refuses comes back as its error code, and a throwing sign-in does not reject', async () => {
  stubSignIn({ ok: false, error: 'psn-code-refused' });
  assert.deepEqual(await login(NPSSO), { ok: false, error: 'psn-code-refused' });
  assert.equal(logged.at(-1), '[psn] sign-in failed: psn-code-refused');

  psnAuth.signIn = async () => {
    throw new Error('psn-unreachable');
  };
  assert.deepEqual(await login(NPSSO), { ok: false, error: 'psn-unreachable' });
});

test('the code never reaches the log, whatever happened', () => {
  assert.ok(logged.length > 0);
  for (const line of logged) assert.ok(!line.includes(NPSSO) && !line.includes(NPSSO.slice(0, 16)), `logged: ${line}`);
});

test('the card sends the code once, clears the field, and opens Sony in the browser only', () => {
  const settings = fs.readFileSync(path.join(appDir, 'ui', 'settings.js'), 'utf8');
  const html = fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8');
  const card = html.slice(html.indexOf('<div id="psn-connect"'), html.indexOf('<!-- Rockstar Games account'));

  assert.match(card, /<input id="psn-npsso-input" type="password"[^>]*autocomplete="off"/);
  const submit = settings.slice(settings.indexOf("npssoSubmit.off('click')"));
  const body = submit.slice(0, submit.indexOf('\n      });'));
  assert.ok(body.indexOf("npssoInput.val('')") < body.indexOf("invoke('psn:login-npsso', code)"), 'the field is emptied before the code leaves');
  assert.doesNotMatch(body, /debug\.log|console\./, 'nothing in the page logs it');
  assert.match(body, /await onConnected\(\)/, 'a success runs what the window path runs');
  assert.match(settings, /if \(res\.ok\) await onConnected\(\);/);
  assert.match(settings, /openExternalSafe\(remote\.shell, require\(path\.join\(appPath, 'util\/psnAuth\.js'\)\)\.SSOCOOKIE_URL\)/);
  assert.equal(psnAuth.SSOCOOKIE_URL, 'https://ca.account.sony.com/api/v1/ssocookie');
});
