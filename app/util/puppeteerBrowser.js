'use strict';

/*
  Every Puppeteer browser starts here, on a profile folder this module owns. The stealth plugin's
  own cleanup (rimraf 3) restarted its retries at every folder level: a lock 8 levels down cost 5^8
  attempts over days, the main process at 30-40% CPU (#191). Here: a few passes after exit, then a sweep.
*/
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const launchMemo = require('./browserLaunchMemo.js');
const { powershellPath } = require('./windowsShellLaunch.js');

const PROFILE_PREFIX = 'aw-next-browser-';
const REMOVE_ATTEMPTS = 4;
const REMOVE_RETRY_MS = 500;
const EXIT_WAIT_MS = 10000;
// A browser being started has no lock yet (a second instance, a dev build next to the installed
// app): a folder younger than this is left alone. After it, the lock itself says who is alive.
const STALE_PROFILE_MS = 10 * 60 * 1000;
const SWEEP_EVERY_MS = 10 * 60 * 1000;
const LAUNCH_TIMEOUT_MS = 15000;
// The pid of the AW process that started the browser, kept in its profile for the sweep.
const OWNER_FILE = 'aw-owner-pid';
const PROCESS_LIST_TIMEOUT_MS = 20000;
const HAND_OVER_WAIT_MS = 1500;
const QUIT_REMOVE_PASSES = 3;
const QUIT_REMOVE_RETRY_MS = 150;
// Chrome keeps hundreds of MB of cache per profile (#295); a profile lives minutes, so none is kept.
const CACHE_ARGS = ['--disk-cache-size=1', '--media-cache-size=1', '--disable-gpu-shader-disk-cache', '--v8-cache-options=none'];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let puppeteerExtra = null;

// puppeteer-extra is a module singleton and use() has no dedupe: register the stealth plugin once.
function getPuppeteer() {
  if (!puppeteerExtra) {
    const puppeteer = require('puppeteer-extra');
    puppeteer.use(require('puppeteer-extra-plugin-stealth')());
    puppeteerExtra = puppeteer;
  }
  return puppeteerExtra;
}

// What the stealth plugin (puppeteer-extra-plugin-user-data-dir) named its temporary profiles before
// 3.12.8: mkdtemp adds six characters. Another tool built on that plugin makes the same names.
const LEGACY_PROFILE_NAME = /^puppeteer_dev_profile-[A-Za-z0-9]{6}$/;

function isProfileDir(dir) {
  return typeof dir === 'string' && path.basename(dir).startsWith(PROFILE_PREFIX);
}

/**
 * Removes a profile folder in at most `attempts` whole passes. Never throws. `legacy` also accepts a
 * stealth-plugin name, for the sweep only.
 * @returns {Promise<boolean>} true once the folder is gone
 */
async function removeProfileDir(dir, { attempts = REMOVE_ATTEMPTS, retryMs = REMOVE_RETRY_MS, rm = fs.promises.rm, wait = sleep, legacy = false } = {}) {
  const named = isProfileDir(dir) || (legacy && typeof dir === 'string' && LEGACY_PROFILE_NAME.test(path.basename(dir)));
  if (!named) return false;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      // maxRetries 0: Node retries nothing inside a pass, so the loop here is the only retry.
      await rm(dir, { recursive: true, force: true, maxRetries: 0 });
      return true;
    } catch {
      if (attempt < attempts) await wait(retryMs * attempt);
    }
  }
  return false;
}

// Resolves when the process has exited, or after `ms`: a pass on a profile still held can only fail.
function waitForExit(proc, ms = EXIT_WAIT_MS) {
  if (!proc || proc.exitCode !== null || proc.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      proc.removeListener('exit', done);
      resolve();
    }
    proc.once('exit', done);
  });
}

// Every process whose command line names one of our profiles, as { pid, command }.
function listBrowserProcesses({ platform = process.platform, run = execFile } = {}) {
  const [file, args] =
    platform === 'win32'
      ? [
          powershellPath(),
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            `Get-CimInstance Win32_Process -Filter "CommandLine LIKE '%${PROFILE_PREFIX}%'" | ForEach-Object { "$($_.ProcessId) $($_.CommandLine)" }`,
          ],
        ]
      : ['ps', ['-A', '-ww', '-o', 'pid=', '-o', 'args=']];
  return new Promise((resolve) => {
    run(file, args, { windowsHide: true, timeout: PROCESS_LIST_TIMEOUT_MS, maxBuffer: 32 * 1024 * 1024 }, (err, stdout) => {
      const rows = String(stdout || '').split(/\r?\n/).map((line) => /^\s*(\d+)\s+(.*)$/.exec(line));
      resolve(rows.filter(Boolean).map(([, pid, command]) => ({ pid: Number(pid), command })));
    });
  });
}

const PROFILE_IN_COMMAND = new RegExp(`${PROFILE_PREFIX}[A-Za-z0-9]+`, 'g');

/**
 * Kills what still runs on these profile folders, and nothing else. Never throws. Looks twice: Edge
 * can exit with code 0 after handing over to a process that shows up a moment later.
 */
async function killBrowsersOn(dirs, { list = listBrowserProcesses, kill = process.kill, wait = sleep } = {}) {
  const names = new Set(dirs.filter(isProfileDir).map((dir) => path.basename(dir)));
  if (names.size === 0) return;
  for (let look = 1; look <= 2; look += 1) {
    if (look > 1) await wait(HAND_OVER_WAIT_MS);
    try {
      for (const { pid, command } of await list()) {
        if (pid === process.pid || !(command.match(PROFILE_IN_COMMAND) || []).some((name) => names.has(name))) continue;
        try {
          kill(pid, 'SIGKILL');
        } catch {
          /* already gone */
        }
      }
    } catch {
      /* best effort: the launch error is the one to report */
    }
  }
}

/**
 * Launches a browser on a profile folder of its own, removed after the browser goes away (closed
 * or crashed). `launch` is puppeteer.launch; the plugin then never creates or deletes a profile.
 */
async function launchWithProfile(puppeteer, options, { root = os.tmpdir(), mkdtemp = fs.promises.mkdtemp, remove = removeProfileDir, killOn = killBrowsersOn, log = () => {} } = {}) {
  sweepProfilesInBackground({ root, log });
  const dir = await mkdtemp(path.join(root, PROFILE_PREFIX));
  await fs.promises.writeFile(path.join(dir, OWNER_FILE), String(process.pid)).catch(() => {});
  let browser;
  try {
    browser = await puppeteer.launch({ ...options, args: [...(options.args || []), ...CACHE_ARGS], userDataDir: dir });
  } catch (err) {
    await killOn([dir]);
    await remove(dir);
    throw err;
  }
  liveProfiles.set(dir, browser);
  browser.once('disconnected', async () => {
    await waitForExit(browser.process());
    if (!(await remove(dir))) log(`browser profile left behind, removed at a later sweep: ${dir}`);
    liveProfiles.delete(dir);
  });
  return browser;
}

const liveProfiles = new Map();

// Edge ships with Windows 10/11 and is Chromium-based, so it stands in for a missing Chrome.
function installedBrowsers() {
  const edgeRoots = process.platform === 'win32' ? [process.env['ProgramFiles(x86)'], process.env['ProgramFiles'], 'C:\\Program Files (x86)', 'C:\\Program Files'] : [];
  const chrome =
    process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : require('chrome-launcher').Launcher.getInstallations()[0];
  const edge = edgeRoots.filter(Boolean).map((root) => path.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe')).find((file) => fs.existsSync(file));
  return [...new Set([chrome, edge])].filter((file) => file && fs.existsSync(file));
}

/**
 * Starts the first installed browser that works, or throws. A PC where none does is remembered on
 * disk (browserLaunchMemo.js), so no process of the app tries again for a few hours.
 */
async function launchInstalledBrowser({ userData, headless = true, args = [], log = () => {} }, { browsers = installedBrowsers, launch = (options) => launchWithProfile(getPuppeteer(), options, { log }) } = {}) {
  const blockedSince = launchMemo.failedRecently(userData);
  if (blockedSince) throw new Error(`No usable browser (a launch failed at ${new Date(blockedSince).toISOString()}; tried again after a few hours).`);
  const paths = browsers();
  if (paths.length === 0) throw new Error('Google Chrome or Microsoft Edge is required.');
  // Without the first two, Edge's first-run experience exits the process we wait on ("Code: 0").
  const baseArgs = ['--no-first-run', '--no-default-browser-check', ...args];
  let lastError;
  for (const executablePath of paths) {
    // A policy that forces extensions makes the browser quit at once on --disable-extensions
    // (Puppeteer's troubleshooting notes): an early exit is tried once more with them allowed.
    for (const enableExtensions of [false, true]) {
      if (enableExtensions && !/Failed to launch the browser process/i.test(String(lastError && lastError.message))) break;
      try {
        const browser = await launch({
          headless,
          executablePath,
          timeout: LAUNCH_TIMEOUT_MS,
          enableExtensions,
          args: enableExtensions ? baseArgs : [...baseArgs, '--disable-extensions'],
        });
        launchMemo.forgetFailure(userData);
        if (enableExtensions) log(`${executablePath} started once extensions were allowed`);
        return browser;
      } catch (err) {
        lastError = err;
        log(`browser launch failed for ${executablePath}${enableExtensions ? ' with extensions allowed' : ''} (${String(err.message).split('\n')[0]})`);
      }
    }
  }
  launchMemo.rememberFailure(userData, lastError.message);
  throw lastError;
}

/**
 * For the app's quit, which cannot wait: kills every browser still running and removes its profile,
 * synchronously. A folder still held after a few passes is left to the next sweep.
 */
function disposeBrowsersSync({ rmSync = fs.rmSync, pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms) } = {}) {
  for (const [dir, browser] of liveProfiles) {
    liveProfiles.delete(dir);
    try {
      browser.process()?.kill('SIGKILL');
    } catch {}
    for (let pass = 1; pass <= QUIT_REMOVE_PASSES; pass += 1) {
      try {
        rmSync(dir, { recursive: true, force: true, maxRetries: 0 });
        break;
      } catch {
        if (pass < QUIT_REMOVE_PASSES) pause(QUIT_REMOVE_RETRY_MS);
      }
    }
  }
}

const exists = (file) =>
  fs.promises.access(file).then(
    () => true,
    () => false
  );

const pidAlive = (pid, kill) => {
  try {
    kill(pid, 0);
    return true;
  } catch (err) {
    return err.code !== 'ESRCH';
  }
};

/*
  Windows: a running Chrome keeps `lockfile` open without sharing writes (measured: EBUSY), so a
  write-open fails while it lives and works on a leftover. Linux and macOS: SingletonLock is a symlink
  to "host-pid", read for its pid. Anything unreadable counts as held, which errs on the safe side.
*/
async function heldByBrowser(dir, { open = fs.promises.open, readlink = fs.promises.readlink, kill = process.kill } = {}) {
  try {
    await (await open(path.join(dir, 'lockfile'), 'r+')).close();
  } catch (err) {
    if (err.code === 'EBUSY') return true;
  }
  try {
    const pid = Number(/-(\d+)$/.exec(await readlink(path.join(dir, 'SingletonLock')))?.[1]);
    return pid > 0 ? pidAlive(pid, kill) : true;
  } catch (err) {
    return err.code !== 'ENOENT';
  }
}

// True when the profile names the AW process that started its browser and that process is gone.
async function ownerIsDead(dir) {
  try {
    const pid = Number(await fs.promises.readFile(path.join(dir, OWNER_FILE), 'utf8'));
    return pid > 0 && !pidAlive(pid, process.kill);
  } catch {
    return false;
  }
}

/**
 * Removes the profile folders an earlier session could not, older than a few minutes and held by no
 * browser; one whose AW process died goes at once, its browser killed first. A stealth-plugin name
 * also needs DevToolsActivePort, which only an automated browser writes.
 * @returns {Promise<number>} how many were removed
 */
async function sweepStaleProfiles({ root = os.tmpdir(), now = Date.now(), readdir = fs.promises.readdir, stat = fs.promises.stat, remove = removeProfileDir, held = heldByBrowser, killOn = killBrowsersOn } = {}) {
  let names;
  try {
    names = await readdir(root);
  } catch {
    return 0;
  }
  let removed = 0;
  const orphans = [];
  for (const name of names) {
    const legacy = LEGACY_PROFILE_NAME.test(name);
    if (!legacy && !name.startsWith(PROFILE_PREFIX)) continue;
    const dir = path.join(root, name);
    try {
      const info = await stat(dir);
      if (!info.isDirectory()) continue;
      const orphan = !legacy && (await ownerIsDead(dir));
      if (!orphan && now - info.mtimeMs < STALE_PROFILE_MS) continue;
      if (await held(dir)) {
        if (orphan) orphans.push(dir);
        continue;
      }
      if (legacy && !(await exists(path.join(dir, 'DevToolsActivePort')))) continue;
    } catch {
      continue;
    }
    if (await remove(dir, legacy ? { attempts: 1, legacy: true } : { attempts: 1 })) removed += 1;
  }
  if (orphans.length > 0) await killOn(orphans);
  for (const dir of orphans) if (await remove(dir)) removed += 1;
  return removed;
}

// Swept at every launch and once after the app starts, at most every few minutes, never awaited.
let lastSweepAt = 0;
function sweepProfilesInBackground({ root = os.tmpdir(), log = () => {}, now = Date.now(), sweep = sweepStaleProfiles } = {}) {
  if (now - lastSweepAt < SWEEP_EVERY_MS) return;
  lastSweepAt = now;
  sweep({ root })
    .then((count) => count && log(`removed ${count} browser profile(s) left by an earlier session`))
    .catch(() => {});
}

/*
  One browser at a time, whoever asks. Three scrapes starting together each saw "no browser yet"
  and launched one: the last stayed referenced, the others ran on unseen with their profiles locked.
  A close also waits for a launch in flight, so a browser started under it is closed too.
*/
function createSingleBrowser(open) {
  let current = null;
  return {
    get(...args) {
      if (!current) {
        const opening = (async () => open(...args))();
        current = opening;
        opening.catch(() => {
          if (current === opening) current = null;
        });
      }
      return current;
    },
    isOpen() {
      return current !== null;
    },
    async close(shut) {
      const opening = current;
      current = null;
      if (!opening) return;
      let session;
      try {
        session = await opening;
      } catch {
        return;
      }
      await shut(session);
    },
  };
}

/*
  Waits for every scrape holding a page, including the ones handed a slot while it waits: a queued
  scrape starting on a browser being closed failed with "Requesting main frame too early!" and was
  cached as a miss. Bounded, so a wedged page never holds the browser open.
*/
async function waitForLeases(leases, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (leases.size > 0) {
    const left = deadline - Date.now();
    if (left <= 0) return;
    let timer;
    await Promise.race([Promise.all(leases),new Promise((resolve) => (timer = setTimeout(resolve, left)))]);
    clearTimeout(timer);
  }
}

module.exports = {
  PROFILE_PREFIX,
  waitForLeases,
  createSingleBrowser,
  REMOVE_ATTEMPTS,
  STALE_PROFILE_MS,
  LAUNCH_TIMEOUT_MS,
  OWNER_FILE,
  getPuppeteer,
  isProfileDir,
  removeProfileDir,
  waitForExit,
  listBrowserProcesses,
  killBrowsersOn,
  launchWithProfile,
  launchInstalledBrowser,
  sweepStaleProfiles,
  heldByBrowser,
  sweepProfilesInBackground,
  disposeBrowsersSync,
  CACHE_ARGS,
};
