'use strict';

// Settings > General "Keep the window in memory": a hidden main window is never released, so
// reopening it is instant at the cost of its renderer's memory. Off unless set to exactly true.
function keepsMainWindowInMemory(config) {
  return Boolean(config && config.general && config.general.keepWindowInMemory === true);
}

module.exports = { keepsMainWindowInMemory };
