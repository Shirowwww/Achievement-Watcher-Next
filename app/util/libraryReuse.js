'use strict';

/*
  Should the stored library be served in place of a full scan?

  A scan costs seconds per launch - a discovery walk over every library folder, then one metadata and
  unlock load per game - and almost every launch rebuilds a list identical to the one already on
  disk. This decides when that work can be traded for the few hundred stat() calls behind
  util/scanFingerprint.js.

  Deliberately answers with a sentence rather than a boolean: a library that rescans every launch
  should say which condition is refusing it, in the log, without a debugger.
*/

// The fingerprint sees folders and unlock files, never a database or the cloud, so Xbox, Ubisoft
// Connect and progress made on another PC are invisible to it. Past this the library is rebuilt
// whether or not anything moved locally.
const REUSE_TTL_MS = 6 * 60 * 60 * 1000;

// How long a confirmed-miss provisional entry is still allowed to force a full rescan. Short enough
// that a fresh failure still gets its retry within the hour, long enough that it is not just noise
// from the scan that only just found it.
const PROVISIONAL_GRACE_MS = 30 * 60 * 1000;

/*
  entry    - what librarySnapshot.readEntry() returned, or null.
  options  - the onStart() options; a recheck or a cache clear is the user asking for a real scan.
  context  - { now, appVersion, inputsUnchanged } - injected so the decision stays testable and the
             expensive filesystem sweep runs last, only once everything cheaper has passed. The
             sweep may answer asynchronously: the window asks the scan host, which owns the disk.
*/
async function refuseReason(entry, options = {}, context = {}) {
  if (!entry || !Array.isArray(entry.games) || entry.games.length === 0) return 'nothing stored yet';
  if (options && options.forceAchievementRecheck === true) return 'a recheck was requested';
  if (options && options.preserveExistingOnFailure === true) return 'the caches were just cleared';
  if (!entry.fingerprint) return 'stored without a fingerprint';
  const version = String(context.appVersion || '');
  if (!version) return 'the running version could not be read';
  if (entry.appVersion !== version) return `stored by version ${entry.appVersion || 'unknown'}`;
  const age = Number(context.now || Date.now()) - Number(entry.savedAt || 0);
  if (!Number.isFinite(age) || age < 0) return 'the stored library is dated in the future';
  if (age > REUSE_TTL_MS) return `the last scan is ${(age / 3600000).toFixed(1)}h old`;
  // Such a game is loaded again on its own (gamesToReload); only one that carries nothing to load
  // it from still costs a full scan.
  if (entry.games.some((game) => owesRetry(game, context.now) && !game.retry)) return 'the last scan left entries undescribed';
  if (entry.games.some(isListedEmulator)) return 'a console emulator was listed as a game';
  if (typeof context.inputsUnchanged !== 'function' || !(await context.inputsUnchanged(entry.fingerprint)))
    return 'a game folder or unlock file changed';
  return '';
}

// An unnamed install called after a console emulator, stored before the scan learned to skip it.
function isListedEmulator(game) {
  if (!game || !(game.unconfigured || game.source === 'Unconfigured')) return false;
  const { consoleEmulatorFor } = require('./manualGameDetect.js');
  return !!consoleEmulatorFor(game.name);
}

/*
  A provisional entry is a game whose description never arrived - a network failure, not a fact
  about the disk, so it is retried. But one steam.js has positively confirmed has no Steam data
  (provisionalDefinitive, from the negative cache) will not resolve until that cache entry expires
  days from now: past the grace period it is left alone.
*/
function owesRetry(game, now = Date.now()) {
  if (!game || !game.provisional) return false;
  if (!game.provisionalDefinitive) return true;
  const provisionalAge = Number(now || Date.now()) - Number(game.provisionalAt || 0);
  return !(Number.isFinite(provisionalAge) && provisionalAge >= PROVISIONAL_GRACE_MS);
}

/*
  The games of a reused library to load again, each from the discovery record it carries (#157): the
  undescribed ones, and those whose source could not fetch their pictures (`artPending`, #242). The
  sources keep their own host cooldowns and 404 markers, so a host still down costs little.
*/
function gamesToReload(entry, now = Date.now()) {
  if (!entry || !Array.isArray(entry.games)) return [];
  return entry.games.filter((game) => game && game.retry && (owesRetry(game, now) || game.artPending === true));
}

/*
  Whether a stored library of the running version is about to be refused for its age alone. The tray
  rebuilds it then, so a window opened after a long idle reuses it instead of scanning everything in
  front of the user (#244). `leadMs` is how long until the caller looks again.
*/
function expiresWithin(entry, { now = Date.now(), appVersion = '', leadMs = 0 } = {}) {
  if (!entry || !Array.isArray(entry.games) || entry.games.length === 0 || !entry.fingerprint) return false;
  if (!appVersion || entry.appVersion !== appVersion) return false;
  const age = Number(now) - Number(entry.savedAt || 0);
  return Number.isFinite(age) && age > REUSE_TTL_MS - Math.max(0, Number(leadMs) || 0);
}

// A described game whose pictures are still owed keeps what it was discovered from, so a reused
// library can load it again without a scan; any other game is left as it came.
function withArtRetry(game, discoveryRecord) {
  if (!game || game.artPending !== true || game.retry || !discoveryRecord) return game;
  return { ...game, retry: discoveryRecord };
}

module.exports = { REUSE_TTL_MS, PROVISIONAL_GRACE_MS, refuseReason, gamesToReload, expiresWithin, withArtRetry };
