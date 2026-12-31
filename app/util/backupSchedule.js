'use strict';

/*
  When the automatic profile backup is due. Daily and weekly slots follow the local wall clock;
  "every N hours" counts elapsed time from the chosen time of day, so a clock change never adds or
  drops a run. Pure: the runner (autoProfileBackup.js) owns files and timers.
*/

const FREQUENCIES = Object.freeze(['off', 'daily', 'weekly', 'interval']);
const DEFAULTS = Object.freeze({ frequency: 'off', time: '03:00', weekday: 1, intervalHours: 24, folder: '', keep: 7, postponeWhilePlaying: true, includeRestorePoints: true, includeEmulatorSaves: false });
const MAX_INTERVAL_HOURS = 168;
const MAX_KEEP = 365;
const HOUR_MS = 3600000;
// A weekly slot is at most seven days back; one more covers a day that a clock change shortened.
const SEARCH_DAYS = 8;
// Where the hours are counted from when they do not fill a day whole: counted from today, "every
// 48 hours" would have a slot each day.
const FIXED_DAY = new Date(2000, 0, 1);

function wholeNumber(value, fallback, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(1, Math.round(n)));
}

function normalize(raw) {
  const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const weekday = Number(value.weekday);
  return {
    frequency: FREQUENCIES.includes(value.frequency) ? value.frequency : DEFAULTS.frequency,
    time: /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.time) ? value.time : DEFAULTS.time,
    weekday: Number.isInteger(weekday) && weekday >= 0 && weekday <= 6 ? weekday : DEFAULTS.weekday,
    intervalHours: wholeNumber(value.intervalHours, DEFAULTS.intervalHours, MAX_INTERVAL_HOURS),
    folder: typeof value.folder === 'string' ? value.folder.trim() : '',
    keep: wholeNumber(value.keep, DEFAULTS.keep, MAX_KEEP),
    postponeWhilePlaying: value.postponeWhilePlaying !== false,
    includeRestorePoints: value.includeRestorePoints !== false,
    // Off until asked for: a game's own saves can weigh gigabytes, times the backups kept.
    includeEmulatorSaves: value.includeEmulatorSaves === true,
  };
}

// What changes the slots: a different schedule starts from its next slot, not from a past one.
function scheduleKey(config) {
  return JSON.stringify([config.frequency, config.time, config.weekday, config.intervalHours]);
}

function clockOf(config) {
  const [hour, minute] = config.time.split(':').map(Number);
  return { hour, minute };
}

function dayAt(base, offsetDays, { hour, minute }) {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + offsetDays, hour, minute).getTime();
}

function intervalSlot(config, at, forward) {
  const step = config.intervalHours * HOUR_MS;
  const anchor = dayAt(24 % config.intervalHours === 0 ? new Date(at) : FIXED_DAY, 0, clockOf(config));
  const index = Math.floor((at - anchor) / step);
  return anchor + (forward ? index + 1 : index) * step;
}

// The latest slot at or before `at` (forward = false), or the first one after it; null when off.
function slot(config, at, forward) {
  if (config.frequency === 'off' || !Number.isFinite(at)) return null;
  if (config.frequency === 'interval') return intervalSlot(config, at, forward);
  const clock = clockOf(config);
  const base = new Date(at);
  for (let day = 0; day <= SEARCH_DAYS; day += 1) {
    const time = dayAt(base, forward ? day : -day, clock);
    const inRange = forward ? time > at : time <= at;
    if (inRange && (config.frequency === 'daily' || new Date(time).getDay() === config.weekday)) return time;
  }
  return null;
}

const latestSlot = (config, at) => slot(config, at, false);
const nextSlot = (config, at) => slot(config, at, true);

const pad = (n, width = 2) => String(n).padStart(width, '0');
const ARCHIVE_PREFIX = 'AW-Next-auto-';
const ARCHIVE_NAME = /^AW-Next-auto-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}(?:-\d+)?\.awbackup$/;

// Local time in the name, so the folder sorts and reads by date.
function archiveName(at, suffix = 0) {
  const d = new Date(at);
  const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
  return `${ARCHIVE_PREFIX}${stamp}${suffix ? `-${suffix}` : ''}.awbackup`;
}

/*
  The archives to delete: only files this installation wrote (`created`), named as it names them,
  beyond the newest `keep`. A file the user put in the folder is never a candidate.
*/
function retentionVictims(created, keep) {
  const own = (Array.isArray(created) ? created : []).filter((entry) => entry && ARCHIVE_NAME.test(entry.name));
  const newestFirst = [...own].sort((a, b) => (b.at || 0) - (a.at || 0) || String(b.name).localeCompare(String(a.name)));
  return newestFirst.slice(Math.max(1, keep));
}

module.exports = {
  FREQUENCIES,
  DEFAULTS,
  MAX_INTERVAL_HOURS,
  MAX_KEEP,
  ARCHIVE_NAME,
  normalize,
  scheduleKey,
  latestSlot,
  nextSlot,
  archiveName,
  retentionVictims,
};
