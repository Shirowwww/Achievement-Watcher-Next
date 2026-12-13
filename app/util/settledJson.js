'use strict';

/*
  A launcher's settings JSON read while the launcher saves it. An atomic save truncates or replaces
  the file, so a read can land on an empty or half-written copy: that is read again a few times, then
  the last good copy of the same file stands in while the file is fresh from a write. A file that is
  gone forgets it; one broken for longer than a save takes says nothing.
  Synchronous and dependency-free: the Watchdog loads the parsers that use it.
*/

const fs = require('fs');
const path = require('path');

const ATTEMPTS = 3;
const WAIT_MS = 40;
const MAX_REMEMBERED = 256;
const SAVE_WINDOW_MS = 60 * 1000;
const lastGood = new Map();

// Parsers run in the renderer too, where Atomics.wait on the main thread is refused.
function pause(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      /* busy wait: short and bounded */
    }
  }
}

// { state: 'ok', text }, or a state: 'missing', 'refused' (not a file, too large), 'unsettled'.
function readOnce(file, maxBytes) {
  let stat;
  try {
    stat = fs.lstatSync(file);
  } catch (err) {
    return err && err.code === 'ENOENT' ? { state: 'missing' } : { state: 'unsettled' };
  }
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > maxBytes) return { state: 'refused' };
  try {
    return { state: 'ok', text: fs.readFileSync(file, 'utf8').replace(/^﻿/, ''), mtimeMs: stat.mtimeMs };
  } catch (err) {
    return err && err.code === 'ENOENT' ? { state: 'missing' } : { state: 'unsettled' };
  }
}

function remember(key, value) {
  lastGood.delete(key);
  if (lastGood.size >= MAX_REMEMBERED) lastGood.delete(lastGood.keys().next().value);
  lastGood.set(key, value);
}

/**
 * The parsed JSON of `file`, or null when it is missing, refused or never read whole.
 * @param {string} file
 * @param {{ maxBytes?: number, attempts?: number, waitMs?: number }} [options]
 * @returns {unknown}
 */
function readSettledJson(file, { maxBytes = 4 * 1024 * 1024, attempts = ATTEMPTS, waitMs = WAIT_MS } = {}) {
  const key = path.resolve(String(file || ''));
  let changedAt = Date.now();
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt > 0) pause(waitMs);
    const read = readOnce(key, maxBytes);
    if (read.state === 'missing' || read.state === 'refused') {
      lastGood.delete(key);
      return null;
    }
    if (read.state !== 'ok') continue;
    changedAt = read.mtimeMs;
    if (!read.text.trim()) continue;
    try {
      const value = JSON.parse(read.text);
      remember(key, structuredClone(value));
      return value;
    } catch {
      /* half-written: read again */
    }
  }
  // Broken for longer than a save takes: the file itself is damaged, and says nothing.
  const saving = Date.now() - changedAt < SAVE_WINDOW_MS;
  return saving && lastGood.has(key) ? structuredClone(lastGood.get(key)) : null;
}

const forgetSettledJson = () => lastGood.clear();

module.exports = { readSettledJson, forgetSettledJson };
