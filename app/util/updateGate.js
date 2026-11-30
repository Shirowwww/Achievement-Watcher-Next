'use strict';

/*
  Whether an available update may interrupt the user. Answers are durable so the hourly re-check stops
  nagging: "Skip this version" is permanent, "Later" silences until a deadline. Neither ever hides a
  NEWER release (comparisons are remembered >= offered).
*/

const semver = require('semver');
const { normalizeChannel, isReturnToStable } = require('./updateChannel.js');

const POSTPONE_MS = 24 * 60 * 60 * 1000;

/*
  When the next check runs. The update dialog is modal and parentless, so it can land on top of
  anything, including a fullscreen game - while one is running the check is skipped entirely (no
  dialog, no network), then the app looks again shortly after the session ends.
*/
const INTERVALS = {
  recheck: 60 * 60 * 1000, // healthy silent re-check while the app stays resident
  retry: 30 * 60 * 1000, // slower retry after a failed check
  inGame: 10 * 60 * 1000, // a game is running: look again later, do not interrupt
  afterGame: 45 * 1000, // a session just ended: offer whatever was held back
  remind: 4 * 60 * 60 * 1000, // an unanswered offer is announced again
};

function nextCheckDelayMs({ gameRunning = false, failed = false } = {}) {
  if (gameRunning) return INTERVALS.inGame;
  if (failed) return INTERVALS.retry;
  return INTERVALS.recheck;
}

// A missed announcement (a game, Do Not Disturb) comes back once the game ends, else every few hours.
function shouldRemindUpdateOffer({ now = Date.now(), announcedAt = 0, gameEndedAt = 0, gameRunning = false } = {}) {
  if (gameRunning) return false;
  return gameEndedAt > announcedAt || now - announcedAt >= INTERVALS.remind;
}

function coerce(version) {
  const raw = String(version || '').trim();
  if (!raw) return null;
  return semver.valid(raw) || semver.valid(semver.coerce(raw)) || null;
}

// Does `remembered` cover `offered`? True when remembered is the same or a newer version.
function covers(remembered, offered) {
  const a = coerce(remembered);
  const b = coerce(offered);
  if (!a || !b) return false;
  return semver.gte(a, b);
}

/*
  Is the offered version actually an upgrade? `latest.yml` must be fetched to know at all, but
  what happens after is guaranteed: a manifest naming the current version, or an older one (a
  rollback, a stale CDN copy, a local build ahead of the tag), must never turn into a prompt or
  download. This is the app's own check on top of electron-updater's own semver gate, so a
  surprise there cannot cost a pointless download or an offer to install what's already running.
  An unparseable version returns false - that's electron-updater's call, and suppressing on an
  unreadable string would hide real updates.
*/
function isNotAnUpgrade(offered, currentVersion) {
  const a = coerce(offered);
  const b = coerce(currentVersion);
  if (!a || !b) return false;
  return semver.lte(a, b);
}

// Not newer than what runs, unless it is the way back to stable from a nightly.
function isBlockedAsNotNewer(offered, currentVersion, general) {
  const channel = normalizeChannel(general && general.updateChannel, currentVersion);
  return isNotAnUpgrade(offered, currentVersion) && !isReturnToStable(offered, currentVersion, channel);
}

function isVersionSkipped(general, offered) {
  const skipped = general && typeof general.skippedVersion === 'string' ? general.skippedVersion : '';
  if (!skipped || skipped.toLowerCase() === 'none') return false;
  return covers(skipped, offered);
}

function isUpdatePostponed(general, offered, now = Date.now()) {
  const version = general && typeof general.updatePostponedVersion === 'string' ? general.updatePostponedVersion : '';
  const until = Number(general && general.updatePostponedUntil) || 0;
  if (!version || !(now < until)) return false;
  return covers(version, offered);
}

/*
  The single decision the updater asks before showing anything. `manual` is an explicit "Check
  for updates" from Settings: a postpone the user set earlier no longer applies, but an explicit
  "skip this version" still does.
*/
function shouldSuppressUpdatePrompt(general, offered, { manual = false, now = Date.now(), currentVersion = '' } = {}) {
  // First, and ahead of `manual`: an explicit "Check for updates" overrules a postpone the user set,
  // but it cannot make a version that is not newer worth offering, except the way back from a nightly.
  if (isBlockedAsNotNewer(offered, currentVersion, general)) return { suppress: true, reason: 'not-newer' };
  if (isVersionSkipped(general, offered)) return { suppress: true, reason: 'skipped' };
  if (!manual && isUpdatePostponed(general, offered, now)) return { suppress: true, reason: 'postponed' };
  if (!manual && isNightlyOfferedToday(general, offered, now)) return { suppress: true, reason: 'nightly-daily' };
  return { suppress: false, reason: '' };
}

/*
  Every push to dev publishes a nightly, often several a day: on that channel the update window opens
  at most once a day, and a newer nightly published in between simply waits for the next one.
*/
const NIGHTLY_OFFER_GAP_MS = 24 * 60 * 60 * 1000;

function isNightlyOfferedToday(general, offered, now = Date.now()) {
  if (normalizeChannel(general && general.updateChannel, String(offered || '')) !== 'nightly') return false;
  const version = coerce(offered);
  if (!version || !semver.prerelease(version)) return false;
  const at = Number(general && general.nightlyOfferedAt) || 0;
  return at > 0 && now - at < NIGHTLY_OFFER_GAP_MS;
}

// The general-section patch that records a nightly offer shown now.
function nightlyOfferPatch(now = Date.now()) {
  return { nightlyOfferedAt: now };
}

/*
  Whether a finished download has to wait before installing itself. quitAndInstall() closes AW,
  runs the NSIS upgrade and relaunches it, putting installer windows on screen - rude underneath a
  running game, so an unsolicited update waits for the session to end.

  A user-requested update is different: three deliberate actions (Settings, Check, Download &&
  Install) should never be quietly overridden. This matters concretely because a permanently
  resident Steam app (a controller utility, overlay tool, launcher companion) looks like a running
  game to AW for as long as the machine is on - without this exception such a machine downloads
  every update and installs none, silently, since the hold-back only retries when the last game
  exits, an event that never comes.
*/
function shouldHoldInstall({ gameRunning = false, acceptedByUser = false } = {}) {
  return Boolean(gameRunning) && !acceptedByUser;
}

// The general-section patch that records a "Later".
function postponePatch(offered, now = Date.now()) {
  return { updatePostponedVersion: String(offered), updatePostponedUntil: now + POSTPONE_MS };
}

// The general-section patch that forgets one.
function clearPostponePatch() {
  return { updatePostponedVersion: '', updatePostponedUntil: 0 };
}

/*
  "Install updates automatically" (general.autoUpdate) skips the question: the download starts on
  its own and installs once no game is running. A portable copy cannot install anything.
*/
function autoInstallEnabled(general, { portable = false, offered = '', currentVersion = '' } = {}) {
  if (portable || !general || general.autoUpdate !== true) return false;
  // Going back from a nightly to an older stable is a downgrade: it is offered, never installed unasked.
  const channel = normalizeChannel(general.updateChannel, currentVersion);
  if (isReturnToStable(offered, currentVersion, channel) && isNotAnUpgrade(offered, currentVersion)) return false;
  // A version whose silent install already failed is offered instead, where the installer shows why.
  const failed = coerce(general.autoUpdateFailed);
  return !(failed && failed === coerce(offered));
}

// Written when a start finds that the automatic install of `version` did not happen.
function failedInstallPatch(version) {
  return { autoUpdateInstalled: '', autoUpdateHidden: false, autoUpdateFailed: String(version) };
}

// Written just before an automatic install, so the next start can say it happened and stay in the
// tray if the window was closed: the installer always relaunches the app with its window.
function autoInstallPatch(version, { hidden = false } = {}) {
  return { autoUpdateInstalled: String(version), autoUpdateHidden: Boolean(hidden) };
}

function clearAutoInstallPatch() {
  return { autoUpdateInstalled: '', autoUpdateHidden: false };
}

/*
  A note naming the running version: the install happened. A note naming a newer one: the installer
  gave up and the old version is still here (it was restarted by util/installRelaunchGuard.js), which
  the user must hear about. Anything else is stale and cleared without a word.
*/
function autoInstallOutcome(general, currentVersion) {
  const noted = general && typeof general.autoUpdateInstalled === 'string' ? general.autoUpdateInstalled : '';
  const wanted = coerce(noted);
  const running = coerce(currentVersion);
  const installed = Boolean(wanted) && wanted === running ? noted : '';
  const failed = Boolean(wanted) && Boolean(running) && semver.gt(wanted, running) ? noted : '';
  return { installed, failed, startHidden: Boolean(installed) && general.autoUpdateHidden === true };
}

module.exports = {
  POSTPONE_MS,
  INTERVALS,
  nextCheckDelayMs,
  shouldRemindUpdateOffer,
  covers,
  isNotAnUpgrade,
  isBlockedAsNotNewer,
  isVersionSkipped,
  isUpdatePostponed,
  shouldSuppressUpdatePrompt,
  shouldHoldInstall,
  postponePatch,
  nightlyOfferPatch,
  clearPostponePatch,
  autoInstallEnabled,
  autoInstallPatch,
  failedInstallPatch,
  clearAutoInstallPatch,
  autoInstallOutcome,
};
