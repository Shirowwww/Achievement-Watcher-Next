'use strict';

/*
  Scheduled profile backups, run by the resident main process. The schedule (cfg/profileBackupSchedule.json)
  travels with a profile backup; the run history (cfg/profileBackupState.json) belongs to this machine.
  Each run writes through exportProfile, which writes a sibling .partial file and renames it in, so
  a failed run leaves nothing half-written. Retention deletes only archives this runner wrote.
*/

const fs = require('fs');
const path = require('path');
const schedule = require('./backupSchedule.js');
const { writeFileAtomicSync } = require('./replaceFile.js');
const { youngerThan } = require('./cacheFreshness.js');

const SCHEDULE_FILE = 'cfg/profileBackupSchedule.json';
const STATE_FILE = 'cfg/profileBackupState.json';
const RETRY_DELAYS_MS = [5 * 60000, 30 * 60000];
const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;
const MAX_CREATED = 2000;

function readJson(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomicSync(file, JSON.stringify(value, null, 2));
}

function normalizeState(raw, at) {
  const created = (Array.isArray(raw.created) ? raw.created : []).filter(
    (entry) => entry && typeof entry.folder === 'string' && typeof entry.name === 'string' && schedule.ARCHIVE_NAME.test(entry.name)
  );
  const lastRun = raw.lastRun && typeof raw.lastRun === 'object' ? raw.lastRun : null;
  const doneSlot = Number(raw.doneSlot) || 0;
  return {
    // A slot in the future was done while the PC's clock was ahead: the real ones are still owed.
    doneSlot: youngerThan(at - doneSlot, Infinity) ? doneSlot : 0,
    failedSlot: Number(raw.failedSlot) || 0,
    attempts: Number(raw.attempts) || 0,
    retryAt: Number(raw.retryAt) || 0,
    lastRun,
    lastSuccess: raw.lastSuccess && typeof raw.lastSuccess === 'object' ? raw.lastSuccess : null,
    created: created.slice(-MAX_CREATED),
  };
}

const isInside = (parent, child) => {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

/*
  deps: { userDataDir, exportProfile, isGameRunning, lock: { acquire(): boolean, release() },
  now, log, appVersion, home, onProgress, onChange, saveHosts(): the hosts whose emulator saves are read }.
*/
function createAutoProfileBackup(deps) {
  const { userDataDir, exportProfile, isGameRunning = () => false, lock, now = Date.now, log = () => {} } = deps;
  const scheduleFile = path.join(userDataDir, ...SCHEDULE_FILE.split('/'));
  const stateFile = path.join(userDataDir, ...STATE_FILE.split('/'));
  let running = false;
  let postponed = false;
  let timer = null;

  const config = () => schedule.normalize(readJson(scheduleFile));
  const state = () => normalizeState(readJson(stateFile), now());
  const saveState = (next) => writeJson(stateFile, next);
  const changed = () => {
    if (typeof deps.onChange === 'function') deps.onChange();
  };

  function validFolder(folder) {
    if (!folder || !path.isAbsolute(folder)) return 'folder-missing';
    if (isInside(userDataDir, folder)) return 'destination-inside-profile';
    try {
      if (!fs.statSync(folder).isDirectory()) return 'folder-missing';
    } catch {
      return 'folder-missing';
    }
    return '';
  }

  function status() {
    const cfg = config();
    const st = state();
    const at = now();
    const due = schedule.latestSlot(cfg, at);
    const pending = due !== null && due > st.doneSlot && !(st.failedSlot === due && st.attempts >= MAX_ATTEMPTS);
    let nextRun = null;
    if (cfg.frequency !== 'off') nextRun = pending ? Math.max(at, st.failedSlot === due ? st.retryAt : at) : schedule.nextSlot(cfg, at);
    return { config: cfg, running, postponed: pending && postponed, lastRun: st.lastRun, lastSuccess: st.lastSuccess, nextRun };
  }

  // Saves the schedule. A changed schedule is not owed its past slot: it waits for the next one.
  function setConfig(raw) {
    const before = config();
    const next = schedule.normalize({ ...before, ...(raw && typeof raw === 'object' ? raw : {}) });
    if (next.folder && next.folder !== before.folder) {
      const problem = validFolder(next.folder);
      if (problem) return { ok: false, error: problem, status: status() };
    }
    try {
      writeJson(scheduleFile, next);
    } catch (err) {
      log(`[auto-backup] the schedule could not be saved: ${err.message || err}`);
      return { ok: false, error: err.code || String(err.message || err), status: status() };
    }
    if (schedule.scheduleKey(next) !== schedule.scheduleKey(before) || next.folder !== before.folder) {
      saveState({ ...state(), doneSlot: schedule.latestSlot(next, now()) || 0, failedSlot: 0, attempts: 0, retryAt: 0 });
    }
    log(`[auto-backup] schedule set: ${next.frequency}${next.frequency === 'off' ? '' : ` at ${next.time}, keep ${next.keep}`}`);
    return { ok: true, status: status() };
  }

  async function retain(folder, keep) {
    const st = state();
    const inFolder = st.created.filter((entry) => entry.folder === folder);
    const victims = schedule.retentionVictims(inFolder, keep);
    if (victims.length === 0) return;
    const gone = new Set();
    for (const entry of victims) {
      try {
        const file = path.join(folder, entry.name);
        const stat = fs.lstatSync(file);
        if (stat.isFile()) fs.unlinkSync(file);
        gone.add(entry);
      } catch (err) {
        if (err && err.code === 'ENOENT') gone.add(entry);
        else log(`[auto-backup] could not delete ${entry.name}: ${err.message || err}`);
      }
    }
    const fresh = state();
    saveState({ ...fresh, created: fresh.created.filter((entry) => !victims.some((v) => gone.has(v) && v.folder === entry.folder && v.name === entry.name)) });
    log(`[auto-backup] retention removed ${gone.size} old archive(s), keeping ${keep}`);
  }

  function freeName(folder, at) {
    for (let suffix = 0; ; suffix += 1) {
      const name = schedule.archiveName(at, suffix);
      if (!fs.existsSync(path.join(folder, name))) return name;
    }
  }

  async function run({ slot = null, manual = false } = {}) {
    const cfg = config();
    const problem = validFolder(cfg.folder);
    if (problem) {
      const failure = { ok: false, error: problem };
      recordFailure(slot, manual, failure);
      return failure;
    }
    if (!lock.acquire()) return { ok: false, error: 'busy' };
    running = true;
    postponed = false;
    changed();
    const startedAt = now();
    try {
      const name = freeName(cfg.folder, startedAt);
      const destination = path.join(cfg.folder, name);
      log(`[auto-backup] ${manual ? 'manual' : 'scheduled'} run started -> ${destination}`);
      const result = await exportProfile({
        userDataDir,
        destination,
        appVersion: deps.appVersion || '',
        home: deps.home || '',
        onProgress: deps.onProgress || null,
        includeRestorePoints: cfg.includeRestorePoints,
        saveHosts: cfg.includeEmulatorSaves && deps.saveHosts ? deps.saveHosts() : null,
      });
      const st = state();
      const finishedAt = now();
      const lastRun = { at: finishedAt, ok: true, path: destination };
      saveState({
        ...st,
        doneSlot: Math.max(st.doneSlot, slot || schedule.latestSlot(cfg, startedAt) || 0),
        failedSlot: 0,
        attempts: 0,
        retryAt: 0,
        lastRun,
        lastSuccess: lastRun,
        created: [...st.created, { folder: cfg.folder, name, at: finishedAt }].slice(-MAX_CREATED),
      });
      log(`[auto-backup] run finished: ${result.files.length} file(s), ${result.archiveBytes} bytes${result.savesSkipped ? `, ${result.savesSkipped} emulator save(s) left out` : ''}`);
      await retain(cfg.folder, cfg.keep);
      return { ok: true, path: destination, count: result.files.length, bytes: result.archiveBytes, savesSkipped: result.savesSkipped || 0 };
    } catch (err) {
      const failure = { ok: false, error: (err && err.code) || 'failed', message: err && err.message ? err.message : String(err) };
      recordFailure(slot, manual, failure);
      return failure;
    } finally {
      running = false;
      lock.release();
      changed();
    }
  }

  // A scheduled slot is tried three times, then left for the next one; a manual run only reports.
  function recordFailure(slot, manual, failure) {
    const st = state();
    const lastRun = { at: now(), ok: false, error: failure.error };
    if (manual || slot === null) {
      saveState({ ...st, lastRun });
    } else {
      const attempts = st.failedSlot === slot ? st.attempts + 1 : 1;
      const delay = RETRY_DELAYS_MS[attempts - 1];
      saveState({ ...st, lastRun, failedSlot: slot, attempts, retryAt: delay ? now() + delay : 0 });
    }
    log(`[auto-backup] run failed: ${failure.error}${failure.message ? ` (${failure.message})` : ''}`);
    changed();
  }

  async function tick() {
    if (running) return { ok: false, error: 'busy' };
    const cfg = config();
    const at = now();
    const due = schedule.latestSlot(cfg, at);
    const st = state();
    if (due === null || due <= st.doneSlot) return null;
    if (st.failedSlot === due && (st.attempts >= MAX_ATTEMPTS || at < st.retryAt)) return null;
    if (cfg.postponeWhilePlaying && isGameRunning()) {
      if (!postponed) {
        postponed = true;
        log('[auto-backup] due, waiting for the running game to close');
        changed();
      }
      return null;
    }
    return run({ slot: due });
  }

  return {
    status,
    setConfig,
    runNow: () => run({ manual: true }),
    tick,
    start({ everyMs = 60000, firstAfterMs = 120000 } = {}) {
      if (timer) return;
      const safeTick = () => tick().catch((err) => log(`[auto-backup] tick failed: ${err.message || err}`));
      timer = setInterval(safeTick, everyMs);
      if (typeof timer.unref === 'function') timer.unref();
      const first = setTimeout(safeTick, firstAfterMs);
      if (typeof first.unref === 'function') first.unref();
    },
    stop() {
      clearInterval(timer);
      timer = null;
    },
  };
}

module.exports = { createAutoProfileBackup, SCHEDULE_FILE, STATE_FILE, MAX_ATTEMPTS };
