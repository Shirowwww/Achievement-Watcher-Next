'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const gsrClip = require('../notification/gsrClip.js');

test('gpu-screen-recorder is found on PATH first, then as its Flathub package', { skip: process.platform === 'win32' && 'Linux-only' }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gsr-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.equal(gsrClip.locate({ env: { PATH: dir }, flatpak: () => true }), null, 'no flatpak command either');

  const flatpak = path.join(dir, 'flatpak');
  fs.writeFileSync(flatpak, '#!/bin/sh\n', { mode: 0o755 });
  assert.deepEqual(gsrClip.locate({ env: { PATH: dir }, flatpak: () => true }), {
    command: 'flatpak',
    prefix: ['run', '--command=gpu-screen-recorder', gsrClip.FLATPAK_ID],
    via: 'flatpak',
  });
  assert.equal(gsrClip.locate({ env: { PATH: dir }, flatpak: () => false }), null, 'flatpak without the package');

  const binary = path.join(dir, 'gpu-screen-recorder');
  fs.writeFileSync(binary, '#!/bin/sh\n', { mode: 0o755 });
  assert.deepEqual(gsrClip.locate({ env: { PATH: dir }, flatpak: () => true }), { command: binary, prefix: [], via: 'path' });
});

test('the clip settings map onto gpu-screen-recorder options', () => {
  const args = gsrClip.replayArgs(
    { clipCodec: 'av1', clipFps: 30, clipQuality: 'low', clipSeconds: 14 },
    { outDir: '/tmp/r', tokenFile: '/tmp/t', wayland: false }
  );
  assert.deepEqual(args, ['-w', 'screen', '-c', 'mp4', '-k', 'av1', '-f', '30', '-q', 'medium', '-r', '14', '-a', 'default_output', '-o', '/tmp/r']);
});

// The Watchdog no longer creates a clip's folder up front, so the move into it must.
test('a saved replay is moved into a game folder that does not exist yet', async (t) => {
  const { PassThrough } = require('node:stream');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gsr-move-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const replay = path.join(dir, 'replay.mp4');
  fs.writeFileSync(replay, 'mp4');
  const target = path.join(dir, 'Videos', 'Brothers', 'Wishing Well.mp4');
  const stdout = new PassThrough();
  const logs = [];
  const log = { log: (line) => logs.push(line), warn: (line) => logs.push(line) };
  const recorder = gsrClip.createRecorder({ child: { stdout, pid: 1 }, afterMs: 0, log, kill: () => {} });
  const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

  recorder.save(target);
  await tick();
  stdout.write(replay + '\n');
  await tick();

  assert.equal(fs.readFileSync(target, 'utf8'), 'mp4', logs.join('\n'));
});

// #215: with one clip per achievement, an unlock that lands while a replay is pending gets its own
// file, a copy of that replay, rather than joining it.
test('separate clips give a close unlock its own copy of the replay', async (t) => {
  const { PassThrough } = require('node:stream');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gsr-separate-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const replay = path.join(dir, 'replay.mp4');
  fs.writeFileSync(replay, 'mp4');
  const first = path.join(dir, 'Videos', 'Game', 'Last one.mp4');
  const second = path.join(dir, 'Videos', 'Game', 'Platinum.mp4');
  const stdout = new PassThrough();
  const log = { log: () => {}, warn: () => {} };
  let signals = 0;
  const recorder = gsrClip.createRecorder({ child: { stdout, pid: 1 }, afterMs: 0, separate: true, log, kill: () => (signals += 1) });
  const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

  assert.equal(recorder.save(first), first);
  assert.equal(recorder.save(second), second, 'the second unlock keeps its own name');
  await tick();
  assert.equal(signals, 1, 'one replay is asked for both');
  stdout.write(replay + '\n');
  await tick();

  assert.equal(fs.readFileSync(first, 'utf8'), 'mp4');
  assert.equal(fs.readFileSync(second, 'utf8'), 'mp4');
  assert.equal(recorder.busy(), false);
});

test('without separate clips a close unlock still joins the pending replay', () => {
  const { PassThrough } = require('node:stream');
  const recorder = gsrClip.createRecorder({ child: { stdout: new PassThrough(), pid: 1 }, afterMs: 60000, log: { log: () => {}, warn: () => {} }, kill: () => {} });
  assert.equal(recorder.save('/clips/a.mp4'), '/clips/a.mp4');
  assert.equal(recorder.save('/clips/b.mp4'), '/clips/a.mp4');
});

// A replay the tool could not start is only reported on stderr: nothing says so on stdout.
test('after a replay that was never saved, the next clip keeps its own name', async (t) => {
  const { PassThrough } = require('node:stream');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gsr-lost-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date(2026, 5, 23, 23, 10, 5) });
  const replay = path.join(dir, 'Replay_2026-06-23_23-11-05.mp4');
  fs.writeFileSync(replay, 'mp4');
  const lost = path.join(dir, 'Videos', 'Game', 'First.mp4');
  const kept = path.join(dir, 'Videos', 'Game', 'Second.mp4');
  const stdout = new PassThrough();
  const recorder = gsrClip.createRecorder({ child: { stdout, pid: 1 }, afterMs: 0, log: { log: () => {}, warn: () => {} }, kill: () => {} });

  recorder.save(lost);
  t.mock.timers.tick(60000);
  recorder.save(kept);
  t.mock.timers.tick(1);
  stdout.write(replay + '\n');
  await new Promise((resolve) => setImmediate(() => setImmediate(resolve)));

  assert.equal(fs.existsSync(lost), false, 'the first unlock has no clip');
  assert.equal(fs.readFileSync(kept, 'utf8'), 'mp4');
  assert.equal(recorder.busy(), false, 'nothing is waited for any more');
});

test('a replay saved while the next one is already asked for goes to the first unlock', async (t) => {
  const { PassThrough } = require('node:stream');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gsr-slow-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date(2026, 5, 23, 23, 10, 5) });
  const first = path.join(dir, 'Videos', 'Game', 'First.mp4');
  const second = path.join(dir, 'Videos', 'Game', 'Second.mp4');
  const stdout = new PassThrough();
  const recorder = gsrClip.createRecorder({ child: { stdout, pid: 1 }, afterMs: 0, log: { log: () => {}, warn: () => {} }, kill: () => {} });

  recorder.save(first);
  t.mock.timers.tick(8000);
  recorder.save(second);
  t.mock.timers.tick(1);
  for (const [name, text] of [['Replay_2026-06-23_23-10-05.mp4', 'one'], ['Replay_2026-06-23_23-10-14.mp4', 'two']]) {
    fs.writeFileSync(path.join(dir, name), text);
    stdout.write(path.join(dir, name) + '\n');
  }
  await new Promise((resolve) => setImmediate(() => setImmediate(resolve)));

  assert.equal(fs.readFileSync(first, 'utf8'), 'one');
  assert.equal(fs.readFileSync(second, 'utf8'), 'two');
});
