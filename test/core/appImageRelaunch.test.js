'use strict';

// The updated AppImage starts after the old process exits and without its file descriptors, which
// would otherwise keep the old version mounted.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { launchAfterExit, keepPrevious, restorePrevious, forgetPrevious, rolledBackVersion, carriedSwitches } = require('../../app/util/appImageRelaunch.js');

const linuxOnly = { skip: process.platform !== 'linux' && 'Linux-only' };

async function waitForFile(file, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (!fs.existsSync(file) || fs.statSync(file).size === 0) {
    if (Date.now() > deadline) throw new Error(`${file} never appeared`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return fs.readFileSync(file, 'utf8');
}

test('the new AppImage starts only after the old process exits, with no inherited descriptor', linuxOnly, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-relaunch-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const report = path.join(dir, 'report');
  const fakeApp = path.join(dir, 'AW.AppImage');
  // `exec >` rather than `{ ...; } >`, which would park the old stdout on a spare descriptor.
  fs.writeFileSync(fakeApp, `#!/bin/bash\nprintf '%s\\n' "$@" > "${report}.args"\nexec > "${report}.tmp"\ndate +%s%3N\nls /proc/$$/fd\nmv "${report}.tmp" "${report}"\n`, { mode: 0o755 });

  const old = spawn('sleep', ['1']);
  const exitedAt = new Promise((resolve) => old.on('exit', () => resolve(Date.now())));
  // fd 3 stands for the AppImage runtime's pipe, open and inheritable in the process that relaunches.
  const spawnWithPipe = (cmd, args, options) => spawn(cmd, args, { ...options, stdio: ['ignore', 'ignore', 'ignore', 'pipe'] });

  launchAfterExit(fakeApp, { pid: old.pid, args: ['--password-store=basic', 'two words'], spawnFn: spawnWithPipe });
  const [startedMs, ...fds] = (await waitForFile(report)).trim().split('\n');
  assert.deepEqual(fs.readFileSync(`${report}.args`, 'utf8').trim().split('\n'), ['--password-store=basic', 'two words']);

  // The old process is reaped a moment after it dies, hence the small allowance.
  assert.ok(Number(startedMs) >= (await exitedAt) - 100, 'the app started before the old process exited');
  // 255 is the fake app's own script, opened by the bash that runs it.
  const inherited = fds.filter((fd) => fd !== '255').sort();
  assert.deepEqual(inherited, ['0', '1', '2'], `the app received descriptors ${fds.join(',')}`);
});

test('the relaunch goes through bash with the AppImage and the pid to wait for', () => {
  const calls = [];
  const fakeSpawn = (cmd, args, options) => {
    calls.push({ cmd, args, options });
    return { unref() {} };
  };
  launchAfterExit('/home/p/AW 3.12.0.AppImage', { pid: 4242, args: ['--password-store=basic'], spawnFn: fakeSpawn });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].cmd, '/bin/bash');
  // The three empty-handed ones: no previous version was kept.
  assert.deepEqual(calls[0].args.slice(2), ['/home/p/AW 3.12.0.AppImage', '4242', '', '', '--update-rolled-back=', '--password-store=basic']);
  assert.equal(calls[0].options.detached, true);
});

test("the relaunch leaves out the old mount's library paths", () => {
  let env = null;
  const spawnFn = (cmd, args, options) => {
    env = options.env;
    return { unref() {} };
  };
  launchAfterExit('/a/AW.AppImage', { env: { HOME: '/home/p', APPDIR: '/tmp/.mount_x', LD_LIBRARY_PATH: '/tmp/.mount_x/usr/lib', LD_PRELOAD: 'x.so' }, spawnFn });
  assert.deepEqual(env, { HOME: '/home/p' });
});

test('a failed install gets the running version back, and a started one drops its copy', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-previous-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const current = path.join(dir, 'AW-3.13.0.AppImage');
  const next = path.join(dir, 'AW-3.13.1.AppImage');
  fs.writeFileSync(current, 'old');

  const kept = keepPrevious(current);
  assert.equal(fs.readFileSync(kept, 'utf8'), 'old');
  // What electron-updater does before a move that fails half-way.
  fs.unlinkSync(current);
  fs.writeFileSync(next, 'half');
  assert.equal(restorePrevious(current, next), true);
  assert.deepEqual(fs.readdirSync(dir), ['AW-3.13.0.AppImage']);
  assert.equal(fs.readFileSync(current, 'utf8'), 'old');
  assert.equal(restorePrevious(current), false, 'nothing kept, nothing touched');

  // An install that failed before it removed anything.
  keepPrevious(current);
  assert.equal(restorePrevious(current), true);
  assert.deepEqual(fs.readdirSync(dir), ['AW-3.13.0.AppImage']);

  keepPrevious(current);
  forgetPrevious(next);
  assert.deepEqual(fs.readdirSync(dir), ['AW-3.13.0.AppImage'], 'found from the new name too');
  assert.equal(keepPrevious(path.join(dir, 'gone.AppImage')), '');
});

test('the rollback switch names a version once and is not handed to the next update', () => {
  const argv = ['AW', '--hidden', '--password-store=basic', '--update-rolled-back=3.13.1'];
  assert.equal(rolledBackVersion(argv), '3.13.1');
  assert.equal(rolledBackVersion(['AW']), '');
  assert.deepEqual(carriedSwitches(argv), ['--password-store=basic']);
});

// A fake update: `next` runs `body`, the old version writes its arguments to `report`.
function fakeUpdate(t, body) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-rollback-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const current = path.join(dir, 'AW-1.AppImage');
  const next = path.join(dir, 'AW-2.AppImage');
  const report = path.join(dir, 'report');
  const ran = path.join(dir, 'ran');
  fs.writeFileSync(current, `#!/bin/bash\nprintf '%s\\n' "$@" > "${report}.tmp"\nmv "${report}.tmp" "${report}"\n`, { mode: 0o755 });
  const kept = keepPrevious(current);
  fs.unlinkSync(current);
  fs.writeFileSync(next, `#!/bin/bash\necho ran > "${ran}"\n${body(kept)}\n`, { mode: 0o755 });
  const helper = launchAfterExit(next, { pid: 2 ** 22 + 1, args: ['--password-store=basic'], replaced: current, version: '3.13.1' });
  return { current, next, report, ran, kept, done: new Promise((resolve) => helper.on('exit', resolve)) };
}

test('a new version that dies before it is up gives way to the previous one', linuxOnly, async (t) => {
  const { current, next, report, kept } = fakeUpdate(t, () => 'exit 134');
  assert.deepEqual((await waitForFile(report)).trim().split('\n'), ['--password-store=basic', '--update-rolled-back=3.13.1']);
  assert.ok(fs.existsSync(current));
  assert.ok(!fs.existsSync(next) && !fs.existsSync(kept));
});

test('a new version that starts, however slowly, or is closed on purpose is left alone', linuxOnly, async (t) => {
  for (const [name, body] of [
    ['slow start, then a crash', (kept) => `sleep 1.5; rm -f "${kept}"; sleep 1; exit 134`],
    ['handed over to another process', () => 'exit 0'],
    ['terminated', () => 'kill -TERM $$'],
  ]) {
    const { current, next, report, ran, done } = fakeUpdate(t, body);
    await done;
    assert.ok(fs.existsSync(ran), name);
    assert.ok(fs.existsSync(next) && !fs.existsSync(current) && !fs.existsSync(report), name);
  }
});
