'use strict';

/*
  On a saturated PC a browser can need more than the usual launch time. The browser tests skip without
  one, so giving up at once turned a whole file into "0 passed, 0 failed" after minutes of cleanup.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startBrowser } = require('../helpers/chromium');
const { removeBrowserProfile } = require('../helpers/browserProfileCleanup');

test('a browser too slow for the first try gets a longer one', async () => {
  const names = ['ProgramFiles', 'ProgramFiles(x86)', 'PUPPETEER_EXECUTABLE_PATH'];
  const saved = names.map((name) => [name, process.env[name]]);
  // One "browser" on this PC: any file that exists.
  for (const name of names) process.env[name] = path.join(os.tmpdir(), 'aw-no-browser-here');
  process.env.PUPPETEER_EXECUTABLE_PATH = process.execPath;
  const slow = { name: 'slow browser' };
  const allowed = [];
  const launch = async ({ timeout }) => {
    allowed.push(timeout);
    if (allowed.length === 1) throw Object.assign(new Error('Timed out while waiting for the WS endpoint URL'), { name: 'TimeoutError' });
    return slow;
  };
  try {
    const launched = await startBrowser([], launch);
    assert.equal(launched.browser, slow);
    assert.ok(allowed[1] > allowed[0]);
    fs.rmSync(launched.userDataDir, { recursive: true, force: true });
  } finally {
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test('a profile that stays locked is given up on in seconds, however slow the sweep is', async (t) => {
  t.mock.method(fs.promises, 'rm', async () => {
    throw Object.assign(new Error('locked'), { code: 'EPERM' });
  });
  t.mock.method(process, 'emitWarning', () => {});
  let now = 1000;
  t.mock.method(Date, 'now', () => now);
  let sweeps = 0;
  const removed = await removeBrowserProfile('some-profile', () => {
    sweeps += 1;
    now += 30000; // PowerShell starved until its own timeout
  });
  assert.equal(removed, false);
  assert.equal(sweeps, 1);
});
