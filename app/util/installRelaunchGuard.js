'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { escapeHtml } = require('./escapeHtml.js');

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

  A plain batch file, never PowerShell: hidden and given an encoded script, it is what antivirus
  behaviour engines block (Bitdefender did, on a member's PC).
*/

const TIMING_S = { firstWait: 5, poll: 3, installLimit: 900, settle: 15, aliveCheck: 20 };
const GUARD_LOG = 'update-guard.log';
const GUARD_FILE = 'update-guard.cmd';
const FAILURE_PAGE = 'update-failed.html';
const START_LIMIT_MS = 5000;
const CRLF = '\r\n';

const system32 = (tool) => `"%SystemRoot%\\System32\\${tool}"`;
// A value inside a quoted batch argument: only a percent sign still means something there.
const quoted = (value) => `"${String(value).replace(/"/g, '').replace(/%/g, '%%')}"`;
const wait = (seconds) => `${system32('ping.exe')} -n ${Math.max(1, Math.round(seconds)) + 1} 127.0.0.1 >nul`;
// Sets errorlevel 0 while a process of that name runs. `find` by its full path: Git has another one.
const isRunning = (name) => `${system32('tasklist.exe')} /nh /fo csv /fi ${quoted(`imagename eq ${name}`)} 2>nul | ${system32('find.exe')} /i ${quoted(name)} >nul`;

// Every step lands in the logs folder, so an update that leaves AW closed is no longer a blank (#301).
const logTo = (logFile) => (message) => (logFile ? `>>${quoted(logFile)} echo [%date% %time%] ${message}` : 'rem');

/**
 * @param {{ installer: string, exe: string, args?: string[], logFile?: string, failurePage?: string, timing?: Partial<typeof TIMING_S> }} options
 * @returns {string} the batch file the guard runs
 */
function guardScript({ installer, exe, args = [], logFile = '', failurePage = '', timing = {} }) {
  const time = { ...TIMING_S, ...timing };
  const setup = path.win32.basename(installer);
  const app = path.win32.basename(exe);
  const log = logTo(logFile);
  const fail = failurePage ? `start "" ${quoted(failurePage)}` : 'rem';
  return [
    '@echo off',
    'setlocal DisableDelayedExpansion',
    `${system32('chcp.com')} 65001 >nul`,
    'set "ELECTRON_RUN_AS_NODE="',
    log(`waiting for the installer ${quoted(setup)}`),
    // This very file runs in cmd.exe: a list without it cannot be trusted, and AW must not start mid-install.
    isRunning('cmd.exe'),
    'if errorlevel 1 goto blind',
    wait(time.firstWait),
    `set /a left=${Math.max(1, Math.ceil(time.installLimit / time.poll))}`,
    ':installing',
    isRunning(setup),
    'if errorlevel 1 goto ended',
    'set /a left-=1',
    'if %left% leq 0 goto late',
    wait(time.poll),
    'goto installing',
    ':late',
    log('the installer is still running after the timeout'),
    'goto settle',
    ':ended',
    log('the installer ended'),
    ':settle',
    wait(time.settle),
    'set "dated=missing"',
    `if exist ${quoted(exe)} for %%F in (${quoted(exe)}) do set "dated=%%~tF"`,
    isRunning(app),
    'if errorlevel 1 goto closed',
    log('AW is running, file dated %dated%'),
    'exit /b 0',
    ':closed',
    `if not exist ${quoted(exe)} goto gone`,
    log('AW is not running, starting the file dated %dated%'),
    `start "" /b ${[exe, ...args].map(quoted).join(' ')}`,
    wait(time.aliveCheck),
    isRunning(app),
    'if errorlevel 1 goto died',
    log(`AW is still running ${time.aliveCheck} s later`),
    'exit /b 0',
    ':died',
    log(`AW closed within ${time.aliveCheck} s of starting`),
    fail,
    'exit /b 0',
    ':gone',
    log('AW is missing from its install folder'),
    fail,
    'exit /b 0',
    ':blind',
    log('Windows gave no process list, so AW is left to the installer'),
    'exit /b 0',
    '',
  ].join(CRLF);
}

// AW cannot be brought back (no exe, or it dies at once): a page says so and links to the download.
function failurePageHtml({ title, body, url }) {
  const link = url ? `<p><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></p>` : '';
  return [
    '<!doctype html><html><head><meta charset="utf-8">',
    `<title>${escapeHtml(title || 'AW Next')}</title>`,
    '<style>body{max-width:34em;margin:15vh auto;padding:0 1.5em;font:17px/1.5 "Segoe UI",sans-serif;color-scheme:light dark}</style></head>',
    `<body><h1>${escapeHtml(title || 'AW Next')}</h1><p>${escapeHtml(body)}</p>${link}</body></html>`,
  ].join('\n');
}

/**
 * Starts the guard, which outlives AW. Never throws: an install must not depend on it.
 * @returns {boolean} whether the guard was started
 */
function startInstallRelaunchGuard({ installer, exe = process.execPath, args = [], dir = os.tmpdir(), logsDir = '', alert = {}, timing, spawnFn = spawnSync, platform = process.platform } = {}) {
  if (platform !== 'win32' || !installer || !exe) return false;
  try {
    const logFile = logsDir ? path.win32.join(logsDir, GUARD_LOG) : '';
    const failurePage = alert.body ? path.win32.join(dir, FAILURE_PAGE) : '';
    if (failurePage) fs.writeFileSync(failurePage, failurePageHtml(alert));
    fs.writeFileSync(path.join(dir, GUARD_FILE), guardScript({ installer, exe, args, logFile, failurePage, timing }));
    /*
      Through cmd's `start /b`: a detached child has no console, so each tool it runs would open a window.
      A direct one dies with AW, hence the wait (about 50 ms) until that first cmd has passed it on.
      It sits in `dir`: left in AW's install folder, it would make the uninstaller's rename of it fail.
    */
    const { error } = spawnFn('cmd.exe', ['/d', '/c', 'start', '""', '/b', 'cmd.exe', '/d', '/c', `.\\${GUARD_FILE}`], {
      stdio: 'ignore',
      windowsHide: true,
      windowsVerbatimArguments: true,
      cwd: dir,
      timeout: START_LIMIT_MS,
    });
    return !error;
  } catch {
    return false;
  }
}

module.exports = { guardScript, failurePageHtml, startInstallRelaunchGuard };
