'use strict';

/*
  Restoring a profile restarts the app from its own window. Started with Windows it carries --hidden,
  and restarting with it left the user in front of nothing, the restore's result unread in the tray.
*/

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const appDir = path.join(__dirname, '..', '..', 'app');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-restore-restart-'));
after(() => fs.rmSync(userData, { recursive: true, force: true }));

const handlers = new Map();
const relaunched = [];
let quit = null;
const stubs = {
  electron: {
    app: {
      getPath: () => userData,
      getVersion: () => '0.0.0',
      relaunch: (request) => relaunched.push(request),
      quit: () => quit(),
    },
    ipcMain: { handle: (channel, fn) => handlers.set(channel, fn) },
    dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [path.join(userData, 'saved.awbackup')] }) },
  },
  '../util/profileArchive.js': { BackupError: class extends Error {}, readManifest: async () => ({ manifest: { files: [], saves: [], totalBytes: 0 } }) },
  '../util/profileRestore.js': { stageRestore: async () => ({ fileCount: 3 }), discardStaged() {}, takeRestoreResult: () => null },
  '../util/autoProfileBackup.js': { createAutoProfileBackup: () => ({ start() {}, status: () => ({ config: {} }) }) },
};
const originalLoad = Module._load;
Module._load = function withStubs(request, parent, isMain) {
  return Object.hasOwn(stubs, request) ? stubs[request] : originalLoad.call(this, request, parent, isMain);
};
const profileBackupIpc = require(path.join(appDir, 'electron', 'profileBackupIpc.js'));
Module._load = originalLoad;
profileBackupIpc.register({ getWindow: () => undefined, t: (_k, en) => en, debug: { log() {} }, setQuitting() {} });

test('a restore reopens the window, even when the app was started hidden with the session', async () => {
  const argv = process.argv;
  after(() => {
    process.argv = argv;
  });
  process.argv = ['AW Next.exe', '--hidden', '--password-store=basic'];
  const quitting = new Promise((resolve) => {
    quit = resolve;
  });

  assert.equal((await handlers.get('profile-backup:inspect')()).ok, true);
  assert.equal((await handlers.get('profile-backup:restore')({ sender: { isDestroyed: () => true } })).ok, true);
  await quitting;

  assert.deepEqual(relaunched, [{ args: ['--password-store=basic'] }]);
});
