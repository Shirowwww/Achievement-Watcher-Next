'use strict';

const path = require('node:path');

const REPO = path.join(__dirname, '..', '..');
const SHARED = path.join(__dirname, 'sharedProcess.js');

/*
  A node:test reporter for test/run.js, written to its own file next to the usual output: one line
  per test file that failed, one with the time of each top-level test, and one with the run's counts.
  The runner reads it to rerun failed files alone and to print the slowest files and a total.
  In a shared process (sharedProcess.js) the top level is one test per file, named after it.
*/
module.exports = async function* runReport(source) {
  let wrappers = 0;
  let ownTests = 0;
  for await (const event of source) {
    const settled = event.type === 'test:pass' || event.type === 'test:fail';
    const topLevel = settled && event.data.nesting === 0 && event.data.file;
    if (settled && event.data.nesting === 1) ownTests += 1;
    if (topLevel) {
      const shared = path.resolve(event.data.file) === SHARED;
      const file = shared ? path.join(REPO, event.data.name) : event.data.file;
      // A bare script has no test of its own: there the wrapper is the test.
      if (shared && event.type === 'test:pass' && ownTests > 0) wrappers += 1;
      ownTests = 0;
      yield `time ${Math.round(event.data.details.duration_ms)} ${file}\n`;
      if (event.type === 'test:fail') yield `fail ${file}\n`;
    } else if (event.type === 'test:summary' && event.data.file === undefined) {
      const { passed, failed, cancelled } = event.data.counts;
      yield `counts ${passed - wrappers} ${failed} ${cancelled}\n`;
    }
  }
};
