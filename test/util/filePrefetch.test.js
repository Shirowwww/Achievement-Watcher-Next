'use strict';

// Warming the OS file cache before a window opens (#269): app/util/filePrefetch.js.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');
const { createFilePrefetch, prefetchFileList } = require('../../app/util/filePrefetch.js');

function sampleFiles(sizes) {
  const dir = makeTempDir('aw-prefetch-');
  return sizes.map((size, i) => {
    const file = path.join(dir, `f${i}.bin`);
    fs.writeFileSync(file, Buffer.alloc(size, i + 1));
    return file;
  });
}

// Counts the bytes each file gave, through the real fs.promises API.
function countingFs() {
  const readBytes = new Map();
  const promises = {
    open: async (file, flags) => {
      const handle = await fs.promises.open(file, flags);
      return {
        read: async (...args) => {
          const result = await handle.read(...args);
          readBytes.set(file, (readBytes.get(file) || 0) + result.bytesRead);
          return result;
        },
        close: () => handle.close(),
      };
    },
  };
  return { fs: { promises }, readBytes };
}

function setup(overrides = {}) {
  const files = overrides.paths || sampleFiles([10, 20, 30]);
  const counter = countingFs();
  const lines = [];
  let clock = 1000;
  let gameRunning = false;
  const prefetch = createFilePrefetch({
    files: () => files,
    fs: counter.fs,
    platform: 'win32',
    isGameRunning: () => gameRunning,
    log: (line) => lines.push(line),
    now: () => clock,
    minIntervalMs: 60000,
    chunkBytes: 8,
    ...overrides.options,
  });
  return {
    prefetch,
    files,
    lines,
    readBytes: counter.readBytes,
    advance: (ms) => (clock += ms),
    setGameRunning: (value) => (gameRunning = value),
  };
}

test('a pass reads every file whole, in order, and logs one line with bytes and time', async () => {
  const { prefetch, files, lines, readBytes } = setup();
  const result = await prefetch.request('tray-hover');
  assert.deepEqual([...readBytes.keys()], files);
  assert.deepEqual([...readBytes.values()], [10, 20, 30]);
  assert.equal(result.bytes, 60);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^\[prefetch\] tray-hover: 3 file\(s\), 0\.0 MB in \d+ ms$/);
});

test('a second request soon after is skipped until a game could have evicted the files', async () => {
  const { prefetch, readBytes, lines, advance } = setup();
  await prefetch.request('tray-hover');
  advance(1000);
  assert.equal(prefetch.request('tray-hover'), null, 'the cache is still warm');
  prefetch.noteEviction();
  await prefetch.request('game-ended');
  assert.equal(readBytes.get([...readBytes.keys()][0]), 20, 'read again after a game');
  assert.equal(lines.length, 2);
});

test('a request after the interval runs again even without a game', async () => {
  const { prefetch, lines, advance } = setup();
  await prefetch.request('tray-hover');
  advance(60000);
  await prefetch.request('tray-hover');
  assert.equal(lines.length, 2);
});

test('a process that just started counts as warm until a game or the interval', async () => {
  const { prefetch, lines, advance } = setup({ options: { warmSince: 1000 } });
  assert.equal(prefetch.request('scan-host'), null);
  advance(60000);
  await prefetch.request('scan-host');
  assert.equal(lines.length, 1, 'the interval refresh runs');
  prefetch.noteEviction();
  await prefetch.request('tray-hover');
  assert.equal(lines.length, 2, 'and so does a pass after a game');
});

test('a window that waits for the pass only asks for one after a game', async () => {
  const { prefetch, lines, advance } = setup({ options: { warmSince: 1000 } });
  advance(60000);
  assert.equal(prefetch.request('window-open', { onlyAfterGame: true }), null, 'a stale but ungamed cache is not worth a wait');
  prefetch.noteEviction();
  await prefetch.request('window-open', { onlyAfterGame: true });
  assert.equal(lines.length, 1);
  prefetch.noteEviction();
  const hover = prefetch.request('tray-hover');
  assert.ok(hover);
  assert.equal(prefetch.request('window-open', { onlyAfterGame: true }), hover, 'it joins a pass already running');
  await hover;
});

test('requests during a pass share it instead of starting another', async () => {
  const { prefetch, lines } = setup();
  const first = prefetch.request('tray-hover');
  const second = prefetch.request('window-open');
  assert.equal(first, second);
  await first;
  assert.equal(lines.length, 1);
});

test('nothing is read while a game is running', async () => {
  const { prefetch, readBytes, lines, setGameRunning } = setup();
  setGameRunning(true);
  assert.equal(prefetch.request('tray-hover'), null);
  assert.equal(readBytes.size, 0);
  assert.equal(lines.length, 0);
});

test('a game starting mid-pass stops it, and the next request reads again', async () => {
  const files = sampleFiles([64, 64]);
  let reads = 0;
  let gameRunning = false;
  // The game starts on the second chunk of the first file.
  const counter = countingFs();
  const wrapped = {
    promises: {
      open: async (file, flags) => {
        const handle = await counter.fs.promises.open(file, flags);
        return {
          read: async (...args) => {
            reads += 1;
            if (reads === 2) gameRunning = true;
            return handle.read(...args);
          },
          close: () => handle.close(),
        };
      },
    },
  };
  const lines = [];
  const prefetch = createFilePrefetch({ files: () => files, fs: wrapped, platform: 'win32', isGameRunning: () => gameRunning, log: (line) => lines.push(line), chunkBytes: 8 });
  const result = await prefetch.request('tray-hover');
  assert.equal(result.stopped, true);
  assert.ok(result.bytes < 128);
  assert.match(lines[0], /stopped: a game started$/);
  gameRunning = false;
  const again = await prefetch.request('game-ended');
  assert.equal(again.stopped, false, 'a stopped pass does not count as a warm cache');
});

test('the byte cap ends the pass', async () => {
  const { prefetch, readBytes } = setup({ options: { maxBytes: 25 } });
  const result = await prefetch.request('tray-hover');
  assert.equal(result.bytes, 25);
  assert.deepEqual([...readBytes.values()], [10, 15]);
});

test('a missing file is skipped without failing the pass', async () => {
  const [present] = sampleFiles([12]);
  const { prefetch, lines } = setup({ paths: [path.join(path.dirname(present), 'missing.asar'), present] });
  const result = await prefetch.request('window-open');
  assert.equal(result.bytes, 12);
  assert.equal(result.files, 1);
  assert.doesNotMatch(lines[0], /unreadable/);
});

test('off Windows it does nothing at all', async () => {
  const { prefetch, readBytes, lines } = setup({ options: { platform: 'linux' } });
  assert.equal(prefetch.request('tray-hover'), null);
  assert.equal(readBytes.size, 0);
  assert.equal(lines.length, 0);
});

test('the main process warms the cache on tray hover, window open, scan host use and after a game', () => {
  const initJs = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'init.js'), 'utf8');
  for (const reason of ['tray-hover', 'window-open', 'scan-host', 'game-ended']) {
    assert.ok(initJs.includes(`prefetchWindowFiles('${reason}'`), `no ${reason} trigger`);
  }
  // The window waits for an after-game pass (capped) instead of reading beside it.
  const create = initJs.slice(initJs.indexOf('function createMainWindow()'), initJs.indexOf('const openingTimeline = createTimeline('));
  assert.match(create, /prefetchWindowFiles\('window-open', \{ onlyAfterGame: true \}\)/);
  assert.match(create, /Promise\.race\(\[warming, cap\]\)/);
  assert.ok(create.indexOf('Promise.race') < create.indexOf('mainWindowOpenings += 1'), 'the wait comes before the window is made');
  assert.match(initJs, /tray\.on\('mouse-enter'/);
  // Plain fs sees app.asar as a folder under Electron.
  assert.match(initJs, /fs: require\('original-fs'\)/);
  // A game starting marks the cache as evicted, so the next trigger reads again.
  const start = initJs.indexOf('function setGameActivity(');
  assert.ok(start > 0);
  const activity = initJs.slice(start, start + 1400);
  assert.match(activity, /scheduleIdleTrim\('game-started'\);\s*if \(filePrefetch\) filePrefetch\.noteEviction\(\);/);
});

test('the file list puts the archive first and the executable last', () => {
  const execPath = path.join('C:', 'AW', 'Achievement Watcher.exe');
  const list = prefetchFileList({ execPath, resourcesPath: path.join('C:', 'AW', 'resources'), locale: 'fr' });
  assert.equal(list[0], path.join('C:', 'AW', 'resources', 'app.asar'));
  assert.ok(list.includes(path.join('C:', 'AW', 'resources.pak')));
  assert.ok(list.includes(path.join('C:', 'AW', 'icudtl.dat')));
  assert.ok(list.includes(path.join('C:', 'AW', 'locales', 'fr.pak')));
  assert.ok(list.includes(path.join('C:', 'AW', 'locales', 'en-US.pak')));
  assert.ok(list.indexOf(execPath) > list.indexOf(path.join('C:', 'AW', 'v8_context_snapshot.bin')));
});
