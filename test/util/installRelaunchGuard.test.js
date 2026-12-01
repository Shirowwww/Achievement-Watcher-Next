'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');

const { guardScript, startInstallRelaunchGuard } = require(path.join(__dirname, '../../app/util/installRelaunchGuard.js'));

const INSTALLER = 'C:\\Users\\x\\AppData\\Local\\achievement-watcher-updater\\pending\\Achievement Watcher Setup 3.12.9.exe';
const EXE = "F:\\Games\\Achievement Watcher NEXT\\O'Neil\\Achievement Watcher.exe";

test('the guard waits for the installer by name, then starts AW only when no copy runs', () => {
  const script = guardScript({ installer: INSTALLER, exe: EXE, args: ['--hidden'] });
  assert.match(script, /\$installer = 'Achievement Watcher Setup 3\.12\.9'/);
  assert.match(script, /\$app = 'Achievement Watcher'/);
  assert.match(script, /while \(\(Get-Date\) -lt \$deadline -and \(Get-Process -Name \$installer\)\)/);
  assert.match(script, /if \(-not \(Get-Process -Name \$app\)\) \{ Start-Process -FilePath 'F:\\Games\\Achievement Watcher NEXT\\O''Neil\\Achievement Watcher\.exe' -ArgumentList @\('--hidden'\) \}/);
  assert.ok(script.indexOf('Get-Process -Name $installer') < script.indexOf('Start-Process'), 'nothing starts before the installer is gone');
});

test('the restarted copy never runs as plain Node, and a quote in a path cannot break out', () => {
  const script = guardScript({ installer: "a'b.exe", exe: EXE });
  assert.match(script, /Remove-Item Env:ELECTRON_RUN_AS_NODE/);
  assert.match(script, /\$installer = 'a''b'/);
  assert.doesNotMatch(script, /-ArgumentList/, 'no switches, no argument list');
});

test('the guard gets a process of its own through start, hidden, and only on Windows', () => {
  const calls = [];
  const spawnFn = (file, args, options) => {
    calls.push({ file, args, options });
    return { unref() {} };
  };
  assert.equal(startInstallRelaunchGuard({ installer: INSTALLER, exe: EXE, spawnFn, platform: 'win32' }), true);
  assert.equal(calls[0].file, 'cmd.exe');
  assert.deepEqual(calls[0].args.slice(0, 6), ['/d', '/c', 'start', '""', '/min', 'powershell.exe']);
  assert.ok(calls[0].args.includes('Hidden'));
  assert.equal(calls[0].options.windowsHide, true);
  assert.equal(calls[0].options.stdio, 'ignore');
  const encoded = calls[0].args[calls[0].args.indexOf('-EncodedCommand') + 1];
  assert.equal(Buffer.from(encoded, 'base64').toString('utf16le'), guardScript({ installer: INSTALLER, exe: EXE }), 'the script travels encoded, untouched');
  assert.equal(startInstallRelaunchGuard({ installer: INSTALLER, exe: EXE, spawnFn, platform: 'linux' }), false);
  assert.equal(startInstallRelaunchGuard({ installer: '', exe: EXE, spawnFn, platform: 'win32' }), false);
  assert.equal(calls.length, 1);
});

test('the guard never sits in the install folder the old uninstaller must rename', () => {
  const calls = [];
  const spawnFn = (file, args, options) => {
    calls.push(options);
    return { unref() {} };
  };
  startInstallRelaunchGuard({ installer: INSTALLER, exe: EXE, spawnFn, platform: 'win32' });
  assert.ok(calls[0].cwd, 'a working directory of its own, not the one AW inherited from its shortcut');
  assert.ok(!calls[0].cwd.toLowerCase().startsWith(path.win32.dirname(EXE).toLowerCase()));
});

test('a guard that cannot start never stops the install', () => {
  const spawnFn = () => {
    throw new Error('ENOENT');
  };
  assert.equal(startInstallRelaunchGuard({ installer: INSTALLER, exe: EXE, spawnFn, platform: 'win32' }), false);
});
