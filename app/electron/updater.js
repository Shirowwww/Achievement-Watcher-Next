'use strict';

/*
  The updater: the check, the offer and its window, the download, the hand-over to the installer, and
  the state all of them share. init.js hands over what belongs to the app (config, window, tray,
  running games) as functions, because those change while it runs, and asks for the rest through the
  exports at the end.
*/

const { app, ipcMain, dialog, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const links = require('../util/links.js');
const { verifyUpdateCodeSignature } = require('../util/updateSignature.js');
const updateChannel = require('../util/updateChannel.js');
const updateGate = require('../util/updateGate.js');
const updateStatus = require('../util/updateStatus.js');
const { isChecksumMismatchError, isMissingLinuxFeed, silencedOfflineFailure, summarizeUpdaterError } = require('../util/updateChecksum.js');
const { verifyPendingInstaller } = require('../util/pendingInstallerGuard.js');
const appImageRelaunch = require('../util/appImageRelaunch.js');
const { startInstallRelaunchGuard } = require('../util/installRelaunchGuard.js');
const { clearUpdaterCacheDir: clearCacheDirForHelper } = require('../util/updateCacheClear.js');
const { pruneInstalledPendingUpdate } = require('../util/updateCacheHousekeeping.js');
const { releaseNoteBlocks } = require('../util/releaseNotes.js');
const { fetchLocalizedNotes } = require('../util/localizedNotes.js');
const { buildUpdateWindowView } = require('../util/updateWindowView.js');
const { latestForAcceptedOffer } = require('../util/updateAccept.js');
const { createUpdateWindow } = require('./updateWindow.js');

const APP_ICON = path.join(__dirname, '../resources/icon', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
const UPDATE_OFFER_NOTICE = 'update-offer';
const CHANNEL_SWITCH_CHECK_MS = 2000;
// How long the "installing" state stays on screen before the windows close. Covers one paint plus
// the tray balloon; anything shorter and the app disappears before it has finished saying why.
const INSTALL_HANDOVER_MS = 1200;

let debug = null;
let t = null;
let getConfig = () => null;
let saveConfig = async () => {};
let loadConfig = async () => {};
let getMainWindow = () => null;
let getTray = () => null;
let refreshTrayMenu = () => {};
let isGameRunning = () => false;
let desktopNotifier = () => null;
let dismissNotification = () => {};
let isPortableBuild = false;
// Only the Windows installer is Authenticode-signed. An AppImage update is trusted through the
// SHA-512 in latest-linux.yml, which electron-updater checks on download and on cache reuse.
let updateIsSignedInstaller = false;

// Called once from init.js, before the app is ready.
function register(context) {
  ({ debug, t, getConfig, saveConfig, loadConfig, getMainWindow, getTray, refreshTrayMenu, isGameRunning, desktopNotifier, dismissNotification, isPortableBuild } = context);
  updateIsSignedInstaller = process.platform === 'win32' && !isPortableBuild;
}

let updaterModule = null;
let updateCheckTimer = null;
let updatePromptOpen = false;
let updaterErrorNotified = false;
let manualUpdateCheckPending = false; // Settings requested a check.
let manualUpdateResult = null; // 'available' | 'uptodate' | 'error'
let refreshingAcceptedOffer = false; // the check made again for an accepted offer, whose failure is not the user's problem
let updateDownloading = false; // true from the accepted "Download && Install" until it lands or fails
// Set when the user explicitly accepted "Download && Install". Carried through to the install step
// so a deliberate request is never held back by a process that the monitor classifies as a game.
let updateAcceptedByUser = false;
// Set when the download started on its own (Settings > Install updates automatically): the install
// that follows is silent and leaves a note for the next start instead of announcing itself.
let autoInstallInFlight = false;
let checksumRetryInFlight = false; // guards the one automatic retry after a cache-clearing recovery
// A check or an offer held back by a game, asked again when it ends.
let updateHeldForGame = false;
let lastGameEndedAt = 0;
let updateOfferAnnouncedAt = 0;
// A completed update waiting for the current game to end.
let pendingInstallPrompt = null;
// The failure of the current automatic check that was left unreported for lack of network.
let offlineCheckMessage = '';
// The installer that passed verification and the digest it had then; the install step re-checks both.
let verifiedInstaller = null;
let pendingUpdatePruned = false;
// The channel of the last check: the offer it found is downloaded and verified against that one,
// even if Settings changed in between.
let checkedUpdateChannel = 'stable';

/* One updater state, published to every window and mirrored on the taskbar/tray tooltip. State and
   transitions live in util/updateStatus.js (testable without a release); this half is plumbing only. */
let currentUpdateStatus = updateStatus.initialState();
let publishedUpdateStatus = null;
let updateProgressLogged = -1;
// Set for the length of one download so the user can stop it; cleared as soon as it ends.
let updateDownloadCancellation = null;

let updateWindow = null;
let updateOffer = null; // { version, currentVersion, size, notes } while an offer is on the table
let pendingUpdateAnswer = null;

const generalSettings = () => (getConfig() && getConfig().general) || {};
const appLanguage = () => (getConfig() && getConfig().achievement && getConfig().achievement.lang) || 'english';

function mainWindowHidden() {
  const win = getMainWindow();
  return !(win && !win.isDestroyed() && win.isVisible());
}

function showBalloon(iconType, content) {
  const tray = getTray();
  if (!tray) return;
  try {
    tray.displayBalloon({ iconType, title: t('achievement-watcher', 'AW Next'), content });
  } catch {}
}

/*
  electron-updater is 159 files and about 1.7 s of a cold start - the single largest thing this
  process read before it could put a window on screen, for a check that happens eight seconds after
  launch at the earliest and never happens at all outside a packaged build. It loads on the first
  call below, and configures itself and its listeners then.
*/
function getUpdater() {
  if (!updaterModule) {
    updaterModule = require('electron-updater');
    const { autoUpdater } = updaterModule;
    require('../util/updaterTimeout.js').giveRequestsATimeout(autoUpdater.httpExecutor);
    // Updates require an explicit download and install confirmation.
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    // The notes of every release between the installed version and the offered one, not just the last.
    autoUpdater.fullChangelog = true;
    /*
      Differential downloads stay ON: they fetch only the blocks that changed between the installed
      installer and the new one (electron-builder publishes the .blockmap for that), instead of the
      whole 127 MB every release. Their base is installer.exe, which every install and every update
      rewrites from the installer that just ran, so it matches the running version. A bad base is not
      a dead end either: the patched file is checked against the SHA-512 inside the differential
      downloader, and any failure there falls back to a full download (NsisUpdater
      differentialDownloadInstaller). The checksum recovery below still clears the whole cache if a
      full download ever mismatches.
    */
    // The release feed of app-update.yml, read by a provider that also offers a newer stable on the
    // nightly channel (util/updateProvider.js). The portable ZIP, which ships no app-update.yml,
    // needs it too, and only ever checks: a portable copy cannot run the NSIS installer over itself.
    const { ChannelGitHubProvider } = require('../util/updateProvider.js');
    autoUpdater.setFeedURL({ provider: 'custom', updateProvider: ChannelGitHubProvider, owner: 'Shirowwww', repo: 'Achievement-Watcher-Next' });
    // Accept the project's self-signed publisher through the tested verifier.
    autoUpdater.verifyUpdateCodeSignature = (publisherNames, tempUpdateFile) =>
      verifyUpdateCodeSignature(publisherNames, tempUpdateFile, (message) => debug.log(message), { channel: checkedUpdateChannel });
    registerUpdaterEvents(autoUpdater);
  }
  return updaterModule.autoUpdater;
}

function newCancellationToken() {
  getUpdater();
  return new updaterModule.CancellationToken();
}

async function applyGeneralPatch(patch) {
  const config = getConfig();
  if (!config) return;
  if (!config.general) config.general = {};
  Object.assign(config.general, patch);
  // This IS the writer of those keys, so it must not have them read back from disk over its patch.
  await saveConfig(config, { keepMainOwnedKeys: false });
}

async function postponeUpdate(version) {
  try {
    const patch = updateGate.postponePatch(version);
    await applyGeneralPatch(patch);
    debug.log(`[updater] version ${version} postponed until ${new Date(patch.updatePostponedUntil).toISOString()}`);
  } catch (err) {
    debug.log(`[updater] could not persist the postpone: ${err.message || err}`);
  }
}

// The checkbox of the update window sets the Settings option; an open Settings page follows.
async function setAutoInstall(on) {
  const config = getConfig();
  if (!config.general) config.general = {};
  const before = config.general.autoUpdate;
  if (before === on) return;
  const state = on ? 'on' : 'off';
  try {
    config.general.autoUpdate = on;
    await saveConfig(config);
    const win = getMainWindow();
    if (win && !win.isDestroyed()) win.webContents.send('auto-update-changed', on);
    debug.log(`[updater] automatic updates turned ${state} from the update window`);
  } catch (err) {
    // Unsaved, so unchanged: the next save of anything else must not write it after all.
    config.general.autoUpdate = before;
    debug.log(`[updater] could not turn automatic updates ${state}: ${err.message || err}`);
  }
}

// What an automatic install left for this start, read once and then cleared.
async function takeAutoInstallNote() {
  const general = generalSettings();
  const outcome = updateGate.autoInstallOutcome(general, app.getVersion(), appImageRelaunch.rolledBackVersion());
  if (outcome.failed) debug.log(`[updater] the automatic install of ${outcome.failed} did not complete: ${app.getVersion()} is still installed`);
  if (general.autoUpdateInstalled || outcome.failed) {
    try {
      await applyGeneralPatch(outcome.failed ? updateGate.failedInstallPatch(outcome.failed) : updateGate.clearAutoInstallPatch());
    } catch (err) {
      debug.log(`[updater] could not clear the automatic install note: ${err.message || err}`);
    }
  }
  return outcome;
}

// This version has started: the one it replaced goes, which also tells the relaunch helper to stop watching.
function forgetReplacedAppImage() {
  try {
    appImageRelaunch.forgetPrevious(process.env.APPIMAGE);
  } catch (err) {
    debug.log(`[updater] could not remove the previous version: ${err.message || err}`);
  }
}

// A desktop notification about an automatic install; a click opens that version's release page.
function announceInstall(version, { title, body }, what) {
  desktopNotifier()
    .notify({ title, body, icon: APP_ICON }, () => openReleasePage(version))
    .catch((err) => debug.log(`[updater] could not announce ${what}: ${err.message || err}`));
}

function announceFailedAutoInstall(version) {
  const title = t('update-auto-failed-title', 'Update not installed', 'Mise à jour non installée');
  const body = t(
    'update-auto-failed-body',
    'Version {version} could not be installed, so AW Next reopened as it was. It will be offered to you instead of installing on its own. Click for the release page.',
    "La version {version} n'a pas pu être installée, AW Next s'est donc rouvert tel quel. Elle te sera proposée au lieu de s'installer toute seule. Clique pour la page de la version.",
    { version }
  );
  announceInstall(version, { title, body }, 'the failed install');
}

function announceAutoInstall(version) {
  const title = t('update-auto-installed-title', 'AW Next updated', 'AW Next mis à jour');
  const body = t(
    'update-auto-installed-body',
    "Version {version} was installed automatically. Click to see what's new.",
    'La version {version} a été installée automatiquement. Clique pour voir les nouveautés.',
    { version }
  );
  announceInstall(version, { title, body }, 'the automatic install');
}

function announceInstallOutcome({ installed, failed }) {
  if (installed) announceAutoInstall(installed);
  if (failed) announceFailedAutoInstall(failed);
}

// A user who asks for a check has just overruled their own "later".
async function clearUpdatePostpone() {
  try {
    const general = generalSettings();
    if (!general.updatePostponedVersion && !general.updatePostponedUntil) return;
    await applyGeneralPatch(updateGate.clearPostponePatch());
  } catch (err) {
    debug.log(`[updater] could not clear the postpone: ${err.message || err}`);
  }
}

function shouldSuppressUpdatePrompt(version, { manual = false } = {}) {
  const { suppress, reason } = updateGate.shouldSuppressUpdatePrompt(generalSettings(), version, {
    manual,
    // Nothing that is not strictly newer than what is running may be offered or downloaded.
    currentVersion: app.getVersion(),
  });
  if (suppress) debug.log(`[updater] version ${version} not offered (${reason})`);
  return suppress;
}

// Taskbar: a fraction for a real download, 2 for the indeterminate bar while the installer runs
// (there is no byte counter to follow once the installer owns the work), -1 for nothing.
function taskbarProgressFor(state) {
  if (state.phase === 'downloading') return Math.max(0, state.percent) / 100;
  if (state.phase === 'installing') return 2;
  return -1;
}

function applyUpdateProgressToWindow(win) {
  if (!win || win.isDestroyed()) return;
  try {
    win.setProgressBar(taskbarProgressFor(currentUpdateStatus));
  } catch (err) {
    debug.log(`[updater] could not set the taskbar progress: ${err.message || err}`);
  }
}

function trayTooltipFor(state) {
  if (state.phase === 'downloading' && state.percent >= 100) {
    return `Achievement Watcher Next - ${t('update-verifying-title', 'Checking the download', 'Vérification du téléchargement')}`;
  }
  if (state.phase === 'downloading') {
    return `Achievement Watcher Next - ${t('downloading-update', 'downloading update {percent}%', 'téléchargement de la mise à jour {percent} %', { percent: Math.round(state.percent) })}`;
  }
  if (state.phase === 'installing') {
    return `Achievement Watcher Next - ${t('update-installing-short', 'Installing update…', 'Installation de la mise à jour…')}`;
  }
  if (state.phase === 'available') return `Achievement Watcher Next - ${updateAvailableLabel(state.version)}`;
  return 'Achievement Watcher Next';
}

function updateAvailableLabel(version) {
  return `${t('update-available', 'Update Available', 'Mise à jour disponible')} (${version})`;
}

/* Only the main window listens (title bar + Settings live there); overlay/notification windows are
   left alone. A window not yet created is not a missed update, it asks via get-update-status on load. */
function publishUpdateStatus() {
  publishedUpdateStatus = currentUpdateStatus;
  refreshUpdateWindow();
  const win = getMainWindow();
  applyUpdateProgressToWindow(win);
  const tray = getTray();
  if (tray) {
    try {
      tray.setToolTip(trayTooltipFor(currentUpdateStatus));
    } catch {}
    refreshTrayMenu();
  }
  if (!win || win.isDestroyed()) return;
  try {
    win.webContents.send('update-status', currentUpdateStatus);
  } catch {
    /* a window torn down mid-broadcast is not an error */
  }
}

function setUpdateStatus(event) {
  currentUpdateStatus = updateStatus.reduce(currentUpdateStatus, event);
  if (updateStatus.shouldPublish(publishedUpdateStatus, currentUpdateStatus)) publishUpdateStatus();
}

/*
  The update window (electron/updateWindow.js) replaces the native message box: the offer with its
  release notes, then the download it starts, then the hand-over to the installer. It follows the
  shared status above; this half resolves its strings, where the locale linter sees the keys, and
  turns its clicks back into updater actions.
*/
function updateWindowStrings() {
  return {
    available: t('update-available', 'Update Available', 'Mise à jour disponible'),
    updateNow: t('update-now', 'Update now', 'Mettre à jour'),
    later: t('later', 'Later', 'Plus tard'),
    skip: t('skip-this-version', 'Skip this version', 'Ignorer cette version'),
    autoInstall: t('update-auto-install-option', 'Install future updates automatically', 'Installer les prochaines mises à jour automatiquement'),
    whatsNew: t('whats-new', "What's new", 'Nouveautés'),
    notesUnavailable: t('release-notes-unavailable', 'The release notes could not be loaded.', "Les notes de version n'ont pas pu être chargées."),
    fullNotes: t('see-full-release-notes', 'Full release notes on GitHub', 'Notes complètes sur GitHub'),
    downloadingTitle: t('update-downloading-title', 'Downloading version {version}', 'Téléchargement de la version {version}'),
    downloadDetail: t('update-download-detail', '{done} of {total} · {speed}/s', '{done} sur {total} · {speed}/s'),
    background: t('update-keep-in-background', 'Continue in the background', 'Continuer en arrière-plan'),
    verifyingTitle: t('update-verifying-title', 'Checking the download', 'Vérification du téléchargement'),
    cancel: t('cancel', 'Cancel', 'Annuler'),
    installingTitle: t('update-installing-title', 'Installing version {version}', 'Installation de la version {version}'),
    installingDetail: t(
      'update-installing-detail',
      'Installing version {version}. AW Next closes and reopens on its own - this takes a few seconds.',
      'Installation de la version {version}. AW Next se ferme et se rouvre tout seul, cela prend quelques secondes.'
    ),
    ready: t('update-ready', 'Update Ready', 'Mise à jour prête'),
    readyAfterGame: t(
      'update-ready-after-game',
      'Version {version} is ready and will be installed once the running game is closed.',
      'La version {version} est prête et sera installée une fois le jeu en cours fermé.'
    ),
    installNow: t('install-now', 'Install now', 'Installer maintenant'),
    failedTitle: t('update-failed-title', 'The update did not complete', "La mise à jour n'a pas abouti"),
    failedDetail: t('update-check-failed-detail', 'Update check failed: {message}', 'Échec de la vérification des mises à jour : {message}'),
    failedSignature: t(
      'update-signature-refused-detail',
      "The downloaded installer is not signed by AW Next's publisher, so it was discarded and nothing was changed. Download this version from its release page instead.",
      "L'installeur téléchargé n'est pas signé par l'éditeur d'AW Next : il a été écarté et rien n'a été modifié. Télécharge plutôt cette version depuis sa page."
    ),
    failedDownload: t(
      'update-download-failed-detail',
      'The download did not finish. AW Next will offer this update again at its next check, or you can download it from the release page.',
      "Le téléchargement n'a pas abouti. AW Next te reproposera cette mise à jour à sa prochaine vérification, ou tu peux la télécharger depuis la page de version."
    ),
    openReleasePage: t('open-release-page', 'Open Release Page', 'Ouvrir la page de version'),
    portableDetail: t(
      'portable-update-detail',
      'This portable copy does not update itself. Download the new archive from the release page and extract it over this folder: your data in its data folder is kept.',
      'Cette copie portable ne se met pas à jour toute seule. Téléchargez la nouvelle archive depuis la page de version et extrayez-la par-dessus ce dossier : vos données, dans son dossier data, sont conservées.'
    ),
    close: t('close', 'Close', 'Fermer'),
  };
}

function currentUpdateWindowView() {
  return buildUpdateWindowView({
    status: currentUpdateStatus,
    offer: updateOffer,
    asking: Boolean(pendingUpdateAnswer),
    strings: updateWindowStrings(),
    portable: isPortableBuild,
    lang: appLanguage(),
    autoInstall: generalSettings().autoUpdate === true,
  });
}

function updateWindowInstance() {
  if (!updateWindow) updateWindow = createUpdateWindow({ onAction: onUpdateWindowAction, icon: APP_ICON });
  return updateWindow;
}

function openUpdateWindow() {
  const view = currentUpdateWindowView();
  if (view) updateWindowInstance().show(view);
}

/*
  The title-bar chip, the tray icon and its menu line. They show a version as soon as a check finds
  it, but the nightly once-a-day rule and a running game hold its window back before any offer is
  built, so there can be nothing to open: the click then runs the manual check, which always offers.
*/
function showUpdateOffer() {
  if (currentUpdateWindowView()) {
    openUpdateWindow();
    return;
  }
  if (currentUpdateStatus.phase === 'available') {
    checkForUpdatesManually().catch((err) => debug.log(`[updater] check from the update button failed: ${err.message || err}`));
  }
}

function refreshUpdateWindow() {
  if (updateWindow && updateWindow.isOpen()) updateWindow.update(currentUpdateWindowView());
}

function closeUpdateOffer() {
  updateOffer = null;
  if (updateWindow) updateWindow.close();
}

// True when there was a question waiting for this answer.
function settleUpdatePrompt(answer) {
  const resolve = pendingUpdateAnswer;
  pendingUpdateAnswer = null;
  if (resolve) {
    // An answered offer leaves no toast behind asking the question again.
    dismissNotification(UPDATE_OFFER_NOTICE);
    resolve(answer);
  }
  return Boolean(resolve);
}

/*
  Resolves with 'install' | 'release' | 'later' | 'skip'; closing the window counts as "later".
  A manual check opens the window at once. The periodic check only announces the offer with a desktop
  notification, whose click (or the title-bar chip) opens it: a window appearing on its own took the
  focus from whatever the user was doing, a game included.
*/
function askAboutUpdate(offer, { manual = false } = {}) {
  settleUpdatePrompt('later');
  updateOffer = offer;
  return new Promise((resolve) => {
    pendingUpdateAnswer = resolve;
    if (manual) openUpdateWindow();
    else announceUpdateOffer(offer.version);
  });
}

function announceUpdateOffer(version) {
  const notice = {
    title: t('update-available', 'Update Available', 'Mise à jour disponible'),
    body: t(
      'update-available-notification',
      "Version {version} is available. Click to see what's new and update.",
      'La version {version} est disponible. Clique pour voir les nouveautés et mettre à jour.',
      { version }
    ),
    icon: APP_ICON,
    // Left on screen until dismissed: a toast that slides away after a few seconds is easy to miss.
    timeoutType: 'never',
  };
  updateOfferAnnouncedAt = Date.now();
  // A reminder replaces the earlier toast instead of stacking a copy of it in the notification centre.
  desktopNotifier()
    .notify(notice, openUpdateWindow, { key: UPDATE_OFFER_NOTICE })
    .then((shown) => {
      if (!shown) debug.log(`[updater] no desktop notification for ${version}: the title-bar chip still offers it`);
    })
    .catch((err) => debug.log(`[updater] update notification failed: ${err.message || err}`));
}

// Only an offer still waiting for its answer, with its window closed, is announced again.
function remindPendingUpdateOffer() {
  if (!pendingUpdateAnswer || !updateOffer || (updateWindow && updateWindow.isOpen())) return;
  const due = updateGate.shouldRemindUpdateOffer({ announcedAt: updateOfferAnnouncedAt, gameEndedAt: lastGameEndedAt, gameRunning: isGameRunning() });
  if (!due) return;
  debug.log(`[updater] version ${updateOffer.version} still unanswered; announcing it again`);
  announceUpdateOffer(updateOffer.version);
}

function openReleasePage(version) {
  const page = version ? links.releaseTag(version) : links.releases;
  shell.openExternal(page).catch((err) => debug.log(`[updater] could not open ${page}: ${err.message || err}`));
}

function onUpdateWindowAction(id) {
  switch (id) {
    case 'skip':
    case 'later':
    case 'closed':
      settleUpdatePrompt(id === 'closed' ? 'later' : id);
      break;
    // The box starts as the setting is, so "Update now" with it clear turns the setting off.
    case 'install':
    case 'install-auto':
      if (settleUpdatePrompt('install')) setAutoInstall(id === 'install-auto');
      break;
    case 'release':
      if (!settleUpdatePrompt('release')) openReleasePage(currentUpdateStatus.version || (updateOffer && updateOffer.version));
      break;
    case 'dismiss':
    case 'background':
    case 'close':
      if (!settleUpdatePrompt('later')) updateWindowInstance().close();
      break;
    case 'cancel':
      cancelUpdateDownload();
      break;
    case 'install-now':
      installHeldUpdateNow();
      break;
    case 'notes':
      openReleasePage(updateOffer && updateOffer.version);
      break;
    default:
      debug.log(`[updater] unknown update window action ${id}`);
  }
}

// "Install now" on an update held back by a running game: the click is the consent the hold was
// waiting for, so the install proceeds even with the game still open.
function installHeldUpdateNow() {
  const info = pendingInstallPrompt;
  if (!info) return;
  pendingInstallPrompt = null;
  updateAcceptedByUser = true;
  promptDownloadedUpdate(info);
}

// The size of the installer the update downloads (the largest file of the release feed).
function updateDownloadSize(info) {
  return ((info && info.files) || []).reduce((largest, file) => Math.max(largest, Number(file && file.size) || 0), 0);
}

/*
  Dev only (tools/aw-probe.ps1 Offer): a dev run never checks for updates, so this walks the real
  offer path - notification, tray dot, update window - with the two latest real release notes, as if
  the user had skipped them. Accepting it fails at the download: there is nothing to download.
*/
async function offerFakeUpdate(version) {
  if (app.isPackaged) return;
  let releaseNotes = null;
  try {
    const response = await fetch(`${links.releases}.atom`);
    if (!response.ok) throw new Error(`releases feed HTTP ${response.status}`);
    releaseNotes = require('../util/releaseFeed.js').releaseNotesFromFeed(await response.text(), 2);
  } catch (err) {
    debug.log(`[updater] fake offer without notes: ${err.message || err}`);
  }
  debug.log(`[updater] dev: offering a fake ${version}`);
  getUpdater().emit('update-available', { version, releaseNotes, files: [] });
}

function clearUpdateDownloadProgress() {
  updateProgressLogged = -1;
  updateDownloadCancellation = null;
  if (currentUpdateStatus.phase === 'idle') return;
  setUpdateStatus({ type: 'reset' });
}

/* Start/restart the download, keeping its cancellation token: electron-updater aborts cleanly on
   cancel, which is what makes an in-app Cancel button possible instead of quitting the app. */
function startUpdateDownload(version) {
  updateProgressLogged = -1;
  setUpdateStatus({ type: 'download-started', version });
  const token = newCancellationToken();
  updateDownloadCancellation = token;
  return getUpdater().downloadUpdate(token).catch((err) => {
    // A cancellation is not a failure; the 'update-cancelled' listener already cleared the state.
    if (token.cancelled) return;
    // A checksum mismatch is handled entirely by the 'error' listener, which clears the cache and
    // retries once instead of surfacing the raw failure immediately.
    if (!isChecksumMismatchError(err)) notifyUpdateError(`download failed: ${summarizeUpdaterError(err)}`);
  });
}

// Null when the user cancelled meanwhile. The window already shows the download, so the click is seen.
async function refreshAcceptedOffer(info, checkedAt) {
  const channel = checkedUpdateChannel;
  const token = newCancellationToken();
  setUpdateStatus({ type: 'download-started', version: info.version });
  updateDownloadCancellation = token;
  refreshingAcceptedOffer = true;
  try {
    const update = await latestForAcceptedOffer({ info, checkedAt, check: checkForUpdates, log: (message) => debug.log(`[updater] ${message}`) });
    // The old offer is still verified against the channel it came from.
    if (update === info) checkedUpdateChannel = channel;
    if (!token.cancelled) return update;
  } finally {
    refreshingAcceptedOffer = false;
  }
  updateDownloading = false;
  updateAcceptedByUser = false;
  clearUpdateDownloadProgress();
  return null;
}

// True when there was a download to stop. The state itself is cleared by 'update-cancelled'.
function cancelUpdateDownload() {
  const token = updateDownloadCancellation;
  if (!token || token.cancelled) return false;
  debug.log('[updater] cancelling the download at the user request');
  try {
    token.cancel();
  } catch (err) {
    debug.log(`[updater] could not cancel the download: ${err.message || err}`);
    return false;
  }
  return true;
}

function notifyUpdateError(message) {
  debug.log(`[updater] ${message}`);
  // No network on an automatic check (a PC waking up, Wi-Fi down): the next check retries, so
  // there is nothing to tell. A check the user asked for, a download, or an update already waiting
  // to install keep the usual report.
  if (silencedOfflineFailure({ message, manual: manualUpdateCheckPending, phase: currentUpdateStatus.phase, silencedMessage: offlineCheckMessage })) {
    offlineCheckMessage = message;
    if (currentUpdateStatus.phase === 'checking') setUpdateStatus({ type: 'reset' });
    return;
  }
  updateProgressLogged = -1;
  updateDownloadCancellation = null;
  setUpdateStatus({ type: 'error', message });
  updateDownloading = false;
  updateAcceptedByUser = false;
  manualUpdateResult = 'error';
  manualUpdateCheckPending = false;
  if (updaterErrorNotified || !getTray()) return;
  updaterErrorNotified = true;
  showBalloon('warning', t('update-check-failed-detail', 'Update check failed: {message}', 'Échec de la vérification des mises à jour : {message}', { message }));
}

// A finished download that cannot install yet. Held-back updates used to be silent, so the only
// thing the user could observe was an update that downloaded on every check and never arrived.
function notifyUpdateHeldBack(version) {
  showBalloon(
    'info',
    t(
      'update-ready-after-game',
      'Version {version} is ready and will be installed once the running game is closed.',
      'La version {version} est prête et sera installée une fois le jeu en cours fermé.',
      { version }
    )
  );
}

// Wipes the electron-updater cache directory (differential-download base + pending/ download) and
// resets its in-memory record. Shared by checksum-mismatch recovery and Settings > Advanced.
async function clearUpdaterCacheDir() {
  const helper = await getUpdater().getOrCreateDownloadHelper();
  return clearCacheDirForHelper(helper, {
    onHelperClearError: (err) => debug.log(`[updater] could not reset the download helper state: ${err.message || err}`),
  });
}

/*
  Signature and hash check of a downloaded installer, independent of electron-updater: it only
  verifies freshly downloaded files, while a cached one is reused after a feed SHA-512 comparison.
  A missing publisher configuration is a refusal, never a pass.
*/
async function checkPendingInstaller(file, expectedDigest) {
  let publisherNames = [];
  try {
    const config = await getUpdater().configOnDisk.value;
    publisherNames = [].concat((config && config.publisherName) || []);
  } catch (err) {
    debug.log(`[updater] could not read the update publisher: ${err.message || err}`);
  }
  return verifyPendingInstaller({
    file,
    publisherNames,
    expectedDigest,
    // The channel the offer came from, as electron-updater's own check: a nightly is signed by the nightly key.
    verify: (names, target) => verifyUpdateCodeSignature(names, target, (message) => debug.log(message), { channel: checkedUpdateChannel }),
  });
}

// An installer that failed the check must not be offered again by the next launch's cache.
async function rejectPendingInstaller(file, reason) {
  verifiedInstaller = null;
  pendingInstallPrompt = null;
  try {
    const helper = await getUpdater().getOrCreateDownloadHelper();
    await helper.clear();
  } catch (err) {
    debug.log(`[updater] could not reset the download helper state: ${err.message || err}`);
  }
  if (file) await fs.promises.rm(file, { force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
  notifyUpdateError(`update not installed: ${reason}`);
}

// The one automatic retry (cache cleared, full download re-attempted) also failed: this is no
// longer a corrupted-cache problem, so stop being quiet about it and offer a manual way out.
async function notifyChecksumRecoveryFailed(message, cacheDir) {
  debug.log(`[updater] retry after clearing the update cache also failed: ${message}`);
  clearUpdateDownloadProgress();
  updateDownloading = false;
  manualUpdateResult = 'error';
  manualUpdateCheckPending = false;
  if (updatePromptOpen) return; // a real dialog is already up; do not stack another one on top
  updatePromptOpen = true;
  try {
    const { response } = await dialog.showMessageBox({
      type: 'error',
      title: t('achievement-watcher', 'AW Next'),
      message: t(
        'update-retry-failed-message',
        'The update still failed after clearing the cached files in {folder}.',
        'La mise à jour a encore échoué après avoir vidé les fichiers en cache dans {folder}.',
        { folder: cacheDir }
      ),
      detail: t(
        'update-retry-failed-detail',
        'This is likely a network or release problem, not something clearing the cache can fix. You can download and install the update manually from the release page.',
        'Il s’agit probablement d’un problème réseau ou lié à la publication, que vider le cache ne peut pas résoudre. Vous pouvez télécharger et installer la mise à jour manuellement depuis la page de version.'
      ),
      buttons: [t('open-release-page', 'Open Release Page', 'Ouvrir la page de version'), t('ok', 'OK', 'OK')],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 0) shell.openExternal(links.releases).catch(() => {});
  } catch (err) {
    debug.log(`[updater] could not show the recovery-failed dialog: ${err.message || err}`);
  } finally {
    updatePromptOpen = false;
  }
}

async function pruneInstalledPendingUpdateOnce() {
  if (pendingUpdatePruned || isPortableBuild) return;
  pendingUpdatePruned = true;
  try {
    const helper = await getUpdater().getOrCreateDownloadHelper();
    const result = await pruneInstalledPendingUpdate(helper.cacheDirForPendingUpdate, app.getVersion());
    if (result.removed) debug.log(`[updater] removed the already installed ${result.version} from the update cache`);
  } catch (err) {
    debug.log(`[updater] could not tidy the update cache: ${err.message || err}`);
  }
}

const currentUpdateChannel = () => updateChannel.normalizeChannel(generalSettings().updateChannel, app.getVersion());

// Settings > Update channel is read again before every check, so a change applies to the next one.
function applyUpdateChannel(autoUpdater) {
  checkedUpdateChannel = currentUpdateChannel();
  const settings = updateChannel.updaterSettings(checkedUpdateChannel, app.getVersion());
  autoUpdater.channel = settings.channel;
  // Set after the channel, whose setter turns downgrades on by itself.
  autoUpdater.allowPrerelease = settings.allowPrerelease;
  autoUpdater.allowDowngrade = settings.allowDowngrade;
  return autoUpdater;
}

// The 'error' listener already reported a missing Linux feed as "up to date"; its rejection is no failure.
function checkForUpdates() {
  return applyUpdateChannel(getUpdater())
    .checkForUpdates()
    .catch((err) => {
      if (!isMissingLinuxFeed(err)) throw err;
    });
}

/*
  One silent check: the refresh pass's "updates" step, a channel switch, or the end of a game that
  held an offer back. A failure rejects, so the pass tries again at its next run.
*/
function runUpdateCheck() {
  if (!app.isPackaged) return Promise.resolve();
  if (updatePromptOpen) {
    remindPendingUpdateOffer();
    return Promise.resolve();
  }
  // Do not interrupt a running game with a modal update dialog; its end asks again.
  if (isGameRunning()) {
    debug.log('[updater] check deferred: a game is running');
    updateHeldForGame = true;
    return Promise.resolve();
  }
  return pruneInstalledPendingUpdateOnce()
    .then(() => checkForUpdates())
    .then(() => {
      updaterErrorNotified = false; // a healthy check clears the "already told the user" flag
    })
    .catch((err) => {
      notifyUpdateError(summarizeUpdaterError(err));
      throw err;
    });
}

function scheduleUpdateCheck(delayMs) {
  clearTimeout(updateCheckTimer);
  updateCheckTimer = setTimeout(() => {
    updateCheckTimer = null;
    runUpdateCheck().catch(() => {});
  }, delayMs);
}

// The last game has ended: what it held back is taken up again.
function noteGameEnded() {
  if (!app.isPackaged) return;
  lastGameEndedAt = Date.now();

  // Reopen a completed download prompt after the game ends.
  if (pendingInstallPrompt) {
    const info = pendingInstallPrompt;
    pendingInstallPrompt = null;
    setTimeout(() => promptDownloadedUpdate(info), updateGate.INTERVALS.afterGame);
    return;
  }
  // An offer waiting for an answer is announced again; one held back by the game is asked for again.
  if (updatePromptOpen || updateHeldForGame) {
    updateHeldForGame = false;
    scheduleUpdateCheck(updateGate.INTERVALS.afterGame);
  }
}

// Manual update checks reuse the automatic prompt and notification flow.
async function checkForUpdatesManually() {
  if (!app.isPackaged) return { ok: false, error: 'dev-build' };
  // The offer is already waiting for an answer: bring it back rather than report a failed check.
  if (updatePromptOpen) {
    openUpdateWindow();
    return { ok: true, status: updateOffer ? 'available' : 'unknown' };
  }
  // A download is already running from an earlier "Download && Install": calling checkForUpdates()
  // again while electron-updater is mid-download re-fires update-available and stacks a second
  // downloadUpdate() on top of it, which is what corrupted the in-progress download. The window
  // that follows it comes back instead.
  if (updateDownloading) {
    openUpdateWindow();
    return { ok: false, error: 'download-in-progress' };
  }
  manualUpdateCheckPending = true;
  manualUpdateResult = null;
  updaterErrorNotified = false; // let a still-failing check re-notify even if it already did once
  // A manual check overrides a previous "later" choice.
  await clearUpdatePostpone();
  try {
    await checkForUpdates();
    // Give update events a short window to report the result.
    for (let i = 0; i < 20 && manualUpdateResult === null; i++) {
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    return { ok: true, status: manualUpdateResult || 'unknown' };
  } catch (err) {
    notifyUpdateError(err && err.message ? err.message : String(err));
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
}

// The download cache, for Settings > Advanced. A failure is told, not thrown: the caller has other caches to clear.
async function clearDownloadCache() {
  try {
    const helper = await getUpdater().getOrCreateDownloadHelper();
    const cacheDir = helper.cacheDir;
    let hadContents = false;
    try {
      const entries = await fs.promises.readdir(cacheDir);
      hadContents = entries.length > 0;
    } catch {
      hadContents = false; // the folder simply doesn't exist yet
    }
    await clearUpdaterCacheDir();
    return { updateFolder: cacheDir, updateCleared: hadContents, updateError: null };
  } catch (err) {
    debug.log(`[updater] could not clear the update cache: ${err.message || err}`);
    return { updateFolder: null, updateCleared: false, updateError: err && err.message ? err.message : String(err) };
  }
}

async function onUpdateAvailable(info) {
  // The accepted download goes on: a second offer would stack another download on it.
  if (updateDownloading) {
    debug.log(`[updater] ${info.version} found while an update is downloading`);
    return;
  }
  const checkedAt = Date.now();
  // A manifest that names the running version, or an older one, is not an update however it got
  // here - answer it as "up to date" before anything reports an update or downloads an installer.
  if (updateGate.isBlockedAsNotNewer(info.version, app.getVersion(), generalSettings())) {
    debug.log(`[updater] ignoring ${info.version}: not newer than the installed ${app.getVersion()}`);
    manualUpdateResult = 'uptodate';
    manualUpdateCheckPending = false;
    setUpdateStatus({ type: 'not-available' });
    return;
  }
  debug.log(`[updater] update available: ${info.version}`);
  manualUpdateResult = 'available';
  setUpdateStatus({ type: 'available', version: info.version });
  const manual = manualUpdateCheckPending;
  manualUpdateCheckPending = false; // the dialog below already answers a manual check
  // Claim the prompt BEFORE the first await. Checking here and setting the flag after loadConfig()
  // let two checks landing in the same tick (the periodic check racing the Settings button) both
  // walk past the guard and stack two dialogs on the user.
  if (updatePromptOpen) {
    debug.log('[updater] a prompt is already open; ignoring duplicate update-available');
    return;
  }
  updatePromptOpen = true;
  try {
    await offerUpdate(info, { manual, checkedAt });
  } finally {
    updatePromptOpen = false;
  }
}

async function offerUpdate(info, { manual, checkedAt }) {
  try {
    await loadConfig();
  } catch (err) {
    debug.log(`[updater] config load failed before prompt: ${err.message || err}`);
  }
  if (shouldSuppressUpdatePrompt(info.version, { manual })) return;
  // A game can start between the check being fired and this handler running, and a manual check
  // is a deliberate request that should still answer. Nothing is recorded - the offer is only
  // held back, and the game-exit signal brings it straight back.
  if (!manual && isGameRunning()) {
    debug.log(`[updater] version ${info.version} held back: a game is running`);
    updateHeldForGame = true;
    return;
  }
  // The release notes travel with the offer, so reading them no longer means leaving the
  // question for a browser and coming back to it.
  const translations = await fetchLocalizedNotes(String(appLanguage()));
  const offerOf = (update) => ({
    version: update.version,
    currentVersion: app.getVersion(),
    size: updateDownloadSize(update),
    notes: releaseNoteBlocks(update.releaseNotes, { translations, version: update.version }),
  });
  const offer = offerOf(info);
  if (isPortableBuild) {
    await offerPortableUpdate(offer, manual);
    return;
  }
  // No question: a running game still holds the install back (shouldHoldInstall).
  if (updateGate.autoInstallEnabled(generalSettings(), { offered: info.version, currentVersion: app.getVersion() })) {
    downloadUnasked(offer, manual);
    return;
  }
  // On the nightly channel the window opens once a day at most (updateGate.isNightlyOfferedToday).
  if (updateChannel.channelOfVersion(info.version) === 'nightly') {
    await applyGeneralPatch(updateGate.nightlyOfferPatch()).catch((err) => debug.log(`[updater] could not record the nightly offer: ${err.message || err}`));
  }
  const answer = await askAboutUpdate(offer, { manual });
  if (answer === 'install') await downloadAcceptedOffer(info, { manual, checkedAt, offerOf });
  else await declineOffer(info, answer);
}

function downloadUnasked(offer, manual) {
  debug.log(`[updater] downloading ${offer.version} on its own (automatic updates)`);
  updateOffer = offer;
  updateDownloading = true;
  updateAcceptedByUser = false;
  autoInstallInFlight = true;
  startUpdateDownload(offer.version);
  if (manual) openUpdateWindow();
}

async function downloadAcceptedOffer(info, { manual, checkedAt, offerOf }) {
  debug.log(`[updater] user accepted download of ${info.version}${manual ? ' (manual check)' : ''}`);
  autoInstallInFlight = false;
  updateDownloading = true;
  // The click is the explicit consent, regardless of whether the offer came from the periodic
  // check or Settings > Check for updates. A manual check alone must not silently install.
  updateAcceptedByUser = true;
  // The window stays open and follows the download it started.
  const update = await refreshAcceptedOffer(info, checkedAt);
  if (!update) return;
  if (update !== info) updateOffer = offerOf(update);
  startUpdateDownload(update.version);
}

async function skipVersion(version) {
  const config = getConfig();
  config.general.skippedVersion = version;
  try {
    await saveConfig(config, { keepMainOwnedKeys: false });
  } catch (err) {
    // Still skipped for this session: the window must not stay open on a click that worked.
    debug.log(`[updater] could not save the skipped version: ${err.message || err}`);
  }
}

async function declineOffer(info, answer) {
  if (answer === 'skip') {
    await skipVersion(info.version);
    debug.log(`[updater] version ${info.version} skipped by user`);
  } else {
    // "Later", and closing the window.
    await postponeUpdate(info.version);
  }
  closeUpdateOffer();
  setUpdateStatus({ type: 'reset' });
}

/*
  The portable ZIP learns about a release like the installed app does, but cannot install it: the
  offer is the release page. Opening it counts as "Later", or the periodic check would ask again
  while the new archive is still downloading in the browser.
*/
async function offerPortableUpdate(offer, manual) {
  const { version } = offer;
  const answer = await askAboutUpdate(offer, { manual });
  if (answer === 'skip') {
    await skipVersion(version);
    debug.log(`[updater] version ${version} skipped by user (portable)`);
  } else {
    if (answer === 'release') {
      debug.log(`[updater] portable build: opening the release page of ${version}`);
      openReleasePage(version);
    }
    await postponeUpdate(version);
  }
  closeUpdateOffer();
  setUpdateStatus({ type: 'reset' });
}

function onUpdateNotAvailable(info) {
  if (updateDownloading) return;
  debug.log(`[updater] current version is up to date (${info.version})`);
  manualUpdateResult = 'uptodate';
  // Without this the state machine stays on 'checking' and the title-bar chip shows "Checking..."
  // forever, since being up to date is the one outcome no other event follows.
  setUpdateStatus({ type: 'not-available' });
  if (!manualUpdateCheckPending || !getTray()) return;
  manualUpdateCheckPending = false;
  showBalloon('info', t('up-to-date', 'You are already using the latest version ({version}).', 'Vous utilisez déjà la dernière version ({version}).', { version: info.version }));
}

// The download can take minutes on a slow line and gives no sign of life otherwise: the window is
// usually closed (tray daemon) and the app never says it is busy. Every surface that can show it -
// the taskbar bar, the tray tooltip, the title-bar chip and Settings - is driven from the updater's
// own byte counter through the shared status, which throttles the broadcast to whole percents.
function onDownloadProgress(progress) {
  const percent = Math.max(0, Math.min(100, Number(progress && progress.percent) || 0));
  setUpdateStatus({
    type: 'progress',
    percent,
    bytesPerSecond: Number(progress && progress.bytesPerSecond) || 0,
    transferred: Number(progress && progress.transferred) || 0,
    total: Number(progress && progress.total) || 0,
  });
  // One line per 10% rather than per chunk, so the log stays readable.
  const step = Math.floor(percent / 10);
  if (step !== updateProgressLogged) {
    updateProgressLogged = step;
    const speed = Math.round((Number(progress && progress.bytesPerSecond) || 0) / 1024);
    debug.log(`[updater] downloading: ${percent.toFixed(0)}% (${speed} KB/s)`);
  }
}

// A download the user stopped is not a failure: leave no error on screen and no half state behind.
function onUpdateCancelled(info) {
  debug.log(`[updater] download of ${info && info.version} cancelled by the user`);
  updateDownloading = false;
  updateAcceptedByUser = false;
  clearUpdateDownloadProgress();
}

async function retryAfterChecksumMismatch(message) {
  checksumRetryInFlight = true;
  debug.log(`[updater] checksum mismatch (${message}); clearing the update cache and retrying the download once`);
  let cacheDir = '';
  try {
    cacheDir = await clearUpdaterCacheDir();
    debug.log(`[updater] update cache cleared: ${cacheDir}`);
  } catch (clearErr) {
    debug.log(`[updater] could not clear the update cache: ${clearErr.message || clearErr}`);
  }
  try {
    const token = newCancellationToken();
    updateDownloadCancellation = token;
    updateProgressLogged = -1;
    setUpdateStatus({ type: 'download-started', version: currentUpdateStatus.version });
    await getUpdater().downloadUpdate(token);
    updaterErrorNotified = false; // the retry succeeded; let a future failure notify again
  } catch (retryErr) {
    if (updateDownloadCancellation && updateDownloadCancellation.cancelled) return;
    await notifyChecksumRecoveryFailed(summarizeUpdaterError(retryErr), cacheDir);
  } finally {
    checksumRetryInFlight = false;
  }
}

function onUpdaterError(err) {
  if (refreshingAcceptedOffer) return;
  const message = summarizeUpdaterError(err);
  if (isMissingLinuxFeed(err)) {
    debug.log(`[updater] the latest release has no Linux build (${message})`);
    getUpdater().emit('update-not-available', { version: app.getVersion() });
    return;
  }
  // The recovery below re-runs downloadUpdate(), which only means anything while a download is
  // actually in flight. Outside one there is no update info to download and the retry can only
  // fail with "Please check update first", so a stray checksum error stays an ordinary error.
  if (isChecksumMismatchError(err) && updateDownloading) {
    if (checksumRetryInFlight) {
      // The retry's own downloadUpdate() rejection is already handled by the retry itself;
      // this is electron-updater's duplicate 'error' emission for that same second failure.
      return;
    }
    retryAfterChecksumMismatch(message);
    return;
  }
  notifyUpdateError(message);
}

async function onUpdateDownloaded(info) {
  updateDownloading = false;
  updateProgressLogged = -1;
  updateDownloadCancellation = null;
  if (updateIsSignedInstaller) {
    // A cache hit skips electron-updater's own signature check, so every downloaded file is checked here.
    const checked = await checkPendingInstaller(info.downloadedFile, null);
    if (!checked.ok) {
      await rejectPendingInstaller(info.downloadedFile, checked.reason);
      return;
    }
    verifiedInstaller = { file: info.downloadedFile, digest: checked.digest };
  }
  setUpdateStatus({ type: 'downloaded', version: info.version });
  promptDownloadedUpdate(info);
}

function registerUpdaterEvents(autoUpdater) {
  autoUpdater.on('checking-for-update', () => {
    debug.log('[updater] checking for updates');
    offlineCheckMessage = '';
    setUpdateStatus({ type: 'checking' });
  });
  autoUpdater.on('update-available', onUpdateAvailable);
  autoUpdater.on('update-not-available', onUpdateNotAvailable);
  autoUpdater.on('download-progress', onDownloadProgress);
  autoUpdater.on('update-cancelled', onUpdateCancelled);
  autoUpdater.on('error', onUpdaterError);
  autoUpdater.on('update-downloaded', onUpdateDownloaded);
}

async function promptDownloadedUpdate(info) {
  // "Download && Install" was already explicit consent. Once downloaded, run the NSIS upgrade and
  // relaunch AW; settings/user data live outside the install directory and survive.
  if (updateGate.shouldHoldInstall({ gameRunning: isGameRunning(), acceptedByUser: updateAcceptedByUser })) {
    debug.log(`[updater] upgrade to ${info.version} held back: a game is running`);
    pendingInstallPrompt = info;
    setUpdateStatus({ type: 'held', version: info.version });
    // Saying nothing here is what made this look like a broken updater: the download completes,
    // the install never happens, and the next check offers the same version again.
    notifyUpdateHeldBack(info.version);
    return;
  }
  pendingInstallPrompt = null;
  updateAcceptedByUser = false;
  await startUpdateInstall(info);
}

/*
  electron-updater swaps the AppImage file, then would start the new one as a child of this process,
  which keeps the old version mounted as long as the new one runs. It only swaps the file here, and
  the new version starts once this process has exited.
*/
function installAppImageUpdate(version) {
  const updater = getUpdater();
  const current = process.env.APPIMAGE;
  let next = current;
  const renamed = (file) => {
    next = file;
  };
  // electron-updater deletes the current AppImage before it moves the new one in.
  const kept = current ? appImageRelaunch.keepPrevious(current) : '';
  if (!kept) debug.log('[updater] the current version could not be kept beside the new one');
  // Emitted by electron-updater only once the file is in place, right before it quits the app.
  // Switches such as --password-store carry over; like the Windows installer, the new version opens its window.
  const args = appImageRelaunch.carriedSwitches();
  const relaunch = () => {
    // In Game Mode systemd runs AW as a unit and kills a relaunch from here with it: the unit restarts.
    const autostart = require('../util/linuxAutostart.js');
    if (autostart.runsAsUnit() && autostart.restartUnitWith(next, { args: require('./ipc.js').startupArgs() })) {
      debug.log(`[updater] the systemd unit restarts AW from ${next}`);
      return;
    }
    appImageRelaunch.launchAfterExit(next, { args, replaced: kept ? current : '', version });
  };
  const undo = () => {
    require('electron').autoUpdater.removeListener('before-quit-for-update', relaunch);
    try {
      if (kept && appImageRelaunch.restorePrevious(current, next)) debug.log('[updater] the install failed, the current version is back in place');
    } catch (err) {
      debug.log(`[updater] the current version could not be put back, it is kept as ${kept}: ${err.message || err}`);
    }
  };
  updater.once('appimage-filename-updated', renamed);
  updater.once('error', undo);
  require('electron').autoUpdater.once('before-quit-for-update', relaunch);
  // The swap runs inside this call, and so does the 'error' it may end on.
  updater.quitAndInstall(true, false);
  updater.removeListener('error', undo);
  updater.removeListener('appimage-filename-updated', renamed);
}

// Last look before the installer runs: the same file, byte for byte, still signed by a pinned key.
async function installerStillVerified() {
  const held = verifiedInstaller;
  const sameFile = held && path.normalize(String(getUpdater().installerPath || '')).toLowerCase() === path.normalize(held.file).toLowerCase();
  const checked = sameFile
    ? await checkPendingInstaller(held.file, held.digest)
    : { ok: false, reason: 'the installer to run is not the one that was verified' };
  if (!checked.ok) {
    await rejectPendingInstaller(held && held.file, checked.reason);
    return false;
  }
  return true;
}

// The installer reopens AW when it succeeds; when it gives up, this guard does.
function startWindowsInstaller(silent) {
  const alert = {
    title: t('update-failed-title', 'The update did not complete', "La mise à jour n'a pas abouti"),
    body: t(
      'update-guard-failed-body',
      'AW Next could not be started again after the update. Download the installer from the page that opens and run it: your games and settings are kept.',
      "AW Next n'a pas pu redémarrer après la mise à jour. Télécharge l'installateur sur la page qui s'ouvre et lance-le : tes jeux et tes réglages sont conservés."
    ),
    url: links.releases,
  };
  const dir = app.getPath('userData');
  const logsDir = path.join(dir, 'logs');
  const guarded = startInstallRelaunchGuard({ installer: getUpdater().installerPath, args: mainWindowHidden() ? ['--hidden'] : [], dir, logsDir, alert });
  if (!guarded) debug.log('[updater] the relaunch guard could not start; the installer alone reopens AW');
  getUpdater().quitAndInstall(silent, true);
}

/*
  Hand over to the installer without the app simply vanishing.

  quitAndInstall() closes every window and spawns the NSIS installer. Run silently (/S) that
  installer has no window at all, so for several seconds the machine shows nothing: AW is gone,
  nothing has replaced it, and the honest reading is that it crashed. Two things fix that, and
  both are needed:

    - the installer runs with its own progress page (build/installer.nsh skips the license,
      directory, install-mode and finish pages for an --updated run), so a real window appears and
      stays until the new version is launched. This is NSIS's own UI, not a reimplementation of it;
    - before quitting, the app says what is about to happen on every surface it still owns (the
      title-bar chip, the tray balloon, the taskbar's indeterminate bar) and waits long enough for
      that to be seen, so the gap between the last AW frame and the first installer frame is
      explained rather than blank.

  `general.silentUpdateInstall` restores the old windowless behaviour for anyone who wants it.
*/
async function startUpdateInstall(info) {
  const automatic = autoInstallInFlight;
  autoInstallInFlight = false;
  const silent = automatic || !!generalSettings().silentUpdateInstall;
  setUpdateStatus({ type: 'installing', version: info.version });
  debug.log(`[updater] installing ${info.version} (${silent ? 'silent' : 'with the installer progress window'}${automatic ? ', automatic' : ''}) and restarting`);
  if (automatic) {
    try {
      await applyGeneralPatch(updateGate.autoInstallPatch(info.version, { hidden: mainWindowHidden() }));
    } catch (err) {
      debug.log(`[updater] could not note the automatic install: ${err.message || err}`);
    }
  } else {
    showBalloon(
      'info',
      t(
        'update-installing-detail',
        'Installing version {version}. AW Next closes and reopens on its own - this takes a few seconds.',
        'Installation de la version {version}. AW Next se ferme et se rouvre tout seul, cela prend quelques secondes.',
        { version: info.version }
      )
    );
  }
  // Long enough for the chip and the balloon to paint before the windows go away, short enough
  // that nobody experiences it as a hang. A failure to wait must never block the install.
  await new Promise((resolve) => setTimeout(resolve, INSTALL_HANDOVER_MS));
  if (updateIsSignedInstaller && !(await installerStillVerified())) return;
  try {
    if (process.platform === 'linux') installAppImageUpdate(info.version);
    else startWindowsInstaller(silent);
  } catch (err) {
    // The installer could not be started at all: say so rather than sitting on "installing".
    notifyUpdateError(`could not start the installer: ${err.message || err}`);
  }
}

ipcMain.handle('check-for-updates', checkForUpdatesManually);
/* Current updater state for a window that just loaded: the broadcast alone is not enough, a download
   can finish while the app sat in the tray with nobody listening yet. */
ipcMain.handle('get-update-status', () => currentUpdateStatus);
// The title-bar chip opens the offer, and brings the update window back after "Continue in the background".
ipcMain.handle('open-update-window', () => {
  showUpdateOffer();
  return Boolean(updateWindow && updateWindow.isOpen());
});
// Stop a download in flight. Answers whether there was one, so the UI can drop a Cancel button that
// raced the download finishing instead of leaving it there doing nothing.
ipcMain.handle('cancel-update-download', () => ({ ok: cancelUpdateDownload() }));

module.exports = {
  register,
  getUpdateStatus: () => currentUpdateStatus,
  isDownloading: () => updateDownloading || checksumRetryInFlight,
  updateAvailableLabel,
  showUpdateOffer,
  applyUpdateProgressToWindow,
  runUpdateCheck,
  currentUpdateChannel,
  checkNewChannel: () => scheduleUpdateCheck(CHANNEL_SWITCH_CHECK_MS),
  noteGameEnded,
  takeAutoInstallNote,
  announceInstallOutcome,
  forgetReplacedAppImage,
  clearDownloadCache,
  offerFakeUpdate,
};
