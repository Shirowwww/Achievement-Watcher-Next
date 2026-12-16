'use strict';

const { readRegistryInteger, readRegistryIntegers, writeRegistryDword } = require('../util/reg');
const playtimeFile = require('../util/playtimeFile.js');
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

/*
  Moves the playtime of one appid onto another, for a game that changed card. The source is cleared
  only once the target holds the sum, so a second call finds nothing left to add. Whether it moved.
*/
module.exports.carryOver = async (fromAppID, toAppID) => {
  if (String(fromAppID) === String(toAppID)) return false;
  const carried = carriedPlaytime(countersOf(fromAppID), countersOf(toAppID));
  if (!carried) return false;
  if (!useRegistry()) {
    const file = playtimeFile.playtimeFile(userDataDir());
    playtimeFile.write(file, toAppID, carried);
    playtimeFile.write(file, fromAppID, { total: 0, last: 0, first: 0, session: 0 });
    return true;
  }
  await writeCounters(toAppID, carried.total, carried.last, carried.session);
  if (carried.first) await writeRegistryDword('HKCU', `${PLAYTIME_KEY}${toAppID}`, 'first', carried.first);
  await writeCounters(fromAppID, 0, 0, 0);
  await writeRegistryDword('HKCU', `${PLAYTIME_KEY}${fromAppID}`, 'first', 0);
  return true;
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
