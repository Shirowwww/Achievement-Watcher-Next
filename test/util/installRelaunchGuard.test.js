'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const { test } = require('node:test');
const path = require('node:path');

const modulePath = path.join(__dirname, '../../app/util/installRelaunchGuard.js');
const { guardScript, failurePageHtml, startInstallRelaunchGuard } = require(modulePath);

const INSTALLER = 'C:\\Users\\x\\AppData\\Local\\achievement-watcher-updater\\pending\\Achievement Watcher Setup 3.12.9.exe';
const EXE = "F:\\Games\\Achievement Watcher NEXT\\O'Neil\\Achievement Watcher.exe";
const WINDOWS_ONLY = process.platform === 'win32' ? false : 'Windows-only';

const tempDir = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-guard-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));
  return dir;
};

test('nothing on its command line or in its file is what antivirus engines block', (t) => {
  const dir = tempDir(t);
  const calls = [];
  const spawnFn = (file, args, options) => {
    calls.push({ file, args, options });
    return { unref() {} };
  };
  assert.equal(startInstallRelaunchGuard({ installer: INSTALLER, exe: EXE, dir, spawnFn, platform: 'win32' }), true);
  const [{ file, args, options }] = calls;
  const written = fs.readFileSync(path.join(dir, 'update-guard.cmd'), 'utf8');
  assert.equal(file, 'cmd.exe');
  assert.doesNotMatch(args.join(' ') + written, /powershell|encoded|bypass|wscript|mshta/i);
  assert.equal(options.windowsHide, true);
  assert.equal(options.cwd, dir, 'never the install folder, which the old uninstaller must rename');
  assert.equal(startInstallRelaunchGuard({ installer: INSTALLER, exe: EXE, dir, spawnFn, platform: 'linux' }), false);
  assert.equal(startInstallRelaunchGuard({ installer: '', exe: EXE, dir, spawnFn, platform: 'win32' }), false);
  assert.equal(calls.length, 1);
});

test('a percent sign in a folder name stays one, and every line ends the way cmd reads it', () => {
  const script = guardScript({ installer: INSTALLER, exe: 'C:\\100% games\\AW.exe' });
  assert.ok(script.includes('"C:\\100%% games\\AW.exe"'));
  assert.doesNotMatch(script, /[^\r]\n/);
});

test('an AW that cannot come back is reported on a page that links to the release (#301)', () => {
  const page = failurePageHtml({ title: 'The update did not complete', body: 'Not <b>started</b>', url: 'https://github.com/x/releases' });
  assert.ok(page.includes('href="https://github.com/x/releases"'));
  assert.ok(page.includes('Not &lt;b&gt;started&lt;/b&gt;'));
});

test('a guard that cannot start never stops the install', (t) => {
  const spawnFn = () => {
    throw new Error('ENOENT');
  };
  assert.equal(startInstallRelaunchGuard({ installer: INSTALLER, exe: EXE, dir: tempDir(t), spawnFn, platform: 'win32' }), false);
  assert.equal(startInstallRelaunchGuard({ installer: INSTALLER, exe: EXE, dir: path.join(tempDir(t), 'missing'), spawnFn: () => ({ unref() {} }), platform: 'win32' }), false);
});

/*
  The real guard, started by a process that exits at once as AW does. ping.exe under other names
  stands for the installer and for AW: it runs for as many seconds as it is told, and shows nothing.
*/
const TIMING = { firstWait: 1, poll: 1, installLimit: 60, settle: 1, aliveCheck: 1 };
const PING = path.join(process.env.SystemRoot || '', 'System32', 'PING.EXE');

function runGuard(t, { installerSeconds, appSeconds, appRuns = false, appExists = true }) {
  const dir = path.join(tempDir(t), "Zoé & l'été 100%");
  fs.mkdirSync(dir);
  const tag = path.basename(path.dirname(dir));
  const installer = path.join(dir, `${tag} Setup é 1.0.exe`);
  const exe = path.join(dir, `${tag} & co.exe`);
  fs.copyFileSync(PING, installer);
  if (appExists) fs.copyFileSync(PING, exe);
  const options = { installer, exe, args: ['-n', String(appSeconds), '127.0.0.1'], dir, logsDir: dir, timing: TIMING };
  const launch = `const { spawn } = require('child_process');
    const start = (file, seconds) => spawn(file, ['-n', String(seconds), '127.0.0.1'], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    start(${JSON.stringify(installer)}, ${installerSeconds});
    if (${appRuns}) start(${JSON.stringify(exe)}, ${appSeconds});
    require(${JSON.stringify(modulePath)}).startInstallRelaunchGuard(${JSON.stringify(options)});
    setTimeout(() => process.exit(0), 300);`;
  spawnSync(process.execPath, ['-e', launch], { windowsHide: true });
  return path.join(dir, 'update-guard.log');
}

async function logOf(file, last) {
  let text = '';
  for (let tries = 0; tries < 240; tries++) {
    if (fs.existsSync(file)) text = fs.readFileSync(file, 'utf8');
    if (last.test(text)) return text;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`the guard never got there:\n${text}`);
}

// Side by side: they spend their time waiting.
test('the guard in a real run', { skip: WINDOWS_ONLY, timeout: 120000, concurrency: true }, async (t) => {
  const run = (name, play) => t.test(name, play);
  await Promise.all([
    run('it outlives AW, waits for the installer and starts AW again', async (sub) => {
      const text = await logOf(runGuard(sub, { installerSeconds: 5, appSeconds: 8 }), /still running/);
      assert.match(text, /waiting for the installer .*\r?\n.*the installer ended\r?\n.*AW is not running, starting the file dated .*\d.*\r?\n.*AW is still running 1 s later/);
    }),
    run('a copy already running is never doubled', async (sub) => {
      const text = await logOf(runGuard(sub, { installerSeconds: 2, appSeconds: 12, appRuns: true }), /AW is running/);
      assert.doesNotMatch(text, /starting the file/);
    }),
    run('an AW that is gone from its folder is told apart', async (sub) => {
      await logOf(runGuard(sub, { installerSeconds: 2, appSeconds: 1, appExists: false }), /AW is missing from its install folder/);
    }),
  ]);
});
