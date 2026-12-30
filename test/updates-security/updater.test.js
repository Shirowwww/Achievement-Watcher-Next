'use strict';

/*
  electron/updater.js from the check to the hand-over, with electron-updater, the update window and the
  installer replaced: which answer leads where, what is written in the settings, and what is refused.
*/

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { EventEmitter } = require('node:events');
const { makeTempDir } = require('../helpers/tempDir');

const file = path.join(__dirname, '..', '..', 'app', 'electron', 'updater.js');
const windows = process.platform === 'win32';
// The real one: two tests below wait while the clock is mocked, and a mocked wait never ends.
const wait = setTimeout;
const settle = async (until) => {
  for (let i = 0; i < 400 && !until(); i++) await new Promise((resolve) => setImmediate(resolve));
  for (let i = 0; i < 400 && !until(); i++) await new Promise((resolve) => wait(resolve, 5));
  assert.ok(until(), `never happened: ${until}`);
};

// A fresh updater, its fakes, and what they recorded.
function start({ general = {}, portable = false, version = '3.12.0', check, download = () => new Promise(() => {}) } = {}) {
  const dir = makeTempDir('aw-updater-');
  const cacheDir = path.join(dir, 'cache');
  fs.mkdirSync(cacheDir);
  const installer = path.join(cacheDir, 'installer.exe');
  fs.writeFileSync(installer, 'the new version');
  const seen = { downloads: [], quits: [], saves: [], notices: [], dismissed: [], balloons: [], opened: [], dialogs: [], statuses: [], log: [] };
  const state = { games: 0, config: { general, achievement: { lang: 'english' } }, signature: null };
  const handlers = new Map();

  const autoUpdater = Object.assign(new EventEmitter(), {
    httpExecutor: {},
    installerPath: installer,
    configOnDisk: { value: Promise.resolve({ publisherName: ['AW'] }) },
    setFeedURL() {},
    checkForUpdates: async () => (check ? check(autoUpdater) : undefined),
    downloadUpdate: (token) => (seen.downloads.push(token), download(seen.downloads.length)),
    getOrCreateDownloadHelper: async () => ({ cacheDir, cacheDirForPendingUpdate: path.join(cacheDir, 'pending'), clear: async () => {} }),
    quitAndInstall: (...args) => seen.quits.push(args),
  });
  class CancellationToken {
    cancel() {
      this.cancelled = true;
      autoUpdater.emit('update-cancelled', { version: '3.13.0' });
    }
  }
  const win = { shown: 0, open: false };
  const fakes = {
    electron: {
      app: { isPackaged: true, getVersion: () => version, getPath: () => dir },
      ipcMain: { handle: (channel, fn) => handlers.set(channel, fn), on() {} },
      shell: { openExternal: async (url) => seen.opened.push(url) },
      dialog: { showMessageBox: async (options) => (seen.dialogs.push(options), { response: 1 }) },
      autoUpdater: new EventEmitter(),
      BrowserWindow: class {},
    },
    'electron-updater': { autoUpdater, CancellationToken },
    updateWindow: {
      createUpdateWindow: ({ onAction }) => {
        win.act = onAction;
        return { show: () => ((win.open = true), (win.shown += 1)), update() {}, isOpen: () => win.open, close: () => (win.open = false) };
      },
    },
    updateProvider: { ChannelGitHubProvider: class {} },
    updateSignature: { verifyUpdateCodeSignature: async () => state.signature, manualDownloadHint: () => 'Download it by hand' },
    installRelaunchGuard: { startInstallRelaunchGuard: () => true },
  };
  const load = Module._load;
  const withFakes = function withFakes(request, ...rest) {
    return fakes[request] || fakes[path.basename(request, '.js')] || load.call(this, request, ...rest);
  };
  delete require.cache[require.resolve(file)];
  Module._load = withFakes;
  let updater;
  try {
    updater = require(file);
    // Loaded on first use, so asked for while the fakes are in place.
    updater.register(context());
    autoUpdater.on('error', () => {});
  } finally {
    Module._load = load;
  }
  function context() {
    const page = { isDestroyed: () => false, isVisible: () => true, setProgressBar() {}, webContents: { send: (channel, value) => channel === 'update-status' && seen.statuses.push(value) } };
    return {
      debug: { log: (line) => seen.log.push(line) },
      t: (key) => key,
      getConfig: () => state.config,
      saveConfig: async (config, options) => {
        if (state.diskFull) throw new Error('ENOSPC');
        seen.saves.push([{ ...config.general }, options]);
      },
      loadConfig: async () => {},
      getMainWindow: () => page,
      getTray: () => ({ displayBalloon: (balloon) => seen.balloons.push(balloon), setToolTip() {} }),
      refreshTrayMenu() {},
      isGameRunning: () => state.games > 0,
      desktopNotifier: () => ({ notify: async (notice, onClick, options) => (seen.notices.push({ notice, onClick, options }), true) }),
      dismissNotification: (key) => seen.dismissed.push(key),
      isPortableBuild: portable,
    };
  }
  const run = async (fn) => {
    Module._load = withFakes;
    try {
      return await fn();
    } finally {
      Module._load = load;
    }
  };
  return { updater, autoUpdater, seen, state, win, installer, cacheDir, handlers, phase: () => updater.getUpdateStatus().phase, ask: (channel) => run(() => handlers.get(channel)()), check: () => run(() => updater.runUpdateCheck()), run };
}

const offering = (version, extra = {}) => (autoUpdater) => {
  autoUpdater.emit('checking-for-update');
  autoUpdater.emit('update-available', { version, files: [{ size: 5 }, { size: 9 }], releaseNotes: '', ...extra });
};

test('a check from Settings that finds nothing answers it, in the page and in a balloon', async () => {
  const app = start({ check: (autoUpdater) => autoUpdater.emit('update-not-available', { version: '3.12.0' }) });
  assert.deepEqual(await app.ask('check-for-updates'), { ok: true, status: 'uptodate' });
  assert.deepEqual(app.seen.balloons.map((balloon) => [balloon.iconType, balloon.content]), [['info', 'up-to-date']]);
  assert.equal(typeof app.autoUpdater.httpExecutor.addTimeOutHandler, 'function', 'a silent server ends the request');
});

test('a check on its own announces the offer without a window; "Later" is remembered', async () => {
  const app = start({ check: offering('3.13.0') });
  await app.check();
  await settle(() => app.seen.notices.length === 1);
  assert.equal(app.win.shown, 0);
  assert.deepEqual(app.seen.notices[0].options, { key: 'update-offer' });
  app.seen.notices[0].onClick();
  assert.equal(app.win.shown, 1);
  app.win.act('closed');
  await settle(() => app.phase() === 'idle');
  assert.deepEqual(app.seen.dismissed, ['update-offer']);
  assert.equal(app.state.config.general.updatePostponedVersion, '3.13.0');
  assert.deepEqual(app.seen.saves.at(-1)[1], { keepMainOwnedKeys: false });
  assert.equal(app.win.open, false);
  assert.equal(app.seen.downloads.length, 0);
});

test('a skipped version is written down, and not offered again', async () => {
  const app = start({ check: offering('3.13.0') });
  await app.ask('check-for-updates');
  await settle(() => app.win.shown === 1);
  app.win.act('skip');
  await settle(() => app.phase() === 'idle');
  assert.equal(app.state.config.general.skippedVersion, '3.13.0');
  await app.check();
  await settle(() => app.seen.log.some((line) => line.includes('not offered (skipped)')));
  assert.equal(app.seen.notices.length, 0);
});

test('"Skip" closes the window even when the settings cannot be saved', async () => {
  const app = start({ check: offering('3.13.0') });
  await app.ask('check-for-updates');
  await settle(() => app.win.shown === 1);
  app.state.diskFull = true;
  app.win.act('skip');
  await settle(() => app.phase() === 'idle');
  assert.equal(app.phase(), 'idle');
  assert.equal(app.win.open, false);
  assert.ok(app.seen.log.some((line) => line.includes('could not save the skipped version')));
});

test('two checks landing together make one offer', async () => {
  const app = start({ check: (autoUpdater) => (offering('3.13.0')(autoUpdater), offering('3.13.0')(autoUpdater)) });
  await app.check();
  await settle(() => app.seen.notices.length > 0);
  assert.equal(app.seen.notices.length, 1);
  assert.ok(app.seen.log.includes('[updater] a prompt is already open; ignoring duplicate update-available'));
});

test('an accepted update downloads, is verified, and is handed to the installer', { skip: !windows && 'the Windows installer' }, async () => {
  const app = start({ check: offering('3.13.0') });
  await app.ask('check-for-updates');
  await settle(() => app.win.shown === 1);
  app.win.act('install');
  await settle(() => app.seen.downloads.length === 1);
  assert.equal(app.updater.isDownloading(), true);
  assert.deepEqual(await app.ask('check-for-updates'), { ok: false, error: 'download-in-progress' });
  app.autoUpdater.emit('download-progress', { percent: 41, bytesPerSecond: 1024 });
  assert.equal(app.phase(), 'downloading');
  app.state.games = 1; // the click was the consent: a running game no longer holds it
  app.autoUpdater.emit('update-downloaded', { version: '3.13.0', downloadedFile: app.installer });
  await settle(() => app.seen.quits.length === 1);
  assert.deepEqual(app.seen.quits, [[false, true]]);
  assert.equal(app.phase(), 'installing');
  assert.equal(app.seen.balloons.at(-1).content, 'update-installing-detail');
});

test('an unsigned installer is refused, removed and never run', { skip: !windows && 'the Windows installer' }, async () => {
  const app = start({ check: offering('3.13.0') });
  await app.ask('check-for-updates');
  await settle(() => app.win.shown === 1);
  app.win.act('install');
  await settle(() => app.seen.downloads.length === 1);
  app.state.signature = 'installer is not signed';
  app.autoUpdater.emit('update-downloaded', { version: '3.13.0', downloadedFile: app.installer });
  await settle(() => app.phase() === 'error');
  assert.equal(fs.existsSync(app.installer), false);
  assert.deepEqual(app.seen.quits, []);
});

test('an installer swapped after its check is refused right before it runs', { skip: !windows && 'the Windows installer' }, async () => {
  const app = start({ check: offering('3.13.0') });
  await app.ask('check-for-updates');
  await settle(() => app.win.shown === 1);
  app.win.act('install');
  await settle(() => app.seen.downloads.length === 1);
  app.autoUpdater.emit('update-downloaded', { version: '3.13.0', downloadedFile: app.installer });
  await settle(() => app.phase() === 'installing');
  fs.writeFileSync(app.installer, 'something else');
  await settle(() => app.phase() === 'error');
  assert.ok(app.seen.log.some((line) => line.includes('changed after it was verified')));
  assert.deepEqual(app.seen.quits, []);
});

test('an automatic update waits for the game, then installs silently and leaves its note', { skip: !windows && 'the Windows installer' }, async () => {
  const app = start({ general: { autoUpdate: true }, check: offering('3.13.0') });
  await app.check();
  await settle(() => app.seen.downloads.length === 1);
  assert.equal(app.seen.notices.length, 0, 'no question');
  app.state.games = 1;
  app.autoUpdater.emit('update-downloaded', { version: '3.13.0', downloadedFile: app.installer });
  await settle(() => app.phase() === 'held');
  assert.equal(app.seen.balloons.at(-1).content, 'update-ready-after-game');
  app.state.games = 0;
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    app.updater.noteGameEnded();
    assert.equal(app.phase(), 'held');
    mock.timers.tick(45 * 1000);
  } finally {
    mock.timers.reset();
  }
  await settle(() => app.seen.quits.length === 1);
  assert.deepEqual(app.seen.quits, [[true, true]]);
  assert.equal(app.state.config.general.autoUpdateInstalled, '3.13.0');
});

test('a check during a game contacts nobody, and is made once the game has ended', async () => {
  let checks = 0;
  const app = start({ check: () => (checks += 1) });
  app.state.games = 1;
  await app.check();
  assert.equal(checks, 0);
  app.state.games = 0;
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await app.run(async () => {
      app.updater.noteGameEnded();
      mock.timers.tick(45 * 1000);
      await settle(() => checks === 1);
    });
  } finally {
    mock.timers.reset();
  }
});

test('a cancelled download is not a failure', async () => {
  const app = start({ general: { autoUpdate: true }, check: offering('3.13.0') });
  assert.deepEqual(await app.ask('cancel-update-download'), { ok: false });
  await app.check();
  await settle(() => app.seen.downloads.length === 1);
  assert.deepEqual(await app.ask('cancel-update-download'), { ok: true });
  assert.equal(app.phase(), 'idle');
  assert.equal(app.updater.isDownloading(), false);
  assert.deepEqual(app.seen.balloons, []);
});

test('a checksum mismatch clears the cache and retries once, then offers the release page', async () => {
  const mismatch = Object.assign(new Error('sha512 checksum mismatch'), { code: 'ERR_CHECKSUM_MISMATCH' });
  const app = start({
    general: { autoUpdate: true },
    check: offering('3.13.0'),
    download: async () => {
      app.autoUpdater.emit('error', mismatch);
      throw mismatch;
    },
  });
  await app.check();
  await settle(() => app.seen.dialogs.length === 1);
  assert.equal(app.seen.downloads.length, 2);
  assert.equal(fs.existsSync(app.cacheDir), false);
  assert.equal(app.seen.dialogs[0].message, 'update-retry-failed-message');
  await settle(() => !app.updater.isDownloading());
  assert.equal(app.phase(), 'idle');
});

test('a failed check is told once, a check with no network not at all', async () => {
  let message = 'net::ERR_NAME_NOT_RESOLVED';
  const app = start({
    check: (autoUpdater) => {
      autoUpdater.emit('checking-for-update');
      const err = new Error(message);
      autoUpdater.emit('error', err);
      throw err;
    },
  });
  await assert.rejects(app.check());
  assert.equal(app.phase(), 'idle');
  assert.deepEqual(app.seen.balloons, []);
  message = 'HTTP 500';
  await assert.rejects(app.check());
  await assert.rejects(app.check());
  assert.equal(app.phase(), 'error');
  assert.deepEqual(app.seen.balloons.map((balloon) => balloon.iconType), ['warning']);
});

test('a portable copy is sent to the release page and downloads nothing', async () => {
  const app = start({ portable: true, general: { autoUpdate: true }, check: offering('3.13.0') });
  await app.ask('check-for-updates');
  await settle(() => app.win.shown === 1);
  app.win.act('release');
  await settle(() => app.phase() === 'idle');
  assert.match(app.seen.opened[0], /3\.13\.0/);
  assert.equal(app.state.config.general.updatePostponedVersion, '3.13.0');
  assert.equal(app.seen.downloads.length, 0);
});

test('the checkbox of the offer turns the setting on', async () => {
  const app = start({ check: offering('3.13.0') });
  await app.ask('check-for-updates');
  await settle(() => app.win.shown === 1);
  app.win.act('install-auto');
  await settle(() => app.seen.downloads.length === 1);
  assert.equal(app.state.config.general.autoUpdate, true);
});

test('the note of an automatic install is read once, whether it worked or not', async () => {
  const done = start({ version: '3.13.0', general: { autoUpdateInstalled: '3.13.0', autoUpdateHidden: true } });
  const outcome = await done.updater.takeAutoInstallNote();
  assert.deepEqual([outcome.installed, outcome.startHidden], ['3.13.0', true]);
  done.updater.announceInstallOutcome(outcome);
  assert.equal(done.seen.notices[0].notice.title, 'update-auto-installed-title');
  assert.ok(!(await done.updater.takeAutoInstallNote()).installed);

  const failed = start({ general: { autoUpdateInstalled: '3.13.0' } });
  failed.updater.announceInstallOutcome(await failed.updater.takeAutoInstallNote());
  assert.equal(failed.seen.notices[0].notice.title, 'update-auto-failed-title');
  assert.equal(failed.state.config.general.autoUpdateFailed, '3.13.0');
});

test('clearing the download cache says what it removed, and a failure is told, not thrown', async () => {
  const app = start();
  assert.deepEqual(await app.run(() => app.updater.clearDownloadCache()), { updateFolder: app.cacheDir, updateCleared: true, updateError: null });
  assert.equal(fs.existsSync(app.cacheDir), false);
  assert.equal((await app.updater.clearDownloadCache()).updateCleared, false);
  app.autoUpdater.getOrCreateDownloadHelper = async () => {
    throw new Error('no feed');
  };
  assert.deepEqual(await app.updater.clearDownloadCache(), { updateFolder: null, updateCleared: false, updateError: 'no feed' });
});
