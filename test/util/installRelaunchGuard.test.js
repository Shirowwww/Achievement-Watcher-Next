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
  assert.match(script, /if \(Get-Process -Name \$app\) \{ Write-Guard \('AW is running, file version ' \+ \$version\); exit \}/);
  assert.match(script, /^Start-Process -FilePath 'F:\\Games\\Achievement Watcher NEXT\\O''Neil\\Achievement Watcher\.exe' -ArgumentList @\('--hidden'\)$/m);
  assert.ok(script.indexOf('Get-Process -Name $installer') < script.indexOf('Start-Process -FilePath'), 'nothing starts before the installer is gone');
  assert.ok(script.indexOf('exit }') < script.indexOf('Start-Process -FilePath'), 'a running copy is never doubled');
});

test('every step of the handover is written to the logs folder (#301)', () => {
  const script = guardScript({ installer: INSTALLER, exe: EXE, logFile: "C:\\Users\\x\\AppData\\Roaming\\AW\\logs\\update-guard.log" });
  assert.match(script, /^\$log = 'C:\\Users\\x\\AppData\\Roaming\\AW\\logs\\update-guard\.log'$/m);
  for (const step of ['the installer ended', 'AW is missing from its install folder', 'AW is not running, starting file version', 'AW closed within 20 s of starting']) {
    assert.ok(script.includes(step), `logs "${step}"`);
  }
  assert.match(guardScript({ installer: INSTALLER, exe: EXE }), /^\$log = ''$/m, 'no log file: Write-Guard writes nothing');
});

test('an AW that is gone or dies at once is reported to the user with the release page (#301)', () => {
  const alert = { title: 'The update did not complete', body: "AW Next couldn't start", url: 'https://github.com/x/releases' };
  const script = guardScript({ installer: INSTALLER, exe: EXE, alert });
  assert.match(script, /Popup\('AW Next couldn''t start', 0, 'The update did not complete', 48\); Start-Process 'https:\/\/github\.com\/x\/releases'/);
  assert.match(script, /if \(-not \$exists\) \{ Write-Guard 'AW is missing from its install folder'; Show-Failure; exit \}/);
  assert.match(script, /else \{ Write-Guard 'AW closed within 20 s of starting'; Show-Failure \}/);
  assert.match(guardScript({ installer: INSTALLER, exe: EXE }), /^function Show-Failure \{ \}$/m, 'no text: no popup');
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
