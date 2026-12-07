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

test('the main process launches with a short timeout, retries once with extensions on, and consults the memo', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'init.js'), 'utf8');
  const start = src.indexOf('async function launchPuppeteerBrowser(');
  const end = src.indexOf('\n}\n', start);
  assert.ok(start !== -1 && end !== -1, 'launchPuppeteerBrowser found');
  const launcher = src.slice(start, end);
  assert.match(launcher, /timeout: PUPPETEER_LAUNCH_TIMEOUT_MS/);
  assert.match(launcher, /launchOnce\(executablePath, true\)/);
  assert.match(launcher, /memo\.rememberFailure\(userData/);
  assert.match(launcher, /memo\.forgetFailure\(userData\)/);
  const startAt = src.indexOf('async function startPuppeteer(');
  assert.ok(startAt !== -1);
  assert.match(src.slice(startAt, src.indexOf('\n}\n', startAt)), /browserLaunchBlockedSince\(\)/);
  const timeout = Number((src.match(/const PUPPETEER_LAUNCH_TIMEOUT_MS = (\d+);/) || [])[1]);
  assert.ok(timeout > 0 && timeout <= 20000, 'a launch that never answers gives up quickly');
});
