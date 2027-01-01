'use strict';

/*
  Launches and days played, for TrophyNX's "launches" and day rules (days_played, streak_days...),
  which a console reads from its system play log. No emulator keeps such a log, so AW keeps one from
  what each emulator does record: Ryujinx writes a game's last_played_utc when it starts and again,
  with its play time, when it stops; the yuzu family adds a game's seconds every 30 s while it runs,
  so seconds that grow after a break are a new session. Counts start when AW first reads an
  emulator's folder: nothing played before is guessed, and sessions missed while AW was off count
  as one. Kept in playlog.json beside unlocks.json, for the whole PC like the play time.
*/

const path = require('path');
const saves = require('./switchEmuSaves.js');
const rules = require('./switchEmuRules.js');

const DAY_MS = 24 * 60 * 60 * 1000;
// The yuzu family writes every 30 s while a game runs: a longer pause between two writes is a new session.
const MIN_BREAK_SECONDS = 90;
// Ryujinx's stop time minus the play time it adds is its start time, to a rounding.
const START_SLACK_MS = 5000;
// A session over more days than this is a clock change or a missed stop: only its last day counts.
const MAX_SESSION_DAYS = 2;
const MAX_DAYS = 5000;
const MAX_TITLES = 2000;

const storeFile = () => path.join(path.dirname(rules.storeFile()), 'playlog.json');
// The root of a play time AW counts itself: one per card, so what was played before its list was first read counts no launch.
const ownRoot = (id) => `aw\n${id}`;
const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// The local calendar day of a time, as days since 1970-01-01 (TrophyNX's dayFromPosix).
function localDay(ms) {
  const date = new Date(ms);
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
}

function sessionDays(startMs, endMs) {
  if (!Number.isFinite(endMs)) return [];
  const last = localDay(endMs);
  const first = Number.isFinite(startMs) && startMs <= endMs ? localDay(startMs) : last;
  if (last - first > MAX_SESSION_DAYS) return [last];
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

/**
 * What one new reading of Ryujinx's metadata adds: a launch when the start was written, the days
 * the session covered once its stop is.
 * @param {{ lastPlayed: number, seconds: number } | undefined} prev the last reading kept, none for a game new to AW
 * @param {{ lastPlayed: number, seconds: number }} cur
 * @param {number} seenAt when AW first read this emulator (ms)
 */
function ryujinxStep(prev, cur, seenAt) {
  const none = { launches: 0, days: [] };
  if (!cur || !Number.isFinite(cur.lastPlayed)) return none;
  if (!prev) return cur.lastPlayed > seenAt ? { launches: 1, days: [localDay(cur.lastPlayed)] } : none;
  if (Number.isFinite(prev.lastPlayed) && cur.lastPlayed <= prev.lastPlayed) return none;
  const played = cur.seconds - prev.seconds;
  if (!(played > 0)) return { launches: 1, days: [localDay(cur.lastPlayed)] };
  const start = cur.lastPlayed - played * 1000;
  const startSeen = Number.isFinite(prev.lastPlayed) && Math.abs(start - prev.lastPlayed) <= START_SLACK_MS;
  return { launches: startSeen ? 0 : 1, days: sessionDays(start, cur.lastPlayed) };
}

/**
 * What one new reading of a yuzu-family play time adds: a launch when the seconds grew after a
 * break, and the days the time played covers.
 * @param {{ seconds: number, at: number } | undefined} prev
 * @param {{ seconds: number, at: number }} cur at: when the file was written (ms)
 * @param {number} seenAt
 */
function yuzuStep(prev, cur, seenAt) {
  const before = prev || { seconds: 0, at: seenAt };
  const played = cur.seconds - before.seconds;
  if (!(played > 0)) return { launches: 0, days: [] };
  const idle = (cur.at - before.at) / 1000 - played;
  return { launches: idle > MIN_BREAK_SECONDS ? 1 : 0, days: sessionDays(cur.at - played * 1000, cur.at) };
}

// This game's reading in one emulator, or null when it has none there.
function readingOf(emulator, titleId, table) {
  if (emulator.family === 'ryujinx') {
    const meta = saves.ryujinxMetadata(emulator.dir, titleId);
    return meta && Number.isFinite(meta.lastPlayed) ? { lastPlayed: meta.lastPlayed, seconds: meta.seconds } : null;
  }
  const seconds = table.seconds.get(titleId);
  return seconds > 0 ? { seconds, at: table.at } : null;
}

// Every game an emulator has a reading of, the first time AW reads it: what was played before stays out.
function firstReadings(emulator, table) {
  const titles = emulator.family === 'ryujinx' ? saves.ryujinxTitles(emulator.dir) : [...table.seconds.keys()];
  const out = {};
  for (const titleId of titles.slice(0, MAX_TITLES)) {
    const reading = readingOf(emulator, titleId, table);
    if (reading) out[titleId] = reading;
  }
  return out;
}

function addTo(game, step) {
  const days = [...new Set([...game.days, ...step.days])].sort((a, b) => a - b).slice(-MAX_DAYS);
  return { ...game, launches: game.launches + step.launches, days };
}

function gameOf(store, titleId, now) {
  const game = isPlainObject(store.games) && isPlainObject(store.games[titleId]) ? store.games[titleId] : {};
  return {
    since: Number.isSafeInteger(game.since) ? game.since : Math.floor(now / 1000),
    launches: Number.isSafeInteger(game.launches) && game.launches > 0 ? game.launches : 0,
    days: Array.isArray(game.days) ? game.days.filter(Number.isSafeInteger) : [],
    ...(game.cleared === true ? { cleared: true } : {}),
  };
}

/**
 * Reads what the emulators recorded of one game since the last look and adds its new launches and
 * days to the log. The app and the Watchdog both call it; the file is read again right before it
 * is replaced, and a reading already taken adds nothing.
 * @param {string} titleId
 * @param {{ family: string, dir?: string, key?: string, table?: { seconds: Map<string, number>, at: number } }[]} emulators
 *   `key` and `table` stand for the folder of a play time AW counts itself (switchPorts.js)
 * @param {number} [now] ms
 * @returns {boolean} whether the game gained a launch or a day
 */
function observe(titleId, emulators, now = Date.now()) {
  const id = String(titleId).toUpperCase();
  const store = rules.readJsonStore(storeFile());
  if (!store) return false;
  const roots = isPlainObject(store.roots) ? { ...store.roots } : {};
  let game = gameOf(store, id, now);
  const counted = { launches: game.launches, days: game.days.length };
  for (const emulator of emulators) {
    const key = emulator.key || `${emulator.family}\n${saves.realKey(emulator.dir)}`;
    const table = emulator.table || (emulator.family === 'ryujinx' ? null : saves.yuzuPlaytimeTable(emulator.dir));
    const root = isPlainObject(roots[key]) ? roots[key] : null;
    if (!root) {
      roots[key] = { seenAt: now, titles: firstReadings(emulator, table) };
      continue;
    }
    const cur = readingOf(emulator, id, table);
    if (!cur) continue;
    const prev = isPlainObject(root.titles) ? root.titles[id] : undefined;
    const step = emulator.family === 'ryujinx' ? ryujinxStep(prev, cur, root.seenAt) : yuzuStep(prev, cur, root.seenAt);
    game = addTo(game, step);
    // Eden rewrites every game's line while another one runs: a reading that did not move keeps its time.
    if (!prev || cur.seconds !== prev.seconds || cur.lastPlayed !== prev.lastPlayed) roots[key] = { ...root, titles: { ...root.titles, [id]: cur } };
  }
  const next = { ...store, roots, games: { ...(isPlainObject(store.games) ? store.games : {}), [id]: game } };
  if (JSON.stringify(next) !== JSON.stringify(store)) rules.writeJsonStore(storeFile(), next);
  return game.launches !== counted.launches || game.days.length !== counted.days;
}

// Gives the launches and days counted under one id to another that has none yet and was never cleared.
function copyGame(fromId, toId, now = Date.now()) {
  const [from, to] = [fromId, toId].map((id) => String(id).toUpperCase());
  const store = rules.readJsonStore(storeFile());
  if (!store || !isPlainObject(store.games) || !isPlainObject(store.games[from])) return;
  const own = gameOf(store, to, now);
  if (own.launches > 0 || own.days.length > 0 || own.cleared) return;
  rules.writeJsonStore(storeFile(), { ...store, games: { ...store.games, [to]: store.games[from] } });
}

// Starts the launches and days of these games over. A port's reading goes with them: AW counts its
// play time itself, and that may start over too.
function clearGames(ids, now = Date.now()) {
  const store = rules.readJsonStore(storeFile());
  if (!store) throw new Error(`${storeFile()} cannot be read`);
  const games = isPlainObject(store.games) ? { ...store.games } : {};
  const roots = isPlainObject(store.roots) ? { ...store.roots } : {};
  const counted = ids.map((id) => String(id).toUpperCase()).filter((id) => isPlainObject(games[id]));
  if (counted.length === 0) return;
  for (const id of counted) {
    games[id] = { since: Math.floor(now / 1000), launches: 0, days: [], cleared: true };
    delete roots[ownRoot(id)];
  }
  rules.writeJsonStore(storeFile(), { ...store, roots, games });
}

// TrophyNX's dayStats: distinct days, longest run, longest break, weekend days, weekdays, span.
function dayStats(days) {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  const weekday = (day) => (((day + 4) % 7) + 7) % 7;
  const weekdays = new Set(sorted.map(weekday));
  const stats = { days: sorted.length, longestStreak: 0, longestGap: 0, weekendDays: 0, weekdaysCovered: weekdays.size, spanDays: 0 };
  stats.weekendDays = sorted.filter((day) => weekday(day) === 0 || weekday(day) === 6).length;
  if (sorted.length > 0) stats.spanDays = sorted[sorted.length - 1] - sorted[0];
  let run = 0;
  sorted.forEach((day, i) => {
    if (i > 0 && day === sorted[i - 1] + 1) run += 1;
    else {
      if (i > 0) stats.longestGap = Math.max(stats.longestGap, day - sorted[i - 1] - 1);
      run = 1;
    }
    stats.longestStreak = Math.max(stats.longestStreak, run);
  });
  return stats;
}

/**
 * One game's launches and day statistics, the values TrophyNX's launch and day rules read.
 * @param {string} titleId
 */
function statsOf(titleId) {
  const store = rules.readJsonStore(storeFile()) || {};
  const game = gameOf(store, String(titleId).toUpperCase(), Date.now());
  return { launches: game.launches, ...dayStats(game.days), since: game.since };
}

module.exports = { observe, statsOf, copyGame, clearGames, ownRoot, dayStats, ryujinxStep, yuzuStep, sessionDays, localDay, storeFile };
