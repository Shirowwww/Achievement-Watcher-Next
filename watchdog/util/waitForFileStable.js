'use strict';

const fs = require('fs');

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
// maxWaitMs elapses) - node-watch's equivalent of chokidar's awaitWriteFinish.
async function waitForFileStable(filePath, { intervalMs = 120, maxWaitMs = 1200 } = {}) {
  const deadline = Date.now() + maxWaitMs;
  let previous = null;

  while (Date.now() < deadline) {
    let sample;
    try {
      const st = await fs.promises.stat(filePath);
      sample = `${st.size}:${st.mtimeMs}`;
    } catch {
      return; // file vanished or is momentarily unreadable - let the caller's parse/retry handle it
    }

    // Two identical samples: the writer settled. Unread now, the unlock would wait for the next write.
    if (previous !== null && sample === previous && !(await isLocked(filePath))) return;
    previous = sample;

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

module.exports = waitForFileStable;
