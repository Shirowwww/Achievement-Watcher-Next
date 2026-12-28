'use strict';

const path = require('path');
const { forkNode, unpackedPath } = require('./nodeProcess.js');
const dirFingerprint = require('./dirFingerprint.js');
const gameStream = require('./gameStream.js');

const WORKER_FILE = unpackedPath(path.join(__dirname, '..', 'parser', 'scanWorker.js'));
// A host that keeps dying is not worth restarting forever: after this many deaths in a row the
// scans stay in this process for the rest of the session, as they did before the host existed.
const MAX_CONSECUTIVE_DEATHS = 3;
const LOGGER_LINE = /^\[\d{4}-\d{2}-\d{2}T[\d:.]+Z\]/;

// `started` tells a host that died at work from one that never came up.
function hostGone(reason, started = false) {
  return Object.assign(new Error(`scan host unavailable: ${reason}`), { code: 'SCAN_HOST_GONE', started });
}

function toError(fields) {
  return Object.assign(new Error((fields && fields.message) || 'scan failed'), fields && fields.code ? { code: fields.code } : {});
}

function errorFields(err) {
  return { message: String((err && err.message) || err), code: err && err.code };
}

/*
  The caller's side of parser/scanWorker.js: the same scan functions parser/achievements.js
  exposes, run in that process instead. Every call falls back to achievements.js loaded in this
  process when the host cannot be started or dies under it, so a broken host costs fluidity, never
  the library.

  options:
    local         parser/achievements.js as loaded here, or a function returning it (the main
                  process loads the parser only when it has to) - the fallback, and the handlers
                  the host's events are answered with
    userDataPath  the app data folder (AW_USER_DATA for the host)
    secret()      the installation key for the host's AW_SECRET, read only when it starts
    invoke(channel, ...args) / send(channel, ...args)
                  how a relayed IPC call reaches the main process; null where nothing can (the
                  main process itself), which the host's parsers already treat as "no answer"
    idleMs        stop the host after this long without a call, once its background work is done;
                  0 keeps it for as long as this process lives
    checkFoldersWithoutHost
                  with no host running, discoveryInputsUnchanged() compares the folders here, off
                  this thread, instead of starting a host for a few thousand stat() calls
*/
function createScanHost({
  local,
  userDataPath,
  isDev = false,
  secret = () => '',
  invoke = null,
  send = null,
  log = () => {},
  idleMs = 0,
  checkFoldersWithoutHost = false,
  workerFile = WORKER_FILE,
}) {
  const localModule = () => (typeof local === 'function' ? local() : local);
  let child = null;
  let deaths = 0;
  let nextId = 0;
  let idleTimer = null;
  // The hosts that sent something: they came up.
  const started = new WeakSet();
  const calls = new Map();
  // Handed to every new host (and to the local fallback), so a restart does not cost the
  // background poll its cheap check.
  let fingerprint = null;
  // The folders the latest discovery read, newer than the scan's: what the background poll's cheap
  // check must compare against once a full tick has walked them again.
  let discoverDirs = null;

  function reply(proc, id, work) {
    Promise.resolve()
      .then(work)
      .then(
        (value) => proc.connected && proc.send({ type: 'reply', id, ok: true, value }),
        (err) => proc.connected && proc.send({ type: 'reply', id, ok: false, error: errorFields(err) })
      )
      .catch((err) => log(`[scan-host] reply ${id} failed => ${err}`));
  }

  function answerEvent(name, args) {
    const handlers = localModule().hostEventHandlers || {};
    if (typeof handlers[name] !== 'function') return undefined;
    return handlers[name](...(name === 'packageBlocked' ? [toError(args[0])] : args));
  }

  function receiveGames(call, { packed, progress }) {
    for (const game of packed ? gameStream.unpack(packed) : []) {
      try {
        call.onGame?.(game);
      } catch (err) {
        // One game the caller chokes on takes none of its group with it.
        log(`[scan-host] game ${game && game.appid} was refused => ${(err && err.stack) || err}`);
      }
    }
    if (progress) call.onProgress?.(progress.percent, progress.total);
  }

  function onMessage(proc, message) {
    if (!message || typeof message !== 'object') return;
    started.add(proc);
    const call = calls.get(message.id);
    switch (message.type) {
      case 'result':
        if (!call) return;
        calls.delete(message.id);
        if (message.ok) call.resolve(message.value);
        else call.reject(toError(message.error));
        return;
      case 'games':
        if (call) receiveGames(call, message);
        return;
      case 'ipc':
        reply(proc, message.id, () => {
          if (typeof invoke !== 'function') throw new Error(`IPC channel ${message.channel} is unreachable from the scan host`);
          return invoke(message.channel, ...(message.args || []));
        });
        return;
      case 'ipc-send':
        if (typeof send === 'function') send(message.channel, ...(message.args || []));
        return;
      case 'event':
        reply(proc, message.id, () => answerEvent(message.name, message.args || []));
        return;
      default:
    }
  }

  function rejectAll(reason, wasStarted) {
    for (const call of calls.values()) call.reject(hostGone(reason, wasStarted));
    calls.clear();
  }

  function onExit(proc, reason) {
    if (child !== proc) return;
    child = null;
    clearTimeout(idleTimer);
    deaths += 1;
    log(`[scan-host] stopped (${reason})${deaths >= MAX_CONSECUTIVE_DEATHS ? ' - scanning in this process from now on' : ''}`);
    rejectAll(reason, started.has(proc));
  }

  function stop() {
    const proc = child;
    child = null;
    clearTimeout(idleTimer);
    rejectAll('stopped', true);
    if (proc && proc.exitCode === null) proc.kill();
  }

  // Asks the host itself, because an emulator setup a scan started keeps writing after the call
  // that started it has returned.
  function scheduleIdleStop() {
    clearTimeout(idleTimer);
    if (!(idleMs > 0) || !child || calls.size > 0) return;
    idleTimer = setTimeout(() => {
      remote('backgroundWorkPending', [], {}, false)
        .then((busy) => {
          if (busy) scheduleIdleStop();
          else if (calls.size === 0) stop();
        })
        .catch(() => {});
    }, idleMs);
    if (typeof idleTimer.unref === 'function') idleTimer.unref();
  }

  function start() {
    if (child) return child;
    if (deaths >= MAX_CONSECUTIVE_DEATHS) throw hostGone('disabled after repeated failures');
    let proc;
    try {
      proc = forkNode(workerFile, {
        // More libuv threads than the default 4: the read-ahead lists thousands of folders at once.
        env: { AW_USER_DATA: userDataPath || '', AW_SECRET: secret() || '', AW_SCAN_DEV: isDev ? '1' : '', UV_THREADPOOL_SIZE: '16' },
        stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
      });
    } catch (err) {
      deaths += 1;
      throw hostGone(err && err.message);
    }
    child = proc;
    proc.on('message', (message) => onMessage(proc, message));
    proc.on('error', (err) => onExit(proc, String((err && err.message) || err)));
    proc.on('exit', (code, signal) => onExit(proc, signal ? `signal ${signal}` : `exit ${code}`));
    if (proc.stderr) {
      proc.stderr.setEncoding('utf8');
      proc.stderr.on('data', (text) => {
        // A timestamped line is the parser's own logger echoing to the console in a dev run: it is
        // in parser.log already. What is left is a crash, which nothing else would record.
        for (const line of String(text).split(/\r?\n/)) if (line.trim() && !LOGGER_LINE.test(line)) log(`[scan-host] ${line}`);
      });
    }
    if (fingerprint) proc.send({ type: 'call', id: ++nextId, method: 'restoreScanFingerprint', args: [fingerprint] });
    if (discoverDirs) proc.send({ type: 'call', id: ++nextId, method: 'restoreDiscoverFingerprint', args: [discoverDirs] });
    return proc;
  }

  function remote(method, args, streams = {}, keepsAlive = true) {
    let proc;
    try {
      proc = start();
    } catch (err) {
      return Promise.reject(err);
    }
    if (keepsAlive) clearTimeout(idleTimer);
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      calls.set(id, { resolve, reject, ...streams });
      try {
        proc.send({ type: 'call', id, method, args });
      } catch (err) {
        calls.delete(id);
        reject(hostGone(err && err.message));
      }
    }).then(
      (value) => {
        deaths = 0;
        if (keepsAlive) scheduleIdleStop();
        return value;
      },
      (err) => {
        if (keepsAlive) scheduleIdleStop();
        throw err;
      }
    );
  }

  // The host's answer, or the same call made here when the host is not there to give one.
  async function withFallback(method, args, runLocally) {
    try {
      return await remote(method, args);
    } catch (err) {
      if (!err || err.code !== 'SCAN_HOST_GONE') throw err;
      log(`[scan-host] ${method} runs in this process: ${err.message}`);
      return runLocally(localModule());
    }
  }

  /*
    Resolves to { list, fingerprint, discoveredAppids }. The list is rebuilt from the games as they
    were streamed, in the order the host pushed them, so it is the same array makeList returns.
  */
  async function makeList(option, onProgress = () => {}, onGame = () => {}) {
    const list = [];
    try {
      const result = await remote('makeList', [option], {
        onProgress,
        onGame: (game) => {
          list.push(game);
          onGame(game);
        },
      });
      if (result.count !== list.length) log(`[scan-host] makeList reported ${result.count} game(s) but streamed ${list.length}`);
      fingerprint = result.fingerprint || null;
      discoverDirs = null;
      return { list, fingerprint: result.fingerprint, discoveredAppids: result.discoveredAppids };
    } catch (err) {
      if (!err || err.code !== 'SCAN_HOST_GONE') throw err;
      log(`[scan-host] makeList runs in this process: ${err.message}`);
      const parser = localModule();
      const localList = await parser.makeList(option, onProgress, onGame);
      fingerprint = parser.getScanFingerprint();
      discoverDirs = null;
      return { list: localList, fingerprint, discoveredAppids: parser.getDiscoveredAppids() };
    }
  }

  // The games a reused library left undescribed, loaded again; resolves to them as they streamed.
  async function reloadGames(option, records, onGame = () => {}) {
    const games = [];
    const collect = (game) => {
      games.push(game);
      onGame(game);
    };
    try {
      await remote('reloadGames', [option, records], { onGame: collect });
      return games;
    } catch (err) {
      if (!err || err.code !== 'SCAN_HOST_GONE') throw err;
      log(`[scan-host] reloadGames runs in this process: ${err.message}`);
      games.length = 0;
      await localModule().reloadGames(option, records, collect);
      return games;
    }
  }

  return {
    makeList,
    reloadGames,
    /*
      Smart Find's folder search: { saveEntries: [{ entry, accepted }], libraryEntries }. A host that
      never came up is replaced by this process, as for a scan. One that died under the search is
      not: what killed it (memory, with many Wine prefixes) would take the window next.
    */
    async findSmartFolders() {
      try {
        const { diagnostics, ...found } = await remote('findSmartFolders', []);
        if (diagnostics) log(`[scan-host] Smart Find took ${diagnostics.durationMs}ms (heap ${diagnostics.heapUsedMiB}MiB, rss ${diagnostics.rssMiB}MiB)`);
        return found;
      } catch (err) {
        if (!err || err.code !== 'SCAN_HOST_GONE' || err.started) throw err;
        log(`[scan-host] findSmartFolders runs in this process: ${err.message}`);
        return localModule().findSmartFolders();
      }
    },
    async detectInstalledAppids(option) {
      let ranHere = false;
      const ids = await withFallback('detectInstalledAppids', [option], (parser) => {
        ranHere = true;
        return parser.detectInstalledAppids(option);
      });
      // Asked of whoever walked: a host started now would only know the folders it was handed.
      const dirs = ranHere
        ? localModule().getDiscoverFingerprint?.()
        : await withFallback('getDiscoverFingerprint', [], (parser) => parser.getDiscoverFingerprint()).catch(() => null);
      if (Array.isArray(dirs) && dirs.length > 0) discoverDirs = dirs;
      return ids;
    },
    // Walks no folder and leaves the folder baseline above alone (achievements.detectRegistryAppids).
    detectRegistryAppids: (option) => withFallback('detectRegistryAppids', [option], (parser) => parser.detectRegistryAppids(option)),
    discoveryInputsUnchanged: () => {
      // The folders a new host would be handed, in the order it would take them.
      if (checkFoldersWithoutHost && !child) return dirFingerprint.matchesAsync(discoverDirs || (fingerprint && fingerprint.dirs));
      return withFallback('discoveryInputsUnchanged', [], (parser) => {
        if (fingerprint) parser.restoreScanFingerprint(fingerprint);
        if (discoverDirs) parser.restoreDiscoverFingerprint(discoverDirs);
        return parser.discoveryInputsUnchanged();
      });
    },
    // Which of those folders moved, compared here: null when no scan has read any yet.
    changedFolders: () => dirFingerprint.changedDirs(discoverDirs || (fingerprint && fingerprint.dirs)),
    scanInputsUnchanged: (stored) => withFallback('scanInputsUnchanged', [stored], (parser) => parser.scanInputsUnchanged(stored)),
    // Only the fields exeList.reconcile reads cross over, not every game's achievement list.
    reconcileExeList(games) {
      const slim = (games || []).map((game) => ({
        appid: game && game.appid,
        name: game && game.name,
        gameDir: game && game.gameDir,
        exe: game && game.exe,
        exeConfident: game && game.exeConfident,
        // What steamAppidOf() reads, for the store hints exeList passes to exeDetect.
        source: game && game.source,
        system: game && game.system,
        steamappid: game && game.steamappid,
      }));
      return withFallback('reconcileExeList', [slim], () => require('../parser/exeList.js').reconcile(slim));
    },
    // The folders the last scan or discovery read, for the folder watch (util/folderWatch.js).
    scannedFolders() {
      const entries = discoverDirs || (fingerprint && fingerprint.dirs) || [];
      return entries.map((entry) => (Array.isArray(entry) ? entry[0] : entry)).filter((dir) => typeof dir === 'string' && dir !== '');
    },
    // A host started later (or the local fallback) begins from it too.
    restoreScanFingerprint(stored) {
      if (!stored || !Array.isArray(stored.dirs) || stored.dirs.length === 0) return false;
      fingerprint = stored;
      if (child) remote('restoreScanFingerprint', [stored]).catch(() => {});
      return true;
    },
    // Null when the host cannot answer: the caller then walks the folder itself.
    probeGameFolder(gameDir, launchArgs = '') {
      return remote('probeGameFolder', [{ gameDir, launchArgs }]).catch(() => null);
    },
    // The folders a stored library was built from, so the rebuild can list them in parallel first.
    hintScanFolders(stored) {
      if (!stored || !Array.isArray(stored.dirs) || stored.dirs.length === 0) return;
      remote('hintScanFolders', [stored]).catch(() => localModule().hintScanFolders(stored));
    },
    forgetScanCaches() {
      fingerprint = null;
      discoverDirs = null;
      if (child) remote('forgetScanCaches', []).catch((err) => log(`[scan-host] forgetScanCaches failed => ${err.message}`));
    },
    forgetDiscoveryCache() {
      if (child) remote('forgetDiscoveryCache', []).catch((err) => log(`[scan-host] forgetDiscoveryCache failed => ${err.message}`));
    },
    // Starts the host ahead of the first call, so its module loading overlaps the caller's own.
    warm() {
      try {
        start();
        scheduleIdleStop();
      } catch (err) {
        log(`[scan-host] could not start => ${err.message}`);
      }
    },
    dispose: stop,
  };
}

module.exports = { createScanHost, WORKER_FILE, MAX_CONSECUTIVE_DEATHS };
