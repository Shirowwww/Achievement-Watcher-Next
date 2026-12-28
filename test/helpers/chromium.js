'use strict';

// Tries each installed Chromium-family browser until one actually starts - a working Chrome has
// been seen sitting right behind an Edge that won't launch headless. No browser means the caller
// skips its test rather than failing it: it can say nothing about behaviour it never ran.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { removeBrowserProfile } = require('./browserProfileCleanup');

const appDir = path.join(__dirname, '..', '..', 'app');
const puppeteer = require(path.join(appDir, 'node_modules', 'puppeteer-core'));

function findBrowsers() {
  const candidates = [
    process.env.PUPPETEER_EXECUTABLE_PATH,
    path.join(process.env['ProgramFiles(x86)'] || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(process.env.ProgramFiles || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(process.env.ProgramFiles || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ].filter(Boolean);
  return candidates.filter((file) => {
    try {
      return fs.existsSync(file);
    } catch {
      return false;
    }
  });
}

// A browser that fails to launch can leave detached processes behind (Edge re-execs itself), so
// each attempt gets its own profile directory that a failure can clean up by pid.
function killProcessesUsing(userDataDir) {
  if (process.platform !== 'win32' || !userDataDir) return;
  try {
    execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        // The directory travels in the environment, never interpolated into the script: a temp path
        // holding a quote (a user named O'Brien) would end the string, and `-like` would read `[`,
        // `]`, `*` and `?` in it as wildcards. `.Contains()` on an env var has neither problem.
        "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:AW_TEST_PROFILE_DIR) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }",
      ],
      { stdio: 'ignore', timeout: 30000, env: { ...process.env, AW_TEST_PROFILE_DIR: userDataDir } }
    );
  } catch {
    /* best effort: a leftover browser must never fail the test */
  }
}

/*
  The explicit `timeout` matters as much as trying several browsers: without it a browser that
  starts but never speaks CDP hangs this test, and the suite with it, forever. The second one is for a
  saturated PC, where every browser misses the first and the whole file would be skipped.
*/
const LAUNCH_TIMEOUTS_MS = [30000, 120000];

async function startBrowser(extraArgs, launch = puppeteer.launch) {
  const failures = [];
  let candidates = findBrowsers();
  for (const timeout of LAUNCH_TIMEOUTS_MS) {
    const slow = [];
    for (const executablePath of candidates) {
      const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-browser-'));
      try {
        const browser = await launch({
          executablePath,
          headless: true,
          timeout,
          protocolTimeout: 60000,
          userDataDir,
          args: ['--no-sandbox', '--disable-gpu'].concat(extraArgs || []),
        });
        return { browser, executablePath, userDataDir, failures };
      } catch (err) {
        if (err.name === 'TimeoutError') slow.push(executablePath);
        failures.push(`${path.basename(executablePath)}: ${String(err.message || err).split('\n')[0]}`);
        killProcessesUsing(userDataDir);
        await removeBrowserProfile(userDataDir, killProcessesUsing);
      }
    }
    candidates = slow;
  }
  return { browser: null, executablePath: null, userDataDir: null, failures };
}

/*
  When test/run.js puts several files in one process (helpers/sharedProcess.js), they use one browser
  per set of launch flags: each launchBrowser() then answers a browser whose pages live in a context of
  their own, and closing it closes that context only.
*/
const SHARED = Symbol.for('aw.test.browsers');

async function sharedLaunch(pool, extraArgs) {
  const key = (extraArgs || []).join(' ');
  if (!pool.has(key)) {
    pool.set(
      key,
      startBrowser(extraArgs).then((launched) => ({ ...launched, shutDown: () => stopBrowser(launched.browser, launched.userDataDir) }))
    );
  }
  const launched = await pool.get(key);
  if (!launched.browser) return { browser: null, executablePath: null, userDataDir: null, failures: launched.failures };
  if (!launched.browser.connected) {
    // A test closed or crashed it: the next one gets a fresh browser rather than its failure.
    pool.delete(key);
    return sharedLaunch(pool, extraArgs);
  }
  const contexts = [await launched.browser.createBrowserContext()];
  const own = {
    newPage: () => contexts[0].newPage(),
    pages: async () => (await Promise.all(contexts.map((context) => context.pages()))).flat(),
    createBrowserContext: async (options) => {
      contexts.push(await launched.browser.createBrowserContext(options));
      return contexts[contexts.length - 1];
    },
    close: () => Promise.all(contexts.splice(0).map((context) => context.close().catch(() => {}))),
  };
  const browser = new Proxy(launched.browser, {
    get(target, name) {
      if (Object.hasOwn(own, name)) return own[name];
      const value = Reflect.get(target, name, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  return { browser, executablePath: launched.executablePath, userDataDir: null, failures: launched.failures };
}

function launchBrowser(extraArgs) {
  const pool = globalThis[SHARED];
  return pool ? sharedLaunch(pool, extraArgs) : startBrowser(extraArgs);
}

function skipReason(failures) {
  return failures && failures.length
    ? `no usable Chromium-family browser - ${failures.join(' | ')}`
    : 'no Chromium-family browser installed';
}

/*
  killProcessesUsing() spawns PowerShell and walks Win32_Process, which costs one to three seconds
  every time. A browser whose close() resolved has already taken its children with it, so the sweep
  only runs when close() failed. removeBrowserProfile() still calls it from inside its retry loop,
  so a profile actually held by a survivor is not left behind.
*/
async function stopBrowser(browser, userDataDir) {
  let closed = true;
  if (browser) {
    closed = await browser
      .close()
      .then(() => true)
      .catch(() => false);
  }
  if (!closed) killProcessesUsing(userDataDir);
  await removeBrowserProfile(userDataDir, killProcessesUsing);
}

const closeBrowser = (browser, userDataDir) => (globalThis[SHARED] && !userDataDir ? browser && browser.close() : stopBrowser(browser, userDataDir));

/*
  One browser per test file instead of one per test: starting Chromium costs more than most tests.
  Each test gets a context of its own (storage and pages not shared, pages visible so timers run),
  skipped when no browser started and closed when the test is done. A failed close is ignored: it
  must never fail a test that already ran.
*/
function sharedBrowser(extraArgs) {
  const { before, after } = require('node:test');
  let launched = { browser: null, userDataDir: null, failures: [] };
  before(async () => {
    launched = await launchBrowser(extraArgs);
  });
  after(async () => {
    await closeBrowser(launched.browser, launched.userDataDir);
  });
  return async function inContext(t, run) {
    if (!launched.browser) return t.skip(skipReason(launched.failures));
    const context = await launched.browser.createBrowserContext();
    try {
      return await run(context);
    } finally {
      await context.close().catch(() => {});
    }
  };
}

module.exports = { findBrowsers, startBrowser, launchBrowser, closeBrowser, sharedBrowser, killProcessesUsing, skipReason, puppeteer };
