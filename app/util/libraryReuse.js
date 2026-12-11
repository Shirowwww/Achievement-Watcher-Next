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
// Connect and progress made on another PC are invisible to it. Its age is no reason to rescan at an
// opening: the refresh pass (util/refreshPass.js) rebuilds the library on its own six hours.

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
  // Such a game is loaded again on its own (gamesToReload); only one that carries nothing to load
  // it from still costs a full scan.
  if (entry.games.some((game) => owesRetry(game, context.now) && !game.retry)) return 'the last scan left entries undescribed';
  if (entry.games.some(isListedEmulator)) return 'a console emulator was listed as a game';
  if (restoredSince(entry.fingerprint, context.removedNow)) return 'a removed game was restored';
  if (typeof context.inputsUnchanged !== 'function' || !(await context.inputsUnchanged(entry.fingerprint)))
    return 'a game folder or unlock file changed';
  return '';
}

// The scan stores the removed ids it left out (fingerprint.removed). One no longer removed was left
// out of the stored library and no file on disk says so: only a real scan brings it back.
// A removal added since needs no scan, readEntry hides it.
function restoredSince(fingerprint, removedNow) {
  if (!fingerprint || !Array.isArray(fingerprint.removed) || !Array.isArray(removedNow)) return false;
  const now = new Set(removedNow.map(String));
  return fingerprint.removed.some((id) => !now.has(String(id)));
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

// A described game whose pictures are still owed keeps what it was discovered from, so a reused
// library can load it again without a scan; any other game is left as it came.
function withArtRetry(game, discoveryRecord) {
  if (!game || game.artPending !== true || game.retry || !discoveryRecord) return game;
  return { ...game, retry: discoveryRecord };
}

module.exports = { PROVISIONAL_GRACE_MS, refuseReason, gamesToReload, withArtRetry };
