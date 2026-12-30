'use strict';

/*
  The app re-checks for updates every hour and stays resident all day, so an answer the update
  prompt forgets becomes a dialog every hour. These tests pin what each answer remembers.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { mainProcessSource } = require('../helpers/mainProcessSource');

const appRoot = path.join(__dirname, '..', '..', 'app');
const gate = require(path.join(appRoot, 'util', 'updateGate.js'));

const HOUR = 60 * 60 * 1000;
const T0 = Date.parse('2026-08-11T12:00:00Z');
const fresh = () => ({ skippedVersion: 'none', updatePostponedVersion: '', updatePostponedUntil: 0 });

/*
  Every push to dev publishes a nightly, sometimes three a day, and each one opened the update window
  on the testers' screens. On the nightly channel the window opens at most once a day: a newer
  nightly in between waits for it, an explicit check still answers, and stable is not affected.
*/
test('the nightly channel offers its window at most once a day', () => {
  const nightly = (extra) => ({ ...fresh(), updateChannel: 'nightly', ...extra });
  const current = '3.12.9-nightly.13';
  const ask = (general, offered, opts) => gate.shouldSuppressUpdatePrompt(general, offered, { now: T0, currentVersion: current, ...opts });

  assert.deepEqual(ask(nightly({}), '3.12.9-nightly.14'), { suppress: false, reason: '' }, 'the first nightly is offered');
  const offered = nightly(gate.nightlyOfferPatch(T0 - 3 * HOUR));
  assert.deepEqual(ask(offered, '3.12.9-nightly.15'), { suppress: true, reason: 'nightly-daily' }, 'a newer nightly the same day waits');
  assert.deepEqual(ask(offered, '3.12.9-nightly.15', { manual: true }), { suppress: false, reason: '' }, 'Check for updates still answers');
  assert.deepEqual(ask(nightly(gate.nightlyOfferPatch(T0 - 25 * HOUR)), '3.12.9-nightly.15'), { suppress: false, reason: '' }, 'a day later it is offered');
  assert.deepEqual(
    gate.shouldSuppressUpdatePrompt({ ...fresh(), updateChannel: 'stable', ...gate.nightlyOfferPatch(T0 - HOUR) }, '3.13.0', { now: T0, currentVersion: '3.12.8' }),
    { suppress: false, reason: '' },
    'a stable release is never held back by it'
  );
  assert.deepEqual(ask(offered, '3.13.0'), { suppress: false, reason: '' }, 'nor is a stable release offered on the nightly channel');
});

test('a first offer is shown', () => {
  assert.deepEqual(gate.shouldSuppressUpdatePrompt(fresh(), '3.9.0', { now: T0 }), { suppress: false, reason: '' });
});

/*
  Reading latest.yml is how "am I up to date?" is answered, so the fetch itself cannot be skipped.
  What it must never cost is a dialog or an installer download for something already installed: a
  re-published release, a stale cached manifest, or a local build ahead of the published tag.
*/
test('a version that is not newer than the installed one is never offered', () => {
  const same = gate.shouldSuppressUpdatePrompt(fresh(), '3.9.0', { now: T0, currentVersion: '3.9.0' });
  assert.deepEqual(same, { suppress: true, reason: 'not-newer' }, 'the running version must not be offered to itself');

  const older = gate.shouldSuppressUpdatePrompt(fresh(), '3.8.0', { now: T0, currentVersion: '3.9.0' });
  assert.deepEqual(older, { suppress: true, reason: 'not-newer' }, 'a rolled-back release must not be offered');

  // A local build ahead of the published tag: the published one is not an upgrade.
  const ahead = gate.shouldSuppressUpdatePrompt(fresh(), '3.9.0', { now: T0, currentVersion: '3.10.0' });
  assert.equal(ahead.suppress, true, 'a published version older than the local build must not be offered');

  const newer = gate.shouldSuppressUpdatePrompt(fresh(), '3.9.1', { now: T0, currentVersion: '3.9.0' });
  assert.deepEqual(newer, { suppress: false, reason: '' }, 'a genuinely newer version must still be offered');
});

test('"not newer" beats an explicit manual check, which only overrules a postpone', () => {
  const general = Object.assign(fresh(), gate.postponePatch('3.9.0', T0));
  // Manual re-check while already on the latest version: still nothing to offer.
  assert.equal(gate.shouldSuppressUpdatePrompt(general, '3.9.0', { manual: true, now: T0, currentVersion: '3.9.0' }).reason, 'not-newer');
  // The same manual check does overrule the postpone once a newer version exists.
  assert.equal(gate.shouldSuppressUpdatePrompt(general, '3.9.1', { manual: true, now: T0, currentVersion: '3.9.0' }).suppress, false);
});

test('an unreadable version on either side is left to electron-updater rather than suppressed', () => {
  // Suppressing on a version string this cannot parse would hide real updates.
  assert.equal(gate.isNotAnUpgrade('', '3.9.0'), false);
  assert.equal(gate.isNotAnUpgrade('3.9.1', ''), false);
  assert.equal(gate.isNotAnUpgrade('not-a-version', '3.9.0'), false);
  assert.equal(gate.shouldSuppressUpdatePrompt(fresh(), '3.9.1', { now: T0 }).suppress, false, 'no currentVersion must not suppress');
});

test('"Later" silences the same version for a day, not just for the moment', () => {
  const general = Object.assign(fresh(), gate.postponePatch('3.9.0', T0));

  // The bug: the hourly re-check used to re-open the dialog an hour later, and every hour after.
  for (const hours of [1, 2, 5, 12, 23]) {
    const { suppress, reason } = gate.shouldSuppressUpdatePrompt(general, '3.9.0', { now: T0 + hours * HOUR });
    assert.equal(suppress, true, `still prompting after ${hours}h`);
    assert.equal(reason, 'postponed');
  }

  // …and it expires on its own rather than silencing the update forever.
  assert.equal(gate.shouldSuppressUpdatePrompt(general, '3.9.0', { now: T0 + 25 * HOUR }).suppress, false);
});

test('a postponed version never hides a newer release', () => {
  const general = Object.assign(fresh(), gate.postponePatch('3.9.0', T0));
  assert.equal(gate.shouldSuppressUpdatePrompt(general, '3.9.1', { now: T0 + HOUR }).suppress, false);
  assert.equal(gate.shouldSuppressUpdatePrompt(general, '4.0.0', { now: T0 + HOUR }).suppress, false);
  // An older build being re-offered stays silent.
  assert.equal(gate.shouldSuppressUpdatePrompt(general, '3.8.9', { now: T0 + HOUR }).suppress, true);
});

test('"Skip this version" is permanent and survives any deadline', () => {
  const general = Object.assign(fresh(), { skippedVersion: '3.9.0' });
  assert.equal(gate.shouldSuppressUpdatePrompt(general, '3.9.0', { now: T0 + 400 * HOUR }).suppress, true);
  assert.equal(gate.shouldSuppressUpdatePrompt(general, '3.9.0', { now: T0 + 400 * HOUR }).reason, 'skipped');
  // Still permanent when the user explicitly asks for a check.
  assert.equal(gate.shouldSuppressUpdatePrompt(general, '3.9.0', { manual: true, now: T0 }).suppress, true);
  // But a newer version is still offered.
  assert.equal(gate.shouldSuppressUpdatePrompt(general, '3.10.0', { now: T0 }).suppress, false);
});

test('an explicit "Check for updates" overrules a postpone', () => {
  const general = Object.assign(fresh(), gate.postponePatch('3.9.0', T0));
  assert.equal(gate.shouldSuppressUpdatePrompt(general, '3.9.0', { now: T0 + HOUR }).suppress, true);
  assert.equal(gate.shouldSuppressUpdatePrompt(general, '3.9.0', { manual: true, now: T0 + HOUR }).suppress, false);

  const cleared = Object.assign({}, general, gate.clearPostponePatch());
  assert.equal(gate.shouldSuppressUpdatePrompt(cleared, '3.9.0', { now: T0 + HOUR }).suppress, false);
});

test('junk in the config never suppresses an update or throws', () => {
  for (const general of [
    {},
    null,
    { skippedVersion: 'none' },
    { skippedVersion: '' },
    { updatePostponedVersion: 'not-a-version', updatePostponedUntil: T0 + HOUR },
    { updatePostponedVersion: '3.9.0', updatePostponedUntil: 'tomorrow' },
    { updatePostponedVersion: '3.9.0', updatePostponedUntil: NaN },
  ]) {
    assert.equal(gate.shouldSuppressUpdatePrompt(general, '3.9.0', { now: T0 }).suppress, false, `suppressed for ${JSON.stringify(general)}`);
  }
});

test('a running game holds the check back, and a finished session asks again', () => {
  const { INTERVALS } = gate;
  assert.ok(INTERVALS.afterGame <= 60 * 1000, 'a finished session must be noticed quickly');
  assert.ok(INTERVALS.afterGame >= 30 * 1000, 'but not so fast it lands during the game-exit shuffle');
  const init = mainProcessSource();
  const check = init.slice(init.indexOf('function runUpdateCheck('), init.indexOf('function scheduleUpdateCheck('));
  assert.match(check, /if \(isGameRunning\(\)\) \{[^}]*updateHeldForGame = true;/, 'no network and no dialog during a game');
  assert.match(init.slice(init.indexOf('function setGameActivity('), init.indexOf("const { spawn } = require('child_process')")), /updater\.noteGameEnded\(\);/);
  const activity = init.slice(init.indexOf('function noteGameEnded('), init.indexOf('async function checkForUpdatesManually('));
  assert.match(activity, /if \(updatePromptOpen \|\| updateHeldForGame\) \{\s*updateHeldForGame = false;\s*scheduleUpdateCheck\(updateGate\.INTERVALS\.afterGame\);/);
  assert.equal((activity.match(/scheduleUpdateCheck\(/g) || []).length, 1, 'a game ending with nothing held back fires nothing');
});

test('nothing is recorded when a prompt is only held back for a game', () => {
  const init = mainProcessSource();
  const start = init.indexOf('async function offerUpdate(');
  const body = init.slice(start, init.indexOf('function downloadUnasked('));
  const prompt = body.indexOf('askAboutUpdate(offer, { manual })');
  assert.ok(prompt > 0, 'the offer goes through the update window');
  const heldBack = body.slice(body.indexOf('isGameRunning()'), prompt);
  assert.ok(!/postponeUpdate|skippedVersion/.test(heldBack), 'holding a prompt back must not answer for the user');
  // A manual check is a deliberate request and must still be answered.
  assert.match(body, /if \(!manual && isGameRunning\(\)\)/);
});

// A window opening on its own took the focus from the game or app in front.
test('only a manual check opens the update window; the hourly one announces it', () => {
  const init = mainProcessSource();
  const ask = init.slice(init.indexOf('function askAboutUpdate('), init.indexOf('function announceUpdateOffer('));
  assert.match(ask, /if \(manual\) openUpdateWindow\(\);\s+else announceUpdateOffer\(offer\.version\);/);
  assert.match(init, /offerPortableUpdate\(offer, manual\)/, 'the portable offer follows the same rule');
});

/*
  The announcement is a single notification. Missed during a game or under Do Not Disturb, the offer
  used to wait in silence until the user happened to open the window, so it comes back.
*/
test('an unanswered offer is announced again after a game or a few hours, never during a game', () => {
  const remind = (o) => gate.shouldRemindUpdateOffer({ now: T0, announcedAt: T0 - HOUR, ...o });
  assert.equal(remind({}), false, 'an hour after the announcement is too soon');
  assert.equal(remind({ announcedAt: T0 - gate.INTERVALS.remind }), true);
  assert.equal(remind({ gameEndedAt: T0 - 60 * 1000 }), true, 'a game that ended after the announcement brings it back');
  assert.equal(remind({ gameEndedAt: T0 - 2 * HOUR }), false, 'a game that ended before it does not');
  assert.equal(remind({ announcedAt: T0 - gate.INTERVALS.remind, gameRunning: true }), false, 'never under a running game');
});

test('the pending offer is reminded, stays on screen and is listed in the tray', () => {
  const init = mainProcessSource();
  const schedule = init.slice(init.indexOf('function runUpdateCheck('), init.indexOf('function noteGameEnded('));
  assert.match(schedule, /if \(updatePromptOpen\) \{\s*remindPendingUpdateOffer\(\);/);
  const announce = init.slice(init.indexOf('function announceUpdateOffer('), init.indexOf('function openReleasePage('));
  assert.match(announce, /timeoutType: 'never'/);
  const activity = init.slice(init.indexOf('function noteGameEnded('), init.indexOf('async function checkForUpdatesManually('));
  assert.match(activity, /lastGameEndedAt = Date\.now\(\)/);
  const menu = init.slice(init.indexOf('function rebuildTrayMenu('), init.indexOf('function createTray('));
  assert.match(menu, /status\.phase === 'available'/);
  assert.match(menu, /tray\.setImage\(offered \? TRAY_ICON_UPDATE : TRAY_ICON\)/, 'the icon wears a dot while an offer waits');
  assert.match(menu, /label: updater\.updateAvailableLabel\(offered\), click: updater\.showUpdateOffer/, 'the menu line opens the offer');
  assert.match(init, /const openFromTray = \(\) => \(trayMenuOffer \? updater\.showUpdateOffer\(\) : createMainWindow\(\)\)/);
  assert.ok(fs.existsSync(path.join(appRoot, 'resources', 'icon', 'icon_tray_update.ico')), 'the badged icon ships');
  assert.match(init.slice(init.indexOf('function publishUpdateStatus('), init.indexOf('function setUpdateStatus(')), /refreshTrayMenu\(\)/);
  assert.match(init, /refreshTrayMenu: \(\) => rebuildTrayMenu\(\)/);
});

test('a version shown as available opens its offer from the chip and the tray, even when its window was held back', () => {
  const init = mainProcessSource();
  // The status says "available" before the nightly once-a-day rule or a running game holds the
  // window back, and no offer is built then: a click used to find nothing to open (#244).
  const show = init.slice(init.indexOf('function showUpdateOffer('), init.indexOf('function refreshUpdateWindow('));
  assert.match(show, /if \(currentUpdateWindowView\(\)\) \{\s*openUpdateWindow\(\);/);
  assert.match(show, /currentUpdateStatus\.phase === 'available'/);
  assert.match(show, /checkForUpdatesManually\(\)/, 'with no offer built, the click runs the manual check, which always offers');
  const chip = init.slice(init.indexOf("ipcMain.handle('open-update-window'"), init.indexOf("ipcMain.handle('cancel-update-download'"));
  assert.match(chip, /showUpdateOffer\(\)/);
  assert.match(init, /ipcMain\.handle\('check-for-updates', checkForUpdatesManually\)/);
});

test('the monitor is the only source of game activity, and losing it never wedges the updater', () => {
  const init = mainProcessSource();
  const watchdog = fs.readFileSync(path.join(appRoot, '..', 'watchdog', 'watchdog.js'), 'utf8');

  // The watchdog owns the process monitor and pushes every change.
  assert.match(watchdog, /process\.send\(\{ gameActivity: \{ count: runningGames\.length \} \}\)/);
  assert.match(watchdog, /forwardGameActivity\(\);/);
  assert.ok((watchdog.match(/forwardGameActivity\(\)/g) || []).length >= 3, 'startup state + launch/exit must all be published');

  // The app consumes it, and clears the count if the monitor dies mid-session - otherwise a stuck
  // "a game is running" would silence updates forever.
  assert.match(init, /msg\.gameActivity\) setGameActivity\(msg\.gameActivity\.count\)/);
  assert.strictEqual((init.match(/setGameActivity\(0\)/g) || []).length, 2, 'both monitor-loss paths must reset the count');
});

test('the download prompt claims the dialog before its first await', () => {
  // Checking a flag, awaiting, then setting it lets two checks landing in the same tick (the hourly
  // timer racing the Settings button) both walk past the guard and stack two dialogs.
  const init = mainProcessSource();
  for (const event of ['update-available']) {
    const handler = new RegExp(`autoUpdater\\.on\\('${event}', (\\w+)\\)`).exec(init);
    const start = handler ? init.indexOf(`async function ${handler[1]}(`) : -1;
    assert.ok(start > 0, `no ${event} handler`);
    const body = init.slice(start, start + 2600);
    const claim = body.indexOf('updatePromptOpen = true');
    const firstAwait = body.indexOf('await ');
    assert.ok(claim > 0, `${event}: never claims the prompt`);
    assert.ok(firstAwait > 0, `${event}: expected an await in the handler`);
    assert.ok(claim < firstAwait, `${event}: claims the prompt only AFTER awaiting - two events can stack dialogs`);
  }
});

test('the single consent prompt persists Later and a downloaded update installs without asking again', () => {
  const init = mainProcessSource();
  // A fire-and-forget save can be lost if the app quits right after the click.
  assert.ok(!/(?<!await |=> )(?:settingsJS\.save|saveConfig)\(/.test(init), 'settings must be awaited when recording an update answer');
  assert.strictEqual(init.match(/await postponeUpdate\(info\.version\)/g).length, 1, 'the download prompt records "Later" once');
  // One consent covers download and install; the install step never opens a second dialog.
  assert.match(init, /await startUpdateInstall\(info\)/);
  assert.match(init, /(?:autoUpdater|getUpdater\(\))\.quitAndInstall\(silent, true\)/);
});

/*
  A permanently resident Steam app (a controller utility, an overlay tool) is a running game by
  every signal AW has, for as long as the machine is on. That made the install hold-back permanent:
  every check downloaded the update and none of them installed it, and because the retry only fires
  when the last game exits, nothing ever said why. An explicitly requested update overrides it.
*/
test('an update the user asked for installs even while a game is running', () => {
  assert.strictEqual(gate.shouldHoldInstall({ gameRunning: true, acceptedByUser: true }), false);
});

test('an update that arrived on its own still waits for the game to end', () => {
  assert.strictEqual(gate.shouldHoldInstall({ gameRunning: true, acceptedByUser: false }), true);
});

test('nothing is held back when no game is running, however it was accepted', () => {
  assert.strictEqual(gate.shouldHoldInstall({ gameRunning: false, acceptedByUser: false }), false);
  assert.strictEqual(gate.shouldHoldInstall({ gameRunning: false, acceptedByUser: true }), false);
  assert.strictEqual(gate.shouldHoldInstall({}), false, 'defaults must not hold an install');
});

test('the explicit acceptance is carried from the prompt to the install step', () => {
  const init = mainProcessSource();
  // The flag only means anything if the accept path records it and the install path reads it.
  assert.match(init, /updateAcceptedByUser = true;/, 'the accepted download must record the user consent');
  assert.match(
    init,
    /shouldHoldInstall\(\{ gameRunning: isGameRunning\(\), acceptedByUser: updateAcceptedByUser \}\)/,
    'the install step must ask the gate, not isGameRunning() alone'
  );
  // A held-back install that says nothing is indistinguishable from a broken updater.
  assert.match(init, /notifyUpdateHeldBack\(info\.version\)/, 'a held-back install must tell the user');
});

test('automatic install is off by default and never applies to a portable copy', () => {
  assert.equal(gate.autoInstallEnabled({}, { portable: false }), false);
  assert.equal(gate.autoInstallEnabled({ autoUpdate: 'true' }, { portable: false }), false);
  assert.equal(gate.autoInstallEnabled({ autoUpdate: true }, { portable: false }), true);
  assert.equal(gate.autoInstallEnabled({ autoUpdate: true }, { portable: true }), false);
});

// A nightly installed by hand while Settings still said Stable was replaced by the stable release
// 30 seconds later, without a word (reporter's logs, 3.12.9-nightly.20 -> 3.12.8).
test('the way back from a nightly to stable is never installed on its own', () => {
  const general = { autoUpdate: true, updateChannel: 'stable' };
  const back = { offered: '3.12.8', currentVersion: '3.12.9-nightly.20' };
  assert.equal(gate.autoInstallEnabled(general, back), false, 'asked, not installed');
  assert.equal(gate.autoInstallEnabled(general, { offered: '3.12.9', currentVersion: '3.12.9-nightly.20' }), true, 'a newer stable still installs');
  assert.equal(gate.autoInstallEnabled(general, { offered: '3.12.9', currentVersion: '3.12.8' }), true);
  assert.equal(gate.autoInstallEnabled({ autoUpdate: true, updateChannel: 'nightly' }, { offered: '3.12.9-nightly.21', currentVersion: '3.12.9-nightly.20' }), true);
});

test('an automatic install leaves a note that the next start reads once', () => {
  const general = { ...fresh(), ...gate.autoInstallPatch('3.13.0', { hidden: true }) };
  assert.deepEqual(gate.autoInstallOutcome(general, '3.13.0'), { installed: '3.13.0', failed: '', startHidden: true });
  assert.deepEqual(gate.autoInstallOutcome({ ...general, autoUpdateHidden: false }, '3.13.0'), { installed: '3.13.0', failed: '', startHidden: false });
  // A stale note, or none: nothing to announce, nothing to hide.
  assert.deepEqual(gate.autoInstallOutcome(general, '3.13.1'), { installed: '', failed: '', startHidden: false });
  assert.deepEqual(gate.autoInstallOutcome(fresh(), '3.13.0'), { installed: '', failed: '', startHidden: false });
  assert.deepEqual(gate.clearAutoInstallPatch(), { autoUpdateInstalled: '', autoUpdateHidden: false });
});

test('a version rolled back because it did not start counts as a failed install, whoever asked for it', () => {
  assert.equal(gate.autoInstallOutcome(fresh(), '3.13.0', '3.13.1').failed, '3.13.1');
  for (const odd of ['', '3.13.0', '3.12.0', 'not a version']) assert.equal(gate.autoInstallOutcome(fresh(), '3.13.0', odd).failed, '', odd);
});

test('a start that finds the old version under a newer note knows the install failed, and that version is offered instead', () => {
  const note = { ...fresh(), autoUpdate: true, updateChannel: 'nightly', ...gate.autoInstallPatch('3.12.9-nightly.33', { hidden: true }) };
  assert.deepEqual(gate.autoInstallOutcome(note, '3.12.9-nightly.32'), { installed: '', failed: '3.12.9-nightly.33', startHidden: false });

  const after = { ...note, ...gate.failedInstallPatch('3.12.9-nightly.33') };
  assert.equal(after.autoUpdateInstalled, '');
  const offer = (offered) => gate.autoInstallEnabled(after, { offered, currentVersion: '3.12.9-nightly.32' });
  assert.equal(offer('3.12.9-nightly.33'), false, 'the failed version waits for the user');
  assert.equal(offer('3.12.9-nightly.34'), true, 'a newer build installs on its own again');
});

test('an answer given while the PC clock was ahead does not hide updates until that date', () => {
  const now = Date.UTC(2026, 11, 7);
  const ahead = now + 400 * 24 * 60 * 60 * 1000;
  assert.equal(gate.isUpdatePostponed(gate.postponePatch('3.13.0', ahead), '3.13.0', now), false);
  assert.equal(gate.isUpdatePostponed(gate.postponePatch('3.13.0', now), '3.13.0', now), true);
  const nightly = { updateChannel: 'nightly', ...gate.nightlyOfferPatch(ahead) };
  assert.equal(gate.shouldSuppressUpdatePrompt(nightly, '3.14.0-nightly.5', { now, currentVersion: '3.14.0-nightly.4' }).suppress, false);
});
