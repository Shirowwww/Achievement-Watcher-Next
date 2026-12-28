'use strict';

const WINDOW_MS = 10 * 60 * 1000;

// True once `limit` failures fall within the window: a dead subsystem fails again and again, while
// lost promises days apart are no reason to drop every watcher.
function createRejectionBudget({ limit = 3, windowMs = WINDOW_MS } = {}) {
  let recent = [];
  return (now = Date.now()) => {
    recent = [...recent.filter((at) => now - at < windowMs), now];
    return recent.length >= limit;
  };
}

module.exports = { createRejectionBudget };
