'use strict';

// --test-force-exit ends a process without waiting for its output: under Linux a pipe is written in
// the background, and up to 200 results a run never reached the report. Node already does this on Windows.
const handle = process.stdout._handle;
if (process.env.NODE_TEST_CONTEXT && handle && typeof handle.setBlocking === 'function') handle.setBlocking(true);
