'use strict';

// The restore point taken before AW Next writes into a game folder. The manual fix always took one;
// the automatic pass took none, so there was nothing to put back after it. Both share this module
// now, which is only worth anything if the index entry the restore list reads is really written.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const gbeBackup = require('../../app/util/gbeBackup.js');

function tmpdir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('a backup is recorded in the index the restore list reads', () => {
  const userData = tmpdir('aw-backup-user-');
  const gameDir = tmpdir('aw-backup-game-');
  try {
    const goldberg = {
      backupSetup({ gameDir: dir, steamSettings, destinationRoot }) {
        assert.equal(dir, gameDir);
        assert.equal(steamSettings, path.join(gameDir, 'steam_settings'), 'a folder inside the game is passed through');
        assert.ok(destinationRoot.startsWith(userData), 'backups live under the user data folder');
        return { backupDir: path.join(destinationRoot, '2026-10-14'), manifest: { createdAt: '2026-10-14T00:00:00.000Z', files: [], gameDir: dir } };
      },
    };

    const result = gbeBackup.createBackup({
      goldberg,
      userDataPath: userData,
      appid: '480',
      gameDir,
      steamSettings: path.join(gameDir, 'steam_settings'),
    });

    assert.equal(result.skipped, false);
    const index = gbeBackup.readIndex(userData);
    assert.equal(index.length, 1);
    assert.equal(index[0].appid, '480');
    assert.equal(path.resolve(index[0].gameDir), path.resolve(gameDir));
    assert.equal(index[0].createdAt, '2026-10-14T00:00:00.000Z');
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

test('a steam_settings folder outside the game folder is not backed up as part of it', () => {
  const userData = tmpdir('aw-backup-user-');
  const gameDir = tmpdir('aw-backup-game-');
  const elsewhere = tmpdir('aw-backup-shared-');
  try {
    let seen = 'unset';
    const goldberg = {
      backupSetup({ steamSettings, destinationRoot }) {
        seen = steamSettings;
        return { backupDir: path.join(destinationRoot, 'x'), manifest: { createdAt: 'now', files: [], gameDir } };
      },
    };
    gbeBackup.createBackup({ goldberg, userDataPath: userData, appid: '1', gameDir, steamSettings: elsewhere });
    assert.equal(seen, null, 'a central emulator config is not this game folder to restore');
  } finally {
    for (const dir of [userData, gameDir, elsewhere]) fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('nothing to save is reported as skipped, not as a failure', () => {
  const userData = tmpdir('aw-backup-user-');
  const gameDir = tmpdir('aw-backup-game-');
  try {
    const goldberg = {
      backupSetup() {
        throw new Error('no steam_settings or Steam API DLL was found in this folder');
      },
    };
    const result = gbeBackup.createBackup({ goldberg, userDataPath: userData, appid: '1', gameDir });
    assert.equal(result.skipped, true);
    assert.equal(gbeBackup.readIndex(userData).length, 0);
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

test('any other backup failure is raised, so a caller decides whether to write anyway', () => {
  const userData = tmpdir('aw-backup-user-');
  try {
    const goldberg = {
      backupSetup() {
        throw new Error('EPERM: operation not permitted');
      },
    };
    assert.throws(
      () => gbeBackup.createBackup({ goldberg, userDataPath: userData, appid: '1', gameDir: userData }),
      /backup before emulator fix failed/
    );
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test('the index keeps one entry per backup folder and stays bounded', () => {
  const userData = tmpdir('aw-backup-user-');
  try {
    for (let i = 0; i < gbeBackup.MAX_INDEX_ENTRIES + 5; i++) {
      gbeBackup.rememberBackup({
        userDataPath: userData,
        appid: String(i),
        gameDir: path.join(userData, 'game', String(i)),
        backupDir: path.join(userData, 'backups', String(i)),
      });
    }
    // The same folder twice is one entry, so a repeated restore point never duplicates a row.
    gbeBackup.rememberBackup({ userDataPath: userData, appid: '7', gameDir: path.join(userData, 'game', '7'), backupDir: path.join(userData, 'backups', '7') });
    gbeBackup.rememberBackup({ userDataPath: userData, appid: '7', gameDir: path.join(userData, 'game', '7'), backupDir: path.join(userData, 'backups', '7') });

    const index = gbeBackup.readIndex(userData);
    assert.equal(index.length, gbeBackup.MAX_INDEX_ENTRIES);
    const keys = index.map((entry) => entry.backupDir.toLowerCase());
    assert.equal(new Set(keys).size, keys.length, 'no duplicate backup folder');
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test('restore points of an unchanged game end up sharing their files once the batch is over', async (t) => {
  const goldberg = require('../../app/parser/goldberg.js');
  const userData = tmpdir('aw-backup-user-');
  const gameDir = tmpdir('aw-backup-game-');
  t.after(() => {
    fs.rmSync(userData, { recursive: true, force: true });
    fs.rmSync(gameDir, { recursive: true, force: true });
  });
  fs.mkdirSync(path.join(gameDir, 'steam_settings'));
  fs.writeFileSync(path.join(gameDir, 'steam_settings', 'achievements.json'), JSON.stringify(Array(400).fill({ name: 'ACH' })));
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const first = gbeBackup.createBackup({ goldberg, userDataPath: userData, appid: '480', gameDir });
  const second = gbeBackup.createBackup({ goldberg, userDataPath: userData, appid: '480', gameDir });
  const copies = [first, second].map((backup) => path.join(backup.backupDir, 'steam_settings', 'achievements.json'));
  const ino = (file) => fs.statSync(file, { bigint: true }).ino;
  assert.notEqual(ino(copies[0]), ino(copies[1]), 'nothing is linked while the batch may still be running');

  t.mock.timers.tick(15000);
  // The pass hashes files on the thread pool, which a busy suite can hold for a while.
  const deadline = Date.now() + 10000;
  while (ino(copies[0]) !== ino(copies[1]) && Date.now() < deadline) await new Promise((resolve) => setImmediate(resolve));

  assert.equal(ino(copies[0]), ino(copies[1]));
  assert.equal(fs.readFileSync(copies[1], 'utf8'), fs.readFileSync(path.join(gameDir, 'steam_settings', 'achievements.json'), 'utf8'));
});

test('a missing or unreadable index reads as empty rather than throwing', () => {
  const userData = tmpdir('aw-backup-user-');
  try {
    assert.deepEqual(gbeBackup.readIndex(userData), []);
    const file = gbeBackup.indexFile(userData);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '{not json');
    assert.deepEqual(gbeBackup.readIndex(userData), []);
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

function restorePoint(userData, gameDir, day, files = {}) {
  const dir = path.join(gbeBackup.backupRoot(userData), `${path.basename(gameDir)} - GBE backup - 2026-11-${String(day).padStart(2, '0')}`);
  const all = { 'steam_api64.dll': 'gbe steam_settings', 'steam_settings/steam_appid.txt': '400', ...files };
  for (const [name, content] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  const manifest = { createdAt: new Date(Date.UTC(2026, 10, day)).toISOString(), gameDir, files: ['steam_api64.dll', 'steam_settings'] };
  fs.writeFileSync(path.join(dir, 'backup.json'), JSON.stringify(manifest));
  gbeBackup.rememberBackup({ userDataPath: userData, appid: '400', gameDir, backupDir: dir, manifest });
  return dir;
}

const daysLeft = (dirs) => dirs.map((dir, index) => (fs.existsSync(dir) ? index + 1 : 0)).filter(Boolean);

test('old restore points go, the first and the latest five of each game stay', async (t) => {
  const userData = tmpdir('aw-backup-prune-');
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));
  const busy = Array.from({ length: 10 }, (_, i) => restorePoint(userData, 'C:\\Games\\Busy', i + 1));
  const quiet = Array.from({ length: 6 }, (_, i) => restorePoint(userData, 'C:\\Games\\Quiet', i + 1));

  assert.equal(await gbeBackup.pruneBackups(userData), 4);

  assert.deepEqual(daysLeft(busy), [1, 6, 7, 8, 9, 10]);
  assert.deepEqual(daysLeft(quiet), [1, 2, 3, 4, 5, 6]);
  assert.equal(gbeBackup.readIndex(userData).length, 12, 'the restore list names only what is left');
  assert.equal(await gbeBackup.pruneBackups(userData), 0);
});

test('a restore point holding something no other has is never cleared', async (t) => {
  const userData = tmpdir('aw-backup-unique-');
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));
  const only = {
    2: { 'steam_api64.dll': 'the crack runtime' }, // a dll that is no emulator of ours
    3: { 'steam_api64.dll': 'the crack runtime' }, // the same one again
    4: { 'steam_emu.ini': '[Settings]' }, // moved in by "Replace the crack"
    5: { 'game saves/slot1.sav': 'save' },
  };
  const points = Array.from({ length: 12 }, (_, i) => restorePoint(userData, 'C:\\Games\\Kept', i + 1, only[i + 1]));
  const byHand = path.join(gbeBackup.backupRoot(userData), 'my own copy');
  fs.mkdirSync(byHand);

  await gbeBackup.pruneBackups(userData);

  assert.deepEqual(daysLeft(points), [1, 2, 4, 5, 8, 9, 10, 11, 12]);
  assert.ok(fs.existsSync(byHand));
});

test('a locked index is not rewritten with the new restore point alone', (t) => {
  const userData = tmpdir('aw-backup-user-');
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));
  const file = path.join(userData, 'cfg', 'gbe-backups.db');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const before = JSON.stringify([{ appid: '1', gameDir: 'a', backupDir: path.join(userData, 'one') }]);
  fs.writeFileSync(file, before);
  const goldberg = { backupSetup: ({ gameDir }) => ({ backupDir: path.join(userData, 'two'), manifest: { files: [], gameDir } }) };
  const realRead = fs.readFileSync;
  const locked = t.mock.method(fs, 'readFileSync', (target, ...rest) => {
    if (target === file) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
    return realRead(target, ...rest);
  });

  gbeBackup.createBackup({ goldberg, userDataPath: userData, appid: '2', gameDir: userData });
  locked.mock.restore();

  assert.equal(fs.readFileSync(file, 'utf8'), before);
});
