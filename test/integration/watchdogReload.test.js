'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

// watchdog.js opens pipes and spawns watchers on require, so its reload methods are lifted out and run
// here; a live run only reaches the non-overlapping path.
const source = fs.readFileSync(path.join(__dirname, '..', '..', 'watchdog', 'watchdog.js'), 'utf8');

function methodSource(name) {
  const found = new RegExp(`^  ${name}: ((?:async )?function \\(\\) \\{[\\s\\S]*?\\n  \\}),`, 'm').exec(source);
  assert.ok(found, `method ${name} not found`);
  return found[1];
}

const build = (code, globals) => new Function(...Object.keys(globals), `return ${code};`)(...Object.values(globals));

// The real start() with everything it opens replaced by `pass`.
function startAround(pass) {
  const real = methodSource('start');
  const code = real.replace(/(this\.starting = true;\s*try \{)[\s\S]*(\n    \} finally \{)/, '$1 await pass();$2');
  assert.notEqual(code, real, 'the body of start() not found');
  return { starting: false, restartPending: false, start: build(code, { pass, debug: { log() {} } }) };
}

test('the options watcher debounces instead of restarting per write', () => {
  // Settings autosave rewrites options.ini many times per gesture; each write must not cost a full
  // watchdog restart (23 restarts in 28s were observed in the field).
  assert.match(source, /const OPTIONS_RELOAD_DEBOUNCE_MS = \d+/, 'the coalescing window must be named');
  assert.match(
    source,
    /if \(evt === 'update'[^\n]*\) self\.scheduleOptionsReload\(\);/,
    'the watcher callback must only schedule, never restart inline'
  );
  assert.match(source, /clearTimeout\(this\.optionsReloadTimer\)/, 'a pending reload must be pushed back by a later write');
});

test('only a write restarts the watchdog, not its own read coming back as an access-time event', () => {
  // NTFS reports the access time an hour after each read, which restarted every watcher hourly.
  assert.match(
    source,
    /self\.optionsStamp = fileStamp\(cfg_file\.option\);\s*self\.options = await settings\.load\(cfg_file\.option\)/,
    'the stamp must be taken before the read, so a save landing during it still reloads'
  );
  assert.match(source, /evt === 'update' && !sameStamp\(self\.optionsStamp, fileStamp\(cfg_file\.option\)\)/);
});

test('a burst of option writes collapses into one reload', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const DEBOUNCE_MS = Number(/const OPTIONS_RELOAD_DEBOUNCE_MS = (\d+)/.exec(source)[1]);
  const logged = [];
  let reloads = 0;
  const app = {
    optionsReloadTimer: null,
    start: () => (reloads += 1),
    scheduleOptionsReload: build(methodSource('scheduleOptionsReload'), {
      OPTIONS_RELOAD_DEBOUNCE_MS: DEBOUNCE_MS,
      debug: { log: (line) => logged.push(line), warn() {} },
      playtimeMonitorEmitter: { reloadGameIndex: async () => {} },
    }),
  };

  // Twelve writes, each landing well inside the window - the shape of one settings gesture.
  for (let i = 0; i < 12; i += 1) {
    app.scheduleOptionsReload();
    t.mock.timers.tick(DEBOUNCE_MS / 3);
  }
  assert.equal(reloads, 0, 'no restart may fire while writes are still arriving');

  t.mock.timers.tick(DEBOUNCE_MS);
  assert.equal(reloads, 1, 'a burst of writes must restart the watchdog exactly once');
  assert.equal(logged.length, 1, 'the burst is announced once, not per write');

  app.scheduleOptionsReload();
  t.mock.timers.tick(DEBOUNCE_MS);
  assert.equal(reloads, 2, 'a later, separate save still reloads');
  assert.equal(logged.length, 2, 'and is announced on its own');
});

test('overlapping reloads run one pass at a time, and end with one more', async () => {
  let running = 0;
  let passes = 0;
  const app = startAround(async () => {
    passes += 1;
    running += 1;
    assert.equal(running, 1, 'two passes would each open their own watchers');
    await new Promise((resolve) => setImmediate(resolve));
    running -= 1;
  });

  await Promise.all([app.start(), app.start(), app.start(), app.start()]);
  assert.equal(passes, 2, 'three saves during a pass collapse into exactly one extra pass');
});

test('a failing pass still releases the guard', async () => {
  let passes = 0;
  const app = startAround(async () => {
    passes += 1;
    if (passes === 1) throw new Error('settings load failed');
  });
  await assert.rejects(app.start(), /settings load failed/);
  await app.start();
  assert.equal(passes, 2, 'a crashed pass must not wedge the guard shut forever');
});
