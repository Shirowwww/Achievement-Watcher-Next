'use strict';

/*
  Settings > Advanced > Profile backup. Export writes one .awbackup file; restore is two steps so the
  user confirms with the real numbers in front of them: "inspect" picks a file and validates its
  manifest, "restore" stages the file picked there (the renderer never names a path itself) and
  restarts, and the swap happens at the next start (see util/profileRestore.js).
*/

const path = require('path');
const { ipcMain, dialog, app } = require('electron');
const { BackupError, readManifest } = require('../util/profileArchive.js');
const { exportProfile } = require('../util/profileBackup.js');
const { appHosts } = require('../util/appHosts.js');
const { stageRestore, discardStaged, takeRestoreResult } = require('../util/profileRestore.js');
const { createAutoProfileBackup } = require('../util/autoProfileBackup.js');
const { carriedSwitches } = require('../util/appImageRelaunch.js');

const EXTENSION = 'awbackup';

function failure(err) {
  if (err instanceof BackupError) return { ok: false, error: err.code, message: err.message };
  return { ok: false, error: 'failed', message: err && err.message ? err.message : String(err) };
}

function register({ getWindow, t, debug, setQuitting, isGameRunning = () => false }) {
  const userDataDir = app.getPath('userData');
  let inspectedFile = '';
  let busy = false;

  const progressTo = (sender) => (payload) => {
    if (!sender.isDestroyed()) sender.send('profile-backup:progress', { phase: payload.phase, percent: payload.percent });
  };
  const fileFilter = () => [{ name: t('profile-backup-file-type', 'AW Next profile backup', 'Sauvegarde de profil AW Next'), extensions: [EXTENSION] }];

  ipcMain.handle('profile-backup:export', async (event) => {
    if (busy) return { ok: false, error: 'busy' };
    busy = true;
    try {
      const day = new Date().toISOString().slice(0, 10);
      const picked = await dialog.showSaveDialog(getWindow(), {
        title: t('profile-backup-export-title', 'Export profile', 'Exporter le profil'),
        defaultPath: path.join(app.getPath('downloads'), `AW-Next-profile-${day}.${EXTENSION}`),
        filters: fileFilter(),
      });
      if (picked.canceled || !picked.filePath) return { ok: false, canceled: true };
      const { config } = runner.status();
      const summary = await exportProfile({
        userDataDir,
        destination: picked.filePath,
        appVersion: app.getVersion(),
        home: app.getPath('home'),
        onProgress: progressTo(event.sender),
        includeRestorePoints: config.includeRestorePoints,
        saveHosts: config.includeEmulatorSaves ? appHosts() : null,
      });
      return { ok: true, path: summary.destination, count: summary.files.length, bytes: summary.totalBytes, savesSkipped: summary.savesSkipped };
    } catch (err) {
      debug.log(`[profile-backup] export failed => ${err && err.message ? err.message : err}`);
      return failure(err);
    } finally {
      busy = false;
    }
  });

  ipcMain.handle('profile-backup:inspect', async () => {
    if (busy) return { ok: false, error: 'busy' };
    try {
      inspectedFile = '';
      const picked = await dialog.showOpenDialog(getWindow(), {
        title: t('profile-backup-restore-title', 'Restore profile', 'Restaurer le profil'),
        properties: ['openFile'],
        filters: fileFilter(),
      });
      if (picked.canceled || !picked.filePaths.length) return { ok: false, canceled: true };
      const { manifest } = await readManifest(picked.filePaths[0]);
      inspectedFile = picked.filePaths[0];
      return { ok: true, count: manifest.files.length, saves: manifest.saves.length, bytes: manifest.totalBytes, createdAt: manifest.createdAt, appVersion: manifest.appVersion };
    } catch (err) {
      debug.log(`[profile-backup] inspect failed => ${err && err.message ? err.message : err}`);
      return failure(err);
    }
  });

  ipcMain.handle('profile-backup:restore', async (event) => {
    if (busy || !inspectedFile) return { ok: false, error: busy ? 'busy' : 'failed' };
    busy = true;
    try {
      const staged = await stageRestore(inspectedFile, { userDataDir, home: app.getPath('home'), onProgress: progressTo(event.sender) });
      inspectedFile = '';
      debug.log(`[profile-backup] staged ${staged.fileCount} file(s), restarting to apply`);
      // Let the reply reach the window, then restart through the normal quit path so the monitor stops.
      setTimeout(() => {
        setQuitting();
        // Without the --hidden of a start with the session: the window is what shows the result.
        app.relaunch({ args: carriedSwitches() });
        app.quit();
      }, 600);
      return { ok: true, count: staged.fileCount };
    } catch (err) {
      discardStaged(userDataDir);
      debug.log(`[profile-backup] restore failed => ${err && err.message ? err.message : err}`);
      return failure(err);
    } finally {
      busy = false;
    }
  });

  ipcMain.handle('profile-backup:take-result', () => {
    const result = takeRestoreResult(userDataDir);
    for (const warning of (result && result.warnings) || []) debug.log(`[profile-backup] restored without ${warning}`);
    return result;
  });

  const lock = {
    acquire: () => (busy ? false : (busy = true)),
    release: () => {
      busy = false;
    },
  };
  const runner = registerSchedule({ getWindow, t, debug, isGameRunning, userDataDir, lock });
}

// Settings > Advanced > Profile backup > Automatic backups; the runner lives in this resident process.
function registerSchedule({ getWindow, t, debug, isGameRunning, userDataDir, lock }) {
  const toWindow = (channel, payload) => {
    const win = getWindow();
    if (win && !win.webContents.isDestroyed()) win.webContents.send(channel, payload);
  };
  const runner = createAutoProfileBackup({
    userDataDir,
    exportProfile,
    isGameRunning,
    lock,
    appVersion: app.getVersion(),
    home: app.getPath('home'),
    log: (line) => debug.log(line),
    saveHosts: appHosts,
    onProgress: (payload) => toWindow('profile-backup:schedule-progress', { percent: payload.percent }),
    onChange: () => toWindow('profile-backup:schedule-status', runner.status()),
  });

  ipcMain.handle('profile-backup:schedule-get', () => runner.status());
  ipcMain.handle('profile-backup:schedule-set', (event, patch) => {
    try {
      return runner.setConfig(patch);
    } catch (err) {
      debug.log(`[auto-backup] schedule not saved => ${err && err.message ? err.message : err}`);
      return failure(err);
    }
  });
  ipcMain.handle('profile-backup:schedule-pick-folder', async () => {
    const picked = await dialog.showOpenDialog(getWindow(), {
      title: t('auto-backup-folder', 'Folder', 'Dossier'),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (picked.canceled || !picked.filePaths.length) return { ok: false, canceled: true };
    return runner.setConfig({ folder: picked.filePaths[0] });
  });
  ipcMain.handle('profile-backup:schedule-run-now', () => runner.runNow());
  runner.start();
  return runner;
}

module.exports = { register };
