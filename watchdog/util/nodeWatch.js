'use strict';

/*
  node-watch probes for recursive support by watching a folder under os.tmpdir(), read once when it
  loads. With TEMP in 8.3 form (C:\Users\JEAN-P~1\...) libuv aborts the whole process on that
  probe's first event, so hand it the long form before it loads.
*/
const fs = require('fs');

if (process.platform === 'win32') {
  for (const key of ['TEMP', 'TMP']) {
    const value = process.env[key];
    if (!value || !value.includes('~')) continue;
    try {
      process.env[key] = fs.realpathSync.native(value);
    } catch {
      /* missing folder: leave it to node-watch */
    }
  }
}

/*
  node-watch decides once whether fs.watch recurses natively, by timing a probe watch for 200 ms. A
  Watchdog busy starting up misses that window and falls back to one watcher per folder for good,
  and that fallback never sees a save written in the same burst as its new appid folder: a game's
  first unlock went unnotified. Windows recurses natively, and so does Linux since Node 20 (19 first
  saves out of 20 missed by the fallback, none natively), so the answer is given up front.
*/
if (process.platform === 'win32' || process.platform === 'linux') {
  const probe = require.resolve('node-watch/lib/has-native-recursive');
  require.cache[probe] = { id: probe, filename: probe, loaded: true, exports: (fn) => (typeof fn === 'function' ? fn(true) : false) };
}

const path = require('path');
const nodeWatch = require('node-watch');
const { catchUpFiles } = require('./rootCatchUp.js');

const POLL_MS = 3000;
// A folder slow to list is listed less often, to stay under a fiftieth of a core.
const POLL_REST_RATIO = 50;

// Reports the files written under `dir` since the last look. Returns what stops it.
function pollFolder(dir, options, onFile) {
  let timer = null;
  let since = Date.now() - POLL_MS;
  const look = () => {
    const started = Date.now();
    for (const file of catchUpFiles(dir, options, since)) onFile(file);
    since = started - 1000; // A file's date can be a little behind the clock.
    timer = setTimeout(look, Math.max(POLL_MS, (Date.now() - started) * POLL_REST_RATIO));
    timer.unref();
  };
  look();
  return () => clearTimeout(timer);
}

// With its birth: ext4 hands the inode of a deleted folder to the one made in its place.
const folderId = (dir) => {
  try {
    const stat = fs.statSync(dir, { bigint: true });
    return stat.isDirectory() ? `${stat.ino}:${stat.birthtimeNs}` : '';
  } catch {
    return '';
  }
};

/*
  A watch dies with the folder it follows (deleted, drive unplugged) and node-watch says nothing;
  on Windows it even streams events for the dead handle, a full core's worth. The watch closes and
  emits 'lost' instead, once, so its owner can wait for the folder to come back.
*/
function watchFolder(dir, options, callback) {
  const id = folderId(dir);
  const { filter } = options;
  // What an event on the folder itself is named: its own name inside itself, or a device path.
  const ownName = path.join(dir, path.basename(dir));
  let watcher = null;
  let done = false;
  let checking = false;
  let stopPolling = null;
  const checkFolder = (name) => {
    checking = false;
    if (done) return;
    if (folderId(dir) === id && (name !== ownName || fs.existsSync(ownName))) return;
    done = true;
    stopPolling?.();
    closeWatch();
    process.nextTick(() => watcher.emit('lost'));
  };
  const accepts = (name, skip) => {
    if (!checking && !done) {
      checking = true;
      setImmediate(checkFolder, name);
    }
    if (filter instanceof RegExp) return filter.test(name);
    return typeof filter === 'function' ? filter(name, skip) : true;
  };
  watcher = nodeWatch(dir, { ...options, filter: accepts }, callback);
  const closeWatch = watcher.close;
  watcher.close = (...args) => {
    done = true;
    stopPolling?.();
    return closeWatch(...args);
  };
  // First listener on both: an owner that closes a failing watch must not hide why it failed.
  watcher.on('error', (err) => {
    checkFolder('');
    // Linux allows so many watched folders per user, shared with every other program (an editor, a sync
    // client). Past it nothing is reported here, so the folder is looked at every few seconds instead.
    if (err?.code === 'ENOSPC' && !done && !stopPolling) stopPolling = pollFolder(dir, options, (file) => callback('update', file));
  });
  watcher.on('close', () => checkFolder(''));
  return watcher;
}

/*
  node-watch prints a deprecation warning, once per process, for any callback declared with one
  parameter. Every callback reaches it with the two it expects, whatever its caller declared. The
  arguments keep their count: node-watch fills in the options only when given fewer than two.
*/
module.exports = function watch(fpath, ...rest) {
  const callback = rest[rest.length - 1];
  if (typeof callback === 'function') rest[rest.length - 1] = (evt, name) => callback(evt, name);
  if (rest.length === 2 && typeof fpath === 'string' && folderId(fpath)) return watchFolder(fpath, ...rest);
  return nodeWatch(fpath, ...rest);
};
