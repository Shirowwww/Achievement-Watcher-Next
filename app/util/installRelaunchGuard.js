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

const psLiteral = (value) => `'${String(value).replace(/'/g, "''")}'`;
const processName = (file) => path.win32.basename(String(file || ''), path.win32.extname(String(file || '')));

/**
 * @param {{ installer: string, exe: string, args?: string[] }} options
 * @returns {string} the PowerShell script the guard runs
 */
function guardScript({ installer, exe, args = [] }) {
  const argList = args.length ? ` -ArgumentList @(${args.map(psLiteral).join(', ')})` : '';
  return [
    "$ErrorActionPreference = 'SilentlyContinue'",
    'Remove-Item Env:ELECTRON_RUN_AS_NODE',
    `$installer = ${psLiteral(processName(installer))}`,
    `$app = ${psLiteral(processName(exe))}`,
    `Start-Sleep -Seconds ${FIRST_WAIT_S}`,
    `$deadline = (Get-Date).AddSeconds(${INSTALL_TIMEOUT_S})`,
    'while ((Get-Date) -lt $deadline -and (Get-Process -Name $installer)) { Start-Sleep -Seconds 2 }',
    `Start-Sleep -Seconds ${SETTLE_S}`,
    `if (-not (Get-Process -Name $app)) { Start-Process -FilePath ${psLiteral(exe)}${argList} }`,
  ].join('\n');
}

/**
 * Starts the guard, detached so it outlives AW. Never throws: an install must not depend on it.
 * @returns {boolean} whether the guard was started
 */
function startInstallRelaunchGuard({ installer, exe = process.execPath, args = [], spawnFn = spawn, platform = process.platform } = {}) {
  if (platform !== 'win32' || !installer || !exe) return false;
  try {
    // Encoded, so no quote in a path or a switch is ever re-parsed on the way to PowerShell.
    const encoded = Buffer.from(guardScript({ installer, exe, args }), 'utf16le').toString('base64');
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
