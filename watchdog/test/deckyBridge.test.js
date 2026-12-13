'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');

const { createBridge, privateDirProblem, PROTOCOL, FOLDER, DESCRIPTOR } = require('../decky/bridge.js');

const UID = 1000;

function fakeStat({ dir = true, link = false, uid = UID, mode = 0o700 } = {}) {
  return { isDirectory: () => dir, isSymbolicLink: () => link, isSocket: () => false, uid, mode: (dir ? 0o040000 : 0o100000) | mode };
}

// Real existence, with the owner and mode a Linux runtime directory would report.
function lstatAs(overrides = {}) {
  return (file) => {
    const real = fs.lstatSync(file);
    const forced = overrides[path.resolve(file)];
    return forced || fakeStat({ dir: real.isDirectory() });
  };
}

function tempRuntime(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-decky-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const pipeName = () => (process.platform === 'win32' ? () => `\\\\.\\pipe\\aw-decky-test-${crypto.randomUUID()}` : undefined);

function ask(endpoint, line) {
  return new Promise((resolve) => {
    const socket = net.connect(endpoint);
    let data = '';
    socket.on('data', (chunk) => (data += chunk));
    socket.on('error', () => resolve({ closed: true, data }));
    socket.on('close', () => resolve({ closed: true, data }));
    socket.write(line + '\n');
  });
}

function readDescriptor(runtime) {
  return JSON.parse(fs.readFileSync(path.join(runtime, FOLDER, DESCRIPTOR), 'utf8'));
}

test('a folder is trusted only when it is a real directory of this user closed to everyone else', () => {
  assert.equal(privateDirProblem(fakeStat(), UID), '');
  assert.equal(privateDirProblem(null, UID), 'missing');
  assert.equal(privateDirProblem(fakeStat({ uid: 0 }), UID), 'foreign-owner');
  assert.equal(privateDirProblem(fakeStat({ mode: 0o755 }), UID), 'open-permissions');
  assert.equal(privateDirProblem(fakeStat({ mode: 0o770 }), UID), 'open-permissions');
  assert.equal(privateDirProblem(fakeStat({ link: true }), UID), 'symbolic-link');
  assert.equal(privateDirProblem(fakeStat({ dir: false }), UID), 'not-a-directory');
});

for (const [label, stat] of [
  ['owned by another user', fakeStat({ uid: 0 })],
  ['readable by others', fakeStat({ mode: 0o755 })],
  ['a symbolic link', fakeStat({ link: true })],
]) {
  test(`no bridge and no token on disk when the runtime directory is ${label}`, async (t) => {
    const runtime = tempRuntime(t);
    const bridge = createBridge({ handlers: {}, runtimeDir: runtime, uid: UID, lstat: lstatAs({ [path.resolve(runtime)]: stat }), endpointFor: pipeName() });
    await assert.rejects(bridge.start(), /cannot be trusted/);
    assert.equal(fs.existsSync(path.join(runtime, FOLDER, DESCRIPTOR)), false);
  });
}

test('a bridge folder another user planted is refused', async (t) => {
  const runtime = tempRuntime(t);
  fs.mkdirSync(path.join(runtime, FOLDER));
  const lstat = lstatAs({ [path.resolve(runtime, FOLDER)]: fakeStat({ uid: 0 }) });
  const bridge = createBridge({ handlers: {}, runtimeDir: runtime, uid: UID, lstat, endpointFor: pipeName() });
  await assert.rejects(bridge.start(), /foreign-owner/);
});

test('without the token a request gets no answer at all; with it, the handler answers', async (t) => {
  const runtime = tempRuntime(t);
  const bridge = createBridge({ handlers: { games: () => [{ id: '1', name: 'Portal' }] }, runtimeDir: runtime, uid: UID, lstat: lstatAs(), endpointFor: pipeName() });
  await bridge.start();
  t.after(() => bridge.stop());
  const { socket, token, protocol } = readDescriptor(runtime);
  assert.equal(protocol, PROTOCOL);
  assert.match(token, /^[0-9a-f]{64}$/);

  const wrong = await ask(socket, JSON.stringify({ protocol: PROTOCOL, token: 'f'.repeat(64), method: 'games' }));
  assert.deepEqual(wrong, { closed: true, data: '' });
  const missing = await ask(socket, JSON.stringify({ protocol: PROTOCOL, method: 'games' }));
  assert.equal(missing.data, '');

  const right = await ask(socket, JSON.stringify({ protocol: PROTOCOL, token, method: 'games' }));
  assert.deepEqual(JSON.parse(right.data), { ok: true, protocol: PROTOCOL, result: [{ id: '1', name: 'Portal' }] });
});

test('another protocol version or an unknown command is answered with an error, never run', async (t) => {
  const runtime = tempRuntime(t);
  let ran = 0;
  const bridge = createBridge({ handlers: { games: () => ++ran }, runtimeDir: runtime, uid: UID, lstat: lstatAs(), endpointFor: pipeName() });
  await bridge.start();
  t.after(() => bridge.stop());
  const { socket, token } = readDescriptor(runtime);
  const old = JSON.parse((await ask(socket, JSON.stringify({ protocol: PROTOCOL + 1, token, method: 'games' }))).data);
  assert.equal(old.ok, false);
  assert.match(old.error, /protocol-mismatch/);
  const unknown = JSON.parse((await ask(socket, JSON.stringify({ protocol: PROTOCOL, token, method: 'toString' }))).data);
  assert.equal(unknown.error, 'unsupported-command');
  assert.equal(ran, 0);
});

test('stopping removes the token it wrote', async (t) => {
  const runtime = tempRuntime(t);
  const bridge = createBridge({ handlers: {}, runtimeDir: runtime, uid: UID, lstat: lstatAs(), endpointFor: pipeName() });
  await bridge.start();
  bridge.stop();
  assert.equal(fs.existsSync(path.join(runtime, FOLDER, DESCRIPTOR)), false);
});

test('on Linux the folder, the socket and bridge.json are closed to other users', { skip: process.platform !== 'linux' && 'Linux-only' }, async (t) => {
  const runtime = tempRuntime(t);
  fs.chmodSync(runtime, 0o700);
  const bridge = createBridge({ handlers: {}, runtimeDir: runtime });
  await bridge.start();
  t.after(() => bridge.stop());
  const mode = (file) => fs.statSync(file).mode & 0o777;
  assert.equal(mode(path.join(runtime, FOLDER)), 0o700);
  assert.equal(mode(path.join(runtime, FOLDER, DESCRIPTOR)), 0o600);
  assert.equal(mode(readDescriptor(runtime).socket), 0o600);
});
