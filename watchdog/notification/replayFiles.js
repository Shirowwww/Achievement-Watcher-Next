'use strict';

// Finds the file a GPU driver saved for one replay request. Ported from PSerban93/Achievements
// (utils/replay-files.js, MIT): one bounded inventory of the driver's media folder, never anything
// outside it, never its replay_cache, then only file-system events until a single new file settles.

const fs = require('fs');
const path = require('path');
const { performance } = require('perf_hooks');
const { setTimeout: delay } = require('timers/promises');

const MAX_DEPTH = 8;
const MAX_FOLDERS = 10000;
const MAX_ENTRIES = 50000;
const MIN_BYTES = 1024;
// A file whose size and date stay put this long is finished.
const STABLE_MS = 2000;
const SETTLED_MS = 1000;
const POLL_MS = 250;
const WAIT_MS = 60000;
// Errors that mean the file is still being written: the next turn looks again.
const STILL_WRITING = ['ENOENT', 'EBUSY', 'EPERM', 'replay-invalid-media'];

const fail = (code, message) => Object.assign(new Error(message), { code });
const key = (file) => path.resolve(file).toLowerCase();

function inside(root, file) {
  const relative = path.relative(root.toLowerCase(), file.toLowerCase());
  return !!relative && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

// NVIDIA names its replays "<game> <date>.DVR.mp4", AMD "<game>_replay_<date>.mp4".
function isReplayFile(root, file, provider, exclude = []) {
  if (!inside(root, file) || path.relative(root, file).split(path.sep)[0].toLowerCase() === 'replay_cache') return false;
  if (exclude.some((dir) => key(dir) === key(file) || inside(dir, file))) return false;
  return provider === 'nvidia' ? /\.DVR\.mp4$/i.test(file) : /_replay_[^\\/]+\.mp4$/i.test(file);
}

async function inventory(root, provider, exclude, signal) {
  const files = [];
  const queue = [{ dir: root, depth: 0 }];
  let entries = 0;
  for (let i = 0; i < queue.length; i++) {
    if (signal) signal.throwIfAborted();
    const { dir, depth } = queue[i];
    if (depth > MAX_DEPTH || i >= MAX_FOLDERS) throw fail('replay-folder-too-large', 'Replay media folder is too large to inventory safely');
    for (const entry of await fs.promises.readdir(dir, { withFileTypes: true })) {
      if (++entries > MAX_ENTRIES) throw fail('replay-folder-too-large', 'Replay media folder exceeds the file inventory limit');
      const file = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) continue;
      const skipped = (dir === root && entry.name.toLowerCase() === 'replay_cache') || exclude.some((ex) => key(ex) === key(file));
      if (entry.isDirectory() && !skipped) queue.push({ dir: file, depth: depth + 1 });
      else if (entry.isFile() && isReplayFile(root, file, provider, exclude)) files.push(file);
    }
  }
  return files;
}

async function observeReplayFolder(folder, provider, { signal, exclude = [], watch = fs.watch } = {}) {
  const root = await fs.promises.realpath(folder);
  const seen = new Set();
  const candidates = new Map();
  let watcherError = null;
  let rescan = false;
  let closed = false;
  const watcher = watch(root, { recursive: true }, (kind, name) => {
    if (closed) return;
    if (!name) {
      rescan = true;
      return;
    }
    const file = path.resolve(root, String(name));
    if (isReplayFile(root, file, provider, exclude)) candidates.set(file, performance.now());
  });
  watcher.on('error', (error) => {
    if (!closed) watcherError = error;
  });
  const close = () => {
    closed = true;
    watcher.close();
  };
  const fresh = (sentAt) => [...candidates].filter(([file, at]) => at >= sentAt && !seen.has(key(file)));
  try {
    for (const file of await inventory(root, provider, exclude, signal)) seen.add(key(file));
    candidates.clear();
  } catch (error) {
    close();
    throw error;
  }

  // The one new replay file that appeared after `sentAt` and stopped growing.
  async function wait(sentAt, { probe, timeout = WAIT_MS } = {}) {
    const deadline = performance.now() + timeout;
    const stable = new Map();
    let selectedSince = null;
    while (performance.now() < deadline) {
      if (signal) signal.throwIfAborted();
      if (watcherError) throw watcherError;
      if (rescan) {
        rescan = false;
        for (const file of await inventory(root, provider, exclude, signal)) if (!seen.has(key(file))) candidates.set(file, performance.now());
      }
      const found = fresh(sentAt);
      if (found.length > 1) throw fail('replay-source-ambiguous', 'Multiple new replay files appeared. Sources were preserved.');
      for (const [file] of found) {
        try {
          const real = await fs.promises.realpath(file);
          if (key(real) !== key(file) || !inside(root, real)) throw fail('replay-source-redirected', 'Replay source is a redirected path');
          const stat = await fs.promises.lstat(file);
          if (!stat.isFile() || stat.size < MIN_BYTES) continue;
          const previous = stable.get(file);
          if (!previous || previous.size !== stat.size || previous.mtimeMs !== stat.mtimeMs) {
            stable.set(file, { size: stat.size, mtimeMs: stat.mtimeMs, since: performance.now() });
            selectedSince = null;
            continue;
          }
          if (performance.now() - previous.since < STABLE_MS) continue;
          const metadata = await probe(file);
          if (selectedSince === null) selectedSince = performance.now();
          if (performance.now() - selectedSince < SETTLED_MS) continue;
          return { file, stat, metadata, confirm: () => confirmAssociation(file, stat, sentAt) };
        } catch (error) {
          if (!STILL_WRITING.includes(error.code)) throw error;
        }
      }
      await delay(POLL_MS, undefined, signal ? { signal } : undefined);
    }
    throw fail('replay-save-timeout', 'No completed replay file was detected. Check the GPU overlay and Desktop Capture settings.');
  }

  // Without a path from the driver, only a single new, unchanged file under this root may later be deleted.
  async function confirmAssociation(file, stat, sentAt) {
    const newFiles = (await inventory(root, provider, exclude, signal)).filter((f) => !seen.has(key(f)) && (candidates.get(f) ?? Infinity) >= sentAt);
    if (newFiles.length !== 1 || key(newFiles[0]) !== key(file)) return false;
    const current = await fs.promises.lstat(file);
    const real = await fs.promises.realpath(file);
    return current.isFile() && key(real) === key(file) && ['size', 'mtimeMs', 'dev', 'ino', 'birthtimeMs'].every((k) => current[k] === stat[k]);
  }

  return { root, close, wait };
}

module.exports = { inside, isReplayFile, inventory, observeReplayFolder };
