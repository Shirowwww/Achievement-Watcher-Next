'use strict';

const fs = require('fs');
const path = require('path');
const { readRegistryInteger, readRegistryIntegers, writeRegistryDword } = require('../util/reg');
const playtimeFile = require('../util/playtimeFile.js');
const { writeFileAtomicSync } = require('../util/replaceFile.js');
const { userDataDir } = require('../util/userDataPath.js');
const { PLAYTIME_REGISTRY_ROOT } = require('../util/dataLayout.js');

// Read side of the playtime counters the Watchdog writes in watchdog/playtime/track.js - the two
// must name the same registry key. Counters recorded under the older "Achievement Watcher" and
// "Achievement Watcher 3.0" namespaces are copied here once by migratePlaytimeRegistry().
// Without a registry (Linux) both sides use cfg/playtime.json instead.
const PLAYTIME_KEY = `${PLAYTIME_REGISTRY_ROOT}/`;
const useRegistry = () => process.platform === 'win32';

function readCounters(appID) {
  if (!useRegistry()) {
    const { total, last } = playtimeFile.read(playtimeFile.playtimeFile(userDataDir()), appID);
    return { total, last };
  }
  return readRegistryIntegers('HKCU', PLAYTIME_KEY + appID, ['total', 'last']);
}

// `session` undefined keeps the last session's length as stored; 0 clears it.
async function writeCounters(appID, total, last, session) {
  if (!useRegistry()) {
    playtimeFile.write(playtimeFile.playtimeFile(userDataDir()), appID, { total, last, session });
    return;
  }
  const path = `${PLAYTIME_KEY}${appID}`;
  await writeRegistryDword('HKCU', path, 'total', total);
  await writeRegistryDword('HKCU', path, 'last', last);
  if (session !== undefined) await writeRegistryDword('HKCU', path, 'session', session);
}

module.exports = async (appID) => {
  if (!useRegistry()) {
    const { total, last } = readCounters(appID);
    return { playtime: total, lastplayed: last };
  }
  const current = +readRegistryInteger('HKCU', PLAYTIME_KEY + appID, 'total') || 0;
  const last = +readRegistryInteger('HKCU', PLAYTIME_KEY + appID, 'last') || 0;
  return { playtime: current, lastplayed: last };
};

// One registry pass for library rows that show both total playtime and the last session.
module.exports.readSync = (appID) => {
  try {
    const values = readCounters(appID);
    return { playtime: +values.total || 0, lastplayed: +values.last || 0 };
  } catch {
    return { playtime: 0, lastplayed: 0 };
  }
};

// The counters of a library game. A console's own last played date stands in until one is recorded here.
module.exports.ofGame = (game) => {
  const counters = module.exports.readSync(game.appid);
  const own = Number(game.lastPlayed);
  return counters.lastplayed > 0 || !validLastPlayed(own) ? counters : { ...counters, lastplayed: own };
};

// When the first recorded session began (unix seconds), 0 when unknown. See watchdog/playtime/track.js.
module.exports.firstLaunch = (appID) => {
  try {
    if (!useRegistry()) return playtimeFile.readFirst(playtimeFile.playtimeFile(userDataDir()), appID);
    return +readRegistryInteger('HKCU', PLAYTIME_KEY + appID, 'first') || 0;
  } catch {
    return 0;
  }
};

// How long the last session lasted (seconds), 0 when unknown. Written by watchdog/playtime/track.js.
module.exports.lastSession = (appID) => {
  try {
    if (!useRegistry()) return playtimeFile.readSession(playtimeFile.playtimeFile(userDataDir()), appID);
    return +readRegistryInteger('HKCU', PLAYTIME_KEY + appID, 'session') || 0;
  } catch {
    return 0;
  }
};

/*
  The counters of `from` added to those of `to`: totals summed, the latest date and its session kept,
  the earliest first launch. null when `from` has nothing to give.
*/
function carriedPlaytime(from, to) {
  const count = (value) => Math.max(0, Math.floor(Number(value) || 0));
  if (count(from.total) === 0 && count(from.last) === 0) return null;
  const firsts = [count(from.first), count(to.first)].filter(Boolean);
  const newer = count(from.last) > count(to.last) ? from : to;
  return {
    total: Math.min(count(from.total) + count(to.total), 0xffffffff),
    last: Math.max(count(from.last), count(to.last)),
    first: firsts.length > 0 ? Math.min(...firsts) : 0,
    session: count(newer.session),
  };
}
module.exports.carriedPlaytime = carriedPlaytime;

const countersOf = (appID) => ({ ...readCounters(appID), first: module.exports.firstLaunch(appID), session: module.exports.lastSession(appID) });

// The moves already made, by source appid: { to, state: 'pending' | 'applied', target: counters }.
const CARRIED_RELATIVE = ['cfg', 'playtimeCarried.json'];
const carriedFile = () => path.join(userDataDir(), ...CARRIED_RELATIVE);
const CLEARED = { total: 0, last: 0, first: 0, session: 0 };

// ENOENT is no move yet; anything else is thrown, so an unreadable note never lets a move run twice.
function readCarried(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (err) {
    if (err && err.code === 'ENOENT') return {};
    throw err;
  }
}

function noteCarried(file, from, entry) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomicSync(file, JSON.stringify({ ...readCarried(file), [from]: entry }, null, 2));
}

async function writeAll(appID, { total, last, first, session }) {
  if (!useRegistry()) {
    playtimeFile.write(playtimeFile.playtimeFile(userDataDir()), appID, { total, last, first, session });
    return;
  }
  await writeCounters(appID, total, last, session);
  await writeRegistryDword('HKCU', `${PLAYTIME_KEY}${appID}`, 'first', first);
}

/*
  Moves the playtime of one appid onto another, for a game that changed card, exactly once. The sum
  is noted before it is written and marked applied after, so a later call never adds it again: it
  only finishes a target write or a source clear that failed. Time written to the source after the
  move (a session still running then) is cleared, never added twice. Whether the target was written.
*/
module.exports.carryOver = async (fromAppID, toAppID) => {
  const from = String(fromAppID);
  const to = String(toAppID);
  if (from === to) return false;
  const file = carriedFile();
  const noted = readCarried(file)[from];
  let entry = noted && noted.to === to && noted.target ? noted : null;
  let wrote = false;
  if (!entry) {
    const target = carriedPlaytime(countersOf(from), countersOf(to));
    if (!target) return false;
    entry = { to, state: 'pending', target };
    noteCarried(file, from, entry);
  }
  if (entry.state !== 'applied') {
    // Counters only grow: a target already at the sum took the write before a failure.
    if (countersOf(to).total < entry.target.total) {
      await writeAll(to, entry.target);
      wrote = true;
    }
    entry = { ...entry, state: 'applied' };
    noteCarried(file, from, entry);
  }
  const left = countersOf(from);
  if (left.total > 0 || left.last > 0) await writeAll(from, CLEARED);
  return wrote;
};

module.exports.reset = async (appID) => {
  await writeCounters(appID, 0, 0, 0);
};

// A total typed by the user; the last session date and length are kept, unless the session would
// then be longer than the whole playtime.
module.exports.setTotal = async (appID, seconds) => {
  const { last } = readCounters(appID);
  const total = Math.min(Math.max(0, Math.floor(Number(seconds) || 0)), 0xffffffff); // a DWORD
  await writeCounters(appID, total, +last || 0, module.exports.lastSession(appID) > total ? 0 : undefined);
};

/*
  A last played date typed by the user (unix seconds); the total is left alone. Refused when it is
  not a whole positive number, is ahead of this clock (a minute of slack) or does not fit a DWORD.
*/
const LAST_PLAYED_SLACK_SECONDS = 60;
function validLastPlayed(seconds, nowSeconds = Math.floor(Date.now() / 1000)) {
  return Number.isSafeInteger(seconds) && seconds > 0 && seconds <= Math.min(nowSeconds + LAST_PLAYED_SLACK_SECONDS, 0xffffffff);
}
module.exports.validLastPlayed = validLastPlayed;

module.exports.setLastPlayed = async (appID, seconds) => {
  if (!validLastPlayed(seconds)) throw new RangeError(`invalid last played date: ${seconds}`);
  if (!useRegistry()) {
    playtimeFile.setLast(playtimeFile.playtimeFile(userDataDir()), appID, seconds);
    return;
  }
  await writeRegistryDword('HKCU', `${PLAYTIME_KEY}${appID}`, 'last', seconds);
};

// Neither Steam nor the local counter is authoritative (Steam sees other machines, AW sees
// non-Steam play), so each field keeps its larger value; null means nothing to write.
function mergeSteamPlaytime(local, steam) {
  const steamSeconds = Number(steam && steam.seconds) || 0;
  const steamLast = Number(steam && steam.lastPlayed) || 0;
  if (steamSeconds <= 0 && steamLast <= 0) return null;

  const localSeconds = Number(local && local.playtime) || 0;
  const localLast = Number(local && local.lastplayed) || 0;
  const total = Math.max(localSeconds, steamSeconds);
  const last = Math.max(localLast, steamLast);
  return total === localSeconds && last === localLast ? null : { total, last };
}
module.exports.mergeSteamPlaytime = mergeSteamPlaytime;

// Copies Steam playtime into the local counter when it advances it; returns whether a write happened.
module.exports.seedFromSteam = async (appID, steam) => {
  const merged = mergeSteamPlaytime(module.exports.readSync(appID), steam);
  if (!merged) return false;
  await writeCounters(appID, merged.total, merged.last);
  return true;
};
