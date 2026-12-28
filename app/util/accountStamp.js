'use strict';

const { youngerThan } = require('./cacheFreshness.js');

const RETRY_MS = 60 * 60 * 1000;

function importIncomplete(result) {
  if (!result) return true;
  return Number(result.failed) > 0 || result.rateLimited === true || Number(result.historyTotal ?? result.total) === 0;
}

const isDue = (at, everyMs, now = Date.now()) => !youngerThan(now - Number(at || 0), everyMs);

// An import that failed in part or found nothing is due again in an hour, not after the full period.
function stampTime(result, everyMs, now = Date.now()) {
  return importIncomplete(result) ? now - everyMs + RETRY_MS : now;
}

// The refresh pass only runs every six hours, so a bad import gets one retry of its own per account.
function createRetries({ setTimer = setTimeout, log = () => {} } = {}) {
  const planned = new Set();
  return function retryLater(name, job) {
    if (planned.has(name)) return;
    planned.add(name);
    const timer = setTimer(() => {
      Promise.resolve()
        .then(job)
        .catch((err) => log(`[accounts] ${name} retry failed: ${(err && (err.code || err.message)) || err}`));
    }, RETRY_MS + 60 * 1000);
    timer?.unref?.();
  };
}

module.exports = { stampTime, isDue, importIncomplete, createRetries, RETRY_MS };
