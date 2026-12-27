'use strict';

const { EventEmitter } = require('events');

function normalizeProcess(entry) {
  const pid = Number(entry && entry.pid);
  const process = String(entry && (entry.process || entry.name) || '').trim();
  if (!Number.isInteger(pid) || pid <= 0 || !process) return null;
  return {
    pid,
    process,
    filepath: String(entry.filepath || entry.path || entry.exePath || ''),
  };
}

function indexProcesses(entries, shouldObserve = () => true) {
  const indexed = new Map();
  for (const entry of Array.isArray(entries) ? entries : []) {
    const process = normalizeProcess(entry);
    if (process && shouldObserve(process)) indexed.set(process.pid, process);
  }
  return indexed;
}

// The native WQL observer can terminate the whole Node process on some Windows builds. Polling the
// process list keeps process tracking available with no native callback lifetime; the list comes
// from util/processSnapshot.js, which re-reads names only when the process table moved, so the poll
// is cheap enough to run for the whole life of the tray daemon.
//
// `resolvePath` is optional and is called only for processes that appeared since the previous poll,
// never for the whole snapshot: the image path costs one OpenProcess per row and only a creation
// event consumes it.
function createPollingProcessMonitor({
  list,
  initialProcesses = [],
  intervalMs = 3000,
  setIntervalFn = setInterval,
  clearIntervalFn = clearInterval,
  onError,
  shouldObserve = () => true,
  resolvePath = null,
} = {}) {
  if (typeof list !== 'function') throw new TypeError('list must be a function');

  const emitter = new EventEmitter();
  let known = indexProcesses(initialProcesses, shouldObserve);
  let polling = false;
  let closed = false;

  async function poll() {
    if (closed || polling) return;
    polling = true;
    try {
      const current = indexProcesses(await list(), shouldObserve);
      if (closed) return;

      // A PID freed and handed to another program between two polls used to hide BOTH events: the
      // old game's exit (the id is still in the snapshot) and the new process's start (the id was
      // already known). The image name is compared alongside the id so a reused one reads as what
      // it is - one process gone, another arrived.
      const isSameProcess = (a, b) => !!a && !!b && a.process.toLowerCase() === b.process.toLowerCase();

      const announce = (process) => {
        let filepath = process.filepath;
        if (!filepath && typeof resolvePath === 'function') {
          try {
            filepath = resolvePath(process.pid) || '';
          } catch {
            filepath = '';
          }
        }
        emitter.emit('creation', [process.process, process.pid, filepath]);
      };
      const started = [...current.values()].filter((process) => !isSameProcess(known.get(process.pid), process));

      // Starts first, so a game joins its launcher's session before the launcher's exit ends it. A
      // reused pid waits for the exit, which would otherwise drop the new program with the old one.
      for (const process of started) if (!known.has(process.pid)) announce(process);
      for (const process of known.values()) {
        if (!isSameProcess(current.get(process.pid), process)) emitter.emit('deletion', [process.process, process.pid]);
      }
      for (const process of started) if (known.has(process.pid)) announce(process);
      known = current;
    } catch (err) {
      onError?.(err);
    } finally {
      polling = false;
    }
  }

  const timer = setIntervalFn(poll, intervalMs);
  return Object.assign(emitter, {
    close() {
      if (closed) return;
      closed = true;
      clearIntervalFn(timer);
      emitter.removeAllListeners();
    },
    poll,
  });
}

module.exports = { createPollingProcessMonitor, indexProcesses };
