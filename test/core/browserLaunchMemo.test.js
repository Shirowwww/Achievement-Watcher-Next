'use strict';

// #269: Edge quit at launch on one PC at every start of the app, and each start paid the attempt
// again. A failed launch is remembered across sessions for a few hours, then tried once more.

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const memo = require('../../app/util/browserLaunchMemo.js');

const HOUR = 60 * 60 * 1000;

test('a failed browser launch is remembered across app restarts, then tried again after a few hours', () => {
  const userData = makeTempDir('aw-browser-memo-');
  const failedAt = Date.now() - HOUR;
  assert.equal(memo.failedRecently(userData), 0, 'nothing remembered on a fresh profile');

  memo.rememberFailure(userData, 'Failed to launch the browser process: Code: 0', failedAt);
  // A new session reads the file, not a flag of the process that failed.
  assert.equal(memo.failedRecently(userData, failedAt + HOUR), failedAt);
  assert.equal(memo.failedRecently(userData, failedAt + memo.RETRY_AFTER_MS + 1), 0, 'the next try comes after the delay');
  assert.ok(memo.RETRY_AFTER_MS >= 2 * HOUR && memo.RETRY_AFTER_MS <= 24 * HOUR);
});

test('a launch that works clears the memo, and a broken or future-dated one is ignored', () => {
  const userData = makeTempDir('aw-browser-memo-');
  memo.rememberFailure(userData, 'boom');
  memo.forgetFailure(userData);
  assert.equal(memo.failedRecently(userData), 0);

  fs.mkdirSync(path.dirname(memo.memoFile(userData)), { recursive: true });
  fs.writeFileSync(memo.memoFile(userData), '{not json');
  assert.equal(memo.failedRecently(userData), 0);
  fs.writeFileSync(memo.memoFile(userData), JSON.stringify({ failedAt: Date.now() + HOUR }));
  assert.equal(memo.failedRecently(userData), 0, 'a clock set back must not block the browser for days');
});

const { launchInstalledBrowser, LAUNCH_TIMEOUT_MS } = require('../../app/util/puppeteerBrowser.js');

test('an early exit is tried once more with extensions on, then no process launches again until a success', async () => {
  const userData = makeTempDir('aw-browser-memo-');
  const launches = [];
  const failing = async (options) => {
    launches.push(options);
    throw new Error('Failed to launch the browser process: Code: 0');
  };
  const run = (launch) => launchInstalledBrowser({ userData }, { browsers: () => ['edge'], launch });
  await assert.rejects(run(failing), /Code: 0/);
  assert.deepEqual(launches.map((options) => options.args.includes('--disable-extensions')), [true, false]);
  assert.ok(launches.every((options) => options.timeout === LAUNCH_TIMEOUT_MS));
  assert.ok(LAUNCH_TIMEOUT_MS > 0 && LAUNCH_TIMEOUT_MS <= 20000, 'a launch that never answers gives up quickly');

  assert.ok(memo.failedRecently(userData) > 0, 'on disk, for the other processes');
  await assert.rejects(run(failing), /No usable browser/);
  assert.equal(launches.length, 2);

  memo.rememberFailure(userData, 'old', Date.now() - memo.RETRY_AFTER_MS - 1);
  assert.equal(await run(async () => 'browser'), 'browser');
  assert.equal(fs.existsSync(memo.memoFile(userData)), false, 'a success clears it');
});

test('a failure the disk refuses still holds for the session', () => {
  const file = path.join(makeTempDir('aw-browser-memo-'), 'not-a-folder');
  fs.writeFileSync(file, '');
  memo.rememberFailure(file, 'boom');
  assert.ok(memo.failedRecently(file) > 0);
  memo.forgetFailure(file);
  assert.equal(memo.failedRecently(file), 0);
});

test('the main process launches through the shared launcher and consults the memo', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'init.js'), 'utf8');
  const body = (name) => {
    const start = src.indexOf(`async function ${name}(`);
    assert.ok(start !== -1, `${name} found`);
    return src.slice(start, src.indexOf('\n}\n', start));
  };
  assert.match(body('launchPuppeteerBrowser'), /launchInstalledBrowser\(\{\s*userData,/);
  assert.match(body('startPuppeteer'), /browserLaunchBlockedSince\(\)/);
});
