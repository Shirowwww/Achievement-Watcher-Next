'use strict';

/*
  A browser that cannot be launched on this PC fails the same way at every start of the app, so the
  failure is remembered on disk for a few hours: the scrapes that need it give up at once instead of
  paying a launch attempt each session (#269). A launch that works clears it.
*/
const fs = require('fs');
const path = require('path');

const RETRY_AFTER_MS = 6 * 60 * 60 * 1000;
// Failures the disk would not take, held for this session only.
const unsaved = new Map();

function memoFile(userDataPath) {
  return path.join(userDataPath, 'cache', 'browser-launch.json');
}

// The time of the remembered failure while it still holds, else 0.
function failedRecently(userDataPath, now = Date.now()) {
  let at;
  try {
    at = Number(JSON.parse(fs.readFileSync(memoFile(userDataPath), 'utf8')).failedAt);
  } catch {
    at = unsaved.get(userDataPath);
  }
  return Number.isFinite(at) && at <= now && now - at < RETRY_AFTER_MS ? at : 0;
}

function rememberFailure(userDataPath, reason, now = Date.now()) {
  try {
    const file = memoFile(userDataPath);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ failedAt: now, reason: String(reason || '').slice(0, 500) }));
  } catch {
    unsaved.set(userDataPath, now);
  }
}

function forgetFailure(userDataPath) {
  unsaved.delete(userDataPath);
  try {
    fs.rmSync(memoFile(userDataPath), { force: true });
  } catch {
    /* best effort */
  }
}

module.exports = { RETRY_AFTER_MS, memoFile, failedRecently, rememberFailure, forgetFailure };
