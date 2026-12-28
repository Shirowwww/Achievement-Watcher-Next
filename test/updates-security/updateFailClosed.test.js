'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { mainProcessSource } = require('../helpers/mainProcessSource');

const appRoot = path.join(__dirname, '..', '..', 'app');
const links = require(path.join(appRoot, 'util', 'links.js'));
const { verifyPendingInstaller, sha512OfFile } = require(path.join(appRoot, 'util', 'pendingInstallerGuard.js'));

test('an unsigned installer is refused with the manual-download hint', async () => {
  const { verifyUpdateCodeSignature } = require(path.join(appRoot, 'util', 'updateSignature.js'));
  const signed = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'authenticode', 'dual-signed.bin'));
  const securityEntry = signed.readUInt32LE(60) + 24 + 112 + 32;
  const unsigned = Buffer.from(signed.subarray(0, signed.readUInt32LE(securityEntry)));
  unsigned.fill(0, securityEntry, securityEntry + 8);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-unsigned-'));
  try {
    const file = path.join(dir, 'setup.exe');
    fs.writeFileSync(file, unsigned);
    const result = await verifyUpdateCodeSignature(['Shirow'], file);
    assert.match(result, /^installer is not signed\./);
    assert.ok(result.includes(links.releases), result);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the pending-installer guard passes a file that verifies and keeps its digest', async () => {
  const hashes = ['aa', 'aa'];
  const result = await verifyPendingInstaller({
    file: 'setup.exe',
    publisherNames: ['Shirow'],
    verify: async () => null,
    hash: async () => hashes.shift(),
  });
  assert.deepEqual(result, { ok: true, digest: 'aa' });
});

test('the guard refuses when the signature check refuses, without hashing again', async () => {
  let hashed = 0;
  const result = await verifyPendingInstaller({
    file: 'setup.exe',
    publisherNames: ['Shirow'],
    verify: async () => 'installer is not signed. Download the release manually',
    hash: async () => ++hashed,
  });
  assert.equal(result.ok, false);
  assert.match(result.reason, /not signed/);
  assert.equal(hashed, 1);
});

test('the guard refuses a file swapped while it was being verified', async () => {
  const hashes = ['aa', 'bb'];
  const result = await verifyPendingInstaller({ file: 'setup.exe', publisherNames: ['Shirow'], verify: async () => null, hash: async () => hashes.shift() });
  assert.equal(result.ok, false);
  assert.match(result.reason, /changed while it was being verified/);
});

test('the guard refuses a file that no longer matches the digest recorded at download', async () => {
  let verified = false;
  const result = await verifyPendingInstaller({
    file: 'setup.exe',
    publisherNames: ['Shirow'],
    expectedDigest: 'aa',
    verify: async () => {
      verified = true;
      return null;
    },
    hash: async () => 'bb',
  });
  assert.equal(result.ok, false);
  assert.match(result.reason, /changed after it was verified/);
  assert.equal(verified, false);
});

test('the guard fails closed without a file, a publisher, or when verification throws', async () => {
  const verify = async () => null;
  const hash = async () => 'aa';
  assert.equal((await verifyPendingInstaller({ file: '', publisherNames: ['Shirow'], verify, hash })).ok, false);
  assert.equal((await verifyPendingInstaller({ file: 'x', publisherNames: [], verify, hash })).ok, false);
  const thrown = await verifyPendingInstaller({
    file: 'x',
    publisherNames: ['Shirow'],
    verify: async () => {
      throw new Error('boom');
    },
    hash,
  });
  assert.equal(thrown.ok, false);
  assert.ok(thrown.reason.includes(links.releases));
});

test('sha512OfFile hashes the real bytes', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-guard-'));
  try {
    const file = path.join(dir, 'a.bin');
    fs.writeFileSync(file, 'abc');
    assert.equal(
      await sha512OfFile(file),
      'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f'
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('every signature check of an update trusts the keys of the channel it was offered on', () => {
  // The re-check of the downloaded file once ran with the stable keys only, so every nightly refused
  // the next one as "signed by an unknown certificate".
  const init = mainProcessSource();
  const calls = [...init.matchAll(/(?<![.\w])verifyUpdateCodeSignature\(/g)].map((m) => init.slice(m.index, init.indexOf('\n', m.index)));
  assert.equal(calls.length, 2, 'electron-updater\'s check and the pending installer re-check');
  for (const call of calls) assert.match(call, /\{ channel: checkedUpdateChannel \}/);
});

test('the updater checks the cached installer on download and again right before it runs', () => {
  const init = mainProcessSource();
  const downloaded = init.slice(init.indexOf('async function onUpdateDownloaded('));
  assert.match(downloaded.slice(0, 900), /checkPendingInstaller\(info\.downloadedFile, null\)[\s\S]*rejectPendingInstaller/);
  const install = init.slice(init.indexOf('async function startUpdateInstall('));
  const body = install.slice(0, install.indexOf('\n}\n'));
  const recheck = body.indexOf('if (updateIsSignedInstaller && !(await installerStillVerified())) return;');
  const quit = body.indexOf('startWindowsInstaller(');
  assert.match(init, /async function installerStillVerified\(\) \{[\s\S]{0,400}checkPendingInstaller\(held\.file, held\.digest\)[\s\S]{0,250}return false;/);
  assert.ok(recheck > 0 && quit > recheck, 'the digest recorded at download must be re-checked before quitAndInstall');
  assert.match(init, /async function rejectPendingInstaller[\s\S]*helper\.clear\(\)[\s\S]*fs\.promises\.rm\(file[\s\S]*notifyUpdateError/);
});
