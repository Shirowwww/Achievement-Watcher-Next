'use strict';

const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

/*
  Windows: brings AW back when an update's installer gives up.

  quitAndInstall() closes AW and hands over to the NSIS installer, which starts the new version once
  it is done. When it cannot finish (a file in the install folder is held, the old uninstaller
  fails), it leaves the old version in place and starts nothing: run silently, as automatic updates
  are, nobody sees why, and AW simply stays closed until someone notices (3.12.9-nightly.33, a user's
  logs: closed for fourteen hours). This guard is started, detached, right before the handover. It
  waits for the installer to end, gives its own relaunch time to happen, and starts AW itself only
  when no copy is running then: after a failure that is the old version, which then says so.

  Processes are matched by name, not by path: an installer running elevated hides its path from an
  unelevated reader, and a guard that misses it would start AW in the middle of the install.
*/

const INSTALL_TIMEOUT_S = 900;
const SETTLE_S = 15;
const FIRST_WAIT_S = 5;
const ALIVE_CHECK_S = 20;
const GUARD_LOG = 'update-guard.log';

const psLiteral = (value) => `'${String(value).replace(/'/g, "''")}'`;
const processName = (file) => path.win32.basename(String(file || ''), path.win32.extname(String(file || '')));

// Every step lands in the logs folder, so an update that leaves AW closed is no longer a blank (#301).
function logLines(logFile) {
  return [
    `$log = ${psLiteral(logFile || '')}`,
    "function Write-Guard($m) { if ($log) { Add-Content -LiteralPath $log -Value ('[' + (Get-Date).ToUniversalTime().ToString('o') + '] ' + $m) } }",
  ];
}

// AW cannot be brought back (no exe, or it dies at once): say so and open the download page.
function alertLines({ title, body, url }) {
  if (!body) return ['function Show-Failure { }'];
  const open = url ? `; Start-Process ${psLiteral(url)}` : '';
  return [`function Show-Failure { $null = (New-Object -ComObject WScript.Shell).Popup(${psLiteral(body)}, 0, ${psLiteral(title || '')}, 48)${open} }`];
}

/**
 * @param {{ installer: string, exe: string, args?: string[], logFile?: string, alert?: { title?: string, body?: string, url?: string } }} options
 * @returns {string} the PowerShell script the guard runs
 */
function guardScript({ installer, exe, args = [], logFile = '', alert = {} }) {
  const argList = args.length ? ` -ArgumentList @(${args.map(psLiteral).join(', ')})` : '';
  const exeLiteral = psLiteral(exe);
  return [
    "$ErrorActionPreference = 'SilentlyContinue'",
    'Remove-Item Env:ELECTRON_RUN_AS_NODE',
    ...logLines(logFile),
    ...alertLines(alert),
    `$installer = ${psLiteral(processName(installer))}`,
    `$app = ${psLiteral(processName(exe))}`,
    "Write-Guard ('waiting for the installer ' + $installer)",
    `Start-Sleep -Seconds ${FIRST_WAIT_S}`,
    `$deadline = (Get-Date).AddSeconds(${INSTALL_TIMEOUT_S})`,
    'while ((Get-Date) -lt $deadline -and (Get-Process -Name $installer)) { Start-Sleep -Seconds 2 }',
    "if (Get-Process -Name $installer) { Write-Guard 'the installer is still running after the timeout' } else { Write-Guard 'the installer ended' }",
    `Start-Sleep -Seconds ${SETTLE_S}`,
    `$exists = Test-Path -LiteralPath ${exeLiteral}`,
    `$version = if ($exists) { (Get-Item -LiteralPath ${exeLiteral}).VersionInfo.ProductVersion } else { 'missing' }`,
    "if (Get-Process -Name $app) { Write-Guard ('AW is running, file version ' + $version); exit }",
    "if (-not $exists) { Write-Guard 'AW is missing from its install folder'; Show-Failure; exit }",
    "Write-Guard ('AW is not running, starting file version ' + $version)",
    `Start-Process -FilePath ${exeLiteral}${argList}`,
    `Start-Sleep -Seconds ${ALIVE_CHECK_S}`,
    `if (Get-Process -Name $app) { Write-Guard 'AW is still running ${ALIVE_CHECK_S} s later' } else { Write-Guard 'AW closed within ${ALIVE_CHECK_S} s of starting'; Show-Failure }`,
  ].join('\n');
}

/**
 * Starts the guard, detached so it outlives AW. Never throws: an install must not depend on it.
 * @returns {boolean} whether the guard was started
 */
function startInstallRelaunchGuard({ installer, exe = process.execPath, args = [], logsDir = '', alert = {}, spawnFn = spawn, platform = process.platform } = {}) {
  if (platform !== 'win32' || !installer || !exe) return false;
  try {
    const logFile = logsDir ? path.win32.join(logsDir, GUARD_LOG) : '';
    // Encoded, so no quote in a path or a switch is ever re-parsed on the way to PowerShell.
    const encoded = Buffer.from(guardScript({ installer, exe, args, logFile, alert }), 'utf16le').toString('base64');
    /*
      Through cmd's `start`, measured on Windows 11: a PowerShell spawned `detached` gets no console
      and never runs its script, and one spawned attached dies with AW. `start` gives it a console
      and a life of its own; it hides that console at once.
    */
    const child = spawnFn(
      'cmd.exe',
      ['/d', '/c', 'start', '""', '/min', 'powershell.exe', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded],
      // Started from a shortcut, AW works in its install folder; a guard left there would make the
      // old uninstaller's rename of that folder fail, and with it every update.
      { stdio: 'ignore', windowsHide: true, cwd: os.tmpdir() }
    );
    child.unref();
    return true;
  } catch {
    return false;
  }
}

module.exports = { guardScript, startInstallRelaunchGuard, INSTALL_TIMEOUT_S };
