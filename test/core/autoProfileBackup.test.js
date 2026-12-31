'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const appUtil = path.join(__dirname, '..', '..', 'app', 'util');
const schedule = require(path.join(appUtil, 'backupSchedule.js'));
const { createAutoProfileBackup, STATE_FILE } = require(path.join(appUtil, 'autoProfileBackup.js'));
const inventory = require(path.join(appUtil, 'profileInventory.js'));
const { whileDiskFull } = require('../helpers/failingFile');

const local = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();

function temp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'aw-auto-backup-'));
}

function harness({ at, gameRunning = false, exportProfile, saveHosts } = {}) {
  const userData = temp();
  const folder = temp();
  const clock = { now: at };
  const game = { running: gameRunning };
  const logs = [];
  let held = false;
  const calls = [];
  const runner = createAutoProfileBackup({
    userDataDir: userData,
    now: () => clock.now,
    isGameRunning: () => game.running,
    log: (line) => logs.push(line),
    saveHosts,
    lock: { acquire: () => (held ? false : (held = true)), release: () => (held = false) },
    exportProfile:
      exportProfile ||
      (async ({ destination }) => {
        calls.push(destination);
        fs.writeFileSync(destination, 'archive');
        return { files: [{}], archiveBytes: 7 };
      }),
  });
  return { runner, userData, folder, clock, game, logs, calls };
}

test('normalize keeps valid values and replaces invalid ones with defaults', () => {
  assert.deepEqual(schedule.normalize({ frequency: 'hourly', time: '25:00', weekday: 9, intervalHours: -4, keep: 'x', postponeWhilePlaying: 'no' }), {
    ...schedule.DEFAULTS,
    intervalHours: 1,
    postponeWhilePlaying: true,
  });
  const ok = schedule.normalize({ frequency: 'weekly', time: '22:15', weekday: 0, intervalHours: 999, keep: 2, folder: ' D:\\B ', postponeWhilePlaying: false });
  assert.equal(ok.intervalHours, schedule.MAX_INTERVAL_HOURS);
  assert.equal(ok.folder, 'D:\\B');
  assert.equal(ok.postponeWhilePlaying, false);
  assert.equal(ok.includeRestorePoints, true, 'a schedule saved before the option keeps its undo copies');
});

test('daily, weekly and interval slots follow the local clock', () => {
  const daily = schedule.normalize({ frequency: 'daily', time: '03:00' });
  assert.equal(schedule.latestSlot(daily, local(2026, 12, 10, 2, 59)), local(2026, 12, 9, 3));
  assert.equal(schedule.latestSlot(daily, local(2026, 12, 10, 3, 0)), local(2026, 12, 10, 3));
  assert.equal(schedule.nextSlot(daily, local(2026, 12, 10, 3, 0)), local(2026, 12, 11, 3));

  // 2026-12-13 is a Sunday.
  const weekly = schedule.normalize({ frequency: 'weekly', time: '20:00', weekday: 3 });
  assert.equal(schedule.latestSlot(weekly, local(2026, 12, 13, 12)), local(2026, 12, 9, 20));
  assert.equal(schedule.nextSlot(weekly, local(2026, 12, 13, 12)), local(2026, 12, 16, 20));

  const every6 = schedule.normalize({ frequency: 'interval', time: '01:00', intervalHours: 6 });
  assert.equal(schedule.latestSlot(every6, local(2026, 12, 13, 12, 30)), local(2026, 12, 13, 7));
  assert.equal(schedule.nextSlot(every6, local(2026, 12, 13, 12, 30)), local(2026, 12, 13, 13));
  assert.equal(schedule.latestSlot(schedule.normalize({}), Date.now()), null);
});

test('an interval that does not fill a day whole is still that many hours between two backups', () => {
  for (const hours of [5, 48, 168]) {
    const config = schedule.normalize({ frequency: 'interval', time: '03:00', intervalHours: hours });
    const slots = new Set();
    for (let day = 1; day <= 28; day += 1) for (const hour of [0, 6, 12, 18]) slots.add(schedule.latestSlot(config, local(2026, 1, day, hour)));
    const times = [...slots];
    for (let i = 1; i < times.length; i += 1) assert.equal((times[i] - times[i - 1]) % (hours * 3600000), 0, `every ${hours} h`);
    assert.ok(times.length <= Math.ceil((28 * 24) / hours) + 1, `every ${hours} h: ${times.length} backups in 28 days`);
    assert.equal(new Date(schedule.nextSlot(config, times.at(-1))).getTime() - times.at(-1), hours * 3600000);
  }
});

test('retention only ever picks archives this runner wrote, oldest first', () => {
  const created = [
    { name: schedule.archiveName(local(2026, 1, 1)), at: 1 },
    { name: schedule.archiveName(local(2026, 1, 2)), at: 2 },
    { name: schedule.archiveName(local(2026, 1, 3)), at: 3 },
    { name: 'my-own-file.awbackup', at: 0 },
  ];
  assert.deepEqual(
    schedule.retentionVictims(created, 2).map((e) => e.at),
    [1]
  );
  assert.equal(schedule.retentionVictims(created, 0).length, 2, 'at least one archive is always kept');
});

test('a scheduled run writes an archive, records the slot and keeps the newest N', async () => {
  const h = harness({ at: local(2026, 12, 13, 10) });
  const stray = path.join(h.folder, 'AW-Next-auto-2020-01-01_00-00-00.awbackup');
  fs.writeFileSync(stray, 'not ours');
  assert.equal(h.runner.setConfig({ frequency: 'daily', time: '03:00', folder: h.folder, keep: 2 }).ok, true);
  // Saving a schedule does not replay the slot already past.
  assert.equal(await h.runner.tick(), null);

  for (const day of [14, 15, 16]) {
    h.clock.now = local(2026, 12, day, 3, 1);
    const result = await h.runner.tick();
    assert.equal(result.ok, true);
    assert.equal(await h.runner.tick(), null, 'one run per slot');
  }
  const left = fs.readdirSync(h.folder).sort();
  assert.deepEqual(left, ['AW-Next-auto-2020-01-01_00-00-00.awbackup', schedule.archiveName(local(2026, 12, 15, 3, 1)), schedule.archiveName(local(2026, 12, 16, 3, 1))]);
  assert.ok(h.logs.some((line) => line.includes('retention removed 1')));
  assert.equal(h.runner.status().lastSuccess.ok, true);
});

test('a due run waits while a game runs, unless the user turned that off', async () => {
  const h = harness({ at: local(2026, 12, 13, 10), gameRunning: true });
  h.runner.setConfig({ frequency: 'daily', time: '03:00', folder: h.folder });
  h.clock.now = local(2026, 12, 14, 4);
  assert.equal(await h.runner.tick(), null);
  assert.equal(h.runner.status().postponed, true);
  assert.equal(h.calls.length, 0);
  h.game.running = false;
  assert.equal((await h.runner.tick()).ok, true);

  h.game.running = true;
  h.runner.setConfig({ postponeWhilePlaying: false });
  h.clock.now = local(2026, 12, 15, 4);
  assert.equal((await h.runner.tick()).ok, true);
});

test('a failed run is retried twice, then left for the next slot, and never leaves a file', async () => {
  const h = harness({
    at: local(2026, 12, 13, 10),
    exportProfile: async () => {
      throw Object.assign(new Error('disk full'), { code: 'ENOSPC' });
    },
  });
  h.runner.setConfig({ frequency: 'daily', time: '03:00', folder: h.folder });
  h.clock.now = local(2026, 12, 14, 3, 5);
  assert.equal((await h.runner.tick()).error, 'ENOSPC');
  assert.equal(await h.runner.tick(), null, 'waits for the retry delay');
  h.clock.now += 5 * 60000;
  assert.equal((await h.runner.tick()).ok, false);
  h.clock.now += 30 * 60000;
  assert.equal((await h.runner.tick()).ok, false);
  h.clock.now += 24 * 3600000 - 60 * 60000;
  assert.equal(await h.runner.tick(), null, 'gave up on this slot');
  assert.deepEqual(fs.readdirSync(h.folder), []);
  assert.equal(h.runner.status().lastRun.error, 'ENOSPC');
});

test('invalid folders are refused: missing, relative, or inside the profile', async () => {
  const h = harness({ at: local(2026, 12, 13, 10) });
  assert.equal(h.runner.setConfig({ folder: path.join(h.folder, 'missing') }).error, 'folder-missing');
  assert.equal(h.runner.setConfig({ folder: 'relative/dir' }).error, 'folder-missing');
  assert.equal(h.runner.setConfig({ folder: path.join(h.userData) }).error, 'destination-inside-profile');
  assert.equal((await h.runner.runNow()).error, 'folder-missing');
});

test('Back up now runs at once, even while a game runs, and respects the shared lock', async () => {
  let release;
  const h = harness({
    at: local(2026, 12, 13, 10),
    gameRunning: true,
    exportProfile: ({ destination }) =>
      new Promise((resolve) => {
        release = () => {
          fs.writeFileSync(destination, 'x');
          resolve({ files: [], archiveBytes: 1 });
        };
      }),
  });
  h.runner.setConfig({ folder: h.folder });
  const first = h.runner.runNow();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal((await h.runner.runNow()).error, 'busy');
  release();
  assert.equal((await first).ok, true);
});

test('the run history stays out of profile backups; the schedule travels', () => {
  const root = temp();
  fs.mkdirSync(path.join(root, 'cfg'));
  fs.writeFileSync(path.join(root, ...STATE_FILE.split('/')), '{}');
  fs.writeFileSync(path.join(root, 'cfg', 'profileBackupSchedule.json'), '{}');
  const listed = inventory.listProfileFiles(root).map((f) => f.rel);
  assert.ok(listed.includes('cfg/profileBackupSchedule.json'));
  assert.ok(!listed.includes(STATE_FILE));
});

test('an automatic backup follows the undo copies setting', async () => {
  const seen = [];
  const h = harness({
    at: local(2026, 12, 10, 12),
    exportProfile: async ({ destination, includeRestorePoints }) => {
      seen.push(includeRestorePoints);
      fs.writeFileSync(destination, 'archive');
      return { files: [{}], archiveBytes: 7 };
    },
  });
  h.runner.setConfig({ folder: h.folder });
  await h.runner.runNow();
  h.runner.setConfig({ includeRestorePoints: false });
  await h.runner.runNow();
  assert.deepEqual(seen, [true, false]);
});

test('an automatic backup reads the emulator saves only once that is turned on', async () => {
  const seen = [];
  const h = harness({
    at: local(2026, 12, 10, 12),
    saveHosts: () => ['this machine'],
    exportProfile: async ({ destination, saveHosts }) => {
      seen.push(saveHosts);
      fs.writeFileSync(destination, 'archive');
      return { files: [{}], archiveBytes: 7 };
    },
  });
  h.runner.setConfig({ folder: h.folder });
  await h.runner.runNow();
  h.runner.setConfig({ includeEmulatorSaves: true });
  await h.runner.runNow();
  assert.deepEqual(seen, [null, ['this machine']]);
});

test('a backup made while the PC clock was ahead does not stop the schedule until that date', async () => {
  const h = harness({ at: local(2027, 12, 10, 12) });
  assert.equal(h.runner.setConfig({ frequency: 'daily', time: '03:00', folder: h.folder }).ok, true);
  h.clock.now = local(2026, 12, 11, 12);
  assert.equal((await h.runner.tick()).ok, true);
  assert.equal(await h.runner.tick(), null, 'once for the slot, not at every tick');
  h.clock.now = local(2026, 12, 12, 12);
  assert.equal((await h.runner.tick()).ok, true);
});

test('a schedule that cannot be saved says so instead of failing in silence', () => {
  const h = harness({ at: local(2026, 12, 13, 10) });
  h.runner.setConfig({ frequency: 'daily', folder: h.folder });
  const { ok, error, status } = whileDiskFull(() => h.runner.setConfig({ frequency: 'weekly' }));
  assert.deepEqual({ ok, error, frequency: status.config.frequency }, { ok: false, error: 'ENOSPC', frequency: 'daily' });
});
