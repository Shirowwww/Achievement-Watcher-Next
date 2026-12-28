'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

/*
  Replacing a file is one atomic step on POSIX and three ways to fail on Windows.

  Issue #60: a repack ships upc_r2_loader64.dll with the read-only attribute, CopyFileW carries that
  attribute onto every copy AW Next makes of it, and the rename that puts the new loader in place is
  then refused - EPERM, in the game folder and in AW Next's own cache alike, and running as
  administrator changes nothing because an attribute is not an ACL. A destination somebody else
  holds open (the game running, an antivirus mid-scan) is refused the same way.

  The plain rename stays the first attempt and keeps its atomicity. Each fallback below gives up
  only as much of that atomicity as the failure before it demands, so an ordinary replace is still
  an ordinary replace.
*/

const RECOVERABLE = new Set(['EPERM', 'EACCES', 'EBUSY']);
const SIDECAR_MARKER = '.aw-replaced-';
// Old enough that no replace still running anywhere could own it.
const SIDECAR_MAX_AGE = 60 * 60 * 1000;

/*
  The renderer has no SharedArrayBuffer (no cross-origin isolation) and may not block in
  Atomics.wait, so it spins instead: the waits here are 40 to 100 ms, a few times at most.
*/
function sleepSync(ms) {
  if (typeof SharedArrayBuffer === 'function') {
    try {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
      return;
    } catch {
      /* a thread that may not block: spin below */
    }
  }
  const until = Date.now() + ms;
  while (Date.now() < until) {
    /* spin */
  }
}

// Clears FILE_ATTRIBUTE_READONLY. Missing files and filesystems without the notion are not errors.
function clearReadOnly(file) {
  try {
    const mode = fs.statSync(file).mode;
    if ((mode & 0o200) === 0o200) return false;
    fs.chmodSync(file, mode | 0o200);
    return true;
  } catch {
    return false;
  }
}

function isRecoverable(err) {
  return !!err && RECOVERABLE.has(err.code);
}

function retryRecoverable(operation) {
  for (let attempt = 0; ; attempt++) {
    try {
      return operation();
    } catch (err) {
      if (attempt >= 4 || !isRecoverable(err)) throw err;
      sleepSync(100);
    }
  }
}

// A directory rename that survives an antivirus scan holding a file inside for a moment.
function renameRetry(from, to) {
  retryRecoverable(() => fs.renameSync(from, to));
}

/*
  Whether a file exists, asked again while a replace has it set aside (the 'swap' below). Taken for a
  first use in that instant, the user's list was written over by an empty one.
*/
function existsSettledSync(file) {
  const aside = `${path.basename(file)}${SIDECAR_MARKER}`;
  // A folder listed in the middle of a rename can miss both names, hence more than one look.
  let unseen = 0;
  for (let attempt = 0; attempt < 8 && !fs.existsSync(file); attempt++) {
    let names = [];
    try {
      names = fs.readdirSync(path.dirname(file));
    } catch {
      /* no folder, no file */
    }
    if (names.some((name) => name.startsWith(aside))) sleepSync(20);
    else if (++unseen === 3) break;
  }
  return fs.existsSync(file);
}

// For a store whose absence means an empty one: only a file that really is not there throws ENOENT.
function readStoreSync(file, encoding) {
  try {
    return fs.readFileSync(file, encoding);
  } catch (err) {
    if (err.code !== 'ENOENT' || !existsSettledSync(file)) throw err;
    return fs.readFileSync(file, encoding);
  }
}

// A read that survives another process replacing the file, or an antivirus scan, for a moment.
function readFileRetrySync(file, encoding) {
  return retryRecoverable(() => readStoreSync(file, encoding));
}

/*
  The JSON a read-then-write store starts from: null when there is no file, or no JSON in it. Any other
  failure is thrown: a file locked for a moment must not be saved over by an almost empty one.
*/
function readJsonStoreSync(file) {
  try {
    return JSON.parse(readFileRetrySync(file, 'utf8'));
  } catch (err) {
    if (err instanceof SyntaxError || err.code === 'ENOENT') return null;
    throw err;
  }
}

function unlinkForce(file) {
  try {
    clearReadOnly(file);
    fs.unlinkSync(file);
    return true;
  } catch {
    return false;
  }
}

/*
  fs.rmSync over a folder that holds a read-only file: Electron's Node (24.22.2) answers EPERM where
  the Node running the tests does not, and copyFileSync carries the attribute onto every copy AW
  makes. The attribute is cleared under the folder and the removal tried once more.
*/
function removeTreeForce(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
    return;
  } catch (err) {
    if (!RECOVERABLE.has(err && err.code)) throw err;
  }
  const clearUnder = (folder) => {
    let entries = [];
    try {
      entries = fs.readdirSync(folder, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const child = path.join(folder, entry.name);
      if (entry.isDirectory()) clearUnder(child);
      else clearReadOnly(child);
    }
  };
  clearUnder(dir);
  fs.rmSync(dir, { recursive: true, force: true });
}

/*
  A sidecar only survives when the file it holds is still open, so the process that made it could
  not delete it. Whoever writes in that folder next clears it.
*/
function sweepSidecars(dir) {
  let entries = [];
  try {
    entries = fs.readdirSync(dir);
  } catch {
    return;
  }
  const cutoff = Date.now() - SIDECAR_MAX_AGE;
  for (const entry of entries) {
    if (!entry.includes(SIDECAR_MARKER)) continue;
    const file = path.join(dir, entry);
    try {
      if (fs.statSync(file).mtimeMs > cutoff) continue;
    } catch {
      continue;
    }
    unlinkForce(file);
  }
}

/*
  Replace `destination` with `temporary`, which the caller has already written and validated.
  Returns how it got there: 'rename', 'rename-after-readonly', 'swap' or 'overwrite'. Throws the
  last failure, annotated with `awReplaceFailed`, when the destination cannot be written at all.
*/
function replaceFileSync(temporary, destination) {
  /*
    Cleared on the incoming file too, and not only on the destination: this is what stops a
    read-only loader from making every later replace of the file it becomes fail the same way.
  */
  clearReadOnly(temporary);

  let last = null;
  try {
    fs.renameSync(temporary, destination);
    return 'rename';
  } catch (err) {
    if (!isRecoverable(err)) throw err;
    last = err;
  }

  // A read-only destination, and a lock an antivirus is about to let go of, both end here.
  for (let attempt = 0; attempt < 3; attempt++) {
    clearReadOnly(destination);
    try {
      fs.renameSync(temporary, destination);
      return 'rename-after-readonly';
    } catch (err) {
      if (!isRecoverable(err)) throw err;
      last = err;
    }
    if (attempt < 2) sleepSync(40);
  }

  /*
    Renaming the destination aside and the new file into its place: Windows lets a file that is open
    be renamed, only not be replaced. The old file goes on serving whoever has it open, which is what
    a running game needs, and the sidecar is deleted once nobody does.
  */
  sweepSidecars(path.dirname(destination));
  const sidecar = path.join(path.dirname(destination), `${path.basename(destination)}${SIDECAR_MARKER}${process.pid}.${Date.now()}`);
  let swapped = false;
  try {
    fs.renameSync(destination, sidecar);
    swapped = true;
    fs.renameSync(temporary, destination);
    unlinkForce(sidecar);
    return 'swap';
  } catch (err) {
    if (swapped && !fs.existsSync(destination)) {
      // Never leave the folder without the file it had.
      try {
        fs.renameSync(sidecar, destination);
      } catch {
        /* the overwrite below is the last chance either way */
      }
    }
    if (!isRecoverable(err)) throw err;
    last = err;
  }

  /*
    Last resort, and the only one that is not atomic: write through the existing file. It works when
    the holder shares write access but not delete, and it is still better than leaving the user with
    a loader that never gets installed.
  */
  try {
    clearReadOnly(destination);
    fs.copyFileSync(temporary, destination);
    unlinkForce(temporary);
    return 'overwrite';
  } catch (err) {
    last = err;
  }

  const failure = new Error(
    `${path.basename(destination)} could not be replaced (${last && last.code ? last.code : 'unknown'}). ` +
      'The file is read-only or held open by another program; close the game and any security software scanning it, then try again.'
  );
  failure.code = last && last.code ? last.code : 'EPERM';
  failure.awReplaceFailed = destination;
  failure.cause = last;
  throw failure;
}

// The user's own data (settings, names, collections, unlocks set by hand) lives there; caches do not,
// and a file kept elsewhere that nothing can rebuild asks for it with `durable`.
const DURABLE_FOLDER = 'cfg';
const NO_FLUSH_SUPPORT = new Set(['EINVAL', 'ENOSYS', 'ENOTSUP']);

// Written through to the disk: a rename can reach it before the bytes do, and a power cut in between
// leaves an empty or zeroed file.
function writeFlushedSync(file, data) {
  try {
    fs.writeFileSync(file, data, { flush: true });
  } catch (err) {
    if (!NO_FLUSH_SUPPORT.has(err && err.code)) throw err;
    fs.writeFileSync(file, data);
  }
}

// A whole-file write a concurrent reader sees either before or after, never torn.
function writeFileAtomicSync(file, data, { durable = path.basename(path.dirname(file)) === DURABLE_FOLDER } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}-${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    if (durable) writeFlushedSync(temporary, data);
    else fs.writeFileSync(temporary, data);
    replaceFileSync(temporary, file);
  } catch (err) {
    unlinkForce(temporary);
    throw err;
  }
}

// Moves an unparsable store aside as <file>.corrupt-<timestamp>, so the next save cannot erase what
// the user had in it. Returns the backup path, or null when the file could not be moved.
function quarantineCorruptFile(file) {
  const backup = `${file}.corrupt-${Date.now()}`;
  try {
    fs.renameSync(file, backup);
    return backup;
  } catch {
    return null;
  }
}

module.exports = { sleepSync, replaceFileSync, writeFileAtomicSync, existsSettledSync, readStoreSync, readFileRetrySync, readJsonStoreSync, clearReadOnly, unlinkForce, removeTreeForce, sweepSidecars, renameRetry, quarantineCorruptFile };
