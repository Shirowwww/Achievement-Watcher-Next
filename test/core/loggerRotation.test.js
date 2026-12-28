'use strict';

/*
  The size cap used to be checked only when a stream was opened, which happens once per file per
  process. The Watchdog runs for days, so a chatty subsystem grew its log well past the cap until the
  next restart. The roll now happens on the write that crosses it.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Logger = require('../../app/util/logger.js');

function flush(stream) {
  return stream ? new Promise((resolve) => stream.end(resolve)) : Promise.resolve();
}

test('a log that crosses its cap mid-session is rolled, not left to grow', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-logger-roll-'));
  const file = path.join(dir, 'logs', 'parser.log');
  let logger;
  try {
    logger = new Logger({ file, maxBytes: 2000, allowDuringTests: true });
    for (let i = 0; i < 200; i += 1) logger.log(`line ${i} ${'x'.repeat(100)}`);

    // The roll closes the old handle before renaming (Windows refuses otherwise), so it settles a
    // few ticks after the write that triggered it. The live log is missing between two rolls, so it
    // is measured in the same call that finds it.
    const deadline = Date.now() + 5000;
    const measure = () => (fs.existsSync(`${file}.1`) ? fs.statSync(file, { throwIfNoEntry: false }) : undefined);
    let live = measure();
    while (!live && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 25));
      live = measure();
    }

    assert.ok(fs.existsSync(`${file}.1`), 'the previous log is kept as .1');
    assert.ok(live, 'a live log is written again after the roll');
    assert.ok(live.size < 2000 * 3, 'the live log stays near its cap instead of growing without bound');
  } finally {
    await flush(logger && logger.stream);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// The roll waits for the old handle to close, so a line logged during that gap is held and replayed
// rather than dropped or written into the file that is being renamed away.
test('a line logged while the file is rolling is not lost', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-logger-roll-after-'));
  const file = path.join(dir, 'logs', 'parser.log');
  let logger;
  try {
    logger = new Logger({ file, maxBytes: 500, allowDuringTests: true });
    for (let i = 0; i < 50; i += 1) logger.log(`filler ${'y'.repeat(60)}`);
    logger.log('the line that matters');

    const deadline = Date.now() + 5000;
    let contents = '';
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 25));
      contents = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      if (contents.includes('the line that matters')) break;
    }
    assert.match(contents, /the line that matters/);
  } finally {
    await flush(logger && logger.stream);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// A read-only profile: every process makes its logger first, so a throw here stopped the start.
test('a log folder that cannot be made costs the log, not the start', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-log-refused-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'taken'), '');

  const logger = new Logger({ file: path.join(dir, 'taken', 'logs', 'app.log'), allowDuringTests: true });

  assert.doesNotThrow(() => logger.log('still running'));
});
