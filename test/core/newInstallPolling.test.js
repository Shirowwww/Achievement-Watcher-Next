'use strict';

// The two new-install polls: the window's (app.js) and the tray's headless one (electron/init.js).
// Neither file loads outside Electron, so the polling code is lifted out of it and run here.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { makeTempDir } = require('../helpers/tempDir');

const appDir = path.join(__dirname, '..', '..', 'app');
const initJs = fs.readFileSync(path.join(appDir, 'electron', 'init.js'), 'utf8');
const appJs = fs.readFileSync(path.join(appDir, 'app.js'), 'utf8');

function section(source, from, to) {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `${from} ... ${to} not found`);
  return source.slice(start, end);
}

function fakeHost(state, calls) {
  return {
    scannedFolders: () => [],
    hintScanFolders: (fingerprint) => calls.hinted.push(fingerprint),
    discoveryInputsUnchanged: async () => {
      calls.stats += 1;
      return state.unchanged;
    },
    changedFolders: async () => {
      calls.stats += 1;
      return state.changed || (state.unchanged ? [] : ['C:\\Games']);
    },
    detectInstalledAppids: async () => {
      calls.walks += 1;
      return state.installed;
    },
    detectRegistryAppids: async () => {
      calls.registry += 1;
      return state.registry;
    },
  };
}

// The tray side. `state` is what the disk and the machine answer; `calls` is what was asked of them.
function trayPoll(overrides = {}) {
  const state = { unchanged: false, installed: ['1'], registry: ['1'], rendered: ['1'], quiet: false, games: 0, stored: null, ...overrides };
  const calls = { engines: 0, scans: [], dressed: [], written: [], hinted: [], timers: [], stats: 0, walks: 0, registry: 0, passNotified: 0, updaterNotified: 0 };
  const snapshotFile = path.join(makeTempDir('aw-poll-'), 'library.json');
  fs.writeFileSync(snapshotFile, '{}');
  const host = {
    ...fakeHost(state, calls),
    makeList: async (options) => {
      calls.scans.push(options);
      return { list: state.rendered.map((appid) => ({ appid })), fingerprint: 'print', discoveredAppids: state.installed };
    },
  };
  const modules = {
    'librarySnapshot.js': {
      write: (...args) => calls.written.push(args),
      readEntry: () => state.stored,
      snapshotFile: () => snapshotFile,
    },
    'folderWatch.js': {
      createFolderWatch: ({ onChange }) => {
        calls.onFolderChange = onChange;
        return { isQuiet: () => state.quiet, markSwept: () => {}, close: () => {} };
      },
    },
  };
  const context = vm.createContext({
    fs,
    path,
    __dirname: path.join(appDir, 'electron'),
    require: (id) => modules[path.basename(id)],
    debug: { log: () => {} },
    app: { getVersion: () => '9.9.9', isPackaged: false },
    userData: 'userData',
    configJS: { emulator: {} },
    MainWin: null,
    gamesRunning: state.games,
    getScanHost: () => host,
    startEngines: async () => {
      calls.engines += 1;
    },
    setTimeout: (fn) => {
      calls.timers.push(fn);
      return {};
    },
    filePrefetch: null,
    scheduleIdleTrim: () => {},
    dressWithTranslation: (game) => calls.dressed.push(game.appid),
    prefetchWindowFiles: () => {},
    GAME_END_PREFETCH_DELAY_MS: 0,
    refreshPass: { noteGameEnded: () => (calls.passNotified += 1) },
    updater: { noteGameEnded: () => (calls.updaterNotified += 1) },
    overlayView: { forget() {} },
  });
  vm.runInContext(
    `let bgAutoFixInFlight = false;
    const isGameRunning = () => gamesRunning > 0;
    ${section(initJs, 'function setGameActivity(count)', "const { spawn } = require('child_process')")}
    ${section(initJs, '// When the window was last put away', 'function scheduleBackgroundAutoFix')}`,
    context
  );
  const run = (code) => vm.runInContext(code, context);
  return { state, calls, context, run, tick: (reason = 'interval') => context.runBackgroundAutoFix(reason), snapshotFile };
}

test('the headless scan holds off while a game runs, but not forever', async () => {
  const poll = trayPoll({ games: 1 });
  const ceiling = poll.run('BG_AUTOFIX_MAX_HELD_TICKS');
  for (let i = 0; i < ceiling; i += 1) await poll.tick();
  assert.equal(poll.calls.engines, 0, 'the engine is not even loaded while held');

  await poll.tick();
  assert.equal(poll.calls.scans.length, 1, 'a background app mistaken for a game cannot disable the scan');
});

test('the last game exiting runs the held scan and starts the hold count over', async () => {
  const poll = trayPoll({ games: 1 });
  await poll.tick();
  poll.context.setGameActivity(0);
  assert.equal(poll.run('bgAutoFixHeldTicks'), 0);
  assert.equal(poll.calls.passNotified, 1, 'an overdue refresh pass catches up, packaged or not');
  assert.equal(poll.calls.updaterNotified, 1, 'an update the game held back is taken up again');

  await Promise.all(poll.calls.timers.map((fn) => fn()));
  assert.equal(poll.calls.scans.length, 1);
});

test('the first tick compares with what the stored library discovered instead of rescanning everything', async () => {
  const poll = trayPoll({ stored: { discoveredAppids: ['1'], fingerprint: 'stored' } });
  await poll.tick('startup');
  assert.deepEqual(poll.calls.hinted, ['stored'], 'the folders it read are compared, not walked');
  assert.equal(poll.calls.scans.length, 0);
});

test('only a new install rescans from the tray, and the scan is stored for the next opening', async () => {
  const poll = trayPoll({ stored: { discoveredAppids: ['1'] }, unchanged: true });
  await poll.tick();
  assert.equal(poll.calls.scans.length, 0, 'a quiet tick scans nothing');

  Object.assign(poll.state, { unchanged: false, installed: ['1', '2'], rendered: ['1', '2'] });
  await poll.tick();
  assert.equal(poll.calls.scans.length, 1);
  assert.equal(poll.calls.scans[0].fastStart, true, 'a new install does not renew expired caches');
  const [userData, config, list, stored] = poll.calls.written[0];
  assert.equal(userData, 'userData');
  assert.equal(config, poll.context.configJS);
  assert.deepEqual(Array.from(list, (game) => game.appid), ['1', '2']);
  assert.deepEqual(poll.calls.dressed, ['1', '2'], 'Playnite, Steam and Decky read it with the texts the window shows');
  assert.equal(stored.appVersion, '9.9.9');
  assert.equal(stored.fingerprint, 'print');
  assert.deepEqual(stored.discoveredAppids, ['1', '2']);

  await poll.context.runHeadlessScan('refresh-pass', { refresh: true });
  assert.equal(poll.calls.scans[1].fastStart, false, 'the refresh pass does renew them');
});

test('an open window leaves the scan, and its stored library, to the window', async () => {
  const poll = trayPoll();
  poll.context.MainWin = {};
  await poll.tick();
  poll.context.storeBackgroundLibrary({ list: [] });
  assert.equal(poll.calls.engines, 0);
  assert.equal(poll.calls.written.length, 0);
});

test('the tray stops rescanning for an appid that is discovered but never rendered', async () => {
  const poll = trayPoll({ stored: { discoveredAppids: ['1'] } });
  for (let round = 0; round < 4; round += 1) {
    poll.state.installed = ['1', 'phantom'];
    await poll.tick();
    poll.state.installed = ['1'];
    await poll.tick();
  }
  assert.equal(poll.calls.scans.length, 2);
});

test('with no folder moved, the tray reads only the launcher databases, on the slow ticks', async () => {
  const poll = trayPoll({ stored: { discoveredAppids: ['1'] }, unchanged: true });
  const every = poll.run('BG_AUTOFIX_FULL_EVERY_TICKS');
  for (let i = 0; i < every; i += 1) await poll.tick();
  assert.equal(poll.calls.registry, 1);
  assert.equal(poll.calls.walks, 0);
  assert.equal(poll.calls.scans.length, 0, 'the first launcher pass is its own baseline');

  poll.state.registry = ['1', 'gog-2'];
  for (let i = 0; i < every; i += 1) await poll.tick();
  assert.equal(poll.calls.scans.length, 1);
});

test('a quiet folder watch spares the stats, and folder events do not bring the slow tick forward', async () => {
  const poll = trayPoll({ stored: { discoveredAppids: ['1'] } });
  await poll.tick(); // a walk arms the watch
  Object.assign(poll.state, { quiet: true, unchanged: true });
  const stats = poll.calls.stats;
  for (let i = 0; i < 6; i += 1) await poll.tick('folder-change');
  assert.equal(poll.calls.stats, stats);
  assert.equal(poll.calls.registry, 0);
});

test('a folder event during a game is left to the next regular tick', async () => {
  const poll = trayPoll({ stored: { discoveredAppids: ['1'] } });
  await poll.tick();
  const engines = poll.calls.engines;
  poll.context.gamesRunning = 1;
  poll.calls.onFolderChange();
  assert.equal(poll.run('bgAutoFixHeldTicks'), 0);
  assert.equal(poll.calls.engines, engines);
});

test('the library is rebuilt headless only after the window was used and put away', () => {
  const poll = trayPoll();
  assert.equal(poll.context.windowUsedSinceStoredLibrary(), false, 'never for a tray-only user');
  const storedAt = fs.statSync(poll.snapshotFile).mtimeMs;
  poll.run(`windowLeftAt = ${storedAt + 1000}`);
  assert.equal(poll.context.windowUsedSinceStoredLibrary(), true);
  poll.run(`windowLeftAt = ${storedAt - 1000}`);
  assert.equal(poll.context.windowUsedSinceStoredLibrary(), false, 'a library saved since is not rebuilt again');

  // Closing to the tray and a destroyed window both count as putting it away.
  assert.match(initJs, /event\.preventDefault\(\);\s*windowLeftAt = Date\.now\(\);/);
  assert.match(initJs, /MainWin = null;\s*windowLeftAt = Date\.now\(\);/);
});

// The window side.
function windowPoll(overrides = {}) {
  const state = { unchanged: false, installed: ['1'], registry: ['1'], quiet: false, ...overrides };
  const calls = { reloads: [], stats: 0, walks: 0, registry: 0, forgotten: [] };
  const context = vm.createContext({
    window: {},
    performance,
    isDev: false,
    debug: { log: () => {} },
    $: (selector) => (selector === 'title-bar' ? [] : { is: () => false }),
    createFolderWatch: (options) => {
      calls.watch = options;
      return { isQuiet: () => state.quiet, markSwept: () => {}, close: () => {} };
    },
    ipcRenderer: { invoke: async (channel) => channel === 'game-activity:running' && state.playing === true },
    winHosts: { pathKey: (dir) => String(dir).toLowerCase() },
    scanHost: {
      ...fakeHost(state, calls),
      forgetScanCaches: () => {},
      forgetDiscoveryCache: () => calls.forgotten.push('scan host'),
    },
    achievements: { forgetInstallScanCache: () => {}, forgetDiscoveryCache: () => calls.forgotten.push('window parser') },
    steamParser: { forgetUnresolved: () => {}, forgetAppSearches: () => {}, forgetLocalSchemaLocations: () => {} },
    app: {
      config: {},
      // A scan ends by seeding the baseline with what it rendered: never the phantom.
      onStart: (options) => {
        calls.reloads.push(options);
        calls.seeded = context.seedNewGameScanBaseline([{ appid: '1' }]);
      },
    },
  });
  const end = appJs.indexOf('\n}\n', appJs.indexOf('function forgetDiscoveryCache()')) + 3;
  vm.runInContext(appJs.slice(appJs.indexOf('const FULL_DISCOVERY_EVERY_TICKS'), end), context);
  const run = (code) => vm.runInContext(code, context);
  return { state, calls, context, run, tick: () => context.runNewGameScan() };
}

test('the window rescans once for a new install, and stops for one that is never rendered', async () => {
  const poll = windowPoll();
  await poll.context.seedNewGameScanBaseline([{ appid: '1' }]);
  for (let round = 0; round < 4; round += 1) {
    poll.state.installed = ['1', 'phantom'];
    await poll.tick();
    await poll.calls.seeded;
    poll.state.installed = ['1'];
    await poll.tick();
  }
  assert.equal(poll.calls.reloads.length, 2);
  assert.equal(poll.calls.reloads[0].cacheFirst, true);

  // A manual refresh means "look again properly".
  poll.context.forgetScanCaches();
  poll.state.installed = ['1', 'phantom'];
  await poll.tick();
  assert.equal(poll.calls.reloads.length, 3);
});

test('with no folder moved, the window walks no game folder and reads the launcher databases on the slow tick', async () => {
  const poll = windowPoll({ unchanged: true });
  await poll.context.seedNewGameScanBaseline([{ appid: '1' }]);
  const walks = poll.calls.walks;
  poll.context.app.onStart = (options) => poll.calls.reloads.push(options); // no scan, so no walk of its own
  poll.state.registry = ['1', 'gog-2'];
  const every = poll.run('FULL_DISCOVERY_EVERY_TICKS');
  for (let i = 1; i < every; i += 1) await poll.tick();
  assert.equal(poll.calls.reloads.length, 0);
  await poll.tick();
  assert.equal(poll.calls.reloads.length, 1, 'compared with the baseline taken after the scan');
  assert.equal(poll.calls.walks, walks);
});

test('a quiet folder watch stands in for the folder sweep, except on the safety tick', async () => {
  const poll = windowPoll({ unchanged: true, quiet: true });
  await poll.context.seedNewGameScanBaseline([{ appid: '1' }]);
  const every = poll.run('SAFETY_SWEEP_EVERY_TICKS');
  for (let i = 1; i < every; i += 1) await poll.tick();
  assert.equal(poll.calls.stats, 0);
  await poll.tick();
  assert.equal(poll.calls.stats, 1);
});

// A running game kept creating and deleting files in its own folder: a full discovery ran twice every
// three minutes for as long as it was played.
test('a folder a running game keeps writing in is walked for once, not on every tick', async () => {
  const poll = windowPoll({ playing: true, changed: ['E:\\Games\\Port\\cache'] });
  await poll.context.seedNewGameScanBaseline([{ appid: '1' }]);
  const walks = poll.calls.walks;
  const every = poll.run('FULL_DISCOVERY_EVERY_TICKS');
  for (let i = 1; i < every; i += 1) await poll.tick();
  assert.equal(poll.calls.walks - walks, 1);
  assert.equal(poll.calls.watch.ignores('e:\\games\\port\\cache'), true, 'nor does it wake the folder watch');

  await poll.tick();
  assert.equal(poll.calls.walks - walks, 2, 'the slow tick still looks everywhere');
});

test('while a game runs, a new install in another folder is still found at once', async () => {
  const poll = windowPoll({ playing: true, changed: ['E:\\Games\\Port\\cache'] });
  await poll.context.seedNewGameScanBaseline([{ appid: '1' }]);
  await poll.tick();
  Object.assign(poll.state, { changed: ['E:\\Games\\Port\\cache', 'E:\\Games'], installed: ['1', '2'] });
  await poll.tick();
  assert.equal(poll.calls.reloads.length, 1);
});

test('once the game has closed, what it wrote is looked at again', async () => {
  const poll = windowPoll({ playing: true, changed: ['E:\\Games\\Port\\cache'] });
  await poll.context.seedNewGameScanBaseline([{ appid: '1' }]);
  await poll.tick();
  Object.assign(poll.state, { playing: false, quiet: true, installed: ['1', '2'] });
  await poll.tick();
  assert.equal(poll.calls.reloads.length, 1, 'even with a watch that ignored the folder and so reads as quiet');
});

test('with no game running, every folder change is looked at, as an install makes many', async () => {
  const poll = windowPoll({ changed: ['E:\\Games\\New Game'] });
  await poll.context.seedNewGameScanBaseline([{ appid: '1' }]);
  const walks = poll.calls.walks;
  for (let i = 0; i < 3; i += 1) await poll.tick();
  assert.equal(poll.calls.walks - walks, 3);
});

test('F5 clears the discovery cache in the scan host and in the window parser copy', () => {
  const poll = windowPoll();
  poll.context.forgetDiscoveryCache();
  assert.deepEqual(poll.calls.forgotten, ['scan host', 'window parser']);
});

test('the launcher databases and the discovery cache calls reach the scan worker', () => {
  const read = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');
  const host = read('util/scanHost.js');
  const worker = read('parser/scanWorker.js');
  assert.match(host, /withFallback\('detectRegistryAppids'/);
  assert.match(worker, /detectRegistryAppids: \(id, option\) => parser\(\)\.detectRegistryAppids\(option\)/);
  assert.match(host, /remote\('forgetDiscoveryCache', \[\]\)/);
  assert.match(worker, /forgetDiscoveryCache: \(\) => parser\(\)\.forgetDiscoveryCache\(\)/);
});
