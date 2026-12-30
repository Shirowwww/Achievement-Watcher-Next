'use strict';

const fs = require('fs');

// A backup or an antivirus can hold a save for several seconds, and no event tells when it lets go.
const LOCKED_MAX_WAIT_MS = 30000;
const LOCKED_INTERVAL_MS = 500;

const LOCKED = new Set(['EBUSY', 'EPERM', 'EACCES']);

// A program holding the file (a backup, an antivirus) can let its size be known and its content refused.
async function isLocked(filePath) {
  let handle;
  try {
    handle = await fs.promises.open(filePath, 'r');
    await handle.read(Buffer.alloc(1), 0, 1, 0);
    return false;
  } catch (err) {
    return LOCKED.has(err.code);
  } finally {
    if (handle) await handle.close();
  }
}

// A change event can fire mid-write; poll size+mtime until two consecutive samples match (or
// maxWaitMs elapses) - node-watch's equivalent of chokidar's awaitWriteFinish. Resolves to how long
// (ms) a settled file could not be read.
async function waitForFileStable(filePath, { intervalMs = 120, maxWaitMs = 1200, lockedMaxWaitMs = LOCKED_MAX_WAIT_MS } = {}) {
  const started = Date.now();
  let lockedSince = 0;
  const lockedFor = () => (lockedSince ? Date.now() - lockedSince : 0);
  const deadline = started + maxWaitMs;
  let previous = null;

  while (Date.now() < deadline || (lockedSince && Date.now() < started + lockedMaxWaitMs)) {
    let sample;
    try {
      const st = await fs.promises.stat(filePath);
      sample = `${st.size}:${st.mtimeMs}`;
    } catch {
      return lockedFor(); // file vanished or is momentarily unreadable - let the caller's parse/retry handle it
    }

    // Two identical samples: the writer settled. Unread now, the unlock would wait for the next write.
    if (previous !== null && sample === previous) {
      if (!(await isLocked(filePath))) return lockedFor();
      lockedSince = lockedSince || Date.now();
    }
    previous = sample;

    await new Promise((resolve) => setTimeout(resolve, Date.now() < deadline ? intervalMs : LOCKED_INTERVAL_MS));
  }
  return lockedFor();
}

module.exports = waitForFileStable;
