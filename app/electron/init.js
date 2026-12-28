'use strict';

/*
  Boot timeline. Everything before the renderer was unmeasured: the log opened at "renderer modules
  loaded", so a slow start could only ever be blamed on the part that already reported itself. Each
  mark is the milliseconds since this process was spawned, so Electron's own runtime init (the time
  before this file runs at all) shows up as the first one.
*/
const bootMarks = [];
function bootMark(label) {
  bootMarks.push([label, Math.round(process.uptime() * 1000)]);
}
function bootTimeline() {
  return bootMarks.map(([label, at]) => `${label} ${at}ms`).join(', ');
}
bootMark('electron');

// First thing on Linux: a start without a display (systemd, Game Mode) borrows Steam's, and a Wayland
// session hands this start over to a copy running through XWayland.
const linuxSession = require('../util/linuxSession.js');
const soloCounts = require('../util/soloCounts.js');
const soloPlatinum = require('../parser/soloPlatinum.js');
const inheritedDisplay = process.env.DISPLAY;
// Linux only: <userData>/startup-session.log says how this start went, before any logger exists.
const startupJournal = linuxSession.createStartupJournal();
if (process.platform === 'linux') startupJournal('platform:session:start', linuxSession.sessionFacts());
if (!linuxSession.adoptSteamDisplay()) {
  startupJournal('platform:session:no-display', {});
  console.error('[display] no display to run on and no Steam client to take one from');
  process.exit(1);
}
if (linuxSession.restartThroughXWayland({ report: startupJournal })) process.exit(0);

const path = require('path');
// Before anything is started: every child, and what it starts in turn, inherits this folder.
const leftInstallFolder = require('../util/workingFolder.js').leaveInstallFolder();
const { app } = require('electron');
// The GPU process does not see a DISPLAY set this late; without the switch it cannot present a frame.
if (process.platform === 'linux' && process.env.DISPLAY !== inheritedDisplay) app.commandLine.appendSwitch('display', process.env.DISPLAY);
const { APP_DATA_DIR_NAME } = require('../util/userDataPath.js');
const { portableUserDataDir } = require('../util/portableMode.js');
const { migrateLegacyUserData, migrateAw3UserData, migrateSouvenirFolder, retargetBackupIndex } = require('../util/migrateUserData.js');
const stylizedArtwork = require('../util/stylizedArtwork.js');
const { removeLegacyScreenCapture } = require('../util/legacyScreenCapture.js');
const { deriveWatchdogState, resolveWatchdogState } = require('../util/watchdogState.js');
const { sweepStaleWatchdog } = require('../util/staleWatchdog.js');
const links = require('../util/links.js');
const { isAppFileUrl } = require('../util/externalLink.js');
const { createNetworkCircuit, isSteamTransportFailure } = require('../util/networkCircuit.js');
const { createRequestGate, isThrottleStatus } = require('../util/httpThrottle.js');
const sgdbAssetCache = require('../util/sgdbAssetCache.js');
const { toAccelerator, acceleratorAliases } = require('../util/hotkeyAccelerator.js');
const { createOverlayResizer } = require('./overlayResize.js');
const linuxOverlay = require('../util/linuxOverlayWindow.js');
const { createOverlayAchievementActions } = require('./overlayAchievementActions.js');
app.setName('Achievement Watcher');
// Keep 3.x data separate from the legacy folder; --user-data-dir still overrides it for tests.
const cliUserDataDir = (() => {
  try {
    const argv = process.argv.slice(1);
    const eq = argv.find((a) => a.startsWith('--user-data-dir='));
    if (eq) return eq.slice('--user-data-dir='.length);
    const i = argv.indexOf('--user-data-dir');
    return i >= 0 && argv[i + 1] ? argv[i + 1] : '';
  } catch {
    return '';
  }
})();
const packagedPortableUserDataDir = portableUserDataDir({ execPath: process.execPath, isPackaged: app.isPackaged });
const isPortableBuild = !!packagedPortableUserDataDir;
// Only the Windows installer is Authenticode-signed. An AppImage update is trusted through the
// SHA-512 in latest-linux.yml, which electron-updater checks on download and on cache reuse.
const updateIsSignedInstaller = process.platform === 'win32' && !isPortableBuild;
app.setPath('userData', cliUserDataDir || packagedPortableUserDataDir || path.join(app.getPath('appData'), APP_DATA_DIR_NAME));
// A restored profile is swapped in here, before the migrations and before anything reads the data
// folder. The result waits in result.json until the UI has shown it.
require('../util/profileRestore.js').applyPendingRestore(app.getPath('userData'));
// Import forward along the data-folder chain, newest source first: each hop is a no-op once the
// destination already holds AW configuration, so a user coming straight from 1.6.8 still gets their data.
// A portable archive starts isolated on purpose and never imports the installed app's profile.
if (!isPortableBuild) {
  migrateAw3UserData(app.getPath('userData'));
  migrateLegacyUserData(app.getPath('userData'));
  migrateSouvenirFolder(app.getPath('userData'));
}
// Runs on every start: folders migrated before this existed still hold a restore-point index
// pointing at their old location. Idempotent, a repointed entry is skipped next time.
retargetBackupIndex(app.getPath('userData'));
stylizedArtwork.removeOldStylized(app.getPath('userData'));
// One-time: drop the Xbox covers an older build overwrote with a tinted page background. They are
// downloaded artwork, so the next scan fetches them again by itself. Runs before the logger exists,
// and records what it removed in its own marker file instead.
stylizedArtwork.purgeTintedXboxCovers(app.getPath('userData'));
// Drops the screen grabber 3.11.0 and earlier compiled into %TEMP%, which antivirus engines flag.
const legacyScreenCapture = removeLegacyScreenCapture();
const HTTP_DISK_CACHE_BYTES = 64 * 1024 * 1024;
// Keep GPU acceleration enabled, but avoid Chromium background services AW does not use in tray mode.
for (const sw of ['disable-extensions', 'disable-component-extensions-with-background-pages', 'disable-default-apps', 'disable-background-networking', 'disable-accelerated-video-decode']) {
  app.commandLine.appendSwitch(sw);
}
// Bound heap growth while the app sits in the tray: the renderer's measured heap stays near 20 MB,
// so a 192 MB ceiling makes V8 collect earlier instead of letting every process grow toward 256 MB.
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=192');
// Chromium sizes its HTTP cache from free disk space and had reached 181 MB, almost all of it pictures
// AW Next already keeps in its own stores (steam_cache, covers). Applies to every session, partitions
// included.
app.commandLine.appendSwitch('disk-cache-size', String(HTTP_DISK_CACHE_BYTES));
const { BrowserWindow, dialog, session, shell, ipcMain, globalShortcut, Tray, Menu, nativeImage, Notification } = require('electron');
const os = require('os');
  const { verifyUpdateCodeSignature } = require('../util/updateSignature.js');
  const updateChannel = require('../util/updateChannel.js');
  const { withScrapeLease } = require('../util/scrapeLease.js');
  const steamSchemaFetch = require(path.join(__dirname, '../util/steamSchemaFetch.js'));
  const { clampWindowBoundsToWorkArea, fitWindowBoundsToWorkArea } = require('../util/windowBounds.js');
  const { resolveMainWindowState, buildMainWindowState, mainWindowStateChanged } = require('../util/mainWindowState.js');

/*
  electron-updater is 159 files and about 1.7 s of a cold start - the single largest thing this
  process read before it could put a window on screen, for a check that happens eight seconds after
  launch at the earliest and never happens at all outside a packaged build. It loads on the first
  call below, and configures itself and its listeners then.
*/
let updaterModule = null;
// Assigned once the startup block below has run; there is nothing to register before that.
let registerUpdaterEvents = null;

function getUpdater() {
  if (!updaterModule) {
    updaterModule = require('electron-updater');
    const { autoUpdater } = updaterModule;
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
    if (registerUpdaterEvents) registerUpdaterEvents(autoUpdater);
  }
  return updaterModule.autoUpdater;
}

function newCancellationToken() {
  getUpdater();
  return new updaterModule.CancellationToken();
}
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
// How long the "installing" state stays on screen before the windows close. Covers one paint plus
// the tray balloon; anything shorter and the app disappears before it has finished saying why.
const INSTALL_HANDOVER_MS = 1200;
const THEME_WAIT_MS = 1500;
// Number of games currently reported by the monitor.
let gamesRunning = 0;
const isGameRunning = () => gamesRunning > 0;
// The refresh pass (util/refreshPass.js), started once the app is ready.
let refreshPass = null;
const GAME_END_PREFETCH_DELAY_MS = 15 * 1000;
let lastGameEndedAt = 0;
let updateOfferAnnouncedAt = 0;
// A completed update waiting for the current game to end.
let promptDownloadedUpdate = null;
let pendingInstallPrompt = null;

const updateGate = require(path.join(__dirname, '../util/updateGate.js'));
const { resolveSteamMetadata } = require(path.join(__dirname, '../util/steamMetadata.js'));
const sourceIdentity = require(path.join(__dirname, '../util/sourceIdentity.js'));
const dataLayout = require(path.join(__dirname, '../util/dataLayout.js'));
const { isChecksumMismatchError, isMissingLinuxFeed, silencedOfflineFailure, summarizeUpdaterError } = require(path.join(__dirname, '../util/updateChecksum.js'));
const { verifyPendingInstaller } = require(path.join(__dirname, '../util/pendingInstallerGuard.js'));
const appImageRelaunch = require(path.join(__dirname, '../util/appImageRelaunch.js'));
const { startInstallRelaunchGuard } = require(path.join(__dirname, '../util/installRelaunchGuard.js'));
const { clearUpdaterCacheDir: clearCacheDirForHelper } = require(path.join(__dirname, '../util/updateCacheClear.js'));
const { pruneInstalledPendingUpdate } = require(path.join(__dirname, '../util/updateCacheHousekeeping.js'));
const { releaseNoteBlocks } = require(path.join(__dirname, '../util/releaseNotes.js'));
const { fetchLocalizedNotes } = require(path.join(__dirname, '../util/localizedNotes.js'));
const { buildUpdateWindowView } = require(path.join(__dirname, '../util/updateWindowView.js'));
const { latestForAcceptedOffer } = require(path.join(__dirname, '../util/updateAccept.js'));
const { createUpdateWindow } = require(path.join(__dirname, 'updateWindow.js'));
const { clearSafeCaches } = require(path.join(__dirname, '../util/clearableCaches.js'));

async function applyGeneralPatch(patch) {
  if (!configJS) return;
  if (!configJS.general) configJS.general = {};
  Object.assign(configJS.general, patch);
  // This IS the writer of those keys, so it must not have them read back from disk over its patch.
  await settingsJS.save(configJS, { keepMainOwnedKeys: false });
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
  if (!configJS.general) configJS.general = {};
  const before = configJS.general.autoUpdate;
  if (before === on) return;
  const state = on ? 'on' : 'off';
  try {
    configJS.general.autoUpdate = on;
    await settingsJS.save(configJS);
    if (MainWin && !MainWin.isDestroyed()) MainWin.webContents.send('auto-update-changed', on);
    debug.log(`[updater] automatic updates turned ${state} from the update window`);
  } catch (err) {
    // Unsaved, so unchanged: the next save of anything else must not write it after all.
    configJS.general.autoUpdate = before;
    debug.log(`[updater] could not turn automatic updates ${state}: ${err.message || err}`);
  }
}

// What an automatic install left for this start, read once and then cleared.
async function takeAutoInstallNote() {
  const general = (configJS && configJS.general) || {};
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
  const icon = path.join(__dirname, '../resources/icon', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
  desktopNotifier()
    .notify({ title, body, icon }, () => openReleasePage(version))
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

// A user who asks for a check has just overruled their own "later".
async function clearUpdatePostpone() {
  try {
    const general = (configJS && configJS.general) || {};
    if (!general.updatePostponedVersion && !general.updatePostponedUntil) return;
    await applyGeneralPatch(updateGate.clearPostponePatch());
  } catch (err) {
    debug.log(`[updater] could not clear the postpone: ${err.message || err}`);
  }
}

function shouldSuppressUpdatePrompt(version, { manual = false } = {}) {
  const { suppress, reason } = updateGate.shouldSuppressUpdatePrompt((configJS && configJS.general) || {}, version, {
    manual,
    // Nothing that is not strictly newer than what is running may be offered or downloaded.
    currentVersion: app.getVersion(),
  });
  if (suppress) debug.log(`[updater] version ${version} not offered (${reason})`);
  return suppress;
}

/* One updater state, published to every window and mirrored on the taskbar/tray tooltip. State and
   transitions live in util/updateStatus.js (testable without a release); this half is plumbing only. */
const updateStatus = require(path.join(__dirname, '../util/updateStatus.js'));
let currentUpdateStatus = updateStatus.initialState();
let publishedUpdateStatus = null;
let updateProgressLogged = -1;
// Set for the length of one download so the user can stop it; cleared as soon as it ends.
let updateDownloadCancellation = null;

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
  applyUpdateProgressToWindow(MainWin);
  if (tray) {
    try {
      tray.setToolTip(trayTooltipFor(currentUpdateStatus));
    } catch {}
    rebuildTrayMenu();
  }
  if (!MainWin || MainWin.isDestroyed()) return;
  try {
    MainWin.webContents.send('update-status', currentUpdateStatus);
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
let updateWindow = null;
let updateOffer = null; // { version, currentVersion, size, notes } while an offer is on the table
let pendingUpdateAnswer = null;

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
  const lang = (configJS && configJS.achievement && configJS.achievement.lang) || 'english';
  const autoInstall = Boolean(configJS && configJS.general && configJS.general.autoUpdate === true);
  return buildUpdateWindowView({ status: currentUpdateStatus, offer: updateOffer, asking: Boolean(pendingUpdateAnswer), strings: updateWindowStrings(), portable: isPortableBuild, lang, autoInstall });
}

function updateWindowInstance() {
  if (!updateWindow) {
    const icon = path.join(__dirname, '../resources/icon', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
    updateWindow = createUpdateWindow({ onAction: onUpdateWindowAction, icon });
  }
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

const UPDATE_OFFER_NOTICE = 'update-offer';

// True when there was a question waiting for this answer.
function settleUpdatePrompt(answer) {
  const resolve = pendingUpdateAnswer;
  pendingUpdateAnswer = null;
  if (resolve) {
    // An answered offer leaves no toast behind asking the question again.
    if (cachedDesktopNotifier) cachedDesktopNotifier.dismiss(UPDATE_OFFER_NOTICE);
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
  const icon = path.join(__dirname, '../resources/icon', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
  const notice = {
    title: t('update-available', 'Update Available', 'Mise à jour disponible'),
    body: t(
      'update-available-notification',
      "Version {version} is available. Click to see what's new and update.",
      'La version {version} est disponible. Clique pour voir les nouveautés et mettre à jour.',
      { version }
    ),
    icon,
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
  if (!info || typeof promptDownloadedUpdate !== 'function') return;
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

// The failure of the current automatic check that was left unreported for lack of network.
let offlineCheckMessage = '';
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
  if (!updaterErrorNotified && tray) {
    updaterErrorNotified = true;
    try {
      tray.displayBalloon({
        iconType: 'warning',
        title: t('achievement-watcher', 'AW Next'),
        content: t('update-check-failed-detail', 'Update check failed: {message}', 'Échec de la vérification des mises à jour : {message}', { message }),
      });
    } catch {}
  }
}

// A finished download that cannot install yet. Held-back updates used to be silent, so the only
// thing the user could observe was an update that downloaded on every check and never arrived.
function notifyUpdateHeldBack(version) {
  if (!tray) return;
  try {
    tray.displayBalloon({
      iconType: 'info',
      title: t('achievement-watcher', 'AW Next'),
      content: t(
        'update-ready-after-game',
        'Version {version} is ready and will be installed once the running game is closed.',
        'La version {version} est prête et sera installée une fois le jeu en cours fermé.',
        { version }
      ),
    });
  } catch {}
}

// Wipes the electron-updater cache directory (differential-download base + pending/ download) and
// resets its in-memory record. Shared by checksum-mismatch recovery and Settings > Advanced.
async function clearUpdaterCacheDir() {
  const helper = await getUpdater().getOrCreateDownloadHelper();
  return clearCacheDirForHelper(helper, {
    onHelperClearError: (err) => debug.log(`[updater] could not reset the download helper state: ${err.message || err}`),
  });
}

// The installer that passed verification and the digest it had then; the install step re-checks both.
let verifiedInstaller = null;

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

// Once per run, on the first check (never at boot: it needs electron-updater loaded). Never fails
// the check itself - a folder that cannot be removed now is removed by the next download anyway.
let pendingUpdatePruned = false;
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

const currentUpdateChannel = () => updateChannel.normalizeChannel(configJS && configJS.general && configJS.general.updateChannel, app.getVersion());

// The channel of the last check: the offer it found is downloaded and verified against that one,
// even if Settings changed in between.
let checkedUpdateChannel = 'stable';
const CHANNEL_SWITCH_CHECK_MS = 2000;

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

// Record the runtime, paths, flags and display layout once for troubleshooting.
function logStartupDiagnostics() {
  const line = (label, value) => debug.log(`[diag] ${label}: ${value}`);
  try {
    const { node, electron, chrome, v8 } = process.versions;
    line('app', `${app.getName()} ${app.getVersion()} (${app.isPackaged ? (isPortableBuild ? 'portable' : 'packaged') : 'dev'}${manifest.config.debug ? ', debug' : ''})`);
    line('runtime', `electron ${electron} · chrome ${chrome} · node ${node} · v8 ${v8}`);
    line('os', `${os.type()} ${os.release()} ${process.arch} · ${os.cpus().length} cpu · ${Math.round(os.totalmem() / 1048576)} MB`);
    line('paths', `exe=${process.execPath}`);
    line('paths', `app=${app.getAppPath()}`);
    line('paths', `userData=${userData}`);
    if (leftInstallFolder) line('paths', `working folder moved out of the install folder to ${leftInstallFolder}`);
    line('argv', JSON.stringify(process.argv.slice(1)));
    line('flags', `hidden=${process.argv.includes('--hidden')} safeMode=${safeMode} gpuDisabled=${!!(manifest.config['disable-gpu'] || userDisableGpu || safeMode)}`);
    const general = (configJS && configJS.general) || {};
    line('settings', `lang=${(configJS && configJS.achievement && configJS.achievement.lang) || '?'} theme=${general.theme || '?'} closeToTray=${general.closeToTray !== false} startWithWindows=${general.startWithWindows !== false} keepWindowInMemory=${general.keepWindowInMemory === true}`);
    line('settings', `skippedVersion=${general.skippedVersion || 'none'} updatePostponed=${general.updatePostponedVersion || '-'}${general.updatePostponedUntil ? ' until ' + new Date(Number(general.updatePostponedUntil)).toISOString() : ''}`);
    // Access screen only after app readiness.
    const electronScreen = require('electron').screen;
    const primaryId = electronScreen.getPrimaryDisplay().id;
    for (const display of electronScreen.getAllDisplays()) {
      const { width, height } = display.size;
      const work = display.workAreaSize;
      line(
        'display',
        `${display.id}${display.id === primaryId ? ' (primary)' : ''} ${width}x${height} @${display.scaleFactor}x work=${work.width}x${work.height} rotation=${display.rotation}`
      );
    }
  } catch (err) {
    debug.log(`[diag] failed to collect startup diagnostics: ${err.message || err}`);
  }
}

// Chromium gives up on the GPU after a few crashes and paints everything on the CPU for the rest of
// the process life, which never heals until the app restarts. A virtual display driver that plugs and
// unplugs a monitor under a long-lived tray process (Parsec, a headset, a KVM switch) is enough to get
// there, and nothing says so: the window simply scrolls badly. Log the deaths, the display changes
// that cause them, and the moment compositing actually falls back.
function gpuCompositingState() {
  try {
    return app.getGPUFeatureStatus().gpu_compositing || 'unknown';
  } catch {
    return 'unknown';
  }
}

function watchGpuHealth() {
  let gpuDeaths = 0;
  let statusLogged = false;
  let sawAcceleration = false;
  let fallbackReported = false;
  const featureLine = () =>
    Object.entries(app.getGPUFeatureStatus())
      .map(([k, v]) => `${k}=${v}`)
      .join(' ');
  // The feature status is meaningless before a window has painted: with nothing on screen Chromium
  // has not brought up compositing yet and reports every feature as software. Sample it once the
  // first window has loaded, which in tray mode can be hours after startup.
  const logStatusOnce = () => {
    if (statusLogged) return;
    statusLogged = true;
    sawAcceleration = gpuCompositingState().startsWith('enabled');
    debug.log(`[gpu] ${featureLine()}`);
  };
  const later = (fn, ms) => {
    const timer = setTimeout(fn, ms);
    if (timer.unref) timer.unref();
  };
  app.on('browser-window-created', (event, win) => {
    win.webContents.once('did-finish-load', () => later(logStatusOnce, 3000));
  });
  // Only worth a warning once acceleration was seen working: losing it is the regression, never
  // having had it is the user's own setting or a machine without a usable GPU.
  const reportFallback = (why) => {
    if (!sawAcceleration || fallbackReported) return;
    const state = gpuCompositingState();
    if (state.startsWith('enabled')) return;
    fallbackReported = true;
    debug.warn(`[gpu] compositing fell back to "${state}" after ${why}; the window is painted on the CPU until the app is restarted`);
    debug.warn(`[gpu] ${featureLine()}`);
  };
  app.on('child-process-gone', (event, details) => {
    const { type, serviceName, name, reason, exitCode } = details;
    const who = serviceName || name || '';
    debug.log(`[gpu] child process gone: type=${type}${who ? ` (${who})` : ''} reason=${reason} exit=${exitCode}`);
    if (type !== 'GPU') return;
    gpuDeaths += 1;
    debug.warn(`[gpu] the GPU process has died ${gpuDeaths} time(s) this session`);
    // Chromium respawns it and settles the feature status a moment later, so read it late.
    later(() => reportFallback(`${gpuDeaths} GPU process death(s)`), 2000);
  });
  app.on('render-process-gone', (event, contents, details) => {
    debug.warn(`[gpu] renderer gone: reason=${details.reason} exit=${details.exitCode} url=${contents.getURL()}`);
  });
  // The usual trigger. A topology change on its own is harmless; it is only worth reading next to a
  // GPU death on the same timestamp.
  const electronScreen = require('electron').screen;
  const describe = (display) => `${display.id} ${display.size.width}x${display.size.height} @${display.scaleFactor}x`;
  electronScreen.on('display-added', (event, display) => debug.log(`[gpu] display added: ${describe(display)}`));
  electronScreen.on('display-removed', (event, display) => debug.log(`[gpu] display removed: ${describe(display)}`));
  electronScreen.on('display-metrics-changed', (event, display, changed) => {
    debug.log(`[gpu] display changed: ${describe(display)} (${changed.join(', ')})`);
  });
}

// Defer updates while games run and check again when the last one exits.
function setGameActivity(count) {
  const wasRunning = isGameRunning();
  gamesRunning = Math.max(0, Number(count) || 0);
  debug.log(`[game-activity] ${gamesRunning} game(s) running`);
  if (wasRunning === isGameRunning()) return;
  if (isGameRunning()) {
    // A game just started: whatever the daemon was holding in memory for its own housekeeping is
    // memory the game could use. Hand it back now rather than waiting for Windows to take it.
    scheduleIdleTrim('game-started');
    if (filePrefetch) filePrefetch.noteEviction();
    return;
  }
  // A little after the exit, once the game's memory is free again; skipped if another one started.
  const prefetchTimer = setTimeout(() => prefetchWindowFiles('game-ended'), GAME_END_PREFETCH_DELAY_MS);
  if (typeof prefetchTimer.unref === 'function') prefetchTimer.unref();
  // The last game just exited: run the scan held back during play now, instead of waiting out its
  // fifteen-minute tick. Above the isPackaged gate on purpose, that gate is only for update checks.
  bgAutoFixHeldTicks = 0;
  if (!MainWin) setTimeout(() => runBackgroundAutoFix('after-game'), 20 * 1000);
  // A refresh pass the game held back, or one now overdue, catches up.
  if (refreshPass) refreshPass.noteGameEnded();
  if (!app.isPackaged) return;
  lastGameEndedAt = Date.now();

  // Reopen a completed download prompt after the game ends.
  if (pendingInstallPrompt && typeof promptDownloadedUpdate === 'function') {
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
const { spawn } = require('child_process');
const { launchViaWindowsShell, isElevationDeclinedError } = require('../util/windowsShellLaunch.js');
const { lazyRequire } = require('../util/lazyRequire.js');
const fs = require('fs');
const ipc = require(path.join(__dirname, 'ipc.js'));
const { writeFileAtomicSync, readFileRetrySync, unlinkForce, removeTreeForce } = require(path.join(__dirname, '../util/replaceFile.js'));
const notificationSounds = require(path.join(__dirname, '../util/notificationSounds.js'));
const userThemes = require(path.join(__dirname, '../util/userThemes.js'));
const themeLayers = require(path.join(__dirname, '../util/themeLayers.js'));
const windowBackground = require(path.join(__dirname, '../util/windowBackground.js'));
const themeBoot = require(path.join(__dirname, '../util/themeBoot.js'));
const themePackage = lazyRequire(path.join(__dirname, '../util/themePackage.js'));
const overlayLocale = require(path.join(__dirname, '../util/overlayLocale.js'));
const rarityTiers = require(path.join(__dirname, '../util/rarityTiers.js'));
const presetLayer = require(path.join(__dirname, '../util/presetLayer.js'));
const sanEngine = lazyRequire(path.join(__dirname, '../util/sanEngine/index.js'));

// The "Rarity display" setting as the tier functions take it.
function currentRarityGrading() {
  return rarityTiers.gradingFrom(configJS && configJS.achievement);
}
const { resolveOverlayRequest } = require(path.join(__dirname, '../util/overlayRequest.js'));
const { readWindowArgs } = require(path.join(__dirname, '../util/windowArgs.js'));
const notificationBounds = require(path.join(__dirname, '../util/notificationBounds.js'));
const notificationInsets = require(path.join(__dirname, '../util/notificationInsets.js'));
const { insertSegoeFallback } = require(path.join(__dirname, '../util/segoeFallback.js'));

// Resolve main-process strings from the selected locale, with English/French fallback.
const { interpolate: localeInterpolate } = require(path.join(__dirname, '../locale/t.js'));
let mainLocaleCache = null;
function t(key, english, french, params) {
  const interpolate = (value) => localeInterpolate(value, params);
  try {
    const lang = String((configJS && configJS.achievement && configJS.achievement.lang) || 'english');
    if (!mainLocaleCache || mainLocaleCache.lang !== lang) {
      const englishData = JSON.parse(fs.readFileSync(path.join(__dirname, '../locale/lang/english.json'), 'utf8'));
      let data = englishData;
      if (lang !== 'english') {
        const requested = JSON.parse(fs.readFileSync(path.join(__dirname, '../locale/lang', `${lang}.json`), 'utf8'));
        const deepmerge = require('deepmerge');
        data = deepmerge(englishData, requested, { arrayMerge: (dest, src) => src });
      }
      mainLocaleCache = { lang, data };
    }
    const dialogs = mainLocaleCache.data && mainLocaleCache.data.dialogs;
    const value = dialogs && typeof dialogs[key] === 'string' ? dialogs[key] : null;
    if (value && value.trim()) return interpolate(value);
  } catch {}
  const lang = String((configJS && configJS.achievement && configJS.achievement.lang) || '');
  const fallback = lang.toLowerCase().startsWith('fr') && french ? french : english;
  return interpolate(fallback || key);
}

let cachedOverlayLanguagePayload = null;
function overlayLanguagePayload() {
  const lang = String((configJS && configJS.achievement && configJS.achievement.lang) || 'english');
  if (cachedOverlayLanguagePayload && cachedOverlayLanguagePayload.lang === lang) {
    return cachedOverlayLanguagePayload;
  }
  try {
    cachedOverlayLanguagePayload = overlayLocale.loadOverlayLocale({ localeDir: path.join(__dirname, '../locale/lang'), lang });
    return cachedOverlayLanguagePayload;
  } catch (err) {
    debug.log(`[overlay] language payload failed: ${err.message || err}`);
    cachedOverlayLanguagePayload = null;
    return { lang, strings: {} };
  }
}

// Controller shortcuts + button layout are sent to the overlay as a small config payload.
function overlayControllerConfigPayload() {
  const c = (configJS && configJS.controller) || {};
  const split = (value, fallback) => {
    const parts = String(value || '')
      .split('+')
      .map((part) => part.trim().toUpperCase())
      .filter(Boolean);
    return parts.length ? parts : fallback;
  };
  return {
    layout: String(c.layout || 'auto'),
    nativeModeToggles: c.enabled === true,
    bindings: {
      toggle: split(c.toggleBinding, ['BACK', 'START', 'LEFT_SHOULDER']),
      ui: split(c.uiModeBinding, ['LEFT_SHOULDER', 'X']),
      move: split(c.controlModeBinding, ['LEFT_SHOULDER', 'RIGHT_SHOULDER']),
    },
  };
}

// Resolve the current theme for the main window and overlay.
function currentThemePayload(nameOverride) {
  const name = String(nameOverride || (configJS && configJS.general && configJS.general.theme) || 'default');
  const user = userThemes.parseValue(name);
  let userCss = '';
  if (user) {
    try {
      const matches = userThemes.listUserThemes(userData).filter((t) => t.name === user);
      if (matches.length > 0) userCss = userThemes.readThemeFile(matches[0].file);
    } catch {}
  }
  // An imported .awtheme, read only when actually selected. A theme deleted behind the app's back
  // resolves to null here, falling back to the built-in look rather than no stylesheet at all.
  let packTheme = null;
  const pack = userThemes.parsePackValue(name);
  if (pack) {
    try {
      const installed = themePackage.readInstalledTheme(userData, pack);
      packTheme = installed ? installed.theme : null;
    } catch {}
  }
  return themeLayers.themePayload(userData, name, themeLayers.loadCustomTheme(userData), userCss, packTheme);
}

const BASE_URL = 'https://www.steamgriddb.com/api/v2';
const DEFAULT_API_KEY = '2a9d32ddd0bfe4e1191b4f6ff56fef60'; // bundled public fallback (rate-limited)
// Bound artwork requests so a dead network cannot stall a scan for minutes.
const SGDB_FETCH_TIMEOUT_MS = 8000;
/* A per-request timeout is not enough: artwork is requested per game, so an unreachable SteamGridDB
   still costs the library one timeout each. Same breaker pattern as the Steam hosts below. */
const SGDB_COOLDOWN_MS = 5 * 60 * 1000;
const sgdbCircuit = createNetworkCircuit({ failureLimit: 3, cooldownMs: SGDB_COOLDOWN_MS, shouldCount: isSteamTransportFailure });

function steamGridDbUnavailable() {
  return sgdbCircuit.unavailable();
}

function recordSteamGridDbFailure(err, context) {
  if (!sgdbCircuit.recordFailure(err)) return false;
  debug.log(`[steamgriddb] unreachable (${context}) - skipping artwork lookups for ${SGDB_COOLDOWN_MS / 60000} minutes`);
  return true;
}
// The shared key gets throttled: such a reply, or a server error, is no answer and is never kept as "none".
const steamGridDbRefused = (res) => !res.ok && res.status !== 404;
// Null for an error status. A body that is no JSON (cut on its way, a hotel's sign-in page) is not
// SteamGridDB answering: it counts as a network failure.
async function readSteamGridDbReply(res) {
  let body = null;
  try {
    if (res.ok) body = await res.json();
  } catch (err) {
    throw new Error(`network: unreadable reply (${err.message || err})`, { cause: err });
  }
  sgdbCircuit.recordSuccess();
  return body;
}
const startupArgs = readWindowArgs(process.argv.slice(1));
const safeMode = startupArgs['safe-mode'] === true || startupArgs.safeMode === true || startupArgs['reset-window'] === true;

// SteamGridDB artwork key: the bundled public fallback is used directly - no per-user key.
function getSteamGridDbApiKey() {
  return DEFAULT_API_KEY;
}

let remoteMain = null;
function getRemoteMain() {
  if (!remoteMain) {
    remoteMain = require('@electron/remote/main');
    remoteMain.initialize();
  }
  return remoteMain;
}

function fetch(...args) {
  return globalThis.fetch(...args);
}

function fetchSteamIcon(url, appid) {
  return require(path.join(__dirname, '../parser/steam.js')).fetchIcon(url, appid);
}

// Plain-HTTP fetches for the keyless schema chain. SteamHunters serves its public JSON API to
// browser-like clients; SteamCommunity also expects a real UA. Modest timeouts keep a stalled
// host from blocking a scan (the browser scrape remains the last-resort fallback).
const STEAM_FETCH_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const STEAM_KEYLESS_TIMEOUT_MS = 10000;
const STEAM_CLIENT_LOGIN_TIMEOUT_MS = 5000;
const STEAM_TRANSPORT_COOLDOWN_MS = 5 * 60 * 1000;
const steamTransportCircuit = createNetworkCircuit({
  failureLimit: 2,
  cooldownMs: STEAM_TRANSPORT_COOLDOWN_MS,
  shouldCount: isSteamTransportFailure,
});

function steamTransportUnavailable() {
  return steamTransportCircuit.unavailable();
}

function recordSteamTransportFailure(err) {
  if (!steamTransportCircuit.recordFailure(err)) return;
  debug.log(`[steam] network unavailable - skipping repeated Steam lookups for ${STEAM_TRANSPORT_COOLDOWN_MS / 60000} minutes`);
}

function recordSteamTransportSuccess() {
  steamTransportCircuit.recordSuccess();
}

function resetSteamTransportCircuit() {
  steamTransportCircuit.reset();
  storeAppDetailsCircuit.reset();
  productInfoCircuit.reset();
  for (const gate of Object.values(steamGates)) gate.reset();
}

/*
  One request gate per Steam host (see app/util/httpThrottle.js). The scan pool runs eight games at
  once and each one asks several of these hosts, so without pacing a large library spends its first
  seconds earning 429s that the rest of the scan then reads as "this game has no achievements and no
  name" (issue #55).

  The numbers are per host, and they come from the reporter's own logs plus a sweep of the 826 AppIDs
  in them. Only the STORE ever refused there (21 x HTTP 429) and only product info ever stalled, so
  the store keeps a wide spacing and the shortest queue budget - it is also the least important, since
  product info and SteamHunters answer the same question. The keyless schema endpoint and SteamHunters
  refused nothing at any rate tried, so pacing them hard bought no safety and cost real time: 826
  AppIDs took 103s at one request per 100/120ms against 23s unpaced, for the same result. They are now
  spaced just enough to stay polite, and the shared backoff on a refusal - which costs nothing while
  nothing refuses - is what actually protects them.
*/
const steamGates = {
  api: createRequestGate({ concurrency: 8, minIntervalMs: 25, backoffMs: 1500, maxWaitMs: 15000, onThrottled: logThrottle('api.steampowered.com') }),
  store: createRequestGate({ concurrency: 1, minIntervalMs: 400, backoffMs: 5000, maxWaitMs: 6000, onThrottled: logThrottle('store.steampowered.com') }),
  steamhunters: createRequestGate({ concurrency: 6, minIntervalMs: 40, backoffMs: 2000, maxWaitMs: 15000, onThrottled: logThrottle('steamhunters.com') }),
  // An HTML page, heavier for the host than a JSON answer, and only reached when the two above
  // could not fill the list. Kept the most spaced of the three that never refused.
  steamcommunity: createRequestGate({ concurrency: 3, minIntervalMs: 150, backoffMs: 2000, maxWaitMs: 12000, onThrottled: logThrottle('steamcommunity.com') }),
};

/*
  One line per refusal, not per waiting request: the pause is shared, so the other games queued
  behind it would each report the same fact. A refused request is never an answer ABOUT THE GAME -
  every fetcher below turns one into `networkError`, which the chain already reads as "not known
  yet, retry next scan", rather than into the empty list that used to be cached as the truth.
*/
function logThrottle(host) {
  return ({ status, waitMs, attempt, label }) => {
    debug.log(`[throttle] ${host} answered HTTP ${status}${label ? ` for ${label}` : ''} - pausing that host for ${Math.round(waitMs / 1000)}s (attempt ${attempt})`);
  };
}

/* appdetails is rate-limited per IP; a cleared cache blows through the budget in seconds and every
   remaining call returns an HTML block page or a bare `null`, neither of which the transport breaker
   above sees as a network error. The lookup is optional (product info is preferred), so stop asking
   once the endpoint starts refusing instead of paying a request and an exception per game. */
const STORE_APPDETAILS_COOLDOWN_MS = 5 * 60 * 1000;
const storeAppDetailsCircuit = createNetworkCircuit({ failureLimit: 2, cooldownMs: STORE_APPDETAILS_COOLDOWN_MS });

/*
  Read the store payload defensively: an error page is not JSON, and a throttled call answers with a
  literal `null` body under a 200. Neither is worth an exception.

  Returns { data, answered }. `answered` is what separates "the store says this AppID has no page"
  from "the store never told us": both produce no data, but only the first is a fact about the game,
  and the caller writes a three-day negative cache entry on facts (issue #55).
*/
async function fetchStoreAppDetails(appid, lang = 'english') {
  const unanswered = { data: null, answered: false };
  if (storeAppDetailsCircuit.unavailable()) return unanswered;
  const url = `https://store.steampowered.com/api/appdetails?appids=${appid}&cc=us&l=${encodeURIComponent(lang)}`;
  const res = await steamGates.store.run(() => fetch(url, { signal: AbortSignal.timeout(STEAM_KEYLESS_TIMEOUT_MS) }), { label: String(appid) });
  // The gate gave up queueing this one, so nothing was asked and nothing was refused: no breaker
  // failure to record, and the caller falls back to product info exactly as it does for a miss.
  if (res === null) return unanswered;
  if (!res.ok || !/json/i.test(res.headers.get('content-type') || '')) {
    if (storeAppDetailsCircuit.recordFailure()) {
      debug.log(
        `[store] appdetails refused (HTTP ${res.status}) - skipping the store lookup for ${
          STORE_APPDETAILS_COOLDOWN_MS / 60000
        } minutes; product info still resolves names and artwork`
      );
    }
    return unanswered;
  }
  const json = await res.json().catch(() => null);
  if (!json) {
    if (storeAppDetailsCircuit.recordFailure()) {
      debug.log(`[store] appdetails returned an empty body (throttled) - skipping it for ${STORE_APPDETAILS_COOLDOWN_MS / 60000} minutes`);
    }
    return unanswered;
  }
  storeAppDetailsCircuit.recordSuccess();
  // A JSON body with `success: false` IS an answer: the store knows the id and has nothing for it.
  return { data: (json[appid] && json[appid].data) || null, answered: true };
}

/* steam-user's product info runs over one queued connection with no bound; a cold scan can block all
   scan workers on it at once until the per-game budget kills them. Bound it and stop after two hangs:
   the store payload and app-list name still resolve a usable title without it. */
const STEAM_PRODUCT_INFO_TIMEOUT_MS = 12000;
const STEAM_PRODUCT_INFO_COOLDOWN_MS = 5 * 60 * 1000;
const productInfoCircuit = createNetworkCircuit({ failureLimit: 2, cooldownMs: STEAM_PRODUCT_INFO_COOLDOWN_MS });

// One appid, or an array of them answered in a single request.
async function fetchSteamProductInfo(appid) {
  if (productInfoCircuit.unavailable()) return null;
  let timer;
  try {
    const answer = await Promise.race([
      steamSession.use((steam) => steam.getProductInfo(Array.isArray(appid) ? appid : [appid], [], false)),
      new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`product info timed out after ${STEAM_PRODUCT_INFO_TIMEOUT_MS / 1000}s`)), STEAM_PRODUCT_INFO_TIMEOUT_MS);
      }),
    ]);
    productInfoCircuit.recordSuccess();
    return answer;
  } catch (err) {
    if (productInfoCircuit.recordFailure()) {
      debug.log(
        `[steam] product info is not answering (${err.message || err}) - falling back to the store and the app list for ${
          STEAM_PRODUCT_INFO_COOLDOWN_MS / 60000
        } minutes`
      );
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Opened by the first scan that needs product info, closed again a few minutes after the last one.
const steamSession = require('../util/steamAnonymousSession.js').createSteamAnonymousSession({
  loginTimeoutMs: STEAM_CLIENT_LOGIN_TIMEOUT_MS,
  onLoginFailure: (err) => recordSteamTransportFailure(err),
  log: (line) => debug.log(line),
});
// SteamHunters DLC/update groups rarely change; one lookup per appid per session (memory) plus a
// 30-day disk cache (steam_cache, so "Clear caches" wipes it too) is enough.
const steamGroupsCache = new Map();
// Resident daemon, so an unbounded Map grows all session; eviction is cheap since every entry is
// also cached to disk for 30 days. Cap is far above a normal session's distinct-appid count.
const STEAM_GROUPS_MEMORY_CAP = 300;
function rememberSteamGroups(cacheKey, groups) {
  // Re-inserting moves the key to the end, so the eviction below is least-recently-used.
  steamGroupsCache.delete(cacheKey);
  steamGroupsCache.set(cacheKey, groups);
  while (steamGroupsCache.size > STEAM_GROUPS_MEMORY_CAP) {
    steamGroupsCache.delete(steamGroupsCache.keys().next().value);
  }
}

/* Circuit breaker for the SteamHunters achievement-groups endpoint: each game asks independently, so
   an unreachable host costs the whole library one 10s timeout apiece. Only transport failures count,
   an HTTP error is a real answer and leaves the breaker alone; any success closes it. */
const STEAM_GROUPS_COOLDOWN_MS = 5 * 60 * 1000;
const steamGroupsCircuit = createNetworkCircuit({ failureLimit: 3, cooldownMs: STEAM_GROUPS_COOLDOWN_MS });

function steamGroupsUnavailable() {
  return steamGroupsCircuit.unavailable();
}

function recordSteamGroupsFailure() {
  return steamGroupsCircuit.recordFailure();
}

function recordSteamGroupsSuccess() {
  steamGroupsCircuit.recordSuccess();
}
const STEAM_GROUPS_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function clientLogOn() {
  return steamSession.logOn();
}

const manifest = require('../package.json');
const userData = app.getPath('userData');
// Restore-point and theme-picture dedupe, generator output trim, banner re-encoding: after the icon
// cache prune, well clear of startup.
const STORE_HOUSEKEEPING_DELAY_MS = 60 * 1000;
let currentlyscraping = { steamcommunity: false, steamhunters: false };
let settingsJS = null;
let configJS = null;
let achievementsJS = null;

// Read the GPU preference before app.ready; disabling it is opt-in.
let userDisableGpu = false;
try {
  const parsed = require('../util/ini').parse(fs.readFileSync(dataLayout.optionsFile(userData), 'utf8'));
  const v = parsed && parsed.general && parsed.general.disableHardwareAccel;
  userDisableGpu = v === true || v === 'true';
} catch {
  /* no options.ini yet (first run) -> keep GPU acceleration on */
}
if (manifest.config['disable-gpu'] || userDisableGpu || safeMode) app.disableHardwareAcceleration();
if (manifest.config.appid) app.setAppUserModelId(manifest.config.appid);
manifest.config.debug = process.env.NODE_ENV === 'development' || process.defaultApp || /[\\/]electron/.test(process.execPath);
// Keep DevTools available in development, but open it only when requested.
const openDevTools = manifest.config.debug && /^(1|true)$/i.test(String(process.env.AW_OPEN_DEVTOOLS || ''));

// Register a per-user URI scheme so toast clicks can reopen the unpackaged app.
const TOAST_PROTOCOL = 'achievement-watcher';
let toastProtocolReady = false;
// Linux routes the scheme through the application entry instead, see installLinuxDesktopEntry().
if (!manifest.config.debug && process.platform !== 'linux') {
  try {
    toastProtocolReady = app.setAsDefaultProtocolClient(TOAST_PROTOCOL);
  } catch {
    /* protocol registration is best-effort: without it toasts still show, they just aren't clickable */
  }
}

let puppeteerWindow = {};
let MainWin = null;
/* Hiding to tray leaves the renderer (~180 MB) and its GPU process (~140 MB) resident even though
   every background job belongs to the monitor. So the window is released, not just hidden, once it
   has stayed hidden a while; a quick hide/show stays instant, reopening goes through createMainWindow(). */
const MAIN_WINDOW_IDLE_RELEASE_MS = 5 * 60 * 1000;
const { keepsMainWindowInMemory } = require(path.join(__dirname, '..', 'util', 'mainWindowMemory.js'));
let mainWindowReleaseTimer = null;
let mainWindowOpenings = 0;

function cancelMainWindowRelease() {
  if (!mainWindowReleaseTimer) return;
  clearTimeout(mainWindowReleaseTimer);
  mainWindowReleaseTimer = null;
}

function scheduleMainWindowRelease() {
  cancelMainWindowRelease();
  mainWindowReleaseTimer = setTimeout(() => {
    mainWindowReleaseTimer = null;
    // Re-check everything: the user may have reopened the window, or the app may be quitting.
    if (app.isQuiting) return;
    if (!MainWin || MainWin.isDestroyed() || MainWin.isVisible()) return;
    // Asked again later rather than dropped, so switching the setting off still releases it.
    if (keepsMainWindowInMemory(configJS)) {
      scheduleMainWindowRelease();
      return;
    }
    debug.log(`[MainWindow] hidden for ${MAIN_WINDOW_IDLE_RELEASE_MS / 60000} min -> releasing the renderer`);
    // destroy() fires 'closed' (not 'close'), so it bypasses the close-to-tray interception and runs
    // the existing teardown: MainWin = null, status poller cleared, Puppeteer closed.
    MainWin.destroy();
    // The renderer is gone but its pages are still resident in the processes that outlive it.
    scheduleIdleTrim('window-released');
  }, MAIN_WINDOW_IDLE_RELEASE_MS);
  // Never let this timer alone hold the process awake.
  if (typeof mainWindowReleaseTimer.unref === 'function') mainWindowReleaseTimer.unref();
}

let filePrefetch = null;
// Below the 5 s a toast click waits for the window before giving up on the game page.
const MAIN_WINDOW_WARMUP_MAX_MS = 4000;
let mainWindowWarmup = null;
let mainWindowWarmed = false;
// Warms the OS file cache with what the next window, scan host or tray menu reads (#269).
function prefetchWindowFiles(reason, options) {
  if (process.platform !== 'win32') return null;
  try {
    if (!filePrefetch) {
      const { createFilePrefetch, prefetchFileList } = require(path.join(__dirname, '..', 'util', 'filePrefetch.js'));
      const files = prefetchFileList({ execPath: process.execPath, resourcesPath: process.resourcesPath, locale: app.getLocale() });
      const warmSince = Date.now() - Math.round(process.uptime() * 1000);
      filePrefetch = createFilePrefetch({ files: () => files, fs: require('original-fs'), isGameRunning, log: (line) => debug.log(line), warmSince });
    }
    return filePrefetch.request(reason, options);
  } catch (err) {
    debug.log(`[prefetch] ${reason} not started: ${err.message || err}`);
    return null;
  }
}
let overlayWindow = null;
let overlayVisible = false;
let overlayWarmupTimer = null;
const OVERLAY_WARMUP_KEEP_MS = 300000;
let debug = new (require('../util/logger'))({
  console: manifest.config.debug || false,
  file: path.join(userData, `logs/renderer.log`),
});
if (legacyScreenCapture.removed) debug.log(`[startup] removed the old screen grabber from %TEMP%: ${legacyScreenCapture.files.join(', ')}`);

process.on('uncaughtException', (err) => {
  debug.log(`[uncaughtException] ${err && err.stack ? err.stack : err}`);
});
process.on('unhandledRejection', (err) => {
  debug.log(`[unhandledRejection] ${err && err.stack ? err.stack : err}`);
});

async function fetchSteamCommunityAchievements(url) {
  // Parse the server-rendered achievements page without launching Chromium.
  try {
    const res = await steamGates.steamcommunity.run(
      () =>
        fetch(url, {
          headers: {
            'User-Agent': STEAM_FETCH_UA,
            'Accept-Language': 'en-US,en;q=0.9',
            Cookie: 'birthtime=662716801; wants_mature_content=1', // bypass age gate; ?l= controls language
          },
          redirect: 'follow',
          signal: AbortSignal.timeout(STEAM_KEYLESS_TIMEOUT_MS),
        }),
      { label: url }
    );
    // A refusal that outlived its retries is not "this game has no achievements": say so, or the
    // empty list is cached as the truth about the game (issue #55). Every caller reads the result as
    // a list, so the marker rides on the empty list rather than changing its shape.
    // Not attempted (the queue was longer than this request's share of the game's budget) is the
    // same kind of non-answer as a refusal: unknown, not empty.
    if (res === null || isThrottleStatus(res.status)) {
      debug.log(`steamcommunity not answered${res === null ? ' (queued too long)' : ` (HTTP ${res.status})`}: ${url}`);
      return Object.assign([], { throttled: true });
    }
    if (!res.ok) return [];
    return steamSchemaFetch.parseSteamCommunityRows(await res.text()).map((row) => ({
      ...row,
      img: row.img || null,
      icon: row.icon || '',
      title: row.title || null,
      description: row.description || null,
    }));
  } catch (err) {
    recordSteamTransportFailure(err);
    debug.log(`steamcommunity fetch failed: ${err}`);
    return [];
  }
}

// Prefer the official Steam API; return null on transport/auth errors so scraping can take over.
async function getSchemaFromWebAPI(appid, lang) {
  const language = (lang && (lang.api || lang)) || 'english';
  const url = `https://api.steampowered.com/IPlayerService/GetGameAchievements/v1/?appid=${appid}&language=${encodeURIComponent(language)}`;
  let res;
  try {
    res = await steamGates.api.run(() => fetch(url, { signal: AbortSignal.timeout(STEAM_KEYLESS_TIMEOUT_MS) }), { label: String(appid) });
  } catch (err) {
    recordSteamTransportFailure(err);
    debug.log(`[${appid}] GetGameAchievements network error: ${err.message}`);
    return null;
  }
  // Still refused after the gate paced and retried it. The next source down the chain talks to a
  // different host, so it is still worth asking - but the caller must know this was a refusal and
  // not a verdict about the appid.
  if (res === null || isThrottleStatus(res.status)) {
    debug.log(`[${appid}] GetGameAchievements not answered${res === null ? ' (queued too long)' : ` (HTTP ${res.status})`}`);
    return { throttled: true };
  }
  if (!res.ok) {
    debug.log(`[${appid}] GetGameAchievements HTTP ${res.status}`);
    return null; // let the caller decide to scrape
  }
  recordSteamTransportSuccess();
  let json;
  try {
    json = await res.json();
  } catch (err) {
    return null;
  }
  // No response object is an unreadable answer, not a game with zero achievements.
  if (!json || typeof json.response !== 'object' || json.response === null) return null;
  return steamSchemaFetch.mapOfficialAchievements(json.response, appid);
}

// SteamHunters' public JSON API: full achievement list (apiName/name/description/global rarity)
// in one plain request. { ok: true } with an empty list is a valid "no achievements" answer.
async function fetchSteamHuntersJson(appid) {
  try {
    const res = await steamGates.steamhunters.run(
      () =>
        fetch(`https://steamhunters.com/api/apps/${appid}/achievements`, {
          headers: { 'User-Agent': STEAM_FETCH_UA, Accept: 'application/json' },
          signal: AbortSignal.timeout(STEAM_KEYLESS_TIMEOUT_MS),
        }),
      { label: String(appid) }
    );
    if (res === null || isThrottleStatus(res.status)) {
      debug.log(`[${appid}] SteamHunters not answered${res === null ? ' (queued too long)' : ` (HTTP ${res.status})`}`);
      return { ok: false, list: [], throttled: true };
    }
    if (!res.ok) return { ok: false, list: [] };
    const json = await res.json();
    return Array.isArray(json) ? { ok: true, list: json } : { ok: false, list: [] };
  } catch (err) {
    recordSteamTransportFailure(err);
    debug.log(`[${appid}] SteamHunters JSON fetch failed: ${err.message}`);
    return { ok: false, list: [] };
  }
}

// Icon-hash -> real apiName lookup, one small file per appid (steam_cache, so "Clear caches" wipes
// it too). Feeds the degraded SteamCommunity-only fallback below when every apiName source fails.
function apiNameIndexPath(appid) {
  return dataLayout.apiNamesFile(userData, appid);
}

function loadApiNameIndex(appid) {
  try {
    return JSON.parse(fs.readFileSync(apiNameIndexPath(appid), 'utf8'));
  } catch {
    return null;
  }
}

function rememberApiNameIndex(appid, achievements) {
  try {
    const fresh = steamSchemaFetch.buildApiNameIndex(achievements);
    if (Object.keys(fresh).length === 0) return;
    const merged = { ...loadApiNameIndex(appid), ...fresh };
    const file = apiNameIndexPath(appid);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(merged));
  } catch (err) {
    debug.log(`[${appid}] could not persist the apiName index: ${err.message || err}`);
  }
}

/*
  SteamHunters' per-app record: {appId, name, typeString, ...}. It is the only keyless source that
  answers "what is this AppID called" for a game Steam's own retired GetAppList never listed and the
  Steam client has never installed - which is every emulator save folder. Before this, a library of
  GSE saves depended entirely on store.steampowered.com/api/appdetails and the anonymous product-info
  login; both are rate-limited, so a large scan rendered most tiles as a bare number (issue #55).

  Cached to disk for 30 days like the groups lookup below: a name does not change, and "Clear caches"
  wipes steam_cache anyway.
*/
const STEAMHUNTERS_APP_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function steamHuntersAppCachePath(appid) {
  return path.join(userData, 'steam_cache/steamhunters_apps', `${appid}.json`);
}

function loadSteamHuntersApp(appid) {
  try {
    const raw = JSON.parse(fs.readFileSync(steamHuntersAppCachePath(appid), 'utf8'));
    if (raw && raw.fetchedAt && Date.now() - raw.fetchedAt < STEAMHUNTERS_APP_CACHE_TTL_MS) return raw;
  } catch {}
  return null;
}

async function fetchSteamHuntersApp(appid) {
  const cached = loadSteamHuntersApp(appid);
  if (cached) return { name: String(cached.name || ''), typeString: String(cached.typeString || '') };
  if (steamGroupsUnavailable()) return null;
  try {
    const res = await steamGates.steamhunters.run(
      () =>
        fetch(`https://steamhunters.com/api/apps/${appid}`, {
          headers: { 'User-Agent': STEAM_FETCH_UA, Accept: 'application/json' },
          signal: AbortSignal.timeout(STEAM_KEYLESS_TIMEOUT_MS),
        }),
      { label: `app ${appid}` }
    );
    // A status code is an answer from a live host, so it clears the transport breaker even when the
    // body is unusable; a refusal is not an answer about this appid and is simply left unanswered.
    if (res === null) return null;
    recordSteamGroupsSuccess();
    if (isThrottleStatus(res.status) || !res.ok) return null;
    const json = await res.json();
    const name = String((json && json.name) || '').trim();
    if (!name) return null;
    const typeString = String((json && json.typeString) || '').trim();
    try {
      const file = steamHuntersAppCachePath(appid);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ fetchedAt: Date.now(), name, typeString }));
    } catch (err) {
      debug.log(`[${appid}] could not persist the SteamHunters app record: ${err.message || err}`);
    }
    return { name, typeString };
  } catch (err) {
    recordSteamGroupsFailure();
    debug.log(`[${appid}] SteamHunters app lookup failed: ${err.message || err}`);
    return null;
  }
}

function steamGroupsCachePath(appid) {
  return path.join(userData, 'steam_cache/steamhunters_groups', `${appid}.json`);
}

// Written in the background during a scan (one per game, bursts of 0.3 s when synchronous); a read
// before the write lands takes the pending entry.
const pendingSteamGroups = new Map();

function loadSteamGroupsCache(appid) {
  try {
    const file = steamGroupsCachePath(appid);
    const raw = pendingSteamGroups.has(file) ? pendingSteamGroups.get(file) : JSON.parse(fs.readFileSync(file, 'utf8'));
    if (raw && Array.isArray(raw.groups) && raw.fetchedAt && Date.now() - raw.fetchedAt < STEAM_GROUPS_CACHE_TTL_MS) {
      return raw.groups;
    }
  } catch {}
  return null;
}

function saveSteamGroupsCache(appid, groups) {
  const file = steamGroupsCachePath(appid);
  const entry = { fetchedAt: Date.now(), groups };
  pendingSteamGroups.set(file, entry);
  fs.promises
    .mkdir(path.dirname(file), { recursive: true })
    .then(() => fs.promises.writeFile(file, JSON.stringify(entry)))
    .catch((err) => debug.log(`[${appid}] could not persist the SteamHunters groups cache: ${err.message || err}`))
    .finally(() => {
      if (pendingSteamGroups.get(file) === entry) pendingSteamGroups.delete(file);
    });
}

// Fast keyless chain: the official endpoint first, then the SteamCommunity page (same schema, other
// host), then SteamHunters JSON enriched with whatever that page gave, then nothing (the caller may
// fall back to the browser).
async function getAchievementsKeyless(appid, lang) {
  // A host that refused is a host that never answered about this appid. Tracked across the whole
  // chain so an all-refusals run ends as "unknown" rather than as "this game has no achievements",
  // which is what got cached and rendered as an empty tile (issue #55).
  let refused = false;
  const official = await getSchemaFromWebAPI(appid, lang);
  if (Array.isArray(official) && official.length > 0) {
    rememberApiNameIndex(appid, official);
    return { achievements: official, source: 'official' };
  }
  // Empty but answered: a game just released or just added may be listed by the community page
  // before the official endpoint catches up (#256), so the fallbacks below still get asked.
  const officialEmpty = Array.isArray(official);
  if (official && official.throttled === true) refused = true;

  if (steamTransportUnavailable()) return { achievements: [], source: 'none', networkError: true };

  // The community page carries the same schema from another host, localized, with real apiNames.
  const language = (lang && (lang.api || lang)) || 'english';
  const rows = await fetchSteamCommunityAchievements(steamSchemaFetch.steamCommunityAchievementsUrl(appid, language));
  if (rows.throttled === true) refused = true;
  if (steamSchemaFetch.rowsCarryApiNames(rows)) {
    const achievements = steamSchemaFetch.mapSteamCommunityRows(rows);
    rememberApiNameIndex(appid, achievements);
    return { achievements, source: 'steamcommunity' };
  }

  if (steamTransportUnavailable()) return { achievements: [], source: 'none', networkError: true };

  const sh = await fetchSteamHuntersJson(appid);
  if (sh.throttled === true) refused = true;
  if (sh.ok) {
    if (sh.list.length === 0) return { achievements: [], source: 'steamhunters' };
    // SteamHunters titles are English-only, so icons/hidden come from the English SteamCommunity
    // rows (title match); localized rows are then overlaid by apiName, else by icon.
    const englishRows =
      language === 'english' ? rows : await fetchSteamCommunityAchievements(steamSchemaFetch.steamCommunityAchievementsUrl(appid, 'english'));
    const merged = englishRows.length
      ? steamSchemaFetch.mergeSteamHuntersWithCommunity(sh.list, englishRows)
      : steamSchemaFetch.mapSteamHuntersJson(sh.list);
    if (language !== 'english' && rows.length) {
      const { mergeTranslatedAchievements } = require('../parser/achievementTranslations.js');
      mergeTranslatedAchievements(merged, rows);
    }
    // SteamHunters always carries real apiNames, with or without a successful icon merge.
    rememberApiNameIndex(appid, merged);
    return { achievements: merged, source: 'steamhunters' };
  }

  if (rows.length) {
    const degraded = steamSchemaFetch.mapSteamCommunityRows(rows);
    const apiNames = loadApiNameIndex(appid);
    return { achievements: apiNames ? steamSchemaFetch.applyApiNameIndex(degraded, apiNames) : degraded, source: 'steamcommunity' };
  }
  // networkError is the flag the whole chain already reads as "no verdict, keep the entry and try
  // again next scan"; a refusal deserves exactly that treatment.
  if (refused) return { achievements: [], source: 'none', networkError: true };
  // The official endpoint answered with zero and nothing else knows better: that is the verdict, and
  // not a reason to launch the browser scrape.
  return { achievements: [], source: officialEmpty ? 'official' : 'none' };
}

/* One appid can be asked for the same thing several times at once (notification + library tile +
   parallel scan workers). Coalesce per (type, appid, language) for the duration of the in-flight
   request only; a completed answer is cached by the callers themselves, not here. */
const COALESCED_STEAM_TYPES = new Set(['common', 'name', 'header', 'icon', 'portrait', 'data', 'steamhunters']);
const steamDataInFlight = new Map();

function copySteamData(value) {
  if (value === null || typeof value !== 'object') return value;
  try {
    return structuredClone(value);
  } catch {
    return value; // non-cloneable payloads are handed back as-is rather than lost
  }
}

async function getSteamData(request) {
  const type = request.type;
  if (!COALESCED_STEAM_TYPES.has(type)) return resolveSteamData(request);
  const lang = request.lang || 'english';
  const key = `${type}\0${request.appid}\0${typeof lang === 'string' ? lang : lang.api}`;
  let pending = steamDataInFlight.get(key);
  if (!pending) {
    pending = resolveSteamData(request).finally(() => steamDataInFlight.delete(key));
    steamDataInFlight.set(key, pending);
  }
  return copySteamData(await pending);
}

async function resolveSteamData(request) {
  const appid = request.appid;
  const type = request.type;
  let user = request.user;
  const lang = request.lang || 'english';
  if (!configJS) {
    try {
      await startEngines(); // makes the config available for the browser-free schema path
    } catch (err) {
      debug.log('startEngines (getSteamData) failed: ' + err.message);
    }
  }
  try {
    // A cleared cache fans out one lookup per game; once transport has failed, do not make every
    // appid wait on the same dead host. The renderer keeps the game provisional and retries later.
    if (steamTransportUnavailable() && ['common', 'name', 'header', 'icon', 'portrait', 'user'].includes(type)) {
      return { appid, networkError: true };
    }
    if (type === 'user') {
      // null, never [], when Steam could not say: the caller caches the answer as the truth.
      try {
        return await require('../parser/steamAccount.js').fetchPlayerAchievements({ steamid: user, appid, log: (message) => debug.log(message) });
      } catch (err) {
        debug.log(`[${appid}] user stats unavailable: ${err.message || err}`);
        return null;
      }
    }
    if (type === 'steamcommunity') {
      // Translations for an English-only schema. The page holds every description, hidden ones too.
      const language = (lang && (lang.api || lang)) || 'english';
      return { appid, achievements: await fetchSteamCommunityAchievements(steamSchemaFetch.steamCommunityAchievementsUrl(appid, language)) };
    }

    if (type === 'data' || type === 'steamhunters') {
      let info = { appid };
      if (steamTransportUnavailable()) return { ...info, achievements: [], source: 'none', networkError: true };
      // Prefer the official endpoint - Steam serves this schema without a key. null means
      // transport/auth failure: fall through to the keyless chain, then to the browser scrape.
      const keyless = await getAchievementsKeyless(appid, request.lang);
      if (keyless.networkError === true) {
        return { ...info, achievements: [], source: 'none', networkError: true };
      }
      if (keyless.source === 'none') {
        await scrapeWithPuppeteer(info, { steamhunters: true });
        if (type === 'data') {
          // Bound the fallback so a stalled scrape cannot hang sendSync forever.
          let waited = 0;
          while (!info.achievements && waited < 60) {
            await delay(500);
            waited++;
          }
        }
      } else {
        info.achievements = keyless.achievements;
        info.source = keyless.source;
      }
      if (!Array.isArray(info.achievements)) info.achievements = [];
      return info;
    }
    if (type === 'steamgroups') {
      const cacheKey = String(appid);
      if (steamGroupsCache.has(cacheKey)) {
        const groups = steamGroupsCache.get(cacheKey);
        rememberSteamGroups(cacheKey, groups);
        return { ok: true, groups };
      }
      const cachedGroups = loadSteamGroupsCache(appid);
      if (cachedGroups) {
        rememberSteamGroups(cacheKey, cachedGroups);
        return { ok: true, groups: cachedGroups };
      }
      // The host was unreachable moments ago; do not spend another timeout proving it per game.
      if (steamGroupsUnavailable()) return { ok: false, groups: [] };
      try {
        const res = await steamGates.steamhunters.run(
          () =>
            fetch(`https://steamhunters.com/api/GetAchievementGroups/v1?appId=${appid}`, {
              headers: { 'User-Agent': STEAM_FETCH_UA, Accept: 'application/json' },
              signal: AbortSignal.timeout(STEAM_KEYLESS_TIMEOUT_MS),
            }),
          { label: `groups ${appid}` }
        );
        if (res === null) return { ok: false, groups: [] };
        // A status code is an answer from a live host, so it clears the breaker even when unusable.
        recordSteamGroupsSuccess();
        if (!res.ok) return { ok: false, groups: [] };
        const json = await res.json();
        const groups = Array.isArray(json && json.groups) ? json.groups : [];
        rememberSteamGroups(cacheKey, groups);
        // Persist non-empty answers only: a transient empty response must not hide future groups.
        if (groups.length) saveSteamGroupsCache(appid, groups);
        return { ok: true, groups };
      } catch (err) {
        if (recordSteamGroupsFailure()) {
          debug.log(
            `[${appid}] SteamHunters groups fetch failed: ${err.message || err} - skipping achievement groups for ${
              STEAM_GROUPS_COOLDOWN_MS / 60000
            } minutes`
          );
        } else {
          debug.log(`[${appid}] SteamHunters groups fetch failed: ${err.message || err}`);
        }
        return { ok: false, groups: [] };
      }
    }
    // Resolve names from the local app list first, then fall back to Steam's product info.
    if (type === 'name') {
      const offlineName = require('../util/gameNameCache.js').lookupSteamDbName(appid);
      if (offlineName) return offlineName;
    }
    if (steamTransportUnavailable()) return { appid, networkError: true };
    // Best-effort: the anonymous session is only needed by getProductInfo, which has a breaker of
    // its own, while the store and the SteamHunters fallback below need no session at all. Letting a
    // login timeout throw here cost every game its name for the rest of the scan.
    // The store needs no session, so it is asked while the login and product info are in flight.
    const [store, productInfo] = await Promise.all([
      fetchStoreAppDetails(appid),
      (async () => {
        try {
          await clientLogOn();
        } catch (err) {
          debug.log(`[${appid}] Steam anonymous login unavailable (${err.message || err}); continuing with the keyless sources`);
        }
        return fetchSteamProductInfo(appid);
      })(),
    ]);
    if (store.data) gameDetailsService().rememberSteamStore(appid, store.data);
    const apps = productInfo?.apps || {};
    const appInfo = apps[appid]?.appinfo || apps[0]?.appinfo;
    const metadata = resolveSteamMetadata({
      appInfo,
      storeData: store.data,
      langApi: lang.api,
      langKey: typeof lang === 'string' ? lang : lang.api,
    });
    // Did anything actually reply about this AppID? A nameless answer and no answer at all look
    // identical from here, and the parser turns the first into a three-day negative cache entry -
    // so a rate-limited scan used to blacklist the games it could not reach (issue #55).
    let answered = store.answered || productInfo !== null;

    /*
      Neither Steam source named the game. That is the normal case for an emulator save folder:
      GetAppList is retired, the Steam client has never installed the title, and the store endpoint
      is the first thing to start refusing under a large scan. SteamHunters knows the same AppID and
      is not on Steam's budget, so ask it rather than render the number (issue #55).
    */
    if (!metadata.name) {
      const hunted = await fetchSteamHuntersApp(appid);
      if (hunted) answered = true;
      if (hunted && hunted.name) {
        metadata.name = hunted.name;
        if (!metadata.productType && hunted.typeString) {
          metadata.productType = hunted.typeString.toLowerCase();
          metadata.isGame = metadata.productType === 'game';
        }
        debug.log(`[${appid}] no name from Steam; SteamHunters calls it "${hunted.name}"`);
      }
    }

    // Nobody answered and there is nothing to show for it: report it as the outage it is, so the
    // entry stays provisional and is retried, rather than being remembered as an unknown AppID.
    if (!answered && !metadata.name) {
      debug.log(`[${appid}] no source answered - reporting it as unknown rather than as a miss`);
      metadata.networkError = true;
    }

    switch (type) {
      case 'name':
        return metadata.name;

      case 'header':
        return metadata.header;
      case 'icon':
        return metadata.icon;
      case 'portrait':
        return metadata.portrait;
      default:
      case 'common':
        recordSteamTransportSuccess();
        return metadata;
    }
  } catch (err) {
    recordSteamTransportFailure(err);
    debug.log(err);
    return { appid, networkError: isSteamTransportFailure(err) };
  }
}

  // Apply cached rarity so the overlay can render immediately without network access.
function attachOverlayRarity(game) {
  try {
    if (!game || !game.achievement || !Array.isArray(game.achievement.list)) return;
    const rarity = require(path.join(__dirname, '../util/rarity.js'));
    // Xbox PC caches rarity directly on each schema entry at import time (no sidecar file for it).
    if (sourceIdentity.isXboxAccountSource(game.source)) {
      for (const a of game.achievement.list) {
        if (a && a.rarityPct != null && Number.isFinite(Number(a.rarityPct))) a.rarityPercent = Number(a.rarityPct);
      }
      return;
    }
    const context = rarity.resolveGameRarityContext(game);
    if (!context) return;
    const cacheId = context.kind === 'steam-bridge' ? context.cacheId : context.kind === 'emulator' ? game.appid : context.appid;
    if (!cacheId) return;
    const entries = rarity.readRarityCacheEntries(cacheId);
    if (!Array.isArray(entries) || entries.length === 0) return;
    const byName = new Map(entries.map((e) => [String(e && e.name), e && e.percent]));
    for (const a of game.achievement.list) {
      if (!a || !a.name) continue;
      const percent = byName.get(String(a.name));
      if (percent !== undefined) a.rarityPercent = percent;
    }
  } catch (err) {
    debug.log(`[overlay] rarity attach failed: ${err.message || err}`);
  }
}

// The overlay counts a game with a solo platinum as the library does (util/soloCounts.js).
function markOverlaySoloAside(game) {
  const list = game?.achievement?.list;
  soloPlatinum.setUserDataPath(userData);
  const aside = game && soloPlatinum.isOn(game.appid) ? soloPlatinum.asideFor(game.appid) : null;
  const some = soloCounts.leavesSome(list, aside);
  for (const achievement of Array.isArray(list) ? list : []) if (achievement) achievement.soloAside = some && aside.has(achievement.name);
}

/* Point each row at the picture the game itself ships, if it has one: the overlay is on screen over a
   running game, the worst moment to wait on a download. Untouched games keep the normal fetch. */
function attachOverlayLocalIcons(game) {
  try {
    if (!game || !game.achievement || !Array.isArray(game.achievement.list)) return;
    const index = localIcons.readIndex({
      gameDir: game.gameDir,
      steamSettings: game.steamSettings,
      binary: configuredExecutable(game.appid),
    });
    if (index.byName.size === 0 && index.byToken.size === 0) return;
    for (const achievement of game.achievement.list) {
      if (!achievement) continue;
      const unlocked = localIcons.achievementIcon(index, achievement, true);
      const locked = localIcons.achievementIcon(index, achievement, false);
      if (unlocked) achievement.iconLocal = unlocked;
      if (locked) achievement.icongrayLocal = locked;
    }
  } catch (err) {
    debug.log(`[overlay] local icon attach failed: ${err.message || err}`);
  }
}

/*
  The on-demand scrapes (SteamDB covers, launch metadata, top owners) run off the critical path, so
  a teardown routinely fired while several were mid-flight: the renderer sends "close-puppeteer" the
  moment the game list is populated, and a scan leaves a fan-out of SteamDB lookups running behind
  it. Closing the context under them killed the page they were on, which surfaced as "Execution
  context was destroyed" on the evaluate and an unhandled TargetCloseError from inside the stealth
  plugin. Each scrape now takes a lease and closePuppeteer drains the ones outstanding when it was
  called - bounded, so a wedged page can still never hold the browser open.
*/
const puppeteerLeases = new Set();
const PUPPETEER_DRAIN_TIMEOUT_MS = 20000;
/*
  The same lease caps how many stealth pages exist at once. Nothing bounded the fan-out before: a
  scan seeds launch metadata per game off the critical path, so a library could ask for a dozen
  SteamDB pages simultaneously - a dozen renderers, a dozen full evasion passes, and a much wider
  window for a teardown to land mid-scrape. Queueing costs nothing here since every caller is
  already best-effort and off the critical path.
*/
const PUPPETEER_MAX_CONCURRENT_PAGES = 3;
const puppeteerSlotQueue = [];
let puppeteerSlotsInUse = 0;

async function acquirePuppeteerSlot() {
  if (puppeteerSlotsInUse >= PUPPETEER_MAX_CONCURRENT_PAGES) {
    // The releasing scrape hands its slot straight over, so the count stays accurate across the await.
    await new Promise((resolve) => puppeteerSlotQueue.push(resolve));
  } else {
    puppeteerSlotsInUse += 1;
  }
  let release;
  const lease = new Promise((resolve) => {
    release = resolve;
  });
  puppeteerLeases.add(lease);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    puppeteerLeases.delete(lease);
    release();
    const next = puppeteerSlotQueue.shift();
    if (next) next();
    else puppeteerSlotsInUse -= 1;
    schedulePuppeteerIdleClose();
  };
}

/*
  The hidden browser is closed after a scan, but a later lookup (a cover, launch data) opened it
  again until the next one. Idle, it only costs memory and, on Windows, empty windows in Alt+Tab.
*/
const PUPPETEER_IDLE_CLOSE_MS = 60000;
let puppeteerIdleTimer = null;

function schedulePuppeteerIdleClose() {
  clearTimeout(puppeteerIdleTimer);
  puppeteerIdleTimer = setTimeout(() => {
    puppeteerIdleTimer = null;
    if (!puppeteerWindow.single || !puppeteerWindow.single.isOpen()) return;
    const busy = puppeteerLeases.size > 0 || currentlyscraping.steamcommunity || currentlyscraping.steamhunters;
    if (busy) return schedulePuppeteerIdleClose();
    debug.log('puppeteer: idle, closing the browser');
    closePuppeteer().catch(() => {});
  }, PUPPETEER_IDLE_CLOSE_MS);
  if (puppeteerIdleTimer.unref) puppeteerIdleTimer.unref();
}

let puppeteerClosing = null;

async function closePuppeteer() {
  currentlyscraping.steamcommunity = false;
  currentlyscraping.steamhunters = false;
  if (!puppeteerWindow) {
    puppeteerWindow = {};
    return;
  }
  // Two close paths can overlap (the window fires both 'close' and 'closed'); one drain is enough.
  if (puppeteerClosing) return puppeteerClosing;
  puppeteerClosing = (async () => {
    if (puppeteerLeases.size) {
      debug.log(`puppeteer: waiting on ${puppeteerLeases.size} scrape(s) before closing the browser`);
      await require('../util/puppeteerBrowser.js').waitForLeases(puppeteerLeases, PUPPETEER_DRAIN_TIMEOUT_MS);
    }
    // Detached first so a concurrent scrape cannot reuse a browser being closed; a launch still in
    // flight is waited for and closed too. Its profile folder goes once the process has exited.
    puppeteerWindow.pagesh = null;
    if (!puppeteerWindow.single) return;
    await puppeteerWindow.single.close(async ({ browser, context }) => {
      try {
        await context.close();
      } catch {}
      try {
        await browser.close();
      } catch {}
    });
  })();
  try {
    await puppeteerClosing;
  } finally {
    puppeteerClosing = null;
  }
}

async function startEngines() {
  if (!settingsJS) {
    settingsJS = require(path.join(__dirname, '../settings.js'));
    settingsJS.setUserDataPath(userData);
  }
  configJS = settingsJS.load();
  // Not awaited: a registry lookup and a folder watch have no business delaying the window.
  syncSteamAppcacheWatch();
  try {
    warmPresetInsets(configJS && configJS.overlay);
  } catch (err) {
    debug.log('[overlay-notif] preset insets warm-up skipped: ' + (err.message || err));
  }
}

// Moves the open library as Steam records an unlock or a counter (see util/steamAppcacheWatch.js). Follows the
// Steam source setting, so turning that off stops the watcher too.
let steamAppcacheWatcher = null;
let steamAppcacheWatchStarting = false;
async function syncSteamAppcacheWatch() {
  const wanted = Number(configJS && configJS.achievement_source && configJS.achievement_source.legitSteam) > 0;
  if (!wanted) {
    if (steamAppcacheWatcher) steamAppcacheWatcher.close();
    steamAppcacheWatcher = null;
    return;
  }
  if (steamAppcacheWatcher || steamAppcacheWatchStarting) return;
  steamAppcacheWatchStarting = true;
  try {
    const steamParser = require(path.join(__dirname, '../parser/steam.js'));
    const statsDir = path.join(await steamParser.getSteamPath(), 'appcache', 'stats');
    if (!fs.existsSync(statsDir)) return;
    const { watchSteamAppcache, scanCacheBaseline } = require(path.join(__dirname, '../util/steamAppcacheWatch.js'));
    const steamOfficial = require(path.join(__dirname, '../parser/steamOfficial.js'));
    steamAppcacheWatcher = watchSteamAppcache({
      statsDir,
      readStats: steamOfficial.readLocalUserStats,
      baseline: scanCacheBaseline(userData),
      isWanted: () => !!(MainWin && !MainWin.isDestroyed()),
      onUnlock: ({ appid, name, time }) => forwardUnlockToLibrary({ appid, steamappid: appid, name, time }),
      onProgress: ({ appid, name, current, max }) => forwardProgressToLibrary({ appid, steamappid: appid, name, current, max }),
    });
    if (steamAppcacheWatcher) debug.log(`[steam] following unlocks in ${statsDir}`);
  } catch (err) {
    debug.log(`[steam] appcache watch unavailable => ${err.message || err}`);
  } finally {
    steamAppcacheWatchStarting = false;
  }
}

/*
  The achievement parser is 177 files, and loading it here used to be part of every startup even
  though the main process only needs it for a background repair pass or a notification that has to
  describe a game - both minutes away at the earliest, and neither reached at all in a session where
  the user just looks at their library. It loads on first use instead, initialised exactly once.
*/
function getAchievements() {
  if (!achievementsJS) {
    achievementsJS = require(path.join(__dirname, '../parser/achievements.js'));
    achievementsJS.initDebug({ isDev: app.isDev || false, userDataPath: userData });
    // Emulator setup runs in the background; keep its completion toast wired.
    if (achievementsJS.setEmulatorFixedHandler) achievementsJS.setEmulatorFixedHandler((g) => notifyEmulatorFixed(g));
  }
  return achievementsJS;
}

/*
  The background repair pass scans the whole library from here while the window is closed, and a
  scan reads thousands of folders synchronously - the tray, the IPC handlers and the notifications
  all waited behind it. It runs in the scan host instead, stopped again after a minute of quiet so
  the tray does not keep a second process for a pass that comes every 15 minutes.
*/
let scanHost = null;
function getScanHost() {
  // Any call may fork a new host, which reads the whole parser tree from the archive.
  prefetchWindowFiles('scan-host');
  if (!scanHost) {
    scanHost = require(path.join(__dirname, '../util/scanHost.js')).createScanHost({
      local: getAchievements,
      userDataPath: userData,
      isDev: app.isDev || false,
      secret: () => appSecret(),
      log: (line) => debug.log(line),
      // The running-game check the RUNE seed waits on (runeSeed.js), the automatic fix's DLC list, and
      // the Steam lookups that describe a game installed while the window is closed.
      invoke: async (channel, ...args) => {
        if (channel === 'game-activity:running') return anyGameRunning();
        if (channel === 'get-steam-dlc') return getSteamDlc(args[0]);
        if (channel === 'get-steam-data') return answerSteamData(args[0]);
        throw new Error(`IPC channel ${channel} is unreachable from the scan host`);
      },
      idleMs: 60 * 1000,
      // The 15-minute tick's folder check then starts no process of its own.
      checkFoldersWithoutHost: true,
    });
  }
  return scanHost;
}

async function getCachedData(info) {
  if (!info.source) info.source = 'steam';
  let g = await getAchievements().getGameFromCache(info.appid, info.source, configJS);
  switch (info.source.toLowerCase()) {
    case 'epic':
    case 'gog':
    case 'luma':
    case 'steam':
    default:
      if (g) {
        info.a = g.achievement.list.find((ac) => ac.name === String(info.ach));
        info.game = g;
        info.description = info.a?.displayName;
        return;
      }
      const [data, com] = await Promise.all([
        getSteamData({ appid: info.appid, type: 'steamhunters' }),
        getSteamData({ appid: info.appid, type: 'common' }),
      ]);
      info.game = com;
      info.game.achievements = data.achievements;

      await getAchievements().saveGameToCache(info, configJS.achievement.lang);
      info.a = info.game.achievements.find((ac) => ac.name === String(info.ach));
      info.description = info.a?.displayName;
  }
}

/*
  Chromium refreshes :hover only on the next real mouse move, so after a wheel scroll the row that
  slid under a still pointer stayed unlit and the old one kept its hover. The page reports where the
  pointer rests once scrolling stops, and a real move to that same spot settles the hover.
*/
ipcMain.on('refresh-hover', (event, point) => {
  const x = Math.round(Number(point && point.x));
  const y = Math.round(Number(point && point.y));
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || event.sender.isDestroyed()) return;
  event.sender.sendInputEvent({ type: 'mouseMove', x, y });
});

ipcMain.on('close-puppeteer', async (event) => {
  await closePuppeteer();
  event.returnValue = true;
});

ipcMain.on('emulator-fixed-notify', async (event, game) => {
  try {
    await startEngines(); // refresh configJS so the master notification switch/language are respected
  } catch (err) {
    debug.log(`[bg-autofix] notify config refresh failed: ${err.message || err}`);
  }
  notifyEmulatorFixed(game);
});

// Reload the main-process config after the renderer saves settings.
ipcMain.on('config-saved', async () => {
  try {
    const channelBefore = currentUpdateChannel();
    await startEngines(); // re-reads options.ini into configJS
    // A new update channel is checked at once, as Settings promises, not at the next refresh pass.
    if (currentUpdateChannel() !== channelBefore) scheduleUpdateCheck(CHANNEL_SWITCH_CHECK_MS);
    if (overlayVisible) {
      overlayWindow.webContents.send('overlay-controller-config', overlayControllerConfigPayload());
    }
  } catch (err) {
    debug.log('[config-saved] config reload failed: ' + (err.message || err));
  }
});

ipcMain.handle('get-steam-data', (event, arg) => answerSteamData(arg));

function answerSteamData(arg) {
  return getSteamData({ appid: +arg.appid, type: arg.type, user: arg.user, lang: arg.lang });
}

// Product info for the DLC list: { appid } gives a game's DLC ids, { names: [ids] } their names. Null
// when Steam did not answer.
async function getSteamDlc({ appid, names } = {}) {
  if (steamTransportUnavailable()) return null;
  const steamDlc = require('../util/steamDlc.js');
  try {
    await clientLogOn();
    if (Array.isArray(names)) return await steamDlc.fetchProductNames(steamDlc.cleanDlcIds(0, names), fetchSteamProductInfo);
    return await steamDlc.fetchProductDlcIds(appid, fetchSteamProductInfo);
  } catch (err) {
    debug.log(`[${appid || 'names'}] Steam DLC list unavailable: ${err.message || err}`);
    return null;
  }
}
ipcMain.handle('get-steam-dlc', (event, query) => getSteamDlc(query || {}));

/*
  Steam's translated titles, for the "game titles in my language" option. The local catalogue
  answers for every app this Steam client has seen; the rest comes from product info in batches.
  Both carry every language at once, so changing language never needs another lookup.
*/
const LOCALIZED_TITLE_BATCH = 100;
async function resolveLocalizedTitles(appids) {
  const ids = [...new Set((Array.isArray(appids) ? appids : []).map(String).filter((id) => /^\d+$/.test(id)))];
  if (ids.length === 0) return 0;
  const steamPath = await require(path.join(__dirname, '../parser/steam.js'))
    .getSteamPath()
    .catch(() => '');
  const appInfo = require(path.join(__dirname, '../parser/steamAppInfo.js'));
  const names = {};
  const remote = [];
  for (const id of ids) {
    if (steamPath && appInfo.lookup(steamPath, id)) names[id] = appInfo.localizedNamesOf(steamPath, id) || {};
    else remote.push(id);
  }
  if (remote.length > 0 && !steamTransportUnavailable()) {
    try {
      await clientLogOn();
    } catch (err) {
      debug.log(`[titles] Steam anonymous login unavailable (${err.message || err}); translated titles wait for the next scan`);
    }
    for (let i = 0; i < remote.length; i += LOCALIZED_TITLE_BATCH) {
      const chunk = remote.slice(i, i + LOCALIZED_TITLE_BATCH);
      const answer = await fetchSteamProductInfo(chunk.map(Number));
      // No answer is not "no translation": leave those ids unrecorded so the next scan asks again.
      if (!answer) break;
      const apps = answer.apps || {};
      for (const id of chunk) names[id] = apps[id]?.appinfo?.common?.name_localized || {};
    }
  }
  const resolved = Object.keys(names).length;
  if (resolved > 0) {
    const gameTitle = require(path.join(__dirname, '../util/gameTitle.js'));
    gameTitle.setUserDataPath(app.getPath('userData'));
    gameTitle.storeLocalizedTitles(names);
  }
  debug.log(`[titles] translated titles checked for ${resolved} of ${ids.length} game(s)`);
  return resolved;
}

ipcMain.handle('resolve-localized-titles', async (event, appids) => {
  try {
    return await resolveLocalizedTitles(appids);
  } catch (err) {
    debug.log(`[titles] translated title lookup failed: ${err.message || err}`);
    return 0;
  }
});

// Async Epic lookups keep slow store and artwork requests off the renderer thread.
const comparableTitle = (value) =>
  String(value || '')
    .toLowerCase()
    .normalize('NFKD') // normalize accents
    .replace(/[\u2018\u2019\u201A\u201B\u2039\u203A']/g, '') // single quotes
    .replace(/[\u201C\u201D\u201E\u201F\u00AB\u00BB"]/g, '') // double quotes
    .replace(/[™®©]/g, '') // trademark symbols
    .replace(/[:.,!?()[\]{}\\]|\p{Pd}/gu, '') // punctuation + hyphens
    .replace(/\s+/g, ' ') // collapse spaces
    .trim();

// Undefined when the store has no such game; throws when it did not answer, since the caller keeps
// an undefined for good.
async function resolveSteamAppidFromTitle(arg) {
  if (typeof arg?.title !== 'string') throw new Error('no title to look up');
  const wanted = comparableTitle(arg.title);
  if (!wanted) return undefined;
  const info = { name: arg.title };
  searchForSteamAppId(info);
  // Bound the poll because the page may fail before populating info.games.
  for (let tries = 0; tries < 60 && !info.games; tries++) await delay(500);
  if (!info.games || info.failed) throw new Error(`Steam store search failed: ${info.failed || 'no answer'}`);
  const exact = info.games.find((game) => comparableTitle(game.title) === wanted);
  return (exact || info.games.find((game) => comparableTitle(game.title).includes(wanted)))?.appid;
}

ipcMain.handle('get-steam-appid-from-title', (event, arg) => resolveSteamAppidFromTitle(arg));

async function resolveTitleFromEpicId(arg) {
  const cacheFile = path.join(userData, 'steam_cache', 'epic_titles.json');
  return (await require('../util/epicTitle.js').resolveEpicTitle(arg && arg.appid, { cacheFile })) || undefined;
}

ipcMain.handle('get-title-from-epic-id', (event, arg) => resolveTitleFromEpicId(arg));

/*
  The name a store puts on a game and the name SteamGridDB files it under differ by an edition tag
  far more often than by anything else - a final cut, a deluxe, a midnight edition. The matcher is
  strict on purpose (a wrong cover is worse than none), so rather than loosen it, the same strict
  match is tried again against a shorter query. Only a tail that reads as an edition is dropped,
  never a subtitle: the part after a colon is usually the game's own name and is kept.
*/
/*
  An edition tag at the end of a name, after a separator or plain: a final cut, a deluxe, a complete
  story. Written as one literal rather than built from a string, where the backslashes are one
  escaping mistake away from matching the letter s instead of a space.
*/
const SGDB_EDITION_TAIL =
  /\s*(?:[-–—:]\s*)?(?:(?:the\s+)?(?:final\s+cut|definitive|complete(?:\s+story)?|deluxe|ultimate|premium|gold|platinum|anniversary|remastered|enchanted|redux|midnight|enhanced|standard|digital|collector'?s?|game\s+of\s+the\s+year|goty)\b[\w\s'’]*|(?:[\w'’]+\s+)?edition\b[\w\s'’]*)$/i;
// A dash-introduced tail that is not an edition is usually a subtitle SteamGridDB does not carry.
// Tried last, and still only accepted if the strict matcher recognises what comes back.
const SGDB_SUBTITLE_TAIL = /\s+[-–—]\s+.+$/;
// A port, a mod or a re-release names the game, then itself in brackets: "Diddy Kong Racing (DKR-R)".
const SGDB_QUALIFIER_TAIL = /\s*\([^()]*\)\s*$/;

function steamGridDbNameVariants(name) {
  const variants = [];
  const push = (value) => {
    const text = String(value || '').trim().replace(/\s{2,}/g, ' ');
    if (text && !variants.some((v) => v.toLowerCase() === text.toLowerCase())) variants.push(text);
  };
  push(name);
  // Trademark marks are in the store name and never in SteamGridDB's.
  const bare = String(name).replace(/[™®©]/g, '');
  push(bare);
  let trimmed = bare.replace(SGDB_QUALIFIER_TAIL, '');
  push(trimmed);
  for (let round = 0; round < 2 && SGDB_EDITION_TAIL.test(trimmed); round += 1) {
    trimmed = trimmed.replace(SGDB_EDITION_TAIL, '');
    push(trimmed);
  }
  if (SGDB_SUBTITLE_TAIL.test(trimmed)) push(trimmed.replace(SGDB_SUBTITLE_TAIL, ''));
  return variants;
}

// One lookup at a time is five requests; a library-wide refresh would fire hundreds at once and be
// throttled into failures. Enough of them run together to keep a scan quick, not enough to trip it.
const sgdbGate = { active: 0, waiting: [], limit: 4 };
async function withSteamGridDbSlot(run) {
  if (sgdbGate.active >= sgdbGate.limit) await new Promise((resolve) => sgdbGate.waiting.push(resolve));
  sgdbGate.active += 1;
  try {
    return await run();
  } finally {
    sgdbGate.active -= 1;
    const next = sgdbGate.waiting.shift();
    if (next) next();
  }
}

async function resolveImagesForGame(arg) {
  const gameName = String(arg && arg.name || '').trim();
  if (!gameName) return null;
  // One module owns where an answer lives and how long it lives, because the window reads those
  // same files directly instead of asking the main process once per game.
  const cacheFile = sgdbAssetCache.cacheFile(userData, gameName, arg.platform, arg.gameId);
  const cached = sgdbAssetCache.readCached(userData, gameName, arg.platform, arg.gameId);
  if (cached !== undefined) return cached;
  const launchYear = sgdbAssetCache.consoleLaunchYear(arg.platform);
  if (steamGridDbUnavailable()) return null;
  const apiKey = getSteamGridDbApiKey();
  // Time-box artwork requests so network failures return quickly.
  const sgdb = (url) =>
    fetch(url, { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(SGDB_FETCH_TIMEOUT_MS) });
  const rememberMiss = () => {
    try {
      fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
      fs.writeFileSync(cacheFile, JSON.stringify({ notFound: true, name: gameName }, null, 2), 'utf8');
    } catch {}
  };
  return withSteamGridDbSlot(async () => {
  try {
    let game = null;
    let matchedName = gameName;
    /*
      `answered` separates "SteamGridDB has nothing for this name" from "SteamGridDB did not answer".
      Only the first is worth remembering: the key is shared by every install and gets throttled, and
      a throttled reply is an empty list like any other. Caching one of those as "no artwork" is how
      a game that does have a cover kept a blank tile for days.
    */
    let answered = false;
    for (const variant of steamGridDbNameVariants(gameName)) {
      const searchRes = await sgdb(`${BASE_URL}/search/autocomplete/${encodeURIComponent(variant)}`);
      sgdbCircuit.recordSuccess();
      // Error payloads may omit data.
      const searchData = await searchRes.json();
      if (searchRes.ok && searchData?.success !== false && Array.isArray(searchData?.data)) answered = true;
      game = pickSteamGridDbGame(searchData?.data, variant, { launchYear });
      if (game) {
        matchedName = variant;
        break;
      }
    }
    if (!game && answered) {
      // Nothing matched under the usual rules. One more pass, over the shortest query tried, where a
      // single candidate carrying the whole name is accepted even with more words of its own.
      const variants = steamGridDbNameVariants(gameName);
      const shortest = variants[variants.length - 1];
      const searchRes = await sgdb(`${BASE_URL}/search/autocomplete/${encodeURIComponent(shortest)}`);
      if (steamGridDbRefused(searchRes)) answered = false;
      const searchData = await searchRes.json();
      game = pickSteamGridDbGame(searchData?.data, shortest, { relaxed: true, launchYear });
      if (game) matchedName = `${shortest} (relaxed)`;
    }
    if (!game) {
      debug.log(`[get-images-for-game] no SteamGridDB entry for "${gameName}"${answered ? '' : ' (no answer - will retry)'}`);
      if (answered) rememberMiss();
      return null;
    }
    if (matchedName !== gameName) debug.log(`[get-images-for-game] "${gameName}" matched as "${matchedName}"`);

    const gameId = game.id;

    const [iconsRes, gridsRes, heroesRes, logosRes] = await Promise.all([
      sgdb(`${BASE_URL}/icons/game/${gameId}`),
      sgdb(`${BASE_URL}/grids/game/${gameId}`),
      sgdb(`${BASE_URL}/heroes/game/${gameId}`),
      sgdb(`${BASE_URL}/logos/game/${gameId}`),
    ]);

    const refused = [iconsRes, gridsRes, heroesRes, logosRes].some(steamGridDbRefused);
    const [icons, grids, heroes, logos] = await Promise.all([iconsRes.json(), gridsRes.json(), heroesRes.json(), logosRes.json()]);

    const gridList = Array.isArray(grids?.data) ? grids.data.filter((asset) => asset && asset.url) : [];
    const assetArea = (asset) => (Number(asset.width) || 0) * (Number(asset.height) || 0);
    const bestOf = (assets) => assets.slice().sort((a, b) => assetArea(b) - assetArea(a))[0];
    const portrait = gridList.find((g) => Number(g.width) === 600 && Number(g.height) === 900) || bestOf(gridList.filter((g) => Number(g.height) > Number(g.width)));
    const landscape = gridList.find((g) => Number(g.width) === 920 && Number(g.height) === 430) || bestOf(gridList.filter((g) => Number(g.width) > Number(g.height)));
    const icon = bestOf(Array.isArray(icons?.data) ? icons.data.filter((asset) => asset && asset.url) : []);
    const logo = bestOf(Array.isArray(logos?.data) ? logos.data.filter((asset) => asset && asset.url) : []);
    const hero = bestOf(Array.isArray(heroes?.data) ? heroes.data.filter((asset) => asset && asset.url) : []);
    const result = {
      title: String(game.name || gameName),
      icon: icon?.url || logo?.url,
      background: hero?.url,
      portrait: portrait?.url,
      landscape: landscape?.url,
      logo: logo?.url,
      ...(launchYear ? { byLaunchYear: true } : {}),
      allScripts: true,
    };
    if (refused) return result;
    try {
      fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
      fs.writeFileSync(cacheFile, JSON.stringify(result, null, 2), 'utf8');
    } catch {}
    return result;
  } catch (err) {
    recordSteamGridDbFailure(err, 'artwork lookup');
    debug.log(`[get-images-for-game] ${gameName}: ${err.message}`);
    // A request that failed is not an answer, so it is not remembered as one.
    return null;
  }
  });
}

ipcMain.handle('get-images-for-game', (event, arg) => resolveImagesForGame(arg));

// Store artwork hosts, the only places this handler is ever pointed at.
const STYLIZE_IMAGE_HOSTS = new Set([
  'cdn1.epicgames.com',
  'cdn2.epicgames.com',
  'cdn.akamai.steamstatic.com',
  'shared.akamai.steamstatic.com',
  'cdn.cloudflare.steamstatic.com',
  'steamcdn-a.akamaihd.net',
  'media.rawg.io',
  'media.retroachievements.org',
]);

ipcMain.on('stylize-background-for-appid', async (event, arg) => {
  try {
    const imageUrl = String((arg && arg.background) || '');
    // path.parse keeps a query string in the basename, and "?" is not a legal Windows filename: the
    // write failed every time, so the existsSync shortcut below never engaged either and the whole
    // fetch-and-blur ran again on every scan.
    let parsed;
    try {
      parsed = new URL(imageUrl);
    } catch {
      return;
    }
    if (parsed.protocol !== 'https:' || !STYLIZE_IMAGE_HOSTS.has(parsed.hostname)) return;

    const t = path.basename(parsed.pathname);
    // The appid names a folder, so it stays a plain id, like every other file-writing handler here.
    const appid = String((arg && arg.appid) || '').replace(/[^\w.-]/g, '_');
    if (!t || !appid) return;

    // Its own folder, never the cover cache: see util/stylizedArtwork.js for the tile this used to
    // overwrite on every Xbox game.
    const outputPath = stylizedArtwork.stylizedBackgroundPath(app.getPath('userData'), appid, imageUrl);
    if (!outputPath) return;
    // The result is a file, and the same picture always blurs to the same thing: downloading and
    // re-blurring it on every scan cost a full image pipeline per game for a file already on disk.
    try {
      if (fs.existsSync(outputPath)) return;
    } catch {
      /* unreadable - fall through and rebuild it */
    }
    const sharp = require('sharp');

    const res = await fetch(imageUrl, { signal: AbortSignal.timeout(SGDB_FETCH_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`Failed to fetch image: ${res.statusText}`);
    // Undici exposes arrayBuffer(), not node-fetch's buffer().
    const buffer = Buffer.from(await res.arrayBuffer());

    // Blur and calm only. The darkening is the page's own veil (--game-backdrop-veil in app.css),
    // the same for every source, so no tint is baked into the file.
    const processedBuffer = await sharp(buffer).blur(8).modulate({ saturation: 0.8 }).toBuffer();
    // Whole or not at all: a file that is there is never made again.
    writeFileAtomicSync(outputPath, processedBuffer);
  } catch (err) {
    debug.log(`[artwork] could not stylize the background: ${err.message || err}`);
  }
});

// Every label a platform emits maps to its icon (sourceIdentity.js), so a raw source label gets the
// right art; an unknown one gets Steam's.
ipcMain.on('fetch-source-img', (event, arg) => {
  // Use a generic icon for entries without a Steam appid.
  if (arg === 'Unconfigured') event.returnValue = path.join(__dirname, '../resources/img/file-text.png');
  else if (sourceIdentity.isSourceIconFile(arg)) event.returnValue = path.join(userData, 'Source', arg);
  else event.returnValue = path.join(userData, 'Source', sourceIdentity.sourceIconFile(arg) || 'steam.svg');
});

// ShellExecute (Start-Process), not spawn(): a detached Node child has no console handle, which
// crashes .NET GUI programs; also the EACCES fallback, ShellExecute elevates through UAC normally.
ipcMain.handle('launch-game-via-shell', async (event, { executable, args = '', workingDirectory = '', elevate = false } = {}) => {
  try {
    if (process.platform !== 'win32') {
      const error = await shell.openPath(String(executable || ''));
      if (error) throw new Error(error);
    } else {
      await launchViaWindowsShell({
        executable,
        args,
        workingDirectory: workingDirectory || path.dirname(String(executable || '')),
        elevate: elevate === true,
      });
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err && err.message ? err.message : String(err),
      // Declining the UAC prompt is a decision, not a fault - the caller must not report it as one.
      declined: isElevationDeclinedError(err),
    };
  }
});

/*
  "Delete game folder": the Recycle Bin first, a permanent delete only when the renderer comes back
  a second time with the choice made. It runs here rather than through remote.shell so the refusal
  is logged and inspected: Windows answers every recycle failure with one opaque line, and the file
  still open in the folder is what actually explains it. The safety gate is re-checked on this side
  because the path arrives from the renderer.
*/
ipcMain.handle('delete-game-folder', async (event, { dir, permanent = false } = {}) => {
  const uninstall = require(path.join(__dirname, '..', 'util', 'uninstall.js'));
  const { findRemovalBlocker } = require(path.join(__dirname, '..', 'util', 'folderRemoval.js'));
  const target = typeof dir === 'string' && dir ? path.resolve(dir) : '';
  if (!target || !uninstall.isSafeTrashTarget(target)) {
    debug.warn(`[uninstall] refused to delete ${target || '(empty path)'}: not a safe target`);
    return { ok: false, error: 'This folder is not a safe removal target.' };
  }
  try {
    if (permanent) await fs.promises.rm(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    else await shell.trashItem(target);
    debug.log(`[uninstall] ${permanent ? 'deleted' : 'recycled'} ${target}`);
    return { ok: true };
  } catch (err) {
    const blocker = findRemovalBlocker(target);
    const reason = err && err.message ? err.message : String(err);
    debug.warn(
      `[uninstall] could not ${permanent ? 'delete' : 'recycle'} ${target} => ${reason}` +
        (blocker.busy ? ` (in use: ${blocker.busy})` : '') +
        (blocker.denied ? ` (access denied: ${blocker.denied})` : '')
    );
    return { ok: false, error: reason, busy: blocker.busy, denied: blocker.denied };
  }
});

// A RetroAchievements game's ROM, the one file the renderer names: never its folder.
ipcMain.handle('trash-rom-file', async (event, { file } = {}) => {
  const uninstall = require(path.join(__dirname, '..', 'util', 'uninstall.js'));
  const target = typeof file === 'string' && file ? path.resolve(file) : '';
  if (!target || !uninstall.isSafeRomTarget(target)) {
    debug.warn(`[uninstall] refused to recycle ROM ${target || '(empty path)'}: not a safe target`);
    return { ok: false, error: 'This file is not a safe removal target.' };
  }
  try {
    await shell.trashItem(target);
    debug.log(`[uninstall] recycled ROM ${target}`);
    return { ok: true };
  } catch (err) {
    const reason = err && err.message ? err.message : String(err);
    debug.warn(`[uninstall] could not recycle ROM ${target} => ${reason}`);
    return { ok: false, error: reason };
  }
});

/* Settings > Advanced > Diagnostics: zip every log file. Hand-copying is not enough, several
   processes keep their log streams open and appending, so read each once here for a consistent
   snapshot without stopping anything. */
// The renderer's part of the export (library counts, Game Health reports), checked at the boundary:
// it becomes a file in an archive the user may post, so anything malformed or oversized is dropped.
const EXPORT_REPORT_MAX_CHARS = 4 * 1024 * 1024;
function rendererExportExtras(payload) {
  const extras = [];
  if (!payload || typeof payload !== 'object') return extras;
  const add = (name, value) => {
    try {
      const text = JSON.stringify(value, null, 2);
      if (text.length <= EXPORT_REPORT_MAX_CHARS) extras.push({ name, text: `${text}\n` });
    } catch {}
  };
  if (payload.library && typeof payload.library === 'object' && !Array.isArray(payload.library)) add('library.json', payload.library);
  if (Array.isArray(payload.gameHealth)) add('game_health.json', payload.gameHealth);
  return extras;
}

// Everything diagnostics.txt says, gathered at click time only. The network probe is the one slow
// part and is bounded by a single short timeout, since every host is asked at once.
// Folders whose drive explains a slow scan: the app's data, the saved library folders, the save roots
// of every host and Steam's libraries. Only their drive leaves this process (util/machineInfo.js).
function diagnosticDriveFolders() {
  const userDataDir = app.getPath('userData');
  const folders = [userDataDir];
  const add = (read) => {
    try {
      folders.push(...read());
    } catch (err) {
      debug.log(`[diag] a drive source could not be read: ${err.message || err}`);
    }
  };
  const { readUserDirEntries, userDirFile } = require(path.join(__dirname, '..', 'parser', 'userDirEntries.js'));
  add(() => readUserDirEntries(userDirFile(userDataDir)).filter((entry) => entry.enabled).map((entry) => entry.path));
  const winHosts = require(path.join(__dirname, '..', 'util', 'winHosts.js'));
  add(() => [...winHosts.hostPaths('APPDATA'), ...winHosts.hostPaths('PUBLIC')]);
  add(() => require(path.join(__dirname, '..', 'util', 'appHosts.js')).documentsFolders());
  const steamLibrary = require(path.join(__dirname, '..', 'parser', 'steamLibrary.js'));
  add(() => steamLibrary.libraryRoots(steamLibrary.steamClientDir()));
  return folders;
}

async function exportDiagnosticsText() {
  const diagnostics = require(path.join(__dirname, '..', 'util', 'diagnostics.js'));
  const machineInfo = require(path.join(__dirname, '..', 'util', 'machineInfo.js'));
  const { powershellPath } = require(path.join(__dirname, '..', 'util', 'windowsShellLaunch.js'));
  // Both bounded by their own timeout, run side by side so the export waits for the slower only.
  const [network, machine] = await Promise.all([
    diagnostics.probeNetwork(),
    machineInfo.machineReport({ paths: diagnosticDriveFolders(), powershell: powershellPath() }).catch((err) => {
      debug.log(`[diag] machine info failed: ${err.message || err}`);
      return { machine: null, drives: null };
    }),
  ]);
  const steamApi = network.find((entry) => entry.name === 'steam-api');
  const electronScreen = require('electron').screen;
  let registryBackend = 'n/a';
  if (process.platform === 'win32') {
    try {
      require('registry-js');
      registryBackend = 'registry-js';
    } catch {
      registryBackend = 'reg.exe fallback';
    }
  }
  const sections = {
    install: diagnostics.installReport({
      execPath: process.execPath,
      env: process.env,
      isPackaged: app.isPackaged,
      portable: isPortableBuild,
      openAtLogin: process.platform === 'linux' ? ipc.getStartWithWindows() : app.getLoginItemSettings().openAtLogin,
      locale: app.getLocale(),
      registryBackend,
      watchdog: `${getWatchdogState() || 'not supervised'}${monitorStartedAt ? `, up ${Math.round((Date.now() - monitorStartedAt) / 1000)}s` : ''}`,
    }),
    runtime: {
      appUptimeSeconds: Math.round(process.uptime()),
      mainMemoryMB: Math.round(process.memoryUsage().rss / 1048576),
      gpuCompositing: gpuCompositingState(),
    },
    machine: machine.machine,
    drives: machine.drives,
    clock: diagnostics.clockReport({ steamServerTime: steamApi && steamApi.serverTime }),
    network: network.map(({ name, ok, status, ms, error }) => ({ name, ok, status, ms, ...(error ? { error } : {}) })),
    'windows-notifications':
      process.platform === 'win32'
        ? diagnostics.windowsNotificationReport({ readInteger: require(path.join(__dirname, '..', 'util', 'reg.js')).readRegistryInteger, aumid: manifest.config.appid })
        : null,
    displays: diagnostics.displaysReport(electronScreen.getAllDisplays(), electronScreen.getPrimaryDisplay().id),
    settings: null,
    storage: diagnostics.storageReport({ userData: app.getPath('userData') }),
  };
  const text = diagnostics.formatDiagnostics(sections);
  const settings = Object.entries(diagnostics.settingsSnapshot(configJS))
    .map(([section, values]) => diagnostics.formatDiagnostics({ [`settings.${section}`]: values }))
    .join('');
  return `${text}${settings}`;
}

ipcMain.handle('export-logs', (_event, payload) => exportLogs(payload));

async function exportLogs(payload) {
  try {
    const logArchive = require(path.join(__dirname, '..', 'util', 'logArchive.js'));
    const AdmZip = require('adm-zip');
    const logsDir = path.join(app.getPath('userData'), 'logs');
    if (!fs.existsSync(logsDir)) return { ok: false, error: 'no-logs' };

    const res = await dialog.showSaveDialog(MainWin && !MainWin.isDestroyed() ? MainWin : undefined, {
      title: t('export-logs', 'Export logs', 'Exporter les journaux'),
      defaultPath: path.join(app.getPath('downloads'), logArchive.suggestedArchiveName(app.getVersion())),
      filters: [{ name: t('zip-archive', 'Zip archive', 'Archive zip'), extensions: ['zip'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };

    const extras = rendererExportExtras(payload);
    try {
      extras.unshift({ name: 'diagnostics.txt', text: await exportDiagnosticsText() });
    } catch (err) {
      // The logs are the point of the button: a report that fails to build must not cost them.
      debug.log(`[diag] export diagnostics failed: ${err.message || err}`);
    }

    const summary = logArchive.exportLogs({
      logsDir,
      destination: res.filePath,
      Zip: AdmZip,
      usernames: require(path.join(__dirname, '..', 'util', 'redact.js')).localUsernames(),
      extras,
      meta: {
        appVersion: app.getVersion(),
        versions: process.versions,
        platform: process.platform,
        release: os.release(),
      },
    });
    return { ok: true, path: summary.destination, count: summary.files.length, skipped: summary.skipped.length };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
}

require('./profileBackupIpc.js').register({
  getWindow: () => (MainWin && !MainWin.isDestroyed() ? MainWin : undefined),
  t,
  debug: { log: (message) => debug.log(message) },
  setQuitting: markUserQuit,
  // A scheduled backup due while a game runs waits for it to close (Settings can turn this off).
  isGameRunning: () => isGameRunning(),
});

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
ipcMain.handle('check-for-updates', checkForUpdatesManually);

/* Current updater state for a window that just loaded: the broadcast alone is not enough, a download
   can finish while the app sat in the tray with nobody listening yet. */
ipcMain.handle('get-update-status', () => currentUpdateStatus);
// The title-bar chip opens the offer, and brings the update window back after "Continue in the background".
ipcMain.handle('open-update-window', () => {
  showUpdateOffer();
  return Boolean(updateWindow && updateWindow.isOpen());
});

// Settings > What's new: the notes come from the site (and dev's changelog for nightlies), fetched
// here rather than by the page so the window never talks to the network itself.
ipcMain.handle('whats-new:load', (_event, request = {}) =>
  require(path.join(__dirname, '../util/whatsNew.js')).load({
    locale: typeof request.locale === 'string' ? request.locale : 'english',
    nightly: request.nightly === true,
  }),
);

// Steps > Browse and Share: the gallery is reached from here, only on those clicks, and every argument is re-checked in stepsGallery.js.
ipcMain.handle('steps-gallery:list', (_event, request) => require(path.join(__dirname, '../util/stepsGallery.js')).listSets(request));
ipcMain.handle('steps-gallery:fetch', (_event, request) => require(path.join(__dirname, '../util/stepsGallery.js')).fetchSet(request));
ipcMain.handle('steps-gallery:submit', (_event, request) => require(path.join(__dirname, '../util/stepsGallery.js')).submitSet(request));

// Stop a download in flight. Answers whether there was one, so the UI can drop a Cancel button that
// raced the download finishing instead of leaving it there doing nothing.
ipcMain.handle('cancel-update-download', () => ({ ok: cancelUpdateDownload() }));

// Settings > Advanced: clears every disposable cache the app knows (updater download cache, plus
// the re-fetchable Steam/Ubisoft schema, icon and emulator-tool caches - see the explicit allowlist
// in util/clearableCaches.js). Never touches settings, GBE backups, notification presets, theme
// images, or the Uplay R2 loader cache (no public source to re-download it from).
ipcMain.handle('clear-update-cache', async (event) => {
  if (updateDownloading || checksumRetryInFlight) return { ok: false, error: 'download-in-progress' };
  const result = { ok: true, error: null, updateFolder: null, updateCleared: false, updateError: null, clearedCaches: [] };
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
    result.updateFolder = cacheDir;
    result.updateCleared = hadContents;
  } catch (err) {
    // Non-fatal: still clear the other app caches even if the updater cache path could not be
    // resolved (e.g. a dev build missing dev-app-update.yml).
    debug.log(`[updater] could not clear the update cache: ${err.message || err}`);
    result.updateError = err && err.message ? err.message : String(err);
    result.updateCleared = false;
    result.ok = false;
    result.error = 'update-cache-clear-failed';
  }
  try {
    result.clearedCaches = await clearSafeCaches(userData);
  } catch (err) {
    debug.log(`[cache] could not clear app caches: ${err.message || err}`);
    result.ok = false;
    result.error = err && err.message ? err.message : String(err);
  }
  resetArtworkLookupCaches();
  try {
    event.sender.send('artwork-caches-cleared');
  } catch {
    /* the renderer may have closed while the cache clear was finishing */
  }
  return result;
});

/*
  Connecting an Epic, Steam or Xbox account is a leaf too: sign-in windows and the status handlers
  behind them, with nothing here calling back into them. accounts.js gets the main window and the
  config as getters, since a sign-in can be started from the tray with no window open at all.
*/
require('./accounts.js').register({
  userData,
  debug,
  t,
  appSecret,
  getConfig: () => configJS,
  getMainWindow: () => MainWin,
});
require('./translations.js').register({
  userData,
  debug,
  getConfig: () => configJS,
  reloadConfig: () => startEngines(),
  getMainWindow: () => MainWin,
});
require('./rockstarAccount.js').register({ userData, debug, t, getMainWindow: () => MainWin });
require('./eaAccount.js').register({ userData, debug, t, getConfig: () => configJS, getMainWindow: () => MainWin });

// A crash of this app can leave its Watchdog running, holding WS port 8082 and the instance lock,
// so look for one once before the first launch. Asynchronous: the renderer's synchronous IPC waits
// on this thread while the window loads. util/staleWatchdog.js says when netstat still runs.
function killWatchdog() {
  return sweepStaleWatchdog({ exeName: path.basename(process.execPath), log: (message) => debug.log(`[watchdog] ${message}`) }).catch((err) =>
    debug.log(`[watchdog] stale sweep failed: ${err.message}`)
  );
}

// Supervise the Watchdog monitor: we re-launch this executable in ELECTRON_RUN_AS_NODE mode with an
// 'ipc' channel (koffi native deps are ABI-stable), forward its overlay/notification requests here,
// and re-spawn it on unexpected exit.
let monitorProc = null;
let monitorRespawnTimer = null;
let watchdogStatusInterval = null;
let monitorRespawnDelay = 3000;
let watchdogSwept = false;
let monitorStartedAt = 0;
let monitorHeartbeatAt = 0;

// What to show on the title-bar indicator. Null means "no supervised child to speak for" (a dev
// run, or the gap between a crash and its respawn) and the caller falls back to the named-pipe
// probe. See util/watchdogState.js for why the heartbeat beats the probe when we do have a child.
function getWatchdogState() {
  return deriveWatchdogState({
    alive: Boolean(monitorProc && monitorProc.exitCode === null && !monitorProc.killed),
    startedAt: monitorStartedAt,
    heartbeatAt: monitorHeartbeatAt,
  });
}

// Connects to the pipe the Watchdog listens on: a named pipe on Windows, a Unix socket elsewhere.
function probeWatchdogPipe() {
  return new Promise((resolve) => {
    const client = require('net').createConnection(require(path.join(__dirname, '../util/watchdogPipe.js')).watchdogPipePath());
    client.on('connect', () => {
      resolve(true);
      client.end();
    });
    client.on('error', () => resolve(false));
  });
}

function currentWatchdogStatus() {
  return resolveWatchdogState(getWatchdogState(), probeWatchdogPipe);
}

// Asked by the window as it loads: the 5-second push alone left the indicator on its placeholder
// "starting" look for the first seconds of every opening, longer while the window was busy (#244).
ipcMain.handle('get-watchdog-status', () => currentWatchdogStatus());

// Route a monitor IPC message. It sends { argv: ['--wintype=overlay'|'notification', ...] } in place
// of the legacy `Achievement Watcher.exe --wintype=...` spawn; feed it through the existing dispatch.
function handleMonitorMessage(msg) {
  try {
    // Checked first: this is by far the most frequent message, and it must be recorded even while
    // something below it would throw.
    if (msg && msg.heartbeat) {
      monitorHeartbeatAt = Date.now();
      noteMonitorSubsystems(msg.heartbeat.failed);
      return;
    }
    if (msg && Array.isArray(msg.argv)) parseArgs(readWindowArgs(msg.argv));
    else if (msg && msg.overlayControl) handleOverlayControl(msg.overlayControl.action, msg.overlayControl.payload);
    else if (msg && msg.notificationExpand) notificationExpander().toggle();
    else if (msg && msg.registerOverlayHotkey) registerOverlayHotkey(msg.registerOverlayHotkey.hotkey);
    else if (msg && msg.gameActivity) setGameActivity(msg.gameActivity.count);
    else if (msg && msg.artworkPrefetch) prefetchSquareGameLogo(msg.artworkPrefetch);
    else if (msg && msg.achievementUnlocked) forwardUnlockToLibrary(msg.achievementUnlocked);
    else if (msg && msg.achievementProgress) forwardProgressToLibrary(msg.achievementProgress);
    else if (msg && msg.gameSession) forwardSessionToLibrary(msg.gameSession);
    else if (msg && msg.desktopNotification) desktopNotifier().show(msg.desktopNotification);
    else if (msg && msg.windowsToast) showMonitorToast(msg.windowsToast);
    else if (msg && msg.playSound) toastSoundPlayer().play(msg.playSound);
    else if (msg && msg.epicAccount) answerMonitorEpicAccount(msg.epicAccount);
    else if (msg && msg.captureSaved) captureStorage().noteCapture();
    else if (msg && msg.deckyCommand) handleDeckyCommand(msg.deckyCommand);
    else if (msg && (msg.souvenirCapture || msg.clipRecorder) && process.platform === 'linux') linuxSouvenirs().handle(msg);
  } catch (err) {
    debug.log(`[monitor] message handling failed: ${err.message || err}`);
  }
}

async function answerMonitorEpicAccount(request) {
  const answer = await require('./accounts.js').answerEpicAccount(request);
  if (!monitorProc || monitorProc.exitCode !== null || monitorProc.killed || !monitorProc.connected) return;
  try {
    monitorProc.send(answer);
  } catch (err) {
    debug.log(`[epic] could not answer the monitor: ${err.message || err}`);
  }
}

let cachedLinuxSouvenirs = null;
function linuxSouvenirs() {
  if (!cachedLinuxSouvenirs) {
    cachedLinuxSouvenirs = require('./souvenirLinux.js').createSouvenirService({
      electron: require('electron'),
      userData: app.getPath('userData'),
      log: (message) => debug.log(message),
      reply: (message) => {
        if (!monitorProc || monitorProc.exitCode !== null || monitorProc.killed || !monitorProc.connected) return;
        try {
          monitorProc.send(message);
        } catch (err) {
          debug.log(`[clip] could not answer the monitor: ${err.message || err}`);
        }
      },
    });
  }
  return cachedLinuxSouvenirs;
}

// Settings > Souvenirs on Linux: is gpu-screen-recorder there, and what did software clips cost.
ipcMain.handle('souvenir:linux-status', () => (process.platform === 'linux' ? linuxSouvenirs().status() : null));

let cachedWindowDiagnostics = null;
// Linux: where the compositor really put a window, beside where AW asked (util/linuxWindowDiagnostics.js).
function linuxWindowDiagnostics() {
  if (!cachedWindowDiagnostics) {
    const facts = linuxSession.sessionFacts();
    cachedWindowDiagnostics = require('../util/linuxWindowDiagnostics.js').createWindowDiagnostics({ log: (message) => debug.log(message), session: () => facts });
  }
  return cachedWindowDiagnostics;
}

let cachedDesktopNotifier = null;
function desktopNotifier() {
  if (!cachedDesktopNotifier) {
    cachedDesktopNotifier = require('./desktopNotification.js').createDesktopNotifier({
      Notification,
      onClick: (target) => openMainWindowForNotification(target),
      log: (message) => debug.log(message),
    });
  }
  return cachedDesktopNotifier;
}

let cachedCaptureStorage = null;
function captureStorage() {
  if (!cachedCaptureStorage) {
    const captures = require('./achievementCaptures.js');
    cachedCaptureStorage = require('./captureStorage.js').createCaptureStorage({
      userData,
      souvenir: () => captures.souvenirSettings(userData),
      measure: () => captures.storedBytes(userData),
      warn: (gigabytes) =>
        desktopNotifier().notify(
          {
            title: t('captures-size-title', 'Your captures take {size} GB', 'Tes captures prennent {size} Go', { size: Math.round(gigabytes) }),
            body: t(
              'captures-size-body',
              'Delete the ones you no longer need, or change the limit in Settings > Captures.',
              'Supprime celles dont tu n’as plus besoin, ou change la limite dans Paramètres > Captures.'
            ),
            icon: path.join(__dirname, '../resources/icon/icon.png'),
          },
          () => openMainWindowForNotification()
        ),
      log: (message) => debug.log(message),
    });
  }
  return cachedCaptureStorage;
}

let cachedToastSoundPlayer = null;
function toastSoundPlayer() {
  if (!cachedToastSoundPlayer) {
    cachedToastSoundPlayer = require('./soundPlayer.js').createSoundPlayer({ BrowserWindow, log: (message) => debug.log(message) });
  }
  return cachedToastSoundPlayer;
}

// The Watchdog's Windows toasts are posted from here, under the app's AppUserModelID, so that no
// toast starts PowerShell (watchdog/util/powertoast.js); the Watchdog waits for this answer.
async function showMonitorToast(request) {
  const id = String((request && request.id) || '');
  if (!id) return;
  const result = await desktopNotifier()
    .showToastXml(request.xml, { hideAfterMs: Number(request.hideAfterMs) || 0 })
    .catch((err) => ({ ok: false, reason: err.message || String(err) }));
  if (!result.ok) debug.log(`[notify] Windows did not show the toast: ${result.reason}`);
  if (!monitorProc || monitorProc.exitCode !== null || monitorProc.killed || !monitorProc.connected) return;
  try {
    monitorProc.send({ windowsToastResult: { id, ok: result.ok === true, reason: result.reason || '' } });
  } catch (err) {
    debug.log(`[monitor] toast outcome report failed: ${err.message || err}`);
  }
}

// The library only re-reads saves on a scan, so without this an unlock reached the tile only after
// a restart. A hidden window still gets it: closing to the tray keeps the same page alive.
function forwardUnlockToLibrary(unlock) {
  const name = String((unlock && unlock.name) || '');
  if (!name || !MainWin || MainWin.isDestroyed() || MainWin.webContents.isDestroyed()) return;
  MainWin.webContents.send('achievement-unlock', {
    appid: String(unlock.appid || ''),
    steamappid: String(unlock.steamappid || ''),
    ach_data: { name, UnlockTime: Number(unlock.time) || 0 },
  });
}

function forwardProgressToLibrary(progress) {
  const name = String((progress && progress.name) || '');
  if (!name || !MainWin || MainWin.isDestroyed() || MainWin.webContents.isDestroyed()) return;
  MainWin.webContents.send('achievement-progress', {
    appid: String(progress.appid || ''),
    steamappid: String(progress.steamappid || ''),
    ach_data: { name, CurProgress: Number(progress.current) || 0, MaxProgress: Number(progress.max) || 0 },
  });
}

function forwardSessionToLibrary(session) {
  if (!MainWin || MainWin.isDestroyed() || MainWin.webContents.isDestroyed()) return;
  MainWin.webContents.send('game-session', {
    appid: String(session.appid || ''),
    steamappid: String(session.steamappid || ''),
    startedAt: Number(session.startedAt) || 0,
  });
}

/* Resolve a game's square logo while it starts, not while its notification is on screen: the answer
   lands in the same cache both transports read, so the unlock/playtime card paints it instantly. */
// Bounded for the same reason: one entry per distinct game started, for as long as the daemon runs.
// It only exists to skip a repeat prefetch, so an evicted key costs one extra cached lookup.
const SQUARE_LOGO_PREFETCH_CAP = 300;
const squareLogoPrefetched = new Set();
async function prefetchSquareGameLogo(request) {
  const appid = String((request && request.appid) || '').trim();
  const libraryAppid = String((request && request.libraryAppid) || '').trim();
  const name = String((request && request.name) || '').trim();
  if (!appid && !name) return;
  const key = `${appid}\0${name.toLowerCase()}`;
  if (squareLogoPrefetched.has(key)) return;
  squareLogoPrefetched.add(key);
  while (squareLogoPrefetched.size > SQUARE_LOGO_PREFETCH_CAP) {
    squareLogoPrefetched.delete(squareLogoPrefetched.values().next().value);
  }
  try {
    const icon = await fetchSteamGridDbIcon(name, appid);
    if (icon && icon.url) await fetchSteamIcon(icon.url, appid);
  } catch (err) {
    debug.log(`[artwork] square logo prefetch failed for "${name || appid}": ${err.message || err}`);
  }
  /* Also extract the executable's own icon while starting: the Watchdog has no PE reader, so the
     file must already be in the shared cache before the first toast is due. */
  try {
    const executable = configuredExecutable(libraryAppid, appid);
    if (executable) await fetchExecutableIcon(executable, appid);
  } catch (err) {
    debug.log(`[artwork] executable icon prefetch failed for "${name || appid}": ${err.message || err}`);
  }
}

/* Tell the monitor what became of an overlay notification it asked for (it cannot see this window).
   Two stages: 'accepted' (renderable, sent before artwork fetch) and 'rendered' (window actually
   loaded, or not). See watchdog/notification/overlayAck.js. */
function reportNotificationOutcome(id, stage, ok, reason = '') {
  if (!id) return;
  if (!monitorProc || monitorProc.exitCode !== null || monitorProc.killed || !monitorProc.connected) return;
  try {
    monitorProc.send({ notificationResult: { id: String(id), stage, ok: ok === true, reason } });
  } catch (err) {
    debug.log(`[monitor] notification outcome report failed: ${err.message || err}`);
  }
}

// Tell the monitor whether the overlay is on screen: it owns the hotkey flag, so a change it did not
// initiate must be reported from the window's own lifecycle events (redundant sends are dropped).
function notifyMonitorOverlayState(opened) {
  if (!monitorProc || monitorProc.exitCode !== null || monitorProc.killed || !monitorProc.connected) return;
  try {
    monitorProc.send({ overlayState: { opened: opened === true } });
  } catch (err) {
    debug.log(`[monitor] overlay state sync failed: ${err.message || err}`);
  }
}

// Frees the resident working set (measured 211 MB) idle Chromium keeps until Windows reclaims it.
// Not on a timer, repeated trims thrash; fires once per idle transition with a cooldown.
const IDLE_TRIM_DELAY_MS = 5000;
const IDLE_TRIM_MIN_INTERVAL_MS = 2 * 60 * 1000;
let idleTrimTimer = null;
let lastIdleTrimAt = 0;

function scheduleIdleTrim(reason) {
  if (idleTrimTimer) return;
  if (Date.now() - lastIdleTrimAt < IDLE_TRIM_MIN_INTERVAL_MS) return;
  idleTrimTimer = setTimeout(() => {
    idleTrimTimer = null;
    // Anything back on screen means the pages are in use again; leave them alone.
    if (MainWin || overlayVisible) return;
    if (!monitorProc || monitorProc.exitCode !== null || monitorProc.killed || !monitorProc.connected) return;
    lastIdleTrimAt = Date.now();
    try {
      // getAppMetrics is the only complete list of this app's Chromium processes (GPU, network,
      // utility); the Watchdog is this process's child and knows its own pid.
      const pids = app.getAppMetrics().map((metric) => metric.pid);
      monitorProc.send({ trimWorkingSets: { pids, reason } });
    } catch (err) {
      debug.log(`[memory] idle trim request failed: ${err.message || err}`);
    }
  }, IDLE_TRIM_DELAY_MS);
  if (typeof idleTrimTimer.unref === 'function') idleTrimTimer.unref();
}

// The overlay hotkey was pressed. The Watchdog decides what it means (which game is running, whether
// the overlay is already up), so this only reports the press.
function notifyMonitorOverlayHotkey() {
  if (!monitorProc || monitorProc.exitCode !== null || monitorProc.killed || !monitorProc.connected) return;
  try {
    monitorProc.send({ overlayHotkeyPressed: true });
  } catch (err) {
    debug.log(`[monitor] overlay hotkey press could not be delivered: ${err.message || err}`);
  }
}

// Schedule the supervised respawn with an exponential backoff (3s -> 6s -> 12s -> ... -> 60s cap)
// so a monitor that crashes in a loop (bad code, missing native module, config corruption) does not
// hammer the machine every three seconds. The backoff resets once a child survives 30 seconds.
/*
  A beating heart only proves the monitor's event loop turns. A watcher that failed to start leaves
  it running and tracking less than it should, which used to be visible only in the monitor's own
  log. Reported here once per change, not once per beat.
*/
let lastMonitorFailures = '';
function noteMonitorSubsystems(failed) {
  const list = Array.isArray(failed) ? failed : [];
  const key = list.map((entry) => `${entry && entry.name}:${(entry && entry.detail) || ''}`).join('|');
  if (key === lastMonitorFailures) return;
  lastMonitorFailures = key;
  if (list.length === 0) {
    debug.log('[monitor] every subsystem is running');
    return;
  }
  for (const entry of list) debug.log(`[monitor] subsystem "${entry && entry.name}" is not running: ${(entry && entry.detail) || 'unknown reason'}`);
}

function scheduleMonitorRespawn() {
  if (app.isQuiting || monitorRespawnTimer) return;
  const delay = monitorRespawnDelay;
  monitorRespawnDelay = Math.min(monitorRespawnDelay * 2, 60000);
  monitorRespawnTimer = setTimeout(() => {
    monitorRespawnTimer = null;
    launchWatchdog();
  }, delay);
  debug.log(`[monitor] respawn scheduled in ${delay}ms`);
}

// The main window is usually not created yet when this first runs (createMainWindow() runs after
// launchWatchdog() on a fresh start), so callers must not assume a non-null result means "no window".
function getRendererPid() {
  try {
    if (MainWin && !MainWin.isDestroyed() && MainWin.webContents && !MainWin.webContents.isDestroyed()) {
      const rendererPid = MainWin.webContents.getOSProcessId();
      if (Number.isInteger(rendererPid) && rendererPid > 0) return rendererPid;
    }
  } catch {}
  return null;
}

// Covers the gap AW_APP_PIDS cannot: on a fresh launch the watchdog reads its env before
// createMainWindow() gives the renderer its OS PID, so the Escape-to-game safeguard needs this too.
function notifyWatchdogOfAppPid() {
  const rendererPid = getRendererPid();
  if (!rendererPid) return;
  if (!monitorProc || monitorProc.exitCode !== null || monitorProc.killed || !monitorProc.connected) return;
  try {
    monitorProc.send({ appPid: rendererPid });
  } catch {}
}

function watchdogDir() {
  return path.join(manifest.config.debug ? path.join(__dirname, '../../') : path.dirname(process.execPath), 'watchdog');
}

let gamescopeHost = null;
function gamescope() {
  if (!gamescopeHost) {
    gamescopeHost = require('../util/gamescope.js').createGamescope({
      koffiPath: path.join(watchdogDir(), 'node_modules', 'koffi'),
      log: (line) => debug.log(line),
    });
  }
  return gamescopeHost;
}

// Before the Watchdog picks its toast id, so a portable copy or a deleted shortcut still gets AW's
// own name instead of Xbox Game Bar's. The icon sits beside the executable, outside app.asar. Dev
// runs leave the installed app's key alone. The uninstaller removes it; a portable copy's stays,
// which is harmless: it only names an id nothing else uses.
let toastRegistrationChecked = false;
function registerToastIdentity() {
  if (toastRegistrationChecked || manifest.config.debug || process.platform !== 'win32') return;
  toastRegistrationChecked = true;
  try {
    const result = require('../util/toastRegistration.js').ensureToastRegistration({
      aumid: manifest.config.appid,
      displayName: 'AW Next',
      iconPath: path.join(watchdogDir(), 'notification', 'icon', 'icon.png'),
    });
    if (result === 'written') debug.log('[toast] registered the app id for notifications');
  } catch (err) {
    debug.warn(`[toast] could not register the app id: ${err && err.message}`);
  }
}

function launchWatchdog() {
  registerToastIdentity();
  // Must clearTimeout AND null the handle: scheduleMonitorRespawn() treats a non-null
  // monitorRespawnTimer as already pending and bails, so a stale handle would silently disable respawn.
  clearTimeout(monitorRespawnTimer);
  monitorRespawnTimer = null;
  if (monitorProc && monitorProc.exitCode === null && !monitorProc.killed) {
    return { ok: true }; // already running - idempotent
  }

  const wdDir = watchdogDir();

  // Validate the launch chain up front. Missing pieces (notably watchdog/node_modules) would
  // otherwise fail in ways that are hard to diagnose from a detached child.
  const requiredPaths = {
    'watchdog dir': wdDir,
    'watchdog/node_modules': path.join(wdDir, 'node_modules'),
  };
  for (const [label, p] of Object.entries(requiredPaths)) {
    if (!fs.existsSync(p)) {
      debug.log(`[monitor] Cannot launch: missing ${label} at ${p}`);
      return { ok: false, error: `missing ${label}` };
    }
  }

  // Run the monitor under Electron's own Node (ELECTRON_RUN_AS_NODE; replaces the bundled node.exe),
  // with a 256 MB V8 ceiling: a limit, not a reservation. 128 MB was reached by a 100,000-row game
  // index, which is read again beside the old one on every library scan. Its allocations come in
  // small bursts, so a 1 MB young generation is enough: measured 3 MB less resident, no CPU.
  const nodeOpts = [process.env.NODE_OPTIONS, '--max-old-space-size=256', '--max-semi-space-size=1'].filter(Boolean).join(' ');
  const env = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    NODE_OPTIONS: nodeOpts,
    AW_USER_DATA: userData,
    // The installation key, so the Watchdog can read the Xbox auth file the app wrote. Passed on
    // this spawn only - see appSecret() for why it is not in the ambient environment.
    AW_SECRET: appSecret(),
    // Where the bundled notification sounds live, so the Watchdog's Windows toasts play the
    // same sound files as the in-game overlay (user-imported sounds are under <userData>/sounds).
    AW_SOUNDS_DIR: path.join(__dirname, '../sounds'),
    // Toasts should appear under AW's own identity, not a borrowed Xbox app id. Registered by
    // registerToastIdentity() or the installer's shortcut; the Watchdog falls back to legacy ids when unregistered.
    AW_AUMID: manifest.config.appid || '',
    // URI scheme a toast click activates. Empty when registration failed (or in a dev run), in
    // which case the Watchdog omits the activation instead of emitting one that goes nowhere.
    AW_TOAST_PROTOCOL: toastProtocolReady ? TOAST_PROTOCOL : '',
    // Lets the Watchdog's Escape-on-overlay-open helper avoid injecting input into AW's own window.
    // MainWin may not exist yet on a fresh launch; notifyWatchdogOfAppPid() covers that gap.
    AW_APP_PIDS: [String(process.pid), getRendererPid()]
      .filter(Boolean)
      .join(','),
    // Steam's Game Mode shows no system notification, so the Watchdog sends every one to the overlay.
    AW_GAMESCOPE: gamescope().isActive() ? '1' : '',
  };

  try {
    const child = spawn(process.execPath, [path.join(wdDir, 'watchdog.js')], {
      cwd: require('../util/workingFolder.js').workingFolderFor(wdDir),
      env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'], // 'ipc' => process.send()/'message' in the child
    });
    monitorProc = child;
    // Reset before any beat can arrive: a stale timestamp from the previous child would make a
    // freshly spawned monitor look instantly healthy (or instantly wedged).
    monitorStartedAt = Date.now();
    monitorHeartbeatAt = 0;
    // Same reason: a replacement monitor must report its own subsystems, not inherit the last one's.
    lastMonitorFailures = '';
    child.stdout?.on('data', (d) => debug.log(`[monitor] ${String(d).trimEnd()}`));
    child.stderr?.on('data', (d) => debug.log(`[monitor:err] ${String(d).trimEnd()}`));
    child.on('message', handleMonitorMessage);
    child.on('error', (err) => {
      // spawn failure emits 'error' but not 'exit'; without clearing it, the stale monitorProc would
      // report "already running" forever and the monitor would stay dead for the session.
      debug.log(`[monitor] spawn error: ${err.message}`);
      if (monitorProc === child) monitorProc = null;
      unregisterOverlayHotkey();
      // Only the monitor can tell us a game ended. If it dies mid-session the count would stay
      // above zero forever and updates would never be offered again.
      setGameActivity(0);
      scheduleMonitorRespawn();
    });
    child.on('exit', (code, signal) => {
      debug.log(`[monitor] exited code=${code}${signal ? ` signal=${signal}` : ''}`);
      const wasCurrent = monitorProc === child;
      if (wasCurrent) monitorProc = null; // only clear if still the current child
      if (wasCurrent) setGameActivity(0); // see the spawn-error handler above
      // Nothing is left to act on the overlay shortcut, and a combination this app holds is one no
      // other application can use. The respawned monitor asks for it again on its settings load.
      if (wasCurrent) unregisterOverlayHotkey();
      if (wasCurrent) scheduleMonitorRespawn(); // manual restarts take over their own relaunch
    });
    // Backoff reset: if this child survives 30s the crash loop is likely over.
    const stableTimer = setTimeout(() => {
      if (!app.isQuiting) monitorRespawnDelay = 3000;
    }, 30000);
    child.once('exit', () => clearTimeout(stableTimer));
    child.once('error', () => clearTimeout(stableTimer));
    debug.log('[monitor] launched (node.exe watchdog.js, ipc channel)');
    return { ok: true };
  } catch (err) {
    debug.log(`[monitor] exception launching: ${err.message}`);
    scheduleMonitorRespawn();
    return { ok: false, error: err.message };
  }
}

// Manual restart (Settings button or tray menu): kill the current child then relaunch so it always
// loads the current code. We wait for the child's actual 'exit' (port 8082 is then free) instead of
// a fixed sleep, with a safety fallback in case the exit event is lost.
function restartWatchdog() {
  monitorRespawnDelay = 3000;
  const child = monitorProc;
  monitorProc = null;
  if (!child || child.exitCode !== null || child.killed) return launchWatchdog();
  const fallback = setTimeout(() => launchWatchdog(), 5000);
  child.once('exit', () => {
    clearTimeout(fallback);
    launchWatchdog();
  });
  try {
    child.kill();
  } catch {
    clearTimeout(fallback);
    return launchWatchdog();
  }
  return { ok: true };
}

ipcMain.handle('start-watchdog', async (event) => {
  event.sender.send('reset-watchdog-status');
  return restartWatchdog();
});

// The renderer re-seeds cfg/gameIndex.json at scan end; ask the Watchdog to reload it so new non-Steam
// games are tracked without a restart (no-op when it's down). A reset game's unlock baseline lives in
// the monitor's memory too, so deleting the file is not enough, ask it to drop the game explicitly.
ipcMain.handle('watchdog-forget-achievement-baseline', (event, appid, keepFile) => {
  if (!appid) return false;
  if (!monitorProc || monitorProc.exitCode !== null || monitorProc.killed || !monitorProc.connected) return false;
  try {
    monitorProc.send({ forgetAchievementBaseline: { appid: String(appid), keepFile: keepFile === true } });
    return true;
  } catch (err) {
    debug.log(`[monitor] achievement baseline reset request failed: ${err.message}`);
    return false;
  }
});

// Relocking one achievement must not empty the whole baseline: the next write would then seed and
// re-announce the most recent unlocks.
ipcMain.handle('watchdog-relock-achievement', (event, request) => {
  const appid = request && request.appid;
  const names = request && Array.isArray(request.names) ? request.names.map(String) : [];
  if (!appid || names.length === 0) return false;
  if (!monitorProc || monitorProc.exitCode !== null || monitorProc.killed || !monitorProc.connected) return false;
  try {
    monitorProc.send({ relockAchievement: { appid: String(appid), names } });
    return true;
  } catch (err) {
    debug.log(`[monitor] achievement relock request failed: ${err.message}`);
    return false;
  }
});

// Any detected game blocks a relock: the Watchdog reports how many run, not which. Without a
// connected Watchdog the count says nothing, so the answer is unknown (null), which refuses too.
function anyGameRunning() {
  if (!monitorProc || monitorProc.exitCode !== null || monitorProc.killed || !monitorProc.connected) return null;
  return isGameRunning();
}
ipcMain.handle('game-activity:running', () => anyGameRunning());

// "Last played" edited in the library: a running session of that game must not stamp now over it.
ipcMain.handle('watchdog-pin-last-played', (event, request) => {
  const appid = request && request.appid;
  const at = Number(request && request.at);
  if (!appid || !Number.isSafeInteger(at) || at <= 0) return false;
  if (!monitorProc || monitorProc.exitCode !== null || monitorProc.killed || !monitorProc.connected) return false;
  try {
    monitorProc.send({ pinLastPlayed: { appid: String(appid), at } });
    return true;
  } catch (err) {
    debug.log(`[monitor] last played pin request failed: ${err.message}`);
    return false;
  }
});

ipcMain.handle('watchdog-reload-playtime-index', () => {
  if (!monitorProc || monitorProc.exitCode !== null || monitorProc.killed || !monitorProc.connected) return false;
  try {
    monitorProc.send({ reloadPlaytimeIndex: true });
    return true;
  } catch (err) {
    debug.log(`[monitor] playtime index reload request failed: ${err.message}`);
    return false;
  }
});

// Background emulator auto-fix: while the window is closed, periodically apply the same one-shot
// fix the UI scan does (gated by emulator.autoApplyNewGames), toasting each game actually fixed.
let bgAutoFixTimer = null;
let bgAutoFixInFlight = false;
// When the window was last put away: the refresh pass rebuilds the library headless only after it.
let windowLeftAt = 0;
let bgKnownAppids = null; // baseline of discovered appids; null until the first full pass seeds it
// The same for the launcher-database pass, which only compares with itself (detectRegistryAppids).
let bgKnownRegistryAppids = null;
// Mirror of the renderer's unrenderable-appid memory (see seedNewGameScanBaseline in app.js): an
// appid discovery keeps finding but makeList never returns must not re-trigger a scan every poll.
const BG_UNRENDERABLE_MISS_LIMIT = 2;
const bgUnrenderableAppids = new Map();

function recordBackgroundScanMisses(discoveredIds, renderedList) {
  if (!Array.isArray(renderedList)) return;
  const rendered = new Set(renderedList.map((game) => String(game && game.appid)));
  for (const id of discoveredIds) {
    const key = String(id);
    if (rendered.has(key)) bgUnrenderableAppids.delete(key);
    else bgUnrenderableAppids.set(key, (bgUnrenderableAppids.get(key) || 0) + 1);
  }
}
const BG_AUTOFIX_INTERVAL_MS = 15 * 60 * 1000;
const BG_AUTOFIX_FULL_EVERY_TICKS = 4; // ~1 hour
let bgAutoFixTicks = 0;
// Safety valve: "game running" can be a background Steam app mistaken for one (DSX, Wallpaper
// Engine) until blacklisted, which would otherwise suspend the scan forever. Caps that cost.
const BG_AUTOFIX_MAX_HELD_TICKS = 8;
let bgAutoFixHeldTicks = 0;

function notifyEmulatorFixed(game) {
  try {
    if (configJS && configJS.notification && configJS.notification.notify === false) return; // master notif switch
    const name = (game && game.name) || `AppID ${game && game.appid}`;
    desktopNotifier()
      .notify({
        title: t('emulator-fix-applied', 'Emulator fix applied', 'Correctif émulateur appliqué'),
        body: t('x-is-ready-achievements-enabled', '{name} is ready - achievements enabled.', '{name} est prêt - succès activés.', { name }),
        icon: path.join(__dirname, '../resources/icon/icon.png'),
      })
      .then((shown) => shown && debug.log(`[bg-autofix] toast: emulator fix applied for ${name}`));
  } catch (err) {
    debug.log(`[bg-autofix] notify failed: ${err.message || err}`);
  }
}

// Watches the folders the last pass read, so a new install gets its fix within seconds. Events
// while a game runs or the window is open wait for the next regular tick.
let bgFolderWatch = null;

function armBackgroundFolderWatch() {
  if (bgFolderWatch) bgFolderWatch.close();
  bgFolderWatch = null;
  // The window arms its own watch while open; both would double the inotify watches.
  if (MainWin) return;
  bgFolderWatch = require(path.join(__dirname, '../util/folderWatch.js')).createFolderWatch({
    dirs: getScanHost().scannedFolders(),
    onChange: () => {
      if (!MainWin && !isGameRunning()) runBackgroundAutoFix('folder-change');
    },
    log: (line) => debug.log(line),
  });
}

/*
  The installs this tick finds that no earlier pass knew. Stats the folders the last scan read first,
  or trusts the folder watch when it saw nothing move; with none moved, a full tick reads only the
  launcher databases and the registry, never the game folders (#244). A full tick always stats.
*/
async function backgroundNewInstalls(reason) {
  const host = getScanHost();
  const isNew = (id, known) => !known.has(id) && (bgUnrenderableAppids.get(id) || 0) < BG_UNRENDERABLE_MISS_LIMIT;
  // Only the timer counts ticks: a burst of folder events must not bring the hourly pass forward.
  const timed = reason !== 'folder-change';
  if (timed) bgAutoFixTicks += 1;
  const fullTick = timed && bgAutoFixTicks % BG_AUTOFIX_FULL_EVERY_TICKS === 0;
  if (!fullTick && bgFolderWatch && bgFolderWatch.isQuiet()) return [];
  if (bgFolderWatch) bgFolderWatch.markSwept();
  if (await host.discoveryInputsUnchanged()) {
    if (!fullTick) return [];
    const found = (await host.detectRegistryAppids(configJS)).map(String);
    const previous = bgKnownRegistryAppids;
    bgKnownRegistryAppids = new Set(found);
    if (previous === null) return [];
    return found.filter((id) => !previous.has(id) && isNew(id, bgKnownAppids));
  }
  const discovered = (await host.detectInstalledAppids(configJS)).map(String);
  armBackgroundFolderWatch(); // the walk may have read new folders
  const fresh = discovered.filter((id) => isNew(id, bgKnownAppids));
  bgKnownAppids = new Set(discovered);
  return fresh;
}

// Stored like the window's own scan, so the next opening reuses it instead of scanning again (#244).
function storeBackgroundLibrary(scan) {
  if (MainWin) return;
  try {
    const librarySnapshot = require(path.join(__dirname, '../util/librarySnapshot.js'));
    librarySnapshot.write(userData, configJS, scan.list, {
      appVersion: app.getVersion(),
      fingerprint: scan.fingerprint,
      discoveredAppids: scan.discoveredAppids,
    });
  } catch (err) {
    debug.log(`[bg-autofix] library not stored: ${err.message || err}`);
  }
}

// Whether the library may be rebuilt with no window open: only once the window was used since the
// stored library was written, so a tray-only user never pays for scans nobody looks at (#244).
function windowUsedSinceStoredLibrary() {
  if (!(windowLeftAt > 0)) return false;
  try {
    const librarySnapshot = require(path.join(__dirname, '../util/librarySnapshot.js'));
    return windowLeftAt > fs.statSync(librarySnapshot.snapshotFile(userData)).mtimeMs;
  } catch {
    return true;
  }
}

// What the stored library's scan discovered: the first poll compares with it, and reads its folders,
// instead of rescanning the whole library at every start.
function storedDiscoveryBaseline() {
  const entry = require(path.join(__dirname, '../util/librarySnapshot.js')).readEntry(userData, configJS);
  if (!entry || !Array.isArray(entry.discoveredAppids) || entry.discoveredAppids.length === 0) return null;
  if (entry.fingerprint) getScanHost().hintScanFolders(entry.fingerprint);
  return new Set(entry.discoveredAppids.map(String));
}

async function runBackgroundAutoFix(reason) {
  if (MainWin) return; // window open → the renderer's own new-game scan handles fixes
  // Not while playing: this is the heaviest background task (achievement engine + every fourth tick
  // walking library/db/registry), and the game owns the frame budget.
  if (isGameRunning() && bgAutoFixHeldTicks < BG_AUTOFIX_MAX_HELD_TICKS) {
    bgAutoFixHeldTicks += 1;
    debug.log(`[bg-autofix] a game is running - holding the ${reason} scan (${bgAutoFixHeldTicks}/${BG_AUTOFIX_MAX_HELD_TICKS})`);
    return;
  }
  if (bgAutoFixHeldTicks >= BG_AUTOFIX_MAX_HELD_TICKS) {
    debug.log(`[bg-autofix] held for ${bgAutoFixHeldTicks} ticks - scanning anyway`);
  }
  bgAutoFixHeldTicks = 0;
  if (bgAutoFixInFlight) return;
  try {
    await startEngines(); // loads configJS
  } catch (err) {
    debug.log(`[bg-autofix] startEngines failed: ${err.message || err}`);
    return;
  }
  if (!configJS || !configJS.emulator || configJS.emulator.autoApplyNewGames === false) return;
  bgAutoFixInFlight = true;
  try {
    if (bgKnownAppids === null) bgKnownAppids = storedDiscoveryBaseline();
    // Once a baseline exists, do a cheap discovery-only poll first and run the heavier full scan only
    // when a genuinely new install appears (mirrors the renderer's runNewGameScan).
    if (bgKnownAppids !== null) {
      // Same cheap pre-check as the renderer's poll (backgroundNewInstalls).
      const fresh = await backgroundNewInstalls(reason);
      if (fresh.length === 0) return;
      debug.log(`[bg-autofix] ${fresh.length} new install(s) detected: ${fresh.join(', ')}`);
    }
    if (MainWin) return; // user opened the window during the poll - defer to the renderer
    await runHeadlessScan(reason, { refresh: false });
  } catch (err) {
    debug.log(`[bg-autofix] failed: ${err.message || err}`);
  } finally {
    bgAutoFixInFlight = false;
  }
}

/*
  A full scan with no window, stored for the next opening. makeList drives the same one-shot auto-fix
  as the UI scan; the toast fires from setEmulatorFixedHandler. Only the refresh pass's scan renews
  expired network caches (`refresh`); the new-install one serves them as they are.
*/
async function runHeadlessScan(reason, { refresh }) {
  debug.log(`[bg-autofix] running headless scan (${reason})`);
  const scan = await getScanHost().makeList({ ...configJS, fastStart: !refresh }, () => {}, () => {});
  const scanned = scan.list;
  storeBackgroundLibrary(scan);
  try {
    const all = await getScanHost().detectInstalledAppids(configJS);
    bgKnownAppids = new Set(all.map(String));
    recordBackgroundScanMisses(all, scanned);
    armBackgroundFolderWatch();
  } catch {}
  try {
    bgKnownRegistryAppids = new Set((await getScanHost().detectRegistryAppids(configJS)).map(String));
  } catch (err) {
    debug.log(`[bg-autofix] launcher database baseline failed: ${err.message || err}`);
  }
  debug.log(`[bg-autofix] done - background emulator setup (if any) will toast on completion`);
}

function scheduleBackgroundAutoFix() {
  if (bgAutoFixTimer) return;
  // Initial poll shortly after startup (catches games installed while AW was off / closed), then a
  // periodic poll on the same cadence the renderer uses.
  setTimeout(() => runBackgroundAutoFix('startup'), 90 * 1000);
  bgAutoFixTimer = setInterval(() => runBackgroundAutoFix('interval'), BG_AUTOFIX_INTERVAL_MS);
}

/*
  The refresh pass (util/refreshPass.js): updates, account libraries, tool releases, then the library
  and its expired caches, a minute after start and every six hours, never during a game.
*/
const TOOL_RELEASES_EVERY_MS = 24 * 60 * 60 * 1000;
const LIBRARY_PASS_TIMEOUT_MS = 30 * 60 * 1000;

function startRefreshPass() {
  const { createRefreshPass, fileState } = require(path.join(__dirname, '../util/refreshPass.js'));
  const store = fileState(userData);
  const steps = [{ name: 'updates', run: () => runUpdateCheck() }];
  if (!safeMode) {
    steps.push(
      { name: 'accounts', run: refreshAccountLibraries },
      { name: 'tools', everyMs: TOOL_RELEASES_EVERY_MS, run: refreshToolReleases },
      { name: 'library', when: () => !!MainWin || windowUsedSinceStoredLibrary(), run: refreshLibraryForPass }
    );
  }
  refreshPass = createRefreshPass({ steps, isGameRunning, readState: store.read, writeState: store.write, log: (line) => debug.log(line) });
  refreshPass.start();
}

// Runs named jobs two at a time; every one runs, and the step fails naming those that did.
async function runPassJobs(jobs) {
  const { runLimited } = require(path.join(__dirname, '../util/refreshPass.js'));
  const results = await runLimited(jobs.map(([, job]) => job), 2);
  const failed = results.map((result, i) => (result.ok ? null : `${jobs[i][0]}: ${(result.error && result.error.message) || result.error}`)).filter(Boolean);
  if (failed.length > 0) throw new Error(failed.join('; '));
}

// Each import keeps its own six-hour stamp, so a catch-up pass costs nothing for a recent one.
function refreshAccountLibraries() {
  const accounts = require('./accounts.js');
  return runPassJobs([
    ['psn', accounts.refreshPsnInBackground],
    ['xbox', accounts.refreshXboxInBackground],
    ['retroachievements', accounts.refreshRetroAchievementsInBackground],
    ['ea', require('./eaAccount.js').refreshInBackground],
  ]);
}

function refreshToolReleases() {
  return runPassJobs([
    ['gbe', refreshGbeOfficialBuild],
    ['extensions', updateInstalledExtensions],
  ]);
}

// With the window open the scan runs behind the tiles on screen (awRefreshPassLibrary in app.js);
// with it released, headless.
async function refreshLibraryForPass() {
  if (MainWin && !MainWin.isDestroyed()) {
    let timer = null;
    const cap = new Promise((resolve) => (timer = setTimeout(() => resolve('timed out'), LIBRARY_PASS_TIMEOUT_MS)));
    try {
      const answer = await Promise.race([
        MainWin.webContents.executeJavaScript('window.awRefreshPassLibrary ? window.awRefreshPassLibrary() : "not ready"'),
        cap,
      ]);
      if (answer !== 'done') throw new Error(`the window answered "${answer}"`);
    } finally {
      clearTimeout(timer);
    }
    return;
  }
  if (bgAutoFixInFlight) throw new Error('a background scan is running');
  await startEngines();
  bgAutoFixInFlight = true;
  try {
    await runHeadlessScan('refresh-pass', { refresh: true });
  } finally {
    bgAutoFixInFlight = false;
  }
}

// The official GBE Fork build is kept current, not only at fix time; the 24 h gate and the
// "no imported dll, checkUpdates on" conditions live in gbeInstaller.refreshOfficialBuild.
async function refreshGbeOfficialBuild() {
  const emulator = (configJS && configJS.emulator) || {};
  await require(path.join(__dirname, '../parser/gbeInstaller.js')).refreshOfficialBuild({
    cacheDir: require(path.join(__dirname, '../util/toolCaches.js')).toolCacheDir(userData, 'gbeFork'),
    enabled: emulator.checkUpdates !== false,
    log: debug,
  });
}

// Millennium plugin and Playnite extension, when the user installed them: brought to the latest
// release's version (util/extensionUpdate.js). Windows only, where both paths are known.
async function updateInstalledExtensions() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  const stateFile = path.join(app.getPath('userData'), 'extension-updates.json');
  const extensionUpdate = require(path.join(__dirname, '../util/extensionUpdate.js'));
  const steamPath = await require(path.join(__dirname, '../parser/steam.js'))
    .getSteamPath()
    .catch(() => '');
  const transport = ((await require(path.join(__dirname, '../settings.js')).load()) || {}).notification_transport || {};
  await extensionUpdate.updateExtensions({
    enabled: { millennium: transport.updateMillennium !== false, playnite: transport.updatePlaynite !== false },
    env: { steamPath, playniteExtensionsDir: path.join(app.getPath('appData'), 'Playnite', 'Extensions') },
    ...extensionUpdate.defaultFetchers,
    readCheckedAt: () => {
      try {
        return Number(JSON.parse(fs.readFileSync(stateFile, 'utf8')).checkedAt) || 0;
      } catch {
        return 0;
      }
    },
    writeCheckedAt: (time) => fs.writeFileSync(stateFile, JSON.stringify({ checkedAt: time })),
    log: (line) => debug.log(line),
  });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/*
  When no installed browser can be launched at all, every later browser-backed lookup is going to
  fail the same way. Without this each game re-ran the whole launch attempt (~20s of dead wait each)
  before falling through to the cheaper sources. The failure is kept on disk for a few hours
  (util/browserLaunchMemo.js), since a PC where it fails fails at every start (#269).
*/
function browserLaunchBlockedSince() {
  return require('../util/browserLaunchMemo.js').failedRecently(userData);
}

function puppeteerSingle() {
  if (!puppeteerWindow.single) puppeteerWindow.single = require('../util/puppeteerBrowser.js').createSingleBrowser(launchPuppeteerBrowser);
  return puppeteerWindow.single;
}

async function launchPuppeteerBrowser(headless) {
  const browser = await require('../util/puppeteerBrowser.js').launchInstalledBrowser({
    userData,
    headless: Boolean(headless),
    args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
    log: (line) => debug.log(`puppeteer: ${line}`),
  });
  try {
    return { browser, context: await browser.createBrowserContext() };
  } catch (err) {
    await browser.close().catch(() => {});
    throw err;
  }
}

// Callers keep the session they were given: a close detaching the shared one under them cannot
// leave them holding an undefined context ("reading 'newPage'").
async function startPuppeteer(headless) {
  const blockedSince = puppeteerSingle().isOpen() ? 0 : browserLaunchBlockedSince();
  if (blockedSince) throw new Error(`No usable browser (a launch failed at ${new Date(blockedSince).toISOString()}; tried again after a few hours).`);
  const browserSession = await puppeteerSingle().get(headless);
  schedulePuppeteerIdleClose();
  return browserSession;
}

// The SteamHunters page, opened once per browser and shared by the scrapes that take its lease.
function sharedPuppeteerPage(browserSession) {
  const cached = puppeteerWindow.pagesh;
  if (cached && cached.session === browserSession) return cached.page;
  const page = (async () => {
    const opened = await browserSession.context.newPage();
    await opened.setRequestInterception(true);
    opened.on('request', (req) => {
      const type = req.resourceType();
      if (['image', 'stylesheet', 'font', 'media'].includes(type)) {
        req.abort();
      } else {
        req.continue();
      }
    });
    return opened;
  })();
  puppeteerWindow.pagesh = { session: browserSession, page };
  page.catch(() => {
    if (puppeteerWindow.pagesh && puppeteerWindow.pagesh.page === page) puppeteerWindow.pagesh = null;
  });
  return page;
}

async function scrapeWithPuppeteer(info = { appid: 269770 }, alternate) {
  // The browser fallback is the slowest path there is (~10s per game). When the plain-HTTP chain has
  // already proven the host unreachable, there is nothing left for it to find.
  if (steamTransportUnavailable()) {
    debug.log(`[${info.appid}] skipping the browser fallback - Steam hosts are unreachable`);
    return;
  }
  return withScrapeLease(currentlyscraping, alternate, async () => {
    const browserSession = await startPuppeteer(alternate);
    const sharedPage = alternate?.steamhunters ? await sharedPuppeteerPage(browserSession) : null;
    try {
      if (alternate) {
        if (alternate.steamhunters) {
          let start = Date.now();
          const url = `https://steamhunters.com/apps/${info.appid}/achievements?group=&sort=name`;
          const page = sharedPage;
          try {
            await page.goto(url);
            await page.waitForFunction(() => {
              return Array.from(document.querySelectorAll('script')).some((s) => s.textContent.includes('var sh'));
            });
            await page.evaluate(() => {
              const scripts = Array.from(document.querySelectorAll('script'));
              const target = scripts.find((s) => s.textContent.includes('var sh'));
              // oxlint-disable-next-line no-eval -- runs in the scraped page, not in Node: the payload is the page own inline script.
              eval(target.textContent);
            });
            const achievements = (await page.evaluate(() => sh.model.listData.pagedList.items)) || [];

            const results = [];
            achievements.forEach((item) => {
              results.push({
                name: item.apiName,
                default_value: 0,
                displayName: item.name,
                hidden: item.hidden ? 1 : 0,
                description: item.description || ' ',
                icon: item.icon,
                icongray: item.iconGray,
              });
            });
            info.achievements = results;
            recordSteamTransportSuccess();
            debug.log(`[${info.appid}] steamhunters took ${(Date.now() - start) / 1000}s`);
          } catch (e) {
            recordSteamTransportFailure(e);
            debug.log(e);
          }
          return;
        }

        // Every caller goes through the steamhunters paths above; the steamcommunity schema uses a
        // plain HTTP fetch instead, see fetchSteamCommunityAchievements.
      }
    } catch (err) {
      debug.log(err);
    }
  }, delay);
}

// Drop payloads a SteamDB/HTML scrape never reads (video, fonts, optionally images): the shared
// SteamHunters page does this via startPuppeteer(strip); on-demand SteamDB pages need it too.
async function blockHeavyResources(page, { keepImages = false } = {}) {
  const blockedTypes = new Set(['media', 'font', 'stylesheet']);
  if (!keepImages) blockedTypes.add('image');
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    if (blockedTypes.has(req.resourceType()) || /\.(mp4|webm|gif|woff2?|ttf|otf)(\?|$)/i.test(req.url())) req.abort();
    else req.continue();
  });
}

// Modern Steam covers live under a hashed path that cannot be derived from the appid; SteamDB's
// app-info page lists the real links (stealth browser, it 403s plain requests), cached 30 days and
// serialized through one queue so a cold scan never opens N parallel browser pages.
const steamdbCoversInFlight = new Map();
let steamdbCoversQueue = Promise.resolve();
let artworkCacheGeneration = 0;

/* A miss (no library asset) costs the full waitForSelector timeout, so it is cached too, on a shorter
   TTL since a game CAN gain a capsule. Offline is covered by the breaker below instead of opening a
   page per game to prove the host is unreachable. */
const STEAMDB_COVERS_TTL = 30 * 24 * 60 * 60 * 1000;
const STEAMDB_COVERS_MISS_TTL = 7 * 24 * 60 * 60 * 1000;
const STEAMDB_COVERS_COOLDOWN_MS = 5 * 60 * 1000;
const steamdbCoversCircuit = createNetworkCircuit({
  failureLimit: 2,
  cooldownMs: STEAMDB_COVERS_COOLDOWN_MS,
  shouldCount: isSteamTransportFailure,
});

function filterSteamDbCoversByOrientation(urls, orientation) {
  const list = Array.isArray(urls) ? urls : [];
  if (String(orientation || '').toLowerCase() === 'landscape') {
    const wide = list.filter((url) => /library_capsule/i.test(url));
    return wide.length ? wide : list;
  }
  const tall = list.filter((url) => /library_600x900/i.test(url));
  return tall.length ? tall : list;
}

/* Everything one SteamDB page says about artwork: `urls` (library covers) and `icons` (community
   image), from one scrape (the visit is the whole cost). `needIcons` decides whether a covers-only
   cached entry is worth re-scraping; a cover caller never pays for that. */
async function fetchSteamDbAssets(appid, { needIcons = false } = {}) {
  const empty = { urls: [], icons: [] };
  const id = String(appid || '').trim();
  if (!/^\d+$/.test(id)) return empty;
  const generation = artworkCacheGeneration;
  const cacheFile = dataLayout.steamDbCoversFile(userData, id);
  // Asynchronous on purpose: the library scan asks this once per game, and existsSync + readFileSync
  // + statSync are three blocking calls each on the same thread that is painting the window.
  try {
    const [raw, stats] = await Promise.all([fs.promises.readFile(cacheFile, 'utf8'), fs.promises.stat(cacheFile)]);
    const cached = JSON.parse(raw);
    if (Array.isArray(cached.urls) && (!needIcons || Array.isArray(cached.icons))) {
      const ttl = cached.urls.length ? STEAMDB_COVERS_TTL : STEAMDB_COVERS_MISS_TTL;
      if (Date.now() - stats.mtimeMs < ttl) {
        return { urls: cached.urls, icons: Array.isArray(cached.icons) ? cached.icons : [] };
      }
    }
  } catch {
    /* missing, stale or corrupt -> refetch */
  }
  if (steamdbCoversInFlight.has(id)) return steamdbCoversInFlight.get(id);
  // The host proved itself unreachable moments ago; do not open a page per game to prove it again.
  if (steamdbCoversCircuit.unavailable()) return { ...empty, failed: true };

  const scrape = async () => {
    const steamdbCover = require(path.join(app.getAppPath(), 'parser/steamdbCover.js'));
    let page = null;
    const releasePage = await acquirePuppeteerSlot();
    try {
      page = await (await startPuppeteer(true)).context.newPage();
      await blockHeavyResources(page);
      await page.setUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121 Safari/537.36'
      );
      const response = await page.goto(`https://steamdb.info/app/${id}/info/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
      // The assets table is server-rendered, resolving immediately when present. The timeout is paid
      // in full only by a game that has none, and only once now that misses are cached.
      await page
        .waitForSelector('a[href*="library_600x900.jpg"], a[href*="library_capsule"], #js-assets-table', { timeout: 3000 })
        .catch(() => {});
      // Two reads of the same page: the assets table holds library covers, icon hashes sit in appinfo
      // and the page's avatar. One scrape (a browser launch) answers both.
      const { assets, full } = await page.evaluate(() => {
        const table = document.querySelector('#js-assets-table');
        return { assets: table ? table.outerHTML : '', full: document.documentElement.innerHTML };
      });
      const urls = steamdbCover.coversFromHtml(id, assets || full);
      const icons = steamdbCover.iconsFromHtml(id, full);
      // SteamDB's "are you human" page or an error page: it says nothing about this game's artwork, and
      // the next game would get the same one.
      const refused = response && !response.ok() && response.status() !== 404;
      if (refused && urls.length === 0 && icons.length === 0) {
        debug.log(`[${id}] SteamDB covers: refused (HTTP ${response.status()}), not kept`);
        steamdbCoversCircuit.pause(STEAMDB_COVERS_COOLDOWN_MS);
        return { ...empty, failed: true };
      }
      steamdbCoversCircuit.recordSuccess();
      // A page that loaded and listed nothing is a real answer: cache it (shorter TTL). Only a reached
      // page may write a miss, a failed navigation leaves the cache alone.
      if (generation === artworkCacheGeneration) {
        try {
          fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
          fs.writeFileSync(cacheFile, JSON.stringify({ appid: id, urls, icons }, null, 2));
        } catch {
          /* cache write failure is non-fatal */
        }
      }
      debug.log(urls.length ? `[${id}] SteamDB covers: ${urls.length} asset(s)` : `[${id}] SteamDB covers: no library asset found`);
      debug.log(`[${id}] SteamDB icons: ${icons.length} candidate(s)`);
      return { urls, icons };
    } catch (err) {
      if (steamdbCoversCircuit.recordFailure(err)) {
        debug.log(
          `[${id}] SteamDB covers fetch failed: ${err.message || err} - skipping SteamDB covers for ${
            STEAMDB_COVERS_COOLDOWN_MS / 60000
          } minutes`
        );
      } else {
        debug.log(`[${id}] SteamDB covers fetch failed: ${err.message || err}`);
      }
      return { urls: [], icons: [], failed: true };
    } finally {
      if (page) await page.close().catch(() => {});
      releasePage();
    }
  };
  const pending = steamdbCoversQueue.then(scrape);
  steamdbCoversQueue = pending.catch(() => {});
  steamdbCoversInFlight.set(id, pending);
  try {
    return await pending;
  } finally {
    steamdbCoversInFlight.delete(id);
  }
}

// `withStatus` also says whether the lookup failed (no browser, page not loaded): an empty list from a
// failure is no proof that the game has no cover.
async function fetchSteamDbCovers(appid, orientation = 'portrait', { withStatus = false } = {}) {
  const { urls, failed } = await fetchSteamDbAssets(appid);
  const covers = filterSteamDbCoversByOrientation(urls, orientation);
  return withStatus ? { urls: covers, failed: failed === true } : covers;
}

async function fetchSteamDbIcons(appid) {
  const { icons } = await fetchSteamDbAssets(appid, { needIcons: true });
  return icons;
}

async function fetchSteamDbCover(appid) {
  const urls = await fetchSteamDbCovers(appid, 'portrait');
  return urls[0] || null;
}

ipcMain.handle('get-steamdb-cover', async (event, appid) => {
  return await fetchSteamDbCover(appid);
});

// Steam's own store CDN. The library assets sit at guessable paths, so a HEAD probe lists them in a
// few hundred ms with no scrape at all - the cheapest source in the picker, and the one that carries
// the landscape gallery (SteamGridDB has very few 920x430 grids for most games). Probed rather than
// assumed: a brand-new appid still answers 404 on every one of these paths.
const STEAM_CDN_BASE = 'https://cdn.cloudflare.steamstatic.com/steam/apps';
const STEAM_CDN_ASSETS = {
  // library_600x900_2x is the same artwork at 2x, so it is left out as a visual duplicate.
  portrait: ['library_600x900.jpg'],
  landscape: ['header.jpg', 'capsule_616x353.jpg', 'library_hero.jpg'],
};
const STEAM_CDN_PROBE_TIMEOUT_MS = 6000;
// Same reasoning as steamGroupsCache: this is a resident daemon, so an unbounded Map grows for the
// whole session. Evicting is free - the entry is one probe away from being rebuilt.
const STEAM_CDN_COVERS_MEMORY_CAP = 500;
const steamCdnCoversCache = new Map();
function rememberSteamCdnCovers(key, value) {
  steamCdnCoversCache.delete(key); // re-inserting moves the key last, making the eviction below LRU
  steamCdnCoversCache.set(key, value);
  while (steamCdnCoversCache.size > STEAM_CDN_COVERS_MEMORY_CAP) {
    steamCdnCoversCache.delete(steamCdnCoversCache.keys().next().value);
  }
}

async function fetchSteamCdnCoversDetailed(appid, orientation = 'portrait') {
  const id = String(appid || '').trim();
  if (!/^\d+$/.test(id)) return { urls: [], networkError: false };
  const orient = String(orientation || 'portrait').toLowerCase() === 'landscape' ? 'landscape' : 'portrait';
  const key = `${id}\0${orient}`;
  if (steamCdnCoversCache.has(key)) return steamCdnCoversCache.get(key);

  const pending = (async () => {
    const probes = await Promise.all(
      STEAM_CDN_ASSETS[orient].map(async (asset) => {
        const url = `${STEAM_CDN_BASE}/${id}/${asset}`;
        try {
          const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(STEAM_CDN_PROBE_TIMEOUT_MS) });
          return { url: res.ok ? url : '', networkError: false };
        } catch {
          return { url: '', networkError: true };
        }
      })
    );
    return {
      urls: probes.map((probe) => probe.url).filter(Boolean),
      networkError: probes.some((probe) => probe.networkError),
    };
  })();
  rememberSteamCdnCovers(key, pending);
  // An unreachable network is no answer: kept, it would hold back every cover source until a restart.
  pending.then(({ networkError }) => networkError && steamCdnCoversCache.get(key) === pending && steamCdnCoversCache.delete(key));
  return pending;
}

// The library asks for this list only when its schema artwork is missing or unusable. Returning the
// probed Steam assets separately lets the renderer try their actual download before falling back to
// SteamGridDB, instead of paying for both providers for every visible tile.
ipcMain.handle('get-steam-cdn-covers-status', async (event, appid, orientation) => {
  return await fetchSteamCdnCoversDetailed(appid, orientation);
});

// SteamGridDB covers (bundled public API key): when neither the guessable CDN path nor SteamDB has
// a portrait, the community grids usually do. Cached 30 days per game name and orientation.
const steamgriddbCoversDir = path.join(userData, 'steam_cache', 'steamgriddb_covers');
const steamgriddbCoversInFlight = new Map();

// Dimensions are filtered server-side. A popular game carries hundreds of grids of which only a
// handful are 920x430, so paging through the unfiltered list starves the landscape gallery while
// still costing two round trips. The first entry of each list is the library's native size.
const SGDB_DIMENSIONS = {
  portrait: ['600x900', '660x930', '342x482'],
  landscape: ['920x430', '460x215'],
};
const SGDB_COVER_PAGES = 2; // the API serves 50 grids per page
const SGDB_COVER_LIMIT = 48;
const SGDB_COVERS_TTL = 30 * 24 * 60 * 60 * 1000;

/* Resolve a SteamGridDB game id from a Steam appid: an identity mapping, not a guess, so it sidesteps
   title matching (SteamGridDB sometimes lists a game under a shorter name than Steam does). The title
   matcher stays strict and is only reached for sources with no Steam appid. Null cached too. */
const steamgriddbIdDir = path.join(userData, 'steam_cache', 'steamgriddb_ids');
const SGDB_ID_TTL = SGDB_COVERS_TTL;

async function fetchSteamGridDbGameIdBySteamAppid(steamAppid, options = {}) {
  const withStatus = options && options.withStatus === true;
  const id = String(steamAppid || '').trim();
  if (!/^\d+$/.test(id)) return withStatus ? { value: null, networkError: false } : null;
  const generation = artworkCacheGeneration;
  const cacheFile = path.join(steamgriddbIdDir, `${id}.json`);
  try {
    if (fs.existsSync(cacheFile) && Date.now() - fs.statSync(cacheFile).mtimeMs < SGDB_ID_TTL) {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      const value = cached && cached.gameId ? cached : null;
      return withStatus ? { value, networkError: false } : value;
    }
  } catch {
    /* stale/corrupt -> refetch */
  }
  // Host already proven unreachable: report it as the network error it is, without a fresh timeout.
  if (steamGridDbUnavailable()) return withStatus ? { value: null, networkError: true } : null;
  let resolved = null;
  try {
    const res = await fetch(`${BASE_URL}/games/steam/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${getSteamGridDbApiKey()}` },
      signal: AbortSignal.timeout(SGDB_FETCH_TIMEOUT_MS),
    });
    const body = await readSteamGridDbReply(res);
    if (steamGridDbRefused(res)) return withStatus ? { value: null, networkError: true } : null;
    if (res.ok) {
      const game = body && body.success && body.data;
      if (game && game.id) resolved = { gameId: Number(game.id), name: String(game.name || '') };
    }
  } catch (err) {
    // A network failure is not an answer - leave the cache alone so the next scan can retry.
    if (!recordSteamGridDbFailure(err, `appid ${id}`)) debug.log(`[steamgriddb] appid lookup failed for ${id}: ${err.message || err}`);
    if (!withStatus) return null;
    return { value: null, networkError: true };
  }
  if (generation === artworkCacheGeneration) {
    try {
      fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
      fs.writeFileSync(cacheFile, JSON.stringify(resolved || { gameId: 0 }, null, 2));
    } catch {
      /* cache write failure is non-fatal */
    }
  }
  return withStatus ? { value: resolved, networkError: false } : resolved;
}

// Prefer an exact title match, then a token-level match (all query words present, at most one extra
// word for edition tags). Never take an unrelated first result - a wrong cover is worse than none.
// A sequel is numbered in roman on one side and in digits on the other often enough to matter, and
// an accent is dropped by one catalogue and kept by the other. Applied to both sides, so this
// recognises the same name written differently - it never makes two different names look alike.
const SGDB_ROMAN = { ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' };
function steamGridDbTokens(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    // Every script's letters count: a title read in Russian kept only "Uncharted" and matched "Uncharted Waters" (#266).
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => SGDB_ROMAN[token] || token);
}

// The same name as another catalogue spells it: "&" for "and", "Marvels" for "Marvel's", a leading "The".
function steamGridDbLooseTokens(value) {
  const tokens = steamGridDbTokens(
    String(value || '')
      .replace(/&/g, ' and ')
      .replace(/([a-z0-9])['’]s\b/gi, '$1s')
  );
  return tokens[0] === 'the' ? tokens.slice(1) : tokens;
}

// A series name that is a soundtrack, a DLC or a bundle, or carries a number, is never the game's.
const SGDB_SIDE_ENTRY = /\b(?:soundtrack|ost|dlc|season\s+pass|demo|artbook|art\s+book|expansion|bundle|collection|pack)\b/i;
const SGDB_SERIES_SEPARATOR = /\s*:\s+|\s+\p{Pd}\s+/u;

/*
  Second look, only once the strict rules found nothing, and only for a single candidate: the same
  name spelled loosely, else a name that is exactly the subtitle of "Series: Subtitle" (a user who
  calls the game "Ocarina of Time"). Two games answering means no answer: a wrong cover is worse.
*/
function pickSteamGridDbLoose(list, name, launchYear = 0) {
  const query = steamGridDbLooseTokens(name).join(' ');
  if (!query) return null;
  const released = (g) => (Number(g.release_date) > 0 ? new Date(Number(g.release_date) * 1000).getUTCFullYear() : 0);
  const single = (found) => {
    if (found.length === 1) return found[0];
    const onConsole = launchYear > 0 ? found.filter((g) => released(g) >= launchYear) : [];
    return onConsole.length === 1 ? onConsole[0] : null;
  };
  const same = list.filter((g) => g && steamGridDbLooseTokens(g.name).join(' ') === query);
  if (same.length) return single(same);
  // A subtitle names a game; a bare edition ("Definitive Edition") or a side entry names none.
  if (query.split(' ').length < 2 || SGDB_SIDE_ENTRY.test(name) || !String(name).replace(SGDB_EDITION_TAIL, '').trim()) return null;
  const subtitled = list.filter((g) => {
    const parts = String((g && g.name) || '').split(SGDB_SERIES_SEPARATOR);
    if (parts.length < 2) return false;
    const series = parts[0];
    const subtitle = String(g.name).slice(series.length).replace(SGDB_SERIES_SEPARATOR, '');
    const seriesTokens = steamGridDbTokens(series);
    return seriesTokens.length > 0 && !seriesTokens.some((token) => /\d/.test(token)) && !SGDB_SIDE_ENTRY.test(series) && steamGridDbLooseTokens(subtitle).join(' ') === query;
  });
  return single(subtitled);
}

/*
  `launchYear` is the year the game's console came out, when it is a console: of two games named
  alike, the one released before it cannot be this one. When that leaves none, the first stays.
*/
function pickSteamGridDbGame(games, name, { relaxed = false, launchYear = 0 } = {}) {
  const list = Array.isArray(games) ? games : [];
  const queryTokens = steamGridDbTokens(name);
  const tokensOf = (g) => steamGridDbTokens((g && g.name) || '');
  const exacts = list.filter((g) => tokensOf(g).join(' ') === queryTokens.join(' '));
  const releasedYear = (g) => (Number(g.release_date) > 0 ? new Date(Number(g.release_date) * 1000).getUTCFullYear() : 0);
  const onConsole = launchYear > 0 && exacts.length > 1 ? exacts.find((g) => releasedYear(g) >= launchYear) : null;
  if (onConsole || exacts.length) return onConsole || exacts[0];
  if (!queryTokens.length) return null;
  const carriesQuery = (g) => {
    const tokens = tokensOf(g);
    return tokens.length > 0 && queryTokens.every((t) => tokens.includes(t));
  };
  const close = list.find((g) => carriesQuery(g) && tokensOf(g).length - queryTokens.length <= 1);
  if (!close) {
    const second = pickSteamGridDbLoose(list, name, launchYear);
    if (second) return second;
  }
  if (close || !relaxed) return close || null;
  /*
    Last resort, once every query has come back with nothing: an entry that carries the whole name
    plus more of its own - a subtitle the store dropped, say. Taken only when exactly one candidate
    does, because the runner-up in that list is usually the sequel, and a wrong cover is worse than
    none.
  */
  const candidates = list.filter(carriesQuery);
  return candidates.length === 1 ? candidates[0] : null;
}

// Native size first, then the other accepted dimensions in declared order. The API returns grids by
// score, and that order is preserved inside each tier, so the best-rated artwork stays on top.
function rankSteamGridDbGrids(grids, orientation, limit) {
  const order = SGDB_DIMENSIONS[orientation] || SGDB_DIMENSIONS.portrait;
  const tierOf = (grid) => {
    const index = order.indexOf(`${Number(grid.width)}x${Number(grid.height)}`);
    return index === -1 ? order.length : index;
  };
  return (Array.isArray(grids) ? grids : [])
    .filter((grid) => grid && grid.url)
    .map((grid, index) => ({ grid, index }))
    .sort((a, b) => tierOf(a.grid) - tierOf(b.grid) || a.index - b.index)
    .slice(0, Math.max(1, Number(limit) || SGDB_COVER_LIMIT))
    .map(({ grid }) => ({
      url: String(grid.url),
      // The API ships a small preview next to every grid; the picker paints tiles from it so the
      // gallery is not downloading dozens of full-size covers just to be looked at.
      thumb: String(grid.thumb || grid.url),
      width: Number(grid.width) || 0,
      height: Number(grid.height) || 0,
    }));
}

function steamGridDbFetch(url) {
  return fetch(url, {
    headers: { Authorization: `Bearer ${getSteamGridDbApiKey()}` },
    signal: AbortSignal.timeout(SGDB_FETCH_TIMEOUT_MS),
  });
}

/*
  The SteamGridDB game behind a title, for any of its asset lists.

  Identity first: a Steam appid names the game outright, so no title has to be matched at all. Only
  a game with no appid (Ubisoft, GOG, Epic, manual) falls back to the strict title matcher.
*/
async function resolveSteamGridDbGameId(name, steamAppid, context, launchYear = 0) {
  const byAppidResult = await fetchSteamGridDbGameIdBySteamAppid(steamAppid, { withStatus: true });
  const networkError = byAppidResult.networkError;
  if (byAppidResult.value && byAppidResult.value.gameId) return { gameId: byAppidResult.value.gameId, networkError };

  if (!name) return { gameId: 0, networkError };
  if (steamGridDbUnavailable()) return { gameId: 0, networkError: true };
  let searchRes;
  let search = null;
  try {
    searchRes = await steamGridDbFetch(`${BASE_URL}/search/autocomplete/${encodeURIComponent(name)}`);
    search = await readSteamGridDbReply(searchRes);
  } catch (err) {
    recordSteamGridDbFailure(err, `${context} search "${name}"`);
    return { gameId: 0, networkError: true };
  }
  if (!searchRes.ok) return { gameId: 0, networkError: networkError || steamGridDbRefused(searchRes) };
  const match = pickSteamGridDbGame(search && search.data, name, { launchYear });
  return { gameId: match && match.id ? Number(match.id) : 0, networkError };
}

async function fetchSteamGridDbGrids(name, orientation, steamAppid = '', launchYear = 0) {
  const sgdb = steamGridDbFetch;

  const resolved = await resolveSteamGridDbGameId(name, steamAppid, 'cover', launchYear);
  let networkError = resolved.networkError;
  if (!resolved.gameId) return { grids: [], networkError };
  const game = { id: resolved.gameId };

  const dimensions = (SGDB_DIMENSIONS[orientation] || SGDB_DIMENSIONS.portrait).join(',');
  const pages = await Promise.all(
    Array.from({ length: SGDB_COVER_PAGES }, (unused, page) =>
      sgdb(`${BASE_URL}/grids/game/${game.id}?dimensions=${dimensions}&page=${page}`)
        .then(async (res) => ({ body: res.ok ? await res.json() : null, networkError: steamGridDbRefused(res) }))
        .catch(() => ({ body: null, networkError: true }))
    )
  );
  networkError = networkError || pages.some((page) => page.networkError);
  let list = pages
    .flatMap(({ body }) => (Array.isArray(body && body.data) ? body.data : []))
    .filter((grid) => grid && grid.url);
  // A game whose artists only ever uploaded odd sizes comes back empty; take whatever exists.
  if (!list.length) {
    let anyBody = null;
    try {
      const anyRes = await sgdb(`${BASE_URL}/grids/game/${game.id}`);
      networkError = networkError || steamGridDbRefused(anyRes);
      anyBody = anyRes.ok ? await anyRes.json() : null;
    } catch {
      networkError = true;
    }
    list = (Array.isArray(anyBody && anyBody.data) ? anyBody.data : []).filter((grid) => grid && grid.url);
  }

  const seen = new Set();
  return {
    grids: list.filter((grid) => {
      const url = String(grid.url);
      if (seen.has(url)) return false;
      seen.add(url);
      return true;
    }),
    networkError,
  };
}

async function fetchSteamGridDbCovers(gameName, limit = SGDB_COVER_LIMIT, orientation = 'portrait', steamAppid = '', options = {}) {
  const withStatus = options && options.withStatus === true;
  const empty = (networkError = false) => (withStatus ? { covers: [], networkError } : []);
  const name = String(gameName || '').trim();
  const appid = /^\d+$/.test(String(steamAppid || '').trim()) ? String(steamAppid).trim() : '';
  const generation = artworkCacheGeneration;
  // With an appid the name is decoration; without one it is the only handle there is.
  if (!name && !appid) return empty();
  const orient = String(orientation || 'portrait').toLowerCase() === 'landscape' ? 'landscape' : 'portrait';
  const launchYear = sgdbAssetCache.consoleLaunchYear(options && options.platform);
  // The appid belongs in the key: the same title resolved by identity and by search can legitimately
  // land on different SteamGridDB games, and one must not serve the other's cached grids. So does
  // a console's launch year, which can pick the other of two games named alike.
  const keyText = `${appid}\0${name.toLowerCase()}\0${orient}${launchYear ? `\0${launchYear}` : ''}`;
  const key = require('crypto').createHash('sha1').update(keyText).digest('hex');
  const cacheFile = path.join(steamgriddbCoversDir, `${key}.json`);
  try {
    if (fs.existsSync(cacheFile) && Date.now() - fs.statSync(cacheFile).mtimeMs < SGDB_COVERS_TTL) {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (Array.isArray(cached.grids)) {
        const covers = rankSteamGridDbGrids(cached.grids, orient, limit);
        return withStatus ? { covers, networkError: false } : covers;
      }
    }
  } catch {
    /* stale/corrupt -> refetch */
  }
  if (steamgriddbCoversInFlight.has(key)) {
    const result = await steamgriddbCoversInFlight.get(key);
    return withStatus ? { covers: rankSteamGridDbGrids(result.grids, orient, limit), networkError: result.networkError } : rankSteamGridDbGrids(result.grids, orient, limit);
  }

  const pending = (async () => {
    try {
      const result = await fetchSteamGridDbGrids(name, orient, appid, launchYear);
      const grids = result.grids;
      if (grids.length && generation === artworkCacheGeneration) {
        try {
          fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
          fs.writeFileSync(
            cacheFile,
            JSON.stringify(
              {
                name,
                orientation: orient,
                grids: grids.map((grid) => ({
                  url: String(grid.url),
                  thumb: String(grid.thumb || grid.url),
                  width: Number(grid.width),
                  height: Number(grid.height),
                })),
              },
              null,
              2
            )
          );
        } catch {
          /* cache write failure is non-fatal */
        }
      }
      return result;
    } catch (err) {
      if (!recordSteamGridDbFailure(err, `cover list "${name}"`)) debug.log(`[steamgriddb] cover list failed for "${name}": ${err.message || err}`);
      return { grids: [], networkError: true };
    }
  })();
  steamgriddbCoversInFlight.set(key, pending);
  try {
    const result = await pending;
    const covers = rankSteamGridDbGrids(result.grids, orient, limit);
    return withStatus ? { covers, networkError: result.networkError } : covers;
  } finally {
    steamgriddbCoversInFlight.delete(key);
  }
}

function resetArtworkLookupCaches() {
  artworkCacheGeneration += 1;
  // Clearing caches is also a request to try again: do not leave the transport circuit open, or the
  // first post-clear scan would skip every Steam lookup until the cooldown elapses.
  resetSteamTransportCircuit();
  sgdbCircuit.reset();
  steamdbCoversCircuit.reset();
  steamdbCoversInFlight.clear();
  steamdbCoversQueue = Promise.resolve();
  steamCdnCoversCache.clear();
  steamgriddbCoversInFlight.clear();
}

async function fetchSteamGridDbCover(gameName, steamAppid = '', orientation = 'portrait') {
  const covers = await fetchSteamGridDbCovers(gameName, 1, orientation, steamAppid);
  return (covers[0] && covers[0].url) || null;
}

/*
  SteamGridDB icons: the square logo a game actually has.

  Notification cards paint their thumbnail in a square slot, and neither of the two artworks a Steam
  game ships fits one - a library grid is 2:3, the clienticon is a 32x32 sprite. The community icon
  set is the only source of a real square logo at a usable resolution, so it is asked for first and
  everything else stays a fallback. Cached 30 days per game like the covers, misses included: a game
  nobody has drawn an icon for does not grow one between two notifications.
*/
const steamgriddbIconsDir = path.join(userData, 'steam_cache', 'steamgriddb_icons');
const SGDB_ICONS_TTL = SGDB_COVERS_TTL;
// How long a notification waits on the icon lookup before painting with what it already has. A
// cached answer returns instantly, so this only ever costs the very first card of a given game.
const SGDB_ICON_WAIT_MS = 1200;
// And how long its download may take once it answered. Both budgets are spent only once per game:
// the file lands in the same icon cache every other artwork uses.
const SGDB_ICON_DOWNLOAD_WAIT_MS = 2500;
const { pickSquareIcon } = require('../util/squareLogo.js');

async function fetchSteamGridDbIcon(gameName, steamAppid = '', platform = '') {
  const name = String(gameName || '').trim();
  const appid = /^\d+$/.test(String(steamAppid || '').trim()) ? String(steamAppid).trim() : '';
  if (!name && !appid) return null;
  const generation = artworkCacheGeneration;
  // A console's launch year can pick the other of two games named alike, so it is part of the key.
  const launchYear = sgdbAssetCache.consoleLaunchYear(platform);
  const keyText = `${appid}\0${name.toLowerCase()}${launchYear ? `\0${launchYear}` : ''}`;
  const key = require('crypto').createHash('sha1').update(keyText).digest('hex');
  const cacheFile = path.join(steamgriddbIconsDir, `${key}.json`);
  try {
    if (fs.existsSync(cacheFile) && Date.now() - fs.statSync(cacheFile).mtimeMs < SGDB_ICONS_TTL) {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      return cached && cached.url ? cached : null;
    }
  } catch {
    /* stale/corrupt -> refetch */
  }
  if (steamGridDbUnavailable()) return null;

  let icon = null;
  try {
    const resolved = await resolveSteamGridDbGameId(name, appid, 'icon', launchYear);
    if (!resolved.gameId) {
      // A network failure is not an answer: leave the cache alone so the next notification retries.
      if (resolved.networkError) return null;
    } else {
      const res = await steamGridDbFetch(`${BASE_URL}/icons/game/${resolved.gameId}?types=static`);
      const body = await readSteamGridDbReply(res);
      if (steamGridDbRefused(res)) return null;
      icon = pickSquareIcon(body && body.data);
    }
  } catch (err) {
    if (!recordSteamGridDbFailure(err, `icon list "${name || appid}"`)) debug.log(`[steamgriddb] icon list failed for "${name || appid}": ${err.message || err}`);
    return null;
  }

  if (generation === artworkCacheGeneration) {
    try {
      fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
      fs.writeFileSync(cacheFile, JSON.stringify(icon || {}, null, 2));
    } catch {
      /* cache write failure is non-fatal */
    }
  }
  return icon;
}

// How many community icons the picker offers. The list is a gallery, not an automatic choice, so
// it keeps everything usable rather than the single best one fetchSteamGridDbIcon() picks.
const SGDB_ICON_PICKER_LIMIT = 36;

/* The whole icon list, largest first, for the icon picker. Deliberately not cached: reusing the
   single-icon cache file would overwrite the answer every notification depends on. */
async function fetchSteamGridDbIcons(gameName, steamAppid = '', platform = '') {
  const launchYear = sgdbAssetCache.consoleLaunchYear(platform);
  const name = String(gameName || '').trim();
  const appid = /^\d+$/.test(String(steamAppid || '').trim()) ? String(steamAppid).trim() : '';
  if (!name && !appid) return { icons: [], networkError: false };
  if (steamGridDbUnavailable()) return { icons: [], networkError: true };
  try {
    const resolved = await resolveSteamGridDbGameId(name, appid, 'icon picker', launchYear);
    if (!resolved.gameId) return { icons: [], networkError: resolved.networkError === true };
    const res = await steamGridDbFetch(`${BASE_URL}/icons/game/${resolved.gameId}?types=static`);
    const body = await readSteamGridDbReply(res);
    const list = Array.isArray(body && body.data) ? body.data : [];
    const icons = list
      // .ico and animated .webp are read by neither the picker's preview nor the preset that would
      // have to paint the result, so they are dropped rather than offered as a dead tile.
      .filter((asset) => asset && asset.url && /\.(?:png|jpe?g)(?:$|[?#])/i.test(String(asset.url)))
      .sort((a, b) => (Number(b.width) || 0) - (Number(a.width) || 0))
      .slice(0, SGDB_ICON_PICKER_LIMIT)
      .map((asset) => ({ url: String(asset.url), thumb: String(asset.thumb || asset.url) }));
    return { icons, networkError: steamGridDbRefused(res) };
  } catch (err) {
    if (!recordSteamGridDbFailure(err, `icon picker "${name || appid}"`)) {
      debug.log(`[steamgriddb] icon picker list failed for "${name || appid}": ${err.message || err}`);
    }
    return { icons: [], networkError: true };
  }
}

/* The executable's own icon, as a file the picker can paint: for a cracked or brand-new title this
   is regularly the only artwork that exists. Not via app.getFileIcon(), the shell answers with a
   generic glyph instead of nothing; util/exeIcon.js reads the PE's own resources instead. */
// The name is fixed so every reader - this process, the picker, the Watchdog - looks in one place.
const EXECUTABLE_ICON_NAME = 'executable-icon.png';
/* Below this an executable icon buys nothing: blown up into a 68px slot it is the blurry stamp the
   square logo exists to avoid. Small icons still appear in the picker, they just don't auto-win. */
const MIN_EXECUTABLE_ICON_SIDE = 64;
/* At this size the executable is carrying its real, modern icon - the picture Windows itself paints
   for the game on the desktop and in the taskbar - and it beats everything that has to be guessed
   at or cut out of a poster. Below it the icon is a legacy 32/48/128px stamp that only earns its
   place once the community set has missed, which is where the chain already tries it. */
const PREFERRED_EXECUTABLE_ICON_SIDE = 256;

async function fetchExecutableIcon(exePath, appid) {
  const source = String(exePath || '');
  // A native Linux game has no PE resources; its desktop entry's icon stands in for them.
  const native = !/\.exe$/i.test(source);
  if (!source || (native && process.platform === 'win32')) return null;
  try {
    const dir = dataLayout.iconCacheDir(userData, appid || 'unknown');
    const target = path.join(dir, EXECUTABLE_ICON_NAME);
    /* Reuse what was extracted last time: this runs on the default path, asked for on every
       notification and page open, so re-reading a 100 MB PE resource section each time is real cost. */
    try {
      const [cached, exe] = [fs.statSync(target), fs.statSync(source)];
      if (cached.mtimeMs >= exe.mtimeMs) {
        const size = require('../util/imageSize.js').imageSize(target);
        return { path: target, width: (size && size.width) || 0, height: (size && size.height) || 0 };
      }
    } catch {
      /* nothing cached yet, or the executable is newer: extract it again */
    }

    if (native) {
      const file = require('../util/desktopEntryIcon.js').desktopEntryIcon(source);
      if (!file) return null;
      fs.mkdirSync(dir, { recursive: true });
      fs.copyFileSync(file, target);
      const size = require('../util/imageSize.js').imageSize(target);
      return { path: target, width: (size && size.width) || 0, height: (size && size.height) || 0 };
    }

    const { extractIcon } = require('../util/exeIcon.js');
    const icon = extractIcon(source);
    if (!icon) return null;
    fs.mkdirSync(dir, { recursive: true });
    // A 256x256 entry is already a PNG; smaller ones are DIBs wrapped in a one-image .ico, which
    // nativeImage decodes from disk (it cannot from a buffer) and re-encodes as a paintable PNG.
    // Written whole or not at all: what is there is reused for as long as the executable stays the same.
    if (icon.format === 'png') {
      writeFileAtomicSync(target, icon.data);
      return { path: target, width: icon.width, height: icon.height };
    }
    const icoFile = path.join(dir, 'executable-icon.ico');
    fs.writeFileSync(icoFile, icon.data);
    const image = require('electron').nativeImage.createFromPath(icoFile);
    if (!image || image.isEmpty()) return null;
    const png = image.toPNG();
    if (!png || !png.length) return null;
    writeFileAtomicSync(target, png);
    return { path: target, width: icon.width, height: icon.height };
  } catch (err) {
    debug.log(`[artwork] executable icon failed for "${source}": ${err.message || err}`);
    return null;
  }
}

/* The game's own Steam artwork, as squares: only the clienticon starts square (header is 2:1, grid
   2:3), so everything else goes through the same square cut the header uses. A clienticon is kept
   as-is, under makeSquareLogo's minimum side but already the real icon. */
async function squareIconCandidates(appid, sources) {
  const { makeSquareLogo, isSquareRatio } = require('../util/squareLogo.js');
  const { imageSize } = require('../util/imageSize.js');
  const out = [];
  for (const candidate of Array.isArray(sources) ? sources : [sources]) {
    const value = String(candidate || '');
    if (!value) continue;
    const local =
      paintableIconPath(value) ||
      paintableIconPath(
        await Promise.race([
          fetchSteamIcon(value, appid).catch(() => ''),
          new Promise((resolve) => setTimeout(() => resolve(''), SGDB_ICON_DOWNLOAD_WAIT_MS)),
        ])
      );
    if (!local) continue;
    let square = '';
    try {
      square = makeSquareLogo(local, appid, { userDataRoot: userData }) || '';
      if (!square) {
        const size = imageSize(local);
        if (size && isSquareRatio(size.width, size.height)) square = local;
      }
    } catch {
      /* an unreadable candidate is simply not offered */
    }
    if (square && !out.includes(square)) out.push(square);
  }
  return out;
}

/* Icon picker options needing the main process: Steam artwork (download+cut), community icons
   (network), executable icon (PE read). The renderer adds what it already has on its side. */
ipcMain.handle('get-icon-options', async (event, { name, steamAppid, cacheAppid, sources, exe, platform } = {}) => {
  const id = /^\d+$/.test(String(steamAppid || '').trim()) ? String(steamAppid).trim() : '';
  // A game with no Steam appid still needs its own icon folder: sharing one named "unknown" made
  // the mtime reuse check hand one game's executable icon to the next, and left it out of reach of
  // forget-square-logo. Key it on whatever the rest of the artwork chain keys this game on.
  const iconCacheId = id || String(cacheAppid || steamAppid || '').trim() || 'unknown';
  const toFileUrl = require('../util/iconUrl.js').iconResultToFileUrl;
  const [grids, exeIcon, steam] = await Promise.all([
    fetchSteamGridDbIcons(String(name || ''), id, platform),
    fetchExecutableIcon(exe, iconCacheId),
    squareIconCandidates(id || String(steamAppid || ''), sources),
  ]);
  return {
    grids: grids.icons,
    steam: steam.map(toFileUrl).filter(Boolean),
    exe: (exeIcon && toFileUrl(exeIcon.path)) || '',
    networkError: grids.networkError === true,
  };
});

// The slow half, asked for separately so its tiles can be appended late: SteamDB costs a stealth
// browser launch. Only a real Steam release is queried - any other id scrapes a page with no assets.
ipcMain.handle('get-icon-options-steamdb', async (event, { steamAppid } = {}) => {
  const id = /^\d+$/.test(String(steamAppid || '').trim()) ? String(steamAppid).trim() : '';
  if (!id) return [];
  const icons = await fetchSteamDbIcons(id);
  return Array.isArray(icons) ? icons : [];
});

/* Forget everything cached about a game's square logo so "Re-download icon" actually re-fetches.
   Both halves: the SteamGridDB answer (a miss is cached too) and squares cut from local artwork. */
ipcMain.handle('forget-square-logo', async (event, { appid, name } = {}) => {
  const id = String(appid == null ? '' : appid).trim();
  const title = String(name || '').trim();
  try {
    const key = require('crypto').createHash('sha1').update(`${/^\d+$/.test(id) ? id : ''}\0${title.toLowerCase()}`).digest('hex');
    fs.rmSync(path.join(steamgriddbIconsDir, `${key}.json`), { force: true });
  } catch {
    /* nothing cached is the normal case */
  }
  try {
    const iconDir = dataLayout.iconCacheDir(userData, id);
    for (const entry of fs.readdirSync(iconDir)) {
      if (/-logo\.png$/i.test(entry) || entry.toLowerCase() === 'executable-icon.png') fs.rmSync(path.join(iconDir, entry), { force: true });
    }
  } catch {
    /* no per-appid icon folder yet */
  }
  return true;
});

// `steamAppid` is optional: the non-Steam callers (Ubisoft, GOG, Epic) still ask by name only.
ipcMain.handle('get-steamgriddb-cover', async (event, gameName, steamAppid, orientation) => {
  return await fetchSteamGridDbCover(gameName, steamAppid, orientation);
});
ipcMain.handle('get-steamgriddb-cover-status', async (event, gameName, steamAppid, orientation, platform) => {
  const result = await fetchSteamGridDbCovers(gameName, 1, orientation, steamAppid, { withStatus: true, platform });
  return { url: (result.covers[0] && result.covers[0].url) || null, networkError: result.networkError === true };
});

// GamesDB and Epic's store content answer public JSON; a status other than 2xx is thrown with it.
const GAME_DETAILS_MAX_BYTES = 8 * 1024 * 1024;
async function fetchGameDetailsJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': STEAM_FETCH_UA, Accept: 'application/json' }, signal: AbortSignal.timeout(STEAM_KEYLESS_TIMEOUT_MS) });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  if (Number(res.headers.get('content-length')) > GAME_DETAILS_MAX_BYTES) throw new Error('answer too large');
  // Counted while it streams: a chunked answer has no length to check up front.
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body || []) {
    size += chunk.byteLength;
    if (size > GAME_DETAILS_MAX_BYTES) throw new Error('answer too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

let gameDetailsServiceInstance;
function gameDetailsService() {
  if (!gameDetailsServiceInstance) {
    gameDetailsServiceInstance = require('../util/gameDetailsService.js').createGameDetailsService({
      // Under steam_cache, so "Clear caches" empties it with the rest of the store answers.
      cacheDir: path.join(userData, 'steam_cache', 'game_details'),
      getJson: fetchGameDetailsJson,
      fetchSteamStore: fetchStoreAppDetails,
      fetchSteamHunters: fetchSteamHuntersJson,
      hltb: require('../util/hltb.js').createHltbClient({ log: (message) => debug.log(`[game details] ${message}`) }),
      log: (message) => debug.log(`[game details] ${message}`),
    });
  }
  return gameDetailsServiceInstance;
}

// HowLongToBeat's times for the open game page: { game, year }, asked after the details.
ipcMain.handle('get-time-to-beat', (event, arg) => {
  if (!MainWin || MainWin.isDestroyed() || event.sender !== MainWin.webContents) return null;
  const { game, year } = arg && typeof arg === 'object' ? arg : {};
  return gameDetailsService().timeToBeat(game, { year });
});

// The tags of the achievements on the open game page, by the Steam AppID their names come from.
ipcMain.handle('get-achievement-tags', (event, steamAppid) => {
  if (!MainWin || MainWin.isDestroyed() || event.sender !== MainWin.webContents) return null;
  return gameDetailsService().achievementTags(steamAppid);
});

// The game page asks when it opens: { game: { appid, source, system, steamappid, name }, lang, force }.
ipcMain.handle('get-game-details', (event, arg) => {
  if (!MainWin || MainWin.isDestroyed() || event.sender !== MainWin.webContents) return { details: null };
  const { game, lang, force } = arg && typeof arg === 'object' ? arg : {};
  return gameDetailsService().get(game, { lang, force });
});

// Cover picker options: the two instant sources only (Steam CDN HEAD probe + SteamGridDB JSON).
// SteamDB is deliberately absent, it costs a stealth-browser launch and would stall the dialog.
ipcMain.handle('get-cover-options', async (event, { name, orientation, steamAppid, platform } = {}) => {
  const gameName = String(name || '').trim();
  const orient = String(orientation || 'portrait').toLowerCase() === 'landscape' ? 'landscape' : 'portrait';
  const id = /^\d+$/.test(String(steamAppid || '').trim()) ? String(steamAppid).trim() : '';
  const [steam, grids] = await Promise.all([
    id ? fetchSteamCdnCoversDetailed(id, orient) : Promise.resolve({ urls: [], networkError: false }),
    gameName || id ? fetchSteamGridDbCovers(gameName, SGDB_COVER_LIMIT, orient, id, { withStatus: true, platform }) : Promise.resolve({ covers: [], networkError: false }),
  ]);
  return {
    steam: Array.isArray(steam.urls) ? steam.urls : [],
    grids: Array.isArray(grids.covers) ? grids.covers : [],
    networkError: steam.networkError === true || grids.networkError === true,
  };
});

// The slow half of the picker, asked for separately so its tiles can be appended late. Only a real
// Steam release is queried (explicit numeric steamAppid): a non-Steam id (GOG/Xbox/local) would
// scrape a page with no assets and hold the browser tab open for up to 45s.
ipcMain.handle('get-cover-options-steamdb', async (event, { orientation, steamAppid, withStatus } = {}) => {
  const orient = String(orientation || 'portrait').toLowerCase() === 'landscape' ? 'landscape' : 'portrait';
  const id = /^\d+$/.test(String(steamAppid || '').trim()) ? String(steamAppid).trim() : '';
  if (!id) return withStatus ? { urls: [], failed: false } : [];
  if (withStatus) return await fetchSteamDbCovers(id, orient, { withStatus: true });
  const urls = await fetchSteamDbCovers(id, orient);
  return Array.isArray(urls) ? urls : [];
});

// Launch-metadata fallback: when local exe detection fails, learn the process name so the watchdog
// can still detect the game running. Two sources, cheapest first: Steam product info, then a SteamDB
// config-page scrape (stealth browser, SteamDB 403s plain requests). Disk-cached 30 days.
// Returns { process_name, best_process_name, arguments } or null.
const steamdbLaunchInFlight = new Map();

// Steam's own product info carries the same launch options SteamDB republishes, over the anonymous
// connection AW already opens, no browser needed. clientLogOn() never rejects or times out on its
// own, so this whole attempt is explicitly bounded, a Steam outage must fall through to the scrape.
const STEAM_APPINFO_LAUNCH_TIMEOUT_MS = 8000;
async function launchMetadataFromAppInfo(id) {
  const steamdbLaunch = require(path.join(app.getAppPath(), 'parser/steamdbLaunch.js'));
  const attempt = (async () => {
    await clientLogOn();
    const { apps } = await steamSession.use((steam) => steam.getProductInfo([Number(id)], [], false));
    const info = (apps[id] || apps[Number(id)] || {}).appinfo;
    return steamdbLaunch.launchMetadataFromAppInfo(id, info && info.config ? info.config.launch : null);
  })();
  try {
    return await Promise.race([
      attempt,
      new Promise((resolve) => setTimeout(() => resolve('timeout'), STEAM_APPINFO_LAUNCH_TIMEOUT_MS)),
    ]).then((result) => (result === 'timeout' ? null : result));
  } catch (err) {
    debug.log(`[${id}] Steam appinfo launch metadata unavailable: ${err.message || err}`);
    return null;
  }
}

async function fetchSteamDbLaunch(appid) {
  const id = String(appid || '').trim();
  if (!/^\d+$/.test(id)) return null;
  const cacheFile = path.join(userData, 'steam_cache', 'steamdb_launch', `${id}.json`);
  const TTL = 30 * 24 * 60 * 60 * 1000;
  // A miss (unreachable, no launch option) is remembered too, on a much shorter TTL, so a rescan does
  // not pay another headless-browser launch for the same doomed lookup while still retrying same-day.
  const NEGATIVE_TTL = 6 * 60 * 60 * 1000;
  const writeCache = (payload) => {
    try {
      fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
      fs.writeFileSync(cacheFile, JSON.stringify(payload, null, 2));
    } catch {
      /* cache write failure is non-fatal */
    }
  };
  let known = null;
  // Launch options already known outlive a refresh that found nothing: they come due again after NEGATIVE_TTL.
  const rememberMiss = async () => {
    if (!known) return writeCache({ miss: true, at: new Date().toISOString() });
    const due = new Date(Date.now() - TTL + NEGATIVE_TTL);
    await fs.promises.utimes(cacheFile, due, due).catch(() => {});
  };
  try {
    // Not synchronous: a scan asks once per game, and this process also draws the tray and the popups.
    const [stat, text] = await Promise.all([fs.promises.stat(cacheFile), fs.promises.readFile(cacheFile, 'utf8')]);
    const age = Date.now() - stat.mtimeMs;
    const cached = JSON.parse(text);
    if (cached && cached.best_process_name) {
      if (age < TTL) return cached;
      known = cached;
    } else if (age < NEGATIVE_TTL) {
      return null;
    }
  } catch {
    /* absent/stale/corrupt -> refetch */
  }
  if (steamdbLaunchInFlight.has(id)) return steamdbLaunchInFlight.get(id);

  const pending = (async () => {
    const steamdbLaunch = require(path.join(app.getAppPath(), 'parser/steamdbLaunch.js'));
    // Cheapest usable source first; the scrape below is the last resort for an appid whose
    // product info carries no launch section at all.
    const fromAppInfo = await launchMetadataFromAppInfo(id);
    if (fromAppInfo && fromAppInfo.best_process_name) {
      writeCache(fromAppInfo);
      debug.log(`[${id}] Steam appinfo launch metadata: process_name="${fromAppInfo.process_name}"`);
      return fromAppInfo;
    }
    let page = null;
    const releasePage = await acquirePuppeteerSlot();
    try {
      page = await (await startPuppeteer(true)).context.newPage();
      await blockHeavyResources(page);
      await page.setUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121 Safari/537.36'
      );
      await page.goto(`https://steamdb.info/app/${id}/config/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForSelector('h2', { timeout: 8000 }).catch(() => {});
      // Pull just the "Launch Options" section HTML; steamdbLaunch parses/ranks it (unit-tested).
      const sectionHtml = await page.evaluate(() => {
        const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
        const h = Array.from(document.querySelectorAll('h2')).find((el) => norm(el.textContent) === 'Launch Options');
        if (!h) return '';
        let html = h.outerHTML;
        let n = h.nextElementSibling;
        while (n && n.tagName !== 'H2') {
          html += n.outerHTML;
          n = n.nextElementSibling;
        }
        return html;
      });
      const meta = steamdbLaunch.launchMetadataFromHtml(id, sectionHtml);
      if (meta && meta.best_process_name) {
        writeCache(meta);
        debug.log(`[${id}] SteamDB launch metadata: process_name="${meta.process_name}"`);
        return meta;
      }
      debug.log(`[${id}] SteamDB launch metadata: no usable launch option found`);
      await rememberMiss();
      return known;
    } catch (err) {
      debug.log(`[${id}] SteamDB launch metadata fetch failed: ${err.message || err}`);
      await rememberMiss();
      return known;
    } finally {
      if (page) await page.close().catch(() => {});
      releasePage();
    }
  })();
  steamdbLaunchInFlight.set(id, pending);
  try {
    return await pending;
  } finally {
    steamdbLaunchInFlight.delete(id);
  }
}

ipcMain.handle('get-steamdb-launch', async (event, appid) => {
  return await fetchSteamDbLaunch(appid);
});

function searchForSteamAppId(info = { name: '' }) {
  if (info.name.length === 0) {
    info.appid = undefined;
    return;
  }
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false,
    },
  });
  const closeHiddenSearchWindow = () => {
    try {
      if (!win.isDestroyed()) win.close();
    } catch {}
  };
  const fail = (reason) => {
    if (!info.games) {
      info.failed = reason;
      info.games = [];
    }
    closeHiddenSearchWindow();
  };
  const searchTimeout = setTimeout(() => fail('timed out'), 30000);
  win.on('closed', () => clearTimeout(searchTimeout));
  // -3 is a load another one replaced, a redirect for instance.
  win.webContents.on('did-fail-load', (_event, code, description, _url, isMainFrame) => isMainFrame && code !== -3 && fail(description || String(code)));
  win.webContents.on('did-navigate', (_event, _url, status) => status >= 400 && fail(`HTTP ${status}`));
  win.webContents.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36');
  // Inject JS *before* the page starts executing its own scripts
  win.webContents.on('dom-ready', async () => {
    await win.webContents.executeJavaScript(`
      Object.defineProperty(navigator, 'userAgent', {
        get: () => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36'
      });

      Object.defineProperty(navigator, 'platform', {
        get: () => 'Win32'
      });

      Object.defineProperty(navigator, 'vendor', {
        get: () => 'Google Inc.'
      });

      window.chrome = { runtime: {} };
    `);
  });
  // A title with an ampersand, a hash or an accent silently truncated the query and matched the
  // wrong game, or nothing at all.
  win.loadURL(`https://store.steampowered.com/search/?term=${encodeURIComponent(info.name)}&category1=998&ndl=1`).catch(() => {}); // did-fail-load says why
  win.webContents.on('did-finish-load', async () => {
    let games = undefined;
    try {
      while (!games) {
        games = await win.webContents.executeJavaScript(`
          (() => {
            const rows = document.querySelectorAll('#search_resultsRows a[data-ds-appid]');
            const list = [];

            for (const row of rows) {
              if (list.length >= 10) break;

              const appid = row.getAttribute('data-ds-appid');
              const title = row.querySelector('.title')?.innerText.trim() || '';

              if (appid && title) {
                list.push({ appid, title });
              }
            }

            return list;
          })();
        `);

        await delay(500);
      }
      info.games = games;
    } catch (error) {
      debug.log(`[steam-search] could not find an appid: ${error && error.message ? error.message : error}`);
      fail(String((error && error.message) || error));
    } finally {
      closeHiddenSearchWindow();
    }
  });
}

/*
  The installation key (util/appSecret.js): 256 random bits held under Windows DPAPI, replacing the
  passphrase that used to be compiled into this public repository. Resolved once, after 'ready',
  because safeStorage needs the app to be up.

  Deliberately NOT put in process.env: everything AW spawns - games, emulator tooling, Steamless -
  would inherit it. Only the Watchdog gets it, explicitly, in the env of its own spawn.
*/
let cachedAppSecret;
const appSecretStore = require(path.join(__dirname, '..', 'util', 'appSecret.js'));
// Linux: the key arrives from settleLinuxKeyring(), never from a synchronous safeStorage call.
if (process.platform === 'linux') appSecretStore.useAsyncKeyring();
function appSecret() {
  if (appSecretStore.isAsyncKeyring()) return appSecretStore.ensureSecret();
  if (cachedAppSecret !== undefined) return cachedAppSecret;
  cachedAppSecret = '';
  try {
    const { safeStorage } = require('electron');
    cachedAppSecret = appSecretStore.ensureSecret(userData, safeStorage);
    if (!cachedAppSecret) debug.log('[secret] safeStorage unavailable - local secrets stay on the legacy key');
  } catch (err) {
    debug.log('[secret] could not resolve the installation key: ' + (err.message || err));
  }
  return cachedAppSecret;
}

// The renderer runs with Node integration, so this hands it nothing it could not read for itself;
// it exists so util/aes.js resolves the same key on both sides without duplicating safeStorage.
ipcMain.on('get-app-secret', (event) => {
  event.returnValue = appSecret();
});

/*
  Session-wide hardening, applied once at startup rather than from inside createMainWindow().

  It used to live in that function, so the nominal path never reached it: a login-item start passes
  --hidden (see electron/ipc.js) and opens no window, and --wintype=overlay / --wintype=notification
  open one that is not the main window. The overlay and the preset popups then ran on a default
  session with Chromium's own permission defaults.

  The User-Agent header was also registered twice with the same body - once here, once per overlay
  creation - and only the last listener of a session survives, so the repeat did nothing except
  guarantee the two would diverge unnoticed.
*/
let sessionHardened = false;
function applySessionHardening() {
  if (sessionHardened) return;
  sessionHardened = true;
  session.defaultSession.webRequest.onBeforeSendHeaders((details, callback) => {
    details.requestHeaders['User-Agent'] = manifest.config['user-agent'];
    callback({ cancel: false, requestHeaders: details.requestHeaders });
  });
  // Community notification presets may only reach store CDNs, and only for images. See
  // presetRequestAllowed() for why this is filtered here instead of on a session of their own.
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    if (!presetWebContentsIds.has(details.webContentsId) || presetRequestAllowed(details)) {
      callback({ cancel: false });
      return;
    }
    debug.log(`[overlay-notif] blocked ${details.resourceType} request to ${details.url.slice(0, 120)}`);
    callback({ cancel: true });
  });
  // The app needs no web permissions (camera, mic, geolocation, web-notifications, ...); toasts are
  // native and audio uses <audio>/main-process playback. A compromised renderer gets none.
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
}

// The window the user resized is the window they expect back. Geometry persists to
// <userData>/cfg/mainWindowState.json (same place and shape as overlayBounds.json) and is restored
// on the next open, including a reopen from the tray after the idle release destroyed the window.
function mainWindowStateFile() {
  return path.join(userData, 'cfg', 'mainWindowState.json');
}
function readMainWindowState() {
  try {
    return JSON.parse(fs.readFileSync(mainWindowStateFile(), 'utf8')) || {};
  } catch {
    return {};
  }
}
let lastPersistedMainWindowState = null;
function writeMainWindowState(state) {
  try {
    if (!mainWindowStateChanged(lastPersistedMainWindowState, state)) return;
    fs.mkdirSync(path.dirname(mainWindowStateFile()), { recursive: true });
    fs.writeFileSync(mainWindowStateFile(), JSON.stringify(state), 'utf8');
    lastPersistedMainWindowState = state;
  } catch (e) {
    debug.log('[main-window-state] ' + (e.message || e));
  }
}

// The colour the main window paints behind everything: the last one the renderer measured, else the
// configured theme's own.
function themedWindowBackground() {
  const saved = windowBackground.readSaved(userData);
  if (saved) return saved;
  try {
    return windowBackground.fromPayload(currentThemePayload());
  } catch {
    return windowBackground.DEFAULT_BACKGROUND;
  }
}

// Asked synchronously from the page's <head> (ui/earlyTheme.js). options.ini is read afresh, like the
// renderer's own settings.load(); any failure answers null and app.js applies the theme as before.
ipcMain.on('get-boot-theme-sync', (event) => {
  try {
    const parsed = require('../util/ini').parse(fs.readFileSync(dataLayout.optionsFile(userData), 'utf8'));
    const general = (parsed && parsed.general) || {};
    const builtins = Object.keys(themeLayers.BUILTIN_COLORS);
    const name = themeBoot.themeName(general, builtins);
    const payload = userThemes.usesInjectedCss(name) ? currentThemePayload(name) : null;
    event.returnValue = themeBoot.bootTheme(general, payload, builtins);
  } catch (err) {
    debug.log(`[theme] early theme unavailable: ${err && err.message ? err.message : err}`);
    event.returnValue = null;
  }
});

let earlyBackgroundKey = null;
let themeBackgroundReported = false;
// Sent by the renderer once a theme is on the page, at open and on every later change; the window
// follows live so a restore from the taskbar shows it too.
ipcMain.on('theme-background', (event, color) => {
  if (!MainWin || MainWin.isDestroyed() || event.sender !== MainWin.webContents) return;
  const kept = windowBackground.save(userData, color);
  if (!kept) return;
  MainWin.setBackgroundColor(kept);
  themeBackgroundReported = true;
  if (earlyBackgroundKey !== null) {
    MainWin.webContents.removeInsertedCSS(earlyBackgroundKey).catch(() => {});
    earlyBackgroundKey = null;
  }
});

let lastMainRendererReloadAt = 0;

function watchMainRenderer(win) {
  win.webContents.on('render-process-gone', (event, details) => {
    const action = require('./mainRendererRecovery.js').decide(details, lastMainRendererReloadAt, Date.now());
    debug.warn(`[MainWindow] renderer gone: reason=${details.reason} exit=${details.exitCode} -> ${action}`);
    if (action === 'ignore' || win.isDestroyed()) return;
    if (action === 'reload') {
      lastMainRendererReloadAt = Date.now();
      win.webContents.reload();
      return;
    }
    win.destroy();
    showMainRendererLostDialog(details.reason).catch((err) => debug.log(`[MainWindow] could not show the lost-window dialog: ${err.message || err}`));
  });
}

// Shown when the window died twice in a row: it is gone, and the logs are the only way to say why.
async function showMainRendererLostDialog(reason) {
  const { response } = await dialog.showMessageBox({
    type: 'error',
    title: t('achievement-watcher', 'AW Next'),
    message: t('main-window-lost-message', 'The AW Next window stopped working ({reason}).', 'La fenêtre d’AW Next a cessé de fonctionner ({reason}).', { reason: String(reason || '?') }),
    detail: t(
      'main-window-lost-detail',
      'AW Next keeps running in the tray. Export the logs and share them in a bug report so this can be fixed.',
      'AW Next continue de tourner dans la zone de notification. Exportez les journaux et joignez-les à un signalement pour que cela soit corrigé.'
    ),
    buttons: [t('export-logs', 'Export logs', 'Exporter les journaux'), t('ok', 'OK', 'OK')],
    defaultId: 0,
    cancelId: 1,
  });
  if (response !== 0) return;
  const result = await exportLogs(null);
  if (result.ok) shell.showItemInFolder(result.path);
  else if (!result.canceled) debug.log(`[MainWindow] log export after a lost window failed: ${result.error}`);
}

// Set by a toast or notification click while a game runs: the next window show leaves the game's
// focus alone. Cleared once the window has been shown.
let mainWindowShowInactive = false;
const mainWindowSurface = require('./mainWindowSurface.js');
function openMainWindowForNotification(target) {
  mainWindowShowInactive = mainWindowSurface.stayQuiet({ fromNotification: !!target, gameRunning: isGameRunning() });
  createMainWindow();
  openGameFromLaunchArgs(target);
}

function createMainWindow() {
  try {
    // A window whose page died draws nothing: showing it again would show nothing. Start over.
    // Its 'closed' teardown clears MainWin, so the new window is made after it, never before.
    if (MainWin && !MainWin.isDestroyed() && MainWin.webContents.isCrashed()) {
      debug.log('[MainWindow] reopening over a dead renderer -> new window');
      MainWin.once('closed', () => createMainWindow());
      MainWin.destroy();
      return;
    }
    if (MainWin && MainWin.isDestroyed()) MainWin = null;
    if (MainWin) {
      const inactive = mainWindowShowInactive;
      mainWindowShowInactive = false;
      const workAreaFor = (bounds) => require('electron').screen.getDisplayMatching(bounds).workArea;
      if (mainWindowSurface.surface(MainWin, { inactive, workAreaFor }) && refreshPass) refreshPass.noteWindowOpened();
      return;
    }
    // After a game, the files are read in one sequential pass BEFORE the renderer starts: measured,
    // the same pass run beside it doubled the wait. Usually a no-op, the game's end warmed them.
    if (mainWindowWarmup) return;
    const warming = mainWindowWarmed ? null : prefetchWindowFiles('window-open', { onlyAfterGame: true });
    if (warming) {
      const waitStarted = Date.now();
      const cap = new Promise((resolve) => setTimeout(resolve, MAIN_WINDOW_WARMUP_MAX_MS));
      mainWindowWarmup = Promise.race([warming, cap]).then(() => {
        debug.log(`[MainWindow] waited ${Date.now() - waitStarted} ms for the file cache`);
        mainWindowWarmup = null;
        mainWindowWarmed = true;
        try {
          createMainWindow();
        } finally {
          mainWindowWarmed = false;
        }
      });
      return;
    }
    // Every opening, reopens after the idle release included; the renderer gets the same number and
    // anchor so its own line can be lined up with this one.
    const { createTimeline, openingTitle } = require(path.join(__dirname, '..', 'util', 'openingTimeline.js'));
    mainWindowOpenings += 1;
    const openingId = mainWindowOpenings;
    const openedAt = Date.now();
    const openingTimeline = createTimeline({
      title: openingTitle(openingId, 'main'),
      anchor: openedAt,
      log: (line) => debug.log(line),
      until: ['page loaded', 'shown'],
    });
    // A shallow copy: mutating manifest.config.window itself made every reopen inherit whatever the
    // previous window resolved, starting with its icon path.
    let options = { ...manifest.config.window };
    options.show = false;
    // The manifest colour is the default blue: a themed window would flash it on open and on restore.
    const windowBackgroundColor = themedWindowBackground();
    options.backgroundColor = windowBackgroundColor;
    options.webPreferences = {
      devTools: manifest.config.debug || false,
      // Full contextIsolation is a separate migration (renderer relies on nodeIntegration for
      // require/remote); until then CSP + output escaping hold the XSS->RCE surface shut.
      nodeIntegration: true,
      contextIsolation: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webviewTag: false,
      enableWebSQL: false,
      spellcheck: false,
      v8CacheOptions: manifest.config.debug ? 'none' : 'code',
      // Tray daemon: the main UI window spends most of its life hidden/minimized. Let Chromium
      // throttle its background timers then (cuts idle CPU). Safe here because the only renderer
      // timer is the periodic new-game scan (far slower than the ~1/min throttle floor) and WebSocket
      // message handling is unaffected by throttling. The hidden scrape window (searchForSteamAppId)
      // and the overlay/notification windows keep backgroundThrottling:false - they must run hidden.
      backgroundThrottling: true,
      // The renderer needs all three before it can open its log file, and it used to ask for them
      // over synchronous IPC - three round trips that block it behind whatever this process happens
      // to be doing at that moment. Handed over at creation instead; the IPC answers stay for any
      // later caller.
      additionalArguments: [
        `--isDev=${manifest.config.debug ? 'true' : 'false'}`,
        `--userDataPath=${userData}`,
        `--appName=${app.getName()}`,
        `--openingId=${openingId}`,
        `--openedAt=${openedAt}`,
      ],
    };
    // The manifest's icon path is relative to the app root, but BrowserWindow/fs resolve relative to
    // the working directory; resolve it here and prefer the multi-size .ico (a 256px PNG downscales
    // muddy).
    try {
      const configured = manifest.config.window.icon || 'resources/icon/icon.png';
      const base = path.isAbsolute(configured) ? configured : path.join(__dirname, '..', configured);
      const preferred = process.platform === 'win32' ? base.replace(/\.png$/i, '.ico') : base;
      options.icon = fs.existsSync(preferred) ? preferred : base;
      fs.accessSync(options.icon, fs.constants.F_OK);
    } catch {
      delete options.icon;
    }
    // Restored with setBounds() rather than through the constructor: the constructor's width/height
    // are a content size, getNormalBounds() reports a frame size, and round-tripping one through the
    // other made the window grow by the frame on every restart. setBounds is the exact inverse of
    // what was saved. It runs before the window is ever shown (show: false until ready-to-show), so
    // nothing is painted at the wrong shape first.
    const savedWindowState = readMainWindowState();
    let restoreMaximized = false;
    let restoredWindowBounds = null;
    try {
      const screen = require('electron').screen;
      const savedBounds = savedWindowState && savedWindowState.bounds;
      const workArea = (
        savedBounds && Number.isFinite(Number(savedBounds.x)) && Number.isFinite(Number(savedBounds.y))
          ? screen.getDisplayMatching({
              x: Math.round(Number(savedBounds.x)),
              y: Math.round(Number(savedBounds.y)),
              width: Math.round(Number(savedBounds.width)) || options.width,
              height: Math.round(Number(savedBounds.height)) || options.height,
            })
          : screen.getPrimaryDisplay()
      ).workArea;
      const restored = resolveMainWindowState(manifest.config.window, savedWindowState, { workArea });
      restoredWindowBounds = restored.bounds;
      restoreMaximized = restored.maximized;
      if (restored.bounds) {
        lastPersistedMainWindowState = buildMainWindowState(savedWindowState);
        debug.log(
          `[MainWindow] restoring saved geometry: ${restored.bounds.width}x${restored.bounds.height}` +
            `${restored.bounds.x === undefined ? ' (centred)' : `@${restored.bounds.x},${restored.bounds.y}`}` +
            `${restored.maximized ? ' maximized' : ''}`
        );
      }
    } catch (err) {
      debug.log(`[MainWindow] saved geometry unusable, falling back to defaults (${err.message || err})`);
    }

    openingTimeline.mark('geometry');
    const windowCreateStartedAt = Date.now();
    MainWin = new BrowserWindow(options);
    if (bgFolderWatch) bgFolderWatch.close(); // the window arms its own watch
    bgFolderWatch = null;
    // An overdue refresh pass, or the library due since, catches up behind the window.
    if (refreshPass) refreshPass.noteWindowOpened();
    openingTimeline.mark('created');
    if (restoredWindowBounds) {
      try {
        MainWin.setBounds(restoredWindowBounds);
      } catch (err) {
        debug.log(`[MainWindow] could not apply the saved geometry (${err.message || err})`);
      }
    }
    // Maximizing before the first paint keeps the restore size (the bounds above) as the un-maximize
    // target, which is what the user last dragged the window to.
    if (restoreMaximized) MainWin.maximize();
    getRemoteMain().enable(MainWin.webContents);
    watchMainRenderer(MainWin);
    notifyWatchdogOfAppPid();

    // Before the renderer applies the theme, the page itself would paint the default blue.
    earlyBackgroundKey = null;
    themeBackgroundReported = false;
    MainWin.webContents.on('dom-ready', () => {
      if (earlyBackgroundKey !== null || themeBackgroundReported) return;
      MainWin.webContents
        .insertCSS(windowBackground.earlyCss(windowBackgroundColor))
        .then((key) => {
          if (themeBackgroundReported) MainWin?.webContents.removeInsertedCSS(key).catch(() => {});
          else earlyBackgroundKey = key;
        })
        .catch(() => {});
    });

    // A download started while tray-only has no taskbar button to draw on; opening the window
    // creates one, so hand it the progress already running (renderer re-syncs via get-update-status).
    if (currentUpdateStatus.phase !== 'idle') applyUpdateProgressToWindow(MainWin);

    // BrowserWindow.hide() does not reliably update document.visibilityState on every Electron
    // version, so tell the renderer directly to stop its optional controller polling while tray-only.
    const sendMainWindowVisibility = (visible) => {
      if (!MainWin || MainWin.isDestroyed() || MainWin.webContents.isDestroyed()) return;
      MainWin.webContents.send('main-window-visibility', visible);
    };
    // Hiding to the tray starts the idle-release countdown; showing cancels it. Minimizing does
    // not: it keeps the taskbar button, so the user expects an instant restore and stays "open".
    MainWin.on('show', () => {
      cancelMainWindowRelease();
      sendMainWindowVisibility(true);
    });
    MainWin.on('hide', () => {
      scheduleMainWindowRelease();
      sendMainWindowVisibility(false);
    });
    MainWin.webContents.on('did-finish-load', () => sendMainWindowVisibility(MainWin.isVisible()));
    MainWin.webContents.once('did-finish-load', () => openingTimeline.mark('page loaded'));
    // A Back button some mice (and Linux) deliver only as a window command; ui/game.js drops the echo.
    MainWin.on('app-command', (event, command) => {
      if (command === 'browser-backward' && !MainWin.webContents.isDestroyed()) MainWin.webContents.send('mouse-back');
    });


    if (manifest.config.debug) {
      if (openDevTools) MainWin.webContents.openDevTools({ mode: 'undocked' });
      MainWin.isDev = true;
      console.info((({ node, electron, chrome }) => ({ node, electron, chrome }))(process.versions));
      // electron-context-menu is ESM-only in v4+ - must use dynamic import
      import('electron-context-menu').then((mod) => {
        const contextMenuFn = mod.default || mod;
        if (typeof contextMenuFn === 'function') {
          contextMenuFn({
            append: (defaultActions, params) => [
              { role: 'reload', visible: Boolean(params) },
            ],
          });
        }
      }).catch((err) => {
        debug.log(`[window] electron-context-menu init failed: ${err.message || err}`);
      });
    }

    MainWin.webContents.userAgent = manifest.config['user-agent'];

    // External open links: only http(s) reaches the OS - forwarding anything else turned in-page
    // navigation into arbitrary protocol launches (ms-msdt:, search-ms:, UNC…).
    const openExternal = function (event, url) {
      if (isAppFileUrl(url, app.getAppPath())) return;
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url).catch(() => {});
      else debug.log(`[nav] blocked navigation to a non-http(s) scheme: ${String(url).slice(0, 80)}`);
    };
    MainWin.webContents.on('will-navigate', openExternal); //a href

    // Hardening: never let the renderer spawn its own BrowserWindow; route real links to the OS
    // browser instead (a href target="_blank" lands here; 'new-window' no longer exists on Electron >=22).
    MainWin.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url)) shell.openExternal(url).catch(() => {});
      return { action: 'deny' };
    });

    MainWin.loadFile(manifest.config.window.view);

    let mainWindowShown = false;
    // Window geometry, logged: "wrong shape" reports are otherwise unreconstructable after the fact,
    // and the shape usually comes from the display it landed on.
    const logWindowGeometry = (event) => {
      if (!MainWin || MainWin.isDestroyed()) return;
      try {
        const b = MainWin.getBounds();
        const c = MainWin.getContentBounds();
        const display = require('electron').screen.getDisplayMatching(b);
        debug.log(
          `[MainWindow] ${event}: bounds=${b.width}x${b.height}@${b.x},${b.y} content=${c.width}x${c.height}` +
            ` state=${MainWin.isMinimized() ? 'minimized' : MainWin.isMaximized() ? 'maximized' : 'normal'}` +
            `${MainWin.isFullScreen() ? '/fullscreen' : ''} visible=${MainWin.isVisible()}` +
            ` display=${display.id}@${display.scaleFactor}x`
        );
      } catch (err) {
        debug.log(`[MainWindow] ${event}: geometry unavailable (${err.message || err})`);
      }
    };
    // getNormalBounds() and not getBounds(): while maximized or minimized the latter reports the
    // maximized rectangle, which would be saved as the restore size and make un-maximizing a no-op.
    const persistMainWindowGeometry = () => {
      if (!MainWin || MainWin.isDestroyed() || MainWin.isMinimized() || MainWin.isFullScreen()) return;
      try {
        writeMainWindowState(
          buildMainWindowState({ bounds: MainWin.getNormalBounds(), maximized: MainWin.isMaximized() })
        );
      } catch (err) {
        debug.log(`[main-window-state] geometry unavailable (${err.message || err})`);
      }
    };

    // 'resized'/'moved' only close an interactive drag. Aero Snap, Win+arrow, a resolution or DPI
    // change and anything else Windows does with SetWindowPos emit 'resize'/'move' alone, so those
    // shapes used to be lost. They fire continuously, hence the debounce, and the geometry tolerance
    // in writeMainWindowState keeps the restore-time setBounds from writing anything back.
    let geometrySettleTimer = null;
    const persistMainWindowGeometrySoon = () => {
      if (geometrySettleTimer) clearTimeout(geometrySettleTimer);
      geometrySettleTimer = setTimeout(() => {
        geometrySettleTimer = null;
        persistMainWindowGeometry();
      }, 400);
      if (geometrySettleTimer.unref) geometrySettleTimer.unref();
    };
    MainWin.on('resize', persistMainWindowGeometrySoon);
    MainWin.on('move', persistMainWindowGeometrySoon);
    // Last chance: a shape the debounce has not written yet must not die with the window, and the
    // window is destroyed on close as well as by the idle release.
    MainWin.on('close', () => {
      if (geometrySettleTimer) clearTimeout(geometrySettleTimer);
      geometrySettleTimer = null;
      persistMainWindowGeometry();
    });

    MainWin.on('resized', () => {
      logWindowGeometry('resized');
      persistMainWindowGeometry();
    });
    MainWin.on('moved', () => {
      logWindowGeometry('moved');
      persistMainWindowGeometry();
    });
    MainWin.on('maximize', () => {
      logWindowGeometry('maximized');
      persistMainWindowGeometry();
    });
    MainWin.on('unmaximize', () => {
      logWindowGeometry('unmaximized');
      persistMainWindowGeometry();
    });
    MainWin.on('minimize', () => logWindowGeometry('minimized'));
    MainWin.on('restore', () => logWindowGeometry('restored'));
    MainWin.on('enter-full-screen', () => logWindowGeometry('enter-full-screen'));
    MainWin.on('leave-full-screen', () => logWindowGeometry('leave-full-screen'));

    const fitMainWindowInWorkArea = () => {
      if (!MainWin || MainWin.isDestroyed()) return;
      // Windows reports a maximized window a few pixels outside the work area on purpose; clamping
      // that back would call setBounds() and silently un-maximize a window restored as maximized.
      if (MainWin.isMaximized() || MainWin.isFullScreen()) return;
      try {
        const bounds = MainWin.getBounds();
        const display = require('electron').screen.getDisplayMatching(bounds);
        const fitted = clampWindowBoundsToWorkArea(bounds, display.workArea);
        if (fitted.x === bounds.x && fitted.y === bounds.y) return;
        MainWin.setBounds(fitted);
        debug.log(`[MainWindow] moved into work area: ${bounds.x},${bounds.y} -> ${fitted.x},${fitted.y}`);
      } catch (err) {
        debug.log(`[MainWindow] could not validate its work area (${err.message || err})`);
      }
    };

    const showMainWindow = (reason) => {
      if (mainWindowShown || !MainWin) return;
      mainWindowShown = true;
      openingTimeline.mark('shown');
      debug.log(
        `[MainWindow] showing (${reason}) - window ready in ${Date.now() - windowCreateStartedAt}ms, process up ${process.uptime().toFixed(1)}s`
      );
      fitMainWindowInWorkArea();
      const inactive = mainWindowShowInactive;
      mainWindowShowInactive = false;
      if (inactive) MainWin.showInactive();
      else {
        MainWin.show();
        MainWin.focus();
      }
      logWindowGeometry('shown');
      // Report monitor status to the renderer's connection indicator; no auto-launch here, the daemon
      // already supervises it. Stored + cleared on window close so repeated open/close never leaks intervals.
      clearInterval(watchdogStatusInterval);
      const sendWatchdogStatus = (state) => {
        if (!MainWin || MainWin.isDestroyed() || MainWin.webContents.isCrashed()) return;
        MainWin.webContents.send('watchdog-status', state);
      };
      watchdogStatusInterval = setInterval(() => {
        currentWatchdogStatus().then(sendWatchdogStatus);
      }, 5000);
    };

    const isReady = [
      new Promise(function (resolve) {
        MainWin.once('ready-to-show', () => {
          // Only the first window of the session belongs to the boot timeline; a reopen after the
          // idle release is a different measurement and would rewrite this one.
          if (!bootMarks.some(([label]) => label === 'painted')) {
            bootMark('painted');
            debug.log(`[perf][boot] ${bootTimeline()}`);
          }
          openingTimeline.mark('ready-to-show');
          debug.log('[MainWindow] ready-to-show');
          return resolve();
        });
      }),
      new Promise(function (resolve) {
        // Clear any handler left behind by a window closed before its renderer reported in:
        // handleOnce only unregisters when it fires, and a second handler on the same channel throws.
        ipcMain.removeHandler('components-loaded');
        ipcMain.handleOnce('components-loaded', () => {
          debug.log('[MainWindow] components-loaded');
          return resolve();
        });
      }),
      // The chosen theme is on the page before the window shows, or the first look is the default
      // colours. The cap keeps a theme that never answers from holding the window back.
      new Promise(function (resolve) {
        const done = () => {
          clearTimeout(cap);
          ipcMain.removeListener('theme-applied', done);
          resolve();
        };
        const cap = setTimeout(done, THEME_WAIT_MS);
        ipcMain.on('theme-applied', done);
      }),
    ];

    Promise.all(isReady).then(() => showMainWindow('ready'));
    // Resilience: never let a hung/failed renderer keep the window hidden forever; once it can paint,
    // show it after a short grace period even if 'components-loaded' never arrives.
    MainWin.once('ready-to-show', () => {
      setTimeout(() => showMainWindow('fallback-timeout'), 8000);
    });
    // Absolute last resort: show regardless of paint/IPC events so the app is never invisible.
    setTimeout(() => showMainWindow('absolute-timeout'), 15000);

    MainWin.on('close', (event) => {
      // Snap-resizing to a screen edge and double-clicking a border do not always emit 'resized', so
      // the last shape is captured here too rather than only on the drag handlers above.
      persistMainWindowGeometry();
      if (app.isQuiting) return;
      if (configJS?.general?.closeToTray === false) {
        debug.log('[MainWindow] close requested -> quitting app (closeToTray disabled)');
        markUserQuit();
        setImmediate(() => app.quit());
        return;
      }
      event.preventDefault();
      windowLeftAt = Date.now();
      logWindowGeometry('closing');
      debug.log('[MainWindow] close intercepted -> hiding to tray');
      clearInterval(watchdogStatusInterval);
      watchdogStatusInterval = null;
      closePuppeteer().catch(() => {});
      hideMainWindowToTray(MainWin);
    });

    MainWin.on('closed', () => {
      MainWin = null;
      windowLeftAt = Date.now();
      if (bgKnownAppids !== null) armBackgroundFolderWatch();
      // Daemon stays alive in the tray; just release the window-bound status poller. The monitor and
      // tray are untouched, so background tracking continues.
      clearInterval(watchdogStatusInterval);
      watchdogStatusInterval = null;
      // Closing mid-scrape would otherwise leave an orphaned headless Chromium resident (the renderer
      // only fires 'close-puppeteer' once the list finishes); tear it down so it can't leak into tray state.
      closePuppeteer().catch(() => {});
    });
  } catch (e) {
    debug.log(`Error creating main window: ${e}`);
    if (shouldQuitApp()) app.quit();
  }
}

// In-game overlay manipulation: nudge / snap / click-through toggle + position persistence.
// overlay.html is already drag-movable via -webkit-app-region; these add keyboard fine-positioning
// and a click-through toggle, active only while the overlay is open. Bounds persist to
// <userData>/cfg/overlayBounds.json (like progressMute.json) and restore on next open.
function overlayBoundsFile() {
  return path.join(userData, 'cfg', 'overlayBounds.json');
}
function readOverlayBounds() {
  try {
    return JSON.parse(readFileRetrySync(overlayBoundsFile(), 'utf8')) || {};
  } catch {
    return {};
  }
}
function writeOverlayBounds(patch) {
  try {
    const next = Object.assign(readOverlayBounds(), patch);
    writeFileAtomicSync(overlayBoundsFile(), JSON.stringify(next));
  } catch (e) {
    debug.log('[overlay-bounds] ' + (e.message || e));
  }
}
// The last dragged position, brought back onto a display that exists now: one saved on another
// monitor or at another scale reopened off every screen, shown and topmost for Windows yet invisible.
function savedInGameOverlayBounds() {
  const saved = readOverlayBounds().inGame;
  if (!saved || !Number.isFinite(saved.x) || !Number.isFinite(saved.y)) return null;
  const bounds = { x: saved.x, y: saved.y, width: saved.width || 450, height: saved.height || 800 };
  return fitWindowBoundsToWorkArea(bounds, require('electron').screen.getDisplayMatching(bounds).workArea);
}
let overlayClickThrough = false;
let overlayAppid = null;
// The game the overlay shows, as sent to it: its menu's changes are checked against this one.
let overlayGame = null;
function persistInGameBounds() {
  if (overlayWindow && !overlayWindow.isDestroyed()) writeOverlayBounds({ inGame: overlayWindow.getBounds() });
}
function nudgeOverlay(dx, dy) {
  if (!overlayVisible || !overlayWindow || overlayWindow.isDestroyed()) return;
  const b = overlayWindow.getBounds();
  overlayWindow.setBounds({ x: b.x + dx, y: b.y + dy, width: b.width, height: b.height });
  persistInGameBounds();
}
function snapOverlay(corner) {
  if (!overlayVisible || !overlayWindow || overlayWindow.isDestroyed()) return;
  const { x: ax, y: ay, width: aw, height: ah } = require('electron').screen.getPrimaryDisplay().workArea;
  const b = overlayWindow.getBounds();
  let x = ax;
  let y = ay;
  switch (corner) {
    case 1: x = ax; y = ay; break; // top-left
    case 2: x = ax + aw - b.width; y = ay; break; // top-right
    case 3: x = ax + Math.floor((aw - b.width) / 2); y = ay + Math.floor((ah - b.height) / 2); break; // center
    case 4: x = ax; y = ay + ah - b.height; break; // bottom-left
    case 5: x = ax + aw - b.width; y = ay + ah - b.height; break; // bottom-right
  }
  overlayWindow.setBounds({ x, y, width: b.width, height: b.height });
  persistInGameBounds();
}
function toggleOverlayClickThrough() {
  if (!overlayVisible || !overlayWindow || overlayWindow.isDestroyed()) return;
  overlayClickThrough = !overlayClickThrough;
  overlayWindow.setIgnoreMouseEvents(overlayClickThrough, { forward: true });
  // Linux: a click-through overlay must never hold the game's focus; interactive again, it may.
  if (process.platform === 'linux') {
    if (overlayClickThrough) linuxOverlay.keepFromFocus(overlayWindow);
    else overlayWindow.setFocusable(true);
  }
}

// Linux (KDE under X11): puts the overlay back where AW asked after KWin re-places it on map.
let overlayPlacement = null;
function overlayPlacementKeeper() {
  if (!overlayPlacement) overlayPlacement = linuxOverlay.createPlacementKeeper({ log: (line) => debug.log(line) });
  return overlayPlacement;
}
function reconcileOverlayPlacement(bounds, reason) {
  if (process.platform === 'linux' && overlayWindow && !overlayWindow.isDestroyed()) overlayPlacementKeeper().reconcile(overlayWindow, bounds, reason);
}
// The keyboard shortcut gives the overlay the keys (to search or use its menus), then hands them back.
function toggleOverlayKeyboard() {
  if (!overlayVisible || !overlayWindow || overlayWindow.isDestroyed()) return;
  if (overlayWindow.isFocused()) {
    overlayWindow.blur();
    overlayWindow.webContents.send('overlay-keyboard', { focused: false });
    return;
  }
  overlayWindow.focus();
  overlayWindow.webContents.send('overlay-keyboard', { focused: true });
}

// Controller-driven overlay control: the Watchdog forwards { overlayControl: { action, payload } }
// over IPC when a controller drives the overlay (see handleMonitorMessage); reuses the keyboard ops.
let overlaySnapIndex = 0;
function moveOverlayRelative(dx, dy) {
  const x = Number(dx) || 0;
  const y = Number(dy) || 0;
  if (!x && !y) return;
  nudgeOverlay(x, y);
}
function cycleOverlaySnapPreset() {
  overlaySnapIndex = (overlaySnapIndex % 5) + 1;
  snapOverlay(overlaySnapIndex);
}
function scrollOverlayPage(direction) {
  if (!overlayVisible || !overlayWindow || overlayWindow.isDestroyed()) return;
  const sign = direction === 'up' ? -1 : 1;
  // The overlay content scrolls inside .scroll-container; nudge it by ~55% of the viewport per repeat.
  overlayWindow.webContents
    .executeJavaScript(
      `(() => { const el = document.querySelector('.scroll-container') || document.scrollingElement || document.body;` +
        ` if (el) el.scrollBy({ top: ${sign} * Math.round(window.innerHeight * 0.55), behavior: 'smooth' }); })();`,
      true
    )
    .catch(() => {});
}
function setOverlayControlMode(active) {
  // No overlayVisible check here on purpose: hideOverlayWindow() calls this to reset click-through
  // state during the hide transition itself, after overlayVisible has already been set false but
  // while the window is still valid - an overlayVisible guard would silently skip that reset.
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  // In control mode the overlay must receive stick/dpad-driven moves, so force it interactive
  // (not click-through). Leaving control mode restores the last click-through state.
  if (active) {
    overlayWindow.setIgnoreMouseEvents(false);
  } else {
    overlayWindow.setIgnoreMouseEvents(overlayClickThrough, { forward: true });
  }
}
function handleOverlayControl(action, payload = {}) {
  switch (String(action || '')) {
    case 'move-relative':
      moveOverlayRelative(payload.dx, payload.dy);
      return;
    case 'scroll-page':
      scrollOverlayPage(payload.direction);
      return;
    case 'nudge': {
      const step = 20;
      const map = { up: [0, -step], down: [0, step], left: [-step, 0], right: [step, 0] };
      const d = map[payload.direction];
      if (d) nudgeOverlay(d[0], d[1]);
      return;
    }
    case 'snap-cycle':
      cycleOverlaySnapPreset();
      return;
    case 'control-mode':
      setOverlayControlMode(payload.active === true);
      if (overlayVisible) overlayWindow.webContents.send('overlay-control-mode', { active: payload.active === true });
      return;
    // Held control mode: the d-pad walks the list and menus, A, X and B act on what it reached.
    case 'navigate':
    case 'activate':
    case 'context':
    case 'back':
      if (overlayVisible) overlayWindow.webContents.send('overlay-controller-navigation', { action, direction: payload.direction });
      return;
    case 'ui-mode-toggle':
      if (overlayVisible) {
        overlayWindow.webContents.send('overlay-controller-mode', { mode: 'ui' });
      }
      return;
    case 'pad-state':
      if (overlayVisible) overlayWindow.webContents.send('overlay-pad-state', payload);
      return;
    default:
      return;
  }
}
const OVERLAY_SHORTCUT_KEYS = ['Up', 'Down', 'Left', 'Right', '1', '2', '3', '4', '5'];
// The two shortcuts Settings lets the user choose, registered while the overlay is open.
let overlayChosenAccelerators = [];
function chosenOverlayAccelerators(value, fallback) {
  for (const candidate of [value, fallback]) {
    try {
      const accelerator = toAccelerator(candidate, { vkForChar: keyboardVkForChar() });
      return [accelerator, ...acceleratorAliases(accelerator)];
    } catch (err) {
      debug.log(`[overlay-shortcut] ${err.message || err}`);
    }
  }
  return [];
}
function registerOverlayShortcuts() {
  const reg = (accel, fn) => {
    try {
      globalShortcut.register(accel, fn);
    } catch (e) {
      debug.log('[overlay-shortcut] register failed ' + accel + ': ' + (e.message || e));
    }
  };
  const overlayOptions = (configJS && configJS.overlay) || {};
  const settingsDefaults = require('../settings.js');
  overlayChosenAccelerators = [];
  for (const [value, fallback, action] of [
    [overlayOptions.interactHotkey, settingsDefaults.DEFAULT_INTERACT_HOTKEY, toggleOverlayClickThrough],
    [overlayOptions.keyboardHotkey, settingsDefaults.DEFAULT_KEYBOARD_HOTKEY, toggleOverlayKeyboard],
  ]) {
    for (const accelerator of chosenOverlayAccelerators(value, fallback)) {
      if (overlayChosenAccelerators.includes(accelerator)) continue;
      overlayChosenAccelerators.push(accelerator);
      reg(accelerator, action);
    }
  }
  reg('CommandOrControl+Alt+Shift+Up', () => nudgeOverlay(0, -20));
  reg('CommandOrControl+Alt+Shift+Down', () => nudgeOverlay(0, 20));
  reg('CommandOrControl+Alt+Shift+Left', () => nudgeOverlay(-20, 0));
  reg('CommandOrControl+Alt+Shift+Right', () => nudgeOverlay(20, 0));
  reg('CommandOrControl+Alt+Shift+1', () => snapOverlay(1));
  reg('CommandOrControl+Alt+Shift+2', () => snapOverlay(2));
  reg('CommandOrControl+Alt+Shift+3', () => snapOverlay(3));
  reg('CommandOrControl+Alt+Shift+4', () => snapOverlay(4));
  reg('CommandOrControl+Alt+Shift+5', () => snapOverlay(5));
}
function unregisterOverlayShortcuts() {
  for (const accelerator of [...OVERLAY_SHORTCUT_KEYS.map((k) => 'CommandOrControl+Alt+Shift+' + k), ...overlayChosenAccelerators]) {
    try {
      globalShortcut.unregister(accelerator);
    } catch {}
  }
  overlayChosenAccelerators = [];
}

// Held here, not the Watchdog: Electron registers global shortcuts for free (the Watchdog would
// need a PowerShell host all session). Idempotent, no drop-and-add that could lose the shortcut.
let overlayHotkeyAccelerator = null;
let overlayHotkeyPressedAt = 0;
// RegisterHotKey was asked for MOD_NOREPEAT; Electron has no equivalent, so a held shortcut would
// toggle the overlay on every key repeat. Ignoring repeats inside one human keypress restores it.
const OVERLAY_HOTKEY_REPEAT_MS = 250;

let vkForCharOfLayout = null;
function keyboardVkForChar() {
  if (!vkForCharOfLayout) vkForCharOfLayout = require('../util/keyboardLayout.js').createVkForChar(path.join(watchdogDir(), 'node_modules', 'koffi'));
  return vkForCharOfLayout;
}

function registerOverlayHotkey(value) {
  let accelerator;
  try {
    accelerator = toAccelerator(value, { vkForChar: keyboardVkForChar() });
  } catch (err) {
    debug.log(`[hotkey] ${err.message || err}`);
    return;
  }
  if (accelerator === overlayHotkeyAccelerator && globalShortcut.isRegistered(accelerator)) return;
  unregisterOverlayHotkey();
  const onPress = () => {
    const now = Date.now();
    if (now - overlayHotkeyPressedAt < OVERLAY_HOTKEY_REPEAT_MS) return;
    overlayHotkeyPressedAt = now;
    notifyMonitorOverlayHotkey();
  };
  try {
    const ok = globalShortcut.register(accelerator, onPress);
    if (!ok) {
      debug.log(`[hotkey] ${accelerator} is already registered by another application`);
      return;
    }
    overlayHotkeyAccelerator = accelerator;
    debug.log(`[hotkey] Registered ${accelerator}`);
  } catch (err) {
    debug.log(`[hotkey] could not register ${accelerator}: ${err.message || err}`);
    return;
  }
  for (const alias of acceleratorAliases(accelerator)) {
    try {
      if (globalShortcut.register(alias, onPress)) overlayHotkeyAliases.push(alias);
    } catch (err) {
      debug.log(`[hotkey] could not register ${alias}: ${err.message || err}`);
    }
  }
}

// Settings asks whether a shortcut can work, when one is recorded and when the panel opens.
ipcMain.handle('probe-shortcut', (event, value) =>
  require('./shortcutProbe.js').probeShortcut(value, {
    globalShortcut,
    toAccelerator: (shortcut) => toAccelerator(shortcut, { vkForChar: keyboardVkForChar() }),
    canProbe: process.platform !== 'linux' || require('../util/linuxOverlayWindow.js').displayBackend() === 'x11',
    log: (line) => debug.log(line),
  })
);

// The NumLock-off twins of a numpad hotkey (util/hotkeyAccelerator.js acceleratorAliases).
let overlayHotkeyAliases = [];
function unregisterOverlayHotkey() {
  if (!overlayHotkeyAccelerator) return;
  for (const accelerator of [overlayHotkeyAccelerator, ...overlayHotkeyAliases]) {
    try {
      globalShortcut.unregister(accelerator);
    } catch {}
  }
  overlayHotkeyAccelerator = null;
  overlayHotkeyAliases = [];
}

// When the overlay hotkey is pressed with no game running, the Watchdog sends
// appid=0 + description=open. Resolve the game currently open in the app window
// (or the first library tile) so the overlay still has something to show.
async function resolveOverlayFallbackAppid() {
  if (!MainWin || MainWin.isDestroyed() || MainWin.webContents.isDestroyed()) return null;
  try {
    const id = await MainWin.webContents.executeJavaScript(
      `(() => {
        const open = document.querySelector('#achievement .wrapper > .header');
        const first = document.querySelector('#game-list .game-box[data-appid]');
        return (open && open.dataset.appid) || (first && first.dataset.appid) || '';
      })()`
    );
    return String(id || '').trim() || null;
  } catch (err) {
    debug.log(`[overlay] fallback appid lookup failed: ${err.message || err}`);
    return null;
  }
}

// The overlay is kept alive (hidden) between opens so toggling it is nearly instant.
// "Closing" therefore means hiding; the BrowserWindow itself is only destroyed on app quit,
// a crash, or an explicit recreate (e.g. the overlay HTML changed in dev).
function hideOverlayWindow(reason = 'close') {
  if (!overlayWindow || overlayWindow.isDestroyed()) return;
  const wasVisible = overlayVisible;
  overlayVisible = false;
  overlayAppid = null;
  overlayClickThrough = false;
  unregisterOverlayShortcuts();
  setOverlayControlMode(false);
  try {
    overlayWindow.webContents.send('overlay-visibility', false);
  } catch {}
  try {
    // Drop the loaded achievement DOM while hidden so the reused window stays light.
    overlayWindow.webContents.send('show-overlay', null);
  } catch {}
  try {
    overlayWindow.hide();
  } catch {}
  if (overlayWarmupTimer) clearTimeout(overlayWarmupTimer);
  overlayWarmupTimer = setTimeout(() => {
    overlayWarmupTimer = null;
    if (!overlayVisible && overlayWindow && !overlayWindow.isDestroyed()) {
      debug.log('[overlay] warm window released after idle');
      overlayWindow.destroy();
      scheduleIdleTrim('overlay-released');
    }
  }, OVERLAY_WARMUP_KEEP_MS);
  if (typeof overlayWarmupTimer.unref === 'function') overlayWarmupTimer.unref();
  if (wasVisible) notifyMonitorOverlayState(false);
  debug.log(`[overlay] hidden (${reason})`);
}

function sendOverlayPayloads(info) {
  if (!overlayWindow || overlayWindow.isDestroyed() || !overlayVisible) return;
  overlayWindow.webContents.send('overlay-language', overlayLanguagePayload());
  overlayWindow.webContents.send('overlay-theme', currentThemePayload());
  overlayWindow.webContents.send('overlay-controller-config', overlayControllerConfigPayload());
  // The overlay masks hidden descriptions exactly like the main window, so it needs the same option.
  const showHidden = !!(configJS && configJS.achievement && configJS.achievement.showHidden);
  overlayWindow.webContents.send('show-overlay', info.game ? { ...info.game, showHidden } : info.game);
}

function showOverlayAfterLoad(info) {
  if (!overlayWindow || overlayWindow.isDestroyed() || !overlayVisible) return;
  if (overlayWarmupTimer) {
    clearTimeout(overlayWarmupTimer);
    overlayWarmupTimer = null;
  }
  sendOverlayPayloads(info);
  try {
    overlayWindow.webContents.send('overlay-visibility', true);
  } catch {}
  if ((configJS && configJS.controller && configJS.controller.focusOverlay) === true) {
    overlayWindow.show();
    overlayWindow.focus();
  } else {
    overlayWindow.showInactive();
  }
  // A game that made itself topmost since the last open stays above a window shown again in place.
  if (process.platform === 'win32') overlayWindow.moveTop();
  registerOverlayShortcuts();
  notifyMonitorOverlayState(true);
  logOverlayShown();
}

// One line per open, then the same check a moment later: a game that takes the top back after the
// overlay was raised shows up as a change between the two.
const OVERLAY_RECHECK_MS = 2000;
let overlayZOrderProbe = null;
// The overlay window already shown once: a later show of the same window is a reuse.
let overlayShownWindow = null;
function overlayZOrderText(win) {
  if (process.platform !== 'win32') return '';
  if (!overlayZOrderProbe) overlayZOrderProbe = require('../util/overlayZOrder.js').createZOrderProbe({ koffiPath: path.join(watchdogDir(), 'node_modules', 'koffi') });
  const text = overlayZOrderProbe(win.getNativeWindowHandle());
  return text ? ` z: ${text}` : '';
}
function logOverlayShown() {
  const win = overlayWindow;
  const kind = overlayShownWindow === win ? 'reused' : 'new';
  overlayShownWindow = win;
  const describe = () => {
    const b = win.getBounds();
    return `visible=${win.isVisible()} focused=${win.isFocused()} bounds=${b.width}x${b.height}@${b.x},${b.y}${overlayZOrderText(win)}`;
  };
  debug.log(`[overlay] shown (${kind} window): ${describe()}`);
  const recheck = setTimeout(() => {
    if (win.isDestroyed() || win !== overlayWindow || !overlayVisible) return;
    debug.log(`[overlay] ${OVERLAY_RECHECK_MS / 1000}s after opening: ${describe()}`);
  }, OVERLAY_RECHECK_MS);
  if (typeof recheck.unref === 'function') recheck.unref();
}

// The overlay reads the same translated texts as the library (util/machineTranslation.js).
function dressWithTranslation(game) {
  const mt = require('../util/machineTranslation.js');
  const { provider, names } = mt.settingsOf(configJS);
  if (provider === 'off' || !game.achievement) return;
  mt.applyToList(game.achievement.list, mt.readRecord(userData, configJS.achievement.lang, game.appid).texts, { names });
}

async function createOverlayWindow(info) {
  try {
    if (!info.action) info.action = 'open';
    const isOpen = overlayVisible;
    const request = resolveOverlayRequest({ action: info.action, appid: info.appid, isOpen, openAppid: overlayAppid });

    if (request.action === 'ignore') return;
    if (request.action === 'close') {
      hideOverlayWindow('close');
      return;
    }
    if (request.action === 'refresh') {
      if (!overlayVisible) return;
      overlayWindow.webContents.send('refresh-achievements-table', String(info.appid));
      return;
    }
    if (request.action === 'reopen') {
      // The active game changed while the overlay was open: hide the old contents, then fall
      // through and swap in the new game's achievements without recreating the window.
      hideOverlayWindow('reopen');
    }
    if (request.action === 'fallback') {
      const fallback = await resolveOverlayFallbackAppid();
      if (!fallback) return;
      info.appid = fallback;
    }
    const { width } = require('electron').screen.getPrimaryDisplay().workAreaSize;

    // Avoid re-reading options.ini + re-initializing the achievements parser on every toggle.
    // Settings saves already call startEngines(), so a loaded configJS is fresh enough here.
    if (!configJS) await startEngines();
    await getCachedData(info);
    info.game = await getAchievements().getSavedAchievementsForOverlay(configJS, { appid: info.appid });
    if (info.game) dressWithTranslation(info.game);
    attachOverlayRarity(info.game);
    markOverlaySoloAside(info.game);
    if (info.game) info.game.rarityGrading = currentRarityGrading();
    attachOverlayLocalIcons(info.game);
    if (info.game) info.game.steps = achievementStepsStore().stepsForGame(info.game.appid);
    if (info.game) info.game.pins = achievementPinsStore().pinsForGame(String(info.game.appid));
    // Manual unlocks show here as in the main window, and the overlay's menu changes them on this copy.
    if (info.game) manualUnlockStore().loadAndApplyToGame(info.game, info.game.appid, info.game.source);
    overlayGame = info.game || null;

    // On X11 a window created unfocusable is override-redirect: the window manager cannot put a
    // focused full-screen game above it, so it shows over the game without taking the focus. The
    // window manager cannot focus it either, so "focus overlay" keeps a managed window. The kind is
    // fixed when the window is made: a changed option needs a new window.
    const managedOverlay = process.platform !== 'linux' || configJS?.controller?.focusOverlay === true;
    if (overlayWindow && !overlayWindow.isDestroyed() && overlayWindow.managed !== managedOverlay) {
      overlayWindow.destroy();
      overlayWindow = null;
    }

    // Fast path: the window already exists (hidden) from a previous open. Swap the data and show.
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayVisible = true;
      overlayAppid = String(info.appid);
      overlayClickThrough = false;
      const savedInGame = savedInGameOverlayBounds();
      if (savedInGame) {
        overlayWindow.setBounds(savedInGame);
        reconcileOverlayPlacement(savedInGame, 'saved bounds');
      }
      showOverlayAfterLoad(info);
      return;
    }

    overlayAppid = String(info.appid);
    overlayWindow = new BrowserWindow({
      title: t('achievements-overlay-title', 'Achievements Overlay', 'Overlay de succès'),
      width: 450,
      height: 800,
      x: width - 470,
      y: 20,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: true,
      minWidth: 260,
      minHeight: 200,
      focusable: managedOverlay,
      hasShadow: false,
      fullscreenable: false,
      // Shown by showOverlayAfterLoad like a reused window. Shown here, a new window was activated
      // over the game, took its foreground and keyboard, then handed the foreground on with blur().
      show: false,
      webPreferences: {
        preload: path.join(__dirname, '../overlayPreload.js'),
        additionalArguments: [`--isDev=${app.isDev ? 'true' : 'false'}`, `--userDataPath=${userData}`],
        contextIsolation: true,
        nodeIntegration: false,
        devTools: manifest.config.debug || false,
        backgroundThrottling: false,
      },
    });

    if (manifest.config.debug) {
      if (openDevTools) overlayWindow.webContents.openDevTools({ mode: 'undocked' });
      overlayWindow.isDev = true;
      console.info((({ node, electron, chrome }) => ({ node, electron, chrome }))(process.versions));
      // electron-context-menu is ESM-only in v4+, must use dynamic import (same as the MainWin path).
      import('electron-context-menu').then((mod) => {
        const contextMenuFn = mod.default || mod;
        if (typeof contextMenuFn === 'function') {
          contextMenuFn({
            append: (defaultActions, params) => [
              { role: 'reload', visible: Boolean(params) },
            ],
          });
        }
      }).catch((err) => {
        debug.log(`[window] electron-context-menu init failed: ${err.message || err}`);
      });
    }

    if (process.platform === 'linux') {
      const requested = overlayWindow.getBounds();
      overlayPlacementKeeper().attach(overlayWindow, requested);
      linuxWindowDiagnostics().track(overlayWindow, { kind: 'overlay', requested, interactive: () => !overlayClickThrough });
    }

    overlayWindow.webContents.userAgent = manifest.config['user-agent'];
    overlayWindow.managed = managedOverlay;
    gamescope().showAboveGame(overlayWindow);

    overlayWindow.setAlwaysOnTop(true, 'screen-saver');
    overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    overlayWindow.setFullScreenable(false);
    overlayWindow.setFocusable(true);
    // No default menu: its Ctrl+W and Ctrl+R would close or reload an overlay that has the keyboard.
    overlayWindow.removeMenu();

    // Restore the user's last overlay position/size (from drag, nudge or snap), if any.
    const savedInGame = savedInGameOverlayBounds();
    if (savedInGame) {
      overlayWindow.setBounds(savedInGame);
      reconcileOverlayPlacement(savedInGame, 'saved bounds');
    }
    overlayClickThrough = false; // each open starts interactive (drag/scroll), not click-through

    // Load the bundled overlay (same policy as the main window): a userData copy can be stale and
    // would drift from the app's own view/overlay.html + util/overlayUi.js.
    overlayVisible = true;
    overlayWindow.loadFile(path.join(__dirname, '../view/overlay.html'));
    overlayWindow.webContents.on('dom-ready', () => insertSegoeFallback(overlayWindow.webContents, { log: (line) => debug.log(line) }));
    overlayWindow.webContents.on('did-finish-load', () => {
      showOverlayAfterLoad(info);
    });

    // Persist position/size after a drag (app-region move fires 'moved') or an edge/corner resize.
    overlayWindow.on('moved', persistInGameBounds);
    overlayWindow.on('resize', persistInGameBounds);

    const createdWindow = overlayWindow;
    // The app only ever hides or destroy()s the overlay, and destroy() emits no 'close': this is
    // Windows or the user closing it (Alt+F4), which the logs could not tell apart before.
    overlayWindow.on('close', () => {
      if (!app.isQuiting) debug.log('[overlay] window closed from outside the app (Alt+F4 or another program)');
    });
    overlayWindow.on('closed', () => {
      if (overlayWindow !== createdWindow) return; // replaced by a window of the other kind
      overlayWindow = null;
      overlayVisible = false;
      if (overlayWarmupTimer) {
        clearTimeout(overlayWarmupTimer);
        overlayWarmupTimer = null;
      }
      overlayAppid = null;
      overlayClickThrough = false;
      unregisterOverlayShortcuts();
      // Only a real destroy lands here now (app quit / crash / dev reload); normal toggles hide.
      notifyMonitorOverlayState(false);
    });

  } catch (e) {
    debug.log(`Error creating overlay window, ${e}`);
    if (shouldQuitApp()) app.quit();
  }
}

// The user asked AW to stop. A SIGTERM at logout reaches before-quit without passing here.
function markUserQuit() {
  app.isQuiting = true;
  if (process.platform === 'linux') require('../util/linuxAutostart.js').stopWaitingUnit();
}

function shouldQuitApp() {
  // Resident tray daemon: the app stays alive in the tray with no window. Closing the main window
  // (or finishing notifications/overlay) must NEVER quit the process - only the tray "Quit" item
  // does (it sets app.isQuiting then calls app.quit()).
  return false;
}

function parseArgs(args) {
  let windowType = args['wintype'] || 'main'; // overlay (in-game) or main; notifications are Windows system notifications
  let appid = args['appid']; // appid
  let source = args['source'] || 'steam'; // source: steam, epic, gog, luma
  let description = args['description']; // text
  // What was ASKED for, not what will happen: an overlay request carries an action (open/close/
  // refresh) and createOverlayWindow may well decide to do nothing with it.
  debug.log(`${windowType} window request` + (description ? ` (${description})` : ''));
  switch (windowType) {
    case 'overlay':
      createOverlayWindow({ appid, source, action: description });
      break;
    case 'notification':
      // Styled overlay notification, forwarded over IPC (handleMonitorMessage) and rendered as a
      // BrowserWindow inside this resident daemon; no transient process, no self-quit safety net needed.
      enqueueNotificationFromArgs(args);
      break;
    case 'main':
    default:
      // Resident tray daemon: open the UI window on demand (a login-item/`--hidden` start stays tray-only).
      // Startup-only init runs once in 'ready', not here, so reopening never repeats it.
      if (!args.hidden) createMainWindow();
      break;
  }
}

// A toast click activates the app through the registered URI scheme, so the game arrives as a raw
// argv entry ("achievement-watcher://game/480/ACH_WIN") rather than as flags. The identifiers are
// path segments because the URI is embedded verbatim in the toast XML, where a query string's "&"
// would make the notification malformed (see buildActivation in watchdog/notification/transport).
function parseToastActivation(argv) {
  for (const raw of Array.isArray(argv) ? argv : []) {
    const value = String(raw || '');
    if (!value.toLowerCase().startsWith(`${TOAST_PROTOCOL}://game/`)) continue;
    try {
      const url = new URL(value);
      const [appid, achievement] = url.pathname.replace(/^\/+/, '').split('/').map((s) => decodeURIComponent(s || ''));
      if (appid) return { appid, achievement: achievement || '' };
    } catch {
      /* malformed URI - ignore it rather than crash the launch path */
    }
  }
  return null;
}

// Whether the app was already running (second-instance) or cold-started from the notification, wait
// for the main window and ask the renderer to open the game page.
function openGameFromLaunchArgs(args) {
  if (!args || !args.appid) return;
  const tryOpen = (attempt = 0) => {
    if (MainWin && !MainWin.isDestroyed()) {
      const openGame = () => {
        MainWin.webContents.send('open-game', { appid: String(args.appid), achievement: String(args.achievement || '') });
      };
      if (MainWin.webContents.isLoading()) MainWin.webContents.once('did-finish-load', openGame);
      else setTimeout(openGame, 300);
      return;
    }
    if (attempt < 20) setTimeout(() => tryOpen(attempt + 1), 250); // window is still being created
  };
  tryOpen();
}

// "Import in AW Next" on the steps gallery page: the link names a published set, never an address.
const { parseStepsLink } = require(path.join(__dirname, '../util/stepsLink.js'));

// Same wait as a toast click: the window may still be opening, or only just loading its page.
function importStepsFromLink(link) {
  if (!link) return;
  const tryOpen = (attempt = 0) => {
    if (MainWin && !MainWin.isDestroyed()) {
      const send = () => MainWin.webContents.send('steps-gallery:import-link', { slug: link.slug, achievement: link.achievement });
      if (MainWin.webContents.isLoading()) MainWin.webContents.once('did-finish-load', send);
      else setTimeout(send, 300);
      return;
    }
    if (attempt < 20) setTimeout(() => tryOpen(attempt + 1), 250);
  };
  tryOpen();
}

// Overlay notification (optional transport): spawns a frameless click-through window rendering a
// preset via window.api. Resolves presets from the bundled library, falling back to the default.
const { DEFAULT_PRESET, PREVIEW_PRESET_NAME, isPlaytimePreset, playtimePresetFor, presetPriority, resolveAvailablePresetName, sourcePlatform } = require(path.join(__dirname, '../util/notificationPreset.js'));
const gamePreset = require(path.join(__dirname, '../util/gamePreset.js'));
const notificationPlacement = require(path.join(__dirname, '../util/notificationPlacement.js'));
const notificationDisplay = require(path.join(__dirname, '../util/notificationDisplay.js'));
gamePreset.setUserDataPath(userData);
const { pointsForPopup } = require(path.join(__dirname, '../util/profileLevel.js'));
const profileLevel = require('./profileLevelStore.js').createProfileLevelStore({ userData, log: (line) => debug.log(line) });
ipcMain.on('profile-level:points', (event, points) => profileLevel.set(points));

ipcMain.handle('game-preset:get', (event, appid) => gamePreset.getSettings(appid));
ipcMain.handle('game-preset:set', (event, request = {}) => {
  const requested = request.settings && typeof request.settings === 'object' ? request.settings : request;
  const settings = { ...requested };
  // A select change made while the draggable witness is open may arrive before its latest move
  // event reaches the renderer. Preserve the main-process anchor in that narrow race; switching to
  // any non-custom position still removes it normally.
  if (String(settings.position || '') === 'custom' && !gamePreset.normalizeCustomPosition(settings.customPosition)) {
    const current = gamePreset.getSettings(request.appid);
    if (current.position === 'custom' && current.customPosition) settings.customPosition = current.customPosition;
  }
  const ok = gamePreset.setSettings(request.appid, settings);
  const saved = ok ? gamePreset.getSettings(request.appid) : {};
  return { ok, settings: saved, preset: saved.preset || '' };
});
ipcMain.handle('game-preset:notifications', (event, request = {}) => ({
  ok: gamePreset.setNotificationsEnabled(request.appid, request.enabled !== false),
}));

/* Preset folders change only when the designer/importer changes them or a settings panel asks for
   a fresh list; index them once between events so resolving a live unlock costs map lookups only. */
let notificationPresetFolders = null;
// A layered preset (util/presetLayer.js) has no page of its own: its name resolves to the bundled
// preset it sits on, and this map holds what to put over that page when it is shown.
const notificationPresetLayers = new Map();

const readPresetLayer = (name) => presetLayer.readLayerFolder(usersPresetsDir(), bundledPresetRoots()[0], name);
const layerBaseFolder = (name) => presetLayer.layerBaseFolder(usersPresetsDir(), bundledPresetRoots()[0], name);

function refreshNotificationPresetFolders() {
  const folders = new Map();
  const roots = [usersPresetsDir(), ...bundledPresetRoots(), path.join(__dirname, '../presets')];
  for (const root of roots) {
    try {
      for (const name of fs.readdirSync(root)) {
        if (folders.has(name)) continue;
        const folder = path.join(root, name);
        if (!fs.existsSync(path.join(folder, 'index.html'))) continue;
        folders.set(name, folder);
        // An imported SAN theme is regenerated from its own data when this build's engine is newer.
        if (root === usersPresetsDir()) {
          try {
            if (sanEngine.refreshPreset(folder)) debug.log(`[san-preset] ${name} rebuilt for engine ${sanEngine.ENGINE_VERSION}`);
          } catch (err) {
            debug.log(`[san-preset] ${name} could not be rebuilt: ${err.message || err}`);
          }
          // A preset made by an older build, a gallery one included, gets this build's preset engine.
          try {
            const page = path.join(folder, 'index.html');
            const upgraded = customPreset.upgradeEngineHtml(fs.readFileSync(page, 'utf8'));
            if (upgraded) {
              writeFileAtomicSync(page, upgraded);
              debug.log(`[custom-preset] ${name} given the current preset engine`);
            }
          } catch (err) {
            debug.log(`[custom-preset] ${name} engine not upgraded: ${err.message || err}`);
          }
        }
      }
    } catch {}
  }
  notificationPresetLayers.clear();
  try {
    for (const name of fs.readdirSync(usersPresetsDir())) {
      if (folders.has(name) || !fs.existsSync(path.join(usersPresetsDir(), name, presetLayer.LAYER_FILE))) continue;
      try {
        const found = readPresetLayer(name);
        if (!found) continue;
        folders.set(name, found.baseFolder);
        notificationPresetLayers.set(name, found.layer);
      } catch (err) {
        debug.log(`[custom-preset] layer ${name} unreadable: ${err.message || err}`);
      }
    }
  } catch {}
  notificationPresetFolders = folders;
  return folders;
}

function invalidateNotificationPresetFolders() {
  notificationPresetFolders = null;
}

function findNotificationPresetFolder(name) {
  const folders = notificationPresetFolders || refreshNotificationPresetFolders();
  return folders.get(String(name || '')) || null;
}

function resolveNotificationPreset(names) {
  const name = resolveAvailablePresetName(names, (candidate) => Boolean(findNotificationPresetFolder(candidate)));
  return { name, folder: findNotificationPresetFolder(name) };
}

// Read the preset's window size from its <meta width="" height=""> tag (reference convention).
// A layer's added items can reach past the bundled card, which grows the box.
function getPresetDimensions(presetFolder, layer = null) {
  try {
    const content = fs.readFileSync(path.join(presetFolder, 'index.html'), 'utf8');
    const m = content.match(/<meta\s+width\s*=\s*"(\d+)"\s+height\s*=\s*"(\d+)"\s*\/?>/i);
    if (m) {
      const box = { width: parseInt(m[1], 10), height: parseInt(m[2], 10) };
      return layer ? presetLayer.layerBoxSize(layer, box) : box;
    }
  } catch (err) {
    debug.log('[overlay-notif] preset dimensions read failed: ' + (err.message || err));
  }
  return { width: 400, height: 200 };
}

function notificationPlacementArea(customAnchor = null) {
  const electronScreen = require('electron').screen;
  try {
    // A custom popup belongs to the display where the user placed it, regardless of where the cursor
    // happens to be when a later achievement unlocks.
    if (customAnchor && Number.isFinite(Number(customAnchor.x)) && Number.isFinite(Number(customAnchor.y))) {
      const savedDisplay = electronScreen.getDisplayNearestPoint({
        x: Math.round(Number(customAnchor.x)),
        y: Math.round(Number(customAnchor.y)),
      });
      // Electron reports these bounds in DIP, so this stays exact on scaled/HiDPI displays.
      if (savedDisplay && savedDisplay.bounds) return savedDisplay.bounds;
    }
    // The cursor is normally over the game that triggered the unlock, so this keeps the popup on
    // that monitor instead of unexpectedly putting it on the primary display.
    const display = electronScreen.getDisplayNearestPoint(electronScreen.getCursorScreenPoint());
    // Full display bounds, not workArea: "bottom" must mean the bottom of the screen, not just above
    // the taskbar. These windows are alwaysOnTop at 'screen-saver' level, so they draw over it anyway.
    if (display && display.bounds) return display.bounds;
  } catch {}
  const primary = electronScreen.getPrimaryDisplay();
  return primary.bounds || primary.workArea;
}

// The game's display (`--gameDisplayAt`, sent with several displays): the popup shows where the game
// is, and a custom position keeps its place relative to the screen when the game is on another one.
function notificationAreaOnGameDisplay(gameDisplayAt, customAnchor) {
  const point = notificationDisplay.parsePoint(gameDisplayAt);
  if (!point) return null;
  try {
    const electronScreen = require('electron').screen;
    // The Watchdog reads physical pixels; windows are placed in DIP.
    const game = electronScreen.getDisplayNearestPoint(electronScreen.screenToDipPoint(point));
    if (!customAnchor) return { workArea: game.bounds, customAnchor };
    const own = electronScreen.getDisplayNearestPoint({ x: Math.round(customAnchor.x), y: Math.round(customAnchor.y) });
    const anchor = own.id === game.id ? customAnchor : notificationDisplay.moveAnchor(customAnchor, own.bounds, game.bounds);
    return { workArea: game.bounds, customAnchor: anchor };
  } catch (err) {
    debug.log('[overlay-notif] could not read the game display: ' + (err.message || err));
    return null;
  }
}

function notificationDisplayScale(area) {
  try {
    return require('electron').screen.getDisplayMatching(area).scaleFactor || 1;
  } catch {
    return 1;
  }
}

// Place the window inside the target display's usable area. The shared helper clamps both edges,
// including a manually repositioned popup, instead of only protecting the left/top edges.
function computeNotificationBounds(position, width, height, workArea, customAnchor = null) {
  return notificationBounds.placeNotification({
    position,
    width,
    height,
    workArea: workArea || notificationPlacementArea(),
    custom: position === 'custom' ? customAnchor || readOverlayBounds().notif : null,
    // An edge anchor means the edge itself: a preset's window is its <meta> box, already padded with
    // transparent glow/shadow room, so any extra inset here reads as the popup not touching the side
    // it was anchored to.
    margin: 0,
  });
}

// Localized strings used by the notification preset windows (fallback titles/descriptions).
// Reads the active locale JSON directly (the renderer loader is not available in the main
// process); every bundled locale contains the same `watchdog` keys, so a missing per-language
// file degrades to English exactly like the rest of the app.
function loadNotificationStrings() {
  try {
    const lang = String((configJS && configJS.achievement && configJS.achievement.lang) || 'english');
    const langDir = path.join(__dirname, '../locale/lang');
    let data = JSON.parse(fs.readFileSync(path.join(langDir, 'english.json'), 'utf8'));
    if (lang !== 'english') {
      try {
        data = JSON.parse(fs.readFileSync(path.join(langDir, `${lang}.json`), 'utf8'));
      } catch (err) {
        debug.log(`[overlay-notif] locale load failed (${lang}), using English: ${err.message || err}`);
      }
    }
    return (data && data.watchdog) || {};
  } catch (err) {
    debug.log(`[overlay-notif] notification strings unavailable: ${err.message || err}`);
    return {};
  }
}

// Localized grade names (dialogs.trophy-*), read once per language.
let trophyLabelCache = null;
function loadTrophyLabels() {
  const lang = String((configJS && configJS.achievement && configJS.achievement.lang) || 'english');
  if (trophyLabelCache && trophyLabelCache.lang === lang) return trophyLabelCache.labels;
  const labels = {};
  try {
    const langDir = path.join(__dirname, '../locale/lang');
    const english = JSON.parse(fs.readFileSync(path.join(langDir, 'english.json'), 'utf8'));
    let dialogs = english.dialogs || {};
    if (lang !== 'english') dialogs = { ...dialogs, ...JSON.parse(fs.readFileSync(path.join(langDir, `${lang}.json`), 'utf8')).dialogs };
    for (const grade of ['platinum', 'gold', 'silver', 'bronze']) labels[grade] = dialogs[`trophy-${grade}`] || grade;
    labels.diamond = dialogs['rank-diamond'] || 'diamond';
  } catch (err) {
    debug.log(`[overlay-notif] trophy labels unavailable: ${err.message || err}`);
  }
  trophyLabelCache = { lang, labels };
  return labels;
}

function rankLabel(rank) {
  return rank ? `${loadTrophyLabels()[rank.tier] || rank.tier} ${rank.division}` : '';
}

// What a preset needs to paint the tier of one popup: the class name, the mode and the grade's name.
function describeNotificationTier(data) {
  const grading = currentRarityGrading();
  const grade = rarityTiers.trophyGrade(data.trophyGrade);
  const tier = rarityTiers.notificationTier({
    // The full rate: `rarityPercent` is only sent up to the rare cut-off, which left trophy mode
    // unable to grade anything above it (no silver at all with its default bounds).
    percent: data.unlockRate != null ? data.unlockRate : data.rarityPercent,
    type: data.notificationType,
    mode: grading.mode,
    thresholds: grading.thresholds,
    grade,
  });
  // A real trophy names its grade whatever the rarity mode: it is what the game calls it.
  const label = tier && (grade || grading.mode === rarityTiers.MODE_TROPHY) ? loadTrophyLabels()[tier] || '' : '';
  return { tier, mode: grading.mode, label };
}

/*
  Notification presets are third-party HTML: a `.awpreset` from the community gallery is installed
  by presetPackage.js, which validates paths, sizes and extensions but never the markup, and an
  inline <script> is part of what a preset IS. The window is contextIsolation'd with no Node, so the
  script cannot touch the machine - but it could still `fetch()` any host and post the game name,
  the achievement, the timestamps and the viewer's IP somewhere.

  Presets legitimately paint artwork straight off the store CDNs (Steam achievement icons and header
  images arrive as https URLs from the Watchdog), so a blanket block would break them. This is the
  narrow version: from a preset window, an http(s) request is allowed only when it is an image from
  a store CDN. XHR/fetch/websocket/script/stylesheet, and images from anywhere else, are cancelled.

  It filters by webContents id on the DEFAULT session rather than giving these windows a session of
  their own: a BrowserWindow on a non-default session cannot load a file:// page (loadFile answers
  ERR_FAILED), and every preset is a file on disk. Requests from any other window are waved through
  untouched, so nothing else in the app changes.
*/
const NOTIFICATION_IMAGE_HOSTS =
  /(?:^|\.)(?:steamstatic\.com|steampowered\.com|steamcommunity\.com|akamaihd\.net|steamgriddb\.com|gog\.com|gog-statics\.com|epicgames\.com|unrealengine\.com|s-microsoft\.com|xboxlive\.com|ubi\.com|ubisoft\.com)$/i;
const presetWebContentsIds = new Set();

function presetRequestAllowed(details) {
  let url;
  try {
    url = new URL(details.url);
  } catch {
    return true; // not something this can reason about; the other guards still apply
  }
  // file:, data: and blob: are how a preset loads its own files - nothing about that changes here.
  if (url.protocol !== 'http:' && url.protocol !== 'https:' && url.protocol !== 'ws:' && url.protocol !== 'wss:') return true;
  return url.protocol === 'https:' && details.resourceType === 'image' && NOTIFICATION_IMAGE_HOSTS.test(url.hostname);
}

function watchPresetWindow(win) {
  const id = win.webContents.id;
  presetWebContentsIds.add(id);
  // WebRTC never passes through webRequest: without a proxy this policy leaves it no route out.
  win.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  win.on('closed', () => presetWebContentsIds.delete(id));
}

// What every preset page gets before its payload: the request filter, the Segoe fallback and, for a
// layered preset, its CSS and logo. Shared by live popups and the insets measurement. Resolves once
// all of it is in: the payload waits for it, since the page fills the added texts' {game}, {title}...
// and restarts their pictures only when the payload lands, and a script queued at dom-ready can
// still run after did-finish-load.
function dressPresetWindow(win, layer) {
  watchPresetWindow(win);
  win.webContents.once('dom-ready', () => {
    if (!win.isDestroyed()) insertSegoeFallback(win.webContents, { log: (line) => debug.log(line) });
  });
  if (!layer) return Promise.resolve();
  return new Promise((resolve) => {
    win.webContents.once('dom-ready', () => {
      if (win.isDestroyed()) return resolve();
      const logged = (what) => (err) => debug.log(`[overlay-notif] layer ${what} failed: ${err.message || err}`);
      const work = [];
      const css = presetLayer.buildLayerCss(layer, { assetUrl: (name) => presetLayer.layerAssetFileUrl(layer.dir, name), markPseudo: layer.markPseudo, textVar: layer.textVar });
      if (css) work.push(win.webContents.insertCSS(css).catch(logged('css')));
      if (presetLayer.layerHasLogo(layer)) work.push(win.webContents.executeJavaScript(presetLayer.LAYER_LOGO_SCRIPT).catch(logged('logo')));
      const canvasScript = presetLayer.layerCanvasScript(layer);
      if (canvasScript) work.push(win.webContents.executeJavaScript(canvasScript).catch(logged('items')));
      Promise.all(work).then(() => resolve());
    });
  });
}

const presetInsets = require('./presetInsets.js').createPresetInsets({
  cacheFile: path.join(userData, 'cfg', 'presetInsets.json'),
  preloadPath: path.join(__dirname, '../notificationPreload.js'),
  imagePath: path.join(__dirname, '../resources/img/avatar.png'),
  dimensions: getPresetDimensions,
  prepare: dressPresetWindow,
  log: (line) => debug.log(line),
  pictures: require('../util/pictureCache.js').createPictureCache({ dir: path.join(userData, 'cache', 'presetPictures') }),
});

// Where an edge-anchored popup goes for a given distance from the edge, snapped to whole pixels.
function edgePlacedPoint({ placed, position, room, scale, scaleFactor }, userGap) {
  const { dx, dy } = notificationInsets.edgeShift(position, room, scale, userGap);
  if (!room && !userGap) return { x: placed.x, y: placed.y, dx, dy };
  return {
    x: notificationInsets.snapToDevicePixel(placed.x + dx, scaleFactor),
    y: notificationInsets.snapToDevicePixel(placed.y + dy, scaleFactor),
    dx,
    dy,
  };
}

// Popups on screen that sit against an edge, with what placed them.
const edgePlacedNotifications = new Map();

// The Settings slider: moves every popup on screen to the new distance, and says how many it moved.
ipcMain.handle('preview-notification-edge-gap', (event, gap) => {
  const userGap = notificationPlacement.normalizeEdgeGap(gap);
  let moved = 0;
  for (const [win, edgePlacement] of edgePlacedNotifications) {
    if (win.isDestroyed()) {
      edgePlacedNotifications.delete(win);
      continue;
    }
    const { x, y } = edgePlacedPoint(edgePlacement, userGap);
    // setBounds, not setPosition: Windows widens a transparent window moved past a screen edge.
    win.setBounds({ x, y, width: edgePlacement.placed.width, height: edgePlacement.placed.height }, false);
    moved++;
  }
  return moved;
});

// Reposition witnesses on screen. Centring one moves it, and its move handler saves the position.
const repositionWitnesses = new Set();

ipcMain.handle('center-notification-reposition', (event, axis) => {
  if (axis !== 'x' && axis !== 'y') return 0;
  let centered = 0;
  for (const win of repositionWitnesses) {
    if (win.isDestroyed()) {
      repositionWitnesses.delete(win);
      continue;
    }
    const bounds = win.getBounds();
    const { workArea } = require('electron').screen.getDisplayMatching(bounds);
    const { x, y } = notificationBounds.centerOnAxis(bounds, workArea, axis);
    win.setBounds({ ...bounds, x, y }, false);
    centered++;
  }
  return centered;
});

/*
  Measures the configured preset at its configured positions in the background, so the first popup
  after a change is already placed like every later one instead of keeping its transparent room.
*/
function warmPresetInsets(overlayConfig) {
  const ov = overlayConfig || {};
  const resolved = resolveNotificationPreset([String(ov.notificationPreset || DEFAULT_PRESET), DEFAULT_PRESET]);
  if (!resolved.folder) return;
  const own = notificationPlacement.presetPlacementOf(ov.notificationPresetPlacement, resolved.name);
  warmPresetAt(resolved, [ov.notificationPosition || 'center-bottom', ov.notificationProgressPosition, own && own.position]);
  // The presets picked for the playtime popups, where they go: their own placement, else the general one.
  for (const picked of new Set([playtimePresetFor(ov, 'launch'), playtimePresetFor(ov, 'end')])) {
    if (!picked) continue;
    const playtime = resolveNotificationPreset([picked]);
    if (!playtime.folder || playtime.folder === resolved.folder) continue;
    const playtimeOwn = notificationPlacement.presetPlacementOf(ov.notificationPresetPlacement, playtime.name);
    warmPresetAt(playtime, [(playtimeOwn && playtimeOwn.position) || ov.notificationPosition || 'center-bottom']);
  }
}

function warmPresetAt(resolved, wanted) {
  const layer = notificationPresetLayers.get(resolved.name) || null;
  for (const position of new Set(wanted.filter(Boolean))) {
    if (position === 'custom' || presetInsets.get(resolved.folder, layer, position)) continue;
    presetInsets.measureLater(resolved.folder, layer, position);
  }
}

// A preset whose card follows its text is rendered with this popup's own text before it is placed;
// every other popup goes straight through.
function withTextInsets(data) {
  const position = data.position || 'center-bottom';
  if (data.reposition === true || position === 'custom') return Promise.resolve(data);
  const resolved = resolveNotificationPreset([String(data.preset || DEFAULT_PRESET), DEFAULT_PRESET]);
  const layer = notificationPresetLayers.get(resolved.name) || null;
  const profile = resolved.folder ? presetInsets.get(resolved.folder, layer, position) : null;
  if (!profile || !profile.variable) return Promise.resolve(data);
  return presetInsets
    .measureText(resolved.folder, layer, notificationPagePayload(data), profile)
    .then((textInsets) => ({ ...data, textInsets }));
}

// The designer's picture of a preset it cannot rebuild from its controls (an imported SAN theme or
// .awpreset), rendered offscreen with the designer's sample text and artwork.
ipcMain.handle('preset-snapshot', async (event, { preset, payload, cached = false, ahead = false, standIn = false } = {}) => {
  const resolved = resolveNotificationPreset([String(preset || '')]);
  if (!resolved.folder || resolved.name !== String(preset || '')) return null;
  const layer = notificationPresetLayers.get(resolved.name) || null;
  const options = { cached: cached === true, ahead: ahead === true, standIn: standIn === true };
  return presetInsets.snapshot(resolved.folder, layer, notificationPagePayload(payload || {}), options);
});

// The same payload for the designer's live pages, so a preview is worded and graded as the popup is.
ipcMain.handle('preset-page-payload', async (event, payload = {}) => notificationPagePayload(payload && typeof payload === 'object' ? payload : {}));

// What the preset page receives with 'show-notification', also used to measure a preset whose card
// follows its text.
// Pause and enlarge (Settings > Notification), built on first use.
let notificationExpanderInstance = null;
function notificationExpander() {
  if (notificationExpanderInstance) return notificationExpanderInstance;
  const settingsDefaults = require('../settings.js');
  const expand = require('./notificationExpand.js');
  const overlayOptions = () => (configJS && configJS.overlay) || {};
  const controller = () => (configJS && configJS.controller) || {};
  const lang = () => String((configJS && configJS.achievement && configJS.achievement.lang) || 'english');
  notificationExpanderInstance = expand.createNotificationExpander({
    globalShortcut,
    screen: require('electron').screen,
    toAccelerator: (value) => toAccelerator(value, { vkForChar: keyboardVkForChar() }),
    acceleratorAliases,
    enabled: () => overlayOptions().notificationExpand === true,
    hotkey: () => overlayOptions().notificationExpandHotkey || settingsDefaults.DEFAULT_EXPAND_HOTKEY,
    options: () => require('../util/notificationExpandOptions.js').readExpandOptions(overlayOptions()),
    // The combo works only with controller support on, so the card names it only then.
    padChips: () => (controller().enabled === true ? expand.padChips(controller().notificationExpandBinding, controller().layout, lang()) : []),
    strings: () => {
      const s = loadNotificationStrings();
      return { hint: s.expandHint, progress: s.expandGameProgress, rarity: s.expandRarity, or: s.expandOr };
    },
    reducedMotion: () => {
      try {
        const settings = require('electron').systemPreferences.getAnimationSettings();
        return Boolean(settings && settings.prefersReducedMotion);
      } catch {
        return false;
      }
    },
    log: (line) => debug.log(line),
  });
  return notificationExpanderInstance;
}

function notificationPagePayload(data) {
  // Localized fallback labels for presets that render a placeholder when the payload has no
  // display name/description (e.g. the defensive `'Achievement Unlocked'` text in the themes).
  const notifStrings = loadNotificationStrings();
  const notificationTier = describeNotificationTier(data);
  return {
    displayName: data.displayName != null ? data.displayName : notifStrings.achievementUnlocked || 'Achievement Unlocked',
    description: data.description != null ? data.description : '',
    // The game the unlock came from. `displayName` carries the ACHIEVEMENT title, so without this
    // a popup could never say where it happened; presets that do not ask for it simply ignore it.
    gameName: data.gameName != null ? String(data.gameName) : '',
    rarityPercent: data.rarityPercent,
    // The unlock rate even above the rare cut-off, and the schema's hidden flag (imported SAN themes).
    unlockRate: data.unlockRate != null ? data.unlockRate : data.rarityPercent,
    hidden: data.hidden === true,
    // The designer's picture of an imported SAN card leaves out the items it draws over it itself.
    bare: data.bare === true,
    // The tier the preset paints ('gold' | 'silver' | 'bronze' | 'platinum' | ''), decided here so a
    // preset never carries cut-offs of its own; `rarityGrade` is its localized name.
    rarityTier: notificationTier.tier,
    rarityMode: notificationTier.mode,
    rarityGrade: notificationTier.label,
    // The player's level and rank, this unlock counted, and the points it brought; empty when there is none.
    level: data.level ?? profileLevel.level(),
    rank: rankLabel(data.rank ?? profileLevel.rank()),
    xp: profileLevel.level() === null ? '' : pointsForPopup(data),
    notificationType: data.notificationType || '',
    // Reference-project presets key on these: `isPlatinum` (Xbox Series Platinum diamond) and
    // `headerPath` (Game Cover background). Keep them as aliases of our own fields.
    // A platinum trophy is painted like a completion: it is the PlayStation's own 100%.
    isPlatinum: String(data.notificationType || '').toLowerCase() === 'platinum' || notificationTier.tier === 'platinum',
    // The game's own platinum (name, description, icon), not a plain 100%: a platinum-grade trophy
    // is one even when the platinum popup is turned off and it comes as an ordinary unlock.
    realPlatinum: data.realPlatinum === true || rarityTiers.trophyGrade(data.trophyGrade) === 'platinum',
    iconPath: data.iconPath || data.icon || '',
    gameIconPath: data.gameIconPath || data.gameIcon || '',
    imagePath: data.imagePath || data.image || '',
    headerPath: data.imagePath || data.image || '',
    progress: data.progress || null,
    progressCurrent: data.progress && data.progress.current,
    progressMax: data.progress && data.progress.max,
    progressPercent: data.progress && data.progress.percent,
    // The whole game's unlocked and total counts when the source knew them, for Pause and enlarge.
    gameUnlocked: data.gameProgress ? data.gameProgress.unlocked : null,
    gameTotal: data.gameProgress ? data.gameProgress.total : null,
    position: data.position,
    // Neutral by contract: the host's page zoom already renders the preset at the chosen size, and
    // a preset that scales itself on top of it would shrink or enlarge the artwork twice.
    scale: 1,
    // Forwarded so presets that support it can match their animation to the user's duration.
    durationMs: Number.isFinite(Number(data.durationMs)) ? Number(data.durationMs) : undefined,
    fallback: {
      achievementUnlocked: notifStrings.achievementUnlocked || 'Achievement Unlocked',
      achievement: notifStrings.achievement || 'Achievement',
      unknownOperation: notifStrings.unknownOperation || 'Unknown operation',
      unknownReward: notifStrings.unknownReward || 'Unknown reward',
      congratulations: notifStrings.congratulations || 'Congratulations!',
      gameComplete: notifStrings.gameComplete || '',
      gameCompleteDesc: notifStrings.gameCompleteDesc || '',
    },
  };
}

function createNotificationWindow(data = {}) {
  const resolvedPreset = resolveNotificationPreset([String(data.preset || DEFAULT_PRESET), DEFAULT_PRESET]);
  const presetFolder = resolvedPreset.folder;
  const layer = notificationPresetLayers.get(resolvedPreset.name) || null;
  if (!presetFolder) {
    debug.log('[overlay-notif] no usable preset found under app/presets');
    return null;
  }
  const presetHtml = path.join(presetFolder, 'index.html');

  const scaleRaw = Number(data.scale);
  const requestedScale = Number.isFinite(scaleRaw) && scaleRaw > 0 ? scaleRaw : 1;
  const volumeRaw = Number(data.volume);
  const volumePercent = Number.isFinite(volumeRaw) ? Math.max(0, Math.min(200, volumeRaw)) : 100;
  const { width: baseW, height: baseH } = getPresetDimensions(presetFolder, layer);
  const position = data.position || 'center-bottom';
  let customAnchor = null;
  if (position === 'custom') {
    const requestedAnchor = gamePreset.normalizeCustomPosition(data.customPosition);
    const gamePositionAppid = String(data.gamePositionAppid || '');
    const savedGameAnchor = gamePositionAppid ? gamePreset.getSettings(gamePositionAppid).customPosition : null;
    customAnchor = requestedAnchor || savedGameAnchor || notificationPlacement.savedAnchor(readOverlayBounds(), data.customAnchor);
  }
  const onGame = notificationAreaOnGameDisplay(data.gameDisplayAt, customAnchor);
  if (onGame) customAnchor = onGame.customAnchor;
  const workArea = onGame ? onGame.workArea : notificationPlacementArea(customAnchor);
  // Scale the host window in both directions, then cap the effective scale to the current work
  // area. This keeps small themes tightly anchored and large themes visible instead of clipping.
  const geometry = notificationBounds.fitNotificationScale({
    baseWidth: baseW,
    baseHeight: baseH,
    scale: requestedScale,
    workArea,
    margin: 0,
  });
  const placed = computeNotificationBounds(position, geometry.width, geometry.height, workArea, customAnchor);
  const scale = geometry.scale;
  const reposition = data.reposition === true;
  // The window hangs past the anchored edge by the preset's transparent room, so the card touches it.
  // A preset not measured yet is placed as before while it is measured once, in the background.
  const edgeAnchored = !reposition && position !== 'custom';
  const profile = edgeAnchored ? presetInsets.get(presetFolder, layer, position) : null;
  if (edgeAnchored && !profile) presetInsets.measureLater(presetFolder, layer, position);
  const room = profile ? data.textInsets || profile.insets : null;
  // No preset, bundled or imported (SAN included), brings a margin of its own: only the user's
  // distance from the edge moves the card inside it.
  const userGap = edgeAnchored ? notificationPlacement.normalizeEdgeGap(data.edgeGap) : 0;
  // Kept on the window so the Settings slider can move a popup already on screen.
  const edgePlacement = edgeAnchored ? { placed, position, room, scale, scaleFactor: notificationDisplayScale(workArea) } : null;
  const { width: w, height: h } = placed;
  const { x, y, dx, dy } = edgeAnchored ? edgePlacedPoint(edgePlacement, userGap) : { x: placed.x, y: placed.y, dx: 0, dy: 0 };

  debug.log(
    '[overlay-notif] preset=' +
      path.basename(presetFolder) +
      ' pos=' +
      position +
      ' scale=' +
      requestedScale +
      '→' +
      scale +
      ' volume=' +
      volumePercent +
      '% size=' +
      w +
      'x' +
      h +
      (dx || dy ? ` edge-shift=${dx},${dy}` : '') +
      (userGap ? ` edge-gap=${userGap}` : '')
  );

  const notif = new BrowserWindow({
    width: w,
    height: h,
    x,
    y,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    // Reposition witnesses must be focusable on Windows or their draggable region can let the
    // mouse gesture fall through to the main window behind them. Real notifications stay inert.
    focusable: reposition,
    // Hyprland and wlroots give the keyboard to an unmanaged X11 window when it maps, unless its
    // _NET_WM_WINDOW_TYPE marks it a notification: a native Wayland game lost its keys otherwise.
    // Not under gamescope, whose popup was proven with the plain type.
    type: process.platform === 'linux' && !reposition && !gamescope().isActive() ? 'notification' : undefined,
    hasShadow: false,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(__dirname, '../notificationPreload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // notificationPreload.js requires only `electron`, which is all a sandboxed preload may use,
      // so a community preset's own script runs in an OS-sandboxed renderer. Verified with a real
      // preset: load, IPC payload and the host's executeJavaScript/insertCSS all still work.
      sandbox: true,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required',
      // The host owns the scaling (see setZoomFactor below); set it up front so the preset's very
      // first layout already happens at its design size.
      zoomFactor: scale,
    },
  });

  notif.setAlwaysOnTop(true, 'screen-saver');
  notif.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  gamescope().showAboveGame(notif);
  if (edgePlacement) {
    edgePlacedNotifications.set(notif, edgePlacement);
    notif.once('closed', () => edgePlacedNotifications.delete(notif));
  }
  if (reposition) {
    repositionWitnesses.add(notif);
    notif.once('closed', () => repositionWitnesses.delete(notif));
  }
  const lockedCustomBounds = position === 'custom' && !reposition ? { x, y, width: w, height: h } : null;
  if (lockedCustomBounds) {
    // A real custom-position notification is click-through and must never be nudged by a preset,
    // focus/workspace transition or accidental native move. Reassert its exact saved bounds both
    // before display and whenever Windows proposes a move.
    notif.on('will-move', (event) => {
      event.preventDefault();
      if (!notif.isDestroyed()) notif.setBounds(lockedCustomBounds, false);
    });
    notif.on('show', () => {
      if (!notif.isDestroyed()) notif.setBounds(lockedCustomBounds, false);
    });
    notif.on('move', () => {
      // Pause and enlarge grows the window on purpose (notificationExpand.js).
      if (notif.isDestroyed() || notif.awExpanded) return;
      const current = notif.getBounds();
      if (current.x !== lockedCustomBounds.x || current.y !== lockedCustomBounds.y) {
        notif.setBounds(lockedCustomBounds, false);
      }
    });
  }
  const dressed = dressPresetWindow(notif, layer);
  // Real notifications are click-through; the reposition witness stays interactive so it can be dragged.
  if (reposition) {
    // Be explicit instead of relying on BrowserWindow's default: this window may be created after
    // a click-through notification and Windows otherwise keeps routing the drag to what is behind it.
    notif.setIgnoreMouseEvents(false);
    notif.setFocusable(true);
  } else {
    notif.setIgnoreMouseEvents(true, { forward: true });
  }
  notif.loadFile(presetHtml);

  // Match the proven overlayWindow pattern: show inactively once content is loaded
  // (no reliance on 'ready-to-show', which the working in-game overlay also avoids).
  notif.webContents.on('did-finish-load', async () => {
    await dressed;
    if (notif.isDestroyed()) return;
    // Scaling belongs to the host: zooming the page by the preset's scale factor lays it out at its
    // design size, filling the window exactly (a self-scaling preset would shrink dense layouts twice).
    // Chromium remembers a zoom level per file, which overrules `zoomFactor`, so reassert it here too.
    notif.webContents.setZoomFactor(scale);
    // Page CSS rather than setOpacity(), which is a no-op on Linux; the reposition witness stays opaque.
    const opacity = Math.min(100, Math.max(30, Number(data.opacity) || 100));
    if (opacity < 100 && !reposition) {
      notif.webContents
        .insertCSS(`html { opacity: ${opacity / 100} !important; }`)
        .catch((err) => debug.log(`[overlay-notif] opacity css failed: ${err.message || err}`));
    }
    const pagePayload = notificationPagePayload(data);
    // A chosen duration (notificationHold.js) has to be in place before the preset sets its timers.
    // Close is deferred too (ipc.js, awFrozenUntil), for a preset that keeps time another way.
    if (Number(data.durationMs) > 0 && !reposition) {
      const notificationHold = require('./notificationHold.js');
      await notif.webContents.executeJavaScript(notificationHold.holdScript(data.durationMs)).catch(() => {});
      if (notif.isDestroyed()) return;
      notif.awFrozenUntil = notificationHold.frozenUntil(data.durationMs);
    }
    notif.webContents.send('show-notification', pagePayload);
    notif.showInactive();
    if (!reposition) notificationExpander().attach(notif, pagePayload, data.test === true ? data.expandPreview : null);
    if (process.platform === 'linux') linuxWindowDiagnostics().track(notif, { kind: 'notification popup', requested: lockedCustomBounds || { x, y, width: w, height: h }, display: { workArea } });
    notificationArtwork.applyLateIcon(notif, data.iconPath, data.lateIcon).then((count) => {
      if (count) debug.log(`[overlay-notif] the achievement icon arrived after the popup: ${count} picture(s) replaced`);
    });
    // Windows grows a transparent window by a few pixels when it is created or shown past a screen
    // edge; reassert the exact box so the measured card stays on the edge.
    if (!lockedCustomBounds) notif.setBounds({ x, y, width: w, height: h }, false);
    // Optional notification sound: volume is 0-200%, use a WebAudio gain node above 100% (Audio.volume
    // caps at 1.0), falling back to clamped Audio.volume if WebAudio is unavailable.
    if (data.soundPath) {
      const src = /^file:/i.test(data.soundPath) ? data.soundPath : require('./soundPlayer.js').soundUrl(data.soundPath);
      const gain = volumePercent / 100;
      notif.webContents
        .executeJavaScript(
          '(function(){try{var a=new Audio(' + JSON.stringify(src) + ');var g=' + gain + ';' +
          'try{var C=window.AudioContext||window.webkitAudioContext;if(C&&g!==1){var ctx=new C();var s=ctx.createMediaElementSource(a);var n=ctx.createGain();n.gain.value=g;s.connect(n);n.connect(ctx.destination);}else{a.volume=Math.min(1,g);}}catch(e){a.volume=Math.min(1,g);}' +
          'a.play().catch(function(){});}catch(e){}})();'
        )
        .catch(() => {});
    }
    // Reposition mode: overlay a full-window drag region so the user can place the popup, and persist
    // the chosen top-left as the 'custom' anchor. executeJavaScript is privileged (bypasses preset CSP).
    if (reposition) {
      // The presets have different CSPs. Electron's inserted CSS is not blocked by their
      // `style-src`, unlike assigning `style.cssText` to a dynamically-created element.
      notif.webContents
        .insertCSS(
          '#aw-notification-reposition-drag {' +
            'position: fixed !important; inset: 0 !important; z-index: 2147483647 !important;' +
            '-webkit-app-region: drag !important; cursor: move !important;' +
            'background: rgba(0, 0, 0, 0.001) !important;' +
          '}'
        )
        .then(() =>
          notif.webContents.executeJavaScript(
            "(function(){var d=document.getElementById('aw-notification-reposition-drag');if(!d){d=document.createElement('div');d.id='aw-notification-reposition-drag';document.documentElement.appendChild(d);}})();"
          )
        )
        .catch(() => {});
    }
  });

  if (reposition) {
    let persistPositionTimer = null;
    const persistNotificationPosition = () => {
      if (notif.isDestroyed()) return;
      const bounds = notif.getBounds();
      const customPosition = { x: bounds.x, y: bounds.y };
      const gameAppid = String(data.repositionGameAppid || '');
      if (!gameAppid) {
        writeOverlayBounds(notificationPlacement.anchorPatch(readOverlayBounds(), data.repositionAnchor, customPosition));
        return;
      }
      const settings = gamePreset.getSettings(gameAppid);
      settings.position = 'custom';
      settings.customPosition = customPosition;
      if (!gamePreset.setSettings(gameAppid, settings)) {
        debug.log(`[game-preset] could not save custom position for ${gameAppid}`);
        return;
      }
      if (MainWin && !MainWin.isDestroyed()) {
        MainWin.webContents.send('game-preset:custom-position', { appid: gameAppid, customPosition });
      }
    };
    // `move` is the cross-platform BrowserWindow event and fires on Windows while dragging.
    // `moved` is macOS-specific, so listening only to it silently lost the chosen position here.
    notif.on('move', () => {
      clearTimeout(persistPositionTimer);
      persistPositionTimer = setTimeout(persistNotificationPosition, 80);
    });
    notif.on('close', () => {
      clearTimeout(persistPositionTimer);
      persistNotificationPosition();
    });
  }

  // Safety net: the preset normally self-closes via window.api.closeNotificationWindow(). Never
  // under 20s: a preset keeps itself up to 15s for a long scrolling line, and a custom duration comes
  // on top of that. The reposition witness stays up much longer.
  const customMs = Number(data.durationMs);
  const holdCloseMs = Number.isFinite(customMs) && customMs > 0 ? 15000 + customMs : 0;
  const closeAfter = reposition ? 120000 : Math.max(20000, holdCloseMs);
  const safety = setTimeout(() => {
    if (notif.isDestroyed()) return;
    // An enlarged popup closes once it collapses (notificationExpand.js).
    if (notif.awExpanded) notif.awCloseRequested = true;
    else notif.close();
  }, closeAfter);
  notif.on('closed', () => clearTimeout(safety));

  // A popup that cannot draw would hold the queue until the catch-all for nothing: close it now.
  const giveUp = (why) => {
    debug.log(`[overlay-notif] closing a popup that ${why}`);
    if (!notif.isDestroyed()) notif.close();
  };
  notif.webContents.on('did-fail-load', (event, code, description, url, isMainFrame) => {
    if (isMainFrame) giveUp(`failed to load (${description || code})`);
  });
  notif.webContents.once('render-process-gone', (event, details) => giveUp(`lost its renderer (${(details && details.reason) || '?'})`));
  notif.once('unresponsive', () => giveUp('stopped responding'));

  return notif;
}

// Serial queue: one overlay notification on screen at a time. The next opens once the current
// window closes (each preset closes itself via window.api.closeNotificationWindow()).
let notifQueue = [];
let notifActive = false;
let notifActiveWindow = null;

// Guard against the same overlay notification rendering twice in quick succession: when the app is
// open, this persistent process receives every Watchdog-forwarded notification, so a duplicate spawn
// would stack two identical overlays. Keyed by content within a short window.
const recentNotifKeys = new Map();
function isDuplicateNotification(data) {
  try {
    const progress = data.progress ? `${data.progress.current || 0}/${data.progress.max || 0}` : '';
    const key = [data.displayName || '', data.description || '', data.iconPath || data.icon || '', progress].join('\x01');
    const now = Date.now();
    for (const [k, t] of recentNotifKeys) if (now - t > 5000) recentNotifKeys.delete(k);
    const last = recentNotifKeys.get(key);
    recentNotifKeys.set(key, now);
    return last != null && now - last < 5000;
  } catch {
    return false;
  }
}

/* Every notification (unlock, playtime, progress, Settings preview) enters here, which is why the
   square logo is resolved at this one point; a cached answer costs nothing, a first card waits briefly. */
let squareLogoChain = Promise.resolve();
function enqueueNotification(data) {
  const payload = data || {};
  // Chained rather than fired in parallel: two notifications arriving together must reach the queue
  // in the order they were raised, and one of them having to look its logo up must not overtake the
  // other. The popups are shown one at a time anyway, so the wait costs nothing on screen.
  squareLogoChain = squareLogoChain
    .then(() => withSquareGameLogo(payload).catch(() => payload))
    .then((resolved) => withTextInsets(resolved).catch(() => resolved))
    .then(
      (resolved) => enqueueResolvedNotification(resolved),
      () => enqueueResolvedNotification(payload)
    );
}

function enqueueResolvedNotification(data) {
  // Last stop for every path: whatever came before, the card never gets an icon it cannot paint.
  data = notificationArtwork.withIconFallback(data);
  if (data.test !== true && MainWin && isDuplicateNotification(data)) {
    debug.log('[overlay-notif] duplicate suppressed (app open): ' + (data.displayName || ''));
    // Suppressed because the identical popup is already on screen: the user is being told, so this
    // must not read as a delivery failure and pull a Windows notification in beside it.
    reportNotificationOutcome(data.notifyId, 'rendered', true, 'duplicate');
    if (data.paintReport) reportNotificationOutcome(data.notifyId, 'painted', true, 'duplicate');
    return;
  }
  // A Settings test replaces whatever is on screen right away instead of queuing
  // behind it, so preset previews can be chained as fast as the tester clicks.
  if (data.test === true && notifActiveWindow && !notifActiveWindow.isDestroyed()) {
    notifActiveWindow.close();
  }
  notifQueue.push(data);
  processNotificationQueue();
}
function processNotificationQueue() {
  if (notifActive) return;
  const data = notificationArtwork.withArrivedIcon(notifQueue.shift());
  if (!data) return;
  notifActive = true;
  let win = null;
  try {
    win = createNotificationWindow(data);
  } catch (err) {
    debug.log('[overlay-notif] spawn failed: ' + (err.message || err));
  }
  if (!win) {
    reportNotificationOutcome(data.notifyId, 'rendered', false, 'no-window');
    notifActive = false;
    if (notifQueue.length) {
      setTimeout(processNotificationQueue, 50);
    } else if (shouldQuitApp()) {
      // Unreachable: shouldQuitApp() is a hard false now that the Watchdog is a child of this resident
      // tray daemon, so notifications always render here and nothing needs to quit.
      app.quit();
    }
    return;
  }
  notifActiveWindow = win;
  // The page loading is the last thing this process can actually witness about the popup: the window
  // exists, the preset rendered and showInactive() ran. Anything past that (a game covering it in
  // exclusive full screen) is not observable from here and is not claimed to be.
  if (data.notifyId) {
    win.webContents.once('did-finish-load', () => reportNotificationOutcome(data.notifyId, 'rendered', true, 'shown'));
    win.webContents.once('did-fail-load', (event, code, description) =>
      reportNotificationOutcome(data.notifyId, 'rendered', false, `load-failed:${description || code}`)
    );
    // A screenshot souvenir waits for this, so the shot holds the popup's text rather than its entry.
    if (data.paintReport) {
      require('./notificationPaint.js').watchPaint({
        win,
        ipcMain,
        report: (reason, ok) => {
          if (!ok) debug.log(`[overlay-notif] popup never painted its text (${reason}): no souvenir of it`);
          reportNotificationOutcome(data.notifyId, 'painted', ok, reason);
        },
      });
    }
  }
  win.on('closed', () => {
    if (notifActiveWindow === win) notifActiveWindow = null;
    notifActive = false;
    setTimeout(processNotificationQueue, 150);
  });
}

ipcMain.on('spawn-overlay-notification', (event, data) => {
  enqueueNotification(data || {});
});

// Settings > Notifications "preview" button next to the hotkey field: opens the real in-game overlay
// with a real game's achievement data so the look (and the configured hotkey binding) can be checked
// without a game actually running. Toggles like the hotkey itself - a second click while it is open
// closes it rather than stacking a duplicate window.
ipcMain.on('overlay-preview', (event, appid) => {
  if (overlayVisible) {
    hideOverlayWindow('preview-toggle');
    return;
  }
  if (!appid) return;
  createOverlayWindow({ appid: String(appid), source: 'steam', action: 'open' });
});

// The overlay header's × button (and Escape, which shares this path). Closing the window is all
// that is needed: its 'closed' handler reports the new state to the monitor, whatever triggered it.
ipcMain.on('overlay-close', () => {
  hideOverlayWindow('close');
});

/*
  Steps under an achievement (parser/achievementSteps.js): the main window edits them and the
  overlay ticks them, each telling the other through here so both show the same list.
*/
function achievementStepsStore() {
  const store = require(path.join(__dirname, '../parser/achievementSteps.js'));
  store.setUserDataPath(userData);
  return store;
}

ipcMain.on('achievement-steps-changed', (event, appid) => {
  if (typeof appid !== 'string' || !appid || !overlayWindow || overlayWindow.isDestroyed() || !overlayVisible) return;
  overlayWindow.webContents.send('overlay-steps', { appid, steps: achievementStepsStore().stepsForGame(appid) });
});

// Screenshots and clips of a game, by achievement, for the viewer in the main window and the overlay.
ipcMain.handle('achievement-captures', async (event, request) => {
  const fromMain = MainWin && !MainWin.isDestroyed() && event.sender === MainWin.webContents;
  const fromOverlay = overlayWindow && !overlayWindow.isDestroyed() && event.sender === overlayWindow.webContents;
  if (!fromMain && !fromOverlay) return {};
  try {
    return await require('./achievementCaptures.js').listCaptures(request, { userData });
  } catch (err) {
    debug.log(`[souvenir] could not list captures: ${err && err.message ? err.message : err}`);
    return {};
  }
});

// What the captures take on disk, shown in Settings beside the size warning.
ipcMain.handle('captures-size', async (event) => {
  if (!MainWin || MainWin.isDestroyed() || event.sender !== MainWin.webContents) return 0;
  return require('./achievementCaptures.js').storedBytes(userData).catch(() => 0);
});

// "Show in folder" from either viewer, for a file the lookup above would list and nothing else.
ipcMain.handle('achievement-capture-reveal', (event, url) => {
  const fromMain = MainWin && !MainWin.isDestroyed() && event.sender === MainWin.webContents;
  const fromOverlay = overlayWindow && !overlayWindow.isDestroyed() && event.sender === overlayWindow.webContents;
  if (!fromMain && !fromOverlay) return false;
  const file = require('./achievementCaptures.js').knownCapture(url, { userData });
  if (!file) return false;
  shell.showItemInFolder(file);
  return true;
});

ipcMain.handle('achievement-step-toggle', (event, { appid, name, id, done } = {}) => {
  if (!overlayWindow || overlayWindow.isDestroyed() || event.sender !== overlayWindow.webContents) return { changed: false };
  if (typeof appid !== 'string' || typeof name !== 'string' || typeof id !== 'string' || typeof done !== 'boolean') return { changed: false };
  let result;
  try {
    result = achievementStepsStore().saveEdit(appid, name, { op: 'toggle', id, done });
  } catch (err) {
    debug.log(`[steps] could not save a step of ${appid}: ${err && err.message ? err.message : err}`);
    return { changed: false };
  }
  if (result.changed && MainWin && !MainWin.isDestroyed()) MainWin.webContents.send('achievement-steps-changed', appid);
  return { changed: result.changed, steps: result.steps };
});

function hideMainWindowToTray(win) {
  if (!win || win.isDestroyed()) return;
  if (process.platform !== 'linux') {
    win.hide();
    return;
  }
  const trayHost = require('../util/linuxTrayHost.js');
  trayHost.hasStatusNotifierHost().then(async (visible) => {
    if (win.isDestroyed()) return;
    if (visible) return win.hide();
    // No tray host on this desktop: nothing would show a window hidden to the tray.
    debug.log('[MainWindow] no StatusNotifier host -> minimizing instead of hiding to tray');
    if ((await trayHost.minimizeOrHide(win)) === 'hidden') debug.log('[MainWindow] minimize ignored by the window manager -> hidden');
  });
}

// A game the window started is running and the user asked for the window to step aside.
ipcMain.on('main-window-hide-to-tray', (event) => {
  if (!MainWin || MainWin.isDestroyed() || event.sender !== MainWin.webContents) return;
  debug.log('[MainWindow] game started -> hiding to tray');
  hideMainWindowToTray(MainWin);
});

// Pinned achievements (parser/achievementPins.js): set in the window or in the overlay, shown in both.
function achievementPinsStore() {
  const store = require(path.join(__dirname, '../parser/achievementPins.js'));
  store.setUserDataPath(userData);
  return store;
}

ipcMain.on('achievement-pins-changed', (event, appid) => {
  if (typeof appid !== 'string' || !appid || !overlayWindow || overlayWindow.isDestroyed() || !overlayVisible) return;
  overlayWindow.webContents.send('overlay-pins', { appid, pins: achievementPinsStore().pinsForGame(appid) });
});

ipcMain.handle('achievement-pin-set', (event, { appid, name, pinned } = {}) => {
  if (!overlayWindow || overlayWindow.isDestroyed() || event.sender !== overlayWindow.webContents) return { changed: false };
  if (typeof appid !== 'string' || typeof name !== 'string' || typeof pinned !== 'boolean') return { changed: false };
  let result;
  try {
    result = achievementPinsStore().setPinned(appid, name, pinned);
  } catch (err) {
    debug.log(`[pins] could not save a pin of ${appid}: ${err && err.message ? err.message : err}`);
    return { changed: false };
  }
  if (result.changed && MainWin && !MainWin.isDestroyed()) MainWin.webContents.send('achievement-pins-changed', appid);
  return { changed: result.changed, pins: result.pins };
});

function manualUnlockStore() {
  const store = require(path.join(__dirname, '../parser/manualUnlock.js'));
  store.setUserDataPath(userData);
  return store;
}

const senderIsOverlay = (event) => Boolean(overlayWindow) && !overlayWindow.isDestroyed() && event.sender === overlayWindow.webContents;

// The overlay's menu: manual unlocks with a date, their removal, and a re-lock handed to the window.
const overlayAchievementActions = createOverlayAchievementActions({
  manualUnlock: manualUnlockStore(),
  getGame: () => overlayGame,
  isGameRunning: () => anyGameRunning(),
  notifyMainWindow: (appid) => {
    if (MainWin && !MainWin.isDestroyed()) MainWin.webContents.send('overlay-manual-unlock-changed', appid);
  },
  forwardRelock: (appid, names) => {
    if (!MainWin || MainWin.isDestroyed()) {
      openMainWindowForNotification({ appid });
      return false;
    }
    createMainWindow();
    MainWin.webContents.send('overlay-relock-request', { appid, names });
    return true;
  },
  log: (line) => debug.log(line),
});

ipcMain.handle('overlay-manual-unlock', (event, request) => {
  if (!senderIsOverlay(event) || !request || typeof request !== 'object') return { changed: false };
  try {
    return overlayAchievementActions.setManualState(request);
  } catch (err) {
    debug.log(`[overlay] manual unlock failed: ${err && err.message ? err.message : err}`);
    return { changed: false, failed: true };
  }
});

ipcMain.handle('overlay-relock', (event, request) => {
  if (!senderIsOverlay(event) || !request || typeof request !== 'object') return { refusal: 'invalid' };
  return overlayAchievementActions.relock(request);
});

// Edge and corner resizing of the frameless overlay (electron/overlayResize.js).
const overlayResizer = createOverlayResizer({
  getWindow: () => overlayWindow,
  // Read on use: the screen module only works once the app is ready.
  screen: {
    getCursorScreenPoint: () => require('electron').screen.getCursorScreenPoint(),
    getDisplayMatching: (bounds) => require('electron').screen.getDisplayMatching(bounds),
  },
  tracker:
    process.platform === 'win32'
      ? require('../util/overlayResizePointer.js').createTracker({
          getWindow: () => overlayWindow,
          getCursor: () => require('electron').screen.getCursorScreenPoint(),
          load: () => require('../util/overlayResizePointer.js').buttonReader(path.join(watchdogDir(), 'node_modules', 'koffi')),
          onMove: (token) => overlayResizer.move(token),
          onEnd: (token) => overlayResizer.end(token),
          log: (line) => debug.log(line),
        })
      : null,
  onEnd: (token) => {
    persistInGameBounds();
    if (overlayWindow && !overlayWindow.isDestroyed()) reconcileOverlayPlacement(overlayWindow.getBounds(), 'resize');
    if (overlayWindow && !overlayWindow.isDestroyed()) overlayWindow.webContents.send('overlay-resize-ended', { token });
  },
});

ipcMain.handle('overlay-resize-start', (event, direction, scale) => (senderIsOverlay(event) && typeof direction === 'string' ? overlayResizer.begin(direction, scale) : null));
ipcMain.on('overlay-resize-move', (event, token) => {
  if (senderIsOverlay(event)) overlayResizer.move(token);
});
ipcMain.on('overlay-resize-end', (event, token) => {
  if (senderIsOverlay(event)) overlayResizer.end(token);
});

// The Decky plugin, through the Watchdog's bridge: open the window (on a game), or pin from Steam.
function handleDeckyCommand(command) {
  const appid = typeof command.appid === 'string' && command.appid.length <= 64 ? command.appid : '';
  if (command.action === 'open') {
    openMainWindowForNotification(appid ? { appid, achievement: typeof command.achievement === 'string' ? command.achievement : '' } : null);
    return;
  }
  if (command.action !== 'pin' || !appid || typeof command.name !== 'string' || typeof command.pinned !== 'boolean') return;
  const result = achievementPinsStore().setPinned(appid, command.name, command.pinned);
  if (result.changed && MainWin && !MainWin.isDestroyed()) MainWin.webContents.send('achievement-pins-changed', appid);
}

function normalizeNotificationProgress(args) {
  const max = Number(args.progressMax);
  if (!Number.isFinite(max) || max <= 1) return null;
  const currentRaw = Number(args.progressCurrent);
  const current = Math.max(0, Math.min(max, Number.isFinite(currentRaw) ? currentRaw : 0));
  const percentArg = Number(args.progressPercent);
  const percent = Number.isFinite(percentArg)
    ? Math.max(0, Math.min(100, Math.floor(percentArg)))
    : Math.max(0, Math.min(100, Math.floor((current / max) * 100)));
  return { current, max, percent };
}

// A thumbnail a preset can actually paint: a local file that is still there. A remote URL that was
// never downloaded, or a path to a deleted cover, renders as an empty box - which is what the
// notification looked like for games whose artwork had gone missing.
function paintableIconPath(candidate) {
  const value = String(candidate || '');
  if (!value || /^https?:\/\//i.test(value)) return '';
  try {
    return fs.existsSync(value) ? value : '';
  } catch {
    return '';
  }
}

/*
  A candidate that is already the game's own square icon on disk, at least PREFERRED_EXECUTABLE_ICON_SIDE
  wide: nothing a lookup could return beats it. Store art is a remote URL or a content hash, never this.
*/
function ownSquareIcon(candidates) {
  const { imageSize } = require('../util/imageSize.js');
  for (const candidate of Array.isArray(candidates) ? candidates : [candidates]) {
    const value = String(candidate || '');
    let file = value;
    try {
      if (/^file:/i.test(value)) file = require('url').fileURLToPath(value);
    } catch {
      continue;
    }
    if (!paintableIconPath(file)) continue;
    const size = imageSize(file);
    if (size && size.width === size.height && size.width >= PREFERRED_EXECUTABLE_ICON_SIDE) return file;
  }
  return '';
}

const localIcons = require('../util/localIcons.js');

/*
  The executable the library resolved for a game, straight from cfg/exeList.db.

  The main process has no game object - a notification carries an appid and a name - but it does
  have the same file the Play button launches from, and that path is what points localIcons at the
  install folder. The reader is the one the Watchdog uses (parser/exeList.js), which re-reads the
  file whenever a scan re-links a game.

  Several ids are accepted because callers here hold the Steam appid while exeList.db is keyed on
  the library one, and for a namespaced game (SocialClub, Uplay R2) those are not the same value.
*/
function configuredExecutable(...appids) {
  const exeList = require('../parser/exeList.js');
  return exeList.firstExistingExecutable(appids, { file: exeList.exeListFile(userData) });
}

/*
  A square logo for a card whose thumbnail is game artwork.

  SteamGridDB's icon set is the only source of a real square logo, so it wins whenever it answers -
  but a first-time lookup must not hold the popup back, so it is given a short window and left to
  finish in the background (populating its cache for the next notification) if it misses it.

  Everything the game already has is then tried in turn, because the first candidate is regularly
  unusable on its own: Steam's 32x32 clienticon is too small to cut anything out of, and a cover the
  user has since deleted is not there at all. Falling through to the poster or the header is what
  keeps a card from ending up with an empty square.
*/
async function resolveSquareGameLogo(appid, gameName, candidates, { ignoreOverride = false, libraryAppid = '', exe = '', platform = '' } = {}) {
  const { makeSquareLogo } = require('../util/squareLogo.js');
  const localSquare = (source) => {
    try {
      return makeSquareLogo(source, appid, { userDataRoot: userData }) || '';
    } catch {
      return '';
    }
  };

  /*
    A user's own pick outranks every lookup below, and it is resolved here rather than only in the
    page that offers it: this function is what the notification card and the overlay ask, so making
    it the one gate is what keeps a chosen icon the same icon everywhere.

    `ignoreOverride` is how the icon picker shows what "Default" would restore: the same answer,
    minus the decision, so the tile previews the icon rather than describing it.
  */
  if (!ignoreOverride) {
    try {
      const gameIconStore = require('../util/gameIconStore.js');
      // The page stores a pick under the LIBRARY appid, which for a namespaced game (SocialClub,
      // Uplay R2, GOG/Epic) is not the Steam one this function is called with. Both are tried, the
      // same way the Watchdog does it, or the chosen icon is silently ignored for those games.
      const override = gameIconStore.get(appid) || (libraryAppid ? gameIconStore.get(libraryAppid) : null);
      if (override && gameIconStore.isUsable(override)) {
        const asFile = /^file:/i.test(override) ? require('url').fileURLToPath(override) : override;
        const local = paintableIconPath(asFile);
        if (local) return local;
        const downloaded = paintableIconPath(await fetchSteamIcon(override, appid).catch(() => ''));
        if (downloaded) return downloaded;
      }
    } catch (err) {
      debug.log(`[artwork] custom icon lookup failed for "${gameName || appid}": ${err.message || err}`);
    }
  }

  /*
    The game's own executable icon, extracted once and reused by both attempts below.

    A 256px entry is the game's real, modern icon: it is what Windows paints for it on the desktop,
    it needs no network, and it beats a square cut out of a poster - so at that size it is taken
    before anything is looked up. A smaller one is a legacy stamp and keeps its old place in the
    chain, after the community icon set has had its go.
  */
  let executableIcon = null;
  try {
    const executable = String(exe || '') || configuredExecutable(appid, libraryAppid);
    executableIcon = executable ? await fetchExecutableIcon(executable, appid) : null;
  } catch (err) {
    debug.log(`[artwork] executable icon lookup failed for "${gameName || appid}": ${err.message || err}`);
  }
  const executableIconAtLeast = (side) =>
    executableIcon && Math.min(executableIcon.width, executableIcon.height) >= side ? paintableIconPath(executableIcon.path) : '';

  const highResExecutableIcon = executableIconAtLeast(PREFERRED_EXECUTABLE_ICON_SIDE);
  if (highResExecutableIcon) return highResExecutableIcon;

  // The same argument for a square icon the game ships as a picture (a PS5 game's icon0.png).
  const shippedSquare = ownSquareIcon(candidates);
  if (shippedSquare) return shippedSquare;

  try {
    const lookup = fetchSteamGridDbIcon(gameName, appid, platform).catch(() => null);
    const icon = await Promise.race([lookup, new Promise((resolve) => setTimeout(() => resolve(null), SGDB_ICON_WAIT_MS))]);
    if (icon && icon.url) {
      const local = await Promise.race([
        fetchSteamIcon(icon.url, appid).catch(() => ''),
        new Promise((resolve) => setTimeout(() => resolve(''), SGDB_ICON_DOWNLOAD_WAIT_MS)),
      ]);
      const square = local ? localSquare(local) : '';
      if (square) return square;
    }
  } catch {
    /* the community icon set is a bonus, never a requirement */
  }

  /*
    A smaller executable icon, still before any of the store artwork.

    That artwork is not icon-shaped: the clienticon is a 32x32 sprite, and everything else is a
    header or a library grid that has to be CUT into a square - which lands on whatever part of a
    poster happens to sit in the middle. Under MIN_EXECUTABLE_ICON_SIDE the exe loses that argument
    too and the chain goes on.
  */
  const usableExecutableIcon = executableIconAtLeast(MIN_EXECUTABLE_ICON_SIDE);
  if (usableExecutableIcon) return usableExecutableIcon;

  let firstPaintable = '';
  for (const candidate of Array.isArray(candidates) ? candidates : [candidates]) {
    const value = String(candidate || '');
    if (!value) continue;
    /*
      A card cannot paint a URL, and it cannot paint a fetch-icon token either: `game.img.icon` is a
      bare Steam content hash and `header` a fragment like "<hash>/header.jpg". Anything that is not
      already a file on disk therefore goes through the same resolver every view uses, which turns
      both shapes into a cached local file. Handing those over unresolved is what left an empty
      square on games whose artwork had never been downloaded.
    */
    const local =
      paintableIconPath(value) ||
      paintableIconPath(
        await Promise.race([
          fetchSteamIcon(value, appid).catch(() => ''),
          new Promise((resolve) => setTimeout(() => resolve(''), SGDB_ICON_DOWNLOAD_WAIT_MS)),
        ])
      );
    if (!local) continue;
    if (!firstPaintable) firstPaintable = local;
    const square = localSquare(local);
    if (square) return square;
  }
  if (firstPaintable) return firstPaintable;
  /*
    Last resort, and the only one that costs no network at all: artwork the game itself ships. A
    player whose connection cannot reach Steam's CDN has nothing above this line - which is exactly
    the state issue #38 describes - and the install folder usually holds a usable logo.
  */
  const shipped = localIcons.gameIconCandidates({ binary: configuredExecutable(appid, libraryAppid) })[0] || '';
  if (shipped) return localSquare(shipped) || shipped;
  // Nothing could be cut: keep the best artwork that at least exists, so the card shows the game
  // rather than a hole. With nothing paintable at all this is '' and the preset hides its thumbnail.
  return firstPaintable;
}

/*
  The same square logo, for the views that paint a game in a square box.

  The achievement page's header icon and the Health panel's notification test both used to resolve
  their own artwork through fetch-icon and take whatever came back: Steam's 32x32 clienticon when
  there was one (a blurry stamp beside a crisp title) and an empty box when there was not. They now
  ask for the answer this module already computes for notifications, so all of them show the same
  logo for a given game and none of them repeats the fallback logic.

  Returns a file URL, exactly like the fetch-icon handler these callers came from, or '' when the
  game has no usable artwork at all - which the caller must render as "no icon", not as a broken one.
*/
ipcMain.handle('resolve-square-logo', async (event, request) => {
  const { appid, libraryAppid, name, sources, ignoreOverride, exe, platform } = request || {};
  try {
    const square = await resolveSquareGameLogo(
      appid == null ? '' : String(appid),
      String(name || ''),
      Array.isArray(sources) ? sources : [sources],
      { ignoreOverride: ignoreOverride === true, libraryAppid: libraryAppid == null ? '' : String(libraryAppid), exe: String(exe || ''), platform: String(platform || '') }
    );
    return (square && require('../util/iconUrl.js').iconResultToFileUrl(square)) || '';
  } catch (err) {
    debug.log(`[artwork] square logo lookup failed for "${name || appid}": ${err.message || err}`);
    return '';
  }
});

/*
  Give any notification payload - a real unlock or a Settings preview - the square logo its preset
  will paint. Both paths converge on enqueueNotification(), which is why the resolution lives here
  rather than in the Watchdog-facing path alone: a preview that framed a raw 2:3 poster was showing
  the user something no real notification would look like.
*/
async function withSquareGameLogo(data) {
  const payload = data || {};
  const achievementIcon = payload.achievementIconPath || '';
  const primary = payload.iconPath || payload.icon || '';
  // A real achievement icon is already square and already right; only game artwork is reworked.
  if (primary && achievementIcon && primary === achievementIcon) return payload;

  const candidates = [primary, payload.gameIconPath || payload.gameIcon || '', payload.imagePath || payload.image || ''];
  const square = await resolveSquareGameLogo(
    payload.appid == null ? '' : String(payload.appid),
    String(payload.gameName || ''),
    candidates
  );
  if (square === primary) return payload;
  return Object.assign({}, payload, { iconPath: square, icon: square });
}

function resolvePrimaryNotificationIcon({ notificationType, iconPath, gameIconPath, imagePath, progress }) {
  const type = String(notificationType || '').toLowerCase();
  // Playtime: prefer the Steam library art (gameIcon) over the achievement-style `icon`, which is
  // Steam's tiny img_icon_url and renders blurry/low-res next to a high-res header. Keep it as a
  // fallback for the rare appid that has no library art.
  if (type === 'playtime') return gameIconPath || iconPath || imagePath || '';
  if (progress) return iconPath || gameIconPath || imagePath || '';
  return iconPath || imagePath || gameIconPath || '';
}

// Build an overlay notification from the CLI args the Watchdog passes to a `--wintype=notification`
// process. This process never runs startEngines (that's the main-window path), so configJS is null
// here - load the user's overlay settings (preset/position/scale/sound) directly from options.ini so
// the notification respects them. The icon is passed as a URL and resolved from the on-disk cache the
// Watchdog already prefetched into; a short race guards against a slow/offline fetch hanging the
// transient process (it would otherwise never reach window-all-closed and quit).
const notificationArtwork = require('./notificationArtwork.js');

async function enqueueNotificationFromArgs(args) {
  let cfg = configJS;
  if (!cfg) {
    try {
      // Without the saved options the overlay preset/position/scale/sound would fall back to the
      // defaults, and a preset name that cannot resolve means no window at all.
      cfg = require(path.join(__dirname, '../settings.js')).load();
    } catch {
      cfg = {};
    }
  }
  const ov = (cfg && cfg.overlay) || {};
  const gameSettings = gamePreset.getSettings(args.appid);
  const notifyId = args.notifyId ? String(args.notifyId) : '';

  const progress = normalizeNotificationProgress(args);
  const notificationType = String(args.notificationType || (progress ? 'progress' : '') || '').toLowerCase();
  // The preset picked for this playtime popup (launch or end of session), '' for the unlock one.
  const pickedPlaytime = notificationType === 'playtime' ? playtimePresetFor(ov, args.playtimePhase) : '';
  // Per-emulator preset overrides ('' = main preset): the source lets Xenia/RPCS3/ShadPS4/Kyty
  // notifications use their own preset. Rare and 100% are states the chosen preset paints itself.
  const candidates = presetPriority({
    presets: {
      // Set in the game's own panel and read from memory, so an unlock costs no disk read for it.
      game: gameSettings.preset,
      main: ov.notificationPreset || DEFAULT_PRESET,
      xenia: ov.notificationPresetXenia || '',
      rpcs3: ov.notificationPresetRpcs3 || '',
      shadps4: ov.notificationPresetShadps4 || '',
      kytyps5: ov.notificationPresetKytyps5 || '',
      playtime: pickedPlaytime,
    },
    source: args.source || '',
    kind: notificationType,
  });

  /*
    Answer the monitor before fetching any artwork. With no preset folder on disk there is nothing to
    render and saying so immediately is what lets the watchdog put this one notification on a Windows
    toast instead - a report sent after the downloads, or after this popup waited its turn in the
    queue, would arrive far too late to be the difference between one notification and none.
  */
  const { name: preset, folder: presetFolder } = resolveNotificationPreset(candidates);
  if (!presetFolder) {
    debug.log(`[overlay-notif] no usable preset folder for "${candidates.join('", "')}" - telling the monitor this notification cannot be shown`);
    reportNotificationOutcome(notifyId, 'accepted', false, 'no-preset');
    return;
  }
  reportNotificationOutcome(notifyId, 'accepted', true, preset);

  // Counted on arrival: the popup may wait its turn behind others, each with a level of its own.
  profileLevel.gain(pointsForPopup({ ...args, notificationType, trophyGrade: rarityTiers.trophyGrade(args.trophyGrade) }));
  const level = profileLevel.level();
  const rank = profileLevel.rank();

  // The popup waits only briefly for its pictures. Only files on disk count (a failed download hands
  // back its URL), and an achievement icon still on its way replaces the stand-in once it lands.
  const { iconPath, gameIconPath, imagePath, lateIcon } = await notificationArtwork.loadArtwork(
    { icon: args.icon, gameIcon: args.gameIcon, image: args.image },
    args.appid,
    { fetchIcon: fetchSteamIcon }
  );

  const primaryIconPath = resolvePrimaryNotificationIcon({ notificationType, iconPath, gameIconPath, imagePath, progress });

  // Playtime (and any caller passing --silent) must never play the overlay sound.
  const silent = !!args.silent;
  // "Random sound" picks a fresh file from the merged bundled+user sound list for each popup.
  const randomSound = ov.randomSound === true;
  /*
    A preset may name its own sound, which then wins over the one picked in the Notifications tab:
    that is what lets a shared package sound the way its author designed it, and what makes a
    per-emulator or platinum preset able to bring its own fanfare. '' means the preset has no opinion.
    Random sound overrides a preset's sound; only a sound picked for the game's emulator comes first.
  */
  // An imported SAN theme names a sound per state (or a folder to draw from); null when it is not one.
  const unlockRate = args.unlockRate != null ? args.unlockRate : args.rarityPercent;
  const sanTier = describeNotificationTier({ notificationType, unlockRate, rarityPercent: args.rarityPercent, trophyGrade: args.trophyGrade });
  const sanSound = sanEngine.presetSound(presetFolder, { notificationType, rarityTier: sanTier.tier, rarityMode: sanTier.mode, unlockRate });
  const presetOwnSound = sanSound != null ? sanSound : customPreset.presetSound(presetFolder);
  const soundContext = { notificationType, rarityPercent: args.rarityPercent, tier: sanTier.tier, platform: sourcePlatform(args.source) };
  const chosenSound = notificationSounds.chooseSound(
    {
      silent,
      gameSound: gameSettings.sound,
      tier: notificationSounds.tierSound(ov, soundContext),
      emulator: notificationSounds.emulatorSound(ov, sourcePlatform(args.source)),
      random: randomSound,
      presetSound: presetOwnSound,
      mainSound: ov.notificationSound,
      progress: notificationType === 'progress',
    },
    {
      resolve: resolveNotificationSound,
      pickRandom: () => notificationSounds.pickRandomSound([path.join(__dirname, '../sounds'), userSoundsDir()]),
    }
  );
  if (!gameSettings.sound && presetOwnSound && !silent && !randomSound)
    debug.log(`[overlay-notif] preset "${preset}" brings its own sound: ${presetOwnSound}`);
  const displayName =
    (args.displayName != null && String(args.displayName).trim()) ||
    (args.gameDisplayName != null && String(args.gameDisplayName).trim()) ||
    t('achievement-unlocked', 'Achievement Unlocked', 'Succès débloqué');

  const durSec = ov.notificationDuration === 'auto' || ov.notificationDuration == null ? 0 : Number(ov.notificationDuration) || 0;
  const placementRequest = {
    kind: notificationType,
    game: gameSettings,
    // Playtime painted by the preset picked for it, not by the unlock one it fell back to.
    playtimePreset: notificationType === 'playtime' && isPlaytimePreset(preset, pickedPlaytime),
    // The painting preset's own position and gap, when Settings > Notification presets gave it one.
    preset: notificationPlacement.presetPlacementOf(ov.notificationPresetPlacement, preset),
    global: {
      position: ov.notificationPosition,
      scale: ov.notificationScale,
      progressPosition: ov.notificationProgressPosition,
      progressScale: ov.notificationProgressScale,
      edgeGap: ov.notificationEdgeGap,
    },
  };
  const placement = notificationPlacement.resolvePlacement(placementRequest);
  enqueueNotification({
    level,
    rank,
    appid: args.appid == null ? '' : String(args.appid),
    notifyId,
    paintReport: String(args.paintReport) === '1',
    preset,
    position: placement.position,
    scale: placement.scale,
    customPosition: placement.customPosition,
    customAnchor: placement.anchor,
    gameDisplayAt: args.gameDisplayAt != null ? String(args.gameDisplayAt) : '',
    volume: notificationSounds.profileVolume(ov, soundContext),
    opacity: Number(ov.notificationOpacity) || 100,
    edgeGap: notificationPlacement.resolveEdgeGap(placementRequest),
    durationMs: durSec > 0 ? durSec * 1000 : undefined,
    // Playtime notifications pass the game name in both fields. Keeping the dedicated game-name
    // fallback prevents a lost/empty displayName argument from becoming "Achievement Unlocked".
    displayName,
    // Forwarded as its own field too, for presets that print the game beside what was unlocked.
    gameName: args.gameDisplayName != null ? String(args.gameDisplayName) : '',
    description: args.description != null ? String(args.description) : '',
    rarityPercent: Number.isFinite(Number(args.rarityPercent)) ? Number(args.rarityPercent) : null,
    unlockRate: args.unlockRate != null && Number.isFinite(Number(args.unlockRate)) ? Number(args.unlockRate) : null,
    hidden: String(args.achievementHidden) === '1',
    trophyGrade: rarityTiers.trophyGrade(args.trophyGrade),
    notificationType,
    realPlatinum: String(args.realPlatinum) === '1',
    iconPath: primaryIconPath,
    achievementIconPath: iconPath,
    // Playtime keeps the library art as its picture, so an achievement icon arriving late has no place there.
    lateIcon: notificationType === 'playtime' ? null : lateIcon,
    gameIconPath,
    imagePath,
    progress,
    gameProgress: require('./notificationExpand.js').gameProgressOf(args.gameUnlocked, args.gameTotal),
    soundPath: chosenSound,
  });
}

// Notification sounds live in two places: bundled (app/sounds) and user-imported (<userData>/sounds).
// A user file shadows a bundled file of the same name.
function userSoundsDir() {
  return path.join(userData, 'sounds');
}
/*
  Pictures a preset can use as its background, in one shared folder rather than per preset.

  Same shape as the sounds folder above and for the same reason: the designer can only offer what it
  can list. Writing a preset COPIES the chosen picture into the preset's own folder, so the preset
  itself stays self-contained and an .awpreset carries the image with it.
*/
function userPresetImagesDir() {
  return path.join(userData, 'presets', 'images');
}
// Font files the designer can offer, kept beside the pictures for the same reason.
function userPresetFontsDir() {
  return path.join(userData, 'presets', 'fonts');
}
function resolveNotificationSound(name) {
  if (!name) return '';
  // A settings file written before the bundled sounds were renamed still names the old file.
  for (const candidate of [name, notificationSounds.renamedSound(name)]) {
    if (!candidate) continue;
    for (const p of [path.join(userSoundsDir(), candidate), path.join(__dirname, '../sounds', candidate)]) {
      try {
        if (fs.existsSync(p)) return p;
      } catch {}
    }
  }
  return '';
}

// List available preset names (Default Presets + Users Presets) for the settings dropdown.
ipcMain.handle('list-presets', async () => {
  const out = [...refreshNotificationPresetFolders().keys()].filter((name) => name !== PREVIEW_PRESET_NAME);
  out.sort((a, b) => a.localeCompare(b));
  return out;
});

// Preset designer: the schema lives in util/presetSchema.js and the generator in
// util/customPreset.js (pure string work, unit-tested); this file owns file placement and naming.
const customPreset = require(path.join(__dirname, '../util/customPreset.js'));
const { customPresetNumbers, buildCustomPresetHtml, buildCustomPresetCss, sanitizePresetName } = customPreset;
const presetSchema = require(path.join(__dirname, '../util/presetSchema.js'));
const presetAssets = presetSchema;

/*
  Where a preset the builder generates is written: <userData>, never the app folder. Once packaged,
  app/presets lives inside app.asar - a single file - so mkdir below it fails with ENOTDIR, which
  broke Preview and Save on every installed build while a dev run worked. Sounds (userSoundsDir) and
  user themes already work this way, and it also means generated presets survive an update.
  The rule itself lives in util/customPreset.js so it can be unit-tested.
*/
const usersPresetsDir = () => customPreset.generatedPresetsDir(userData);

// Read-only preset libraries shipped with the app. Generated presets are looked up first, so
// re-saving under a bundled name shadows it rather than being ignored.
const bundledPresetRoots = () => [
  path.join(__dirname, '../presets/Default Presets'),
  path.join(__dirname, '../presets/Users Presets'),
];

// The builder's own options, stored next to the generated files. Without it a generated preset is
// write-only: the CSS can be read back but the eight slider/colour values that produced it cannot,
// so tweaking a preset meant rebuilding it from memory. Purely additive - the notification engine
// never reads this file, and a preset that predates it simply cannot be re-opened.
const { PRESET_OPTIONS_FILE } = customPreset;

/*
  Put the preset's background picture beside its stylesheet.

  The generated CSS names it as a bare filename relative to style.css, so the file has to be there.
  It is taken from the shared images folder, or left alone when the preset already carries it, which
  is what lets an imported preset be re-saved without its background having to exist twice.
*/
function copyPresetImage(dir, name) {
  if (!name) return;
  const destination = path.join(dir, name);
  try {
    if (fs.existsSync(destination)) return;
    const source = path.join(userPresetImagesDir(), name);
    if (!fs.existsSync(source)) return;
    fs.copyFileSync(source, destination);
  } catch (err) {
    debug.log('[custom-preset] background image not copied: ' + (err.message || err));
  }
}

/*
  The font and the logo follow the same rule as the background picture, with one more step: the
  bytes are checked again here, because the name in the options file is not proof of what the file is.
*/
function copyPresetAsset(dir, name, sourceDir, check, label) {
  if (!name) return;
  try {
    const destination = path.join(dir, name);
    const source = path.join(sourceDir, name);
    if (fs.existsSync(destination) || !fs.existsSync(source)) return;
    const verdict = check(name, fs.readFileSync(source));
    if (!verdict.ok) {
      debug.log(`[custom-preset] ${label} not copied: ${verdict.error}`);
      return;
    }
    fs.copyFileSync(source, destination);
  } catch (err) {
    debug.log(`[custom-preset] ${label} not copied: ` + (err.message || err));
  }
}

// A font or logo the previous save carried and this one no longer names would otherwise stay in the
// preset forever, and travel with every export of it. Listed before the save, removed once it is done.
function stalePresetAssets(dir, next) {
  try {
    const previous = JSON.parse(fs.readFileSync(path.join(dir, PRESET_OPTIONS_FILE), 'utf8'));
    const assetNames = (values) => ['bgImage', 'fontFile', 'logoImage'].map((key) => values[key]).concat(presetAssets.canvasFiles(values.canvas), presetAssets.canvasFonts(values.canvas));
    return filesNoLongerNamed(dir, assetNames(previous), assetNames(next));
  } catch {
    return [];
  }
}

function filesNoLongerNamed(dir, before, after) {
  const kept = new Set(after.map((name) => String(name).toLowerCase()));
  return before
    .filter((old) => typeof old === 'string' && old && !kept.has(old.toLowerCase()))
    .map((old) => path.join(dir, old))
    .filter((target) => path.dirname(path.resolve(target)) === path.resolve(dir));
}

function writeCustomPreset(name, opts) {
  const dir = path.join(usersPresetsDir(), name);
  const values = customPresetNumbers(opts);
  fs.mkdirSync(dir, { recursive: true });
  const stale = stalePresetAssets(dir, values);
  fs.rmSync(path.join(dir, presetLayer.LAYER_FILE), { force: true });
  copyPresetImage(dir, values.bgImage);
  copyPresetAsset(dir, values.fontFile, userPresetFontsDir(), presetAssets.checkFont, 'font');
  copyPresetAsset(dir, values.logoImage, userPresetImagesDir(), presetAssets.checkLogo, 'logo');
  for (const file of presetAssets.canvasFiles(values.canvas)) copyPresetAsset(dir, file, userPresetImagesDir(), presetAssets.checkLogo, 'picture');
  for (const file of presetAssets.canvasFonts(values.canvas)) copyPresetAsset(dir, file, userPresetFontsDir(), presetAssets.checkFont, 'font');
  // First, as it marks the preset as the builder's: a save cut short can be done again or deleted.
  writeFileAtomicSync(path.join(dir, PRESET_OPTIONS_FILE), JSON.stringify({ name, ...values }, null, 2));
  writeFileAtomicSync(path.join(dir, 'index.html'), buildCustomPresetHtml(opts));
  writeFileAtomicSync(path.join(dir, 'style.css'), buildCustomPresetCss(opts));
  stale.forEach(unlinkForce);
  invalidateNotificationPresetFolders();
  return dir;
}

ipcMain.handle('create-custom-preset', async (event, opts = {}) => {
  try {
    const name = sanitizePresetName(opts.name);
    if (!name) return { ok: false, error: 'invalid-name' };
    if (name === PREVIEW_PRESET_NAME) return { ok: false, error: 'reserved-name' };
    // A design of the builder's own, or a layered one, is rewritten; an imported or SAN theme, a
    // bundled or a hand-made preset of that name is not the builder's to write over.
    const marker = managedPresetMarker(name);
    if (marker === customPreset.PRESET_PACKAGE_FILE || (!marker && findNotificationPresetFolder(name))) return { ok: false, error: 'name-taken' };
    const existed = fs.existsSync(path.join(usersPresetsDir(), name, 'index.html'));
    debug.log('[custom-preset] wrote ' + writeCustomPreset(name, opts));
    return { ok: true, name, replaced: existed };
  } catch (err) {
    debug.log('[custom-preset] failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

/*
  Presets the app put in "Users Presets" itself, i.e. the ones it may list and delete: generated by
  the builder (options file) or installed from a package (manifest). A preset dropped in that folder
  by hand still carries neither marker and stays untouchable, as it always has.
*/
// Read from customPreset, which exports both: touching presetPackage here would load it (and its zip
// library) on every start, for a constant.
const PRESET_MARKERS = [PRESET_OPTIONS_FILE, customPreset.PRESET_PACKAGE_FILE, presetLayer.LAYER_FILE];
const managedPresetMarker = (name) => PRESET_MARKERS.find((file) => fs.existsSync(path.join(usersPresetsDir(), name, file))) || '';

// `editable` is what the builder can load back into its controls; an imported preset without
// builder options behind it is listed for export and deletion only.
ipcMain.handle('list-custom-presets', async () => {
  try {
    return fs
      .readdirSync(usersPresetsDir())
      .filter((name) => name !== PREVIEW_PRESET_NAME && managedPresetMarker(name))
      .sort((a, b) => a.localeCompare(b))
      .map((name) => {
        const marker = managedPresetMarker(name);
        return { name, editable: marker === PRESET_OPTIONS_FILE || marker === presetLayer.LAYER_FILE, layered: marker === presetLayer.LAYER_FILE };
      });
  } catch {
    return [];
  }
});

/*
  Load one managed preset back into the builder. `editable` is false for an imported preset with no
  builder options behind it - its look lives in files a slider cannot reproduce, so the builder shows
  it for export and deletion only rather than loading meaningless defaults over the user's controls.
  null when the preset is not one of ours at all.
*/
ipcMain.handle('read-custom-preset', async (event, name) => {
  const safe = sanitizePresetName(name);
  if (!safe || !managedPresetMarker(safe)) return null;
  if (managedPresetMarker(safe) === presetLayer.LAYER_FILE) return readLayeredPreset(safe);
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(usersPresetsDir(), safe, PRESET_OPTIONS_FILE), 'utf8'));
    return { name: safe, editable: true, ...customPresetNumbers(parsed) };
  } catch {
    // A gallery preset on the shared card is customised the way a bundled one is: as a layer over it.
    if (!notificationPresetFolders) refreshNotificationPresetFolders();
    return { name: safe, editable: false, base: layerBaseFolder(safe) === path.join(usersPresetsDir(), safe) };
  }
});

/*
  Layered presets (util/presetLayer.js): a preset plus a few overrides, stored as aw-layer.json and
  the font/logo it names. A base runs the shared engine: a bundled preset, or one installed from the
  gallery, which the folder scan has given the current engine first.
*/
const layerBaseNames = async () => {
  if (!notificationPresetFolders) refreshNotificationPresetFolders();
  return presetLayer.layerBaseNamesAsync(usersPresetsDir(), bundledPresetRoots()[0]);
};

ipcMain.handle('list-layer-bases', async () => layerBaseNames());

// The bundled presets that draw their card with their own script, named so the designer can say why
// they are missing from the bases.
ipcMain.handle('list-fixed-presets', async () => {
  const bases = new Set(await layerBaseNames());
  const fixed = bundledPresetRoots().flatMap((root) => {
    try {
      return fs
        .readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !bases.has(entry.name) && fs.existsSync(path.join(root, entry.name, 'index.html')))
        .map((entry) => entry.name);
    } catch {
      return [];
    }
  });
  return [...new Set(fixed)].sort((a, b) => a.localeCompare(b));
});

// The base's own window size and stylesheet, which the designer needs to preview a layer over it.
ipcMain.handle('read-layer-base', async (event, name) => {
  const base = String(name || '');
  if (!notificationPresetFolders) refreshNotificationPresetFolders();
  const folder = layerBaseFolder(base);
  if (!folder) return null;
  try {
    const dimensions = getPresetDimensions(folder);
    return { name: base, folder, width: dimensions.width, height: dimensions.height, css: fs.readFileSync(path.join(folder, 'style.css'), 'utf8') };
  } catch {
    return null;
  }
});

function readLayeredPreset(name) {
  try {
    const layer = presetLayer.normalizeLayer(JSON.parse(fs.readFileSync(path.join(usersPresetsDir(), name, presetLayer.LAYER_FILE), 'utf8')));
    return { name, editable: true, layered: true, base: layer.base, sections: layer.sections, ...layer.options };
  } catch {
    return { name, editable: false };
  }
}

function staleLayerAssets(dir, next) {
  try {
    const previous = presetLayer.layerAssets(JSON.parse(fs.readFileSync(path.join(dir, presetLayer.LAYER_FILE), 'utf8')));
    const assetNames = (assets) => [assets.fontFile, assets.logoImage, ...assets.canvasImages, ...assets.canvasFonts];
    return filesNoLongerNamed(dir, assetNames(previous), assetNames(next));
  } catch {
    return [];
  }
}

function writeLayeredPreset(name, request) {
  const layer = presetLayer.normalizeLayer(request);
  if (!layerBaseFolder(layer.base)) throw new Error('invalid-base');
  const dir = path.join(usersPresetsDir(), name);
  fs.mkdirSync(dir, { recursive: true });
  // The scratch preview folder is reused between a layered and an ordinary draft.
  for (const stale of ['index.html', 'style.css', PRESET_OPTIONS_FILE]) fs.rmSync(path.join(dir, stale), { force: true });
  const assets = presetLayer.layerAssets(layer);
  const outdated = staleLayerAssets(dir, assets);
  copyPresetAsset(dir, assets.fontFile, userPresetFontsDir(), presetAssets.checkFont, 'font');
  copyPresetAsset(dir, assets.logoImage, userPresetImagesDir(), presetAssets.checkLogo, 'logo');
  for (const file of assets.canvasImages) copyPresetAsset(dir, file, userPresetImagesDir(), presetAssets.checkLogo, 'picture');
  for (const file of assets.canvasFonts) copyPresetAsset(dir, file, userPresetFontsDir(), presetAssets.checkFont, 'font');
  const stored = { name, base: layer.base, sections: layer.sections, options: presetLayer.layerOptions(layer), ...(layer.card ? { card: layer.card } : {}) };
  writeFileAtomicSync(path.join(dir, presetLayer.LAYER_FILE), JSON.stringify(stored, null, 2));
  outdated.forEach(unlinkForce);
  invalidateNotificationPresetFolders();
  return dir;
}

ipcMain.handle('create-layered-preset', async (event, request = {}) => {
  try {
    const name = sanitizePresetName(request.name);
    if (!name) return { ok: false, error: 'invalid-name' };
    if (name === PREVIEW_PRESET_NAME) return { ok: false, error: 'reserved-name' };
    const marker = managedPresetMarker(name);
    // Saving over a preset the designer or an import made would swap its files for a layer.
    if (marker && marker !== presetLayer.LAYER_FILE) return { ok: false, error: 'name-taken' };
    if (!marker && findNotificationPresetFolder(name)) return { ok: false, error: 'name-taken' };
    const existed = marker === presetLayer.LAYER_FILE;
    debug.log('[custom-preset] wrote layer ' + writeLayeredPreset(name, request));
    return { ok: true, name, replaced: existed };
  } catch (err) {
    debug.log('[custom-preset] layer failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

ipcMain.handle('preview-layered-preset', async (event, request = {}) => {
  try {
    writeLayeredPreset(PREVIEW_PRESET_NAME, request);
    return { ok: true, name: PREVIEW_PRESET_NAME };
  } catch (err) {
    debug.log('[custom-preset] layer preview failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

// A preset's dragged Custom spot follows a rename or a copy and goes with a delete (`to` = '').
function movePresetAnchor(from, to, options) {
  const presets = notificationPlacement.movePresetAnchor(readOverlayBounds(), from, to, options);
  if (presets) writeOverlayBounds({ presets });
}

ipcMain.handle('copy-preset-anchor', (event, request = {}) => {
  const from = sanitizePresetName(request.from);
  const to = sanitizePresetName(request.to);
  if (!from || !to || from === to) return false;
  movePresetAnchor(from, to, { copy: true });
  return true;
});

/*
  Delete a preset the app installed. Deliberately narrow: the folder must sit directly under
  "Users Presets" AND carry one of the app's own markers, so a bundled preset (or anything a user
  hand-authored in there) can never be removed through this channel. Without it the builder could
  only ever add to the preset list - a throwaway attempt had to be deleted from Explorer.
*/
ipcMain.handle('delete-custom-preset', async (event, name) => {
  const safe = sanitizePresetName(name);
  if (!safe || safe === PREVIEW_PRESET_NAME) return { ok: false, error: 'invalid-name' };
  const dir = path.join(usersPresetsDir(), safe);
  try {
    if (path.dirname(path.resolve(dir)) !== path.resolve(usersPresetsDir())) return { ok: false, error: 'outside-users-presets' };
    if (!managedPresetMarker(safe)) return { ok: false, error: 'not-generated-here' };
    // A background picture copied from a read-only file is read-only too.
    removeTreeForce(dir);
    gamePreset.removePreset(safe);
    movePresetAnchor(safe, '');
    invalidateNotificationPresetFolders();
    debug.log('[custom-preset] deleted ' + dir);
    return { ok: true, name: safe };
  } catch (err) {
    debug.log('[custom-preset] delete failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

/*
  Rename a preset the app installed. Same narrowness as deleting - the folder must sit directly under
  "Users Presets" and carry one of the app's own markers - plus the one thing a rename adds: the new
  name must be free, so a rename can never merge two presets or overwrite one.

  Only the folder moves. A preset's files never name the preset, so nothing inside has to be
  rewritten; what does have to follow is whichever notification setting pointed at the old name, and
  that is the renderer's job because it owns those menus.
*/
ipcMain.handle('rename-custom-preset', async (event, request = {}) => {
  const from = sanitizePresetName(request.from);
  const to = sanitizePresetName(request.to);
  if (!from || !to || from === PREVIEW_PRESET_NAME || to === PREVIEW_PRESET_NAME) return { ok: false, error: 'invalid-name' };
  if (from === to) return { ok: true, name: to };

  const source = path.join(usersPresetsDir(), from);
  const target = path.join(usersPresetsDir(), to);
  try {
    if (path.dirname(path.resolve(source)) !== path.resolve(usersPresetsDir())) return { ok: false, error: 'outside-users-presets' };
    if (path.dirname(path.resolve(target)) !== path.resolve(usersPresetsDir())) return { ok: false, error: 'outside-users-presets' };
    if (!managedPresetMarker(from)) return { ok: false, error: 'not-generated-here' };
    // Case-insensitive on Windows, so "Slate" to "slate" is the same folder and is allowed through.
    // A bundled preset holds its name too, or the renamed folder would hide it.
    const holder = findNotificationPresetFolder(to) || (fs.existsSync(target) ? target : '');
    if (holder && holder.toLowerCase() !== source.toLowerCase()) return { ok: false, error: 'name-taken' };
    fs.renameSync(source, target);
    gamePreset.renamePreset(from, to);
    movePresetAnchor(from, to);
    invalidateNotificationPresetFolders();
    debug.log('[custom-preset] renamed ' + source + ' -> ' + target);
    return { ok: true, name: to, from };
  } catch (err) {
    debug.log('[custom-preset] rename failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

// Render the design currently in the builder without saving it: write the scratch preset and hand
// its reserved name back, so the caller fires an ordinary test notification through it. Previewing
// used to require creating the preset first, which filled the preset list with throwaway attempts.
ipcMain.handle('preview-custom-preset', async (event, opts = {}) => {
  try {
    writeCustomPreset(PREVIEW_PRESET_NAME, opts);
    return { ok: true, name: PREVIEW_PRESET_NAME };
  } catch (err) {
    debug.log('[custom-preset] preview failed: ' + (err.message || err));
    return { ok: false, error: String(err.message || err) };
  }
});

/*
  Portable presets (.awpreset): export/import as a single self-contained package. The format lives
  in util/presetPackage.js; this side only resolves folders and drives the file dialogs.
*/

// Strict lookup for export: the preset folder must exist under that exact name. resolvePresetFolder
// is deliberately not reused, since its fallback to "Default" would silently export the wrong preset.
function findPresetFolder(name) {
  for (const root of [usersPresetsDir(), ...bundledPresetRoots()]) {
    const dir = path.join(root, name);
    if (fs.existsSync(path.join(dir, 'index.html'))) return dir;
  }
  return null;
}

/*
  The portable packages - .awpreset, .awtheme and the .san import - are a leaf: every one of them is
  an ipcMain handler and nothing here calls back into them. They live in presetLibrary.js and are
  handed what changes while the app runs as getters, so a theme applied later still reaches the
  overlay window that exists at that moment rather than the one open now.
*/
require('./presetLibrary.js').register({
  userData,
  debug,
  t,
  getConfig: () => configJS,
  getOverlayWindow: () => overlayWindow,
  isOverlayVisible: () => overlayVisible,
  currentThemePayload,
  usersPresetsDir,
  bundledPresetRoots,
  userSoundsDir,
  userPresetImagesDir,
  userPresetFontsDir,
  findPresetFolder,
  invalidateNotificationPresetFolders,
  resolveSquareGameLogo,
  writeCustomPreset,
});

// NOTE: overlay notifications are no longer rendered from an app-side WebSocket bridge. The Watchdog
// now spawns a `--wintype=notification` process for each overlay notification (see watchdog
// notification/toaster.js), so they appear with the main app closed; when the app is open the
// single-instance lock forwards the args to it via 'second-instance'. This avoids the duplicate that
// a still-listening bridge would cause and removes the "app must be open" requirement.

function checkResources() {
  function copyFolderRecursive(src, dst) {
    if (!fs.existsSync(src)) return;
    fs.mkdirSync(dst, { recursive: true });
    const entries = fs.readdirSync(src, { withFileTypes: true });
    for (const e of entries) {
      const srcPath = path.join(src, e.name);
      const dstPath = path.join(dst, e.name);
      if (e.isDirectory()) {
        copyFolderRecursive(srcPath, dstPath);
      } else {
        let shouldCopy = false;
        if (!fs.existsSync(dstPath)) shouldCopy = true;
        else {
          try {
            fs.accessSync(dstPath, fs.constants.W_OK);
            const srcStat = fs.statSync(srcPath);
            const dstStat = fs.statSync(dstPath);
            if (srcStat.size !== dstStat.size || srcStat.mtimeMs > dstStat.mtimeMs) shouldCopy = true;
          } catch {}
        }
        if (shouldCopy) fs.copyFileSync(srcPath, dstPath);
      }
    }
  }

  const resourcesPath = path.join(manifest.config.debug ? path.join(__dirname, '..') : path.join(process.resourcesPath, 'userData'));

  // Media/ is deliberately not copied any more: it held byte-identical duplicates of app/sounds/,
  // and no code path ever read <userData>/Media - notification sounds resolve against the bundled
  // app/sounds plus user-imported <userData>/sounds. An existing Media/ folder from an older install
  // is left in place rather than deleted; it is inert and the user owns that directory.
  // view/ is not copied either: the windows load it from app.asar, and an app rewriting HTML and
  // script files in AppData on every update is what Kaspersky's System Watcher rolls back.
  const source = path.join(resourcesPath, 'Source');
  copyFolderRecursive(source, path.join(userData, 'Source'));

  // Startup registration is user-controlled from Settings > General.
}

// ICONDIR: reserved, type, count, then 16 bytes per image, where a 0 width means 256. Only the PNG
// entries are collected, since that is the form addRepresentation takes as a data URL.
function readIcoPngFrames(file) {
  const frames = new Map();
  const buffer = fs.readFileSync(file);
  if (buffer.length < 6) return frames;
  const count = buffer.readUInt16LE(4);
  for (let i = 0; i < count; i += 1) {
    const at = 6 + i * 16;
    if (at + 16 > buffer.length) break;
    const width = buffer.readUInt8(at) || 256;
    const bytes = buffer.readUInt32LE(at + 8);
    const offset = buffer.readUInt32LE(at + 12);
    if (offset + bytes > buffer.length) continue;
    const data = buffer.subarray(offset, offset + bytes);
    if (data.length > 8 && data.readUInt32BE(0) === 0x89504e47) frames.set(width, data);
  }
  return frames;
}

/*
  The notification area asks for a 16x16 logical icon, which is 20 real pixels at 125% display
  scaling and 24 at 150%. nativeImage decodes an .ico as one 256x256 bitmap at scale factor 1, so
  the shell shrinks that single picture by 13x and the trophy comes out soft and grey. The file
  already carries a hand-sized frame for every scaling step, so each one is handed over as its own
  representation and Windows draws the pixels that were drawn for it.

  Every scale Windows offers needs an entry. A display at 175% asks for 28px, and with no
  representation at 1.75 Chromium falls back to the nearest one and resamples it - which is the
  blurry icon this function exists to prevent, appearing only on the machines whose scale is
  missing from the table.
*/
function trayIconImage(icoFile) {
  const frames = readIcoPngFrames(icoFile);
  const base = frames.has(16) ? nativeImage.createFromBuffer(frames.get(16), { scaleFactor: 1 }) : null;
  if (!base || base.isEmpty()) return null;
  for (const [scaleFactor, size] of [
    [1.25, 20],
    [1.5, 24],
    [1.75, 28],
    [2, 32],
    [2.25, 36],
    [2.5, 40],
    [3, 48],
  ]) {
    const frame = frames.get(size);
    if (!frame) continue;
    base.addRepresentation({ scaleFactor, dataURL: `data:image/png;base64,${frame.toString('base64')}` });
  }
  return base;
}

// System tray - the app lives here. Single left-click / "Open" shows the UI window; "Quit" is the only
// way to actually exit (it sets app.isQuiting so before-quit tears down the monitor).
let tray = null;

// Linux tray hosts (StatusNotifierItem) cannot read an .ico and scale the picture themselves; they
// also only open the menu on a click, so "Open AW Next" in that menu is the way in.
function linuxTrayImage() {
  return nativeImage.createFromPath(path.join(__dirname, '../resources/icon/icon.png')).resize({ width: 64, height: 64, quality: 'best' });
}

function installLinuxDesktopEntry() {
  require('../util/linuxDesktopEntry.js')
    .install({
      protocol: TOAST_PROTOCOL,
      iconSource: path.join(__dirname, '../resources/icon/icon.png'),
      args: process.defaultApp ? [app.getAppPath()] : [],
    })
    .then((r) =>
      debug.log(
        r.managedBy
          ? `[desktop-entry] ${r.detail}${r.changed ? `, the old ${r.file} removed` : ''}`
          : `[desktop-entry] ${r.file}${r.changed ? ' written' : ' up to date'}, ${TOAST_PROTOCOL}:// handler ${r.handler ? 'set' : `not set (${r.detail})`}`
      )
    )
    .catch((err) => debug.log(`[desktop-entry] failed: ${err.message || err}`));
  try {
    const link = require('../util/linuxCommandLink.js').refresh();
    if (link.foreign) debug.log(`[desktop-entry] ${link.file} is not a link, left alone`);
    else if (link.removed) debug.log(`[desktop-entry] ${link.file} removed: DroidDeck starts the app`);
    else if (link.changed) debug.log(`[desktop-entry] ${link.file} now points to ${process.env.APPIMAGE}`);
  } catch (err) {
    debug.log(`[desktop-entry] command link failed: ${err.message || err}`);
  }
}

/*
  Without a keyring, safeStorage on Linux only obfuscates (basic_text), so saved sign-ins are not
  really protected. Said once, and again if a keyring that was there goes away.
*/
async function settleLinuxKeyring() {
  const { safeStorage } = require('electron');
  const secret = await appSecretStore.ensureSecretAsync(userData, safeStorage);
  appSecretStore.useAsyncKeyring(secret);
  // The Watchdog was started without the key; it gets it now rather than on its next spawn.
  if (secret && monitorProc && monitorProc.connected) monitorProc.send({ appSecret: secret });
  await warnIfNoKeyring(!!secret && !appSecretStore.isObfuscatedOnly(userData));
}

async function warnIfNoKeyring(protectedKey) {
  const marker = path.join(userData, 'cfg', 'no-keyring-warned');
  try {
    const backend = require('electron').safeStorage.getSelectedStorageBackend();
    debug.log(`[secret] installation key ${protectedKey ? 'held by the secret service' : 'not protected'} (backend ${backend})`);
    if (protectedKey) {
      fs.rmSync(marker, { force: true });
      return;
    }
    if (fs.existsSync(marker)) return;
    debug.log(`[secret] no keyring (${backend}) - warning the user once`);
    const shown = await desktopNotifier().notify({
      title: t('no-keyring-title', 'Your sign-ins are not protected', 'Tes connexions ne sont pas protégées'),
      body: t(
        'no-keyring-body',
        "No keyring (GNOME Keyring or KWallet) answered, so saved sign-ins (Steam, Epic, Xbox, RetroAchievements, SteamGridDB) are stored without real encryption. Start your desktop's keyring and restart AW Next.",
        "Aucun trousseau (GNOME Keyring ou KWallet) n'a répondu : les connexions enregistrées (Steam, Epic, Xbox, RetroAchievements, SteamGridDB) sont stockées sans vrai chiffrement. Lance le trousseau de ton bureau puis redémarre AW Next."
      ),
    });
    // Unseen (no notification service), it is said again on a later start.
    if (!shown) return;
    fs.mkdirSync(path.dirname(marker), { recursive: true });
    fs.writeFileSync(marker, backend);
  } catch (err) {
    debug.log(`[secret] keyring check failed: ${err.message || err}`);
  }
}

const TRAY_ICON = path.join(__dirname, '../resources/icon/icon_tray.ico');
const TRAY_ICON_UPDATE = path.join(__dirname, '../resources/icon/icon_tray_update.ico');

/*
  While an offer waits the icon wears a dot, and a click on it or on the menu's first line opens the
  offer. That line was greyed out once, to look discreet, and read as broken (#244).
*/
let trayMenuOffer = null;
function rebuildTrayMenu() {
  if (!tray) return;
  const offered = currentUpdateStatus.phase === 'available' ? currentUpdateStatus.version : '';
  if (offered === trayMenuOffer) return; // the status is published on every download percent
  trayMenuOffer = offered;
  if (process.platform === 'win32' && fs.existsSync(TRAY_ICON) && fs.existsSync(TRAY_ICON_UPDATE)) {
    tray.setImage(offered ? TRAY_ICON_UPDATE : TRAY_ICON);
  }
  const updateItems = offered ? [{ label: updateAvailableLabel(offered), click: showUpdateOffer }, { type: 'separator' }] : [];
  const contextMenu = Menu.buildFromTemplate([
    ...updateItems,
    { label: t('open-achievement-watcher', 'Open AW Next', 'Ouvrir AW Next'), click: () => createMainWindow() },
    {
      label: t('restart-background-monitor', 'Restart background monitor', 'Redémarrer le moniteur en arrière-plan'),
      click: () => restartWatchdog(),
    },
    { type: 'separator' },
    {
      label: t('quit', 'Quit', 'Quitter'),
      click: () => {
        markUserQuit();
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(contextMenu);
}

function createTray() {
  if (tray) return tray;
  try {
    /*
      The tray has its own file (build/icon_tray.png -> icon_tray.ico, see build/generate-tray-icon.js),
      and it is handed over as a PATH rather than as a nativeImage on purpose.

      A nativeImage resolves to ONE bitmap, chosen by the scale factor of the display. The shell asks
      for the icon at more than one size though: the notification area draws it at 16 points, and the
      hidden-icons flyout at 24. Given a single 20px bitmap (16pt at 125%) the flyout has no choice
      but to stretch it to 30px, which is exactly the soft icon this file exists to avoid - while the
      28px and 32px frames sit unused inside the .ico. Passing the path lets Windows open the file and
      pick the frame that fits each context.

      The app icon stays the fallback so an install without the dedicated file still shows something.
    */
    const hasTrayIcon = fs.existsSync(TRAY_ICON);
    const iconPath = hasTrayIcon ? TRAY_ICON :path.join(__dirname, '../resources/icon/icon.ico');

    let image = null;
    if (!hasTrayIcon) {
      // The legacy app icon carries one 256x256 bitmap, so it does need the per-scale representations
      // assembled by hand; without them the shell shrinks that single picture by 13x.
      try {
        image = trayIconImage(iconPath);
      } catch (err) {
        debug.log(`[tray] icon frames unreadable, falling back to the whole file: ${err.message || err}`);
      }
      if (!image || image.isEmpty()) {
        debug.log(`[tray] no usable 16px PNG frame in ${path.basename(iconPath)}, drawing the whole file instead`);
        image = nativeImage.createFromPath(iconPath);
      }
    }
    if (process.platform === 'win32') tray = new Tray(image && !image.isEmpty() ? image : iconPath);
    else tray = new Tray(linuxTrayImage());
    tray.setToolTip('Achievement Watcher Next');
    trayMenuOffer = null;
    rebuildTrayMenu();
    const openFromTray = () => (trayMenuOffer ? showUpdateOffer() : createMainWindow());
    tray.on('click', openFromTray);
    tray.on('double-click', openFromTray);
    // The pointer reaches the icon before any click: time enough to start reading from the disk.
    if (process.platform === 'win32') {
      tray.on('mouse-enter', () => prefetchWindowFiles('tray-hover'));
      tray.on('mouse-move', () => prefetchWindowFiles('tray-hover'));
    }
    debug.log('[tray] created');
    if (process.platform === 'linux') {
      const trayHost = require('../util/linuxTrayHost.js');
      trayHost.hasStatusNotifierHost().then(async (visible) => {
        debug.log(`[tray] StatusNotifier host ${visible ? 'present' : 'missing (icon not shown)'}`);
        if (visible || !(await trayHost.waitForStatusNotifierHost())) return;
        // The item made before the host appeared registered with nobody: make it again.
        debug.log('[tray] StatusNotifier host appeared -> recreating the tray icon');
        if (tray) tray.destroy();
        tray = null;
        createTray();
      });
    }
  } catch (err) {
    debug.log(`[tray] failed to create: ${err.message || err}`);
  }
  return tray;
}

try {
  const gotSingleInstanceLock = app.requestSingleInstanceLock();
  if (!gotSingleInstanceLock) {
    // Without this line a launch that a stuck copy swallows leaves no trace at all (#301).
    debug.log('[instance] another copy of AW Next holds the single-instance lock: this launch hands over and quits');
    // As the unit it fails, so systemd starts it again to wait for the copy that won.
    if (process.platform === 'linux' && require('../util/linuxAutostart.js').runsAsUnit()) app.exit(1);
    else app.quit();
  } else {
  // Registered the first time the updater is actually used, not at boot - see getUpdater().
  registerUpdaterEvents = (autoUpdater) => {
    autoUpdater.on('checking-for-update', () => {
      debug.log('[updater] checking for updates');
      offlineCheckMessage = '';
      setUpdateStatus({ type: 'checking' });
    });
    autoUpdater.on('update-available', async (info) => {
      // The accepted download goes on: a second offer would stack another download on it.
      if (updateDownloading) {
        debug.log(`[updater] ${info.version} found while an update is downloading`);
        return;
      }
      const checkedAt = Date.now();
      // A manifest that names the running version, or an older one, is not an update however it got
      // here - answer it as "up to date" before anything reports an update or downloads an installer.
      if (updateGate.isBlockedAsNotNewer(info.version, app.getVersion(), configJS && configJS.general)) {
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
      // Claim the prompt BEFORE the first await. Checking here and setting the flag after
      // startEngines() let two checks landing in the same tick (the periodic check racing the Settings
      // button) both walk past the guard and stack two dialogs on the user.
      if (updatePromptOpen) {
        debug.log('[updater] a prompt is already open; ignoring duplicate update-available');
        return;
      }
      updatePromptOpen = true;
      try {
        try {
          await startEngines();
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
        const translations = await fetchLocalizedNotes(String((configJS && configJS.achievement && configJS.achievement.lang) || 'english'));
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
        if (updateGate.autoInstallEnabled(configJS && configJS.general, { offered: info.version, currentVersion: app.getVersion() })) {
          debug.log(`[updater] downloading ${info.version} on its own (automatic updates)`);
          updateOffer = offer;
          updateDownloading = true;
          updateAcceptedByUser = false;
          autoInstallInFlight = true;
          startUpdateDownload(info.version);
          if (manual) openUpdateWindow();
          return;
        }
        // On the nightly channel the window opens once a day at most (updateGate.isNightlyOfferedToday).
        if (updateChannel.channelOfVersion(info.version) === 'nightly') {
          await applyGeneralPatch(updateGate.nightlyOfferPatch()).catch((err) => debug.log(`[updater] could not record the nightly offer: ${err.message || err}`));
        }
        const answer = await askAboutUpdate(offer, { manual });
        if (answer === 'install') {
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
        } else if (answer === 'skip') {
          configJS.general.skippedVersion = info.version;
          await settingsJS.save(configJS, { keepMainOwnedKeys: false });
          debug.log(`[updater] version ${info.version} skipped by user`);
          closeUpdateOffer();
          setUpdateStatus({ type: 'reset' });
        } else {
          // "Later", and closing the window.
          await postponeUpdate(info.version);
          closeUpdateOffer();
          setUpdateStatus({ type: 'reset' });
        }
      } finally {
        updatePromptOpen = false;
      }
    });
    autoUpdater.on('update-not-available', (info) => {
      if (updateDownloading) return;
      debug.log(`[updater] current version is up to date (${info.version})`);
      manualUpdateResult = 'uptodate';
      // Without this the state machine stays on 'checking' and the title-bar chip shows "Checking..."
      // forever, since being up to date is the one outcome no other event follows.
      setUpdateStatus({ type: 'not-available' });
      if (manualUpdateCheckPending && tray) {
        manualUpdateCheckPending = false;
        try {
          tray.displayBalloon({
            iconType: 'info',
            title: t('achievement-watcher', 'AW Next'),
            content: t('up-to-date', 'You are already using the latest version ({version}).', 'Vous utilisez déjà la dernière version ({version}).', { version: info.version }),
          });
        } catch {}
      }
    });
    // The download can take minutes on a slow line and gives no sign of life otherwise: the window is
    // usually closed (tray daemon) and the app never says it is busy. Every surface that can show it -
    // the taskbar bar, the tray tooltip, the title-bar chip and Settings - is driven from the updater's
    // own byte counter through the shared status, which throttles the broadcast to whole percents.
    autoUpdater.on('download-progress', (progress) => {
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
    });
    // A download the user stopped is not a failure: leave no error on screen and no half state behind.
    autoUpdater.on('update-cancelled', (info) => {
      debug.log(`[updater] download of ${info && info.version} cancelled by the user`);
      updateDownloading = false;
      updateAcceptedByUser = false;
      clearUpdateDownloadProgress();
    });
    autoUpdater.on('error', (err) => {
      if (refreshingAcceptedOffer) return;
      const message = summarizeUpdaterError(err);
      if (isMissingLinuxFeed(err)) {
        debug.log(`[updater] the latest release has no Linux build (${message})`);
        autoUpdater.emit('update-not-available', { version: app.getVersion() });
        return;
      }
      // The recovery below re-runs downloadUpdate(), which only means anything while a download is
      // actually in flight. Outside one there is no update info to download and the retry can only
      // fail with "Please check update first", so a stray checksum error stays an ordinary error.
      if (isChecksumMismatchError(err) && updateDownloading) {
        if (checksumRetryInFlight) {
          // The retry's own downloadUpdate() rejection already goes through the catch block below;
          // this is electron-updater's duplicate 'error' emission for that same second failure.
          return;
        }
        checksumRetryInFlight = true;
        debug.log(`[updater] checksum mismatch (${message}); clearing the update cache and retrying the download once`);
        (async () => {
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
            await autoUpdater.downloadUpdate(token);
            updaterErrorNotified = false; // the retry succeeded; let a future failure notify again
          } catch (retryErr) {
            if (updateDownloadCancellation && updateDownloadCancellation.cancelled) return;
            await notifyChecksumRecoveryFailed(summarizeUpdaterError(retryErr), cacheDir);
          } finally {
            checksumRetryInFlight = false;
          }
        })();
        return;
      }
      notifyUpdateError(message);
    });
    autoUpdater.on('update-downloaded', async (info) => {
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
    });
  };
  // Nothing calls the updater before this point, but if that ever changes the listeners still land.
  if (updaterModule) registerUpdaterEvents(updaterModule.autoUpdater);

  /*
    The portable ZIP learns about a release like the installed app does, but cannot install it: the
    offer is the release page. Opening it counts as "Later", or the periodic check would ask again
    while the new archive is still downloading in the browser.
  */
  async function offerPortableUpdate(offer, manual) {
    const { version } = offer;
    const answer = await askAboutUpdate(offer, { manual });
    if (answer === 'skip') {
      configJS.general.skippedVersion = version;
      await settingsJS.save(configJS, { keepMainOwnedKeys: false });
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

  promptDownloadedUpdate = async function (info) {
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
  };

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
      if (autostart.runsAsUnit() && autostart.restartUnitWith(next, { args: ipc.startupArgs() })) {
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
    const silent = automatic || !!(configJS && configJS.general && configJS.general.silentUpdateInstall);
    setUpdateStatus({ type: 'installing', version: info.version });
    debug.log(`[updater] installing ${info.version} (${silent ? 'silent' : 'with the installer progress window'}${automatic ? ', automatic' : ''}) and restarting`);
    if (automatic) {
      try {
        const hidden = !(MainWin && !MainWin.isDestroyed() && MainWin.isVisible());
        await applyGeneralPatch(updateGate.autoInstallPatch(info.version, { hidden }));
      } catch (err) {
        debug.log(`[updater] could not note the automatic install: ${err.message || err}`);
      }
    } else if (tray) {
      try {
        tray.displayBalloon({
          iconType: 'info',
          title: t('achievement-watcher', 'AW Next'),
          content: t(
            'update-installing-detail',
            'Installing version {version}. AW Next closes and reopens on its own - this takes a few seconds.',
            'Installation de la version {version}. AW Next se ferme et se rouvre tout seul, cela prend quelques secondes.',
            { version: info.version }
          ),
        });
      } catch {}
    }
    // Long enough for the chip and the balloon to paint before the windows go away, short enough
    // that nobody experiences it as a hang. A failure to wait must never block the install.
    await new Promise((resolve) => setTimeout(resolve, INSTALL_HANDOVER_MS));
    if (updateIsSignedInstaller) {
      // Last look before the installer runs: the same file, byte for byte, still signed by a pinned key.
      const held = verifiedInstaller;
      const sameFile = held && path.normalize(String(getUpdater().installerPath || '')).toLowerCase() === path.normalize(held.file).toLowerCase();
      const checked = sameFile
        ? await checkPendingInstaller(held.file, held.digest)
        : { ok: false, reason: 'the installer to run is not the one that was verified' };
      if (!checked.ok) {
        await rejectPendingInstaller(held && held.file, checked.reason);
        return;
      }
    }
    try {
      if (process.platform === 'linux') installAppImageUpdate(info.version);
      else {
        // The installer reopens AW when it succeeds; when it gives up, this guard does.
        const hidden = !(MainWin && !MainWin.isDestroyed() && MainWin.isVisible());
        const alert = {
          title: t('update-failed-title', 'The update did not complete', "La mise à jour n'a pas abouti"),
          body: t(
            'update-guard-failed-body',
            'AW Next could not be started again after the update. Download the installer from the page that opens and run it: your games and settings are kept.',
            "AW Next n'a pas pu redémarrer après la mise à jour. Télécharge l'installateur sur la page qui s'ouvre et lance-le : tes jeux et tes réglages sont conservés."
          ),
          url: links.releases,
        };
        const logsDir = path.join(app.getPath('userData'), 'logs');
        const guarded = startInstallRelaunchGuard({ installer: getUpdater().installerPath, args: hidden ? ['--hidden'] : [], logsDir, alert });
        if (!guarded) debug.log('[updater] the relaunch guard could not start; the installer alone reopens AW');
        getUpdater().quitAndInstall(silent, true);
      }
    } catch (err) {
      // The installer could not be started at all: say so rather than sitting on "installing".
      notifyUpdateError(`could not start the installer: ${err.message || err}`);
    }
  }

  require('./quitGuard.js').dropWindowsOpenedWhileQuitting(app);
  bootMark('init');
  app
    .on('ready', async function () {
      bootMark('ready');
      ipc.window();
      applySessionHardening();
      // Startup-only init for the resident tray daemon (runs once, regardless of --hidden):
      // load config, copy resources, sync the login item, create the tray, then spawn/supervise the monitor.
      try {
        await startEngines();
      } catch (err) {
        debug.log('[startEngines] failed before startup sync: ' + err.message);
      }
      bootMark('config');
      logStartupDiagnostics();
      watchGpuHealth();
      try {
        checkResources();
      } catch (err) {
        debug.log('[checkResources] failed: ' + err.message);
      }
      bootMark('resources');
      // The window goes up before the rest of the startup work, not after it. Everything below runs
      // on this one thread - the login-item sync touches the registry, the stale-Watchdog sweep probes
      // its pipe and port - while the window is a separate process that spends its first second parsing
      // a page and loading its own modules. Opening it first overlaps the two instead of queueing
      // them; nothing below is needed to display a library.
      // The installer reopens the window after every update; an automatic one keeps a closed window closed.
      const autoInstalled = await takeAutoInstallNote();
      if (autoInstalled.startHidden) startupArgs.hidden = true;
      if (safeMode) startupArgs.hidden = false;
      const startupToast = parseToastActivation(process.argv);
      const startupSteps = parseStepsLink(process.argv);
      if (startupToast || startupSteps) startupArgs.hidden = false; // a toast or a gallery link must surface the window
      try {
        mainWindowShowInactive = mainWindowSurface.stayQuiet({ fromNotification: !!startupToast, gameRunning: isGameRunning() });
        parseArgs(startupArgs); // opens the window unless launched with --hidden
        openGameFromLaunchArgs(startupToast || startupArgs); // toast activation on a cold start
        importStepsFromLink(startupSteps);
      } catch (err) {
        debug.log('[startup] opening the window failed: ' + (err.message || err));
      }
      bootMark('window');
      if (!manifest.config.debug) {
        try {
          ipc.setStartWithWindows(configJS?.general?.startWithWindows !== false);
        } catch (err) {
          debug.log('[startup] failed to sync login item: ' + (err.message || err));
        }
      }
      createTray();
      if (autoInstalled.installed) announceAutoInstall(autoInstalled.installed);
      if (autoInstalled.failed) announceFailedAutoInstall(autoInstalled.failed);
      if (process.platform === 'linux' && !manifest.config.debug) installLinuxDesktopEntry();
      if (process.platform === 'linux') settleLinuxKeyring();
      if (safeMode) {
        debug.log('[safe-mode] startup monitor/background scans skipped');
      } else {
        if (!watchdogSwept) {
          watchdogSwept = true;
          // Sweep stale detached Watchdogs from older app versions once, before the first launch.
          // They would hold port 8082 / the single-instance lock and double-fire notifications.
          await killWatchdog();
        }
        launchWatchdog();
        scheduleBackgroundAutoFix(); // headless emulator auto-fix while the window stays closed
      }
      // Update checks (packaged builds only; electron-updater reads resources/app-update.yml),
      // account libraries, tool releases and the library's expired caches: one pass a minute after
      // start, then every six hours. Safe mode keeps only the update check.
      startRefreshPass();
      bootMark('monitor');
      if (process.platform === 'linux') forgetReplacedAppImage();
      debug.log(`[perf][boot] ${bootTimeline()}`);
      // Cap the per-appid icon cache off the startup critical path (LRU by access time, ~1 GiB
      // default; no-op when under cap).
      setTimeout(async () => {
        try {
          const { pruneIconCache } = require(path.join(__dirname, '../util/iconCache.js'));
          // A game started meanwhile keeps the disk: the cap waits for the next start.
          const r = isGameRunning() ? { stopped: true } : await pruneIconCache(dataLayout.iconCacheRoot(userData), undefined, { shouldStop: isGameRunning });
          if (r.stopped) debug.log('[iconCache] prune skipped: a game is running');
          else if (r.count > 0)
            debug.log(`[iconCache] pruned ${r.count} folder(s), freed ${(r.freed / 1048576).toFixed(0)}MB (was ${(r.before / 1048576).toFixed(0)}MB)`);
        } catch (err) {
          debug.log('[iconCache] prune skipped: ' + (err.message || err));
        }
      }, 15000);
      // Browser profiles an earlier session left in %TEMP%, even when no scrape runs this session (#295).
      setTimeout(() => require('../util/puppeteerBrowser.js').sweepProfilesInBackground({ log: (line) => debug.log(`puppeteer: ${line}`) }), 20000);
      setTimeout(() => {
        require(path.join(__dirname, '../util/storeHousekeeping.js'))
          .tidyUserDataStores(userData, { log: debug, nativeImage })
          .catch((err) => debug.log('[housekeeping] skipped: ' + (err.message || err)));
      }, STORE_HOUSEKEEPING_DELAY_MS);
    })
    .on('window-all-closed', function () {
      // Resident tray daemon: do NOT quit when the window closes - the tray + background monitor stay
      // alive. The app exits only via the tray "Quit" item.
    })
    .on('web-contents-created', (event, contents) => {
      // Default-deny popups for every window (overlay, notification presets, hidden scrape window).
      // MainWin overrides this right after creation with its own handler that routes http(s) links
      // to the OS browser. (Replaces the dead 'new-window' listener - removed in Electron 22.)
      contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    })
    .on('second-instance', async (event, argv) => {
      // A second launch (user re-running the exe, e.g. from the Start menu while it sits hidden in
      // the tray) should surface the UI window.
      debug.log(`[second-instance] argv=${JSON.stringify(argv || [])}`);
      const args = readWindowArgs(argv.slice(1));
      // A desktop shortcut running `--toggle-overlay` reaches the overlay whatever window has the
      // focus, which the global shortcut cannot do while a native Wayland window holds it.
      if (args['toggle-overlay']) {
        notifyMonitorOverlayHotkey();
        return;
      }
      if (args['fake-update'] && !app.isPackaged) {
        offerFakeUpdate(String(args['fake-update'])).catch((err) => debug.log(`[updater] fake offer failed: ${err.message || err}`));
        return;
      }
      // A toast click re-launches the exe with the achievement-watcher:// URI: surface the window
      // and open the game page even when a first instance was already running.
      const toast = parseToastActivation(argv);
      mainWindowShowInactive = mainWindowSurface.stayQuiet({ fromNotification: !!toast, gameRunning: isGameRunning() });
      if ((args['wintype'] || 'main') === 'main') createMainWindow();
      else parseArgs(args);
      openGameFromLaunchArgs(toast || args);
      importStepsFromLink(parseStepsLink(argv));
    })
    .on('before-quit', function () {
      // Resident tray daemon: the monitor is our supervised child, so terminate it on a real quit
      // instead of leaking a background process. app.isQuiting also disables the respawn supervisor.
      app.isQuiting = true;
      clearTimeout(monitorRespawnTimer);
      // A software clip still waiting for its last seconds is written from what it holds (Linux).
      if (cachedLinuxSouvenirs) cachedLinuxSouvenirs.stop();
      // Hand the overlay shortcut back to the system: nothing is left to act on it, and holding it
      // would deny the combination to whatever the user opens next.
      unregisterOverlayHotkey();
      if (monitorProc) {
        debug.log('[monitor] terminating monitor child on quit');
        try {
          monitorProc.kill();
        } catch {}
        monitorProc = null;
      }
      // A browser still open at quit (tray, update relaunch) would leave its profile in %TEMP% for good.
      try {
        require('../util/puppeteerBrowser.js').disposeBrowsersSync();
      } catch {}
    });
  }
} catch (err) {
  dialog.showErrorBox(
    t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'),
    `${t('failed', 'Failed.', 'Échec.')}\n${err}`
  );
  app.quit();
}
