'use strict';

/*
  The library scan runs in a process of its own (app/util/scanHost.js forks
  app/parser/scanWorker.js). These tests drive the client against a stand-in worker that speaks the
  same protocol, so what is checked is the plumbing: streaming, the IPC relay, events, and above all
  that a host that is missing or dies never costs the library - the scan then runs here instead.
  Smart Find runs here only when the host never came up, not when the host died under it.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { createScanHost, MAX_CONSECUTIVE_DEATHS, WORKER_FILE } = require('../../app/util/scanHost.js');
const { forkNode } = require('../../app/util/nodeProcess.js');
const dirFingerprint = require('../../app/util/dirFingerprint.js');
const { makeTempDir } = require('../helpers/tempDir');

const FAKE_WORKER = path.join(__dirname, '..', 'helpers', 'scanHostFakeWorker.js');
const SMART_FIND_CRASH_WORKER = path.join(__dirname, '..', 'helpers', 'scanHostSmartFindCrashWorker.js');
const games = (...ids) => ids.map((appid) => ({ appid, name: `Game ${appid}` }));
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function hostFor(t, options = {}) {
  const logs = [];
  const host = createScanHost({
    local: {},
    userDataPath: '',
    workerFile: FAKE_WORKER,
    log: (line) => logs.push(line),
    ...options,
  });
  t.after(() => host.dispose());
  return { host, logs };
}

test('the games stream in the order the host loads them, and the list comes back with its fingerprint', async (t) => {
  const { host } = hostFor(t);
  const streamed = [];
  const progress = [];

  const result = await host.makeList(
    { games: games('a', 'b', 'c') },
    (percent, total) => progress.push([percent, total]),
    (game) => streamed.push(game.appid)
  );

  assert.deepEqual(streamed, ['a', 'b', 'c']);
  assert.deepEqual(
    result.list.map((game) => game.appid),
    ['a', 'b', 'c']
  );
  assert.deepEqual(progress.at(-1), [100, 3]);
  assert.deepEqual(result.fingerprint, { dirs: [['C:/games', 1]], files: [] });
  assert.deepEqual(result.discoveredAppids, ['1', '2']);
});

test('a game the caller chokes on does not take the rest of its group with it', async (t) => {
  const { host, logs } = hostFor(t);
  const drawn = [];

  const result = await host.makeList({ games: games('a', 'b', 'c', 'd') }, () => {}, (game) => {
    if (game.appid === 'c') throw new Error('no tile for it');
    drawn.push(game.appid);
  });

  assert.deepEqual(drawn, ['a', 'b', 'd']);
  assert.equal(result.list.length, 4);
  assert.ok(logs.some((line) => /game c was refused/.test(line)));
});

test('a reload of a few games streams them like a scan and returns them', async (t) => {
  const { host } = hostFor(t);
  const streamed = [];

  const reloaded = await host.reloadGames({}, [{ appid: 'x360-4D5307D5' }], (game) => streamed.push(game.name));

  assert.deepEqual(streamed, ['Reloaded x360-4D5307D5']);
  assert.deepEqual(
    reloaded.map((game) => game.appid),
    ['x360-4D5307D5']
  );
});

test('a reload with no host runs here', async (t) => {
  const local = { reloadGames: async (option, records, onGame) => records.map((record) => (onGame({ appid: record.appid, here: true }), { appid: record.appid, here: true })) };
  const { host } = hostFor(t, { local, workerFile: path.join(__dirname, 'no-such-worker.js') });
  const streamed = [];

  const reloaded = await host.reloadGames({}, [{ appid: '20' }], (game) => streamed.push(game));

  assert.equal(reloaded[0].here, true);
  assert.equal(streamed.length, 1);
});

test('Smart Find is answered by the host with accepted and rejected folders', async (t) => {
  const { host } = hostFor(t);
  const result = await host.findSmartFolders();
  assert.deepEqual(result.saveEntries.map(({ entry, accepted }) => [entry.path, accepted]), [
    ['/save/valid', true],
    ['/save/invalid', false],
  ]);
  assert.deepEqual(result.libraryEntries, [{ path: '/games', detector: 'Known games folder' }]);
});

test('Smart Find runs here when the host never comes up', async (t) => {
  const here = { saveEntries: [], libraryEntries: [{ path: '/found/here' }] };
  const { host, logs } = hostFor(t, {
    local: { findSmartFolders: async () => here },
    workerFile: path.join(__dirname, 'no-such-smart-find-worker.js'),
  });
  assert.deepEqual(await host.findSmartFolders(), here);
  assert.ok(logs.some((line) => line.includes('findSmartFolders runs in this process')));
});

test('Smart Find is not run again here when the host dies under it: what killed the host would take the window', async (t) => {
  let ranHere = false;
  const { host } = hostFor(t, {
    local: {
      findSmartFolders: async () => {
        ranHere = true;
        return {};
      },
    },
    workerFile: SMART_FIND_CRASH_WORKER,
  });
  await assert.rejects(host.findSmartFolders(), (err) => err.code === 'SCAN_HOST_GONE' && err.started === true);
  assert.equal(ranHere, false);
});

test('a parser asking the main process is answered through this one, and a missing route is refused, not left hanging', async (t) => {
  const sent = [];
  const { host } = hostFor(t, {
    invoke: async (channel, arg) => `${channel}:${arg}`,
    send: (channel, ...args) => sent.push([channel, ...args]),
  });
  const answered = await host.makeList({ games: games('a'), ipc: 'get-steamdb-cover', send: 'stylize-background-for-appid' });
  assert.equal(answered.list[0].answers.ipc, 'get-steamdb-cover:ping');
  assert.deepEqual(sent, [['stylize-background-for-appid', 1, 2]]);

  // The main process starts a host too, and has no channel to relay to: the parsers must get a
  // rejection, which ipcInvoke already turns into "no answer".
  const { host: headless } = hostFor(t, { invoke: null });
  const refused = await headless.makeList({ games: games('a'), ipc: 'get-steamdb-cover' });
  assert.match(refused.list[0].answers.ipc, /^rejected: IPC channel get-steamdb-cover is unreachable/);
});

test('what happens during a scan in the host is answered by the handlers registered in this process', async (t) => {
  const seen = [];
  const local = {
    hostEventHandlers: {
      packageBlocked: (err) => seen.push(err),
      automaticFixStarting: async () => 'defer',
    },
  };
  const { host } = hostFor(t, { local });

  await host.makeList({ games: games('a'), event: { name: 'packageBlocked', args: [{ message: 'quarantined', code: 'GBE_DOWNLOAD_BLOCKED' }] } });
  assert.equal(seen.length, 1);
  assert.ok(seen[0] instanceof Error);
  assert.equal(seen[0].code, 'GBE_DOWNLOAD_BLOCKED', 'the code is what decides how the window explains it');

  // The notice's answer has to travel back: 'defer' is what stops the write while nobody can see it.
  const asked = await host.makeList({ games: games('a'), event: { name: 'automaticFixStarting', args: [] } });
  assert.equal(asked.list[0].answers.event, 'defer');
});

test('a host that dies in the middle of a scan hands the scan to this process', async (t) => {
  const local = {
    makeList: async (option, onProgress, onGame) => {
      const list = games('local-a', 'local-b');
      list.forEach((game) => onGame(game));
      return list;
    },
    getScanFingerprint: () => ({ dirs: [['C:/local', 2]], files: [] }),
    getDiscoveredAppids: () => ['local-a', 'local-b'],
  };
  const { host, logs } = hostFor(t, { local });
  const streamed = [];

  const result = await host.makeList({ games: games('a', 'b', 'c'), crashAfter: 1 }, () => {}, (game) => streamed.push(game.appid));

  assert.deepEqual(
    result.list.map((game) => game.appid),
    ['local-a', 'local-b'],
    'the library comes from the local scan, complete'
  );
  assert.deepEqual(streamed, ['a', 'local-a', 'local-b']);
  assert.deepEqual(result.fingerprint, { dirs: [['C:/local', 2]], files: [] });
  assert.ok(logs.some((line) => /makeList runs in this process/.test(line)));
});

test('an error from the scan itself reaches the caller instead of being run a second time here', async (t) => {
  let ranLocally = false;
  const { host } = hostFor(t, {
    local: {
      scanInputsUnchanged: () => {
        ranLocally = true;
        return true;
      },
    },
  });
  await assert.rejects(host.scanInputsUnchanged({ dirs: [], files: [] }), (err) => err.code === 'SCAN_BROKE');
  assert.equal(ranLocally, false);
});

test('a host that cannot start is given up on after a few tries, and the scans stay here', async (t) => {
  let localCalls = 0;
  const { host, logs } = hostFor(t, {
    workerFile: path.join(__dirname, 'no-such-scan-worker.js'),
    local: {
      detectInstalledAppids: async () => {
        localCalls += 1;
        return ['local'];
      },
    },
  });

  for (let attempt = 0; attempt < MAX_CONSECUTIVE_DEATHS + 2; attempt++) {
    assert.deepEqual(await host.detectInstalledAppids({}), ['local']);
  }

  assert.equal(localCalls, MAX_CONSECUTIVE_DEATHS + 2);
  assert.equal(logs.filter((line) => /scanning in this process from now on/.test(line)).length, 1);
  assert.ok(logs.some((line) => /disabled after repeated failures/.test(line)));
});

test('a host started after a stored library was reused is handed that library\'s fingerprint', async (t) => {
  const { host } = hostFor(t);
  assert.equal(host.restoreScanFingerprint({ dirs: [['C:/games', 1]], files: [] }), true);

  // Without the fingerprint the background poll's cheap check has nothing to compare against, and
  // every tick would walk every library folder again.
  assert.equal(await host.discoveryInputsUnchanged(), true);
  const [firstPid] = await host.detectInstalledAppids({});

  host.dispose();
  const [secondPid] = await host.detectInstalledAppids({});
  assert.notEqual(secondPid, firstPid, 'a new host was started');
  assert.equal(await host.discoveryInputsUnchanged(), true, 'and it was given the fingerprint too');

  assert.equal(host.restoreScanFingerprint(null), false);
  assert.equal(host.restoreScanFingerprint({ dirs: [] }), false);
});

test('the folder watch is handed the folders of the stored fingerprint, with nothing else', (t) => {
  const { host } = hostFor(t);
  assert.deepEqual(host.scannedFolders(), [], 'nothing scanned yet');
  host.restoreScanFingerprint({ dirs: [['C:/games', 1, '3:abc'], ['C:/games/one', 2]], files: [['C:/games/one/save.json', 3]] });
  assert.deepEqual(host.scannedFolders(), ['C:/games', 'C:/games/one']);
});

/*
  The main process stops its idle host after a minute, so every background tick starts a new one.
  A game saving into a watched folder made the next full tick walk again; a host restarted after it
  was still handed the older scan's folders, never matched again, and walked every library each tick.
*/
function fakeDisk(t) {
  const disk = path.join(makeTempDir('aw-scanhost-disk-'), 'disk');
  process.env.AW_SCANHOST_FAKE_DISK = disk;
  t.after(() => delete process.env.AW_SCANHOST_FAKE_DISK);
  return disk;
}

test('a host restarted after a discovery compares against that discovery, not the older scan', async (t) => {
  fakeDisk(t);
  const { host } = hostFor(t);
  host.restoreScanFingerprint({ dirs: [['C:/games', 1]], files: [] });
  assert.equal(await host.discoveryInputsUnchanged(), true);

  await host.detectInstalledAppids({ diskNow: 2 });
  assert.equal(await host.discoveryInputsUnchanged(), true, 'the live host compares against the walk it just did');

  host.dispose();
  assert.equal(await host.discoveryInputsUnchanged(), true, 'a restarted host fell back to the older fingerprint');
});

test('a discovery that ran here after the host died keeps the folders it read here', async (t) => {
  fakeDisk(t);
  const local = {
    detectInstalledAppids: () => ['local'],
    getDiscoverFingerprint: () => [['C:/games', 3]],
  };
  const { host } = hostFor(t, { local });
  assert.deepEqual(await host.detectInstalledAppids({ diskNow: 3, crash: true }), ['local']);
  assert.equal(await host.discoveryInputsUnchanged(), true, 'the next host was handed the folders the local walk read');
});

test('with no host running, the folder check is answered here and starts none; a live host still answers it', async (t) => {
  fakeDisk(t);
  const { host } = hostFor(t, { checkFoldersWithoutHost: true });
  const library = makeTempDir('aw-scanhost-local-check-');
  host.restoreScanFingerprint({ dirs: dirFingerprint.capture([library]), files: [] });

  // The fake host would answer false here: its disk reads 1, never this folder's real mtime.
  assert.equal(await host.discoveryInputsUnchanged(), true, 'compared here, against the real folder');
  fs.mkdirSync(path.join(library, 'New Game'));
  assert.equal(await host.discoveryInputsUnchanged(), false, 'a new install is still seen');

  await host.detectInstalledAppids({});
  assert.equal(await host.discoveryInputsUnchanged(), true, 'the running host compares against its own walk');
  host.dispose();
  assert.equal(await host.discoveryInputsUnchanged(), false, 'and once it is gone, its folders are compared here');
});

test('an idle host is stopped, but never while the work a scan started is still running', async (t) => {
  const { host } = hostFor(t, { idleMs: 50 });

  const [busyPid] = await host.detectInstalledAppids({ busy: true });
  await delay(200);
  const [stillPid] = await host.detectInstalledAppids({ busy: false });
  assert.equal(stillPid, busyPid, 'a host with background work left was stopped');

  await delay(200);
  const [laterPid] = await host.detectInstalledAppids({});
  assert.notEqual(laterPid, busyPid, 'an idle host was kept');
});

/*
  The real worker, started the way a packaged build starts it: there, a process run as Node has no
  'electron' module at all, and parser/gameIndex.js used to reach for @electron/remote on load -
  which crashed the whole scan before a single folder was read.
*/
test('the real scan worker loads the whole parser without Electron and answers its calls', { timeout: 60000 }, async (t) => {
  const userData = makeTempDir('aw-scan-worker-');
  const watched = makeTempDir('aw-scan-watched-');
  const mtimeMs = fs.statSync(watched).mtimeMs;
  const child = forkNode(WORKER_FILE, {
    env: {
      AW_USER_DATA: userData,
      // Node 22 flags node:sqlite (the GOG parser) as experimental; Electron's Node 24 does not.
      NODE_OPTIONS: `--require ${path.join(__dirname, '..', 'helpers', 'noElectron.js')} --disable-warning=ExperimentalWarning`,
    },
    stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
  });
  t.after(() => child.kill());
  let stderr = '';
  child.stderr.on('data', (chunk) => (stderr += chunk));

  let nextId = 0;
  const call = (method, ...args) =>
    new Promise((resolve, reject) => {
      const id = ++nextId;
      const onMessage = (message) => {
        if (message.type !== 'result' || message.id !== id) return;
        child.off('message', onMessage);
        if (message.ok) resolve(message.value);
        else reject(Object.assign(new Error(message.error.message), { code: message.error.code }));
      };
      child.on('message', onMessage);
      child.once('exit', (code) => reject(new Error(`worker exited (${code}): ${stderr}`)));
      child.send({ type: 'call', id, method, args });
    });

  assert.equal(await call('restoreScanFingerprint', { dirs: [[watched, mtimeMs]], files: [] }), true);
  assert.equal(await call('discoveryInputsUnchanged'), true);
  assert.equal(await call('scanInputsUnchanged', { dirs: [[watched, mtimeMs]], files: [] }), true);
  assert.equal(await call('scanInputsUnchanged', { dirs: [[watched, mtimeMs - 5000]], files: [] }), false);
  assert.equal(await call('backgroundWorkPending'), false);
  // The health dot's folder walks: an empty folder holds no loader, no emulator, no Epic setup.
  const probe = await call('probeGameFolder', { gameDir: watched, launchArgs: '' });
  assert.deepEqual(probe.crackLoader, { value: null });
  assert.equal(probe.emulator.value.type, 'none');
  assert.deepEqual(probe.nemirtingasEpic, { value: null });
  await call('forgetScanCaches');
  await assert.rejects(call('noSuchMethod'), /unknown scan host method/);
  assert.equal(stderr, '', 'the worker wrote nothing to stderr');
});
