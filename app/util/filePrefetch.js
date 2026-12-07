'use strict';

// A long game evicts what a new window reads, and a hard disk then pays hundreds of random reads:
// read it back in sequentially, one file at a time, on libuv's pool, before the user asks.
const path = require('path');

const MIB = 1024 * 1024;
const DEFAULT_MIN_INTERVAL_MS = 30 * 60 * 1000;
const DEFAULT_MAX_BYTES = 512 * MIB;
const DEFAULT_CHUNK_BYTES = 4 * MIB;

// Chromium maps these as data in every new process; the archive is what the renderer requires from.
const CHROMIUM_DATA_FILES = ['resources.pak', 'chrome_100_percent.pak', 'chrome_200_percent.pak', 'icudtl.dat', 'v8_context_snapshot.bin', 'snapshot_blob.bin'];

// Most useful first, so the byte cap cuts the rest. A cached data copy of the executable measurably
// speeds up a new process's image page faults, so it is read too.
function prefetchFileList({ execPath, resourcesPath, locale = 'en-US' }) {
  const installDir = path.dirname(execPath);
  const locales = [...new Set([locale, 'en-US'].filter(Boolean))].map((name) => path.join(installDir, 'locales', `${name}.pak`));
  return [
    path.join(resourcesPath, 'app.asar'),
    ...CHROMIUM_DATA_FILES.map((name) => path.join(installDir, name)),
    ...locales,
    execPath,
    path.join(installDir, 'ffmpeg.dll'),
  ];
}

function megabytes(bytes) {
  return (bytes / MIB).toFixed(1);
}

// A pass is skipped while a game runs or when the last one is recent and no game ran since.
// Off Windows it does nothing: the AppImage reads from squashfs, where none of this was measured.
function createFilePrefetch({
  files,
  fs,
  platform = process.platform,
  isGameRunning = () => false,
  log = () => {},
  now = Date.now,
  minIntervalMs = DEFAULT_MIN_INTERVAL_MS,
  maxBytes = DEFAULT_MAX_BYTES,
  chunkBytes = DEFAULT_CHUNK_BYTES,
  // A process that just started has read its own files: warm from then on until a game or the interval.
  warmSince = 0,
}) {
  let running = null;
  let lastDoneAt = warmSince;
  let evicted = !warmSince;

  function noteEviction() {
    evicted = true;
  }

  function isFresh() {
    return !evicted && lastDoneAt > 0 && now() - lastDoneAt < minIntervalMs;
  }

  async function readOne(file, buffer, budget) {
    const handle = await fs.promises.open(file, 'r');
    let position = 0;
    try {
      while (position < budget) {
        if (isGameRunning()) return { bytes: position, stopped: true };
        const { bytesRead } = await handle.read(buffer, 0, Math.min(buffer.length, budget - position), position);
        if (bytesRead === 0) break;
        position += bytesRead;
      }
    } finally {
      await handle.close();
    }
    return { bytes: position, stopped: false };
  }

  async function pass(reason) {
    const started = now();
    const buffer = Buffer.allocUnsafe(chunkBytes);
    let bytes = 0;
    let read = 0;
    let unreadable = 0;
    let stopped = false;
    for (const file of files()) {
      if (bytes >= maxBytes) break;
      try {
        const result = await readOne(file, buffer, maxBytes - bytes);
        bytes += result.bytes;
        read += 1;
        if (result.stopped) {
          stopped = true;
          break;
        }
      } catch (err) {
        // A file this build does not ship (a dev run has no app.asar) is not worth a line of its own.
        if (!err || err.code !== 'ENOENT') unreadable += 1;
      }
    }
    const ms = Math.round(now() - started);
    log(`[prefetch] ${reason}: ${read} file(s), ${megabytes(bytes)} MB in ${ms} ms${unreadable ? `, ${unreadable} unreadable` : ''}${stopped ? ', stopped: a game started' : ''}`);
    if (!stopped) {
      lastDoneAt = now();
      evicted = false;
    }
    return { reason, files: read, bytes, ms, stopped };
  }

  // onlyAfterGame: a caller that will wait for the pass skips the interval refresh, a cache-speed
  // re-read it would pay for nothing.
  function request(reason, { onlyAfterGame = false } = {}) {
    if (platform !== 'win32') return null;
    if (running) return running;
    if (isGameRunning() || isFresh()) return null;
    if (onlyAfterGame && !evicted) return null;
    running = pass(reason)
      .catch((err) => {
        log(`[prefetch] ${reason} failed: ${(err && err.message) || err}`);
        return null;
      })
      .finally(() => {
        running = null;
      });
    return running;
  }

  return { request, noteEviction };
}

module.exports = { createFilePrefetch, prefetchFileList, CHROMIUM_DATA_FILES };
