'use strict';

/*
  The generator's 2026_12_26 release has one archive per processor, ARM64 first in the list, and AW
  took the first. A download GitHub cut ("socket hang up") also failed the whole step, with a working
  older release cached beside it, and Settings called it a failed Steam sign-in.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

const request = require(path.join(__dirname, '..', '..', 'app', 'node_modules', 'request-zero'));
const gen = require('../../app/parser/genEmuConfig.js');
const { TOOL_NAME, pickAsset, isForeignArm } = gen._internal;

const assets = (...names) => names.map((name) => ({ name, browser_download_url: `https://example.test/${name}` }));
const BY_PROCESSOR = assets(
  'generate_emu_config-linux-arm64.tar.bz2',
  'generate_emu_config-linux-x64.tar.bz2',
  'generate_emu_config-linux-x86.tar.bz2',
  'generate_emu_config-win-arm64.zip',
  'generate_emu_config-win-x64.zip',
  'generate_emu_config-win-x86.zip'
);
const BY_SYSTEM = assets('gen_emu_cfg-Linux-Release.tar.bz2', 'gen_emu_cfg-Windows-Release.7z');
const picked = (list, windows, arch) => pickAsset(list, { windows, arch })?.name;

test('the archive of this system and processor is taken, whatever the order', () => {
  assert.equal(picked(BY_PROCESSOR, true, 'x64'), 'generate_emu_config-win-x64.zip');
  assert.equal(picked(BY_PROCESSOR, true, 'ia32'), 'generate_emu_config-win-x86.zip');
  assert.equal(picked(BY_PROCESSOR, true, 'arm64'), 'generate_emu_config-win-arm64.zip');
  assert.equal(picked(BY_PROCESSOR, false, 'x64'), 'generate_emu_config-linux-x64.tar.bz2');
});

test('a release with one archive per system still works', () => {
  assert.equal(picked(BY_SYSTEM, true, 'x64'), 'gen_emu_cfg-Windows-Release.7z');
  assert.equal(picked(BY_SYSTEM, false, 'x64'), 'gen_emu_cfg-Linux-Release.tar.bz2');
  assert.equal(picked(assets('generate_emu_config-win-arm64.zip', 'tool-darwin-x64.zip'), true, 'x64'), undefined);
});

function peFile(machine) {
  const image = Buffer.alloc(512);
  image.write('MZ', 0, 'latin1');
  image.writeUInt32LE(0x80, 0x3c);
  image.write('PE\0\0', 0x80, 'latin1');
  image.writeUInt16LE(machine, 0x84);
  return image;
}

function elfFile(machine) {
  const image = Buffer.alloc(64);
  image.writeUInt32BE(0x7f454c46, 0);
  image.writeUInt16LE(machine, 18);
  return image;
}

function install(cacheDir, tag, content) {
  const dir = path.join(cacheDir, tag, 'generate_emu_config');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, TOOL_NAME), content);
}

test('an ARM64 build is recognised, in either executable format', () => {
  const dir = makeTempDir('aw-genemu-arch-');
  const is = (name, content, arch) => {
    fs.writeFileSync(path.join(dir, name), content);
    return isForeignArm(path.join(dir, name), arch);
  };
  assert.equal(is('arm.exe', peFile(0xaa64), 'x64'), true);
  assert.equal(is('arm', elfFile(183), 'x64'), true);
  assert.equal(is('arm.exe', peFile(0xaa64), 'arm64'), false);
  assert.equal(is('x64.exe', peFile(0x8664), 'x64'), false);
  assert.equal(is('x64', elfFile(62), 'x64'), false);
  assert.equal(is('short', Buffer.from('MZ'), 'x64'), false);
});

function withGitHub(t, { download }) {
  t.mock.method(request, 'getJson', async () => ({ tag_name: 'new', assets: [...BY_PROCESSOR, ...BY_SYSTEM] }));
  t.mock.method(request, 'download', download);
}
const hangUp = async () => {
  throw new Error('socket hang up');
};

test('a cut download falls back on the release already there', async (t) => {
  withGitHub(t, { download: hangUp });
  const cacheDir = makeTempDir('aw-genemu-cut-');
  install(cacheDir, 'old', 'MZ');
  fs.writeFileSync(path.join(cacheDir, 'latest.txt'), 'old');
  assert.equal((await gen.ensureGenerateEmuConfig({ cacheDir })).tag, 'old');
  // A blocked GitHub would otherwise cost minutes of retries on every game being fixed.
  assert.equal((await gen.ensureGenerateEmuConfig({ cacheDir })).tag, 'old');
  assert.equal(request.download.mock.callCount(), 1);
});

// The releases before 2026_12_26 sign in through servers Steam no longer answers on.
test('a check made before the WebSocket release does not keep the older tool for a week', async (t) => {
  withGitHub(t, { download: hangUp });
  const cacheDir = makeTempDir('aw-genemu-tcp-');
  install(cacheDir, 'old', 'MZ');
  fs.writeFileSync(path.join(cacheDir, 'latest.txt'), 'old');
  t.mock.method(Date, 'now', () => Date.UTC(2026, 11, 27));
  fs.writeFileSync(path.join(cacheDir, '.last-check'), String(Date.UTC(2026, 11, 25)));
  await gen.ensureGenerateEmuConfig({ cacheDir });
  assert.equal(request.getJson.mock.callCount(), 1, 'GitHub is asked again');
  await gen.ensureGenerateEmuConfig({ cacheDir });
  assert.equal(request.getJson.mock.callCount(), 1, 'once');
});

test('with nothing to fall back on, the error names GitHub', async (t) => {
  withGitHub(t, { download: hangUp });
  await assert.rejects(gen.ensureGenerateEmuConfig({ cacheDir: makeTempDir('aw-genemu-none-') }), /download generate_emu_config from GitHub: socket hang up/);
});

test('an ARM64 build an earlier version downloaded is not used, nor kept as the latest', { skip: process.arch === 'arm64' }, async (t) => {
  const cacheDir = makeTempDir('aw-genemu-arm-');
  install(cacheDir, 'new', process.platform === 'win32' ? peFile(0xaa64) : elfFile(183));
  fs.writeFileSync(path.join(cacheDir, 'latest.txt'), 'new');
  fs.writeFileSync(path.join(cacheDir, '.last-check'), String(Date.now()));
  let asked = '';
  withGitHub(t, {
    download: async (url) => {
      asked = url;
      return hangUp();
    },
  });
  await assert.rejects(gen.ensureGenerateEmuConfig({ cacheDir }), /GitHub/);
  assert.match(asked, /x64/);
});

test('only a release GitHub says does not exist is remembered as missing', async (t) => {
  const cacheDir = makeTempDir('aw-genemu-unmatched-');
  t.after(() => fs.rmSync(cacheDir, { recursive: true, force: true }));
  const dir = path.join(cacheDir, 'old', 'generate_emu_config');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, TOOL_NAME), 'MZ');
  const remembered = () => fs.existsSync(path.join(cacheDir, '.unmatched-tags'));
  let code = 'ETIMEDOUT';
  t.mock.method(request, 'getJson', async () => {
    throw Object.assign(new Error('refused'), { code });
  });
  for (code of ['ETIMEDOUT', 403]) {
    assert.equal((await gen.ensureGenerateEmuConfig({ cacheDir, preferredTag: 'matched' })).tag, 'old');
    assert.equal(remembered(), false, `${code} says nothing about the release`);
  }
  code = 404;
  await gen.ensureGenerateEmuConfig({ cacheDir, preferredTag: 'matched' });
  assert.equal(remembered(), true);
});
