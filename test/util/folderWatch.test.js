'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { watchPlan, createFolderWatch } = require(path.join(__dirname, '..', '..', 'app', 'util', 'folderWatch.js'));

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A stand-in for fs.watch: records what was opened and lets the test fire events.
function fakeWatch({ failOn = [] } = {}) {
  const opened = [];
  const watch = (dir, options, listener) => {
    if (failOn.includes(dir)) throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
    const watcher = new EventEmitter();
    watcher.close = () => (watcher.closed = true);
    opened.push({ dir, recursive: options.recursive, listener, watcher });
    return watcher;
  };
  return { watch, opened };
}

test('on Windows a walked tree is watched from its top, a drive root or a lone folder only for its own names', () => {
  const dirs = ['C:\\', 'C:\\Jeux', 'C:\\Jeux\\Game', 'c:\\jeux\\Game\\bin', 'C:\\Users\\me\\Documents', 'D:\\Saves', 'D:\\Saves\\RUNE'];
  assert.deepEqual(watchPlan(dirs, 'win32'), [
    { dir: 'C:\\', recursive: false },
    { dir: 'C:\\Jeux', recursive: true },
    { dir: 'C:\\Users\\me\\Documents', recursive: false },
    { dir: 'D:\\Saves', recursive: true },
  ]);
  // "Jeux 2" sorts between "Jeux" and "Jeux\A": it must not split the tree "Jeux" already covers.
  assert.deepEqual(watchPlan(['C:\\Jeux', 'C:\\Jeux 2', 'C:\\Jeux\\A', 'C:\\Jeux 2\\B'], 'win32'), [
    { dir: 'C:\\Jeux', recursive: true },
    { dir: 'C:\\Jeux 2', recursive: true },
  ]);
});

test('on Linux every folder is watched on its own, and a library too large for that is not watched at all', () => {
  assert.deepEqual(watchPlan(['/games', '/games/a', '/home/me/.local/share'], 'linux'), [
    { dir: '/games', recursive: false },
    { dir: '/games/a', recursive: false },
    { dir: '/home/me/.local/share', recursive: false },
  ]);
  const many = Array.from({ length: 5000 }, (_, i) => `/games/g${i}`);
  assert.deepEqual(watchPlan(many, 'linux'), []);
});

test('an added or removed entry calls back once things settle; a file rewritten in place does not', async () => {
  const { watch, opened } = fakeWatch();
  let calls = 0;
  const folders = createFolderWatch({ dirs: ['C:\\Jeux', 'C:\\Jeux\\A'], platform: 'win32', watch, settleMs: 30, onChange: () => calls++ });
  assert.equal(opened.length, 1);
  assert.equal(folders.isQuiet(), true);
  opened[0].listener('change', 'A\\save.dat');
  await wait(60);
  assert.equal(calls, 0, 'a content change is not a new install');
  assert.equal(folders.isQuiet(), true);
  opened[0].listener('rename', 'New Game');
  opened[0].listener('rename', 'New Game\\game.exe');
  assert.equal(folders.isQuiet(), false);
  await wait(80);
  assert.equal(calls, 1, 'a burst of events is one call');
  folders.markSwept();
  assert.equal(folders.isQuiet(), true);
  folders.close();
  assert.equal(opened[0].watcher.closed, true);
});

test('a steady stream of events still calls back after the longest wait', async () => {
  const { watch, opened } = fakeWatch();
  let calls = 0;
  const folders = createFolderWatch({ dirs: ['C:\\Jeux', 'C:\\Jeux\\A'], platform: 'win32', watch, settleMs: 40, maxWaitMs: 90, onChange: () => calls++ });
  for (let i = 0; i < 8; i++) {
    opened[0].listener('rename', `tmp${i}`);
    await wait(20);
  }
  assert.ok(calls >= 1, 'the longest wait caps the delay');
  folders.close();
});

// A running game that writes in its own folder all the time must not keep waking the search for installs.
test('events in an ignored folder are not a change, the ones beside it still are', () => {
  const { watch, opened } = fakeWatch();
  const written = path.join('C:\\Jeux', 'Port', 'cache');
  const folders = createFolderWatch({ dirs: ['C:\\Jeux', 'C:\\Jeux\\A'], platform: 'win32', watch, ignores: (dir) => dir === written, onChange: () => {} });
  opened[0].listener('rename', path.join('Port', 'cache', 'shader.tmp'));
  assert.equal(folders.isQuiet(), true);
  opened[0].listener('rename', 'New Game');
  assert.equal(folders.isQuiet(), false);
  folders.close();
});

test('a folder that cannot be watched, or a watch that fails, never reads as quiet', () => {
  const failing = fakeWatch({ failOn: ['D:\\Saves'] });
  const partial = createFolderWatch({ dirs: ['C:\\Jeux', 'C:\\Jeux\\A', 'D:\\Saves', 'D:\\Saves\\B'], platform: 'win32', watch: failing.watch, onChange: () => {} });
  assert.equal(partial.isQuiet(), false);
  partial.close();

  const broken = fakeWatch();
  const folders = createFolderWatch({ dirs: ['C:\\Jeux', 'C:\\Jeux\\A'], platform: 'win32', watch: broken.watch, onChange: () => {} });
  assert.equal(folders.isQuiet(), true);
  broken.opened[0].watcher.emit('error', new Error('ERROR_NOTIFY_ENUM_DIR'));
  assert.equal(folders.isQuiet(), false);
  folders.markSwept();
  assert.equal(folders.isQuiet(), false, 'a dead watch stays untrusted until it is armed again');
  folders.close();
});

// libuv compares each event's long path with the watched folder's spelling and aborts the process
// when they differ (seen on CI, where the temp folder is C:\Users\RUNNER~1).
test('a folder is watched under its own canonical spelling', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-folder-watch-'));
  const link = `${root}-link`;
  try {
    fs.symlinkSync(root, link, 'junction');
    const { watch, opened } = fakeWatch();
    const folders = createFolderWatch({ dirs: [link], watch, onChange: () => {} });
    assert.equal(opened[0].dir, fs.realpathSync.native(root));
    folders.close();
  } finally {
    fs.rmSync(link, { force: true });
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('no folder to watch is never quiet either', () => {
  const folders = createFolderWatch({ dirs: [], platform: 'win32', watch: fakeWatch().watch, onChange: () => {} });
  assert.equal(folders.isQuiet(), false);
});

test('a real folder created under a watched tree is seen', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-folder-watch-'));
  const inner = path.join(root, 'Games');
  fs.mkdirSync(inner);
  let calls = 0;
  const folders = createFolderWatch({ dirs: [root, inner], settleMs: 50, onChange: () => calls++ });
  try {
    await wait(100);
    fs.mkdirSync(path.join(inner, 'New Game'));
    for (let i = 0; i < 40 && calls === 0; i++) await wait(50);
    assert.equal(calls, 1);
  } finally {
    folders.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
