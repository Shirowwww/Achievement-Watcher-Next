'use strict';

/*
  A run that says nothing must end on the idle budget, not on the hard one: generate_emu_config -anon
  reaches a Steam CM, then can sit there for good, and the game box stayed on "Advanced data" for the
  full five minutes. A run that keeps talking survives past that same budget.
*/
const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const MODULE = path.join(__dirname, '..', '..', 'app', 'parser', 'genEmuConfig.js');

// The module with a tool that never really starts: each run hands its fake process to the test.
function loadGenerator(t) {
  const started = [];
  const killed = [];
  t.mock.method(childProcess, 'spawn', (exe, args) => {
    if (exe === 'taskkill') return killed.push(args[1]);
    const child = Object.assign(new EventEmitter(), {
      pid: 1000 + started.length,
      stdin: { end() {} },
      stdout: new EventEmitter(),
      stderr: new EventEmitter(),
      kill: () => killed.push(String(child.pid)),
    });
    started.push(child);
    return child;
  });
  const cached = require.cache[MODULE];
  delete require.cache[MODULE];
  const gen = require(MODULE);
  if (cached) require.cache[MODULE] = cached;
  else delete require.cache[MODULE];

  const dir = makeTempDir('aw-genemu-idle-');
  const exe = path.join(dir, gen._internal.TOOL_NAME);
  fs.writeFileSync(exe, '');
  const work = path.join(dir, 'temp');
  fs.mkdirSync(work);
  t.mock.method(os, 'tmpdir', () => work);
  const start = async (options) => {
    const outcome = gen.generate({ tool: { exe, dir, tag: 'test' }, appid: '480', timeout: 60000, ...options }).then(
      () => 'done',
      (err) => err.message
    );
    await new Promise((resolve) => setImmediate(resolve));
    return { outcome, child: started.at(-1) };
  };
  return { start, killed, outputFolder: path.join(dir, '_OUTPUT', '480'), workFolders: () => fs.readdirSync(work) };
}

// Only while the clock is moved by hand: the clean-up afterwards runs on the real one.
function withClock(run) {
  mock.timers.enable({ apis: ['setTimeout'] });
  return Promise.resolve(run()).finally(() => mock.timers.reset());
}

test('generate_emu_config ends a silent run early', async (t) => {
  const { start, killed, workFolders } = loadGenerator(t);
  const { outcome, child } = await withClock(async () => {
    const run = await start({ idleTimeout: 20000 });
    run.child.stdout.emit('data', 'connecting');
    mock.timers.tick(19999);
    assert.deepEqual(killed, []);
    mock.timers.tick(1);
    return run;
  });
  assert.match(await outcome, /no output for 20s/);
  assert.deepEqual(killed, [String(child.pid)], 'the tool does not stay behind');
  assert.deepEqual(workFolders(), [], 'nor does its work folder');
});

test('generate_emu_config lets a run that keeps talking go past the idle budget', async (t) => {
  const { start, killed, workFolders } = loadGenerator(t);
  const { outcome } = await withClock(async () => {
    const run = await start({ idleTimeout: 10000 });
    for (let i = 0; i < 5; i += 1) {
      mock.timers.tick(9000);
      run.child.stdout.emit('data', `working ${i}`);
    }
    run.child.emit('close', 0);
    return run;
  });
  assert.match(await outcome, /produced no steam_settings/);
  assert.deepEqual(killed, []);
  assert.deepEqual(workFolders(), []);
});

// Python holds back what it prints to a pipe, so the files are what tells a working tool from a stuck one.
test('generate_emu_config lets a silent run that still writes files go on', async (t) => {
  const { start, killed, outputFolder } = loadGenerator(t);
  const settings = path.join(outputFolder, 'steam_settings');
  const { outcome } = await withClock(async () => {
    const run = await start({ idleTimeout: 20000 });
    fs.mkdirSync(settings, { recursive: true });
    mock.timers.tick(20000);
    assert.deepEqual(killed, [], 'it wrote within the budget');
    const longAgo = new Date(Date.now() - 60000);
    for (const dir of [settings, outputFolder]) fs.utimesSync(dir, longAgo, longAgo);
    mock.timers.tick(20000);
    return run;
  });
  assert.match(await outcome, /no output for 20s/);
  assert.equal(killed.length, 1);
});

// Steam gives an anonymous account no achievement data: asking for it took every such run past its budget.
test('only a signed-in run asks for the achievements', async (t) => {
  const { start } = loadGenerator(t);
  const switchesOf = async (options) => {
    const { outcome, child } = await start(options);
    child.emit('close', 1);
    await outcome;
    const args = childProcess.spawn.mock.calls.at(-1).arguments[1];
    return ['-anon', '-skip_ach', '-tok'].filter((item) => args.includes(item));
  };
  assert.deepEqual(await switchesOf({}), ['-anon', '-skip_ach']);
  assert.deepEqual(await switchesOf({ login: { username: 'u', password: 'p' } }), ['-tok']);
});

test('generate_emu_config ends a run that talks for longer than the whole budget', async (t) => {
  const { start, killed } = loadGenerator(t);
  const { outcome } = await withClock(async () => {
    const run = await start({ idleTimeout: 10000 });
    for (let i = 0; i < 10; i += 1) {
      run.child.stdout.emit('data', `working ${i}`);
      mock.timers.tick(6000);
    }
    return run;
  });
  assert.match(await outcome, /timed out after 60s/);
  assert.equal(killed.length, 1);
});

// Steam answers a refused password with nothing, which the tool turns into a Python traceback.
test('a sign-in Steam refused is said in words', async (t) => {
  const { start } = loadGenerator(t);
  const { outcome, child } = await start({ login: { username: 'u', password: 'p' } });
  child.stderr.emit('data', "steam.webauth.WebAuthException: (KeyError('client_id'), {'response': {}})");
  child.emit('close', 1);
  assert.match(await outcome, /^Steam refused the sign-in/);
  assert.doesNotMatch(await outcome, /KeyError/);
});
