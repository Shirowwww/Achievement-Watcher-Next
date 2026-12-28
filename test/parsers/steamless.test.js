'use strict';

// Steamless is a .NET Framework CLI: Windows runs it as it is, Linux runs it under the system's Mono.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { peBytes } = require('../helpers/fakePe.js');
const steamless = require(path.join(__dirname, '..', '..', 'app', 'parser', 'steamless.js'));

const LINUX_ONLY = { skip: process.platform === 'win32' && 'Linux-only' };
const tool = { cli: path.join('/cache', 'v3', 'Steamless.CLI.exe'), dir: path.join('/cache', 'v3') };

test('Windows starts Steamless.CLI.exe directly', () => {
  const command = steamless.cliCommand(tool, ['--quiet', 'game.exe'], 'win32');
  assert.equal(command.file, tool.cli);
  assert.deepEqual(command.args, ['--quiet', 'game.exe']);
});

test('Linux runs the CLI under mono with the plugins folder on MONO_PATH', () => {
  const command = steamless.cliCommand(tool, ['--quiet', 'game.exe'], 'linux');
  assert.equal(command.file, 'mono');
  assert.deepEqual(command.args, [tool.cli, '--quiet', 'game.exe']);
  assert.equal(command.env.MONO_PATH, path.join(tool.dir, 'Plugins'));
});

test('without Mono the user is told to install it', LINUX_ONLY, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-steamless-'));
  const savedPath = process.env.PATH;
  t.after(() => {
    process.env.PATH = savedPath;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const exePath = path.join(dir, 'game.exe');
  fs.writeFileSync(exePath, 'MZ');
  process.env.PATH = dir;
  await assert.rejects(
    () => steamless.stripDrm({ steamless: { cli: path.join(dir, 'Steamless.CLI.exe'), dir }, exePath }),
    (err) => err.code === 'MONO_MISSING' && /install the Mono package of your distribution/.test(err.message)
  );
});

// A fresh module whose CLI is a stand-in: it writes the unpacked exe beside the game's, as Steamless does.
function withFakeCli(t) {
  const file = require.resolve('../../app/parser/steamless.js');
  const childProcess = require('node:child_process');
  t.mock.method(childProcess, 'execFile', (command, args, options, done) => {
    fs.writeFileSync(`${args.at(-1)}.unpacked.exe`, 'unpacked');
    done(null, '', '');
  });
  const cached = require.cache[file];
  delete require.cache[file];
  t.after(() => {
    require.cache[file] = cached;
  });
  return require(file);
}

function gameExe(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-steamless-'));
  const exePath = path.join(dir, 'game.exe');
  fs.writeFileSync(exePath, 'original');
  t.after(() => {
    for (const name of fs.readdirSync(dir)) fs.chmodSync(path.join(dir, name), 0o666);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return { dir, exePath };
}

// A program told apart by its build stamp, as two versions of a game are.
function exeBuiltAt(stamp, text) {
  const bytes = Buffer.concat([peBytes(), Buffer.from(text)]);
  bytes.writeUInt32LE(stamp, bytes.readUInt32LE(0x3c) + 8);
  return bytes;
}

test('after a game update the exe kept aside is the updated one, not the first', async (t) => {
  const fresh = withFakeCli(t);
  const { dir, exePath } = gameExe(t);
  const strip = () => fresh.stripDrm({ steamless: { cli: 'cli', dir }, exePath });
  const [first, updated, sameBuild] = [exeBuiltAt(100, 'v1'), exeBuiltAt(200, 'v2'), exeBuiltAt(200, 'v2, one layer of protection off')];
  fs.writeFileSync(exePath, first);
  const { backup } = await strip();
  assert.deepEqual(fs.readFileSync(backup), first);

  fs.writeFileSync(exePath, updated);
  await strip();
  assert.deepEqual(fs.readFileSync(backup), updated);

  fs.writeFileSync(exePath, sameBuild);
  await strip();
  assert.deepEqual(fs.readFileSync(backup), updated, 'the same build again keeps the true original');
});

test('a read-only exe is unpacked too', async (t) => {
  const fresh = withFakeCli(t);
  const { dir, exePath } = gameExe(t);
  fs.chmodSync(exePath, 0o444);
  const result = await fresh.stripDrm({ steamless: { cli: 'cli', dir }, exePath });
  assert.equal(result.reason, 'unpacked');
  assert.equal(fs.readFileSync(exePath, 'utf8'), 'unpacked');
  assert.equal(fs.readFileSync(result.backup, 'utf8'), 'original');
});

test('the exe is swapped whole, never written over', async (t) => {
  const fresh = withFakeCli(t);
  const { dir, exePath } = gameExe(t);
  const copy = fs.copyFileSync;
  // A disk that fills up half way through a copy leaves a torn file behind.
  t.mock.method(fs, 'copyFileSync', (from, to, ...rest) => {
    if (!String(from).endsWith('.unpacked.exe')) return copy(from, to, ...rest);
    fs.writeFileSync(to, 'unp');
    throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' });
  });
  const result = await fresh.stripDrm({ steamless: { cli: 'cli', dir }, exePath });
  assert.equal(result.stripped, true);
  assert.equal(fs.readFileSync(exePath, 'utf8'), 'unpacked');
  assert.deepEqual(fs.readdirSync(dir).sort(), ['game.exe', 'game.exe.steamstub.bak']);
});
