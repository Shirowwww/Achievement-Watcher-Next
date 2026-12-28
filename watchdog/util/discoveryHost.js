'use strict';

/*
  Looks for games in a process of its own. A library of hundreds of games on a slow disk takes the
  watchers up to half a minute to walk, and done here it froze everything the Watchdog does: the
  controller, the popups, the clip recorder. Off until watchdog.js turns it on, so a watcher used
  alone (tests) looks for its games itself.
*/

const path = require('path');
const { sharedAppModulePath } = require('./sharedAppModule.js');
const { forkNode } = require(sharedAppModulePath('util/nodeProcess.js'));

const WORKER = path.join(__dirname, '..', 'console', 'discoveryWorker.js');
// The next watcher asks right after the previous one; past that the process has nothing left to do.
const IDLE_MS = 5000;

function createDiscoveryHost({ debug, start = () => forkNode(WORKER), idleMs = IDLE_MS }) {
  const calls = new Map();
  let child = null;
  let enabled = false;
  let nextId = 0;
  let idleTimer = null;

  function stop() {
    clearTimeout(idleTimer);
    const running = child;
    child = null;
    if (running) running.kill();
    // Whoever still waits looks for its games itself.
    for (const call of calls.values()) call.runLocally();
    calls.clear();
  }

  function onGone(proc, reason) {
    if (child !== proc) return;
    if (calls.size) debug.warn(`[discovery] process gone (${reason}), looking for games in the Watchdog instead`);
    stop();
  }

  function onMessage(proc, message) {
    if (child !== proc) return;
    if (message.type === 'log') {
      debug[message.level](message.text);
      return;
    }
    const call = calls.get(message.id);
    if (!call) return;
    calls.delete(message.id);
    if (message.ok) call.resolve(message.value);
    else if (message.unsendable) call.runLocally();
    else call.reject(new Error(message.error));
    if (calls.size) return;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(stop, idleMs);
    idleTimer.unref();
  }

  function running() {
    if (child) return child;
    const proc = start();
    child = proc;
    proc.on('message', (message) => onMessage(proc, message));
    proc.on('error', (err) => onGone(proc, err.message));
    proc.on('exit', (code, signal) => onGone(proc, `exit ${code === null ? signal : code}`));
    return proc;
  }

  /*
    What `_internal[method](...args)` of console/<watcher>.js returns. `local` is the same work done
    here, for when the process is off, cannot start or dies.
  */
  function find(watcher, method, local, args = []) {
    return new Promise((resolve, reject) => {
      const runLocally = () => {
        try {
          resolve(local());
        } catch (err) {
          reject(err);
        }
      };
      if (!enabled) {
        runLocally();
        return;
      }
      clearTimeout(idleTimer);
      const id = ++nextId;
      try {
        const proc = running();
        calls.set(id, { resolve, reject, runLocally });
        // A filter of the folders that answer (watcherKit reachableFolders) travels as its list.
        proc.send({ id, watcher, method, args: args.map((arg) => (typeof arg === 'function' ? { folders: arg.folders } : arg)) });
      } catch (err) {
        debug.warn(`[discovery] ${err.message || err}`);
        calls.delete(id);
        runLocally();
      }
    });
  }

  return {
    find,
    stop,
    enable() {
      enabled = true;
      process.once('exit', () => child && child.kill());
    },
  };
}

module.exports = { createDiscoveryHost, ...createDiscoveryHost({ debug: require('./log.js') }) };
