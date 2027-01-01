'use strict';
const rendererScriptStartedAt = performance.now();
const { ipcRenderer } = require('electron');

/*
  Electron 44 stopped exposing the clipboard module to renderers, so `require('electron').clipboard`
  is undefined here and every copy button threw instead of copying. The main process still has it.
*/
// Resolves to whether the text actually reached the clipboard: another process can hold it open,
// and a button that ticks anyway teaches people to paste something that was never copied.
function copyText(text) {
  return ipcRenderer.invoke('clipboard:write-text', String(text ?? '')).then(
    (written) => written === true,
    (err) => {
      debug.log(`[clipboard] copy failed => ${err && err.message ? err.message : err}`);
      return false;
    }
  );
}

// createMainWindow hands these over as switches, so the three things this file needs before it can
// even open its log cost nothing. Asking over synchronous IPC blocks this thread until the main
// process answers, and at startup that process is busy with the work that opened this window.
function windowSwitch(name) {
  const prefix = `--${name}=`;
  const found = process.argv.find((argument) => argument.startsWith(prefix));
  return found ? found.slice(prefix.length) : '';
}

let userDataPath = null;
function getUserDataPath() {
  if (userDataPath) return userDataPath;
  userDataPath = windowSwitch('userDataPath') || ipcRenderer.sendSync('get-user-data-path-sync');
  return userDataPath;
}
const os = require('os');
const fs = require('fs');
const { pathToFileURL } = require('url');
const args_split = require('argv-split');
const { cssUrl, cssUrlValue } = require(path.join(appPath, 'util/cssUrl.js'));
const appToolCaches = require(path.join(appPath, 'util/toolCaches.js'));
const portSources = require(path.join(appPath, 'util/portSources.js'));
const { focusAchievementRow } = require(path.join(appPath, 'util/achievementFocus.js'));
const { applyUpdateChip } = require(path.join(appPath, 'util/updateChipView.js'));
const { splitLaunchArgs } = require(path.join(appPath, 'util/launchArgs.js'));
const { iconCacheDir: appIconCacheDir } = require(path.join(appPath, 'util/dataLayout.js'));
const { removeTreeForce, renameRetry } = require(path.join(appPath, 'util/replaceFile.js'));
const windowsShellLaunch = require(path.join(appPath, 'util/windowsShellLaunch.js'));
const linuxGameLaunch = require(path.join(appPath, 'util/linuxGameLaunch.js'));
const recompLauncher = require(path.join(appPath, 'util/recompLauncher.js'));
const longshotPort = require(path.join(appPath, 'parser/longshotPort.js'));
const { appHosts } = require(path.join(appPath, 'util/appHosts.js'));
const { openExternalSafe } = require(path.join(appPath, 'util/externalLink.js'));
const steamClientLinks = require(path.join(appPath, 'util/steamClientLinks.js'));
const gameHealthInterfaceMode = require(path.join(appPath, 'util/interfaceMode.js'));
// oxlint-disable-next-line no-unused-vars -- read by ui/gameHealthPanel.js through the renderer's shared global scope.
const notificationPreset = require(path.join(appPath, 'util/notificationPreset.js'));
const gameNotificationPreset = require(path.join(appPath, 'util/gamePreset.js'));
gameNotificationPreset.setUserDataPath(getUserDataPath());

// DOM id for an achievement row icon, built once here so the row markup and the icon preload
// pass stay byte-identical.
function achievementIconId(name) {
  return String(name)
    .replace(/\s+/g, '_')
    .replace(/[^\w-]/g, '');
}

// Simple and Advanced read the same report; only wording and list length differ, never a state,
// level or offered repair. What Simple omits is still shown in Technical details.
function interfaceIsSimple() {
  return gameHealthInterfaceMode.isSimple(gameHealthInterfaceMode.resolve(app.config));
}

const args = require('minimist');
const moment = require('moment');
const { spawn } = require('child_process');
const humanizeDuration = require('humanize-duration');
const settings = require(path.join(appPath, 'settings.js'));
settings.setUserDataPath(getUserDataPath());
const achievements = require(path.join(appPath, 'parser/achievements.js'));
const scanScope = require(path.join(appPath, 'parser/scanScope.js'));
const userdatapath = getUserDataPath();
const isDevSwitch = windowSwitch('isDev');
const isDev = isDevSwitch ? isDevSwitch === 'true' : ipcRenderer.sendSync('win-isDev') === true;
achievements.initDebug({ isDev, userDataPath: userdatapath });
if (achievements.setEmulatorFixedHandler) {
  achievements.setEmulatorFixedHandler((game) => {
    try {
      ipcRenderer.send('emulator-fixed-notify', game);
    } catch (err) {
      if (debug) debug.log(`[emulator-fixed] notify bridge failed => ${formatErr(err)}`);
    }
  });
}
// The library scan reads thousands of folders synchronously, so it runs in a process of its own and
// this window stays responsive. `achievements` above is its fallback and answers its events. After a
// scan that process holds 150 MB or more doing nothing, so it stops after a quiet minute; the
// 3-minute new-install check compares the folders from here and starts it only for real work.
const SCAN_HOST_IDLE_MS = 60 * 1000;
const scanHost = require(path.join(appPath, 'util/scanHost.js')).createScanHost({
  local: achievements,
  userDataPath: userdatapath,
  isDev,
  secret: () => ipcRenderer.sendSync('get-app-secret'),
  invoke: (channel, ...rest) => ipcRenderer.invoke(channel, ...rest),
  send: (channel, ...rest) => ipcRenderer.send(channel, ...rest),
  log: (line) => debug.log(line),
  idleMs: SCAN_HOST_IDLE_MS,
  checkFoldersWithoutHost: true,
});
const blacklist = require(path.join(appPath, 'parser/blacklist.js'));
const userDir = require(path.join(appPath, 'parser/userDir.js'));
const libraryDirs = require(path.join(appPath, 'parser/libraryDirs.js'));
const goldberg = require(path.join(appPath, 'parser/goldberg.js'));
const winHosts = require(path.join(appPath, 'util/winHosts.js'));
const awManagedConfig = require(path.join(appPath, 'util/awManagedConfig.js'));
const gbeBackup = require(path.join(appPath, 'util/gbeBackup.js'));
const crackReplace = require(path.join(appPath, 'util/crackReplace.js'));
const neverStarted = require(path.join(appPath, 'util/neverStarted.js'));
const gameSaveKeep = require(path.join(appPath, 'util/gameSaveKeep.js'));
const repairJournal = require(path.join(appPath, 'util/repairJournal.js'));
// oxlint-disable-next-line no-unused-vars -- read by ui/gameHealthPanel.js through the renderer's shared global scope; removing it breaks the Game Health panel.
const crackLoaderDetect = require(path.join(appPath, 'util/crackLoaderDetect.js'));
const gbeInstaller = require(path.join(appPath, 'parser/gbeInstaller.js'));
const uplayR2 = require(path.join(appPath, 'parser/uplayR2.js'));
const contextMenuListings = require(path.join(appPath, 'util/dirCache.js'));
// oxlint-disable-next-line no-unused-vars -- read by ui/uplayRepair.js through the renderer's shared global scope.
const ubisoftOfficial = require(path.join(appPath, 'parser/ubisoftOfficial.js'));
const uplayR2Installer = require(path.join(appPath, 'parser/uplayR2Installer.js'));
// oxlint-disable-next-line no-unused-vars -- used by ui/gameHealthPanel.js through the renderer's shared global scope.
const gogUniverseLan = require(path.join(appPath, 'parser/gogUniverseLan.js'));
const steamParser = require(path.join(appPath, 'parser/steam.js'));
const exeList = require(path.join(appPath, 'parser/exeList.js'));
const manualUnlock = require(path.join(appPath, 'parser/manualUnlock.js'));
const achievementSteps = require(path.join(appPath, 'parser/achievementSteps.js'));
achievementSteps.setUserDataPath(getUserDataPath());
const achievementStepsView = require(path.join(appPath, 'util/achievementStepsView.js'));
const { completionPercent } = require(path.join(appPath, 'util/completionPercent.js'));
const achievementGroups = require(path.join(appPath, 'util/achievementGroups.js'));
const achievementPins = require(path.join(appPath, 'parser/achievementPins.js'));
achievementPins.setUserDataPath(getUserDataPath());
const manualGames = require(path.join(appPath, 'parser/manualGames.js'));
manualGames.setUserDataPath(getUserDataPath());
const exeDetect = require(path.join(appPath, 'parser/exeDetect.js'));
const installState = require(path.join(appPath, 'parser/installState.js'));
const exeHints = require(path.join(appPath, 'parser/exeHints.js'));
const exeDiskSearch = require(path.join(appPath, 'parser/exeDiskSearch.js'));
const gameIndex = require(path.join(appPath, 'parser/gameIndex.js'));
const PlaytimeTracking = require(path.join(appPath, 'parser/playtime.js'));
const playtimeInput = require(path.join(appPath, 'util/playtimeInput.js'));
const progressMute = require(path.join(appPath, 'parser/progressMute.js'));
progressMute.setUserDataPath(getUserDataPath());
const notificationHealth = require(path.join(appPath, 'parser/notificationHealth.js'));
notificationHealth.setUserDataPath(getUserDataPath());
const achievementReset = require(path.join(appPath, 'parser/achievementReset.js'));
const { REASON: resetReason } = require(path.join(appPath, 'util/achievementResetTargets.js'));
const achievementRelock = require(path.join(appPath, 'parser/achievementRelock.js'));
const achievementResetMany = require(path.join(appPath, 'parser/achievementResetMany.js'));
const librarySelection = require(path.join(appPath, 'util/librarySelection.js'));
const forgetGame = require(path.join(appPath, 'util/forgetGame.js'));
achievementReset.setUserDataPath(getUserDataPath());
const emulatorSourceOverride = require(path.join(appPath, 'parser/emulatorSourceOverride.js'));
emulatorSourceOverride.setUserDataPath(getUserDataPath());
const appidOverride = require(path.join(appPath, 'parser/appidOverride.js'));
appidOverride.setUserDataPath(getUserDataPath());
const gameTitle = require(path.join(appPath, 'util/gameTitle.js'));
gameTitle.setUserDataPath(getUserDataPath());
const schemaLanguage = require(path.join(appPath, 'parser/schemaLanguage.js'));
const achievementListChoice = require(path.join(appPath, 'parser/achievementListChoice.js'));
const steamLanguageList = require(path.join(appPath, 'locale/steam.json'));
schemaLanguage.setUserDataPath(getUserDataPath());
const l10n = require(path.join(appPath, 'locale/loader.js'));
const appInterpolate = require(path.join(appPath, 'locale/t.js')).interpolate;
const coverStore = require(path.join(appPath, 'util/coverStore.js'));
const coverFit = require(path.join(appPath, 'util/coverFit.js'));
const { steamAppidOf } = require(path.join(appPath, 'util/platformId.js'));
const { helpLinks } = require(path.join(appPath, 'util/gameLinks.js'));
const sourceIdentity = require(path.join(appPath, 'util/sourceIdentity.js'));
const platformGroups = require(path.join(appPath, 'util/platformGroups.js'));
const platformOverrideStore = require(path.join(appPath, 'util/platformOverrideStore.js'));
const gameIconStore = require(path.join(appPath, 'util/gameIconStore.js'));
const backgroundStore = require(path.join(appPath, 'util/backgroundStore.js'));
const profileBannerStore = require(path.join(appPath, 'util/profileBannerStore.js'));
const localIcons = require(path.join(appPath, 'util/localIcons.js'));
const uninstall = require(path.join(appPath, 'util/uninstall.js'));
const apiCheckBypass = require(path.join(appPath, 'parser/apiCheckBypass.js'));
const { calculateLibraryStats, calculateDetailedLibraryStats, sortGroups } = require(path.join(appPath, 'util/libraryStats.js'));
const { playtimeEntryOf, playtimeTotals, sortPlaytimeList, filterPlaytimeList, nextPlaytimeSort } = require(path.join(appPath, 'util/playtimeList.js'));
const rarityCache = require(path.join(appPath, 'util/rarity.js'));
const rarityPrefetch = require(path.join(appPath, 'util/rarityPrefetch.js'));
const { resolveGameRarityContext } = rarityCache;
const { growingList } = require(path.join(appPath, 'util/growingList.js'));
const { calculateTrophyStats, gamePoints, pointsOfRow, rateIn, listUnlockedByRarity, platinumEarnedAt, gradeBreakdown, sumGradeBreakdowns } = require(path.join(appPath, 'util/trophyStats.js'));
const { levelFor, rankFor, POINTS, RAREST_POINTS, GOLD_MAX_PERCENT, SILVER_MAX_PERCENT } = require(path.join(appPath, 'util/profileLevel.js'));
const { derivedPlatinumRate } = require(path.join(appPath, 'util/platinumRate.js'));
const platinumLike = require(path.join(appPath, 'util/platinumLike.js'));
const platinumScope = require(path.join(appPath, 'util/platinumScope.js'));
const soloCounts = require(path.join(appPath, 'util/soloCounts.js'));
const soloPlatinum = require(path.join(appPath, 'parser/soloPlatinum.js'));
soloPlatinum.setUserDataPath(getUserDataPath());
const rarityTiers = require(path.join(appPath, 'util/rarityTiers.js'));
const librarySnapshot = require(path.join(appPath, 'util/librarySnapshot.js'));
const machineTranslation = require(path.join(appPath, 'util/machineTranslation.js'));
const stylizedArtwork = require(path.join(appPath, 'util/stylizedArtwork.js'));
const libraryReuse = require(path.join(appPath, 'util/libraryReuse.js'));
const libraryRevalidate = require(path.join(appPath, 'util/libraryRevalidate.js'));
const { createFolderWatch } = require(path.join(appPath, 'util/folderWatch.js'));
const artFallback = require(path.join(appPath, 'util/artFallback.js'));
const { createViewportWork } = require(path.join(appPath, 'util/viewportWork.js'));
const perfTrace = require(path.join(appPath, 'util/perfTrace.js'));
const libraryLayout = require(path.join(appPath, 'util/libraryLayout.js'));
const libraryChrome = require(path.join(appPath, 'util/libraryChrome.js'));
const libraryFilter = require(path.join(appPath, 'util/libraryFilter.js'));
const intlFormat = require(path.join(appPath, 'util/intlFormat.js'));
const { parseUnlockTimeSeconds } = require(path.join(appPath, 'util/unlockTime.js'));
const counterUnit = require(path.join(appPath, 'util/counterUnit.js'));
const links = require(path.join(appPath, 'util/links.js'));
const { localeText } = require(path.join(appPath, 'locale/t.js'));
const { setLabel } = require(path.join(appPath, 'locale/labels.js'));
// `t` and `escapeHtml` come from ui/settings.js; classic scripts share their lexical scope.
let debug = new (require(path.join(appPath, 'util/logger.js')))({
  console: isDev,
  file: path.join(userdatapath, `logs/${windowSwitch('appName') || ipcRenderer.sendSync('get-app-name-sync')}.log`),
});
// Started now, so the scan host's modules load while this window builds itself.
scanHost.warm();

// This opening's steps, counted from the anchor the main process wrote its own line against.
const { createTimeline, openingTitle } = require(path.join(appPath, 'util/openingTimeline.js'));
const { createCoverTally } = require(path.join(appPath, 'util/coverTally.js'));
const windowOpeningId = Number(windowSwitch('openingId')) || 0;
const windowTimeline = createTimeline({
  title: openingTitle(windowOpeningId, 'renderer'),
  anchor: windowOpeningId ? Number(windowSwitch('openedAt')) : NaN,
  log: (line) => debug.log(line),
  until: ['covers ready'],
});
windowTimeline.mark('modules loaded');
// The cover batch of the running onStart: the first one belongs to the opening, later ones to scans.
let libraryCoverBatch = null;
let libraryCoverBatches = 0;

if (isDev)
  debug.log(
    `[perf] renderer modules loaded in ${(performance.now() - rendererScriptStartedAt).toFixed(0)}ms ` +
      `(${rendererScriptStartedAt.toFixed(0)}ms of page time before app.js)`
  );

// Keep otherwise-silent renderer failures in the log.
window.addEventListener('unhandledrejection', (e) => {
  try {
    debug.error(`[unhandledrejection] ${(e.reason && e.reason.stack) || e.reason}`);
  } catch {}
});
// Chromium's benign "ResizeObserver loop..." warning reaches window.onerror with no Error/stack,
// so unfiltered it was the only thing landing at ERROR level in an otherwise-clean exported log.
const BENIGN_WINDOW_ERRORS = [/^ResizeObserver loop /i];

window.addEventListener('error', (e) => {
  try {
    const message = String(e.message || '');
    if (!e.error && BENIGN_WINDOW_ERRORS.some((pattern) => pattern.test(message))) return;
    debug.error(`[window.error] ${(e.error && e.error.stack) || e.message}`);
  } catch {}
});

// A link from util/gameLinks.js: the Steam pages go through the client when it runs.
function openHelpLink(link) {
  if (link.steam) return openSteamTarget(link.steam === 'hub' ? steamClientLinks.steamGameHubUrl : steamClientLinks.steamStoreUrl, link.appid);
  if (link.url) remote.shell.openExternal(link.url);
}

// Opens the Steam target in the client if running, else the web page. Checked fresh on every
// click, never cached: Steam can start or quit while the app stays open.
async function openSteamTarget(build, appid) {
  let running = false;
  try {
    running = !!(await ipcRenderer.invoke('steam:is-running'));
  } catch {
    // Without a response, fall back to the browser: a web page always opens, a steam:// link does not.
  }
  const url = build(appid, { clientRunning: running });
  if (url) remote.shell.openExternal(url);
}

// Settings > General, off by default: once a game is started from here the window goes to the tray,
// and stays there when the game ends.
function hideToTrayAfterLaunch() {
  if (app.config && app.config.general && app.config.general.minimizeToTrayOnPlay === true) ipcRenderer.send('main-window-hide-to-tray');
}

// Hands a Linux launcher URI (steam://, lutris:, heroic://) to the desktop; it fails when that
// launcher is not installed, which is worth saying rather than leaving the click unanswered.
async function openLinuxLaunchUri(plan) {
  debug.log(`[launch] ${plan.launcher}: ${plan.url}`);
  try {
    await linuxGameLaunch.openUri(plan.url);
    hideToTrayAfterLaunch();
  } catch (err) {
    debug.warn(`[launch] ${plan.url} => ${formatErr(err)}`);
    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'error',
      title: t('launch-failed', 'Launch failed', 'Échec du lancement'),
      message: t('could-not-start-the-game', 'Could not start the game.', 'Impossible de démarrer le jeu.'),
      detail: `${plan.url}\n${formatErr(err)}`,
    });
  }
}

const gameElements = new Map();
// What each tile on screen was built from (see renderGame), kept across a background rescan.
const libraryTileSignatures = new Map();
let gameList = [];
let libraryArtwork = createViewportWork();
let coverRecoveryInstance = null;
// Lazy: the user data path is known once the window is up. Under steam_cache, so Clear caches empties it.
function coverRecovery() {
  if (!coverRecoveryInstance) {
    const { createCoverRecovery, createCoverMissStore } = require(path.join(appPath, 'util/coverRecovery.js'));
    coverRecoveryInstance = createCoverRecovery({
      store: createCoverMissStore({ file: path.join(getUserDataPath(), 'steam_cache', 'cover_misses.json') }),
    });
  }
  return coverRecoveryInstance;
}
let artworkLoadGeneration = 0;

ipcRenderer.on('artwork-caches-cleared', () => {
  artworkLoadGeneration += 1;
  coverRecovery().clear();
  reloadCoverOverrides();
  document.querySelectorAll('#game-list .header').forEach((header) => {
    header.style.background = 'none';
    setLibraryArtworkFeedback($(header), 'clear');
  });
});
let profileStatsAnimationTimer = null;

// A resize snaps the grid straight to its new column count; a per-card reposition animation was
// tried and cost too much for 200+ tiles. Dipping the panel's opacity while resizing reads better,
// and once it settles on another column count only the tiles in view fall into place, in a wave.
let resizeSettleTimer = null;
let reflowCleanupTimer = null;
// The count before a resize cannot be read from inside it (the resize event comes after the new
// layout), so it is remembered when the last one settled, or at the first click or focus.
let libraryColumns = 0;
const REFLOW_STEP_MS = 30;
const REFLOW_MAX_STEPS = 10;
// The CSS animation's 340 ms, plus a margin.
const REFLOW_ANIMATION_MS = 400;

// 0 while a game page hides the library: a grid that is not rendered has no tracks to count.
function libraryGridColumns() {
  const grid = document.querySelector('#game-list ul');
  return grid && grid.offsetParent ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 0;
}

const rememberLibraryColumns = () => {
  if (!libraryColumns) libraryColumns = libraryGridColumns();
};
window.addEventListener('pointerdown', rememberLibraryColumns, { passive: true, capture: true });
window.addEventListener('focus', rememberLibraryColumns);

// force: the tiles changed shape (another view) even where the column count did not.
function playLibraryReflow(force = false) {
  const list = document.getElementById('game-list');
  const columns = libraryGridColumns();
  if (!list || !columns) return;
  const changed = libraryColumns > 0 && columns !== libraryColumns;
  libraryColumns = columns;
  if (!(changed || force) || document.hidden) return;
  const view = list.getBoundingClientRect();
  const tiles = [];
  for (const tile of list.querySelectorAll('ul > li')) {
    const box = tile.getBoundingClientRect();
    if (box.top > view.bottom) break;
    if (box.bottom > view.top && box.width > 0) tiles.push([tile, box]);
  }
  if (!tiles.length) return;
  const [, firstBox] = tiles[0];
  list.classList.remove('is-reflowing');
  for (const [tile, box] of tiles) {
    const step = Math.round((box.top - firstBox.top) / firstBox.height) + Math.round((box.left - firstBox.left) / firstBox.width);
    tile.style.setProperty('--reflow-step', Math.min(step, REFLOW_MAX_STEPS));
    tile.setAttribute('data-reflow', '');
  }
  void list.offsetWidth;
  list.classList.add('is-reflowing');
  clearTimeout(reflowCleanupTimer);
  reflowCleanupTimer = setTimeout(() => {
    list.classList.remove('is-reflowing');
    for (const [tile] of tiles) {
      tile.removeAttribute('data-reflow');
      tile.style.removeProperty('--reflow-step');
    }
  }, REFLOW_ANIMATION_MS + REFLOW_STEP_MS * REFLOW_MAX_STEPS);
}

window.addEventListener(
  'resize',
  () => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    document.body.classList.add('is-resizing');
    clearTimeout(resizeSettleTimer);
    resizeSettleTimer = setTimeout(() => {
      document.body.classList.remove('is-resizing');
      playLibraryReflow();
    }, 160);
  },
  { passive: true }
);

// Recomputing the profile summary per streamed game was quadratic on a large library. Streamed
// repaints are throttled to ~one a frame; explicit callers (batch paint, end-of-scan) never are.
const PROFILE_STATS_MIN_INTERVAL_MS = 120;
// And never more than a tenth of the time: over 1,600 games one repaint costs 14 ms.
const PROFILE_STATS_COST_RATIO = 10;
let nextProfileStatsAt = 0;
let profileStatsNodes = null;
function profileStatsElements() {
  if (profileStatsNodes && profileStatsNodes.stats.length && document.contains(profileStatsNodes.stats[0])) {
    return profileStatsNodes;
  }
  const stats = $('#user-info .info .stats');
  const dist = $('#user-info .completion-dist');
  profileStatsNodes = { stats, data: stats.find('li span.data'), dist, distFill: dist.find('.fill') };
  return profileStatsNodes;
}

function renderProfileStats(stats, { animate = false } = {}) {
  // With the trophy row on, the platinum count already says how many games are complete, so the
  // second number becomes the plain game count.
  const trophies = trophiesEnabled();
  const values = [String(stats.totalUnlocked), trophies ? String(stats.total) : `${stats.completed}/${stats.total}`, String(stats.average)];
  $('#profile-completion-average').attr('data-scope', completionScopeText(stats.started));
  const nodes = profileStatsElements();
  setLabel(document.getElementById('profile-games-label'), trophies ? 'profileChips.games' : 'profileChips.perfectGames');
  nameCompactChips();
  const pending = $('#home').hasClass('library-pending');
  let changed = false;
  nodes.data.each(function (index) {
    // Compared with where the number is going, not with the one shown mid-roll.
    if ((this.dataset.countTarget ?? this.textContent) === values[index]) return;
    this.dataset.countTarget = values[index];
    // Hidden behind the placeholders, a rolling number only costs a layout of the library per step.
    if (pending) this.textContent = values[index];
    else window.awCountUp.countTo(this, values[index]);
    changed = true;
  });

  nodes.distFill.css('width', stats.average + '%');
  nodes.dist.attr('title', formatPercentValue(stats.average));

  const statsEl = nodes.stats;
  if (!animate || !changed || !statsEl.length) return;
  statsEl.removeClass('is-updating');
  void statsEl[0].offsetWidth;
  statsEl.addClass('is-updating');
  clearTimeout(profileStatsAnimationTimer);
  profileStatsAnimationTimer = setTimeout(() => statsEl.removeClass('is-updating'), 220);
}

// The profile numbers describe what the library shows, so they follow the active collection.
function libraryScopeGames() {
  return window.awCollections ? window.awCollections.scopeGames(gameList) : gameList;
}

function refreshProfileStats({ animate = false } = {}) {
  const installedOnly = installedOnlyEnabled();
  const countAllGames = app.config?.achievement?.profileCountAllGames === true;
  renderProfileStats(calculateLibraryStats(libraryScopeGames().map(countedGame), { installedOnly, isStarted: hasBeenLaunched, countAllGames }), { animate });
  renderProfileTrophies(installedOnly);
}

function completionScopeText(count) {
  return t(
    'profile-completion-scope',
    'Average over the {count} games you have launched or unlocked an achievement in.',
    'Moyenne sur les {count} jeux lancés ou avec au moins un succès.',
    { count: formatCount(count) }
  );
}

/*
  Trophy showcase (util/trophyStats.js does the counting).

  "Launched" comes from the playtime registry the tiles already read while they are built, so the
  header never pays for a second read per game. Global rates come from the rarity sidecars the game
  view and the parsers write; each is read once and kept, and a game whose rates arrive later drops
  its entry through forgetTrophyRates().
*/
const launchedGames = new Map();

function rememberLaunched(appid, playtime) {
  launchedGames.set(String(appid), Number(playtime && playtime.playtime) > 0 || Number(playtime && playtime.lastplayed) > 0);
}

function hasBeenLaunched(game) {
  const key = String(game.appid);
  if (!launchedGames.has(key)) {
    let playtime = null;
    try {
      playtime = PlaytimeTracking.readSync(game.appid);
    } catch {
      /* no counter: never launched through the app */
    }
    rememberLaunched(game.appid, playtime);
  }
  return launchedGames.get(key);
}

function trophyRarityContext(game) {
  const context = resolveGameRarityContext(game);
  if (!context || context.kind === 'xbox') return context;
  const cacheId = context.kind === 'steam-bridge' ? context.cacheId : context.kind === 'emulator' ? game.appid : context.appid;
  return cacheId ? { ...context, cacheId: String(cacheId) } : null;
}

const trophyRates = new Map();

function trophyRarityOf(game) {
  const context = trophyRarityContext(game);
  if (!context) return null;
  // Xbox PC keeps each rate on its schema entry; there is no sidecar to read.
  if (context.kind === 'xbox') {
    const rates = new Map();
    for (const a of game.achievement.list || []) {
      if (a && a.rarityPct != null && Number.isFinite(Number(a.rarityPct))) rates.set(String(a.name), Number(a.rarityPct));
    }
    return rates;
  }
  if (!trophyRates.has(context.cacheId)) {
    const entries = rarityCache.readRarityCacheEntries(context.cacheId);
    trophyRates.set(context.cacheId, new Map(entries.map((entry) => [String(entry && entry.name), entry && entry.percent])));
  }
  return trophyRates.get(context.cacheId);
}

window.forgetTrophyRates = (cacheId) => {
  if (trophyRates.delete(String(cacheId))) {
    refreshProfileStats();
    repaintPoints();
  }
};

/*
  A game that was never opened has no rates on disk, so every unlock in it would count as bronze.
  Games with an unlock and no sidecar get theirs fetched once per session, one at a time and well
  after startup: the same request, into the same sidecar, as the game view makes when it opens.
*/
const TROPHY_PREFETCH_DELAY_MS = 8000;
const trophyPrefetchTried = new Set();
const exophaseMisses = rarityPrefetch.createExophaseMissStore();
let trophyPrefetchTimer = null;
let trophyPrefetchRunning = false;

function scheduleTrophyRarityPrefetch() {
  if (trophyPrefetchRunning) return;
  clearTimeout(trophyPrefetchTimer);
  trophyPrefetchTimer = setTimeout(prefetchTrophyRarity, TROPHY_PREFETCH_DELAY_MS);
}

// Same options as the game view (ui/game.js getGlobalStat), so both fill one sidecar the same way.
async function fetchTrophyRates(game, context) {
  let error = null;
  if (context.kind === 'steam-bridge') {
    const entries = await rarityCache.getSteamBridgeRarity(context.cacheId, context.steamAppId, context.names, { onFetchError: (err) => (error = err) });
    return { entries, error };
  }
  const source = context.kind === 'steam' ? 'steam' : context.source;
  const options = { gameName: game.name, achievements: inOwnTexts(game).achievement.list, onFetchError: (err) => (error = err) };
  if (context.kind === 'emulator') {
    options.gameNames = game.rarityTitles;
    options.npCommId = game.npCommId;
    options.officialTrophyRates = (list) => ipcRenderer.invoke('psn:trophy-rates', list);
  }
  const entries = await rarityCache.getRarityEntries(context.cacheId, source, options);
  return { entries, error };
}

async function prefetchTrophyRarity() {
  trophyPrefetchRunning = true;
  let summary = null;
  try {
    summary = await rarityPrefetch.prefetchRarity(gameList.slice(), {
      contextOf: trophyRarityContext,
      hasSidecar: (cacheId) => Boolean(rarityCache.readRarityCache(cacheId)),
      tried: trophyPrefetchTried,
      misses: exophaseMisses,
      fetchRates: fetchTrophyRates,
      exophaseUnavailable: rarityCache.exophaseUnavailableReason,
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    });
  } catch (err) {
    debug.log(`[trophies] rate prefetch stopped: ${err.message || err}`);
  } finally {
    trophyPrefetchRunning = false;
  }
  if (!summary) return;
  const exophaseLine = rarityPrefetch.exophaseSummaryLine(summary);
  if (exophaseLine) debug.log(exophaseLine);
  if (summary.fetchedIds.length > 0) {
    for (const cacheId of summary.fetchedIds) trophyRates.delete(cacheId);
    debug.log(`[trophies] fetched global rates for ${summary.fetchedIds.length} game(s)`);
    refreshProfileStats();
  }
}

const TROPHY_TIERS = ['platinum', 'gold', 'silver', 'bronze', 'common'];

function trophiesEnabled() {
  return !(app.config && app.config.achievement && app.config.achievement.showTrophies === false);
}

// The level and the rank stand beside the trophies: without them there is nowhere to show either.
function levelEnabled() {
  return trophiesEnabled() && app.config?.achievement?.showLevel === true;
}

function trophyLabels() {
  return {
    platinum: t('trophy-platinum', 'Platinum', 'Platine'),
    gold: t('trophy-gold', 'Gold', 'Or'),
    silver: t('trophy-silver', 'Silver', 'Argent'),
    bronze: t('trophy-bronze', 'Bronze', 'Bronze'),
    common: t('trophy-common', 'Common', 'Commun'),
  };
}

window.trophyLabels = trophyLabels;

// The "Rarity display" setting, in the shape trophyStats and rarityTiers take.
function rarityGrading() {
  return rarityTiers.gradingFrom(app.config && app.config.achievement);
}
window.rarityGrading = rarityGrading;

/*
  A game from any other source that also came out on PlayStation shows the real platinum of its
  PlayStation list in every mode; in the trophy mode its achievements also take the real grades and
  DLC groups (parser/psnTrophyLink.js).
*/
const psnTrophyLinks = new Map();
function psnLinkOf(game) {
  if (!game || game.system === 'playstation') return null;
  const appid = String(game.appid);
  if (!psnTrophyLinks.has(appid)) {
    const psnLibrary = require(path.join(appPath, 'parser/psnLibrary.js'));
    psnLibrary.setUserDataPath(getUserDataPath());
    psnTrophyLinks.set(appid, require(path.join(appPath, 'parser/psnTrophyLink.js')).readLink(appid));
  }
  return psnTrophyLinks.get(appid);
}

function linkedTrophyOf(game, achievement) {
  const link = psnLinkOf(game);
  const trophy = (link && achievement && link.trophies[achievement.name]) || null;
  return trophy && (trophy.type === 'P' || rarityGrading().mode === rarityTiers.MODE_TROPHY) ? trophy : null;
}

/*
  The game's own platinum achievement ("Obtain every achievement"), by the rule the notifier pops it
  with (util/platinumLike.js), so the page labels the same one. Worked out once per list. The rule
  reads English: the game page reads the cached English schema (`readEnglish`), a library-wide pass
  does not, since a thousand of those reads cost seconds on a cold disk (measured 3.7 ms each).
*/
const ownPlatinumNames = new WeakMap();
const cachedEnglishList = (appid) => {
  try {
    const english = JSON.parse(fs.readFileSync(path.join(getUserDataPath(), 'steam_cache', 'schema', 'english', `${appid}.db`), 'utf8'));
    return english && english.achievement && english.achievement.list;
  } catch {
    return null; // No English copy: the list in the user's language is read instead.
  }
};
function ownPlatinumName(game, { readEnglish = false } = {}) {
  const list = game && game.achievement && game.achievement.list;
  if (!Array.isArray(list) || game.system === 'playstation') return null;
  const known = ownPlatinumNames.get(list);
  if (known && (known.english || !readEnglish)) return known.name;
  const lang = String((app.config && app.config.achievement && app.config.achievement.lang) || 'english');
  const name = platinumLike.platinumNameOf(inOwnTexts(game), { lang, englishList: readEnglish ? cachedEnglishList : null });
  ownPlatinumNames.set(list, { name, english: readEnglish || lang === 'english' });
  return name;
}

/*
  Outside English the library-wide figures would otherwise see a game's own platinum only once its
  page was opened. The English schemas are read here in the background instead, a few at a time and
  without blocking the window, and the trophy figures and tiles drawn again if one of them changed.
*/
const ENGLISH_READ_BATCH = 8;
let ownPlatinumPass = 0;
async function learnOwnPlatinums(games) {
  const lang = String((app.config && app.config.achievement && app.config.achievement.lang) || 'english');
  if (lang === 'english' || !Array.isArray(games)) return;
  const pass = ++ownPlatinumPass;
  const changed = [];
  const pending = games.filter((game) => {
    const list = game && game.system !== 'playstation' && game.achievement && game.achievement.list;
    return Array.isArray(list) && list.length > 0 && /^\d+$/.test(String(game.steamappid || game.appid)) && !ownPlatinumNames.get(list)?.english;
  });
  for (let at = 0; at < pending.length && pass === ownPlatinumPass; at += ENGLISH_READ_BATCH) {
    await Promise.all(
      pending.slice(at, at + ENGLISH_READ_BATCH).map(async (game) => {
        const appid = String(game.steamappid || game.appid);
        const file = path.join(getUserDataPath(), 'steam_cache', 'schema', 'english', `${appid}.db`);
        const english = await fs.promises.readFile(file, 'utf8').then(JSON.parse, () => null).catch(() => null);
        const list = game.achievement.list;
        const before = ownPlatinumNames.get(list)?.name;
        const name = platinumLike.platinumNameOf(inOwnTexts(game), { lang, englishList: () => english && english.achievement && english.achievement.list });
        ownPlatinumNames.set(list, { name, english: true });
        if ((name || null) !== (before || null)) changed.push(game);
      })
    );
  }
  if (pass !== ownPlatinumPass || changed.length === 0) return;
  refreshProfileStats();
  const trophyMode = rarityGrading().mode === rarityTiers.MODE_TROPHY;
  for (const game of changed) {
    const summary = $(gameElements.get(String(game.appid)) || []).find('.library-achievement-summary');
    const earned = trophyMode && platinumEarnedAt(game, linkedTrophyType, achievementCategoryOf, soloAsideOf(game), platinumScopeSetting()) !== null;
    if (earned) summary.attr('data-platinum', 'true');
    else summary.removeAttr('data-platinum');
  }
}

const ownTrophyType = (game, achievement) =>
  linkedTrophyOf(game, achievement)?.type || (achievement && ownPlatinumName(game) === String(achievement.name) ? 'P' : undefined);
const platinumScopeSetting = () => platinumScope.normalizeScope(app.config?.notification?.platinumScope);
// The letter to show: with "DLC included", a platinum earned before the rest of the list is an ordinary achievement.
const linkedTrophyType = (game, achievement) =>
  platinumScope.trophyTypeInScope(ownTrophyType(game, achievement), achievement, game.achievement.list, platinumScopeSetting());

const raStatus = require(path.join(appPath, 'util/retroAchievementsStatus.js'));
const isRetroAchievementsGame = (game) => String((game && game.source) || '') === 'RetroAchievements';

const achievementRowTag = (className, text, icon) => `<span class="ach-ra-tag ${className}"><i class="fas fa-${icon}" aria-hidden="true"></i> ${escapeHtml(text)}</span>`;

// The small tags a row takes from its own list: its role (also while locked, so a missable one is seen
// before it is missed), and on RetroAchievements its points and hardcore mark. Settings > Achievement tags rules the role alone.
function ownRowTags(game, achievement) {
  const isRetro = isRetroAchievementsGame(game);
  const tag = achievementRowTag;
  const typeLabels = {
    progression: t('ra-type-progression', 'Progression', 'Progression'),
    win_condition: t('ra-type-win-condition', 'Win condition', 'Condition de victoire'),
    missable: t('ra-type-missable', 'Missable', 'Manquable'),
  };
  const type = achievementTagsShown(achievement.Achieved) ? raStatus.roleOf(achievement) : '';
  const tags = [];
  if (isRetro && Number(achievement.points) > 0) tags.push(tag('ach-ra-points', t('ra-points', '{n} pts', '{n} pts', { n: Number(achievement.points) }), 'star'));
  if (type) tags.push(tag(`ach-ra-type ach-ra-${type}`, typeLabels[type], type === 'missable' ? 'exclamation-triangle' : 'flag'));
  if (isRetro && achievement.Achieved && achievement.Hardcore === true) tags.push(tag('ach-ra-hardcore', t('ra-hardcore', 'Hardcore', 'Hardcore'), 'skull'));
  return tags.length ? `<div class="ach-ra-tags">${tags.join('')}</div>` : '';
}

// The header chips of a RetroAchievements game: points earned out of the total, and its status.
function paintRetroAchievementsHeader(game) {
  const points = $('#achievement .wrapper > .header .raPoints');
  const status = $('#achievement .wrapper > .header .raStatus');
  const list = isRetroAchievementsGame(game) ? game.achievement.list : [];
  const summary = raStatus.pointsSummary(list);
  const state = raStatus.gameStatus(list);
  const labels = {
    mastered: t('ra-status-mastered', 'Mastered', 'Maîtrisé'),
    completed: t('ra-status-completed', 'Completed', 'Complété'),
    beaten: t('ra-status-beaten', 'Beaten', 'Battu'),
  };
  points.prop('hidden', summary.total <= 0);
  points.find('span').text(t('ra-points-earned', '{earned} / {total} points', '{earned} / {total} points', summary));
  status.prop('hidden', !state).attr('data-status', state);
  status.find('span').text(labels[state] || '');
}

// The DLC an achievement belongs to ('' for the base game): its own set, else its linked trophy's group.
// Shared by the achievement page's sections and the library's "100% base game" filter.
const achievementCategoryOf = (game, achievement) => achievement.category || (linkedTrophyOf(game, achievement) || {}).group;

// What a game's solo platinum leaves out (ui/soloPlatinum.js), or null.
const soloAsideOf = (game) => (soloPlatinum.isOn(game.appid) ? soloPlatinum.asideFor(game.appid) : null);
// The game with the counts to show: a solo platinum takes what it leaves out of the total and the percentage.
const countedGame = (game) => (game ? soloCounts.countedGame(game, soloAsideOf(game)) : game);

/*
  "Platinum only" on the game page hides what the platinum does not wait for (DLC sets, removed
  achievements, online ones with a solo platinum). Offered only where that is something; the choice
  holds from one game to the next.
*/
let platinumOnly = false;
function paintPlatinumOnly(available) {
  const button = $('#btn-platinum-only');
  const on = available && platinumOnly;
  button.prop('hidden', !available).toggleClass('active', on).attr('aria-pressed', on ? 'true' : 'false');
  button.find('span').text(t('platinum-only', 'Platinum only', 'Platine seulement'));
  $('#achievement .achievements').toggleClass('platinum-only', on);
}
$(document).on('click keydown', '#btn-platinum-only', function (event) {
  if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  platinumOnly = !platinumOnly;
  paintPlatinumOnly(true);
});

const linkedPlatinumOf = (game) => {
  const platinum = psnLinkOf(game)?.platinum;
  return platinum && platinum.name ? platinum : null;
};

/*
  A linked game's real platinum, first of the list it belongs in: earned with the last achievement,
  the way the console awards it. It is no achievement of the game, so the row carries no name for the
  handlers; a game whose own achievement is tied to the platinum already shows it in its list.
*/
function psnPlatinumRow(game, baseGroup) {
  const platinum = linkedPlatinumOf(game);
  const list = game.achievement.list;
  if (!platinum || list.some((achievement) => linkedTrophyType(game, achievement) === 'P')) return null;
  // As on the console, the platinum is the base game's, unless Settings makes it wait for the DLC.
  const earned = list.length > 0 ? platinumEarnedAt(game, linkedTrophyType, achievementCategoryOf, null, platinumScopeSetting()) : null;
  const achieved = earned !== null;
  const earnedAt = earned || 0;
  const groupAttr = Number.isInteger(baseGroup) ? ` data-group="${baseGroup}"` : '';
  const icon = platinum.icon || pathToFileURL(path.join(appPath, 'resources/img/achievement.svg')).href;
  const time = earnedAt
    ? `<div class="time" data-time="${earnedAt}"><i class="fas fa-clock"></i> <span>${escapeHtml(
        intlFormat.formatDateTime(earnedAt, uiLang(), { dateStyle: 'short', timeStyle: 'short' })
      )}</span> <span>${escapeHtml(intlFormat.formatRelativeTime(earnedAt, uiLang()))}</span></div>`
    : '';
  // The same figure as a platinum tied to an achievement: grade, then the share of players.
  const communityHtml = `<div class="community"><i class="fab fa-playstation"></i> <span class="data">${escapeHtml(trophyLabels().platinum)}</span> <span class="global-stat">${escapeHtml(
    localeText('globalStat')
  )}</span></div>`;
  const html = `<li>
      <div class="achievement psn-platinum ps-trophy rare rarity-platinum" data-trophy="platinum" data-index="-1"${groupAttr} data-achieved="${achieved ? 1 : 0}">
        <div class="box"><div class="glow mask contain"><div class="glow mask ray"><div class="glow fx"></div></div></div>
          <div class="icon" style="background: ${cssUrl(icon)};"></div></div>
        <div class="content">
          <div class="title"><i class="fas fa-trophy" data-type="P"></i> ${escapeHtml(platinum.name)}</div>
          <div class="description">${escapeHtml(platinum.description || '')}</div>
        </div>
        <div class="stats">${time}${communityHtml}</div>
      </div></li>`;
  return { html, achieved };
}

// Sony's share of players for a linked list, or null. Only Sony's own list ids have one.
async function sonyPlatinumRate(link, platinum) {
  if (!/^NPWR\d{5}_\d{2}$/.test(String(link.listId)) || platinum.id == null) return null;
  const service = link.service || (link.platform === 'PS5' ? 'trophy2' : 'trophy');
  const answer = await ipcRenderer.invoke('psn:trophy-rates', { npCommId: link.listId, service }).catch(() => null);
  const entry = answer && answer.ok && Array.isArray(answer.entries) ? answer.entries.find((candidate) => candidate.name === platinum.id) : null;
  return entry ? entry.percent : null;
}

/*
  From the rates the game's other trophies show, so the platinum never reads commoner than its rarest
  one. DLC is what the list itself files under a set (Steam's sets, SteamHunters' groups), else the
  linked trophy's PSN group: the same label the achievement rows show.
*/
function derivedLinkedPlatinumRate(game, link) {
  const rates = trophyRarityOf(game);
  if (!rates || rates.size === 0) return null;
  const categories = new Map(game.achievement.list.map((achievement) => [String(achievement.name), achievement.category]));
  const isDlc = (name) => Boolean(categories.get(name) || (link.trophies[name] && link.trophies[name].group));
  return derivedPlatinumRate(rates, { isDlc, seed: game.appid });
}

let platinumGameShown = null;

/*
  A linked game's platinum rate: derived from the game's own rates when it has some, else Sony's,
  else Exophase's, which counts only its own members and so wears Exophase's name and a plain trophy
  instead of the PlayStation logo.
*/
async function paintLinkedPlatinumRate(game) {
  const link = psnLinkOf(game);
  const platinum = linkedPlatinumOf(game);
  if (!link || !platinum) return;
  platinumGameShown = game;
  let source = 'derived';
  let percent = derivedLinkedPlatinumRate(game, link);
  if (percent === null) {
    source = 'sony';
    percent = await sonyPlatinumRate(link, platinum);
    // Kept on disk a week by the parser, so a page opened again does not reach Exophase.
    if (percent === null) {
      const publicLink = require(path.join(appPath, 'parser/psnPublicLink.js'));
      percent = await publicLink.exophasePlatinumRate(link, gameTitleOf(game));
      // PocketPSN shows Sony's own rate, so that one keeps the PlayStation logo under its name.
      source = percent === null ? 'exophase' : publicLink.platinumRateSource(link);
    }
    // The game's own rates may have landed meanwhile; they win.
    const derived = derivedLinkedPlatinumRate(game, link);
    if (derived !== null) [source, percent] = ['derived', derived];
  }
  if (percent === null || String($('#achievement .wrapper > .header').attr('data-appid')) !== String(game.appid)) return;
  const digits = percent > 0 && percent < 0.1 ? 2 : 1;
  percent = Math.round(percent * 10 ** digits) / 10 ** digits;
  const text = formatPercentValue(percent, digits) || String(percent);
  const community = $('#achievement .achievement.psn-platinum .stats .community');
  community.find('.data').attr('data-percent', percent).text(`${trophyLabels().platinum} · ${text}`);
  if (source === 'exophase') community.attr('title', 'Exophase').find('i').attr('class', 'fas fa-trophy');
  else if (source === 'pocketpsn') community.attr('title', 'PocketPSN');
  else if (source === 'derived') {
    const rowIcon = $('#achievement .achievement:not(.psn-platinum) .stats .community i').first().attr('class');
    community.removeAttr('title');
    if (rowIcon) community.find('i').attr('class', rowIcon);
  }
}

// The game's rates arrived after the page was drawn: paint the platinum from them.
window.repaintLinkedPlatinum = () => {
  const game = platinumGameShown;
  if (!game || !$('#achievement .achievement.psn-platinum').length) return;
  paintLinkedPlatinumRate(game).catch((err) => debug.log(`[psn] platinum rate not painted: ${err.message || err}`));
};

// `keepExpired`: a cache-first scan links new games only; links that aged out wait for the refresh pass.
// `opened`: the game just opened, looked up only for the official texts it may lack.
function requestPsnTrophyLinks(list, { keepExpired = false, opened = false } = {}) {
  if (!Array.isArray(list)) return;
  const games = list
    .filter((game) => game && game.system !== 'playstation' && game.achievement && Array.isArray(game.achievement.list) && game.achievement.list.length > 0)
    .map((game) => ({
      appid: String(game.appid),
      steamId: steamIdOf(game),
      lang: schemaLanguage.get(game.appid) || app.config.achievement.lang,
      name: game.name,
      achievements: game.achievement.list.map(machineTranslation.sourceTextsOf).map(({ name, displayName, description }) => ({ name, displayName, description })),
    }));
  // Without an account the links serve the platinum popup, the trophy pictures and the official texts.
  const notification = (app.config && app.config.notification) || {};
  const pictures = notification.trophyPictures === true;
  const withoutAccount = notification.platinum !== false || pictures;
  if (games.length) ipcRenderer.invoke('psn:link-games', games, { withoutAccount, keepExpired, pictures, textsOnly: opened }).catch((err) => debug.log(`[psn] trophy links not started: ${err.message || err}`));
}

// Settings turned the trophy pictures on: the games already linked get theirs now, not at the next scan.
window.requestTrophyPictures = () => requestPsnTrophyLinks(gameList);

ipcRenderer.on('psn:links-changed', () => psnTrophyLinks.clear());

// The Steam id a game's popups come under, for a copy from another store.
const steamIdOf = (game) => String((game.system ? game.steamappid : game.steamappid || game.appid) || '');

// Shows a game with its official PlayStation texts and the ones translated for it
// (util/machineTranslation.js), or with its own.
function dressWithTranslation(game) {
  const { achievement } = game || {};
  if (!achievement) return;
  const { names } = machineTranslation.settingsOf(app.config);
  const texts = machineTranslation.shownTexts(getUserDataPath(), app.config, game.appid);
  machineTranslation.applyToList(achievement.list, texts, { names });
  machineTranslation.applyToList(achievement.removed, texts, { names });
}

// The game with its own texts, for what matches or writes them: a translation is only ever shown.
function inOwnTexts(game) {
  if (!game || !game.achievement || !Array.isArray(game.achievement.list)) return game;
  return { ...game, achievement: { ...game.achievement, list: game.achievement.list.map(machineTranslation.sourceTextsOf) } };
}

/*
  Hands games to the translator, which only takes the texts that are not in the player's language.
  With a key, a scan sends the installed games alone, to spare its quota: the others go when opened.
*/
function requestTranslations(games, { opened = false, reload = false } = {}) {
  const { provider } = machineTranslation.settingsOf(app.config);
  if (provider === 'off' && !reload) return;
  const wanted = (Array.isArray(games) ? games : [])
    .filter((game) => game && game.achievement && Array.isArray(game.achievement.list) && game.achievement.list.length > 0)
    .filter((game) => opened || provider === 'local' || game.installed)
    // A list the player set to another language is not to be translated back.
    .filter((game) => (schemaLanguage.get(game.appid) || app.config.achievement.lang) === app.config.achievement.lang)
    .map((game) => ({
      appid: String(game.appid),
      lang: app.config.achievement.lang,
      steamId: steamIdOf(game),
      name: game.name,
      list: game.achievement.list.map(machineTranslation.sourceTextsOf).map(({ name, displayName, description }) => ({ name, displayName, description })),
    }));
  ipcRenderer
    .invoke('translation:games', provider === 'off' ? [] : wanted, { first: opened, reload })
    .catch((err) => debug.log(`[translation] not started: ${err.message || err}`));
}

// Settings changed the translator: the games shown take their new texts, then the missing ones are asked for.
// With a new language the lists shown are still in the old one: the rescan asks for theirs.
window.refreshTranslations = ({ languageChanged = false } = {}) => {
  if (!languageChanged) for (const game of gameList) dressWithTranslation(game);
  requestTranslations(languageChanged ? [] : gameList, { reload: true });
};

// Playnite, Steam and Decky read the stored library: it takes the new texts too, a few games at a
// time. It keeps the date of its own scan, which caps how long it is reused.
const STORE_TEXTS_AFTER_MS = 5000;
const newTexts = new Set();
let storeTextsTimer = null;

async function storeNewTexts() {
  const appids = new Set(newTexts);
  newTexts.clear();
  await librarySnapshot.updateGames(getUserDataPath(), app.config, (game) => {
    if (appids.has(String(game.appid))) dressWithTranslation(game);
  });
}

ipcRenderer.on('translation:changed', (_event, appid) => {
  newTexts.add(String(appid));
  clearTimeout(storeTextsTimer);
  storeTextsTimer = setTimeout(() => storeNewTexts().catch((err) => debug.log(`[library-snapshot] new texts not stored: ${err.message || err}`)), STORE_TEXTS_AFTER_MS);
  const game = gameList.find((entry) => entry && String(entry.appid) === String(appid));
  if (!game) return;
  dressWithTranslation(game);
  if ($('#achievement').is(':visible') && String($('#achievement .wrapper > .header').attr('data-appid')) === String(appid)) repaintGameView(appid);
});

// What the points of a game depend on, the same for the whole library and for one game's page.
const pointRules = () => ({
  rarityOf: trophyRarityOf,
  trophyTypeOf: linkedTrophyType,
  categoryOf: achievementCategoryOf,
  scope: platinumScopeSetting(),
  asideOf: soloAsideOf,
});

function trophyStatsFor(installedOnly, games = libraryScopeGames()) {
  return calculateTrophyStats(games, { installedOnly, isStarted: hasBeenLaunched, ...pointRules(), ...rarityGrading() });
}

// The game page's share of the profile level, earned out of all the game can give.
function renderGameLevelPoints(game) {
  const { earned, total } = game && levelEnabled() ? gamePoints(game, pointRules()) : { earned: 0, total: 0 };
  $('#achievement .wrapper > .header .levelPoints')
    .prop('hidden', total === 0)
    .attr('title', t('game-level-points', 'Points this game gives to your profile level', 'Points que ce jeu apporte à ton niveau de profil'))
    .find('span')
    .text(t('ra-points-earned', '{earned} / {total} points', '{earned} / {total} points', { earned: formatCount(earned), total: formatCount(total) }));
}

// The points of each row on the open page, drawn again when its rates or the level setting change.
function paintRowPoints(game) {
  const rows = $('#achievement .achievement[data-name]:not(.removed)');
  rows.find('.level-points').remove();
  if (!game || !levelEnabled()) return;
  const rates = trophyRarityOf(game);
  const byName = new Map(game.achievement.list.filter(Boolean).map((achievement) => [String(achievement.name), achievement]));
  const hint = escapeHtml(t('profile-points-each', 'Points for each unlock', 'Points par déblocage'));
  rows.each(function () {
    const achievement = byName.get(this.getAttribute('data-name'));
    if (!achievement) return;
    const points = pointsOfRow(game, achievement, rateIn(rates, achievement), linkedTrophyType);
    $(this)
      .find('.row-extras')
      .append(`<span class="level-points" title="${hint}"><i class="fas fa-bolt" aria-hidden="true"></i> ${escapeHtml(t('ra-points', '{n} pts', '{n} pts', { n: formatCount(points) }))}</span>`);
  });
}

function repaintPoints() {
  const game = openGame();
  renderGameLevelPoints(game);
  if (game?.achievement?.list) paintRowPoints(game);
}

// What an unlock of each tier brings, by its trophy or its unlock rate: [{ tier, text }], bronze first.
function pointsPerTier() {
  const labels = trophyLabels();
  const percent = (value) => formatPercentValue(value);
  const rates = {
    bronze: t('profile-trophies-above', 'above {percent}, or unknown', 'plus de {percent}, ou inconnu', { percent: percent(SILVER_MAX_PERCENT) }),
    silver: t('profile-trophies-between', '{from} to {to}', 'de {from} à {to}', { from: percent(GOLD_MAX_PERCENT), to: percent(SILVER_MAX_PERCENT) }),
    gold: t('profile-trophies-at-most', '{percent} or less', '{percent} ou moins', { percent: percent(GOLD_MAX_PERCENT) }),
  };
  // The rarer a gold unlock, the more it brings.
  const goldPoints = t('profile-trophies-between', '{from} to {to}', 'de {from} à {to}', { from: formatCount(POINTS.gold), to: formatCount(RAREST_POINTS) });
  return ['bronze', 'silver', 'gold', 'platinum'].map((tier) => ({
    tier,
    text: `${labels[tier]}: ${tier === 'gold' ? goldPoints : formatCount(POINTS[tier])}${rates[tier] ? ` (${rates[tier]})` : ''}`,
  }));
}

// The panel says it in full, so it reads without a pointer; the header repeats it on hover. Returns the hover text.
function renderPointsPerTier() {
  const label = t('profile-points-each', 'Points for each unlock', 'Points par déblocage');
  const tiers = pointsPerTier();
  const line = $('#profile-stats-points');
  line.find('.label').text(label);
  line
    .find('.grades')
    .html(tiers.map(({ tier, text }) => `<span class="grade-chip trophy-${tier}"><i class="fas fa-trophy" aria-hidden="true"></i>${escapeHtml(text)}</span>`).join(''));
  return [label, ...tiers.map(({ text }) => text)].join('\n');
}

/*
  The level is the player's, not the view's: a collection or the installed-only filter leaves it alone.
  Painted in the header and in the stats panel's Trophies section. Returns its label.
*/
function renderProfileLevel(points) {
  const { level, progress, missing } = levelFor(points);
  const label = t('profile-level', 'Level {level}', 'Niveau {level}', { level: formatCount(level) });
  const next = missing
    ? t('profile-level-next', 'Points to level {level}: {points}', 'Points avant le niveau {level} : {points}', {
        level: formatCount(level + 1),
        points: formatCount(missing),
      })
    : '';
  const help = t(
    'profile-level-help',
    'Every achievement gives points, more when it is rare, and a platinum gives the most.',
    'Chaque succès donne des points, davantage quand il est rare, et un platine en donne le plus.'
  );
  const perTier = renderPointsPerTier();
  $('#profile-trophies .profile-level').attr('title', [next, help, perTier].filter(Boolean).join('\n')).find('b').text(label);
  const line = $('#profile-stats-level').attr('title', help);
  line.find('b').text(label);
  line.find('small').text(next);
  line.find('.fill').css('width', `${progress * 100}%`);
  return `${label}. ${renderProfileRank(points, perTier)}`;
}

// The rank wears its tier's colour; same places as the level.
function renderProfileRank(points, perTier) {
  const { tier, division, progress, missing, next } = rankFor(points);
  const labels = { ...trophyLabels(), diamond: t('rank-diamond', 'Diamond', 'Diamant') };
  const nameOf = (rank) => `${labels[rank.tier]} ${rank.division}`;
  const label = nameOf({ tier, division });
  const ahead = next
    ? t('profile-rank-next', 'Points to rank {rank}: {points}', 'Points avant le rang {rank} : {points}', { rank: nameOf(next), points: formatCount(missing) })
    : t('profile-rank-top', 'Highest rank reached', 'Rang le plus haut atteint');
  const help = t(
    'profile-rank-help',
    'Your rank grows with the same points as your level, but much more slowly, from Bronze IV to Diamond I.',
    'Ton rang monte avec les mêmes points que ton niveau, mais bien plus lentement, de Bronze IV à Diamant I.'
  );
  $('.profile-rank').attr('data-rank', tier).find('b').text(label);
  $('#profile-trophies .profile-rank').attr('title', [ahead, help, perTier].join('\n'));
  $('#profile-stats-rank').attr('title', help).find('small').text(ahead);
  $('.profile-rank .fill').css('width', `${progress * 100}%`);
  return `${label}. ${ahead}`;
}

// The popups say the level too, from the main process. Sent once things settle: a live unlock reaches
// this window and its popup together, and the popup adds its own points first.
const LEVEL_REPORT_DELAY_MS = 1500;
let levelReportTimer = null;
let reportedPoints;
function reportProfilePoints(points) {
  clearTimeout(levelReportTimer);
  if (points === reportedPoints || $('#home').hasClass('library-pending')) return;
  levelReportTimer = setTimeout(() => {
    reportedPoints = points;
    ipcRenderer.send('profile-level:points', points);
  }, LEVEL_REPORT_DELAY_MS);
}

function renderProfileTrophies(installedOnly) {
  const button = $('#profile-trophies');
  if (!button.length) return;
  let stats;
  let points;
  try {
    const games = libraryScopeGames();
    stats = trophyStatsFor(installedOnly, games);
    const wholeLibrary = !installedOnly && games.length === gameList.length;
    points = wholeLibrary ? stats.points : trophyStatsFor(false, gameList).points;
  } catch (err) {
    debug.warn(`[trophies] could not count trophies: ${err && err.message ? err.message : err}`);
    button.prop('hidden', true);
    return;
  }
  const showLevel = levelEnabled();
  // null tells the popups there is no level to say.
  reportProfilePoints(showLevel ? points : null);
  $('#profile-stats-level, #profile-stats-rank, #profile-stats-points').prop('hidden', !showLevel);
  // A rate, a solo platinum or the setting changed: the open page follows the profile.
  repaintPoints();
  button.toggleClass('has-level', showLevel).find('.profile-level, .profile-rank').prop('hidden', !showLevel);
  if (!trophiesEnabled()) {
    button.prop('hidden', true);
    return;
  }
  for (const tier of TROPHY_TIERS) {
    const node = button.find(`.trophy-${tier} b`)[0];
    const value = formatCount(stats[tier]);
    if (node && node.textContent !== value) node.textContent = value;
  }
  // Trophy mode grades every unlock, so it has no common tier to show or announce.
  const trophyMode = rarityGrading().mode === rarityTiers.MODE_TROPHY;
  button.find('.trophy-common').prop('hidden', trophyMode);
  const labels = trophyLabels();
  const label = trophyMode
    ? TROPHY_TIERS.filter((tier) => tier !== 'common')
        .map((tier) => `${labels[tier]} ${formatCount(stats[tier])}`)
        .join(', ')
    : t(
    'profile-trophies-summary',
    '{platinum} platinum, {gold} gold, {silver} silver, {bronze} bronze, {common} common. See the details',
    '{platinum} platine, {gold} or, {silver} argent, {bronze} bronze, {common} commun. Voir le détail',
    {
      platinum: formatCount(stats.platinum),
      gold: formatCount(stats.gold),
      silver: formatCount(stats.silver),
      bronze: formatCount(stats.bronze),
      common: formatCount(stats.common),
    }
  );
  button.attr({ title: label, 'aria-label': showLevel ? `${renderProfileLevel(points)}. ${label}` : label });
  button.prop('hidden', false);
  scheduleTrophyRarityPrefetch();
}

const GRADE_TIERS = ['platinum', 'gold', 'silver', 'bronze'];

// One grade-coloured trophy per tier with "earned/total"; `earnedOnly` shows the earned count alone.
function gradeChipsHtml(breakdown, { earnedOnly = false } = {}) {
  const labels = trophyLabels();
  return GRADE_TIERS.filter((tier) => breakdown[tier].total > 0)
    .map((tier) => {
      const { earned, total } = breakdown[tier];
      const value = earnedOnly ? formatCount(earned) : `${formatCount(earned)}/${formatCount(total)}`;
      const label = `${labels[tier]}: ${value}`;
      return `<span class="grade-chip trophy-${tier}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}"><i class="fas fa-trophy" aria-hidden="true"></i><b>${escapeHtml(value)}</b></span>`;
    })
    .join('');
}

// The PlayStation grades earned across the panel's games; hidden when none of them has grades.
function renderPsnGrades(games, installedOnly) {
  const line = $('#profile-stats-psn-grades');
  // RecompLauncher's grades come from its points, not from PlayStation.
  const withTrophies = games.filter((game) => String(game?.source).toLowerCase() !== sourceIdentity.SOURCE_LABEL.RECOMP_LAUNCHER);
  const sum = sumGradeBreakdowns(withTrophies, { installedOnly, trophyTypeOf: linkedTrophyType });
  line.prop('hidden', !sum);
  if (!sum) return;
  $('#profile-stats-psn-grades-label').text(t('profile-stats-psn-grades', 'PlayStation trophies earned', 'Trophées PlayStation obtenus'));
  line.find('.grades').html(gradeChipsHtml(sum, { earnedOnly: true }));
}

/*
  The game page header's trophy counter: earned of total per grade, for every game whose trophies
  carry PlayStation grades, its own or those of the PlayStation release it is linked to.
*/
function renderGameGradeBreakdown(game) {
  const counter = $('#achievement .wrapper > .header .trophy');
  const breakdown = game ? gradeBreakdown(game, linkedTrophyType) : null;
  counter.toggleClass('has-grades', !!breakdown);
  if (!breakdown) return;
  const labels = trophyLabels();
  for (const tier of GRADE_TIERS) {
    const { earned, total } = breakdown[tier];
    const value = `${formatCount(earned)}/${formatCount(total)}`;
    counter
      .find(`li.${tier}`)
      .prop('hidden', total === 0)
      .attr({ title: `${labels[tier]}: ${value}`, 'aria-label': `${labels[tier]}: ${value}` })
      .find('span')
      .text(value);
  }
}

function renderProfileStatsTrophies(installedOnly, animate = false, games = libraryScopeGames()) {
  const section = $('#profile-stats-trophies');
  const stats = trophyStatsFor(installedOnly, games);
  renderPsnGrades(games, installedOnly);
  const labels = trophyLabels();
  const unlocked = Math.max(1, stats.gold + stats.silver + stats.bronze + stats.common);
  const shareText = (count) =>
    t('profile-trophies-share', '{percent} of your achievements', '{percent} de vos succès', {
      percent: formatPercentValue((100 * count) / unlocked, 1),
    });

  $('#profile-stats-trophies-label').text(t('profile-trophies', 'Trophies', 'Trophées'));
  $('#profile-stats-trophies-scope span').text(completionScopeText(stats.games));
  for (const tier of TROPHY_TIERS) {
    const tile = section.find(`.profile-stats-trophy.trophy-${tier}`);
    tile.find('.name').text(labels[tier]);
    tile.find('b').each((_, node) => countTo(node, stats[tier], countText, animate));
    section.find(`.profile-stats-trophy-bar .trophy-${tier}`).css('flex-grow', stats[tier]);
  }
  section.find('.profile-stats-trophy.trophy-platinum small').text(t('profile-trophies-platinum-desc', 'games with their platinum', 'jeux platinés'));
  section.find('.profile-stats-trophy.trophy-gold small').text(shareText(stats.gold));
  section.find('.profile-stats-trophy.trophy-silver small').text(shareText(stats.silver));
  section.find('.profile-stats-trophy.trophy-bronze small').text(shareText(stats.bronze));
  // The common tile keeps its share like the other tiers; the unranked count is a second line,
  // because it used to replace the percentage and hide it for good on any library with one
  // unranked unlock (emulator sets have no global rates at all).
  const commonTile = section.find('.profile-stats-trophy.trophy-common');
  commonTile.find('small.share').text(shareText(stats.common));
  const unrankedNote = commonTile.find('small.note');
  unrankedNote.text(
    stats.unranked > 0
      ? t('profile-trophies-unranked', '{count} without a known rate', '{count} sans taux connu', { count: formatCount(stats.unranked) })
      : ''
  );
  unrankedNote.prop('hidden', stats.unranked === 0);

  // The tiers of rarityTiers.js, the ones the rarity badges and notifications use.
  const legend = section.find('.profile-stats-trophy-legend');
  const between = (from, to) =>
    t('profile-trophies-between', '{from} to {to}', 'de {from} à {to}', { from: formatPercentValue(from), to: formatPercentValue(to) });
  const above = (percent) =>
    t('profile-trophies-above', 'above {percent}, or unknown', 'plus de {percent}, ou inconnu', { percent: formatPercentValue(percent) });
  const grading = rarityGrading();
  const trophyMode = grading.mode === rarityTiers.MODE_TROPHY;
  const { goldBelow, silverBelow, rareGoldMax, rareSilverMax, rareMax } = grading.thresholds;
  const rare = { gold: rareGoldMax, silver: rareSilverMax, bronze: rareMax };
  const goldText = trophyMode
    ? t('profile-trophies-under', 'under {percent}', 'moins de {percent}', { percent: formatPercentValue(goldBelow) })
    : t('profile-trophies-at-most', '{percent} or less', '{percent} ou moins', { percent: formatPercentValue(rare.gold) });
  legend.find('.trophy-gold span').text(`${labels.gold}: ${goldText}`);
  legend.find('.trophy-silver span').text(`${labels.silver}: ${trophyMode ? between(goldBelow, silverBelow) : between(rare.gold, rare.silver)}`);
  legend.find('.trophy-bronze span').text(`${labels.bronze}: ${trophyMode ? above(silverBelow) : between(rare.silver, rare.bronze)}`);
  legend.find('.trophy-common span').text(`${labels.common}: ${above(rare.bronze)}`);
  // Trophy mode grades everything, so nothing is left to be common.
  commonTile.toggle(!trophyMode);
  // Four tiles then share the whole row instead of leaving the fifth column empty.
  commonTile.parent().toggleClass('without-common', trophyMode);
  legend.find('.trophy-common').toggle(!trophyMode);

  renderPlatinumGames(stats.platinumGames);

  $('#profile-stats-rarest-label').text(t('profile-trophies-rarest-list', 'Rarest achievements', 'Succès les plus rares'));
  $('#profile-stats-all-open').text(t('profile-trophies-all', 'All achievements', 'Tous les succès')).prop('hidden', stats.rarest.length === 0);
  $('#profile-stats-rarest').html(
    stats.rarest.length > 0
      ? stats.rarest
          .map(({ game, achievement, percent, tier }) =>
            trophyRow(
              tier,
              achievement.displayName || achievement.name || '',
              `${gameTitleOf(game)} · ${t('profile-trophies-players', '{percent} of players', '{percent} des joueurs', {
                percent: formatPercentValue(percent, 1),
              })}`,
              { appid: game.appid, achievement: achievement.name }
            )
          )
          .join('')
      : `<li class="is-empty">${escapeHtml(t('profile-trophies-no-rarity', 'No known rate yet.', 'Aucun taux connu pour le moment.'))}</li>`
  );
  paintRarestIcons(stats.rarest);
  // A redraw (the installed-only filter flipping) starts both lists from their first row again.
  $('#profile-stats-platinum-games, #profile-stats-rarest').scrollTop(0);
}

// Each finished game under the name of its real platinum when it has one, its own title otherwise.
function renderPlatinumGames(platinumGames) {
  $('#profile-stats-platinum-games-label').text(t('profile-trophies-platinum-games', 'Platinum games', 'Jeux platine'));
  $('#profile-stats-platinum-games').html(
    platinumGames.length > 0
      ? platinumGames
          .map(({ game, completedAt }) => {
            const date = intlFormat.formatDate(completedAt, uiLang());
            const real = linkedPlatinumOf(game) || nativePlatinumOf(game);
            return real
              ? trophyRow('platinum', real.name, `${gameTitleOf(game)} · ${date}`, { appid: game.appid })
              : trophyRow('platinum', gameTitleOf(game), date, { appid: game.appid });
          })
          .join('')
      : `<li class="is-empty">${escapeHtml(t('profile-trophies-no-platinum', 'No platinum yet.', 'Aucun platine pour le moment.'))}</li>`
  );
  paintPlatinumIcons(platinumGames);
}

/*
  One row of the platinum and rarest lists: a grade-coloured icon box, a name and a detail line.
  A row is a button to that game's page (and that achievement in it); text too long for the card
  scrolls on hover, the way the library tiles do it.
*/
function trophyRow(tier, name, detail, { appid, achievement = '' } = {}) {
  const scrolling = (tag, text) =>
    `<${tag} class="library-scroll-text" title="${escapeHtml(text)}"><span class="library-scroll-content">${escapeHtml(text)}</span></${tag}>`;
  return `<li class="trophy-${escapeHtml(tier)}" role="button" tabindex="0" data-appid="${escapeHtml(String(appid))}" data-achievement="${escapeHtml(
    String(achievement)
  )}"><span class="row-icon"><i class="fas fa-trophy" aria-hidden="true"></i></span><div>${scrolling('b', name)}${scrolling('small', detail)}</div></li>`;
}

function openTrophyRow(row) {
  const appid = row.getAttribute('data-appid');
  if (!appid) return;
  closeProfileStats();
  openGameFromLibrary(appid, row.getAttribute('data-achievement') || '');
}

/*
  Each rarest unlock shows its own artwork, found the way the game view finds it: the icon the
  install already holds first, the cached CDN download only when there is none. Until one decodes
  (or if none does), the trophy glyph stays. A newer render of the list abandons the older paints.
*/
let rarestIconToken = 0;

function imageDecodes(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = url;
  });
}

function paintRarestIcons(entries) {
  const token = ++rarestIconToken;
  const rows = $('#profile-stats-rarest').children();
  entries.forEach(({ game, achievement }, index) => {
    const box = rows.eq(index).find('.row-icon')[0];
    if (box) paintAchievementIcon(box, game, achievement, () => token === rarestIconToken).catch(() => {});
  });
}

// A PlayStation game's own platinum trophy, the achievement the console grades P.
function nativePlatinumOf(game) {
  if (!game || game.system !== 'playstation' || !game.achievement) return null;
  const trophy = (game.achievement.list || []).find((achievement) => achievement && achievement.type === 'P' && achievement.displayName);
  return trophy ? { name: trophy.displayName, achievement: trophy } : null;
}

let platinumIconToken = 0;
function paintPlatinumIcons(entries) {
  const token = ++platinumIconToken;
  const rows = $('#profile-stats-platinum-games').children();
  entries.forEach(({ game }, index) => {
    const box = rows.eq(index).find('.row-icon')[0];
    if (!box) return;
    const native = nativePlatinumOf(game);
    if (native) {
      paintAchievementIcon(box, game, native.achievement, () => token === platinumIconToken).catch(() => {});
      return;
    }
    const url = linkedPlatinumOf(game)?.icon;
    if (!url) return;
    imageDecodes(url).then((ok) => {
      if (ok && token === platinumIconToken) $(box).addClass('has-icon').css('background-image', cssUrl(url));
    });
  });
}

// Paints an unlock's own artwork into its row's icon box. `isCurrent` turns false once a newer
// render replaced the row, so a late decode never lands on someone else's.
async function paintAchievementIcon(box, game, achievement, isCurrent) {
  const candidates = [];
  try {
    const local = localIcons.achievementIcon(localIcons.readIndex(game), achievement, true);
    if (sourceIdentity.readsEmulatorData(game.source)) candidates.push(achievement.icon, local);
    else candidates.push(local);
  } catch {
    /* no local artwork: fall through to the download */
  }
  const tryPaint = async (list) => {
    for (const url of list.map(imageDisplayUrl).filter(Boolean)) {
      if (!(await imageDecodes(url))) continue;
      if (isCurrent()) $(box).addClass('has-icon').css('background-image', cssUrl(url));
      return true;
    }
    return false;
  };
  if (await tryPaint(candidates)) return;
  if (sourceIdentity.readsEmulatorData(game.source) || !achievement.icon) return;
  const downloaded = await ipcRenderer.invoke('fetch-icon', achievement.icon, game.steamappid || game.appid).catch(() => null);
  if (isCurrent()) await tryPaint([downloaded]);
}

/*
  Every unlock, rarest first, in place of the panel body. A library can hold tens of thousands, so
  rows are drawn as they come near (growingList), and an icon is looked up once its row is in view.
*/
let allAchievementEntries = [];
let allAchievementsToken = 0;
let allAchievementsObserver = null;

function allAchievementsOpen() {
  return !$('#profile-stats-all').prop('hidden');
}

function allAchievementRow({ game, achievement, percent, tier, unlockedAt }, index) {
  const name = achievement.displayName || achievement.name || '';
  const rate =
    percent === null
      ? t('profile-trophies-unknown-rate', 'Unknown rate', 'Taux inconnu')
      : t('profile-trophies-players', '{percent} of players', '{percent} des joueurs', { percent: formatPercentValue(percent, 1) });
  const date = unlockedAt > 0 ? intlFormat.formatDate(unlockedAt, uiLang()) : '';
  return `<li class="trophy-${escapeHtml(tier)}" role="button" tabindex="0" data-index="${index}" data-appid="${escapeHtml(
    String(game.appid)
  )}" data-achievement="${escapeHtml(String(achievement.name))}"><span class="row-icon"><i class="fas fa-trophy" aria-hidden="true"></i></span><div class="all-main"><b class="library-scroll-text" title="${escapeHtml(
    name
  )}"><span class="library-scroll-content">${escapeHtml(name)}</span></b><small>${escapeHtml(achievement.description || '')}</small></div><div class="all-side"><span class="all-game library-scroll-text" title="${escapeHtml(
    gameTitleOf(game)
  )}"><span class="library-scroll-content">${escapeHtml(gameTitleOf(game))}</span></span><span class="all-rate">${escapeHtml(rate)}</span>${
    date ? `<small>${escapeHtml(date)}</small>` : ''
  }</div></li>`;
}

function renderAllAchievements() {
  const installedOnly = installedOnlyEnabled();
  const token = ++allAchievementsToken;
  allAchievementEntries = listUnlockedByRarity(libraryScopeGames(), {
    installedOnly,
    isStarted: hasBeenLaunched,
    rarityOf: trophyRarityOf,
    trophyTypeOf: linkedTrophyType,
    ...rarityGrading(),
  });

  $('#profile-stats-all-title').text(
    t('profile-trophies-all-title', 'Unlocked achievements, rarest first', 'Succès débloqués, du plus rare au plus commun')
  );
  $('#profile-stats-all-count').text(`${formatCount(allAchievementEntries.length)} ${localeText('achievements')}`);
  allAchievementsObserver?.disconnect();
  const container = document.getElementById('profile-stats-all');
  const entries = allAchievementEntries;
  allAchievementsObserver = new IntersectionObserver(
    (records, observer) => {
      for (const record of records) {
        if (!record.isIntersecting) continue;
        observer.unobserve(record.target);
        const index = Number(record.target.dataset.index);
        rows.reached(index);
        const entry = entries[index];
        const box = record.target.querySelector('.row-icon');
        if (entry && box) paintAchievementIcon(box, entry.game, entry.achievement, () => token === allAchievementsToken).catch(() => {});
      }
    },
    { root: container, rootMargin: '300px 0px' }
  );
  const rows = growingList(document.getElementById('profile-stats-all-list'), entries.length, (index) => allAchievementRow(entries[index], index), {
    onRow: (row) => allAchievementsObserver.observe(row),
    isCurrent: () => token === allAchievementsToken,
  });
  if (container) container.scrollTop = 0;
}

function showAllAchievements() {
  $('#profile-stats .profile-stats-body').css('display', 'none');
  $('#profile-stats-all').prop('hidden', false);
  $('#profile-stats-glyph').css('display', 'none');
  $('#profile-stats-back').prop('hidden', false);
  try {
    renderAllAchievements();
  } catch (err) {
    debug.warn(`[trophies] could not list the unlocks: ${err && err.message ? err.message : err}`);
  }
  setTimeout(() => $('#profile-stats-back').trigger('focus'), 0);
}

function hideAllAchievements() {
  allAchievementsToken += 1;
  allAchievementsObserver?.disconnect();
  allAchievementsObserver = null;
  allAchievementEntries = [];
  $('#profile-stats-all-list').empty();
  $('#profile-stats-all').prop('hidden', true);
  $('#profile-stats .profile-stats-body').css('display', '');
  $('#profile-stats-back').prop('hidden', true);
  $('#profile-stats-glyph').css('display', '');
}

window.refreshProfileStats = refreshProfileStats;

/*
  The detailed panel behind the profile header's three numbers.

  Platform rows are grouped by platformGroups.js from the kind sourcePresentationFor() gives the tile
  badge, so a game can never be summarised under a platform its own badge disagrees with.
*/
function profileStatsGroupOf(game) {
  let kind = '';
  try {
    kind = String(sourcePresentationFor(game).kind || '');
  } catch {
    kind = '';
  }
  return platformGroups.platformGroupOf(kind, game && game.source, { localeText, override: platformChoiceFor(game) });
}

function profileStatsIconFor(key) {
  const img = platformGroups.platformImgOf(key);
  if (!img) return '';
  try {
    return getSourceImg(img) || '';
  } catch {
    return '';
  }
}

/*
  Playtime is one synchronous registry read per game, the only costly number in the panel. It is
  filled in after the panel opens, in slices of a few ms between frames: one block took ~220ms on
  78 games and froze the opening animation.
*/
const PLAYTIME_SLICE_MS = 5;
let profileStatsPlaytimeRun = 0;
// The per-game rows behind the playtime tile, built by the same pass as its total; null while it runs.
let profileStatsPlaytimeEntries = null;
let playtimeListSort = { key: 'playtime', ascending: false };

function fillProfileStatsPlaytime(games) {
  const run = ++profileStatsPlaytimeRun;
  const entries = [];
  const readOptions = { readPlaytime: (appid) => PlaytimeTracking.readSync(appid), titleOf: gameTitleOf };
  let index = 0;
  profileStatsPlaytimeEntries = null;
  if (playtimeListOpen()) renderPlaytimeList();
  const step = () => {
    // A newer render took over, or the panel was closed again meanwhile.
    if (run !== profileStatsPlaytimeRun || $('#profile-stats').attr('aria-hidden') !== 'false') return;
    const until = performance.now() + PLAYTIME_SLICE_MS;
    for (; index < games.length && performance.now() < until; index++) {
      const entry = playtimeEntryOf(games[index], readOptions);
      if (entry) entries.push(entry);
    }
    if (index < games.length) {
      setTimeout(step, 0);
      return;
    }
    profileStatsPlaytimeEntries = entries;
    const { seconds, played } = playtimeTotals(entries);
    showProfileStatsPlaytime(seconds, played);
    if (playtimeListOpen()) renderPlaytimeList();
  };
  step();
}

// Hours and minutes in the compact form, so a large total still fits the narrow tile.
function compactPlaytime(value, units = value < 60 ? ['seconds'] : ['hours', 'minutes']) {
  return intlFormat.formatCompactDuration(value, uiLang(), { units, templates: compactDurationTemplates() });
}

function showProfileStatsPlaytime(seconds, played) {
  // Averaged over the games that were actually played, not over the whole library: a library full of
  // never-launched games would otherwise report an average of a few minutes and mean nothing.
  const average = played > 0 ? Math.round(seconds / played) : 0;
  $('#profile-stats-playtime-value').text(seconds > 0 ? compactPlaytime(seconds) : localeText('neverPlayed'));
  $('#profile-stats-playtime-average-value').text(average > 0 ? compactPlaytime(average) : localeText('neverPlayed'));
}

function playtimeListOpen() {
  return !$('#profile-stats-playtime-view').prop('hidden');
}

// Times follow the library's playtime format setting, like the tiles; the name scrolls on hover (textMarquee.js).
function playtimeListRow(entry) {
  const name = escapeHtml(entry.name);
  const last = entry.lastPlayed > 0 ? intlFormat.formatDate(entry.lastPlayed, uiLang()) : '';
  return `<tr data-appid="${escapeHtml(entry.appid)}"><td><button type="button" class="playtime-game" title="${name}">${name}</button></td><td>${escapeHtml(
    libraryPlaytime(entry.seconds)
  )}</td><td>${escapeHtml(last)}</td></tr>`;
}

function renderPlaytimeList() {
  const view = $('#profile-stats-playtime-view');
  const entries = profileStatsPlaytimeEntries;
  const filter = $('#profile-stats-playtime-filter');
  const shown = entries ? sortPlaytimeList(filterPlaytimeList(entries, filter.val()), playtimeListSort.key, playtimeListSort.ascending) : [];
  view.find('tbody').html(shown.map(playtimeListRow).join(''));
  view.find('th[data-sort]').each(function () {
    const active = this.getAttribute('data-sort') === playtimeListSort.key;
    this.setAttribute('aria-sort', active ? (playtimeListSort.ascending ? 'ascending' : 'descending') : 'none');
  });
  const totals = playtimeTotals(shown);
  $('#profile-stats-playtime-count').text(
    shown.length > 0 ? `${formatCount(shown.length)} ${t('profile-stats-games', 'Games', 'Jeux')} · ${compactPlaytime(totals.seconds)}` : ''
  );
  let empty = '';
  if (entries === null) empty = localeText('loading');
  else if (entries.length === 0) empty = t('profile-stats-playtime-empty', 'No playtime tracked yet.', 'Aucun temps de jeu suivi pour le moment.');
  else if (shown.length === 0) empty = t('library-filter-none', 'No game matches these filters.', 'Aucun jeu ne correspond à ces filtres.');
  filter.prop('hidden', !entries || entries.length === 0);
  view.find('.profile-stats-table-wrap').toggle(shown.length > 0);
  $('#profile-stats-playtime-empty').text(empty).prop('hidden', !empty);
}

function showPlaytimeList() {
  $('#profile-stats .profile-stats-body').css('display', 'none');
  $('#profile-stats-playtime-view').prop('hidden', false).scrollTop(0);
  $('#profile-stats-glyph').css('display', 'none');
  $('#profile-stats-back').prop('hidden', false);
  try {
    renderPlaytimeList();
  } catch (err) {
    debug.warn(`[profile-stats] could not list the playtime: ${err && err.message ? err.message : err}`);
  }
  setTimeout(() => $('#profile-stats-back').trigger('focus'), 0);
}

function hidePlaytimeList({ restoreFocus = false } = {}) {
  if (!playtimeListOpen()) return;
  $('#profile-stats-playtime-view').prop('hidden', true).find('tbody').empty();
  $('#profile-stats-playtime-filter').val('');
  $('#profile-stats .profile-stats-body').css('display', '');
  $('#profile-stats-back').prop('hidden', true);
  $('#profile-stats-glyph').css('display', '');
  if (restoreFocus) $('#profile-stats-playtime-open').trigger('focus');
}

// The back button and Escape leave whichever list replaced the panel body.
function leaveProfileStatsList() {
  if (playtimeListOpen()) hidePlaytimeList({ restoreFocus: true });
  else hideAllAchievements();
}

// What each platform row showed last, so a scope switch counts its figures and slides its bar.
let profileStatsGroupsShown = new Map();
// The panel's platform filter ('' is every platform) and the platform table's sort column.
let profileStatsPlatform = '';
let profileStatsSort = { key: 'games', ascending: false };

// A row's games split into perfect, in progress and not started, in the colours of the split above.
function profileStatsStateBar(group) {
  const games = Math.max(1, group.games);
  const parts = [
    ['is-perfect', group.perfect, localeText('perfectGame')],
    ['is-progress', group.inProgress, t('profile-stats-in-progress', 'In progress', 'En cours')],
    ['is-untouched', group.notStarted, t('profile-stats-not-started', 'Not started', 'Non commencés')],
  ];
  const title = parts.map(([, count, label]) => `${label}: ${countText(count)}`).join(', ');
  const segments = parts.map(([cls, count]) => `<i class="${cls}" style="width:${(100 * count) / games}%"></i>`).join('');
  return `<span class="state-bar" role="img" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}">${segments}</span>`;
}

// The filter lists every platform with a tracked game; a platform that left the library falls back to all.
function syncProfileStatsPlatformFilter(platforms) {
  if (profileStatsPlatform && !platforms.some((p) => p.key === profileStatsPlatform)) profileStatsPlatform = '';
  const select = $('#profile-stats-platform');
  const options = [{ key: '', label: t('profile-stats-filter-all', 'All platforms', 'Toutes les plateformes') }, ...platforms];
  select.html(options.map((p) => `<option value="${escapeHtml(p.key)}">${escapeHtml(p.label)}</option>`).join(''));
  select.val(profileStatsPlatform).attr('aria-label', t('profile-stats-filter-label', 'Platform', 'Plateforme'));
  select.prop('hidden', platforms.length < 2 && !profileStatsPlatform);
}

function paintProfileStatsSort() {
  $('#profile-stats .profile-stats-platforms .profile-stats-table th[data-sort]').each(function () {
    const active = this.getAttribute('data-sort') === profileStatsSort.key;
    this.setAttribute('aria-sort', active ? (profileStatsSort.ascending ? 'ascending' : 'descending') : 'none');
  });
}

// A click on the column already sorted flips it; another column starts with its natural order.
function sortProfileStatsBy(key) {
  profileStatsSort = profileStatsSort.key === key ? { key, ascending: !profileStatsSort.ascending } : { key, ascending: key === 'label' };
  window.refreshProfileStatsPanel?.();
}

function renderProfileStatsGroups(groups, animate) {
  const rows = groups
    .map((group) => {
      const icon = profileStatsIconFor(group.key);
      return `<tr>
        <td><span class="platform-cell">${icon ? `<img src="${escapeHtml(icon)}" alt="" />` : ''}${escapeHtml(group.label)}</span></td>
        <td><span class="games-cell"><b class="is-games"></b>${profileStatsStateBar(group)}</span></td>
        <td class="is-perfect"></td>
        <td class="is-unlocked"></td>
        <td><span class="completion-cell"><span><i></i></span><b></b></span></td>
      </tr>`;
    })
    .join('');
  const body = $('#profile-stats .profile-stats-platforms .profile-stats-table tbody').html(rows);
  const shown = new Map();
  body.children('tr').each(function (index) {
    const group = groups[index];
    const before = profileStatsGroupsShown.get(group.key);
    const completion = Math.round(group.completion);
    const cells = { games: this.querySelector('.is-games'), perfect: this.querySelector('.is-perfect'), unlocked: this.querySelector('.is-unlocked'), completion: this.querySelector('.completion-cell b') };
    const bar = this.querySelector('.completion-cell i');
    if (animate && before) {
      cells.games.awCount = [before.games];
      cells.perfect.awCount = [before.perfect];
      cells.unlocked.awCount = [before.unlocked, before.total];
      cells.completion.awCount = [before.completion];
      bar.style.width = `${before.completion}%`;
      void bar.offsetWidth;
    }
    bar.style.width = `${completion}%`;
    countTo(cells.games, group.games, countText, animate);
    countTo(cells.perfect, group.perfect, countText, animate);
    countTo(cells.unlocked, [group.unlocked, group.total], (unlocked, total) => `${countText(unlocked)} / ${countText(total)}`, animate);
    countTo(cells.completion, completion, (value) => formatPercentValue(Math.round(value)), animate);
    shown.set(group.key, { games: group.games, perfect: group.perfect, unlocked: group.unlocked, total: group.total, completion });
  });
  profileStatsGroupsShown = shown;
}

function renderProfileStatsPanel({ animate = false } = {}) {
  const installedOnly = installedOnlyEnabled();
  const scoped = libraryScopeGames();
  const installedGames = installedOnly ? scoped.filter((game) => game && game.installed) : scoped.slice();
  const countedGames = installedGames.map(countedGame);
  const options = { installedOnly, groupOf: profileStatsGroupOf, isStarted: hasBeenLaunched };
  let stats = calculateDetailedLibraryStats(countedGames, { ...options, platform: profileStatsPlatform });
  // A platform that left the library (installed-only switched on) is dropped by the filter: count all again.
  if (profileStatsPlatform && !stats.platforms.some((p) => p.key === profileStatsPlatform)) {
    profileStatsPlatform = '';
    stats = calculateDetailedLibraryStats(countedGames, options);
  }
  syncProfileStatsPlatformFilter(stats.platforms);
  const games = profileStatsPlatform ? installedGames.filter((game) => game && profileStatsGroupOf(game).key === profileStatsPlatform) : installedGames;
  const overall = Math.round(stats.completion.overall);

  // The library toolbar's installed-only filter, operable from here as well.
  $('#profile-stats-scope').toggleClass('active', installedOnly).attr('aria-pressed', String(installedOnly));
  $('#profile-stats-scope span').text(localeText('installedOnly'));
  $('#profile-stats-ring').css('--value', overall);
  const showCount = (selector, value, format = countText) => $(selector).each((_, node) => countTo(node, value, format, animate));
  showCount('#profile-stats-overall-value', overall);
  const achievementsWord = localeText('achievements');
  showCount('#profile-stats-overall-detail', [stats.achievements.unlocked, stats.achievements.total], (unlocked, total) => `${countText(unlocked)} / ${countText(total)} ${achievementsWord}`);

  const trackedGames = Math.max(1, stats.library.tracked);
  const share = (count) => `${(100 * count) / trackedGames}%`;
  $('#profile-stats-split .is-perfect').css('width', share(stats.games.perfect));
  $('#profile-stats-split .is-progress').css('width', share(stats.games.inProgress));
  $('#profile-stats-split .is-untouched').css('width', share(stats.games.notStarted));

  showCount('#profile-stats-perfect-value', stats.games.perfect);
  showCount('#profile-stats-progress-value', stats.games.inProgress);
  showCount('#profile-stats-untouched-value', stats.games.notStarted);
  showCount('#profile-stats-unlocked-value', stats.achievements.unlocked);
  showCount('#profile-stats-locked-value', stats.achievements.locked);
  showCount('#profile-stats-tracked-value, #profile-stats-split-count', stats.library.tracked);
  showCount('#profile-stats-average-value', stats.completion.average, (value) => formatPercentValue(value));
  $('#profile-stats-playtime-average-value, #profile-stats-playtime-value').text(localeText('loading'));
  setTimeout(() => fillProfileStatsPlaytime(games), 0);

  renderProfileStatsGroups(sortGroups(stats.groups, profileStatsSort.key, profileStatsSort.ascending), animate);
  paintProfileStatsSort();
  $('#profile-stats .profile-stats-platforms .profile-stats-table-wrap').toggle(stats.groups.length > 0);
  $('#profile-stats-empty').prop('hidden', stats.groups.length > 0);

  try {
    renderProfileStatsTrophies(installedOnly, animate, games);
  } catch (err) {
    debug.warn(`[trophies] could not build the panel section: ${err && err.message ? err.message : err}`);
  }
}

// Applied on every open: the panel shares wording with the library ("Unlocked", "Perfect game",
// "Completion rate") through localeText(), which only answers once window.appLocale has loaded.
function applyProfileStatsLabels() {
  $('#profile-stats-title').text(t('profile-stats-title', 'Library stats', 'Statistiques de la bibliothèque'));
  const closeLabel = t('close', 'Close', 'Fermer');
  $('#profile-stats-close').attr({ title: closeLabel, 'aria-label': closeLabel });
  const backLabel = t('profile-trophies-back', 'Back', 'Retour');
  $('#profile-stats-back').attr({ title: backLabel, 'aria-label': backLabel });
  $('#profile-stats-overall-label').text(t('profile-stats-overall', 'Overall completion', 'Complétion globale'));
  $('#profile-stats-perfect-label, #profile-stats-col-perfect').text(localeText('perfectGame'));
  $('#profile-stats-progress-label').text(t('profile-stats-in-progress', 'In progress', 'En cours'));
  $('#profile-stats-untouched-label').text(t('profile-stats-not-started', 'Not started', 'Non commencés'));
  $('#profile-stats-unlocked-label, #profile-stats-col-unlocked').text(localeText('unlocked'));
  $('#profile-stats-locked-label').text(localeText('locked'));
  $('#profile-stats-tracked-label, #profile-stats-split-label').text(t('profile-stats-tracked', 'Games with achievements', 'Jeux avec succès'));
  $('#profile-stats-average-label').text(t('profile-stats-average', 'Average per game', 'Moyenne par jeu'));
  $('#profile-stats-playtime-average-label').text(t('profile-stats-playtime-average', 'Average playtime', 'Temps de jeu moyen'));
  $('#profile-stats-playtime-label, #profile-stats-playtime-title, #profile-stats-playtime-col-playtime').text(t('profile-stats-playtime', 'Tracked playtime', 'Temps de jeu suivi'));
  $('#profile-stats-playtime-col-name').text(t('profile-stats-games', 'Games', 'Jeux'));
  $('#profile-stats-playtime-col-last').text(localeText('sort.tooltip.played'));
  const searchLabel = t('search-games', 'Search games…', 'Rechercher un jeu…');
  $('#profile-stats-playtime-filter').attr({ placeholder: searchLabel, 'aria-label': searchLabel });
  $('#profile-stats-platforms-label').text(t('profile-stats-platforms', 'By platform', 'Par plateforme'));
  $('#profile-stats-col-platform').text(t('profile-stats-filter-label', 'Platform', 'Plateforme'));
  $('#profile-stats-col-games').text(t('profile-stats-games', 'Games', 'Jeux'));
  // Not localeText('completionRate'): that label is the average of per-game percentages (the profile
  // header's third number), while this column is unlocked over total for the platform, the same
  // measure as the dial above it.
  $('#profile-stats-col-completion').text(t('profile-stats-overall', 'Overall completion', 'Complétion globale'));
  $('#profile-stats-empty').text(t('profile-stats-empty', 'No game with achievements yet.', 'Aucun jeu avec des succès pour le moment.'));
}

let profileStatsOpener = null;

function openProfileStats({ section = null } = {}) {
  if ($('#profile-stats').attr('aria-hidden') !== 'false') profileStatsOpener = document.activeElement;
  try {
    applyProfileStatsLabels();
    renderProfileStatsPanel();
  } catch (err) {
    debug.warn(`[profile-stats] could not build the summary: ${err && err.message ? err.message : err}`);
  }
  $('#profile-stats').attr('aria-hidden', 'false').show();
  const body = $('#profile-stats .profile-stats-body')[0];
  const target = section ? document.getElementById(section) : null;
  if (body) body.scrollTop = target ? Math.max(0, target.offsetTop - body.offsetTop - 12) : 0;
  setTimeout(() => $('#profile-stats-close').trigger('focus'), 0);
}

// Re-drawn in place when the installed-only filter flips while the panel is open.
window.refreshProfileStatsPanel = () => {
  if ($('#profile-stats').attr('aria-hidden') !== 'false') return;
  try {
    renderProfileStatsPanel({ animate: true });
    if (allAchievementsOpen()) renderAllAchievements();
  } catch (err) {
    debug.warn(`[profile-stats] could not rebuild the summary: ${err && err.message ? err.message : err}`);
  }
};

function closeProfileStats() {
  hideAllAchievements();
  hidePlaytimeList();
  $('#profile-stats').attr('aria-hidden', 'true').hide();
  if (profileStatsOpener && profileStatsOpener.isConnected) profileStatsOpener.focus({ preventScroll: true });
  profileStatsOpener = null;
}

function gameTouchesScanScope(game, scope) {
  const data = (game && game.data) || {};
  const sourcePaths = Array.isArray(game && game.dataPaths) ? game.dataPaths.map((entry) => entry && entry.path) : [];
  return [game && game.path, game && game.dataPath, game && game.gameDir, game && game.exe, data.path, data.root, data.gameDir, data.exe, ...sourcePaths]
    .filter(Boolean)
    .some((candidate) => scanScope.pathIsWithinSelectedDirectories(candidate, scope));
}

function finiteNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function getAchievementProgressState(achievement) {
  // Keep float counters readable without changing integers.
  const max = Math.round(Math.max(0, finiteNumber(achievement.MaxProgress ?? achievement.max_progress, 0)) * 100) / 100;
  let current = Math.max(0, finiteNumber(achievement.CurProgress ?? achievement.progress, 0));
  const achieved = achievement.Achieved == 1 || achievement.Achieved === true;
  if (achieved && max > 0 && current < max) current = max;
  if (max > 0 && current > max) current = max;
  current = Math.round(current * 100) / 100;
  const percent = completionPercent(current, max);
  return {
    current,
    max,
    percent,
    // 0/1 is a normal locked/unlocked state, not a counter.
    hasProgress: max > 1,
  };
}

// Periodically discover new installs without loading their full data.
const NEW_GAME_SCAN_INTERVAL_MS = 3 * 60 * 1000; // 3 minutes
// Most ticks find nothing, and a discovery walk reads every library folder (in the scan host now,
// but still disk work), so a tick first compares the folders the last scan read; DB/registry
// sources (Steam, GOG, Ubisoft) still need a full pass.
const FULL_DISCOVERY_EVERY_TICKS = 5; // ~15 minutes
// While the folder watch has seen nothing move, ticks skip the folder sweep, except this often,
// for what a watch can miss (a network share, a dropped event).
const SAFETY_SWEEP_EVERY_TICKS = 20; // ~1 hour
let newGameScanTicks = 0;
let newGameScanTimer = null;
let scanInFlight = false;
let folderWatch = null;
// Folders a running game writes in: they moved, and a full walk found nothing new. Until the game
// closes only the slow tick looks at them again, or every tick walked the whole library.
const gameWrittenFolders = new Set();
const isGameWritten = (dir) => gameWrittenFolders.has(winHosts.pathKey(dir));
const LOGGED_CHANGED_FOLDERS = 3;

// Watches the folders the last scan read, so a new install is looked at within seconds.
function armFolderWatch() {
  if (folderWatch) folderWatch.close();
  folderWatch = createFolderWatch({
    dirs: scanHost.scannedFolders(),
    onChange: () => runNewGameScan(),
    ignores: isGameWritten,
    log: (line) => debug.log(line),
  });
  if (isDev) debug.log(`[new-game-scan] watching ${folderWatch.watched} folder(s) for new installs`);
}

const isGameRunningNow = () => ipcRenderer.invoke('game-activity:running').catch(() => false);

// The folders that moved since the last walk, [] for none, null when no walk has read any yet.
async function movedFolders() {
  const lookEverywhere = gameWrittenFolders.size > 0 && (newGameScanTicks % FULL_DISCOVERY_EVERY_TICKS === 0 || !(await isGameRunningNow()));
  // The watch ignored these folders, so its silence says nothing about them.
  if (lookEverywhere) gameWrittenFolders.clear();
  else if (folderWatch && folderWatch.isQuiet() && newGameScanTicks % SAFETY_SWEEP_EVERY_TICKS !== 0) return [];
  if (folderWatch) folderWatch.markSwept();
  const moved = await scanHost.changedFolders();
  return moved && moved.every(isGameWritten) ? [] : moved;
}

async function noteFruitlessWalk(moved) {
  if (!moved || !(await isGameRunningNow())) return;
  for (const dir of moved) gameWrittenFolders.add(winHosts.pathKey(dir));
}

function logMovedFolders(moved) {
  if (!moved) return;
  const more = moved.length > LOGGED_CHANGED_FOLDERS ? ` and ${moved.length - LOGGED_CHANGED_FOLDERS} more` : '';
  debug.log(`[new-game-scan] looking for new games, changed: ${moved.slice(0, LOGGED_CHANGED_FOLDERS).join(', ')}${more}`);
}

// Appids the last completed scan discovered; diffing against the rendered list instead made every
// unrenderable appid look "new" every tick. Mirrors runBackgroundAutoFix in electron/init.js.
let knownDiscoveredAppids = null;

// Appids discovered but deliberately not rendered (no achievements, merged, filtered). Discovery
// is unstable for these, so a phantom retriggered full refreshes; ignore after two straight misses.
const UNRENDERABLE_MISS_LIMIT = 2;
const unrenderableAppids = new Map();

function isPersistentlyUnrenderable(appid) {
  return (unrenderableAppids.get(String(appid)) || 0) >= UNRENDERABLE_MISS_LIMIT;
}

function seedNewGameScanBaseline(renderedList) {
  return scanHost
    .detectInstalledAppids(app.config)
    .then((ids) => {
      knownDiscoveredAppids = new Set(ids.map(String));
      // Within DISCOVER_TTL_MS this reuses the finished scan's own discovery, so anything discovered
      // but absent from the rendered list is a genuine miss.
      if (!Array.isArray(renderedList)) return;
      const rendered = new Set(renderedList.map((game) => String(game && game.appid)));
      for (const id of knownDiscoveredAppids) {
        if (rendered.has(id)) unrenderableAppids.delete(id);
        else unrenderableAppids.set(id, (unrenderableAppids.get(id) || 0) + 1);
      }
    })
    .then(() => seedLauncherDatabaseBaseline())
    .then(() => armFolderWatch())
    .catch((err) => debug.log(`[new-game-scan] baseline failed: ${err}`));
}

/*
  Every few ticks with no folder moved: a game installed by Steam, GOG, Ubisoft, EA, Epic or Xbox
  shows only in their databases or the registry, so those alone are read again, never the game
  folders (#244). Compared with the last such pass, not with a full discovery, which groups some
  games under other ids; its baseline is taken whenever the full one is.
*/
let knownRegistryAppids = null;

function seedLauncherDatabaseBaseline() {
  return scanHost
    .detectRegistryAppids(app.config)
    .then((ids) => {
      knownRegistryAppids = new Set(ids.map(String));
    })
    .catch((err) => debug.log(`[new-game-scan] launcher database baseline failed: ${err}`));
}

async function checkLauncherDatabases() {
  const found = (await scanHost.detectRegistryAppids(app.config)).map(String);
  const previous = knownRegistryAppids;
  knownRegistryAppids = new Set(found);
  if (previous === null) return;
  const fresh = found.filter((id) => !previous.has(id) && !(knownDiscoveredAppids && knownDiscoveredAppids.has(id)) && !isPersistentlyUnrenderable(id));
  if (fresh.length === 0) return;
  debug.log(`[new-game-scan] ${fresh.length} new game(s) in a launcher database (${fresh.join(', ')}) - refreshing library`);
  app.onStart({ cacheFirst: true });
}

/*
  The refresh pass's library step, called by the main process (refreshLibraryForPass in init.js):
  after any scan in flight, the library is scanned again behind the tiles on screen, renewing
  expired caches. Answers 'done', or why it did not run.
*/
const REFRESH_PASS_WAIT_ROUNDS = 3;
window.awRefreshPassLibrary = async () => {
  for (let round = 0; round < REFRESH_PASS_WAIT_ROUNDS && app.listLoadInFlight; round += 1) {
    await Promise.resolve(app.listLoadPromise).catch(() => {});
  }
  if (app.listLoadInFlight) return 'a scan is still running';
  if (!app.hasCompletedFirstScan) return 'no library yet';
  await app.onStart(gameElements.size > 0 ? { refreshPass: true } : {});
  return 'done';
};

// One detection tick: cheap discover, diff against the last discovery, full refresh only on a new one.
async function runNewGameScan() {
  if (scanInFlight) return; // a scan is already running
  if ($('#achievement').is(':visible')) return; // user is reading a game's achievements - don't yank the view
  if ($('title-bar')[0] && $('title-bar')[0].inSettings) return; // user is configuring - leave them be
  scanInFlight = true;
  try {
    newGameScanTicks += 1;
    const checkStartedAt = performance.now();
    const moved = await movedFolders();
    if (moved && moved.length === 0) {
      if (newGameScanTicks % FULL_DISCOVERY_EVERY_TICKS !== 0) {
        if (isDev)
          debug.log(
            `[new-game-scan] nothing changed in the folders the last scan read (${(performance.now() - checkStartedAt).toFixed(0)}ms) - skipping this tick`
          );
        return;
      }
      await checkLauncherDatabases();
      return;
    }
    logMovedFolders(moved);
    const discovered = (await scanHost.detectInstalledAppids(app.config)).map(String);
    armFolderWatch(); // the walk may have read new folders
    const previous = knownDiscoveredAppids;
    knownDiscoveredAppids = new Set(discovered);
    if (previous === null) return; // no scan has finished yet - this tick only establishes the baseline
    const fresh = discovered.filter((id) => !previous.has(id) && !isPersistentlyUnrenderable(id));
    if (fresh.length > 0) {
      debug.log(`[new-game-scan] ${fresh.length} new game(s) detected (${fresh.join(', ')}) - refreshing library`);
      app.onStart({ cacheFirst: true }); // re-seeds the watchdog gameIndex so the new game is tracked
    } else await noteFruitlessWalk(moved);
  } catch (err) {
    debug.log(`[new-game-scan] failed: ${err}`);
  } finally {
    scanInFlight = false;
  }
}

// Manual refresh clears the Steam miss caches.
// oxlint-disable-next-line no-unused-vars -- called from ui/refresh.js: both are classic <script>s sharing the renderer's global scope, which oxlint reads per file.
function forgetScanCaches() {
  // A manual refresh is the user saying "look again properly", so stop suppressing the appids that
  // previously failed to render.
  unrenderableAppids.clear();
  // The scan host holds the caches the library scan uses; the ones below serve this window's own
  // lookups (a game page, a manual add).
  scanHost.forgetScanCaches();
  try {
    achievements.forgetInstallScanCache();
    steamParser.forgetUnresolved();
    // Same idea for the remembered title searches: a game released since the last scan resolves to
    // an appid now, and the stored "no such title" would otherwise hide it until its TTL ran out.
    steamParser.forgetAppSearches();
    // Also drop remembered local-schema locations, so a schema added by hand since the last scan
    // is found now rather than whenever the miss memo happens to expire.
    steamParser.forgetLocalSchemaLocations();
  } catch (err) {
    debug.log(`[new-game-scan] could not clear the unresolved-appid cache: ${err}`);
  }
}

// oxlint-disable-next-line no-unused-vars -- called from ui/refresh.js (shared classic-script scope).
function forgetDiscoveryCache() {
  scanHost.forgetDiscoveryCache();
  try {
    achievements.forgetDiscoveryCache();
  } catch (err) {
    debug.log(`[refresh] could not clear the discovery cache: ${err}`);
  }
}

function removedIdsNow() {
  try {
    return blacklist.getSync();
  } catch (err) {
    debug.log(`[library] removed games not read: ${err.message || err}`);
    return null;
  }
}

// Empty string when the stored library may be served in place of a full scan, otherwise why it may
// not - see util/libraryReuse.js. The file sweep runs in the scan host, so the answer is a promise.
function libraryReuseRefusal(entry, options) {
  return libraryReuse.refuseReason(entry, options, {
    now: Date.now(),
    appVersion: runningVersion(),
    removedNow: removedIdsNow(),
    inputsUnchanged: (fingerprint) => scanHost.scanInputsUnchanged(fingerprint),
  });
}

/*
  A reused library still owes a load to the games its last scan left undescribed or without their
  pictures: those alone load again, in the scan host, instead of the whole library (#157, #242). The stored library
  takes them in unless a newer scan has rewritten it meanwhile, and keeps its own date.
*/
async function reloadUndescribedGames(entry, scanConfig, onGame) {
  const pending = libraryReuse.gamesToReload(entry);
  if (pending.length === 0) return;
  debug.log(`[library] loading ${pending.length} undescribed or pictureless game(s) again: ${pending.map((game) => game.appid).join(', ')}`);
  try {
    const games = await scanHost.reloadGames(
      scanConfig,
      pending.map((game) => game.retry),
      onGame
    );
    const described = games.filter((game) => !game.provisional);
    debug.log(`[library] ${described.length} of ${pending.length} undescribed game(s) now described`);
    if (described.length === 0) return;
    const stored = librarySnapshot.readEntry(getUserDataPath(), scanConfig);
    if (!stored || stored.savedAt !== entry.savedAt) return;
    const reloaded = new Map(games.map((game) => [String(game.appid), game]));
    await librarySnapshot.writeAsync(
      getUserDataPath(),
      scanConfig,
      entry.games.map((game) => reloaded.get(String(game.appid)) || game),
      { appVersion: entry.appVersion, fingerprint: entry.fingerprint, discoveredAppids: entry.discoveredAppids, savedAt: entry.savedAt }
    );
  } catch (err) {
    debug.log(`[library] could not load the undescribed games again: ${err.message || err}`);
  }
}

// A stored library can predate a removal (a background scan that ended after it): never show those.
function storedGameRemoved() {
  try {
    return blacklist.excludes(blacklist.getSync());
  } catch (err) {
    debug.log(`[library] removed games not read: ${err.message || err}`);
    return () => false;
  }
}

// The step lists the player opened, kept open when their row is drawn again.
const openStepBlocks = new Set();
const stepBlockKey = (appid, name) => `${appid}\n${name}`;

function achievementStepLabels() {
  return {
    toggle: t('steps-toggle', 'Steps', 'Étapes'),
    add: t('steps-add', 'Add a step', 'Ajouter une étape'),
    remove: t('steps-remove', 'Remove this step', 'Supprimer cette étape'),
    rename: t('steps-rename', 'Double-click to rename', 'Double-cliquer pour renommer'),
  };
}

// Remembers the step fields being typed in under `root`; call the answer once their rows are drawn again.
function keepStepTyping(root) {
  const typed = [];
  root.find('.ach-step-new input, .ach-step-rename').each((index, field) => {
    const focused = field === document.activeElement;
    if (!field.value && !focused) return;
    const name = $(field).closest('.achievement').attr('data-name');
    const step = $(field).closest('.ach-step').attr('data-step');
    typed.push({ name, step, focused, text: field.value, start: field.selectionStart, end: field.selectionEnd });
  });
  return () => {
    for (const { name, step, focused, text, start, end } of typed) {
      const row = $('#achievement .achievement').filter((index, el) => el.getAttribute('data-name') === name);
      const own = row.find('.ach-step').filter((index, el) => el.getAttribute('data-step') === step);
      // A step being renamed goes back to its field the way the player opened it (ui/game.js).
      if (step) own.find('.ach-step-text[title]').trigger('dblclick');
      const field = step ? own.find('.ach-step-rename')[0] : row.find('.ach-step-new input')[0];
      if (!field) continue;
      field.value = text;
      if (!focused) continue;
      field.focus({ preventScroll: true });
      field.setSelectionRange(start, end);
    }
  };
}

// Draws one row's steps and its bar again, in place, from what is stored.
function repaintAchievementSteps(game, row) {
  const achievement = game.achievement.list.find((entry) => entry && String(entry.name) === String(row.attr('data-name')));
  if (!achievement) return;
  const steps = achievementSteps.stepsForGame(game.appid)[achievement.name] || [];
  const achieved = Boolean(achievement.Achieved);
  const block = achievementStepsView.blockHtml({
    steps,
    achieved,
    expanded: openStepBlocks.has(stepBlockKey(game.appid, achievement.name)),
    labels: achievementStepLabels(),
  });
  // The block is drawn anew, so the keyboard focus goes back to the same step (or the add field).
  const focused = row.find('.ach-steps :focus');
  const focusedStep = focused.closest('.ach-step').attr('data-step');
  const focusedToggle = focused.is('.ach-steps-toggle');
  const keepTyping = keepStepTyping(row);
  row.find('.ach-steps').replaceWith(block);
  const fresh = row.find('.ach-steps');
  if (focusedToggle) fresh.find('.ach-steps-toggle').trigger('focus');
  else if (focusedStep) {
    const same = fresh.find('.ach-step').filter((index, el) => el.getAttribute('data-step') === focusedStep).find('input');
    (same.length ? same : fresh.find('.ach-step-new input')).trigger('focus');
  }
  keepTyping();
  const own = getAchievementProgressState(achievement);
  const progress = achievementStepsView.barState(own, steps, achieved);
  row
    .find('.progressBar')
    .attr({
      'data-current': progress.current,
      'data-max': progress.hasProgress ? progress.max : 0,
      'data-percent': progress.percent,
      'data-percent-text': formatPercentValue(progress.percent),
      'data-label': counterBarLabel(progress, achievement, own.hasProgress),
    })
    .find('.meter')
    .css('width', `${progress.hasProgress ? progress.percent : 0}%`);
}

// Empty when it cannot be read, so a reuse is refused. Asked once: a remote call waits for the main
// process, which a scan keeps busy (#269).
let runningVersionText = '';
function runningVersion() {
  if (runningVersionText) return runningVersionText;
  try {
    runningVersionText = remote.app.getVersion() || '';
  } catch {
    return '';
  }
  return runningVersionText;
}

// Keep one background discovery timer alive.
function scheduleNewGameScan() {
  if (newGameScanTimer) clearInterval(newGameScanTimer);
  newGameScanTimer = setInterval(runNewGameScan, NEW_GAME_SCAN_INTERVAL_MS);
}

// Show progress for long per-game actions without exposing dynamic HTML.
function setGameBoxBusy($box, text) {
  if (!$box || !$box.length) return;
  const content = $box.find('.loading-overlay .content').first();
  content.html('<i class="fas fa-spinner fa-spin"></i><div class="status"></div>');
  content.find('.status').text(text || '');
  $box.addClass('wait');
}
function clearGameBoxBusy($box) {
  if (!$box || !$box.length) return;
  $box.removeClass('wait');
  $box.find('.loading-overlay .content').first().html('<i class="fas fa-spinner fa-spin"></i>');
}

function applyLibraryLayout(value, legacyPortrait = false) {
  const mode = libraryLayout.normalize(value, legacyPortrait);
  $('#game-list')
    .removeClass(libraryLayout.MODES.map((name) => `view-${name}`).join(' '))
    .addClass(`view-${mode}`)
    .attr('data-library-layout', mode);
  $('#library-layout-select, #option_libraryLayout').val(mode);
  return mode;
}

/*
  Tile size, grid density and which pieces of chrome a tile draws (issue #56). Two CSS custom
  properties every view's size tokens multiply by, plus one class per hidden element - so this runs
  on the container alone and costs nothing per tile, whether the library holds twelve games or two
  hundred, and applies to tiles still streaming in from a running scan.
*/
function applyLibraryChrome(achievement) {
  const chrome = libraryChrome.resolve(achievement);
  const list = $('#game-list');
  list
    .css('--library-scale', String(chrome.tileScale))
    .css('--library-width-scale', String(chrome.tileWidth))
    .css('--library-height-scale', String(chrome.tileHeight))
    .css('--library-gap-scale', String(chrome.density))
    .attr('data-tilt-deg', String(chrome.tiltDeg))
    .removeClass([...chrome.allClasses, ...chrome.allIconClasses, ...chrome.allEffects].join(' '));
  // The ambient layer is a sibling of the list, so its strength sits on the home view.
  $('#home').css('--ambient-veil', String(chrome.ambientMix.veil)).css('--ambient-panel', `${chrome.ambientMix.panel}%`);
  const classes = [...chrome.hiddenClasses, ...chrome.iconClasses, ...chrome.offEffects];
  if (classes.length) list.addClass(classes.join(' '));
  setLibraryPlaytimeMode(achievement && achievement.libraryPlaytimeUnits);
  return chrome;
}

// Settings previews these while its dialog is open, and restores them on Cancel.
window.applyLibraryChrome = applyLibraryChrome;

// Compact profile band (issue #123): one row instead of the full banner. The fold button in the band
// and Settings > Appearance both land here, so the two always agree.
let profileCompactInitialised = false;
let profileRefoldTimer = null;
const PROFILE_REFOLD_MS = 320;

function applyProfileCompact(compact) {
  const changed = profileCompactInitialised && $('#home').hasClass('profile-compact') !== compact;
  profileCompactInitialised = true;
  $('#home').toggleClass('profile-compact', compact);
  // A short settle of the band's content after a fold or unfold, never on the first paint. A timer
  // rather than animationend, which a hidden window may never deliver.
  if (changed) {
    const band = $('#user-info').removeClass('is-refolding');
    void band[0]?.offsetWidth; // reflow, so a second toggle restarts the animation
    band.addClass('is-refolding');
    clearTimeout(profileRefoldTimer);
    profileRefoldTimer = setTimeout(() => band.removeClass('is-refolding'), PROFILE_REFOLD_MS);
  }
  refreshProfileBandLabels();
  nameCompactChips();
  // The title bar's shadow root cannot see #home: it shows the Watchdog as a dot alone in compact.
  document.querySelector('title-bar')?.toggleAttribute('compact', compact);
  $('#profile-compact-toggle')
    .attr('aria-pressed', String(compact))
    .find('i')
    .toggleClass('fa-chevron-up', !compact)
    .toggleClass('fa-chevron-down', compact);
  $('#option_profileCompact').val(String(compact));
}

window.applyProfileCompact = applyProfileCompact;

function paintProfileName() {
  $('#user-info .info .name').text(app.config.general.username || os.userInfo().username || '');
}

function paintProfileBanner(url) {
  const band = document.getElementById('user-info');
  band.classList.toggle('has-banner', Boolean(url));
  if (url) band.style.setProperty('--profile-banner', cssUrl(url));
  else band.style.removeProperty('--profile-banner');
}

// Everything of the band the user sets in Settings > Appearance > Profile, besides its height.
function applyProfileLook() {
  paintProfileName();
  $('#user-info').toggleClass('plain-avatar', app.config.achievement.profileAvatarFrame === false);
  paintProfileBanner(profileBannerStore.get());
}
window.applyProfileLook = applyProfileLook;
window.paintProfileBanner = paintProfileBanner;

// Names the band's two buttons, again on every locale load. The fold
// button says what a click does, so its name follows the band's current state.
function refreshProfileBandLabels() {
  const statsLabel = t('profile-stats-open', 'See the detailed breakdown', 'Voir le détail');
  $('#profile-stats-open').attr({ title: statsLabel, 'aria-label': statsLabel });
  const foldLabel = $('#home').hasClass('profile-compact')
    ? t('profile-banner-expand', 'Show the full profile', 'Afficher le profil complet')
    : t('profile-banner-compact', 'Compact profile', 'Profil compact');
  $('#profile-compact-toggle').attr({ title: foldLabel, 'aria-label': foldLabel });
}

// Compact pills show icon and number; their word stays readable to a screen reader (app.css) and moves
// into the tooltip. The third pill keeps its explanation of the average under the word.
function nameCompactChips() {
  const compact = $('#home').hasClass('profile-compact');
  $('#user-info .stats li').each(function (index) {
    const word = $(this).children('span:not(.data)').text().trim();
    if (index === 2) {
      const scope = this.dataset.scope || '';
      this.setAttribute('title', compact && word ? `${word}\n${scope}` : scope);
    } else if (compact && word) this.setAttribute('title', word);
    else this.removeAttribute('title');
  });
}

document.addEventListener('locale-labels-changed', refreshProfileBandLabels);
document.addEventListener('locale-labels-changed', nameCompactChips);

/*
  Switch the library view on the tiles that are already there. Portrait and landscape use different
  artwork, so an orientation change re-requests the covers - but nothing has to be scanned again,
  which is why the toolbar picker has always been instant. Settings calls the same function so both
  controls behave identically; each caller saves the config itself.
*/
function applyLibraryView(nextValue, previousValue = app.config.achievement.libraryLayout) {
  // The previous view has to be passed in by any caller that already wrote the new one into the
  // config: Settings collects its whole form before applying it, so reading the config here would
  // compare the new value with itself and skip the cover reload an orientation change needs.
  const previousMode = libraryLayout.normalize(previousValue, app.config.achievement.thumbnailPortrait === true);
  const nextMode = applyLibraryLayout(nextValue);
  app.config.achievement.libraryLayout = nextMode;
  app.config.achievement.thumbnailPortrait = libraryLayout.isPortrait(nextMode);
  if (libraryLayout.isPortrait(previousMode) !== libraryLayout.isPortrait(nextMode)) refreshLibraryCovers(nextMode);
  if (previousMode !== nextMode) playLibraryReflow(true);
  return nextMode;
}

window.applyLibraryView = applyLibraryView;

// The title a game is shown under (util/gameTitle.js). game.name stays the name every lookup and
// title match uses; only what is painted changes.
function gameDisplayTitle(game) {
  const achievement = (app.config && app.config.achievement) || {};
  return gameTitle.displayTitle(game, { localized: achievement.localizedGameTitles === true, lang: achievement.lang });
}

// The game whose achievements are on screen, or undefined.
function gameOnScreen() {
  const appid = $('#achievement .wrapper > .header').attr('data-appid');
  return gameList.find((g) => g && String(g.appid) === String(appid));
}

/*
  Adds a steps file's text to a game: the one import path, for a file and for the gallery alike.
  { ok, message }, the message being what the user is told either way.
*/
function importStepsText(game, text) {
  try {
    const payload = achievementSteps.parseImportText(text);
    const file = achievementSteps.sidecarFile();
    const result = achievementSteps.importGame(achievementSteps.readMap(file, { strict: true }), game, payload);
    achievementSteps.writeMap(file, result.map);
    $('#achievement .achievement[data-name]').each((index, el) => repaintAchievementSteps(game, $(el)));
    ipcRenderer.send('achievement-steps-changed', String(game.appid));
    return {
      ok: true,
      message: t('steps-import-done', '{steps} step(s) added to {achievements} achievement(s).', '{steps} étape(s) ajoutée(s) à {achievements} succès.', {
        steps: result.added,
        achievements: result.achievements,
      }),
    };
  } catch (err) {
    const message =
      err && err.code === 'NO_MATCH'
        ? t('steps-import-no-match', 'No achievement of this game is in this file.', "Aucun succès de ce jeu n'est dans ce fichier.")
        : err && err.syscall // AW Next's own steps file is locked or cannot be written: the imported one is fine.
        ? t('unexpected-error-message', 'An unexpected error has occurred', 'Une erreur inattendue est survenue')
        : t('steps-import-refused', 'This file is not an AW Next steps file.', "Ce fichier n'est pas un fichier d'étapes d'AW Next.");
    return { ok: false, message };
  }
}

// The rarity painted on the open game's rows, by achievement name, for the steps file.
function shownRarity() {
  const rarity = {};
  $('#achievement .achievement[data-name]:not(.psn-platinum)').each((index, el) => {
    const shown = $(el).find('.stats .community .data').attr('data-percent');
    const percent = shown ? Number(shown) : NaN;
    if (Number.isFinite(percent)) rarity[String(el.dataset.name)] = percent;
  });
  return rarity;
}

function gameTitleOf(game) {
  return (game && (game.displayName || game.name)) || String((game && game.appid) || '');
}

// Repaints one tile, and the game screen when it is that game's, after a rename or a translation.
function paintGameTitle(game) {
  const title = gameTitleOf(game);
  const box = $(gameElements.get(String(game.appid)) || []);
  if (box.length > 0) {
    box
      .find('.info .title')
      .attr('title', title)
      .attr('data-original-title', title !== game.name ? game.name || '' : null)
      .attr('data-sort-title', gameTitle.sortTitle(game) || null)
      .find('.library-scroll-content')
      .text(title);
    box.find('.play-button, .achievement-button, .config-button').each(function () {
      const suffix = String($(this).attr('aria-label') || '').split(' - ').pop();
      if (suffix) $(this).attr('aria-label', `${title} - ${suffix}`);
    });
    window.awLibrarySearch?.applyToTile(box.closest('li')[0]);
  }
  if (String($('#achievement .wrapper > .header').attr('data-appid')) === String(game.appid)) {
    $('#achievement .wrapper > .header .title > span').first().text(title);
  }
}

function retitleLibrary() {
  let changed = false;
  for (const game of gameList) {
    const title = gameDisplayTitle(game);
    if (title === game.displayName) continue;
    game.displayName = title;
    paintGameTitle(game);
    changed = true;
  }
  if (changed) sort($('#game-list ul'), sortOptions());
}

// Asks Steam once a month per game for its translated titles, then repaints what changed.
async function refreshLocalizedTitles(games) {
  const achievement = (app.config && app.config.achievement) || {};
  if (achievement.localizedGameTitles !== true || !achievement.lang || achievement.lang === 'english') return;
  const stale = gameTitle.staleLocalizedAppids(games);
  if (stale.length > 0) {
    const resolved = await ipcRenderer.invoke('resolve-localized-titles', stale).catch((err) => {
      debug.log(`[titles] translated title lookup failed: ${err.message || err}`);
      return 0;
    });
    if (!resolved) return;
  }
  retitleLibrary();
}

/*
  A game whose art came from a name search (no store id behind it) is searched once more under the
  name just given, then its tile repainted. The answer is cached per name, so this runs once a rename.
*/
async function refreshRenamedGameArt(game) {
  const title = gameTitle.customTitle(game);
  if (!title || !(game.unconfigured || game.manual)) return;
  const found = await ipcRenderer
    .invoke('get-images-for-game', { name: title, platform: game.platform || 'PC', gameId: String(game.steamappid || game.appid) })
    .catch((err) => debug.log(`[titles] art lookup for "${title}" failed => ${err.message || err}`));
  if (found) {
    const image = game.img || {};
    game.img = {
      ...image,
      header: found.landscape || image.header || '',
      portrait: found.portrait || image.portrait || '',
      background: found.background || image.background || '',
      icon: found.icon || found.logo || image.icon || '',
      logo: found.logo || image.logo || '',
    };
  }
  const element = gameElements.get(String(game.appid));
  if (element) scheduleLibraryCover(game, $(element).find('.header').first(), libraryLayout.isPortrait(app.config?.achievement?.libraryLayout));
}

// An empty name clears the rename. No rescan: the title is painted, and a name-searched game's art
// is asked for again under it.
function renameGame(game, name, store = gameTitle.setCustomTitle) {
  try {
    store(game, name);
  } catch (err) {
    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'error',
      title: t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'),
      message: t('rename-game-failed', 'Could not save the new name.', 'Impossible d’enregistrer le nouveau nom.'),
      detail: `${err}`,
    });
    return;
  }
  game.displayName = gameDisplayTitle(game);
  paintGameTitle(game);
  sort($('#game-list ul'), sortOptions());
  if (store === gameTitle.setCustomTitle) refreshRenamedGameArt(game).catch((err) => debug.log(`[titles] ${err.message || err}`));
}

// Settings calls this after a save: the option and the language apply without a rescan.
window.refreshGameTitles = () => {
  retitleLibrary();
  refreshLocalizedTitles(gameList).catch((err) => debug.log(`[titles] ${err.message || err}`));
};

// The interface language, for the Intl helpers. Read on each call: it changes without a reload.
function uiLang() {
  try {
    return String((app.config && app.config.achievement && app.config.achievement.lang) || 'english');
  } catch {
    return 'english';
  }
}

// Fills every href marked data-aw-link="<key>" from app/util/links.js: markup names the
// destination, the registry owns the address, so a moved page is one edit, not a view hunt.
function applyExternalLinks(root) {
  $(root || document)
    .find('[data-aw-link]')
    .addBack('[data-aw-link]')
    .each(function () {
      const key = String($(this).attr('data-aw-link') || '');
      // A guide opens in the interface language when the site has it translated.
      const url = links.resolve(key, uiLang());
      if (url) $(this).attr('href', url);
      else debug.warn(`[links] no address for data-aw-link="${key}"`);
    });
}

// Grouped counts ("1,024" / "1 024"), for the achievement totals a large library shows.
function formatCount(value) {
  return intlFormat.formatNumber(Number(value) || 0, uiLang());
}

// A completion percentage already expressed in percent, with the language's own separator and sign.
function formatPercentValue(value, digits = 0) {
  return intlFormat.formatPercent(value, uiLang(), { maximumFractionDigits: digits });
}

// The game's counter, in percent when the game counts in percent (#168); ticked steps stay "2 / 5".
function counterBarLabel(progress, achievement, fromGame) {
  if (!fromGame) return `${formatCount(progress.current)} / ${formatCount(progress.max)}`;
  return counterUnit.counterLabel(progress.current, progress.max, achievement.description, {
    formatNumber: formatCount,
    formatPercent: formatPercentValue,
  });
}

const STAT_COUNT_MS = 450;
const STAT_COUNT_STEP_MS = 16;

/*
  Counts the figures a node shows (one or several) from what it showed last to `to`, then prints
  them with `format`. A timer, not requestAnimationFrame: a frame callback never runs in a hidden
  window, and the last value must land whatever happens to the panel meanwhile.
*/
function countTo(node, to, format, animate) {
  if (!node) return;
  const target = [].concat(to).map((value) => Number(value) || 0);
  const from = node.awCount;
  node.awCount = target;
  clearInterval(node.awCountTimer);
  const still =
    !animate ||
    !from ||
    from.length !== target.length ||
    from.every((value, index) => value === target[index]) ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (still) {
    node.textContent = format(...target);
    return;
  }
  const start = performance.now();
  const step = () => {
    const progress = Math.min(1, (performance.now() - start) / STAT_COUNT_MS);
    const eased = 1 - Math.pow(1 - progress, 3);
    node.textContent = format(...target.map((value, index) => (progress >= 1 ? value : from[index] + (value - from[index]) * eased)));
    if (progress >= 1) clearInterval(node.awCountTimer);
  };
  node.awCountTimer = setInterval(step, STAT_COUNT_STEP_MS);
  step();
}

const countText = (value) => formatCount(Math.round(value));

// A stamp no Date can hold leaves the line empty instead of breaking the whole tile (#212).
function libraryRelativeTime(timestamp) {
  const seconds = parseUnlockTimeSeconds(timestamp);
  const date = new Date(seconds * 1000);
  if (seconds <= 0 || Number.isNaN(date.getTime())) return '';
  const lang = uiLang();
  const relative = intlFormat.formatRelativeTime(seconds, lang);
  const exact = intlFormat.formatDateTime(seconds, lang, { dateStyle: 'full', timeStyle: 'short' });
  return `<time class="library-scroll-text" datetime="${date.toISOString()}" title="${escapeHtml(
    exact
  )}"><span class="library-scroll-content">${escapeHtml(relative)}</span></time>`;
}

// Returns whether the text overflowed and now scrolls. Game Health passes its own text element.
function startLibraryTextScroll(container, text = container?.querySelector(':scope > .library-scroll-content')) {
  if (!container || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  if (!text) return false;
  const overflow = Math.max(0, Math.ceil(text.scrollWidth - container.clientWidth));
  if (overflow <= 2) return false;

  container._scrollAnimation?.cancel();
  container._scrollAnimation = text.animate(
    [
      { transform: 'translateX(0)', offset: 0 },
      { transform: 'translateX(0)', offset: 0.14 },
      { transform: `translateX(-${overflow}px)`, offset: 0.78 },
      { transform: `translateX(-${overflow}px)`, offset: 1 },
    ],
    {
      duration: Math.max(3200, overflow * 28),
      iterations: Infinity,
      direction: 'alternate',
      easing: 'ease-in-out',
    }
  );
  return true;
}

function stopLibraryTextScroll(container) {
  container?._scrollAnimation?.cancel();
  if (container) container._scrollAnimation = null;
}

// A played-time label: Intl.DurationFormat covers all 28 bundled languages; humanize-duration is
// kept only as the fallback, since its own language list does not cover every locale AW Next bundles.
function formatPlaytime(seconds, { units } = {}) {
  const total = Number(seconds);
  if (!Number.isFinite(total) || total <= 0) return '';
  const intlUnits = units || (total < 60 ? ['seconds'] : total >= 86400 ? ['days', 'hours'] : ['hours', 'minutes']);
  const viaIntl = intlFormat.formatDuration(total, uiLang(), { units: intlUnits });
  if (viaIntl) return viaIntl;
  const shortUnits = intlUnits.map((unit) => unit[0]);
  return humanizeDuration(total * 1000, { language: moment.locale(), fallbacks: ['en'], units: shortUnits, round: true, largest: 2 });
}

// Set by applyLibraryChrome, so a Settings preview, a Cancel and a save all repaint through one path.
let libraryPlaytimeMode = 'auto';

function libraryPlaytime(seconds) {
  const units = libraryChrome.playtimeUnits(seconds, libraryPlaytimeMode);
  return units ? formatPlaytime(seconds, { units }) : formatPlaytime(seconds);
}

function setLibraryPlaytimeMode(mode) {
  const next = libraryChrome.normalizePlaytimeUnits(mode);
  if (next === libraryPlaytimeMode) return;
  libraryPlaytimeMode = next;
  for (const appid of gameElements.keys()) paintTilePlaytime(appid);
}

// Repaints a tile's playtime row after its total was edited or reset.
function paintTilePlaytime(appid) {
  const box = $(gameElements.get(String(appid)) || []);
  if (box.length === 0) return;
  const text = libraryPlaytime(PlaytimeTracking.readSync(appid).playtime);
  const shown = text || '—';
  const row = box.find('.library-playtime').toggleClass('is-empty', !text);
  row.find('.library-scroll-text').attr('title', shown);
  row.find('.library-scroll-content').text(shown);
}

const PLAYTIME_REPEAT_DELAY_MS = 380;
const PLAYTIME_REPEAT_EVERY_MS = 70;
const PLAYTIME_ROLL_MS = 160;
const PLAYTIME_PAGE_STEP = 10;
const PLAYTIME_KEY_STEPS = Object.freeze({ ArrowUp: 1, ArrowDown: -1, PageUp: PLAYTIME_PAGE_STEP, PageDown: -PLAYTIME_PAGE_STEP });

// A changed number slides in from the side it counts towards, inside its own box: up when it grew.
function rollPlaytimeDigit(input, direction) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const from = still ? { opacity: 0.35 } : { opacity: 0.25, transform: `translateY(${direction > 0 ? 55 : -55}%)` };
  input.getAnimations().forEach((animation) => animation.cancel());
  input.animate([from, { opacity: 1, transform: 'none' }], { duration: PLAYTIME_ROLL_MS, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
}

// Press and hold: one step at once, then a steady repeat. Keyboard activation is a single step.
function holdToRepeat(button, action) {
  let delay = null;
  let repeat = null;
  const stop = () => {
    clearTimeout(delay);
    clearInterval(repeat);
  };
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    action(true);
    delay = setTimeout(() => {
      repeat = setInterval(() => action(false), PLAYTIME_REPEAT_EVERY_MS);
    }, PLAYTIME_REPEAT_DELAY_MS);
  });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) button.addEventListener(type, stop);
  button.addEventListener('click', (event) => {
    if (event.detail === 0) action(false);
  });
}

function playtimeStepButton(sign, unitName) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'aw-playtime-step';
  button.tabIndex = -1;
  button.setAttribute('aria-label', `${sign > 0 ? t('playtime-increase', 'Increase', 'Augmenter') : t('playtime-decrease', 'Decrease', 'Diminuer')} (${unitName})`);
  button.innerHTML = `<i class="fas fa-${sign > 0 ? 'plus' : 'minus'}" aria-hidden="true"></i>`;
  return button;
}

// One field: - / number / +. The wheel and the arrow keys step it too, carrying into the next unit.
function playtimeField(field, unit, value, { onType, onStep }) {
  const unitName = intlFormat.unitName(unit, uiLang());
  const label = document.createElement('label');
  label.className = 'aw-playtime-field';
  const box = document.createElement('div');
  box.className = 'aw-playtime-box';
  const input = document.createElement('input');
  input.type = 'text';
  input.inputMode = 'numeric';
  input.maxLength = 7;
  input.className = 'aw-playtime-input';
  input.value = String(value);
  input.setAttribute('aria-label', unitName);
  const minus = playtimeStepButton(-1, unitName);
  const plus = playtimeStepButton(1, unitName);
  box.append(minus, input, plus);
  const name = document.createElement('span');
  name.className = 'aw-playtime-unit';
  name.textContent = unitName;
  label.append(box, name);

  input.addEventListener('input', () => {
    input.value = input.value.replace(/\D+/g, '');
    onType();
  });
  input.addEventListener('focus', () => input.select());
  input.addEventListener('keydown', (event) => {
    const steps = PLAYTIME_KEY_STEPS;
    if (!(event.key in steps)) return;
    event.preventDefault();
    onStep(field, steps[event.key], false);
  });
  box.addEventListener(
    'wheel',
    (event) => {
      if (!event.deltaY) return;
      event.preventDefault();
      onStep(field, event.deltaY < 0 ? 1 : -1, true);
    },
    { passive: false }
  );
  holdToRepeat(minus, (first) => onStep(field, -1, first));
  holdToRepeat(plus, (first) => onStep(field, 1, first));
  return { label, input };
}

// Intl's unit identifier for a field: 'hours' is 'hour'.
function playtimeUnitOf(field) {
  return field.slice(0, -1);
}

function compactDurationTemplates() {
  return {
    days: t('duration-short-days', '{count}d', '{count} j'),
    hours: t('duration-short-hours', '{count}h', '{count} h'),
    minutes: t('duration-short-minutes', '{count}m', '{count} min'),
    seconds: t('duration-short-seconds', '{count}s', '{count} s'),
  };
}

// The "before -> after" line under the fields, in their units; the difference is shown once there is one.
function playtimeDiffLine(units) {
  const line = document.createElement('div');
  line.className = 'aw-playtime-diff';
  line.setAttribute('aria-live', 'polite');
  line.innerHTML =
    '<i class="fas fa-stopwatch" aria-hidden="true"></i><span class="was"></span><i class="fas fa-arrow-right arrow" aria-hidden="true"></i><span class="now"></span><span class="delta"></span>';
  const [was, now, delta] = ['.was', '.now', '.delta'].map((selector) => line.querySelector(selector));
  // The compact form ("4h 40m", unit marks from the locale) keeps before, after and the difference on one line.
  const short = (seconds) => intlFormat.formatCompactDuration(seconds, uiLang(), { units, templates: compactDurationTemplates() });
  const paint = (original, seconds) => {
    line.classList.toggle('is-invalid', seconds === null);
    if (seconds === null) {
      now.textContent = t('edit-playtime-invalid', 'This is not a playtime AW Next can read.', 'Ce temps de jeu n’est pas lisible par AW Next.');
      line.classList.remove('is-changed');
      return;
    }
    const change = seconds - original;
    line.classList.toggle('is-changed', change !== 0);
    line.classList.toggle('is-down', change < 0);
    was.textContent = short(original);
    now.textContent = short(seconds);
    delta.textContent = change ? `${change > 0 ? '+' : '-'}${short(Math.abs(change))}` : '';
  };
  return { line, paint };
}

function playtimeChip(icon, text, className = '') {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = `aw-chip ${className}`.trim();
  chip.innerHTML = `<i class="fas fa-${icon}" aria-hidden="true"></i> `;
  chip.append(text);
  return chip;
}

function playtimeActions() {
  const actions = document.createElement('div');
  actions.className = 'aw-prompt-actions';
  const hint = document.createElement('span');
  hint.className = 'aw-prompt-hint';
  hint.innerHTML = '<i class="fas fa-mouse" aria-hidden="true"></i> ';
  hint.append(t('playtime-hint', 'Wheel or arrow keys to adjust', 'Molette ou flèches pour ajuster'));
  const cancel = document.createElement('button');
  cancel.className = 'aw-prompt-button secondary';
  cancel.textContent = t('cancel', 'Cancel', 'Annuler');
  const save = document.createElement('button');
  save.className = 'aw-prompt-button primary';
  save.textContent = t('confirm', 'Confirm', 'Valider');
  actions.append(hint, cancel, save);
  return { actions, cancel, save };
}

async function savePlaytime(appid, seconds) {
  try {
    await PlaytimeTracking.setTotal(appid, seconds);
  } catch (err) {
    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'error',
      title: t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'),
      message: t('edit-playtime-failed', 'Could not save the playtime.', 'Impossible d’enregistrer le temps de jeu.'),
      detail: `${err}`,
    });
    return;
  }
  paintTilePlaytime(appid);
}

// "Edit playtime…": the game's band over three stepped fields, the change read back below them.
function editPlaytime(appid, name) {
  return new Promise((resolve) => {
    const game = gameList.find((entry) => String(entry.appid) === String(appid));
    const fields = playtimeInput.playtimeFields(libraryPlaytimeMode);
    const stored = PlaytimeTracking.readSync(appid).playtime;
    const original = playtimeInput.splitPlaytime(stored, fields);
    const originalSeconds = playtimeInput.joinPlaytime(original);
    const title = t('edit-playtime', 'Edit playtime…', 'Modifier le temps de jeu…').replace(/\s*(?:…|\.\.\.)$/, '');
    const overlay = document.createElement('div');
    overlay.className = 'aw-prompt-overlay';
    const box = document.createElement('div');
    box.className = 'aw-prompt has-band aw-playtime-editor';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', title);

    const inputs = {};
    const values = () => Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, input.value]));
    const diff = playtimeDiffLine(fields);
    const restore = playtimeChip('undo', t('playtime-restore', 'Original value', "Valeur d'origine"));
    const reset = playtimeChip('eraser', t('playtime-reset', 'Reset to zero', 'Remettre à zéro'), 'is-danger');
    const { actions, cancel, save } = playtimeActions();
    const refresh = () => {
      const seconds = playtimeInput.joinPlaytime(values());
      save.disabled = seconds === null;
      restore.disabled = seconds === originalSeconds;
      reset.disabled = seconds === 0;
      diff.paint(originalSeconds, seconds);
    };
    const show = (parts, direction, animate) => {
      for (const [field, input] of Object.entries(inputs)) {
        const next = String(parts[field]);
        if (input.value === next) continue;
        input.value = next;
        if (animate) rollPlaytimeDigit(input, direction);
      }
      refresh();
    };
    const step = (field, delta, animate) => show(playtimeInput.stepPlaytime(values(), field, delta, fields), delta, animate);

    const row = document.createElement('div');
    row.className = 'aw-playtime-fields';
    for (const field of fields) {
      const made = playtimeField(field, playtimeUnitOf(field), original[field], { onType: refresh, onStep: step });
      inputs[field] = made.input;
      row.append(made.label);
    }
    restore.onclick = () => show(original, Math.sign(originalSeconds - (playtimeInput.joinPlaytime(values()) ?? 0)), true);
    reset.onclick = () => show(playtimeInput.splitPlaytime(0, fields), -1, true);
    const chips = document.createElement('div');
    chips.className = 'aw-chip-row';
    chips.append(restore, reset);
    const body = document.createElement('div');
    body.className = 'aw-dialog-body';
    body.append(row, diff.line, chips);
    box.append(gameDialogBand({ glyph: 'fa-stopwatch', title, subtitle: name, game, appid }), body, actions);
    overlay.append(box);
    document.body.append(overlay);
    refresh();
    inputs.hours.focus();

    let answered = false;
    const close = () => {
      answered = true;
      overlay.classList.add('is-closing');
      setTimeout(() => overlay.remove(), 140);
      resolve();
    };
    cancel.onclick = () => {
      if (!answered) close();
    };
    save.onclick = () => {
      const seconds = playtimeInput.playtimeToSave(stored, values(), fields);
      if (answered || seconds === null) return;
      close();
      savePlaytime(appid, seconds);
    };
    overlay.onmousedown = (ev) => {
      if (ev.target === overlay) cancel.click();
    };
    box.onkeydown = (ev) => {
      if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') save.click();
      else if (ev.key === 'Escape') cancel.click();
    };
  });
}

function editPlaytimeMenuItem(appid, game) {
  return new remote.MenuItem({
    label: t('edit-playtime', 'Edit playtime…', 'Modifier le temps de jeu…'),
    click() {
      editPlaytime(appid, game ? gameTitleOf(game) : String(appid)).catch((err) => debug.error(err));
    },
  });
}

// "Edit last played…": the date alone, the total stays. A running session is told to keep it.
async function editLastPlayed(appid, game) {
  const stored = Number(PlaytimeTracking.readSync(appid).lastplayed) || 0;
  const at = await window.DateTimePrompt.open({
    glyph: 'fa-gamepad',
    title: t('edit-last-played', 'Edit last played…', 'Modifier la dernière partie…').replace(/\s*(?:…|\.\.\.)$/, ''),
    subtitle: game ? gameTitleOf(game) : String(appid),
    game,
    appid,
    initialMs: stored > 0 ? stored * 1000 : Date.now(),
    hint: t('edit-last-played-hint', 'Total playtime stays as it is.', 'Le temps de jeu total ne change pas.'),
  });
  if (!at) return;
  try {
    await PlaytimeTracking.setLastPlayed(appid, at);
  } catch (err) {
    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'error',
      title: t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'),
      message: t('edit-last-played-failed', 'Could not save the last played date.', 'Impossible d’enregistrer la date de dernière partie.'),
      detail: `${err}`,
    });
    return;
  }
  ipcRenderer.invoke('watchdog-pin-last-played', { appid: String(appid), at }).catch(() => {});
  paintLastPlayed(appid, at);
}

function paintLastPlayed(appid, seconds) {
  const box = $(gameElements.get(String(appid)) || []);
  if (box.length) {
    box.attr('data-lastplayed', seconds).data('lastplayed', seconds);
    const cell = box.find('.library-last-played').removeClass('is-empty');
    cell.children(':not(i)').remove();
    cell.append(libraryRelativeTime(seconds));
  }
  if (String($('#achievement .wrapper > .header').attr('data-appid')) === String(appid)) {
    $('#achievement .wrapper > .header .lastplayed span').text(intlFormat.formatDate(seconds, uiLang()));
    $('#achievement .wrapper > .header .lastplayed').css('display', 'inline-block');
  }
}

// One click on the wrong line of the menu wiped the counter, and nothing brings it back.
function confirmPlaytimeReset(appid, game) {
  const answer = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'warning',
    title: 'Achievement Watcher Next',
    message: t('playtime-reset-confirm-title', 'Reset the playtime of {game}?', 'Remettre à zéro le temps de jeu de {game} ?', { game: (game && gameTitleOf(game)) || appid }),
    detail: t('playtime-reset-confirm-message', 'Its total goes back to zero. This cannot be undone.', 'Son total revient à zéro. C’est irréversible.'),
    buttons: [t('cancel', 'Cancel', 'Annuler'), t('playtime-reset', 'Reset to zero', 'Remettre à zéro')],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  });
  return answer === 1;
}

function editLastPlayedMenuItem(appid, game) {
  return new remote.MenuItem({
    label: t('edit-last-played', 'Edit last played…', 'Modifier la dernière partie…'),
    click() {
      editLastPlayed(appid, game).catch((err) => debug.error(err));
    },
  });
}

// The Uplay R1/R2 repair lives in ui/uplayRepair.js.
function setLibraryBusyCursor(busy) {
  try {
    document.documentElement.classList.toggle('library-loading', busy === true);
  } catch (err) {
    debug.warn(`[cursor] ${err && err.message ? err.message : err}`);
  }
}

// Skeleton tiles fill the grid while a scan streams real games in. Without them a fast local
// install sits alone on screen, then the whole library pops in at once.
const MAX_SKELETON_TILES = 18;
const DEFAULT_SKELETON_TILES = 12;
const MIN_STREAMING_SKELETON_TILES = 6;
// One placeholder past whatever is still coming, so the grid keeps saying "there is more" until the
// scan actually finishes - clearSkeletonTiles() takes it away at the end.
const EXTRA_SKELETON_TILES = 1;
let skeletonStreamActive = false;
let skeletonSequence = 0;
// The live placeholders, in document order. Re-querying them per streamed game cost two full
// `:has()` traversals of a list that grows with every tile.
let skeletonTiles = [];
// Games the scan will actually deliver; null until makeList reports it.
let skeletonExpected = null;
let skeletonRendered = 0;

function skeletonTileHtml(index) {
  const delay = ((index || 0) % 6 * -0.2).toFixed(1);
  return `
    <li>
      <div class="game-box skeleton" aria-hidden="true" style="--skeleton-delay:${delay}s">
        <div class="header"></div>
        <div class="info">
          <div class="info-head"><div class="title"></div></div>
          <div class="progressBar"><span class="meter"></span></div>
        </div>
      </div>
    </li>`;
}

// Never show more placeholders than games still to arrive, so a 3-game library does not shimmer
// with 12 of them - plus the one deliberate extra.
function skeletonBudget(cap) {
  if (skeletonExpected === null) return cap;
  const remaining = Math.max(0, skeletonExpected - skeletonRendered);
  return Math.min(cap, remaining + EXTRA_SKELETON_TILES);
}

// Is this tile one the installed-only filter will hide? From the filter state and the tile's own
// flag, not its computed style, so the answer doesn't depend on layout having happened yet.
function tileHiddenByInstalledFilter(item) {
  if (!installedOnlyEnabled()) return false;
  return item.find('.game-box').attr('data-installed') === '0';
}

function appendSkeletonTiles(count) {
  // Asked for none after each streamed tile, and finding the list walks every tile in it.
  if (count <= 0) return;
  const list = $('#game-list ul');
  for (let i = 0; i < count; i++) {
    const tile = $(skeletonTileHtml(skeletonSequence++));
    list.append(tile);
    skeletonTiles.push(tile);
  }
}

function trimSkeletonTiles(target) {
  while (skeletonTiles.length > target) skeletonTiles.pop().remove();
}

function addSkeletonTiles(count) {
  skeletonStreamActive = true;
  skeletonSequence = 0;
  skeletonTiles = [];
  skeletonExpected = null;
  skeletonRendered = 0;
  $('#game-list').addClass('is-streaming');
  appendSkeletonTiles(count);
}

// makeList reports the real count before the first game resolves; resize to it.
function setSkeletonExpected(total) {
  if (!skeletonStreamActive || !(total > 0) || skeletonExpected === total) return;
  skeletonExpected = total;
  trimSkeletonTiles(skeletonBudget(MAX_SKELETON_TILES));
}

function replaceSkeletonWith(item) {
  // In front of the placeholders, which stay: removing one to add another back cost more than the tile.
  const skeleton = skeletonTiles[0];
  if (skeleton && skeleton.parent().length) skeleton.before(item);
  // The jQuery selector would walk every tile already placed to look for another list.
  else document.querySelector('#game-list ul').append(item[0]);
  // makeList's total includes games installed-only will hide via CSS. A hidden arrival is removed
  // from what's still expected instead of counted as delivered, so placeholders keep matching.
  if (tileHiddenByInstalledFilter(item)) {
    if (skeletonExpected !== null) skeletonExpected -= 1;
  } else {
    skeletonRendered += 1;
  }
  // Keep a short animated tail until makeList resolves, or a large library looks finished after
  // its first dozen games. The tail shrinks to nothing as the last games arrive.
  if (!skeletonStreamActive) return;
  const budget = skeletonBudget(MIN_STREAMING_SKELETON_TILES);
  if (skeletonTiles.length > budget) trimSkeletonTiles(budget);
  else appendSkeletonTiles(budget - skeletonTiles.length);
}

function clearSkeletonTiles() {
  skeletonStreamActive = false;
  skeletonTiles = [];
  skeletonExpected = null;
  skeletonRendered = 0;
  $('#game-list').removeClass('is-streaming');
  $('#game-list ul li:has(.game-box.skeleton)').remove();
}

// The library has delivered (stored list painted, scan finished or failed): from here on the header
// counters and the empty states speak for it. Until then app.css shows it as loading.
function markLibraryDelivered() {
  $('#home').removeClass('library-pending');
}

// Repaint one tile and the header counters from the current in-memory list.
function refreshLibraryProgressFor(appid, games) {
  const list = Array.isArray(games) ? games : [];
  const game = list.find((g) => g && String(g.appid) === String(appid));
  if (game && game.achievement) {
    paintTileProgress(game);
  }

  refreshProfileStats({ animate: true });
}

// The Watchdog keeps each game's unlock baseline in memory, so deleting the .db file is only half
// a reset; a running monitor would still diff against it. Best effort if the monitor isn't running.
async function forgetWatchdogBaseline(appid, { keepFile = false } = {}) {
  try {
    await ipcRenderer.invoke('watchdog-forget-achievement-baseline', String(appid), keepFile);
  } catch (err) {
    debug.warn(`[reset] the monitor could not be told to drop its baseline: ${formatErr(err)}`);
  }
}

// The Watchdog's copy of one relocked achievement goes back to locked, so earning it again notifies.
// Best effort, like forgetWatchdogBaseline: the app has already relocked the .db file itself.
async function relockWatchdogBaseline(appids, names) {
  for (const appid of appids) {
    try {
      await ipcRenderer.invoke('watchdog-relock-achievement', { appid: String(appid), names });
    } catch (err) {
      debug.warn(`[relock] the monitor could not be told to relock ${appid}: ${formatErr(err)}`);
    }
  }
}

// The main process only counts running games, it does not say which: any one refuses a relock.
// null when it cannot answer, which refuses too.
async function isAnyGameRunning() {
  try {
    const running = await ipcRenderer.invoke('game-activity:running');
    return running == null ? null : Boolean(running);
  } catch (err) {
    debug.warn(`[relock] could not ask whether a game is running: ${formatErr(err)}`);
    return null;
  }
}

function lockAchievementEntry(achievement) {
  achievement.Achieved = false;
  achievement.UnlockTime = 0;
  achievement.CurProgress = 0;
  delete achievement.manual;
  delete achievement.manualForced;
}

// Zeroes the in-memory copy of a game after its saves were cleared, then repaints: the library is
// only re-read from disk on a scan, so without this stale unlocks would linger until the next one.
function repaintGameAfterReset(appid, game) {
  lockGameInMemory(game);
  repaintGameView(appid);
}

// Reads every game again from disk. Settings also restores backups: a scan behind it keeps it open.
function rereadLibrary() {
  if (!$('#settings').is(':visible')) {
    refreshLibrary();
    return;
  }
  forgetDiscoveryCache();
  app.onStart();
}

function lockGameInMemory(game) {
  if (game && game.achievement && Array.isArray(game.achievement.list)) {
    for (const achievement of game.achievement.list) if (achievement) lockAchievementEntry(achievement);
    game.achievement.unlocked = 0;
  }
}

function repaintGameAfterRelock(appid, game, names) {
  const list = game && game.achievement && Array.isArray(game.achievement.list) ? game.achievement.list : [];
  const relocked = new Set([].concat(names).map((name) => String(name).toUpperCase()));
  for (const achievement of list) {
    if (achievement && relocked.has(String(achievement.name).toUpperCase())) lockAchievementEntry(achievement);
  }
  if (game && game.achievement) game.achievement.unlocked = list.filter((achievement) => achievement && achievement.Achieved).length;
  repaintGameView(appid);
}

function repaintGameView(appid) {
  const box = $('#game-list .game-box')
    .filter(function () {
      return String($(this).data('appid')) === String(appid);
    })
    .first();
  if (box.length) app.onGameBoxClick(box, gameList);
  refreshLibraryProgressFor(appid, gameList);
}

// Product names, shown as they are written, for the formats a relock refuses.
const RELOCK_FORMAT_NAMES = {
  smartsteamemu: 'SmartSteamEmu (stats.bin)',
  skidrow: 'SKIDROW (achieve.dat)',
  'stats-json': 'stats.json',
  'ps4-recomp': 'PS4 Recomp',
  'pc-port': 'PC Port',
};

// A save folder other games read too is left out of a reset (achievementResetTargets.foreignScope).
function logRefusedResetTargets(appid, blocked = []) {
  for (const entry of blocked) {
    if (!Object.values(resetReason).includes(entry.reason)) debug.log(`[reset] ${appid}: refused ${entry.path} (${entry.reason}), it is not this game's alone`);
  }
}

// TrophyNX's lists are scored on the save, which a reset never touches: said before it is approved.
function keptUnlocksText() {
  return t(
    'reset-ach-detail-kept',
    'AW Next’s own record of this game’s unlocks will be cleared. What the game’s save still shows comes back at the next scan: to start over, delete that save first.',
    'Le relevé des déblocages qu’AW Next garde pour ce jeu sera effacé. Ce que la sauvegarde du jeu montre encore reviendra au prochain scan : pour repartir de zéro, supprime d’abord cette sauvegarde.'
  );
}

// [message, detail] for a refused relock.
function relockRefusalText(refusal) {
  switch (refusal.reason) {
    case 'official':
      return [
        t('reset-ach-official', 'This game’s achievements are stored by its platform, not on this PC.', 'Les succès de ce jeu sont conservés par sa plateforme, pas sur ce PC.'),
        t('reset-ach-official-detail', 'Steam, GOG Galaxy, Ubisoft Connect, EA, Epic and Xbox keep unlocks on your account and re-synchronise them. Only the account itself can clear them.', 'Steam, GOG Galaxy, Ubisoft Connect, EA, Epic et Xbox conservent les succès sur ton compte et les resynchronisent. Seul le compte peut les effacer.'),
      ];
    case 'read-only':
      return [
        t(
          'reset-ach-read-only',
          'AW Next reads this game’s achievements from its save or your console, and never changes either.',
          'AW Next lit les succès de ce jeu dans sa sauvegarde ou sur ta console, et ne modifie jamais ni l’une ni l’autre.'
        ),
        '',
      ];
    case 'held-by':
      return [
        t('reset-ach-detail-blocked', 'Unlocks held by {sources} cannot be reset from here and are left untouched.', 'Les succès gérés par {sources} ne peuvent pas être réinitialisés ici et restent intacts.', {
          sources: refusal.holder,
        }),
        '',
      ];
    case 'running':
      return [
        t('relock-ach-running', 'Close the game first.', 'Ferme d’abord le jeu.'),
        t('relock-ach-running-detail', 'An emulator keeps its unlocks in memory and writes them back when the game closes, which would undo the relock.', 'Un émulateur garde ses succès en mémoire et les réécrit à la fermeture du jeu, ce qui annulerait le reverrouillage.'),
      ];
    case 'running-unknown':
      return [t('relock-ach-running-unknown', 'AW Next could not tell whether a game is running, so nothing was changed.', 'AW Next n’a pas pu savoir si un jeu est lancé, donc rien n’a été modifié.'), ''];
    case 'unsupported':
      return [
        t('relock-ach-unsupported', 'This save format cannot relock a single achievement.', 'Ce format de sauvegarde ne permet pas de reverrouiller un seul succès.'),
        t('relock-ach-unsupported-detail', 'Format: {format}. Reset achievements locks them all, with a backup.', 'Format : {format}. Réinitialiser les succès les reverrouille tous, avec une sauvegarde.', {
          format: RELOCK_FORMAT_NAMES[refusal.format] || refusal.format || '',
        }),
      ];
    case 'uncertain':
      return [t('relock-ach-uncertain', 'AW Next could not read this save well enough to change one achievement safely. Nothing was changed.', 'AW Next n’a pas pu lire cette sauvegarde assez bien pour modifier un seul succès sans risque. Rien n’a été modifié.'), `${refusal.file || ''}\n${refusal.message || ''}`.trim()];
    case 'registry-prefix':
      return [t('relock-ach-registry-prefix', 'This achievement is stored in the registry of a Wine prefix, which AW Next does not edit.', 'Ce succès est enregistré dans le registre d’un préfixe Wine, qu’AW Next ne modifie pas.'), ''];
    default:
      return [t('relock-ach-nothing', 'AW Next found no save that records this achievement as unlocked.', 'AW Next n’a trouvé aucune sauvegarde où ce succès est débloqué.'), ''];
  }
}

function relockConfirmDetail(relockPlan) {
  const files = relockPlan.edits.filter((edit) => edit.kind !== 'state');
  const shown = files.slice(0, 8).map((edit) => `• ${edit.path}`);
  if (files.length > shown.length) shown.push(t('reset-ach-more-files', '…and {count} more', '…et {count} de plus', { count: files.length - shown.length }));
  const detail = files.length ? [t('relock-ach-detail-files', '{count} file(s) will be backed up, then edited:', '{count} fichier(s) seront sauvegardés, puis modifiés :', { count: files.length }), ...shown] : [];
  if (relockPlan.registry.length) detail.push(t('relock-ach-detail-registry', '{count} registry value(s) will be set to 0.', '{count} valeur(s) du registre seront remises à 0.', { count: relockPlan.registry.length }));
  if (relockPlan.stat) {
    detail.push(t('relock-ach-detail-stat', 'Its counter "{stat}" goes back to 0 too; other achievements counted by it may show less progress.', 'Son compteur « {stat} » repasse aussi à 0 ; d’autres succès comptés par lui peuvent afficher moins de progression.', { stat: relockPlan.stat }));
  } else if (relockPlan.statUnknown) {
    detail.push(t('relock-ach-detail-stat-unknown', 'This game also keeps counters. If one of them unlocks this achievement, the game may unlock it again straight away.', 'Ce jeu garde aussi des compteurs. Si l’un d’eux débloque ce succès, le jeu peut le redébloquer aussitôt.'));
  }
  if (relockPlan.manual) detail.push(t('relock-ach-detail-manual', 'Its manual unlock will be cleared too.', 'Son déblocage manuel sera aussi effacé.'));
  detail.push('', t('reset-ach-detail-backup', 'Backup: {path}', 'Sauvegarde : {path}', { path: achievementReset.gameBackupRoot(relockPlan.appid) }));
  return detail.join('\n');
}

function relockManyConfirmDetail(relockPlan) {
  const detail = [relockConfirmDetail({ ...relockPlan, stat: null, manual: null })];
  if (relockPlan.stats.length > 0) {
    detail.unshift(t('relock-many-detail-stats', 'Their counters go back to 0 too ({stats}); other achievements counted by them may show less progress.', 'Leurs compteurs repassent aussi à 0 ({stats}) ; d’autres succès comptés par eux peuvent afficher moins de progression.', { stats: relockPlan.stats.join(', ') }));
  }
  if (relockPlan.manual.length > 0) detail.unshift(t('relock-many-detail-manual', 'Their manual unlocks will be cleared too.', 'Leurs déblocages manuels seront aussi effacés.'));
  if (relockPlan.skipped.length > 0) {
    detail.unshift(t('relock-many-detail-skipped', '{count} of them are not unlocked in any save and are left as they are.', '{count} d’entre eux ne sont débloqués dans aucune sauvegarde et restent tels quels.', { count: relockPlan.skipped.length }));
  }
  return detail.join('\n');
}

// Library multi-selection (#192): Ctrl+click and Shift+click pick tiles, a plain click clears them.
let selectedGames = new Set();
let selectionAnchor = null;

function visibleTileIds() {
  return $('#game-list .game-box')
    .toArray()
    .filter((el) => el.getClientRects().length > 0)
    .map((el) => String(el.getAttribute('data-appid')));
}

function paintLibrarySelection() {
  $('#game-list .game-box').each(function () {
    this.classList.toggle('is-selected', selectedGames.has(String(this.getAttribute('data-appid'))));
  });
  paintSelectionBar();
}

// The bar under the grid while tiles are picked: how many, add them to a collection, hide them, or let go.
function paintSelectionBar() {
  const bar = document.getElementById('library-selection-bar');
  if (!bar) return;
  const summary = librarySelection.selectionSummary(selectedGames, visibleTileIds());
  bar.hidden = summary.count === 0;
  if (bar.hidden) return;
  bar.setAttribute('aria-label', t('selection-count', '{count} selected', '{count} sélectionné(s)', { count: summary.count }));
  $('#library-selection-count').text(t('selection-count', '{count} selected', '{count} sélectionné(s)', { count: summary.count }));
  $('#library-selection-collections span').text(t('collections', 'Collections', 'Collections'));
  $('#library-selection-hide span').text(t('selection-hide', 'Hide', 'Masquer'));
  $('#library-selection-hide').attr('title', t('game-hide', 'Hide from view', 'Masquer de l’affichage'));
  const clear = t('selection-clear', 'Clear selection', 'Effacer la sélection');
  $('#library-selection-clear').attr({ title: clear, 'aria-label': clear });
}

function selectedVisibleGames() {
  return librarySelection.visibleSelection(selectedGames, visibleTileIds());
}

$(function () {
  $('#library-selection-clear').on('click', clearLibrarySelection);
  $('#library-selection-hide').on('click', () => {
    if (window.awCollections && window.awCollections.hideMany(selectedVisibleGames())) clearLibrarySelection();
  });
  $('#library-selection-collections').on('click', function () {
    const item = window.awCollections ? window.awCollections.gameMenuItem(selectedVisibleGames()) : null;
    if (!item || !item.submenu) return;
    const box = this.getBoundingClientRect();
    item.submenu.popup({ window: remote.getCurrentWindow(), x: Math.round(box.left), y: Math.round(box.top) });
  });
});

function clearLibrarySelection() {
  selectionAnchor = null;
  if (selectedGames.size === 0) return;
  selectedGames = new Set();
  paintLibrarySelection();
}

function onSelectionClick(box, e) {
  const id = String(box.getAttribute('data-appid'));
  selectedGames = librarySelection.select(selectedGames, id, {
    toggle: e.ctrlKey || e.metaKey,
    range: e.shiftKey,
    anchor: selectionAnchor,
    order: e.shiftKey ? visibleTileIds() : [],
  });
  if (!e.shiftKey || selectionAnchor == null) selectionAnchor = id;
  paintLibrarySelection();
}

function libraryTileName(appid) {
  return $('#game-list .game-box')
    .filter((_, el) => String(el.getAttribute('data-appid')) === String(appid))
    .find('.info .title span')
    .first()
    .text();
}

// "Remove from AW Next" for one game or a whole selection: a hand-added game is forgotten, any
// other one is blacklisted (Settings > General brings it back). One reload for the batch, since
// each reload redraws the library and used to send the user back to pick the next game.
async function removeGamesFromLibrary(appids) {
  let removed = 0;
  try {
    for (const appid of appids.map(String)) {
      const game = gameList.find((g) => g && String(g.appid) === appid);
      if (game?.manual || game?.source === 'Manual') {
        manualGames.remove(appid);
        await exeList.remove(appid);
        gameIndex.remove(appid);
      } else {
        // The name goes with the id so the Settings blacklist manager can show which game it is, and
        // the tile's other ids so it cannot come back as a listing it had merged or as a bare install.
        await blacklist.add(game ? game.appid : appid, game?.name || libraryTileName(appid) || '', game?.otherIds || []);
      }
      removed++;
    }
  } catch (err) {
    remote.dialog.showMessageBoxSync({
      type: 'error',
      title: t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'),
      message: t('blacklist-add-failed', 'Could not remove this game', 'Impossible de retirer ce jeu'),
      detail: `${err}`,
    });
  }
  if (removed > 0) {
    clearLibrarySelection();
    app.onStart();
  }
}

// The right-click menu of a selection of several tiles: the bulk actions only.
function popupSelectionMenu(appids) {
  const { Menu, MenuItem, nativeImage } = remote;
  const menuIcon = (name) => {
    const img = nativeImage.createFromPath(path.join(appPath, 'resources/img', name));
    return img.isEmpty() ? img : img.resize({ width: 16, height: 16, quality: 'best' });
  };
  const menu = new Menu();
  const collectionsItem = window.awCollections ? window.awCollections.gameMenuItem(appids) : null;
  if (collectionsItem) {
    menu.append(collectionsItem);
    menu.append(new MenuItem({ type: 'separator' }));
  }
  menu.append(
    new MenuItem({
      icon: menuIcon('cross.png'),
      label: t('reset-many-menu', 'Reset achievements of {count} games…', 'Réinitialiser les succès de {count} jeux…', { count: appids.length }),
      async click() {
        if (await app.resetAchievementsManyAction(appids)) clearLibrarySelection();
      },
    })
  );
  menu.append(
    new MenuItem({
      icon: menuIcon('cross.png'),
      label: t('remove-many-menu', 'Remove {count} games from AW Next', 'Retirer {count} jeux d’AW Next', { count: appids.length }),
      click: () => removeGamesFromLibrary(appids),
    })
  );
  menu.append(new MenuItem({ type: 'separator' }));
  menu.append(new MenuItem({ label: t('selection-clear', 'Clear selection', 'Effacer la sélection'), click: clearLibrarySelection }));
  menu.popup({ window: remote.getCurrentWindow() });
}

// The result of a bulk reset: how many games, then each one left as it was and why.
function showResetManyDone(done, failed) {
  for (const entry of failed) {
    debug.error(`[reset] rolled back for ${entry.game.appid}: ${entry.errors.map((error) => `${error.stage || ''} ${error.message}`).join('; ')}`);
  }
  const lines = [t('reset-ach-done-detail', 'Backup: {path}', 'Sauvegarde : {path}', { path: achievementReset.backupRoot() })];
  if (failed.length > 0) {
    lines.push('', t('reset-many-failed', 'Left as they were, they could not be reset:', 'Laissés tels quels, ils n’ont pas pu être réinitialisés :'));
    for (const entry of failed) lines.push(`• ${entry.game.name || entry.game.appid} - ${entry.errors.map((error) => error.message).join('; ')}`);
  }
  const answer = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: failed.length > 0 ? 'warning' : 'info',
    title: t('reset-ach-done-title', 'Achievements reset', 'Succès réinitialisés'),
    message: t('reset-many-done-message', '{count} game(s) reset. Unlock their achievements again in game and they will be announced as new.', '{count} jeu(x) réinitialisé(s). Débloque à nouveau leurs succès en jeu et ils seront annoncés comme neufs.', {
      count: done.length,
    }),
    detail: lines.join('\n'),
    buttons: [t('ok', 'OK', 'OK'), t('open-backup-folder', 'Open backup folder', 'Ouvrir la sauvegarde')],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  });
  if (answer === 1) remote.shell.openPath(achievementReset.backupRoot());
}

// The games of a bulk reset, then the skipped ones grouped by reason, then where the backups go.
function resetManyConfirmDetail(ready, skipped) {
  const names = (entries) => {
    const shown = entries.slice(0, 12).map((entry) => `• ${entry.game.name || entry.game.appid}`);
    if (entries.length > shown.length) shown.push(t('reset-ach-more-files', '…and {count} more', '…et {count} de plus', { count: entries.length - shown.length }));
    return shown;
  };
  const detail = ready.length ? [t('reset-many-detail-games', 'Each of these games is backed up, then reset:', 'Chacun de ces jeux est sauvegardé, puis réinitialisé :'), ...names(ready)] : [];
  const groups = [
    [achievementResetMany.SKIP.OFFICIAL, t('reset-many-detail-official', 'Skipped, their platform keeps the unlocks on your account:', 'Ignorés, leur plateforme garde les succès sur ton compte :')],
    [achievementResetMany.SKIP.READ_ONLY, t('reset-many-detail-read-only', 'Skipped, AW Next only reads their save or console:', 'Ignorés, AW Next ne fait que lire leur sauvegarde ou leur console :')],
    [achievementResetMany.SKIP.NOTHING, t('reset-many-detail-nothing', 'Skipped, nothing to reset yet:', 'Ignorés, rien à réinitialiser pour l’instant :')],
    [achievementResetMany.SKIP.ERROR, t('reset-many-detail-error', 'Skipped, their saves could not be read:', 'Ignorés, leurs sauvegardes n’ont pas pu être lues :')],
  ];
  for (const [reason, heading] of groups) {
    const entries = skipped.filter((entry) => entry.reason === reason);
    if (entries.length) detail.push('', heading, ...names(entries));
  }
  if (ready.length) detail.push('', t('reset-ach-detail-backup', 'Backup: {path}', 'Sauvegarde : {path}', { path: achievementReset.backupRoot() }));
  return detail.join('\n');
}

async function relockManyAchievements(game, appid, names) {
  const title = t('relock-many-title', 'Re-lock achievements', 'Reverrouiller des succès');
  let relockPlan;
  try {
    relockPlan = achievementRelock.planMany(game, names, { gameRunning: await isAnyGameRunning(), library: gameList });
  } catch (err) {
    debug.error(`[relock] planning failed for ${appid} (${names.length} achievements) => ${formatErr(err)}`);
    showRelockFailure(err);
    return false;
  }
  if (relockPlan.refusal) {
    const [message, detail] =
      relockPlan.refusal.reason === 'nothing'
        ? [t('relock-many-nothing', 'AW Next found no save that records these achievements as unlocked.', 'AW Next n’a trouvé aucune sauvegarde où ces succès sont débloqués.'), '']
        : relockRefusalText(relockPlan.refusal);
    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), { type: 'info', title, message, detail });
    return false;
  }
  const confirmed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'warning',
    title: t('relock-many-confirm-title', 'Re-lock these achievements?', 'Reverrouiller ces succès ?'),
    message: t('relock-many-confirm-message', '{count} achievements go back to locked in {game}, so the game can unlock them again.', '{count} succès repassent en verrouillé dans {game}, pour que le jeu puisse les débloquer à nouveau.', {
      count: relockPlan.achievements.length,
      game: game.name || relockPlan.appid,
    }),
    detail: relockManyConfirmDetail(relockPlan),
    buttons: [t('cancel', 'Cancel', 'Annuler'), t('relock-ach-confirm-button', 'Re-lock', 'Reverrouiller')],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  });
  if (confirmed !== 1) return false;
  let result;
  try {
    result = achievementRelock.run(relockPlan, { gameRunning: await isAnyGameRunning() });
  } catch (err) {
    debug.error(`[relock] failed for ${appid} (${relockPlan.achievements.length} achievements) => ${formatErr(err)}`);
    showRelockFailure(err);
    return false;
  }
  if (result.refusal) {
    const [message, detail] = relockRefusalText(result.refusal);
    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), { type: 'info', title, message, detail });
    return false;
  }
  if (!result.ok) {
    debug.error(`[relock] rolled back for ${appid}: ${result.errors.map((entry) => `${entry.stage} ${entry.message}`).join('; ')}`);
    showRelockFailure(runFailureText(result));
    return false;
  }
  await relockWatchdogBaseline([...new Set([game.appid, game.steamappid].filter((id) => id != null && id !== '').map(String))], relockPlan.achievements);
  repaintGameAfterRelock(appid, game, relockPlan.achievements);
  showRelockDone(result, relockPlan.achievements.length);
  return true;
}

function showRelockDone(result, count = 1) {
  const backup = t('reset-ach-done-detail', 'Backup: {path}', 'Sauvegarde : {path}', { path: result.backupDir });
  const answer = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: result.errors.length > 0 ? 'warning' : 'info',
    title: count > 1 ? t('relock-many-done-title', 'Achievements re-locked', 'Succès reverrouillés') : t('relock-ach-done-title', 'Achievement re-locked', 'Succès reverrouillé'),
    message:
      count > 1
        ? t('relock-many-done-message', 'Unlock them again in game and they will be announced as new.', 'Débloque-les à nouveau en jeu et ils seront annoncés comme neufs.')
        : t('relock-ach-done-message', 'Unlock it again in game and it will be announced as new.', 'Débloque-le à nouveau en jeu et il sera annoncé comme neuf.'),
    detail: [backup, ...result.errors.map((entry) => `• ${entry.path} - ${entry.message}`)].join('\n'),
    buttons: [t('ok', 'OK', 'OK'), t('open-backup-folder', 'Open backup folder', 'Ouvrir la sauvegarde')],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  });
  if (answer === 1) remote.shell.openPath(result.backupDir);
}

// What a rolled-back relock or reset tells the user: each failure, then where the backup is.
function runFailureText(result) {
  return [
    ...result.errors.map((entry) => `• ${entry.path} - ${entry.message}`),
    '',
    t('reset-ach-done-detail', 'Backup: {path}', 'Sauvegarde : {path}', { path: result.backupDir }),
  ].join('\n');
}

function showRelockFailure(err) {
  remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'error',
    title: t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'),
    message: t('relock-ach-failed', 'The achievement could not be re-locked.', 'Le succès n’a pas pu être reverrouillé.'),
    detail: `${err && (err.message || err)}`,
  });
}

// Open catalog links only after validating their http(s) scheme.
function openCatalogLink(url) {
  return openExternalSafe(remote.shell, url, (rejected) => {
    debug.warn(`[crackfix] refused to open a non-http(s) link: ${String(rejected).slice(0, 120)}`);
    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'warning',
      title: t('crakfiles', 'CrakFiles'),
      message: t(
        'link-not-opened',
        'This link was not opened because it is not a web address.',
        "Ce lien n'a pas \u00e9t\u00e9 ouvert car ce n'est pas une adresse web."
      ),
      detail: String(rejected || ''),
    });
  });
}

// Tracks in-flight uninstall completions so the list refreshes once the uninstaller (or Steam) has
// actually removed the game. One poll per (mode, appid, folder), so repeat clicks don't stack timers.
const uninstallPolls = new Map();
function pollUninstallCompletion({ appid, gameDir, mode } = {}) {
  const key = `${mode}|${String(appid)}|${String(gameDir || '')}`;
  if (uninstallPolls.has(key)) return;
  const started = Date.now();
  const timer = setInterval(() => {
    const elapsed = Date.now() - started;
    let done = false;
    if (mode === 'local') {
      done = gameDir ? !fs.existsSync(gameDir) : false;
    } else if (mode === 'steam') {
      const gameDirGone = gameDir ? !fs.existsSync(gameDir) : false;
      const info = /^[0-9]+$/.test(String(appid)) ? uninstall.getSteamUninstallInfo(appid) : null;
      done = gameDirGone || (info && info.installed === false);
    }
    if (done || elapsed >= 120000) {
      clearInterval(timer);
      uninstallPolls.delete(key);
      if (done) setTimeout(() => app.onStart(), 800);
    }
  }, 3000);
  uninstallPolls.set(key, timer);
}

// Convert Error, string, and plain-object failures into readable text.
function formatErr(err) {
  if (err == null) return 'unknown error';
  if (err instanceof Error) return err.message || String(err);
  if (typeof err === 'string') return err;
  if (typeof err === 'object') {
    const msg = err.message || err.error || err.reason;
    if (msg) return err.code && String(err.code) !== String(msg) ? `${msg} (${err.code})` : String(msg);
    try {
      return JSON.stringify(err);
    } catch {
      return String(err);
    }
  }
  return String(err);
}

// Cache source icons so each distinct source needs one IPC lookup.
const sourceImgCache = new Map();
function getSourceImg(source) {
  if (sourceImgCache.has(source)) return sourceImgCache.get(source);
  const localPath = ipcRenderer.sendSync('fetch-source-img', source);
  const img = localPath && path.isAbsolute(localPath) ? pathToFileURL(localPath).href : localPath;
  sourceImgCache.set(source, img);
  return img;
}

// Cover-art overrides (per-appid; cfg/covers.db). One-time: pre-orientation covers get split by
// their image's own shape, so switching portrait/landscape stops reusing the wrong picture.
try {
  const split = coverStore.splitLegacyByShape();
  if (split.length > 0) debug.log(`[cover] bound ${split.length} custom cover(s) to the orientation of their artwork`);
} catch (err) {
  debug.warn(`[cover] could not classify legacy overrides: ${err.message || err}`);
}
// In-memory snapshot so the render path can apply an override synchronously (no disk read per tile).
let coverOverrides = coverStore.readAll();
function reloadCoverOverrides() {
  coverOverrides = coverStore.readAll();
}
// Fill / whole / stretch per tile (cfg/coverFit.json), snapshotted for the same reason.
let coverFits = coverFit.readAll();
function reloadCoverFits() {
  coverFits = coverFit.readAll();
}
function coverFitFor(appid, orientation) {
  const fit = (coverFits[String(appid)] || {})[orientation];
  return coverFit.FITS.includes(fit) ? fit : coverFit.DEFAULT_FIT;
}
// "Whole" draws the picture again over a blurred copy of the tile's own background (app.css). The
// sharp copy is a child, not ::after: the gloss sweep owns ::after and used to hide it.
function applyCoverFit(headerEl, appid, orientation) {
  const element = headerEl && headerEl[0];
  if (!element) return;
  const fit = coverFitFor(appid, orientation);
  headerEl.toggleClass('cover-fit-contain', fit === 'contain').toggleClass('cover-fit-stretch', fit === 'stretch');
  element.style.setProperty('--cover-url', fit === 'contain' ? element.style.backgroundImage || 'none' : '');
  const whole = element.querySelector(':scope > .cover-fit-whole');
  if (fit === 'contain' && !whole) {
    const layer = document.createElement('span');
    layer.className = 'cover-fit-whole';
    layer.setAttribute('aria-hidden', 'true');
    element.prepend(layer);
  } else if (fit !== 'contain' && whole) whole.remove();
}
// `orientation` ('portrait' | 'landscape') selects between independently-set covers; omitted, this
// falls back to whatever legacy single value is on record (applies to every orientation).
function coverOverrideFor(appid, orientation) {
  const id = String(appid);
  const override = coverStore.valueForOrientation(coverOverrides[id] || null, orientation);
  if (override && !coverStore.isUsable(override)) {
    const recovered = coverStore.recoverRemote(override);
    if (recovered) {
      // Old SteamGridDB selections retain their content hash in the deleted cache filename. Restore
      // the exact CDN URL now; it no longer depends on steam_cache and can be downloaded again.
      try {
        coverStore.set(id, recovered, orientation);
        reloadCoverOverrides();
        debug.log(`[cover] recovered SteamGridDB override for ${id}`);
      } catch (err) {
        debug.warn(`[cover] recovered override for ${id} not saved => ${(err && err.message) || err}`);
      }
      return recovered;
    }
    // A pre-fix covers.db can still reference steam_cache after that cache was already removed.
    // Drop only the broken reference so the normal cover fallback renders instead of a blank tile.
    coverStore.remove(id, orientation);
    reloadCoverOverrides();
    debug.warn(`[cover] removed missing override for ${id}`);
    return null;
  }
  return override;
}
// Square game-logo overrides (per-appid; cfg/gameIcons.db), same lifecycle as the cover overrides:
// an in-memory snapshot avoids a disk read per render, and a broken reference is dropped, not painted.
let gameIconOverrides = gameIconStore.readAll();
function reloadGameIconOverrides() {
  gameIconOverrides = gameIconStore.readAll();
}
function gameIconOverrideFor(appid) {
  const id = String(appid);
  const override = gameIconOverrides[id] || null;
  if (!override) return null;
  if (gameIconStore.isUsable(override)) return override;
  gameIconStore.remove(id);
  reloadGameIconOverrides();
  debug.warn(`[icon] removed missing game-icon override for ${id}`);
  return null;
}
// Platform picks (cfg/platforms.db), snapshotted like the logos: every tile and filter pass asks.
let platformOverrides = platformOverrideStore.readAll();
function reloadPlatformOverrides() {
  platformOverrides = platformOverrideStore.readAll();
}
function platformOverrideFor(appid) {
  return (appid != null && platformOverrides[String(appid)]) || null;
}
// The picked platform, else the console a game added by hand was given or RecompLauncher: '' keeps the detected one.
function platformChoiceFor(game) {
  return platformGroups.platformChoiceOf(game, platformOverrideFor(game && game.appid));
}
// Achievement-page background picks (cfg/backgrounds.db). Read once per page open, so no snapshot.
function backgroundOverrideFor(appid) {
  const override = backgroundStore.get(String(appid));
  if (!override) return null;
  if (backgroundStore.isUsable(override)) return override;
  backgroundStore.remove(String(appid));
  debug.warn(`[background] removed missing background override for ${appid}`);
  return null;
}

/*
  Steam's page background is dark and blue-tinted by design, so under the page veil the game was
  barely there. Its library hero is the key art Steam's own library shows. The page background
  stays the fallback for a game without one: newer appids keep it only under a hashed path.
*/
const { isSteamPageBackground } = artFallback;
async function steamHeroBackground(game) {
  const appid = String(game.steamappid || game.appid);
  if (!/^\d+$/.test(appid)) return null;
  // A failed download is "no hero": the page background is then the fallback.
  return ipcRenderer.invoke('fetch-icon', 'library_hero.jpg', appid).catch(() => null);
}

function applyCoverBackground(appid, value) {
  const el = $(`#game-header-${appid}`);
  if (!value || value === 'none') {
    el.css({ background: 'none', backgroundSize: '', backgroundPosition: '', backgroundRepeat: '' });
  } else {
    el.css({ backgroundImage: cssUrl(value), backgroundSize: 'cover', backgroundPosition: 'center center', backgroundRepeat: 'no-repeat' });
  }
}

// Forgets the cached art of a cover and fetches it again; without a new one, the old files come back.
async function redownloadCover(folders, fetchCover) {
  const aside = [];
  let fetched = false;
  try {
    for (const folder of folders) {
      const old = `${folder}.old`;
      removeTreeForce(old);
      if (!fs.existsSync(folder)) continue;
      renameRetry(folder, old);
      aside.push({ folder, old });
    }
    fetched = await fetchCover();
  } finally {
    for (const { folder, old } of aside) {
      removeTreeForce(fetched ? old : folder);
      if (!fetched) renameRetry(old, folder);
    }
  }
  return fetched;
}

// A value the browser can paint: schema tokens pass through (caller resolves them first), but an
// absolute Windows path becomes a file URL or Chromium reads it as relative.
function imageDisplayUrl(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  return path.isAbsolute(text) ? pathToFileURL(text).href : text;
}

// The list header's icon and the overview's, painted and given their right-click menu together.
const HEADER_ICON_SELECTOR = '#achievement .wrapper > .header .title .icon, #game-overview .game-overview-icon';

// The artwork the square logo can be cut from, best first.
function headerIconSourcesFor(game) {
  const img = (game && game.img) || {};
  return [img.icon, img.logo, img.portrait, img.header].filter(Boolean);
}

/*
  The executable this game runs, for the sole purpose of reading the icon out of it.

  cfg/exeList.db only holds a path once the user has linked one for the Play button, which almost
  no game has: on its own it left the executable icon unreachable for exactly the cracked and
  brand-new titles that have no store artwork either. The scan's own detection is the answer, and
  only when it is confident - the same rule Game Health already applies to it.
*/
function gameExecutablePath(game, linkedExe = '') {
  const linked = String(linkedExe || '').trim();
  if (linked) return linked;
  const detected = game && game.exeConfident ? String(game.exe || '').trim() : '';
  if (!detected) return '';
  try {
    return fs.existsSync(detected) ? detected : '';
  } catch {
    return '';
  }
}

// The first square-ish image the game itself ships, as a file URL. Offline last resort for the
// header icon and the icon picker's "Game folder" tiles.
function localGameIconUrls(game) {
  try {
    return localIcons.gameIconCandidates(game).map((file) => pathToFileURL(file).href);
  } catch (err) {
    debug.warn(`[icon] local game icon lookup failed => ${err.message || err}`);
    return [];
  }
}

// The console a game comes from, whose logo its header icon shows while it has no icon of its own.
function gameBrand(game) {
  if (!game) return '';
  if (game.system === 'playstation') return 'playstation';
  return sourceIdentity.consoleBrandOf(game.source);
}

/*
  A game's square icon as a URL, or '' when it has none: the user's own pick, then the host's square
  logo (community set or cropped artwork), then artwork shipped in the game folder. Every view that
  shows a game's icon asks here, so the same game never wears two. `onLookup` runs before the slow part.
*/
async function resolveGameIcon(game, onLookup) {
  const cacheAppid = game.steamappid || game.appid;

  const override = gameIconOverrideFor(game.appid);
  if (override) {
    if (!/^https?:/i.test(override)) return imageDisplayUrl(override);
    const local = await ipcRenderer.invoke('fetch-icon', override, cacheAppid).catch(() => null);
    if (local && local !== override) return imageDisplayUrl(local);
    // A remote pick that cannot be downloaded is not a reason to show nothing: fall through to the
    // normal chain, exactly like a cover override whose source went away.
    debug.warn(`[icon] custom game icon for ${game.appid} could not be downloaded`);
  }

  const sources = headerIconSourcesFor(game);
  // No store artwork at all is exactly the case the executable's own icon exists for (a cracked or
  // brand-new title), so the host is still asked; only a game with nothing anywhere stays local.
  const exe = gameExecutablePath(game);
  if (sources.length > 0 || exe) {
    if (onLookup) onLookup();
    try {
      // Also the library appid: artwork is cached under the Steam one, but the linked executable is
      // recorded under the library one, which the host needs to read the exe icon.
      const resolved = await ipcRenderer.invoke('resolve-square-logo', {
        appid: cacheAppid,
        libraryAppid: game.appid,
        name: game.name || '',
        sources,
        exe,
        platform: game.platform || '',
      });
      if (resolved) return imageDisplayUrl(resolved);
    } catch (err) {
      debug.warn(`[icon] square logo lookup failed => ${err.message || err}`);
    }
  }
  return localGameIconUrls(game)[0] || '';
}

async function paintGameHeaderIcon(game) {
  // The element is shared across game pages; another can open while this resolves, so the header's
  // own appid is the freshness check for every branch.
  const stillOnScreen = () => String($('#achievement .wrapper > .header').attr('data-appid')) === String(game.appid);
  // With no artwork at all, go back to the neutral CSS surface, or the previous game's icon stays
  // behind and reads as if this page belonged to another game. Looked up when painting: the
  // overview's icon may be built while this resolves.
  const paint = (value) => {
    if (!stillOnScreen()) return;
    const iconEl = $(HEADER_ICON_SELECTOR);
    iconEl.css('background', value ? cssUrl(value) : '');
    // A console game shows its platform's logo only while it has no icon of its own.
    iconEl.toggleClass('has-game-icon', !!value);
  };
  const paintLoading = () => paint(pathToFileURL(path.join(appPath, 'resources/img/loading.gif')).href);
  paint(await resolveGameIcon(game, paintLoading));
}

function setLibraryArtworkFeedback(headerEl, state, retry) {
  const header = headerEl && headerEl[0];
  if (!header) return;
  let feedback = header.querySelector('.library-artwork-feedback');
  if (!state || state === 'clear') {
    header.classList.remove('artwork-error', 'artwork-missing');
    feedback?.remove();
    return;
  }
  if (!feedback) {
    feedback = document.createElement('div');
    feedback.className = 'library-artwork-feedback';
    feedback.setAttribute('role', 'status');
    feedback.setAttribute('aria-live', 'polite');
    const icon = document.createElement('i');
    icon.setAttribute('aria-hidden', 'true');
    const message = document.createElement('span');
    message.className = 'library-artwork-feedback-message';
    const retryButton = document.createElement('button');
    retryButton.type = 'button';
    retryButton.className = 'library-artwork-retry';
    feedback.append(icon, message, retryButton);
    header.append(feedback);
  }
  const networkFailed = state === 'failed';
  header.classList.toggle('artwork-error', networkFailed);
  header.classList.toggle('artwork-missing', !networkFailed);
  const icon = feedback.querySelector('i');
  const message = feedback.querySelector('.library-artwork-feedback-message');
  const retryButton = feedback.querySelector('.library-artwork-retry');
  icon.className = networkFailed ? 'fas fa-exclamation-triangle' : 'fas fa-image';
  message.textContent = networkFailed
    ? t('artwork-fetch-failed', 'Could not fetch artwork', 'Impossible de récupérer le visuel')
    : t('artwork-not-found', 'No artwork found', 'Aucun visuel trouvé');
  retryButton.textContent = t('retry-artwork', 'Retry', 'Réessayer');
  retryButton.title = t('retry-artwork', 'Retry', 'Réessayer');
  retryButton.setAttribute('aria-label', t('retry-artwork', 'Retry', 'Réessayer'));
  retryButton.onclick = (event) => {
    event.preventDefault();
    event.stopPropagation();
    retry?.();
  };
}

// Fetch the preferred cover, then walk every usable artwork source before accepting a blank tile.
async function applyCoverWithFallback(game, headerEl, imgName, orientation = 'landscape', tried, generation = artworkLoadGeneration, { sameShapeOnly = false } = {}) {
  const img = (game && game.img) || {};
  const fallback = (current) => {
    // Shapes aren't interchangeable (landscape 460x215/920x430 vs portrait 600x900). sameShapeOnly
    // is the first pass: only the requested shape, left empty rather than settling for the wrong one.
    const sameShape = orientation === 'portrait' ? [img.portrait] : [img.header, img.landscape];
    const otherShape = artFallback.crossShapeFallbacks(img, orientation === 'portrait');
    const candidates = sameShapeOnly ? sameShape : [...sameShape, ...otherShape];
    return candidates.find((candidate) => candidate && candidate !== current && !(tried && tried.has(candidate))) || null;
  };
  if (!imgName || (tried && tried.has(imgName))) {
    if (generation !== artworkLoadGeneration) return { ok: false, reason: 'stale' };
    headerEl.css('background', 'none');
    return { ok: false, reason: 'missing' };
  }
  tried = tried || new Set();
  tried.add(imgName);
  try {
    const localPath = await ipcRenderer.invoke('fetch-icon', imgName, game.steamappid || game.appid);
    if (generation !== artworkLoadGeneration) return { ok: false, reason: 'stale' };
    const localExists = path.isAbsolute(String(localPath)) ? fs.existsSync(String(localPath)) : /^file:/i.test(String(localPath));
    if (localPath && (localPath !== imgName || localExists)) {
      headerEl.css('background', cssUrl(localPath));
      return { ok: true, source: imgName, localPath };
    }
  } catch {}
  const alt = fallback(imgName);
  if (alt) return applyCoverWithFallback(game, headerEl, alt, orientation, tried, generation, { sameShapeOnly });
  if (generation !== artworkLoadGeneration) return { ok: false, reason: 'stale' };
  headerEl.css('background', 'none');
  // A url that failed to download is a missing image, not a network diagnosis: only a source that
  // reported networkError may claim that (see recoverLibraryCover).
  return { ok: false, reason: 'missing' };
}

// The tool's own question says where the code comes from; a repeated question means the last one failed.
function steamGuardDescription(question) {
  if (/(incorrect|invalid|wrong|expired|try again)/i.test(question))
    return t('steam-guard-retry', "That code didn't work. Enter the newest one.", "Ce code n'a pas marché. Saisis le plus récent.");
  if (/mail/i.test(question))
    return t('enter-the-code-sent-by-email-to-confirm-the-steam-login', 'Enter the code sent by email to confirm the Steam login.', 'Saisis le code reçu par e-mail pour confirmer la connexion Steam.');
  if (/(2fa|two.?factor|mobile|authenticator|\bapp\b)/i.test(question))
    return t('steam-guard-app-code', 'Enter the code from the Steam Mobile app to confirm the Steam login.', "Saisis le code de l'appli Steam Mobile pour confirmer la connexion Steam.");
  return t('steam-guard-generic-code', 'Enter your Steam Guard code to confirm the Steam login.', 'Saisis ton code Steam Guard pour confirmer la connexion Steam.');
}

// Styled in-app text prompt (Electron disables window.prompt). Resolves to the trimmed value or null.
// allowEmpty: an empty Confirm resolves '' instead of null, for a field where empty means "clear".
// title and icon name the action (the menu item's own label), so the card does not read "Input required".
function promptText(message, defaultValue = '', type = 'text', { allowEmpty = false, maxLength = 0, title: promptTitle = '', icon: promptIcon = '' } = {}) {
  return new Promise((resolve) => {
    const isSteamGuard = /(steam.*(?:2fa|guard)|(?:2fa|guard|e-?mail|auth).*code|two.?factor)/i.test(message);
    const overlay = document.createElement('div');
    overlay.className = 'aw-prompt-overlay';
    const box = document.createElement('div');
    box.className = 'aw-prompt';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    const heading = document.createElement('div');
    heading.className = 'aw-prompt-heading';
    const icon = document.createElement('span');
    icon.className = 'aw-prompt-icon';
    icon.innerHTML = `<i class="fas ${isSteamGuard ? 'fa-shield-alt' : promptIcon || 'fa-keyboard'}"></i>`;
    const copy = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'aw-prompt-title';
    title.textContent = isSteamGuard ? 'Steam Guard' : promptTitle.replace(/\s*(?:…|\.\.\.)$/, '') || t('input-required', 'Input required', 'Saisie requise');
    const label = document.createElement('div');
    label.className = 'aw-prompt-description';
    label.textContent = isSteamGuard ? steamGuardDescription(message) : message;
    copy.append(title, label);
    heading.append(icon, copy);
    const input = document.createElement('input');
    input.type = type;
    input.value = defaultValue;
    input.className = `aw-prompt-input${isSteamGuard ? ' code' : ''}`;
    if (maxLength > 0) input.maxLength = maxLength;
    if (isSteamGuard) {
      input.maxLength = 10;
      input.autocomplete = 'one-time-code';
      input.spellcheck = false;
      input.setAttribute('aria-label', t('steam-guard-code', 'Steam Guard code', 'Code Steam Guard'));
    }
    // Says who asks and that Cancel is harmless: the card otherwise pops up with no context.
    const note = document.createElement('div');
    note.className = 'aw-prompt-note';
    note.id = 'aw-prompt-note';
    note.innerHTML = '<i class="fas fa-lock" aria-hidden="true"></i>';
    note.append(
      document.createTextNode(
        t(
          'steam-guard-note',
          'Steam asks for this because the emulator tools sign in to fetch achievement data. The code only goes to Steam, and Cancel skips this step.',
          "Steam le demande car les outils d'émulateur se connectent pour récupérer les données des succès. Le code ne part que chez Steam, et Annuler saute cette étape."
        )
      )
    );
    if (isSteamGuard) input.setAttribute('aria-describedby', note.id);
    const row = document.createElement('div');
    row.className = 'aw-prompt-actions';
    const cancel = document.createElement('button');
    cancel.className = 'aw-prompt-button secondary';
    cancel.textContent = t('cancel', 'Cancel', 'Annuler');
    const ok = document.createElement('button');
    ok.className = 'aw-prompt-button primary';
    ok.textContent = t('confirm', 'Confirm', 'Valider');
    row.append(cancel, ok);
    box.append(heading, input, ...(isSteamGuard ? [note] : []), row);
    if (isSteamGuard) {
      const syncOk = () => {
        input.value = input.value.replace(/\s+/g, '').toUpperCase();
        ok.disabled = !input.value;
      };
      input.addEventListener('input', syncOk);
      syncOk();
    }
    overlay.append(box);
    document.body.append(overlay);
    input.focus();
    input.select();
    // The card leaves the way it came, briefly; the answer is given at once, not after the fade.
    let answered = false;
    const done = (val) => {
      if (answered) return;
      answered = true;
      overlay.classList.add('is-closing');
      setTimeout(() => overlay.remove(), 140);
      resolve(val);
    };
    cancel.onclick = () => done(null);
    ok.onclick = () => done(input.value.trim() || (allowEmpty ? '' : null));
    overlay.onmousedown = (ev) => {
      if (ev.target === overlay) done(null);
    };
    input.onkeydown = (ev) => {
      if (ev.key === 'Enter') ok.click();
      else if (ev.key === 'Escape') cancel.click();
    };
  });
}
// Share the modal with the Steam-login test and emulator setup prompts.
window.awPromptText = promptText;

async function downloadLibraryCover(url, cacheAppid) {
  if (!url) return { path: null, source: null, reason: 'missing' };
  try {
    const local = await ipcRenderer.invoke('fetch-icon', url, cacheAppid);
    return local && local !== url ? { path: local, source: url, reason: null } : { path: null, source: url, reason: 'failed' };
  } catch {
    return { path: null, source: url, reason: 'failed' };
  }
}

// The name SteamGridDB is asked under: the title the user gave the game first (util/gameTitle.js),
// then the English title of a list read in the player's language (#266).
function artSearchTitle(game) {
  const english = game && Array.isArray(game.artTitles) ? game.artTitles.find((title) => typeof title === 'string' && title.trim()) : '';
  return gameTitle.customTitle(game) || english || (game && game.name) || '';
}

async function recoverLibraryCover(game, orientation, { force = false } = {}) {
  const identity = String((game && (game.steamappid || game.appid)) || game?.name || '');
  if (!identity) return { path: null, reason: 'missing' };
  const searchTitle = artSearchTitle(game);
  // A rename is a new question: the "none" remembered under the old name must not answer it.
  const key = `${orientation}:${identity}${searchTitle !== (game.name || '') ? `:${searchTitle.toLowerCase()}` : ''}`;
  // One lookup per key at a time, and a conclusive "none" is remembered on disk (util/coverRecovery.js).
  return coverRecovery().resolve(key, { force }, async () => {
      const cacheAppid = game.steamappid || game.appid;
      const steamAppid = steamAppidOf(game);
      let failure = false;
      let networkUnavailable = false;

      // Steam is authoritative and cheaper, but a HEAD probe isn't enough: only stop once fetch-icon
      // actually cached a usable file, else continue to SteamGridDB.
      if (steamAppid) {
        const steamResult = await ipcRenderer
          .invoke('get-steam-cdn-covers-status', steamAppid, orientation)
          .catch(() => ({ urls: [], networkError: true }));
        networkUnavailable = steamResult.networkError === true;
        failure = failure || networkUnavailable;
        const steamUrls = steamResult.urls;
        for (const url of Array.isArray(steamUrls) ? steamUrls : []) {
          const result = await downloadLibraryCover(url, cacheAppid);
          if (result.path) return result;
          // A candidate url that fails to download is just an absent asset (most games have no
          // 920x430 grid or hashed capsule), not a real connection failure.
        }
      }

      // SteamDB knows hashed store assets the guessable Steam CDN paths can't derive. Same ordered
      // chain as the picker: try it only after Steam fails, fall to SteamGridDB only if SteamDB fails.
      // `failed` is a browser that would not start or a page that did not load: no answer, not "none".
      if (steamAppid && !networkUnavailable) {
        const steamdb = await ipcRenderer
          .invoke('get-cover-options-steamdb', { orientation, steamAppid, withStatus: true })
          .catch(() => ({ urls: [], failed: true }));
        failure = failure || steamdb.failed === true;
        for (const url of Array.isArray(steamdb.urls) ? steamdb.urls : []) {
          const result = await downloadLibraryCover(url, cacheAppid);
          if (result.path) return result;
          failure = true; // SteamDB named a cover that would not download: not a proven absence
        }
      }

      if (!networkUnavailable) {
        const askGrid = (name) =>
          ipcRenderer.invoke('get-steamgriddb-cover-status', name, steamAppid, orientation, game.platform || '').catch(() => ({ url: null, networkError: true }));
        let gridResult = await askGrid(searchTitle);
        // A personal title that finds nothing still leaves the game its own name's cover.
        if (!gridResult.url && searchTitle !== (game.name || '')) {
          failure = failure || gridResult.networkError === true;
          gridResult = await askGrid(game.name || '');
        }
        failure = failure || gridResult.networkError === true;
        const gridUrl = gridResult.url;
        if (gridUrl) {
          const result = await downloadLibraryCover(gridUrl, cacheAppid);
          if (result.path) return result;
          failure = true;
        }
      }
      return { path: null, source: null, reason: failure ? 'failed' : 'missing' };
  });
}

/*
  Emulators and PC ports have no Steam store page: their art is what the source extracted, then
  SteamGridDB by name. A header that is only the game's icon (a PC port's first achievement) is not
  a cover, and a portrait tile takes the extracted landscape art only when nothing else exists.
*/
async function loadLocalSourceCover(game, headerEl, portrait, force, generation, retry, onLookup = () => {}) {
  const image = game.img || {};
  const header = image.header && image.header !== image.icon ? image.header : null;
  const paint = (url, ownShape) => {
    headerEl.toggleClass('portrait-fallback', portrait && !ownShape).toggleClass('glow', ownShape).css('background', cssUrl(url));
    setLibraryArtworkFeedback(headerEl, 'clear');
  };
  const own = portrait ? image.portrait : header;
  if (own) return paint(own, true);
  onLookup();
  const recovered = await recoverLibraryCover(game, portrait ? 'portrait' : 'landscape', { force });
  if (generation !== artworkLoadGeneration || !headerEl[0]?.isConnected) return;
  if (recovered.path) {
    if (portrait) image.portrait = recovered.source || recovered.path;
    else image.header = recovered.source || recovered.path;
    return paint(recovered.path, true);
  }
  const fallback = artFallback.localSourceFallback(image, portrait);
  if (fallback) return paint(fallback, false);
  headerEl.removeClass('glow').css('background', 'none');
  setLibraryArtworkFeedback(headerEl, recovered.reason === 'failed' ? 'failed' : 'missing', retry);
}

// The glossy sweep belongs on a cover of the tile's own shape only: stretched over a cross-shape
// fallback it reads as a smear, not a highlight.
function hasOwnShapeCover(image, portrait) {
  if (!image) return false;
  return Boolean(portrait ? image.portrait : image.header || image.landscape);
}

// All density modes share one tile; only portrait changes orientation, so this also lets the
// toolbar repaint covers without rescanning the whole library.
// A rebuilt tile with the same artwork starts from the cover already painted instead of a blank.
function carryPaintedCover(from, to) {
  if (!from || !to || !/url\(/i.test(from.style.backgroundImage || '')) return;
  to.setAttribute('style', from.getAttribute('style') || '');
  for (const name of ['glow', 'portrait-fallback']) to.classList.toggle(name, from.classList.contains(name));
}

// A rebuilt tile takes the focus its old self had: the game just played is rebuilt by every scan,
// and a keyboard or a pad on it would start over from the first tile.
function replaceTile(from, item) {
  const focused = from.contains(document.activeElement) ? document.activeElement : null;
  $(from.closest('li')).replaceWith(item);
  if (!focused) return;
  const part = ['play-button', 'achievement-button', 'config-button'].find((name) => focused.classList.contains(name));
  const target = item.find(part ? `.${part}` : '.game-box')[0];
  if (!target) return;
  if (!part) target.setAttribute('tabindex', '-1'); // as the pad's own selection does (ui/controller.js)
  target.focus({ preventScroll: true });
}

function scheduleLibraryCover(game, headerEl, portrait) {
  if (!game || !headerEl || !headerEl.length) return;
  const image = game.img || {};
  const isPortrait = portrait && image.portrait;
  // Glow only once artwork is actually painted, not just "has a cover": art loads lazily via the
  // viewport observer, so the old check painted the band over an empty placeholder.
  const alreadyPainted = /url\(/i.test(headerEl[0].style.backgroundImage || '');
  headerEl
    .toggleClass('glow', alreadyPainted && hasOwnShapeCover(image, portrait))
    .toggleClass('portrait-fallback', Boolean(portrait && !isPortrait));

  // Whether this tile had to ask a provider, for the batch's cache/network count.
  let lookedUp = false;
  const load = async (force = false) => {
    if (!headerEl[0]?.isConnected) return;
    const generation = artworkLoadGeneration;
    const tileOrientation = portrait ? 'portrait' : 'landscape';
    if (force) {
      headerEl.css('background', 'none');
      setLibraryArtworkFeedback(headerEl, 'clear');
    }
    const coverOverride = coverOverrideFor(game.appid, tileOrientation);
    if (coverOverride) {
      if (!/^https?:\/\//i.test(coverOverride)) {
        headerEl.toggleClass('portrait-fallback', false).addClass('glow').css('background', cssUrl(coverOverride));
        setLibraryArtworkFeedback(headerEl, 'clear');
        return;
      }
      const local = await ipcRenderer.invoke('fetch-icon', coverOverride, game.steamappid || game.appid).catch(() => null);
      if (generation !== artworkLoadGeneration) return;
      if (!local || local === coverOverride) {
        // Offline or gone for good looks the same here: the pick stays, and the normal chain
        // (Steam -> SteamDB -> SteamGridDB) paints the tile meanwhile.
        debug.warn(`[cover] custom override failed for ${game.appid}; trying provider fallbacks`);
      } else {
        // Keep the source URL in covers.db; the downloaded file remains disposable steam_cache data.
        const stored = coverStore.persist(game.appid, coverOverride, getUserDataPath(), tileOrientation);
        if (!stored) {
          setLibraryArtworkFeedback(headerEl, 'failed', () => load(true));
          return;
        }
        reloadCoverOverrides();
        headerEl
          .toggleClass('portrait-fallback', false)
          .addClass('glow')
          .css('background', cssUrl(local));
        setLibraryArtworkFeedback(headerEl, 'clear');
        return;
      }
    }
    if (sourceIdentity.readsEmulatorData(game.source)) {
      await loadLocalSourceCover(game, headerEl, portrait, force, generation, () => load(true), () => (lookedUp = true));
      return;
    }

    // First pass: only art of the tile's own shape, so a wide capsule never settles into a portrait
    // tile while a real cover is one lookup away (and never the reverse in the landscape grid).
    const imgName = portrait ? image.portrait : image.header || image.landscape;
    const applied = await applyCoverWithFallback(game, headerEl, imgName, tileOrientation, undefined, generation, { sameShapeOnly: true });
    if (generation !== artworkLoadGeneration) return;
    if (!headerEl[0]?.isConnected) return;
    const currentModeIsPortrait = libraryLayout.isPortrait(app.config?.achievement?.libraryLayout);
    if (portrait !== currentModeIsPortrait) return;
    if (applied.ok) {
      headerEl.toggleClass('portrait-fallback', false).addClass('glow');
      setLibraryArtworkFeedback(headerEl, 'clear');
      return;
    }
    lookedUp = true;
    const recovered = await recoverLibraryCover(game, tileOrientation, { force });
    if (generation !== artworkLoadGeneration) return;
    if (!headerEl[0]?.isConnected) return;
    if (portrait !== libraryLayout.isPortrait(app.config?.achievement?.libraryLayout)) return;
    if (recovered.path) {
      // Keep the provider URL in the in-memory schema too: the file is only a disposable preview
      // under steam_cache, and must not become the next scan's source after a cache clear.
      if (portrait) image.portrait = recovered.source || recovered.path;
      else image.header = recovered.source || recovered.path;
      headerEl.toggleClass('portrait-fallback', false).addClass('glow').css('background', cssUrl(recovered.path));
      setLibraryArtworkFeedback(headerEl, 'clear');
      return;
    }
    /*
      Last resort: no art of the right shape exists, so wrong-shape art (flagged as a fallback so
      the grid styles rather than stretches it) beats a blank tile.

      It has to start from a picture that exists. Handed `imgName` it started from the shape that
      was already established as missing, returned "nothing to try" before looking at anything else,
      and the tile stayed blank with a cover sitting right there in the schema. Epic makes that the
      normal case: its catalog publishes a portrait for effectively every game and a landscape for
      almost none, so the whole landscape grid read "No artwork found".
    */
    const anyShapeName = imgName || artFallback.crossShapeFallbacks(image, portrait)[0];
    const crossShape = await applyCoverWithFallback(game, headerEl, anyShapeName, tileOrientation, undefined, generation);
    if (generation !== artworkLoadGeneration) return;
    if (!headerEl[0]?.isConnected) return;
    if (portrait !== libraryLayout.isPortrait(app.config?.achievement?.libraryLayout)) return;
    if (crossShape.ok) {
      headerEl.removeClass('glow');
      if (portrait) headerEl.addClass('portrait-fallback');
      setLibraryArtworkFeedback(headerEl, 'clear');
      return;
    }
    // 'failed' means only a source reported that it could not be reached. Anything else (no CDN
    // capsule, no SteamGridDB grid, a 404) is "no artwork found" - true, and not a connection issue.
    setLibraryArtworkFeedback(headerEl, recovered.reason === 'failed' ? 'failed' : 'missing', () => load(true));
  };

  libraryArtwork.schedule(headerEl[0], () => {
    const settle = libraryCoverBatch ? libraryCoverBatch.begin(game.appid) : () => {};
    const generation = artworkLoadGeneration;
    return load(false)
      .then(() => applyCoverFit(headerEl, game.appid, portrait ? 'portrait' : 'landscape'))
      .then(() => settle(coverOutcome(headerEl, generation, lookedUp)))
      .catch((err) => {
      settle('failed');
      if (!headerEl[0]?.isConnected) return;
      debug.warn(`[cover] artwork load failed for ${game.appid} => ${err.message || err}`);
      setLibraryArtworkFeedback(headerEl, 'failed', () => load(true));
    });
  });
}

// Read off the tile once its load is over: an inline style, so no layout is forced.
function coverOutcome(headerEl, generation, lookedUp) {
  if (generation !== artworkLoadGeneration || !headerEl[0]?.isConnected) return 'stale';
  if (!/url\(/i.test(headerEl[0].style.backgroundImage || '')) return 'failed';
  return lookedUp ? 'network' : 'cache';
}

function refreshLibraryCovers(mode) {
  libraryArtwork.disconnect();
  libraryArtwork = createViewportWork();
  const portrait = libraryLayout.isPortrait(mode);
  for (const game of gameList) {
    const element = gameElements.get(String(game && game.appid));
    if (element) scheduleLibraryCover(game, $(element).find('.header').first(), portrait);
  }
}

function gameHasAchievements(game) {
  return !!(game && game.achievement && Number(game.achievement.total) > 0);
}

// Legitimate Steam-library entries already have a Steam appid; do not add a source badge.
function isLegitSteamLibraryGame(game) {
  return String((game && game.source) || '').startsWith('Steam (');
}

function purchasedPlatformFor(game) {
  const source = String((game && game.source) || '').toLowerCase();
  if (isLegitSteamLibraryGame(game) || (game && game.ownership === 'owned')) return 'steam';
  return sourceIdentity.purchasedPlatformOf(source);
}

// A picked platform, a console set by hand or RecompLauncher changes the logo only: the label still says
// where the achievements come from (or that there are none), and `kind` keeps driving everything else.
function sourcePresentationFor(game) {
  const detected = detectedSourcePresentationFor(game);
  const choice = platformChoiceFor(game);
  return choice ? { ...detected, img: getSourceImg(platformGroups.platformImgOf(choice)) } : detected;
}

// Whose list a PC port shows when it is not TrophyNX's: RecompLauncher's, or the port's own.
function portListLabel(source) {
  return String(source || '').toLowerCase() === sourceIdentity.SOURCE_LABEL.RECOMP_LAUNCHER
    ? t('recomplauncher-achievements', 'RecompLauncher achievements', 'Succès RecompLauncher')
    : t('pc-port-achievements', 'PC port achievements', 'Succès du portage PC');
}

function detectedSourcePresentationFor(game) {
  const source = game && game.source;
  const system = String((game && game.system) || '').toLowerCase();
  const isUbisoft = uplayR2.isUbisoftGame(game, game && game.appid);

  if (isLegitSteamLibraryGame(game)) {
    // A game owned on Steam says so like every other platform does. It keeps its own `kind`, so the
    // health dot and the achievement page's own badge stay off for it: nothing here is emulated,
    // and there is nothing to diagnose or repair.
    return { img: getSourceImg('Steam'), label: t('steam-achievements-official', 'Steam achievements', 'Succès Steam'), kind: 'steam-owned' };
  }

  if (!gameHasAchievements(game)) {
    if (isUbisoft) {
      return {
        img: getSourceImg('ubisoft'),
        label: t('ubisoft-game-no-achievements-found', 'Ubisoft game - no achievements found', 'Jeu Ubisoft - aucun succès trouvé'),
        kind: 'ubisoft-empty',
      };
    }
    if (game && game.manual && (system === 'playstation' || system === 'xbox')) {
      const isPlayStation = system === 'playstation';
      return {
        img: getSourceImg(isPlayStation ? 'RPCS3 Emulator' : 'xbox.svg'),
        label: t('achievements-not-available', 'No achievements', 'Pas de succès'),
        kind: `${system}-empty`,
      };
    }
    return {
      img: getSourceImg('Unconfigured'),
      label: t('no-achievements-found', 'No achievements found', 'Aucun succès trouvé'),
      kind: 'empty',
    };
  }

  // `system` overrides the label: a manually added console game carries no platform source.
  const kind =
    system === 'playstation' || system === 'xbox' || system === 'ea'
      ? system
      : sourceIdentity.libraryBadgeOf(source) || (isUbisoft ? 'ubisoft' : '');

  switch (kind) {
    case 'playstation':
      return {
        img: getSourceImg(source === 'ShadPS4 Emulator' || source === 'KytyPS5 Emulator' ? source : 'RPCS3 Emulator'),
        label: t('playstation-trophies', 'PlayStation trophies', 'Succès PlayStation'),
        kind,
      };
    case 'xbox':
      if (source === 'Xbox 360 Recomp') {
        return {
          img: getSourceImg('Xenia Emulator'),
          label: t('xbox360-recomp-achievements', 'Xbox 360 achievements - PC recompilation', 'Succès Xbox 360 - recompilation PC'),
          kind,
        };
      }
      // The Xbox 360 sources have that console's logo; a game added by hand names no console.
      return { img: getSourceImg(sourceIdentity.libraryBadgeOf(source) === 'xbox' ? source : 'xbox.svg'), label: t('xbox-achievements', 'Xbox achievements', 'Succès Xbox'), kind };
    case 'epic':
      return { img: getSourceImg('epic'), label: t('epic-games-achievements', 'Epic Games achievements', 'Succès Epic Games'), kind };
    case 'gog':
      return { img: getSourceImg('gog'), label: t('gog-achievements', 'GOG achievements', 'Succès GOG'), kind };
    case 'socialclub':
      return {
        img: getSourceImg('Goldberg SocialClub'),
        label: t('social-club-achievements', 'Social Club achievements', 'Succès Social Club'),
        kind,
      };
    case 'ubisoft':
      return { img: getSourceImg('ubisoft'), label: t('ubisoft-connect-achievements', 'Ubisoft Connect achievements', 'Succès Ubisoft Connect'), kind };
    case 'ea':
      return { img: getSourceImg('ea'), label: t('ea-app-achievements', 'EA app achievements', 'Succès EA app'), kind };
    case 'pcport': {
      // A port wears its console's logo (RecompLauncher's own: platformChoiceOf); the tooltip names the console.
      const consoleName = String((game && game.console) || '').trim();
      const label = (game && game.listName) || portListLabel(source);
      const img = getSourceImg(sourceIdentity.portIconFile(consoleName));
      return { img, label: consoleName ? `${label} - ${consoleName}` : label, kind };
    }
    case 'retroachievements':
      // A brand name, the same in every language.
      return { img: getSourceImg('RetroAchievements'), label: 'RetroAchievements', kind };
    case 'nintendo': {
      // TrophyNX (a project name, like RetroAchievements) or the Switch emulator, both under the Switch's logo.
      const label = sourceIdentity.nintendoBadgeText(source, game && game.emulatorNames) || t('switch-emulator', 'Switch emulator', 'Émulateur Switch');
      return { img: getSourceImg(sourceIdentity.portIconFile('Nintendo Switch')), label, kind };
    }
    default:
      break;
  }

  return { img: getSourceImg(source), label: t('steam-achievements', 'Steam achievements via emulator', 'Succès Steam via émulateur'), kind: 'steam' };
}

// The dot beside an emulated game's name reports the Game Health state (same three colours as
// the panel's chip). Until the panel has opened once it falls back to the scan's coarse answer.
// Steam emulators trip nearly every antivirus by design, so a blocked download gets an explanation
// instead of a bare error, shown once per session. Returns whether it handled the error.
let emulatorPackageBlockedShown = false;

/*
  Shown once to somebody who already had automatic repair on. Returns whether they want to keep it.

  Deliberately not a confirmation: the setting is theirs and predates this notice. It exists so the
  antivirus alert that follows is expected rather than alarming, and so the exclusion and the off
  switch are one press away at the moment it matters.
*/
async function noticeAutomaticEmulatorFix() {
  let defenderActive = false;
  try {
    defenderActive = await ipcRenderer.invoke('defender:is-active');
  } catch (err) {
    debug.warn(`[emulator] could not tell whether Windows Defender is the antivirus => ${formatErr(err)}`);
  }

  const buttons = [t('autofix-disable', 'Turn it off', 'Désactiver')];
  const actions = ['disable'];
  if (defenderActive) {
    buttons.push(t('av-allow-in-defender', 'Allow in Windows Defender', 'Autoriser dans Windows Defender'));
    actions.push('exclude');
  }
  buttons.push(t('autofix-keep', 'Keep it on', 'Garder activé'));
  actions.push('keep');

  const answer = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
    type: 'info',
    title: t('autofix-notice-title', 'Automatic repair is on', 'La réparation automatique est activée'),
    message: t(
      'autofix-confirm-message',
      'Emulator files will be written into the folder of every newly detected game that needs them, during a scan.',
      'Des fichiers d’émulateur seront écrits dans le dossier de chaque nouveau jeu détecté qui en a besoin, pendant un scan.'
    ),
    detail: t(
      'autofix-confirm-detail',
      'Expect your antivirus to flag them. These files replace a game’s Steam or Ubisoft library, which is exactly what detection engines look for, and the alert appears the moment they are written - while a scan is running, with nothing on screen to connect it to. They are safe, nothing is sent anywhere, and they are the files installed with the app.',
      'Attends-toi à ce que ton antivirus les signale. Ces fichiers remplacent la bibliothèque Steam ou Ubisoft du jeu, ce qui est précisément ce que cherchent les antivirus, et l’alerte arrive au moment de l’écriture : pendant un scan, sans rien à l’écran qui permette de faire le lien. Ils sont sains, rien n’est envoyé nulle part, et ce sont les fichiers installés avec l’app.'
    ),
    buttons,
    defaultId: buttons.length - 1,
    cancelId: buttons.length - 1,
    noLink: true,
  });

  const picked = actions[answer.response];
  if (picked === 'disable') return false;
  if (picked === 'exclude') await addEmulatorCacheExclusion();
  return true;
}

// The folder AW Next writes its own copies into. Shared by the notice above and the Settings toggle,
// so both say the same thing about what the exclusion does and does not cover.
async function addEmulatorCacheExclusion() {
  const folder = path.join(getUserDataPath(), 'cache');
  const result = await ipcRenderer.invoke('defender:add-exclusion', folder).catch(() => ({ ok: false }));
  remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: result && result.ok ? 'info' : 'warning',
    title: t('av-exclusion-added-title', 'Exclusion added', 'Exclusion ajoutée'),
    message:
      result && result.ok
        ? t(
            'autofix-exclusion-added',
            'Windows Defender will leave this app’s own copies alone. The copy written into a game folder can still be flagged.',
            'Windows Defender laissera tranquilles les copies de l’app. Celle écrite dans le dossier d’un jeu peut encore être signalée.'
          )
        : t('av-exclusion-failed', 'The exclusion could not be added. Add it by hand in Windows Security, then try again.', "L'exclusion n'a pas pu être ajoutée. Ajoute-la à la main dans Sécurité Windows, puis réessaie."),
    detail: folder,
    noLink: true,
  });
  return !!(result && result.ok);
}

// Every achievement fix replaces part of an online-fix setup, and the game then plays offline only.
// Asked before anything is written, so nobody trades their multiplayer for achievements unknowingly.
function confirmOnlineFixReplace(gameDir) {
  if (!gameDir || !crackLoaderDetect.servesOnlinePlay(gameDir)) return true;
  const choice = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'warning',
    title: t('onlinefix-replace-title', 'This game uses an online-fix crack', 'Ce jeu utilise un crack online-fix'),
    message: t('onlinefix-replace-message', 'Applying the fix may break online play.', 'Appliquer le fix peut casser le jeu en ligne.'),
    detail: t(
      'onlinefix-replace-detail',
      'online-fix lets this game play online through its own servers. The achievement fix replaces part of that setup, so multiplayer may stop working. The current files are backed up first.',
      'online-fix fait tourner ce jeu en ligne via ses propres serveurs. Le fix de succès remplace une partie de cette configuration, le multijoueur peut donc ne plus marcher. Les fichiers actuels sont sauvegardés au préalable.'
    ),
    buttons: [t('cancel', 'Cancel', 'Annuler'), t('onlinefix-replace-button', 'Apply anyway', 'Appliquer quand même')],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  });
  return choice === 1;
}

function isEmulatorPackageBlocked(err) {
  const code = err && err.code;
  // Two packages, one cause: the Goldberg emulator AW Next downloads, and the Uplay loaders it ships
  // with itself. Both replace a game's store library, which is the shape antivirus detection looks
  // for, and both used to fail with a message about the app rather than about the antivirus.
  return code === 'GBE_DOWNLOAD_BLOCKED' || code === 'EMULATOR_PACKAGE_BLOCKED';
}

async function reportEmulatorPackageBlocked(err, { retry = null } = {}) {
  if (!isEmulatorPackageBlocked(err)) return false;
  if (emulatorPackageBlockedShown) return true;
  emulatorPackageBlockedShown = true;

  // The Goldberg package is fetched from GitHub; the Uplay loaders are installed with the app. Only
  // the first has a repository to send anyone to, and only the first is a download at all.
  const downloaded = err.code === 'GBE_DOWNLOAD_BLOCKED';
  const folder = String(err.folder || '');
  let defenderActive = false;
  try {
    defenderActive = await ipcRenderer.invoke('defender:is-active');
  } catch (e) {
    // An unanswered probe just means the exclusion button isn't offered; the rest still helps.
    debug.warn(`[gbe] could not tell whether Windows Defender is the antivirus => ${e}`);
  }

  const buttons = [];
  const actions = [];
  if (defenderActive && folder) {
    buttons.push(t('av-allow-in-defender', 'Allow in Windows Defender', 'Autoriser dans Windows Defender'));
    actions.push('exclude');
  }
  if (retry) {
    buttons.push(t('av-retry', 'Try again', 'Réessayer'));
    actions.push('retry');
  }
  if (downloaded) {
    buttons.push(t('av-open-repository', 'Open the GSE Fork repository', 'Ouvrir le dépôt GSE Fork'));
    actions.push('repository');
  }
  buttons.push(t('close', 'Close', 'Fermer'));
  actions.push('close');

  const detail = [
    downloaded
      ? t(
          'av-blocked-detail',
          'Achievement Watcher Next downloads this emulator from the official GSE Fork repository on GitHub and installs nothing else. The file is safe: antivirus engines flag it because it replaces a game\'s Steam library, which is exactly what the emulator is for.',
          'Achievement Watcher Next télécharge cet émulateur depuis le dépôt officiel GSE Fork sur GitHub et n\'installe rien d\'autre. Le fichier est sain : les antivirus le signalent parce qu\'il remplace la bibliothèque Steam du jeu, ce qui est précisément son rôle.'
        )
      : t(
          'av-blocked-detail-bundled',
          'This Ubisoft loader is installed with the app; nothing was downloaded. The file is safe: antivirus engines flag it because it replaces a game\'s Ubisoft library, which is exactly what the loader is for.',
          'Ce loader Ubisoft est installé avec l\'application, rien n\'a été téléchargé. Le fichier est sain : les antivirus le signalent parce qu\'il remplace la bibliothèque Ubisoft du jeu, ce qui est précisément son rôle.'
        ),
    t('av-blocked-what-to-do', 'Allow the file your antivirus reported, then try again.', 'Autorise le fichier signalé par ton antivirus, puis réessaie.'),
    folder,
  ]
    .filter(Boolean)
    .join('\n\n');

  const answer = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
    type: 'warning',
    title: t('av-blocked-title', 'The emulator package was blocked', 'Le paquet de l\'émulateur a été bloqué'),
    message: downloaded
      ? t('av-blocked-message', 'Your antivirus removed the emulator package before it could be installed.', 'Ton antivirus a supprimé le paquet de l\'émulateur avant son installation.')
      : t(
          'av-blocked-message-bundled',
          'Your antivirus removed a file needed to record this game\'s achievements.',
          'Ton antivirus a supprimé un fichier nécessaire à l\'enregistrement des succès de ce jeu.'
        ),
    detail,
    buttons,
    defaultId: 0,
    cancelId: buttons.length - 1,
    noLink: true,
  });

  const picked = actions[answer.response];
  if (picked === 'repository') {
    openCatalogLink(links.upstream.gseFork);
  } else if (picked === 'exclude') {
    const result = await ipcRenderer.invoke('defender:add-exclusion', folder).catch(() => ({ ok: false, reason: 'failed' }));
    if (result && result.ok) {
      // Offer the retry the exclusion just enabled; the automatic repair has no single entry point,
      // so there the answer is "it happens on its own".
      emulatorPackageBlockedShown = false;
      if (retry) {
        retry();
      } else {
        remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
          type: 'info',
          title: t('av-exclusion-added-title', 'Exclusion added', 'Exclusion ajoutée'),
          message: t(
            'av-exclusion-added',
            'Windows Defender will leave this folder alone. The repair runs again the next time your library is scanned.',
            'Windows Defender laissera ce dossier tranquille. La réparation sera relancée au prochain scan de ta bibliothèque.'
          ),
          detail: folder,
        });
      }
    } else if (result && result.reason !== 'declined') {
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
        type: 'error',
        title: t('av-blocked-title', 'The emulator package was blocked', 'Le paquet de l\'émulateur a été bloqué'),
        message: t(
          'av-exclusion-failed',
          'The exclusion could not be added. Add it by hand in Windows Security, then try again.',
          'L\'exclusion n\'a pas pu être ajoutée. Ajoute-la à la main dans Sécurité Windows, puis réessaie.'
        ),
        detail: folder,
      });
    }
  } else if (picked === 'retry' && retry) {
    emulatorPackageBlockedShown = false;
    retry();
  }
  return true;
}

// The automatic repair has no dialog of its own, so it hands this one actionable failure back to
// the window instead of leaving it in a log next to an unexplained virus alert.
/*
  Can a modal actually be seen right now? The app is a tray daemon and spends most of its life with
  the window hidden, where a dialog is one nobody can answer - it would stall whatever is waiting on
  it and burn a once-only explanation on an empty screen.
*/
function windowCanShowDialog() {
  try {
    const window = remote.getCurrentWindow();
    return !!window && window.isVisible() && !window.isMinimized();
  } catch {
    return false;
  }
}

achievements.onEmulatorPackageBlocked((err) => {
  // It stays in the log, and the next attempt with the window open explains it.
  if (!windowCanShowDialog()) {
    debug.log('[emulator] a blocked package could not be explained: the window is not open');
    return;
  }
  reportEmulatorPackageBlocked(err);
});

/*
  The same warning the Settings toggle now gives, for the people who turned automatic repair on
  before it existed. They get it once, when the setting is actually about to write into a game -
  which is the only moment it means anything - and never again, because the answer is recorded.

  Not a gate: they asked for this, possibly a long time ago. It says what to expect, offers the
  Defender exclusion, and offers to switch it back off.
*/
achievements.onAutomaticEmulatorFixStarting(async () => {
  if (!app.config || !app.config.emulator || app.config.emulator.autoApplyNotice === true) return true;
  /*
    Most scans run with the window hidden, and letting the write through unannounced is the exact
    thing this notice exists to prevent. Defer: say nothing, write nothing, and give the notice on
    the first scan with the window actually open.
  */
  if (!windowCanShowDialog()) {
    debug.log('[emulator] automatic repair is waiting for the window to be open before it says anything');
    return 'defer';
  }
  app.config.emulator.autoApplyNotice = true;
  const keepOn = await noticeAutomaticEmulatorFix();
  if (!keepOn) app.config.emulator.autoApplyNewGames = false;
  try {
    await settings.save(app.config);
  } catch (err) {
    debug.log(`could not record the automatic repair notice => ${formatErr(err)}`);
  }
  return keepOn;
});

// A RetroAchievements or PlayStation Network game has no PC executable of its own and no Steam
// emulator to set up; it gets Play only once the user set one (a PC port, a recompilation).
function isPcSource(game) {
  return sourceIdentity.isLaunchable(game && game.source);
}

function configuredExeOf(game) {
  if (!game || isPcSource(game)) return '';
  const exe = exeList.configuredExecutable(game.appid, { file: exeList.exeListFile(getUserDataPath()) });
  return exe && fs.existsSync(exe) ? exe : '';
}

function isLaunchable(game) {
  return sourceIdentity.canLaunchGame(game && game.source, configuredExeOf(game));
}

const healthStateByAppid = new Map();


function healthDotFor(game) {
  const state = gameHealth.dotState(game, healthStateByAppid.get(String(game.appid)));
  if (!state) return null;
  if (state === gameHealth.STATE.READY) {
    return { state, label: t('health-dot-ok', 'Achievements are healthy', 'Succès sains') };
  }
  if (state === gameHealth.STATE.PLAYTIME_ONLY) {
    return {
      state,
      label: t('health-dot-playtime', 'Playtime only: no achievement source is set up for this game', 'Temps de jeu seulement : aucune source de succès configurée pour ce jeu'),
    };
  }
  if (state === gameHealth.STATE.NOT_TRACKING) {
    return {
      state,
      label: t(
        'health-dot-problem',
        'Achievements are not being tracked: open Game health with the game settings button',
        'Succès non suivis : ouvre État du jeu avec le bouton réglages du jeu'
      ),
    };
  }
  return {
    state,
    label: t(
      'health-dot-check',
      'Worth a check: open Game health with the game settings button',
      'À vérifier : ouvre État du jeu avec le bouton réglages du jeu'
    ),
  };
}

/*
  What the store says about this game: no longer in your library, shared through Steam Family, or
  bought on the platform it came from. Returns the empty state when there is nothing to say. Shared
  with the game screen, which carries the same pair of badges as the tile.
*/
function ownershipBadgeFor(game) {
  if (game.ownership === 'stale') {
    return { state: 'stale', label: t('steam-stale-badge', 'No longer in your Steam library', 'Plus dans ta bibliothèque Steam') };
  }
  if (game.ownership === 'family') {
    return { state: 'family', label: t('steam-family-badge', 'Shared with you through Steam Family', 'Partagé avec toi via la famille Steam') };
  }
  const purchased = {
    steam: () => t('purchased-badge-steam', 'Steam game in your library', 'Jeu Steam dans ta bibliothèque'),
    gog: () => t('purchased-badge-gog', 'GOG game in your library', 'Jeu GOG dans ta bibliothèque'),
    ubisoft: () => t('purchased-badge-ubisoft', 'Ubisoft game in your library', 'Jeu Ubisoft dans ta bibliothèque'),
    epic: () => t('purchased-badge-epic', 'Epic Games title in your library', 'Jeu Epic Games dans ta bibliothèque'),
    ea: () => t('purchased-badge-ea', 'EA game in your library', 'Jeu EA dans ta bibliothèque'),
    xbox: () => t('purchased-badge-xbox', 'Xbox game in your library', 'Jeu Xbox dans ta bibliothèque'),
    rockstar: () => t('purchased-badge-rockstar', 'Rockstar Games Launcher game', 'Jeu du Rockstar Games Launcher'),
  };
  // Nothing to own on a platform for a recompiled console game: the badge says what the game is and
  // where its list comes from.
  const recomp = {
    'Xbox 360 Recomp': () =>
      t(
        'xbox360-recomp-badge',
        'Xbox 360 game recompiled to run natively on PC. Its achievements are read from the game itself.',
        'Jeu Xbox 360 recompilé pour tourner nativement sur PC. Ses succès sont lus depuis le jeu lui-même.'
      ),
    'PS4 Recomp': () =>
      t(
        'ps4-recomp-badge',
        "PlayStation 4 game ported to run natively on PC. Its trophies are read from the original game and the port's own logs.",
        "Jeu PlayStation 4 porté pour tourner nativement sur PC. Ses trophées sont lus depuis le jeu d'origine et les journaux du portage."
      ),
    'PS3 Recomp': () =>
      t(
        'ps3-recomp-badge',
        "PlayStation 3 game recompiled to run natively on PC. Its trophies are read from the original game and the port's own save.",
        "Jeu PlayStation 3 recompilé pour tourner nativement sur PC. Ses trophées sont lus depuis le jeu d'origine et la sauvegarde du portage."
      ),
    'PS5 Recomp': () =>
      t(
        'ps5-recomp-badge',
        "PlayStation 5 game converted to run natively on PC. Its trophies are read from the original game and the port's own save.",
        "Jeu PlayStation 5 converti pour tourner nativement sur PC. Ses trophées sont lus depuis le jeu d'origine et la sauvegarde du portage."
      ),
  };
  const platform = purchasedPlatformFor(game);
  const label = platform && purchased[platform] ? purchased[platform]() : '';
  if (label) return { state: 'purchased', label };
  const recompLabel = game && Object.hasOwn(recomp, game.source) ? recomp[game.source]() : recompPortLabel(game);
  return { state: recompLabel ? 'recomp' : '', label: recompLabel };
}

// Any other recompiled port (RecompLauncher, PC Port) is named as one with its console, never given
// the health dot of an emulated game.
function recompPortLabel(game) {
  if (!game || !sourceIdentity.isRecompSource(game.source)) return '';
  const label = t('manual-game-check-recomp', 'Recompiled game', 'Jeu recompilé');
  // A source with no console on the record (GTA VI's Xbox build) names its console maker.
  const consoleOfBrand = { xbox: 'Xbox', xbox360: 'Xbox 360' };
  let consoleName = String(game.console || '').trim() || consoleOfBrand[sourceIdentity.consoleBrandOf(game.source)] || '';
  // A platform the player picked wins over a console of another maker, as it does for the logo.
  const choice = platformChoiceFor(game);
  if (choice && platformGroups.MANUAL_CONSOLES.has(choice) && sourceIdentity.portConsoleFamily(consoleName) !== choice) {
    consoleName = platformGroups.platformGroupOf('', '', { override: choice }).label;
  }
  return consoleName ? `${label} - ${consoleName}` : label;
}

/*
  The one mark beside a game's source badge: what the store says for an official game, the health
  dot for an installed game a crack or an emulator serves. Saying both of one game says nothing, so
  the tile and the game screen both ask here. RetroAchievements is an account, not a crack.
*/
function statusBadgeFor(game) {
  const ownership = ownershipBadgeFor(game);
  if (ownership.label) return { kind: 'info', ...ownership };
  if (isRetroAchievementsGame(game)) {
    return {
      kind: 'info',
      state: 'account',
      label: t('retroachievements-badge', 'Achievements from your RetroAchievements account', 'Succès de ton compte RetroAchievements'),
    };
  }
  if (String((game && game.source) || '') === 'PlayStation Network') {
    const label = game.psnAdded
      ? t('psn-badge-added', 'PlayStation list added from the catalog: not on your account', 'Liste PlayStation ajoutée depuis le catalogue : pas sur ton compte')
      : game.psnConsole
        ? t('psn-badge-console', 'Trophies read from your console over FTP', 'Trophées lus sur ta console en FTP')
        : t('psn-badge', 'Trophies from your PlayStation account', 'Trophées de ton compte PlayStation');
    return { kind: 'info', state: 'account', label };
  }
  if (sourceIdentity.isConsoleCopy(game && game.source)) {
    return { kind: 'info', state: 'account', label: t('console-copy-badge', 'Achievements read from your console', 'Succès lus sur ta console') };
  }
  // No dot at all for a game that is not installed or has no achievements.
  const dot = healthDotFor(game);
  return dot ? { kind: 'health', ...dot } : { kind: 'none', state: '', label: '' };
}

// Whether the Needs attention view lists this game: its dot is shown, orange or red. One verdict for
// the dot, the view and Game health, whose report replaces the scan's guess (rememberGameHealthState).
// oxlint-disable-next-line no-unused-vars -- read by ui/collections.js through the renderer's shared global scope.
function gameNeedsAttention(game) {
  const status = statusBadgeFor(game);
  return status.kind === 'health' && gameHealth.isAttentionState(status.state);
}

// oxlint-disable-next-line no-unused-vars -- also read by ui/collections.js, for the Muted view.
function gameIsMuted(game) {
  return !gameNotificationPreset.notificationsEnabled(game && game.appid);
}

// The marks before the platform icon: a crossed-out bell, then the health dot or the ownership mark.
function tileMarksHtml(game) {
  if (!gameIsMuted(game)) return statusBadgeHtml(game);
  const label = escapeHtml(t('tile-muted', 'Notifications off', 'Notifications coupées'));
  return `<span class="muted-badge" title="${label}" role="img" aria-label="${label}"><i class="fas fa-bell-slash" aria-hidden="true"></i></span>${statusBadgeHtml(game)}`;
}

function statusBadgeHtml(game) {
  const status = statusBadgeFor(game);
  if (status.kind === 'none') return '';
  const label = escapeHtml(status.label);
  if (status.kind === 'health') return `<span class="health-badge ${status.state}" title="${label}" role="img" aria-label="${label}"></span>`;
  return `<span class="ownership-badge ${status.state}" title="${label}" role="img" aria-label="${label}"><i class="fas fa-info-circle" aria-hidden="true"></i></span>`;
}

/*
  A reused library is on screen a few hundred milliseconds after launch - ahead of the locale file
  those tiles read their captions from, and localeText() answers '' until it lands. The result was a
  library whose cells had no caption at all, and whose empty ones said nothing rather than "never
  played". Run on every locale load, the moment the strings exist; tiles painted after that
  already carry them.
*/
document.addEventListener('locale-labels-changed', function refreshLibraryLabels() {
  const captions = [
    ['.library-achievement-summary', localeText('achievements')],
    ['.library-recent-unlock', localeText('latestAchievementEarned')],
    ['.library-last-played', localeText('sort.tooltip.played')],
    ['.library-playtime', localeText('settings.notification.test.playtime')],
  ];
  for (const [selector, label] of captions) {
    if (label) $(`#game-list ${selector}`).attr({ 'data-label': label, title: label });
  }
  // The two cells that print a sentence of their own when there is nothing to report. Only an empty
  // one is filled: everywhere else the text is the game's own.
  const fillEmpty = (selector, text) => {
    if (!text) return;
    $(`#game-list ${selector}`).each(function () {
      const content = $(this).find('.library-scroll-content').first();
      if (content.length && !content.text().trim()) content.text(text).closest('.library-scroll-text').attr('title', text);
    });
  };
  fillEmpty('.library-recent-unlock .library-recent-name', localeText('noneUnlocked'));
  fillEmpty('.library-last-played.is-empty', localeText('neverPlayed'));
  paintTileEntryButtons();
});

// The tile's top-left button opens what a click on the tile does not (#189): the list, or the game
// page while Settings turns the page off.
function tileEntryButton() {
  return app.config?.achievement?.libraryGamePage === false
    ? { icon: 'fas fa-columns', label: t('game-page-overview', 'Overview', "Vue d'ensemble") }
    : { icon: 'fas fa-trophy', label: localeText('achievements') };
}

// Repaints that button on the tiles already on screen, once Settings has changed or the locale loaded.
function paintTileEntryButtons() {
  const entry = tileEntryButton();
  $('#game-list .game-box .achievement-button').each(function () {
    const tile = this.getAttribute('data-game-title') || '';
    this.setAttribute('title', entry.label);
    this.setAttribute('aria-label', tile ? `${tile} - ${entry.label}` : entry.label);
    $(this).find('i').first().attr('class', entry.icon);
  });
}
window.paintTileEntryButtons = paintTileEntryButtons;

// A game at 100% wears a platinum halo on its tile; Settings decides whether its DLC count. So does
// one whose solo platinum is earned: the user chose what completes it.
function isPerfectTile(game) {
  const mode = app.config?.achievement?.libraryPerfectGlow;
  if (libraryFilter.isPerfect(countedGame(game), mode, achievementCategoryOf)) return true;
  const aside = libraryFilter.normalizePerfectMode(mode) === 'off' ? null : soloAsideOf(game);
  return Boolean(aside) && platinumEarnedAt(game, linkedTrophyType, achievementCategoryOf, aside, platinumScopeSetting()) !== null;
}

// A RetroAchievements game beaten but not at 100% wears its own, quieter frame. "Perfect games: off"
// turns both marks off.
function isBeatenTile(game) {
  if (libraryFilter.normalizePerfectMode(app.config?.achievement?.libraryPerfectGlow) === 'off' || isPerfectTile(game)) return false;
  return raStatus.gameStatus(game?.achievement?.list) === 'beaten';
}

function paintPerfectTile(game) {
  const box = gameElements.get(String(game.appid));
  if (!box) return;
  box.toggleAttribute('data-perfect', isPerfectTile(game));
  box.toggleAttribute('data-beaten', isBeatenTile(game));
}

// Every tile on screen, once Settings has changed which games count.
function paintPerfectTiles() {
  for (const game of gameList) paintPerfectTile(game);
}
window.paintPerfectTiles = paintPerfectTiles;

// A full report is the better answer, so it replaces the scanned guess on the tile already on
// screen rather than waiting for the next scan to redraw it. Called from ui/gameHealthPanel.js
// through this renderer's global scope, which is why the linter reads it as unused.
function rememberGameHealthState(appid, state) {
  healthStateByAppid.set(String(appid), state);
  const game = gameList.find((entry) => String(entry.appid) === String(appid));
  if (game) repaintStatusBadge(game);
}

// The main process saved this game's notification choices: its tile and the Muted view follow.
function refreshMutedMark(appid) {
  gameNotificationPreset.invalidate();
  const game = gameList.find((entry) => String(entry.appid) === String(appid));
  if (game) repaintStatusBadge(game);
}

// Redraws the marks on the tile and, while it is open on this game, the status one on the game screen.
function repaintStatusBadge(game) {
  const appid = String(game.appid);
  const meta = $('#game-list .game-box')
    .filter(function () {
      return String($(this).attr('data-appid')) === appid;
    })
    .find('.game-meta');
  // Removed and re-added rather than replaced: a game that had no mark gains one once installed.
  meta.children('.muted-badge, .health-badge, .ownership-badge').remove();
  meta.prepend(tileMarksHtml(game));
  window.awCollections?.marksChanged(game);
  if (String($('#achievement .wrapper > .header').attr('data-appid')) === appid) paintHeaderStatusBadge(game);
}

function sourceBadgeAttributes(presentation) {
  return { src: presentation.img, 'data-kind': presentation.kind, title: presentation.label, alt: presentation.label, 'aria-label': presentation.label };
}

function paintHeaderSourceBadge(game) {
  const presentation = sourcePresentationFor(game);
  const badge = $('#achievement .wrapper > .header .title .source-icon');
  if (presentation.img) badge.attr(sourceBadgeAttributes(presentation)).prop('hidden', false);
  else badge.prop('hidden', true).removeAttr('src').removeAttr('title').removeAttr('data-kind');
}

// After a platform pick: the tile and the open game screen repaint, the filter and stats regroup.
function repaintGamePlatform(game) {
  const appid = String(game.appid);
  const presentation = sourcePresentationFor(game);
  $('#game-list .game-box')
    .filter(function () {
      return String(this.dataset.appid) === appid;
    })
    .find('.info .source-icon')
    .attr(sourceBadgeAttributes(presentation));
  if (String($('#achievement .wrapper > .header').attr('data-appid')) === appid) paintHeaderSourceBadge(game);
  if (window.awCollections) window.awCollections.refresh();
  refreshProfileStats();
}

// The game menu's Platform choices: Automatic (what the source says), then the manual add list.
function platformMenuFor(game) {
  const { Menu, MenuItem } = remote;
  const current = platformOverrideFor(game.appid);
  const choose = (key) => {
    try {
      if (key) platformOverrideStore.set(game.appid, key);
      else platformOverrideStore.remove(game.appid);
    } catch (err) {
      debug.warn(`[platform] could not save the platform of ${game.appid} => ${formatErr(err)}`);
      return;
    }
    reloadPlatformOverrides();
    repaintGamePlatform(game);
  };
  const menu = new Menu();
  menu.append(new MenuItem({ type: 'radio', label: t('platform-automatic', 'Automatic', 'Automatique'), checked: !current, click: () => choose(null) }));
  for (const key of platformGroups.PLATFORM_CHOICES) {
    const label = platformGroups.platformGroupOf('', '', { localeText, override: key }).label.replace(/&/g, '&&');
    menu.append(new MenuItem({ type: 'radio', label, checked: current === key, click: () => choose(key) }));
  }
  return menu;
}

// The game screen keeps one span of each kind in its markup and shows whichever applies.
function paintHeaderStatusBadge(game) {
  const status = statusBadgeFor(game);
  const title = $('#achievement .wrapper > .header .title');
  for (const [kind, base] of [
    ['health', 'health-badge'],
    ['info', 'ownership-badge'],
  ]) {
    const badge = title.find(`.${base}`);
    if (status.kind === kind) badge.attr({ class: `${base} ${status.state}`, title: status.label, 'aria-label': status.label }).prop('hidden', false);
    else badge.attr('class', base).removeAttr('title').removeAttr('aria-label').prop('hidden', true);
  }
}

/*
  The dot was the scan's guess until Game health was opened on that game, and the two disagree often
  enough (a nested install, a save path, a repair since the scan) that it seemed to fix itself when
  the panel opened. Once a library is on screen, collect the panel's own report for every tile that
  shows a dot, one game at a time, so the dot already says what the panel will. A newer scan
  abandons the run in progress.
*/
let healthDotRefreshRun = 0;
async function refreshHealthDots() {
  const run = ++healthDotRefreshRun;
  // In the order the tiles are laid out, so the dots on screen settle first instead of after a few
  // hundred games further down the scan's own order.
  const position = new Map();
  $('#game-list .game-box').each(function (index) {
    position.set(String($(this).attr('data-appid')), index);
  });
  const games = gameList
    .filter((game) => game && gameHealth.needsFullReport(game) && statusBadgeFor(game).kind === 'health')
    .sort((a, b) => (position.get(String(a.appid)) ?? position.size) - (position.get(String(b.appid)) ?? position.size));
  for (const game of games) {
    // Signal collection walks folders synchronously: leave the renderer room between two games, and
    // do nothing at all while the window is hidden, since a dot nobody can see is not worth a disk read.
    await new Promise((resolve) => setTimeout(resolve, 100));
    while (document.hidden) await new Promise((resolve) => document.addEventListener('visibilitychange', resolve, { once: true }));
    if (run !== healthDotRefreshRun) return;
    try {
      const signals = await collectGameHealthSignals(game.appid, { readOnly: true });
      if (run !== healthDotRefreshRun) return;
      rememberGameHealthState(game.appid, gameHealth.deriveHealth(signals).state);
    } catch (err) {
      debug.log(`[health] background report failed for ${game.appid} => ${formatErr(err)}`);
    }
  }
}

// Whether this game's dot is still the scan's guess: refreshHealthDots() has not reached it yet.
function healthReportPending(game) {
  return !!game && gameHealth.needsFullReport(game) && !healthStateByAppid.has(String(game.appid)) && statusBadgeFor(game).kind === 'health';
}

// Collects the missing reports now, window hidden or not, for a caller about to act on the states.
// oxlint-disable-next-line no-unused-vars -- called by ui/collections.js through the renderer's shared global scope.
async function settleHealthReports(games, onProgress) {
  for (const [index, game] of games.entries()) {
    onProgress({ done: index + 1, total: games.length });
    // refreshHealthDots() runs beside this and may have got there first.
    if (!healthReportPending(game)) continue;
    try {
      rememberGameHealthState(game.appid, gameHealth.deriveHealth(await collectGameHealthSignals(game.appid, { readOnly: true })).state);
    } catch (err) {
      debug.log(`[health] report failed for ${game.appid} => ${formatErr(err)}`);
    }
  }
}

function normalizePathKey(value) {
  return path.resolve(String(value || '')).toLowerCase();
}

function readJsonFile(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function automaticGbeBackupRoot() {
  return gbeBackup.backupRoot(getUserDataPath());
}

function readGbeBackupIndex() {
  return gbeBackup.readIndex(getUserDataPath());
}

// Every repair that writes into a game's files runs through here, so Game Health can undo it.
// `roots` comes from repairJournal.gbeRoots(); `appid` is the library's, the one the panel shows.
function journaledRepair(appid, label, roots, work) {
  return repairJournal.record({ userDataPath: getUserDataPath(), appid, label, roots, log: (line) => debug.log(line) }, work);
}

// The steam_appid.txt files a repair may write or remove beside a Steam shortcut's start folder.
function launchAppIdFiles(gameDir) {
  return gameDir ? goldberg.shortcutLaunchDirs(gameDir).map((dir) => path.join(dir, 'steam_appid.txt')) : [];
}

// The begin/commit pair, for a flow too long to hand over as one function (the emulator fix).
function startRepairRecord(appid, label, roots) {
  try {
    return repairJournal.begin({ userDataPath: getUserDataPath(), appid, label, roots });
  } catch (err) {
    debug.log(`[undo] ${appid}: no undo record for ${label} => ${err}`);
    return null;
  }
}

function endRepairRecord(handle) {
  if (!handle) return;
  try {
    repairJournal.commit(handle);
  } catch (err) {
    debug.log(`[undo] ${handle.appid}: could not keep the undo record => ${err}`);
  }
}

// The failure side of the pair: what the flow wrote is put back, and `err.rollback` says how it went.
function failRepairRecord(handle, err) {
  return repairJournal.rollbackAfterFailure(handle, err, (line) => debug.log(line));
}

/*
  Whether the right-click emulator fix may run Steamless on this game's exe. "Auto-unpack SteamStub
  DRM" on in Settings says yes. Off, it is never run silently (#195): only a SteamStub-wrapped exe
  needs it, and then the user is asked, with the reason, before the exe is touched. Returns
  { run, hasSteamStub, exePath }, or null when the user cancelled the whole fix.
*/
async function chooseManualSteamless({ gameDir, game, emuCfg }) {
  const emu = goldberg.detectEmulator(gameDir);
  const exe = exeDetect.detectConfident(gameDir, game?.name || '', { dllPaths: emu.dll });
  const exePath = (exe && exe.full) || '';
  let hasSteamStub = false;
  try {
    hasSteamStub = !!exePath && require(path.join(appPath, 'util/pe.js')).detectSteamStub(exePath);
  } catch (err) {
    debug.log(`[steamless] SteamStub check skipped for ${exePath} => ${formatErr(err)}`);
  }
  if (emuCfg.steamlessAutoUnpack === true) return { run: !!exePath, hasSteamStub, exePath };
  if (!hasSteamStub) return { run: false, hasSteamStub, exePath };
  const answer = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
    type: 'question',
    title: t('steamless-off-title', "Remove Steam's copy protection?", 'Retirer la protection de Steam ?'),
    message: t(
      'steamless-off-message',
      "{exe} still has Steam's copy protection (SteamStub).",
      '{exe} a encore la protection de Steam (SteamStub).',
      { exe: path.basename(exePath) }
    ),
    detail: t(
      'steamless-off-detail',
      "Most games protected this way only start through Steam, so the emulator alone can't launch them. AW Next can remove it with Steamless and keep the original exe as .steamstub.bak. If the game already starts fine, leave it as it is.",
      'La plupart des jeux protégés ainsi ne démarrent que par Steam, donc l’émulateur seul ne peut pas les lancer. AW Next peut la retirer avec Steamless et garder l’exe d’origine en .steamstub.bak. Si le jeu démarre déjà bien, laisse-le tel quel.'
    ),
    buttons: [
      t('cancel', 'Cancel', 'Annuler'),
      t('steamless-off-keep', 'Continue without removing it', 'Continuer sans la retirer'),
      t('steamless-off-run', 'Remove it', 'La retirer'),
    ],
    defaultId: 2,
    cancelId: 0,
    noLink: true,
  });
  if (answer.response === 0) return null;
  return { run: answer.response === 2, hasSteamStub, exePath };
}

/*
  The explicit CrakFiles entry: a crack unpacks anywhere in the game, so the record watches the
  game root and is told afterwards which files it wrote (with the copies it kept), as the emulator
  fix does. A failure rolls everything back.
*/
async function journaledCrackApply(appid, gameDir, apply) {
  const handle = startRepairRecord(appid, 'crackfix', () => repairJournal.gbeRoots({ runtimeDirs: [gameDir] }));
  try {
    const res = await apply();
    repairJournal.note(
      handle,
      (res.applied || []).map((rel) => ({ file: path.join(gameDir, rel), original: res.backupDir ? path.join(res.backupDir, rel) : null }))
    );
    endRepairRecord(handle);
    return res;
  } catch (err) {
    failRepairRecord(handle, err);
    throw err;
  }
}

// The line a failure dialog adds once the rollback ran: the game is as it was, or what is not.
function rollbackNote(err) {
  const outcome = err && err.rollback;
  if (!outcome) return '';
  if (outcome.skipped.length === 0) {
    return '\n\n' + t('repair-rolled-back', 'Nothing was left changed: every file the repair had touched was put back.', 'Rien n’a été laissé modifié : chaque fichier touché par la réparation a été remis en place.');
  }
  return (
    '\n\n' +
    t('repair-rollback-incomplete', 'These files could not be put back: {files}', 'Ces fichiers n’ont pas pu être remis en place : {files}', {
      files: outcome.skipped.map((skip) => skip.file).join(', '),
    })
  );
}

// What the emulator fix may write (achievements.gbeFixRoots). A community crack writes elsewhere
// too, and is noted separately (repairJournal.note). `exePath` adds an exe the caller picked.
function emulatorFixRoots({ gameDir, game, writableAppid, exePath = '' }) {
  return achievements.gbeFixRoots({ gameDir, gameName: game?.name || '', steamSettings: game?.steamSettings || '', writableAppid, exePath, option: app.config });
}

/*
  Where the right-click fix puts GBE: over the Steam dlls the release ships, in their folders only, as
  Game Health's switch does. Planned from the exe alone it seeded the architecture of D4: Dark Dreams
  Don't Die's 32-bit launcher beside the game's x64 dll. A folder with no Steam dll keeps the exe's
  plan. Confident exe matches only: an ambiguous one ("sims-4-updater.exe") misplaces every write.
*/
function manualFixRuntimePlan({ gameDir, game, emu }) {
  const exe = exeDetect.detectConfident(gameDir, game?.name || '', { dllPaths: emu.dll });
  const exePath = (exe && exe.full) || null;
  const dirs = gbeInstaller.runtimeDllDirs({ gameDir, dllPaths: emu.dll, exePath, steamSettings: emu.steamSettings, fallbackDir: gameDir });
  const native = exePath ? require(path.join(appPath, 'util/elf.js')).elfArch(exePath) : null;
  const arch = native || (exePath && require(path.join(appPath, 'util/pe.js')).exeArch(exePath)) || 'x64';
  const file = native ? gbeInstaller.NATIVE_LIB : (gbeInstaller.ARCH[arch] || gbeInstaller.ARCH.x64).file;
  const plan = gameHealthRepair.planRuntimeSwitch({ gbeInstaller, plan: { dirs, arch, native: !!native, file, backup: `${file}.bak` }, dllPaths: emu.dll, isAwBuild: isAwGbeBuild });
  return { ...plan, exe };
}

// The check Game Health's switch makes first: a game that needs steam_interfaces.txt and gets none
// closes at launch once a crack's or Valve's dll is replaced. Swapping GBE for GBE changes nothing.
async function manualFixInterfacesReady({ gameDir, game, writableAppid }) {
  const emu = goldberg.detectEmulator(gameDir);
  const plan = manualFixRuntimePlan({ gameDir, game, emu });
  const replaced = Array.isArray(plan.replace) ? plan.replace.filter((file) => !crackLoaderDetect.isEmulatorDll(file)) : [];
  if (replaced.length === 0) return { ready: true, reason: '' };
  return gameHealthRepair.switchInterfacesReady({
    gbeInstaller,
    plan,
    cacheDir: appToolCaches.toolCacheDir(getUserDataPath(), 'gbeFork'),
    steamSettings: emu.steamSettings,
    gameDir,
    appid: writableAppid || '',
    log: debug,
  });
}

function backupManifestFor(backupDir) {
  const manifest = readJsonFile(path.join(backupDir || '', 'backup.json'), null);
  if (!manifest || !Array.isArray(manifest.files) || !manifest.gameDir) return null;
  return manifest;
}

function rememberGbeBackup({ appid, gameDir, backupDir, manifest }) {
  gbeBackup.rememberBackup({ userDataPath: getUserDataPath(), appid, gameDir, backupDir, manifest, log: debug });
}

/*
  Every steam_settings folder that belongs to this install, for the cleanup action. A packaged Unreal
  or Unity build keeps the emulator beside a nested binary, so the one folder discovery recorded is
  not always the only one AW wrote into.
*/
function gbeSteamSettingsDirsFor(game) {
  const dirs = [];
  const add = (dir) => {
    if (!dir || !fs.existsSync(dir)) return;
    const key = normalizePathKey(dir);
    if (!dirs.some((d) => normalizePathKey(d) === key)) dirs.push(dir);
  };
  add(game && game.steamSettings);
  try {
    if (game && game.gameDir && fs.existsSync(game.gameDir)) {
      const emu = goldberg.detectEmulator(game.gameDir);
      add(emu.steamSettings);
      for (const dll of emu.dll || []) add(path.join(path.dirname(dll), 'steam_settings'));
    }
  } catch (err) {
    debug.log(`[aw-config] could not enumerate steam_settings => ${formatErr(err)}`);
  }
  return dirs;
}

function createAutomaticGbeBackup({ appid, gameDir, steamSettings } = {}) {
  return gbeBackup.createBackup({ goldberg, userDataPath: getUserDataPath(), appid, gameDir, steamSettings, log: debug });
}

// Asked before anything is written; Cancel is the default answer.
function confirmCrackReplace(crack) {
  const answer = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'warning',
    title: t('replace-crack-title', 'Replace the crack?', 'Remplacer le crack ?'),
    message: t(
      'replace-crack-message',
      'The files of {name} are moved into a backup and AW Next’s emulator takes their place, so your Identity settings apply to this game.',
      'Les fichiers de {name} sont déplacés dans une sauvegarde et l’émulateur d’AW Next prend leur place, pour que tes réglages d’identité s’appliquent à ce jeu.',
      { name: (crack && crack.name) || '' }
    ),
    detail: t(
      'replace-crack-detail',
      'Some releases stop working with another emulator. Unlocks already earned are kept. The backup can be restored from this same menu.',
      'Certaines versions ne fonctionnent plus avec un autre émulateur. Les succès déjà obtenus sont conservés. La sauvegarde peut être restaurée depuis ce même menu.'
    ) +
      '\n\n' +
      t('replace-crack-saves', 'Some games file their saves under a Steam ID. AW Next keeps that ID and puts a copy of your saves in the backup when it finds them. To be safe, make your own copy first.', 'Certains jeux rangent leurs parties sous un identifiant Steam. AW Next garde cet identifiant et met une copie de tes parties dans la sauvegarde quand il les trouve. Par sécurité, fais d’abord ta propre copie.'),
    buttons: [t('cancel', 'Cancel', 'Annuler'), t('replace-crack-button', 'Replace', 'Remplacer')],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  });
  return answer === 1;
}

// The saves of a game whose crack is about to be replaced. A Steam ID chosen in Settings wins.
async function findGameSaves({ appid, gameDir, crackDirs }) {
  const { appHosts, documentsFolders } = require(path.join(appPath, 'util/appHosts.js'));
  const hosts = winHosts.hostsFor(gameDir, appHosts());
  const log = (line) => debug.log(`[${appid}] ${line}`);
  const found = await gameSaveKeep.findSaves({ appid, crackDirs, cacheDir: getUserDataPath(), hosts, documents: documentsFolders(hosts), gameDir, log });
  return goldberg.userIdentity(app.config).accountSteamId ? { ...found, steamId: '' } : found;
}

// What the result dialog says about the game's saves.
function gameSavesNote({ steamId }, { copy, cloudFiles }) {
  const lines = [];
  if (steamId || cloudFiles > 0) lines.push(t('replace-saves-kept', 'The game should find its saves again.', 'Le jeu devrait retrouver ses parties.'));
  if (copy.dir) lines.push(t('replace-saves-copied', 'Copy of your game saves:\n{dir}', 'Copie de tes parties :\n{dir}', { dir: copy.dir }));
  if (copy.missed) lines.push(t('replace-saves-uncopied', 'AW Next found the saves but could not copy them. Make your own copy before you play.', 'AW Next a trouvé les parties mais n’a pas pu les copier. Fais ta propre copie avant de jouer.'));
  if (lines.length === 0) lines.push(t('replace-saves-missed', 'AW Next did not find this game’s saves. If the game starts over, restore the backup.', 'AW Next n’a pas trouvé les parties de ce jeu. Si le jeu recommence à zéro, restaure la sauvegarde.'));
  return lines.join('\n\n');
}

/*
  For "Fix all games": the crack this game runs on when it is one the emulator fix may replace, and
  whether the game was ever started. A crack it may not replace comes as { game, name, kept: true };
  null when no crack serves the game.
*/
async function bulkCrackOf(game, { manifest, documentsFolders, appHosts }) {
  const { eligible, reason, crack } = emulatorFixEligibility.inspect({
    gameDir: game.gameDir,
    gameName: game.name,
    source: game.source,
    system: game.system || platformChoiceFor(game),
    isUbisoft: emulatorSourceOverride.get(game.appid) !== 'steam' && uplayR2.isUbisoftGame(game, game.appid),
    // A game added by hand keeps its crack too, unless it is ticked.
    allowManual: true,
    replaceCrack: true,
  });
  if (!eligible || reason !== 'replace-crack') {
    const kept = eligible ? null : emulatorFixEligibility.crackToKeep(game.gameDir);
    return kept && { game, name: kept.name, kept: true };
  }
  const hosts = winHosts.hostsFor(game.gameDir, appHosts());
  const emu = goldberg.detectEmulator(game.gameDir);
  const { playtime, lastplayed } = PlaytimeTracking.readSync(game.appid);
  const started = await neverStarted.startedState({
    appid: game.appid,
    manifest,
    unlocked: game.achievement.unlocked,
    playtime,
    lastPlayed: lastplayed,
    emulatorPaths: (Array.isArray(game.dataPaths) ? game.dataPaths : []).map((entry) => entry && entry.path),
    crackDirs: [game.gameDir, crack.path, ...emu.dll.map((dll) => path.dirname(dll))],
    hosts,
    documents: documentsFolders(hosts),
    gameDir: game.gameDir,
  });
  return { game, name: crack.name, started };
}

// The cracked games among `games`: Map of appid to what bulkCrackOf found.
async function bulkCracksOf(games, onProgress) {
  const { appHosts, documentsFolders } = require(path.join(appPath, 'util/appHosts.js'));
  const manifest = await require(path.join(appPath, 'util/gameSaveLocations.js')).loadManifest({ cacheDir: getUserDataPath(), log: (line) => debug.log(`[fix-all] ${line}`) });
  const cracks = new Map();
  for (const [index, game] of games.entries()) {
    onProgress(index + 1, games.length);
    // Each game's folder is walked on this thread: the window gets a turn between two.
    await new Promise((resolve) => setTimeout(resolve, 0));
    const found = await bulkCrackOf(game, { manifest, documentsFolders, appHosts }).catch((err) => {
      debug.log(`[fix-all] ${game.appid} (${game.name}) crack check failed => ${formatErr(err)}`);
      // Not known to be safe to replace: treated as played.
      return { game, name: '', started: neverStarted.STARTED.YES };
    });
    if (found) cracks.set(String(game.appid), found);
  }
  return cracks;
}

/*
  Asked once for the whole pass. `ordinary` games get the fix as before; `cracks` are the games a
  crack serves. Resolves with the appids whose crack is replaced, or null when the user cancels.
*/
async function confirmFixAll(ordinary, cracks) {
  const replaceable = cracks.filter((entry) => !entry.kept);
  const open = replaceable.filter((entry) => entry.started !== neverStarted.STARTED.YES);
  const played = replaceable.length - open.length;
  const title = t('fix-all-games', 'Fix all games', 'Réparer tous les jeux');
  const fixText = t(
    'apply-the-emulator-fix-to-x-detected-game-s-existing-files-are-b',
    'Apply the emulator fix to {count} detected game(s)? Existing files are backed up before being overwritten.',
    'Appliquer le fix émulateur à {count} jeu(x) détecté(s) ? Les fichiers existants sont sauvegardés avant d’être écrasés.',
    { count: ordinary }
  );
  const playedText = played > 0 ? t('fix-all-cracks-started', 'Cracked games left alone because you already played them: {count}', 'Jeux avec un crack laissés tels quels car tu y as déjà joué : {count}', { count: played }) : '';
  // Every game runs on a crack the pass leaves alone: nothing to ask, the result line says it.
  if (open.length === 0 && ordinary === 0) return [];
  if (open.length === 0) {
    const answer = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
      type: 'question',
      buttons: [t('fix-all', 'Fix all', 'Réparer tous'), t('cancel', 'Cancel', 'Annuler')],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
      title,
      message: fixText,
      detail: playedText,
    });
    return answer.response === 0 ? [] : null;
  }
  return require(path.join(appPath, 'ui/pickList.js')).pickFromList({
    title,
    icon: 'fa-magic',
    intro: [
      ...(ordinary > 0 ? [fixText] : []),
      t(
        'fix-all-cracks-intro',
        'You have not started the games below yet. Tick the ones whose crack AW Next should replace with its own emulator. The crack is backed up first.',
        'Tu n’as pas encore lancé les jeux ci-dessous. Coche ceux dont AW Next doit remplacer le crack par son propre émulateur. Le crack est sauvegardé avant.'
      ),
    ],
    rows: open.map(({ game, name, started }) => {
      const unknown = started === neverStarted.STARTED.UNKNOWN;
      const doubt = t('fix-all-cracks-unknown-saves', 'AW Next does not know where this game saves', 'AW Next ne sait pas où ce jeu enregistre ses parties');
      return { id: String(game.appid), name: game.name, detail: unknown ? `${name} · ${doubt}` : name, checked: !unknown };
    }),
    note: playedText ? { icon: 'fa-shield-alt', text: playedText } : null,
    okText: t('fix-all', 'Fix all', 'Réparer tous'),
    allowNone: ordinary > 0,
  });
}

/*
  The replace action's own part of the fix: the crack's files go into the restore point just made,
  its unlocks into GBE Fork's save, and the game keeps its own saves. Without a restore point
  nothing is moved.
*/
async function replaceCrackLeftovers({ game, dirs, settingsDirs, backup, writableAppid, emuCfg, gameDir }) {
  // Read first: the crack's ini may name the Steam ID, and it moves away just below.
  const saves = await findGameSaves({ appid: writableAppid, gameDir, crackDirs: dirs });
  if (saves.steamId) for (const steamSettings of settingsDirs) goldberg.writeUserConfig({ steamSettings, accountSteamId: saves.steamId });
  const toFolder = achievements.emulatorFixSaveFolder(writableAppid, emuCfg, gameDir);
  const secured = await gameSaveKeep.secureSaves(saves, { backupDir: backup && backup.backupDir, toFolder, log: (line) => debug.log(`[${writableAppid}] ${line}`) });
  const moved = backup && backup.backupDir ? crackReplace.moveCrackFilesIntoBackup({ dirs, backupDir: backup.backupDir }) : [];
  if (moved.length > 0) debug.log(`[${writableAppid}] crack files moved into ${backup.backupDir}: ${moved.join(', ')}`);
  const fromPaths = (Array.isArray(game?.dataPaths) ? game.dataPaths : []).map((entry) => entry && entry.path).filter(Boolean);
  const { carried } = await crackReplace.carryCrackUnlocks({ fromPaths, toFolder });
  debug.log(`[${writableAppid}] ${carried.length} unlock(s) carried into the GBE save`);
  return (
    '\n' +
    t('replace-crack-done', '{files} crack file(s) moved into the backup, {unlocks} unlock(s) carried over.', '{files} fichier(s) du crack déplacé(s) dans la sauvegarde, {unlocks} succès repris.', {
      files: moved.length,
      unlocks: carried.length,
    }) +
    '\n\n' +
    gameSavesNote(saves, secured)
  );
}

function backupCandidateFromDir(backupDir, { appid, gameDir, source = 'scan', indexedAppid = null } = {}) {
  try {
    if (!backupDir || !fs.existsSync(backupDir)) return null;
    const manifest = backupManifestFor(backupDir);
    if (!manifest) return null;
    const sameGameDir = normalizePathKey(manifest.gameDir) === normalizePathKey(gameDir);
    const sameIndexedAppid = indexedAppid && String(indexedAppid) === String(appid);
    if (!sameGameDir && !sameIndexedAppid) return null;
    const stat = fs.statSync(backupDir);
    const createdAt = manifest.createdAt || stat.mtime.toISOString();
    return { backupDir: path.resolve(backupDir), manifest, createdAt, source };
  } catch {
    return null;
  }
}

function scanBackupRoot(root, game) {
  const out = [];
  if (!root || !fs.existsSync(root)) return out;
  const push = (dir) => {
    const candidate = backupCandidateFromDir(dir, { appid: game.appid, gameDir: game.gameDir, source: 'scan' });
    if (candidate) out.push(candidate);
  };
  push(root);
  let entries = [];
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) push(path.join(root, entry.name));
  }
  return out;
}

function findLatestGbeBackup(game) {
  if (!game || !game.gameDir) return null;
  const candidates = [];
  for (const entry of readGbeBackupIndex()) {
    if (!entry || !entry.backupDir) continue;
    const candidate = backupCandidateFromDir(entry.backupDir, {
      appid: game.appid,
      gameDir: game.gameDir,
      source: 'index',
      indexedAppid: entry.appid,
    });
    if (candidate) candidates.push(candidate);
  }

  const roots = [];
  const addRoot = (root) => {
    if (!root) return;
    const key = normalizePathKey(root);
    if (!roots.some((existing) => normalizePathKey(existing) === key)) roots.push(root);
  };
  try {
    addRoot(remote.app.getPath('documents'));
  } catch {}
  try {
    addRoot(automaticGbeBackupRoot());
  } catch {}
  try {
    addRoot(path.dirname(game.gameDir));
  } catch {}
  for (const entry of readGbeBackupIndex()) {
    try {
      addRoot(path.dirname(entry.backupDir));
    } catch {}
  }
  for (const root of roots) candidates.push(...scanBackupRoot(root, game));

  const unique = new Map();
  for (const candidate of candidates) unique.set(normalizePathKey(candidate.backupDir), candidate);
  return [...unique.values()].sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0))[0] || null;
}

function formatGbeBackupDetail(backup, game) {
  const lines = [];
  if (game?.gameDir) lines.push(`${t('game', 'Game', 'Jeu')}: ${game.gameDir}`);
  if (backup?.backupDir) lines.push(`${t('backup', 'Backup', 'Sauvegarde')}: ${backup.backupDir}`);
  if (backup?.createdAt) {
    const created = intlFormat.formatDateTime(backup.createdAt, uiLang(), { dateStyle: 'short', timeStyle: 'short' });
    if (created) lines.push(`${t('created', 'Created', 'Créée')}: ${created}`);
  }
  if (backup?.manifest?.gameDir && game?.gameDir && normalizePathKey(backup.manifest.gameDir) !== normalizePathKey(game.gameDir)) {
    lines.push(`${t('original-folder', 'Original folder', 'Dossier d’origine')}: ${backup.manifest.gameDir}`);
  }
  if (backup?.source && backup.source !== 'manual') {
    const source = backup.source === 'index' ? (t('aw-history', 'AW history', 'historique AW')) : t('disk-scan', 'disk scan', 'scan disque');
    lines.push(t('found-automatically-via-x', 'Found automatically via {source}.', 'Trouvée automatiquement via {source}.', { source }));
  }
  // A backup that captured AW Next's own emulator configuration is not the untouched setup the user
  // believes they are keeping. Versions up to 3.10.6 wrote those files during a plain scan, so say so
  // rather than let a tainted copy pass for an original.
  if (backup?.manifest && backup.manifest.pristine === false) {
    lines.push('');
    lines.push(
      t(
        'backup-not-pristine',
        'Note: this folder already carried configuration written by AW Next, so the backup is not the original setup.',
        "Note : ce dossier contenait déjà de la configuration écrite par AW Next, donc cette sauvegarde n'est pas la configuration d'origine."
      )
    );
  }
  return lines.join('\n');
}

function titleBarShadow() {
  const bar = document.querySelector('title-bar');
  return (bar && bar.shadowRoot) || null;
}

// The icon is built here rather than shipped inside the locale value: a translated string must
// never carry markup, and this element is filled from user-facing text.
function setStartWatchdogButton(button, label) {
  button.textContent = '';
  button.hidden = !label;
  if (!label) return;
  const icon = document.createElement('i');
  icon.className = 'fas fa-shield-alt';
  icon.setAttribute('aria-hidden', 'true');
  button.append(icon, ' ', label);
}

// The status reads "<state> | <detail>". Both are locale keys with the separator drawn in CSS,
// so no language carries punctuation, and detail can be dropped on a narrow window.
function setWatchdogStatus(label, state, detail) {
  label.textContent = '';
  const strong = document.createElement('strong');
  strong.textContent = state;
  label.append(strong);
  if (!detail) return;
  const span = document.createElement('span');
  span.className = 'status-detail';
  span.textContent = detail;
  label.append(span);
}

// A manual restart: show the transient state immediately rather than waiting for the next 5s poll.
// renderWatchdogStatus owns the markup, so the reset cannot drift from what the poll paints.
ipcRenderer.on('reset-watchdog-status', () => {
  lastWatchdogState = 'starting';
  renderWatchdogStatus(lastWatchdogState);
});

// Accessible names must be derived, not authored: Settings rows label controls with a neighbouring
// <span> instead of <label>. Re-run on every language change.
window.refreshAccessibleNames = () => {
  document.documentElement.lang = intlFormat.toBcp47(uiLang()) || 'en';
  applyExternalLinks();
  const searchLabel = t('search-games', 'Search games…', 'Rechercher un jeu…');
  // The field collapses to its magnifier, so the name has to be reachable on hover too.
  $('#search-bar input[type=search]').attr({ 'aria-label': searchLabel, title: searchLabel });
  const avatarLabel = window.appLocale && window.appLocale.onboarding && window.appLocale.onboarding.avatarPick;
  if (avatarLabel) $('user-avatar').attr('aria-label', avatarLabel);
  $('#settings .arrow-list li').each(function () {
    const label = $(this).children('.left').text().trim();
    if (!label) return;
    const iconOnly = $(this)
      .find('.right [role="button"]:not([title])')
      .filter((_, el) => !el.textContent.trim());
    $(this).find('.right').find('select, input').add(iconOnly).each(function () {
      // Only ever rewrite names this function owns, so an authored aria-label survives.
      if (this.getAttribute('aria-label') && !this.dataset.derivedLabel) return;
      this.setAttribute('aria-label', label);
      this.dataset.derivedLabel = '1';
    });
  });
  markDecorativeIcons(document);
};

// Every Font Awesome glyph here is decorative, sitting beside its own text or inside a labelled
// control. Rows are built at runtime, so an observer marks them instead of each template remembering.
function markDecorativeIcons(root) {
  for (const icon of root.querySelectorAll('i[class*="fa-"]:not([aria-hidden])')) icon.setAttribute('aria-hidden', 'true');
}

new MutationObserver((records) => {
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      if (node.matches('i[class*="fa-"]') && !node.hasAttribute('aria-hidden')) node.setAttribute('aria-hidden', 'true');
      markDecorativeIcons(node);
    }
  }
}).observe(document.documentElement, { childList: true, subtree: true });

// 'unresponsive' is the state the old up/down probe couldn't see: alive but its event loop
// stopped, so it offers a restart (kills the wedged child first, see restartWatchdog in init.js).
function watchdogPresentation(state) {
  switch (state) {
    case 'running':
      return {
        dot: 'status-green',
        pulse: false,
        label: t('watchdog-running', 'Watchdog active', 'Watchdog actif'),
        detail: t('watchdog-running-detail', 'Game and achievement tracking operational', 'Suivi des jeux et des succès opérationnel'),
        button: '',
      };
    case 'starting':
      return {
        dot: 'status-orange',
        pulse: true,
        label: t('watchdog-starting', 'Watchdog starting…', 'Démarrage du Watchdog…'),
        detail: t('watchdog-starting-detail', 'Tracking begins in a moment', 'Le suivi démarre dans un instant'),
        button: '',
      };
    case 'unresponsive':
      return {
        dot: 'status-orange',
        pulse: false,
        label: t('watchdog-unresponsive', 'Watchdog not responding', 'Watchdog ne répond pas'),
        detail: t('watchdog-unresponsive-detail', 'It is running but has stopped reporting', 'Il tourne mais ne répond plus'),
        button: t('restart-watchdog', 'Restart Watchdog', 'Redémarrer le Watchdog'),
      };
    default:
      return {
        dot: 'status-red',
        pulse: false,
        label: t('watchdog-stopped', 'Watchdog stopped', 'Watchdog arrêté'),
        detail: t('watchdog-stopped-detail', 'No in-game overlay or notifications', 'Ni overlay en jeu ni notifications'),
        button: t('start-watchdog', 'Start Watchdog', 'Démarrer le Watchdog'),
      };
  }
}

// The status is always on screen but is only pushed by the monitor poll, so a language change has
// to repaint it from the last known state instead of waiting for the next tick.
let lastWatchdogState = null;
// The 5-second poll repeats an unchanged state, and drawing it again cost a style, layout and paint
// pass each time; it is skipped while the title bar still shows that very state.
let shownWatchdogStatus = null;
function renderWatchdogStatus(state) {
  let shadow = titleBarShadow();
  if (!shadow) return;
  let watchdogStatus = shadow.querySelector('.status-dot');
  const view = watchdogPresentation(state);

  watchdogStatus.classList.remove('status-green', 'status-orange', 'status-red');
  watchdogStatus.classList.add(view.dot);
  watchdogStatus.classList.toggle('status-pulse', view.pulse);
  setWatchdogStatus(shadow.querySelector('.status-text'), view.label, view.detail);
  // The compact title bar shows the dot alone; these name it and fill its tooltip (titleBar.js).
  const chip = shadow.querySelector('.status-chip');
  if (chip) {
    Object.assign(chip.dataset, { label: view.label, detail: view.detail });
    chip.setAttribute('aria-label', `${view.label}. ${view.detail}`);
  }
  setStartWatchdogButton(shadow.querySelector('#start-watchdog'), view.button);
  shownWatchdogStatus = { state, dot: watchdogStatus };
}

function showsWatchdogState(state) {
  const shown = shownWatchdogStatus;
  return Boolean(shown && shown.state === state && shown.dot.isConnected);
}

ipcRenderer.on('watchdog-status', (event, state) => {
  // Booleans are what this channel carried before the heartbeat existed; keep reading them so a
  // stale renderer never renders "stopped" for a healthy monitor.
  lastWatchdogState = typeof state === 'string' ? state : state ? 'running' : 'stopped';
  if (showsWatchdogState(lastWatchdogState)) return;
  renderWatchdogStatus(lastWatchdogState);
});

// The title bar opens on a placeholder look; ask for the real state now rather than wait for the
// first 5-second push (#244). A push that landed first is newer, so it is kept.
ipcRenderer
  .invoke('get-watchdog-status')
  .then((state) => {
    if (lastWatchdogState !== null || typeof state !== 'string') return;
    lastWatchdogState = state;
    renderWatchdogStatus(state);
  })
  .catch(() => {
    /* the next push paints it */
  });

// The update chip: a background download used to be visible only on the closed Settings page, so
// this is the always-on-screen surface for it, and the only place to cancel. Driven by broadcast, no polling.
function updateChipPresentation(state) {
  if (!state) return null;
  const percent = Math.round(Math.max(0, Number(state.percent) || 0));
  switch (state.phase) {
    case 'checking':
      return { icon: 'fa-sync-alt', label: t('checking-for-updates', 'Checking…', 'Vérification…') };
    case 'available':
      return { icon: 'fa-arrow-alt-circle-down', label: t('update-available-short', 'Update available', 'Mise à jour disponible') };
    case 'downloading':
      // The update window says the same once every byte is in: the signature check is running.
      if (percent >= 100) return { icon: 'fa-shield-alt', label: t('update-verifying-title', 'Checking the download', 'Vérification du téléchargement') };
      return {
        icon: 'fa-arrow-alt-circle-down',
        label: t('downloading-update', 'downloading update {percent}%', 'téléchargement de la mise à jour {percent} %', { percent }),
      };
    case 'ready':
      return { icon: 'fa-check-circle', label: t('update-ready', 'Update Ready', 'Mise à jour prête') };
    case 'held':
      return {
        icon: 'fa-check-circle',
        label: t('update-ready', 'Update Ready', 'Mise à jour prête'),
        title: t(
          'update-ready-after-game',
          'Version {version} is ready and will be installed once the running game is closed.',
          'La version {version} est prête et sera installée une fois le jeu en cours fermé.',
          { version: state.version }
        ),
      };
    case 'installing':
      return {
        icon: 'fa-cog',
        label: t('update-installing-short', 'Installing update…', 'Installation de la mise à jour…'),
        title: t(
          'update-installing-detail',
          'Installing version {version}. AW Next closes and reopens on its own - this takes a few seconds.',
          'Installation de la version {version}. AW Next se ferme et se rouvre tout seul, cela prend quelques secondes.',
          { version: state.version }
        ),
      };
    case 'error':
      // A known version means the check had found an update: the download or the install failed.
      if (state.version) {
        return { icon: 'fa-exclamation-triangle', label: t('update-failed-title', 'The update did not complete', "La mise à jour n'a pas abouti"), title: state.error || '' };
      }
      return {
        icon: 'fa-exclamation-triangle',
        label: t('update-check-failed', 'Check failed', 'Échec de la vérification'),
        title: state.error || '',
      };
    default:
      return null;
  }
}

// A failure would otherwise sit in the title bar until the next check, which can be half an hour
// away. The tray balloon already delivered it; the chip only has to be visible long enough to read.
const UPDATE_ERROR_VISIBLE_MS = 20000;
let updateErrorHideTimer = null;
let lastUpdateStatus = null;

// The markup half lives in util/updateChipView.js so a real browser engine can drive it; only the
// translated view is decided here, where the locale linter can see the keys.
function renderUpdateStatus(state) {
  const shadow = titleBarShadow();
  if (!shadow) return;
  const chip = shadow.querySelector('#update-status');
  if (!chip) return;

  const view = updateChipPresentation(state);
  applyUpdateChip(chip, view ? state : null, view, t('cancel', 'Cancel', 'Annuler'));
  if (!view) return;

  clearTimeout(updateErrorHideTimer);
  if (state.phase === 'error') {
    updateErrorHideTimer = setTimeout(() => {
      lastUpdateStatus = null;
      renderUpdateStatus(null);
    }, UPDATE_ERROR_VISIBLE_MS);
  }
}

ipcRenderer.on('update-status', (event, state) => {
  lastUpdateStatus = state;
  renderUpdateStatus(state);
});

// A download started while the app sat in the tray is already running by the time a window exists,
// and its broadcast is long gone, so ask once on load to make the chip correct for that case.
ipcRenderer
  .invoke('get-update-status')
  .then((state) => {
    lastUpdateStatus = state;
    renderUpdateStatus(state);
  })
  .catch(() => {
    /* an older main process without the channel simply leaves the chip hidden */
  });

document.addEventListener('locale-labels-changed', () => {
  if (lastWatchdogState !== null) renderWatchdogStatus(lastWatchdogState);
  if (lastUpdateStatus !== null) renderUpdateStatus(lastUpdateStatus);
});

// The library entry a live Watchdog report names, or nothing when it is not in the current view.
// The Watchdog may name the game by the appid of the save folder it watched, which is the Steam one -
// a manually added game carries an id of its own, so match on the Steam appid too or its card never
// moves until the next scan.
function findLiveGame(appid, steamappid) {
  const ids = [appid, steamappid].filter(Boolean).map(String);
  return (
    gameList.find((entry) => ids.includes(String(entry.appid))) ||
    gameList.find((entry) => entry.steamappid && ids.includes(String(entry.steamappid)))
  );
}

function findLiveReportTarget(appid, steamappid, name) {
  const game = findLiveGame(appid, steamappid);
  if (!game || !game.achievement || !Array.isArray(game.achievement.list)) return null;
  const achievement = game.achievement.list.find((ach) => ach.name == name);
  return achievement ? { game, achievement } : null;
}

// A float counter (distance driven) can report every 600ms, and each page refresh rebuilds every
// row, so the open page is redrawn once the counter settles rather than on every report.
const LIVE_PROGRESS_REDRAW_MS = 1500;
let liveProgressRedraw = null;

ipcRenderer.on('achievement-progress', (event, { appid, steamappid, ach_data } = {}) => {
  if (!ach_data || !ach_data.name) return;
  const target = findLiveReportTarget(appid, steamappid, ach_data.name);
  if (!target || target.achievement.Achieved) return;
  target.achievement.CurProgress = Number(ach_data.CurProgress) || 0;
  if (Number(ach_data.MaxProgress) > 0) target.achievement.MaxProgress = Number(ach_data.MaxProgress);
  clearTimeout(liveProgressRedraw);
  liveProgressRedraw = setTimeout(() => updateGamePage(target.game.appid), LIVE_PROGRESS_REDRAW_MS);
});

// A game started (startedAt) or its session was saved (0): its tile moves without a library reload.
ipcRenderer.on('game-session', (event, { appid, steamappid, startedAt } = {}) => {
  const game = findLiveGame(appid, steamappid);
  if (!game) return;
  const lastplayed = Number(startedAt) || PlaytimeTracking.readSync(game.appid).lastplayed;
  if (!(lastplayed > 0)) return;
  rememberLaunched(game.appid, { lastplayed });
  paintLastPlayed(game.appid, lastplayed);
  paintTilePlaytime(game.appid);
  window.resortLibraryFor?.('played');
});

ipcRenderer.on('achievement-unlock', (event, { appid, steamappid, ach_data } = {}) => {
  if (!ach_data || !ach_data.name) return;
  const target = findLiveReportTarget(appid, steamappid, ach_data.name);
  if (!target) return;
  const { game, achievement } = target;
  if (!achievement.Achieved) {
    achievement.Achieved = 1;
    achievement.UnlockTime = Number(ach_data.UnlockTime) || Date.now() / 1000;
    game.achievement.unlocked += 1;
    paintTileProgress(game);
    paintPerfectTile(game);
    window.resortLibraryFor?.('time');
    refreshProfileStats();
  }
  updateGamePage(game.appid);
});

// A step was ticked in the in-game overlay: draw that game's steps again if its page is open.
ipcRenderer.on('achievement-steps-changed', (event, appid) => {
  if (!appid || String($('#achievement .wrapper > .header').attr('data-appid')) !== String(appid)) return;
  const game = gameList.find((g) => g && String(g.appid) === String(appid));
  if (game) $('#achievement .achievement[data-name]').each((index, el) => repaintAchievementSteps(game, $(el)));
});

// The game's pins, without those of achievements its list now shows unlocked.
function pinsAfterUnlocks(game) {
  const list = (game && game.achievement && game.achievement.list) || [];
  try {
    return achievementPins.dropUnlocked(String(game.appid), list.filter((a) => a && a.Achieved).map((a) => a.name)).pins;
  } catch (err) {
    debug.warn(`[pins] could not read the pins of ${game && game.appid}: ${err && err.message ? err.message : err}`);
    return [];
  }
}

// Marks the rows of the game on screen after a pin changed here or in the overlay, then puts the
// pinned rows back on top of the locked list in its current order.
function paintAchievementPins(pins) {
  const pinned = new Set(pins);
  const label = escapeHtml(t('ach-pinned', 'Pinned', 'Épinglé'));
  // Locked rows sit in #unlock too when the page shows one list (ui/sort.js).
  const rows = $('#achievement .achievement-list > ul > li').get();
  const before = new Map(rows.map((li) => [li, li.getBoundingClientRect().top]));
  $('#achievement .achievement-list .achievement[data-name][data-achieved="0"]').each((index, el) => {
    const row = $(el);
    const on = pinned.has(String(row.attr('data-name')));
    if (on === row.hasClass('is-pinned')) return;
    row.toggleClass('is-pinned', on).attr('data-pinned', on ? 1 : 0);
    if (on) row.find('.content .title').append(` <i class="fas fa-thumbtack ach-pin" title="${label}" aria-label="${label}"></i>`);
    else row.find('.content .title .ach-pin').remove();
  });
  if (typeof window.reorderAchievementRows === 'function') window.reorderAchievementRows();
  slideRowsFrom(before);
}

// Rows that moved glide from where they were (transform only), unless the system asks for less motion.
function slideRowsFrom(before) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const [li, top] of before) {
    const delta = top - li.getBoundingClientRect().top;
    if (Math.abs(delta) < 1 || typeof li.animate !== 'function') continue;
    li.animate([{ transform: `translateY(${delta}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
  }
}

// A pin set or removed in the overlay: repaint the game's rows if its page is open.
ipcRenderer.on('achievement-pins-changed', (event, appid) => {
  if (!appid || String($('#achievement .wrapper > .header').attr('data-appid')) !== String(appid)) return;
  paintAchievementPins(achievementPins.pinsForGame(String(appid)));
});

// A manual unlock set or cleared in the overlay: the open game view is drawn again, a closed one
// only takes the new counts (drawing it would open it).
ipcRenderer.on('overlay-manual-unlock-changed', (event, appid) => {
  const game = gameList.find((entry) => entry && String(entry.appid) === String(appid));
  if (!game) return;
  manualUnlock.loadAndApplyToGame(game, game.appid, game.source);
  if (String($('#achievement .wrapper > .header').attr('data-appid')) === String(appid)) repaintGameView(appid);
  else refreshLibraryProgressFor(appid, gameList);
});

// A re-lock asked from the overlay runs here: this window plans it against the whole library and asks first.
ipcRenderer.on('overlay-relock-request', (event, request) => {
  const appid = request && String(request.appid);
  const names = request && Array.isArray(request.names) ? request.names.map(String) : [];
  const game = gameList.find((entry) => entry && String(entry.appid) === appid);
  if (!game || names.length === 0) return;
  relockManyAchievements(game, appid, names).catch((err) => debug.warn(`[relock] overlay request failed: ${formatErr(err)}`));
});

// The achievement row to scroll to and flash on the next render of its game view, from a toast's
// activation URI. Consumed exactly once, or every later game view would hunt for a stale row.
let pendingAchievementFocus = null;

function setAchievementFocus(appid, name) {
  pendingAchievementFocus = appid && name ? { appid: String(appid), name: String(name) } : null;
}

// The achievement to focus for `appid`, clearing the request either way - a pending focus aimed at
// another game is stale by definition once a different game is on screen.
function takeAchievementFocus(appid) {
  const focus = pendingAchievementFocus;
  pendingAchievementFocus = null;
  return focus && focus.appid === String(appid) ? focus.name : '';
}

// The game whose page a library refresh must leave open (ui/refresh.js asks, the scan's end answers).
let gamePageToKeep = null;

function keepGamePageOpen(appid) {
  gamePageToKeep = appid ? String(appid) : null;
}
window.keepGamePageOpen = keepGamePageOpen;

// The scan rebuilt every tile, so the page is painted again from the new data, in place: the
// scroll position, the sort and the search text stay. A game the scan no longer finds closes the page.
function reopenKeptGamePage() {
  const appid = gamePageToKeep;
  gamePageToKeep = null;
  if (appid === null) return;
  // Back or another game during the scan: the page on screen is no longer the one to repaint.
  if (!$('#achievement').is(':visible') || String($('#achievement .wrapper > .header').attr('data-appid')) !== appid) return;
  const box = $('#game-list .game-box')
    .filter(function () {
      return String(this.dataset.appid) === appid;
    })
    .first();
  if (box.length) app.onGameBoxClick(box, gameList);
  else $('#btn-previous').trigger('click');
}

// A tile's trophy button opens its game on the achievements list rather than the overview (#183).
// Consumed by the next game page render, like the focus above.
let pendingListOpen = null;

function takeListOpen(appid) {
  const wanted = pendingListOpen;
  pendingListOpen = null;
  return wanted === String(appid);
}

// Open a game's page from outside the library (a toast click, the stats panel), optionally on one
// achievement.
function openGameFromLibrary(appid, achievement) {
  const el = $('#game-list .game-box')
    .filter(function () {
      return String(this.dataset.appid) === String(appid);
    })
    .first();
  if (el.length) {
    debug.log(`[open-game] opening ${appid}${achievement ? ` (${achievement})` : ''}`);
    setAchievementFocus(appid, achievement);
    // Triggered rather than calling onGameBoxClick directly, so the toast path runs the same code as
    // a real click (search-box reset, "Forward" mouse-button binding in ui/game.js).
    el.trigger('click');
  } else {
    debug.warn(`[open-game] no library tile for appid=${appid}`);
  }
}

// Open the library tile targeted by a Windows toast click.
ipcRenderer.on('open-game', (event, { appid, achievement } = {}) => {
  if (!appid) return;
  openGameFromLibrary(appid, achievement);
});

const STEPS_LINK_LIBRARY_WAIT_MS = 60000;

// A cold start delivers the link before the library has loaded: wait for it, within reason.
async function libraryReady() {
  const started = Date.now();
  while (gameList.length === 0 && Date.now() - started < STEPS_LINK_LIBRARY_WAIT_MS) {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return gameList;
}

async function fetchLinkedSteps(slug) {
  const service = await ipcRenderer.invoke('steps-gallery:fetch', { slug, source: 'service' });
  if (service && (service.ok || service.error === 'refused')) return service;
  const site = await ipcRenderer.invoke('steps-gallery:fetch', { slug, source: 'site' });
  if (site && site.ok) return site;
  // The service speaks for removal: the site may simply not have a newer set yet.
  if (service && service.error === 'removed') return service;
  return site && site.error === 'removed' ? service : site;
}

// Why a shared set could not be had, for the link and for the gallery dialog.
function stepsFetchErrorText(answer) {
  const error = answer && answer.error;
  if (error === 'refused') return t('steps-import-refused', 'This file is not an AW Next steps file.', "Ce fichier n'est pas un fichier d'étapes d'AW Next.");
  if (error === 'removed') return t('steps-gallery-removed', 'These steps are no longer in the gallery.', 'Ces étapes ne sont plus dans la galerie.');
  return t('steps-gallery-fetch-failed', 'These steps could not be downloaded. Try again later.', "Ces étapes n'ont pas pu être téléchargées. Réessaie plus tard.");
}

/*
  "Import in AW Next" on the steps gallery page: the set named by the link, fetched by the app from
  the gallery's own address, shown, and imported through importStepsText only once the user agrees.
*/
async function importStepsFromLink({ slug, achievement } = {}) {
  const win = remote.getCurrentWindow();
  const warn = (message) => remote.dialog.showMessageBoxSync(win, { type: 'warning', message });
  const answer = await fetchLinkedSteps(slug);
  if (!answer || !answer.ok) return warn(stepsFetchErrorText(answer));
  const plan = require(path.join(appPath, 'util/stepsLink.js')).planLinkImport({ text: answer.text, achievement, games: await libraryReady() });
  if (!plan.ok) {
    if (plan.error === 'no-game') return warn(t('steps-link-no-game', '{game} is not in your library, so these steps have nowhere to go.', "{game} n'est pas dans ta bibliothèque, ces étapes n'ont donc nulle part où aller.", { game: plan.gameName }));
    if (plan.error === 'no-achievement') return warn(t('steps-link-no-achievement', 'These steps no longer cover that achievement.', 'Ces étapes ne couvrent plus ce succès.'));
    return warn(t('steps-import-refused', 'This file is not an AW Next steps file.', "Ce fichier n'est pas un fichier d'étapes d'AW Next."));
  }
  const counts = t('steps-gallery-counts', '{achievements} achievement(s), {steps} step(s)', '{achievements} succès, {steps} étape(s)', { achievements: plan.achievements, steps: plan.steps });
  const names = plan.names.join('\n') + (plan.more ? `\n+ ${plan.more}` : '');
  const choice = remote.dialog.showMessageBoxSync(win, {
    type: 'question',
    buttons: [t('steps-gallery-import', 'Import', 'Importer'), t('cancel', 'Cancel', 'Annuler')],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
    message: t('steps-link-title', 'Import these steps into {game}?', 'Importer ces étapes dans {game} ?', { game: gameTitleOf(plan.game) }),
    detail: `${t('steps-link-detail', '{counts}, from the steps gallery. Steps you already have keep their ticks; the new ones come unticked.', "{counts}, depuis la galerie d'étapes. Les étapes que tu as déjà gardent leurs coches ; les nouvelles arrivent décochées.", { counts })}\n\n${names}`,
  });
  if (choice !== 0) return;
  openGameFromLibrary(plan.game.appid);
  const outcome = importStepsText(plan.game, plan.text);
  remote.dialog.showMessageBoxSync(win, { type: outcome.ok ? 'info' : 'warning', message: outcome.message });
}

ipcRenderer.on('steps-gallery:import-link', (event, link) => {
  if (!link || typeof link.slug !== 'string') return;
  importStepsFromLink(link).catch((err) => debug.warn(`[steps] gallery link failed: ${err && err.stack ? err.stack : err}`));
});

/*
  The game page opens on its overview (ui/gameOverview.js) and the achievements list is one button
  away. #achievement[data-view] says which one is on screen; a refresh of the open game keeps it, and
  a game opened on one achievement (a toast click) goes straight to the list.
*/
let gameViewSwitch = 0;

// What each view puts on screen: the overview, or the list's header and its achievements.
function gameViewNodes(page, view) {
  return view === 'overview' ? [document.getElementById('game-overview')].filter(Boolean) : page.find('.wrapper > .header, .wrapper > .achievements').toArray();
}

async function setGameView(view, { animate = true } = {}) {
  const page = $('#achievement');
  const current = page.attr('data-view');
  if (current === view) return;
  const turn = ++gameViewSwitch;
  const overview = window.GameOverview;
  const leaving = animate && overview && current ? gameViewNodes(page, current).map((node) => overview.leave(node)) : [];
  // The old view fades out first; a second click meanwhile wins and this one stops here.
  await Promise.all(leaving.map((run) => run.finished.catch(() => {})));
  leaving.forEach((run) => run.cancel());
  if (turn !== gameViewSwitch) return;
  page.attr('data-view', view);
  page.scrollTop(0);
  overview?.sync();
  if (view === 'list') scheduleRareGlowRefresh(0);
  if (!animate || !overview) return;
  gameViewNodes(page, view).forEach((node, index) => overview.enter(node, index * 50));
}

// The Steam appid the store and wiki links use: a Ubisoft game's mapped Steam id, else its own.
function catalogAppidOf(game) {
  const appid = game.appid;
  const forced = emulatorSourceOverride.get(appid);
  const isUbisoft = forced === 'ubisoft' ? true : forced === 'steam' ? false : uplayR2.isUbisoftGame(game, appid);
  const tools = isUbisoft ? uplayR2.getGameToolPaths(game, appid) : null;
  return String((tools && tools.steamAppid) || game.steamappid || steamAppidOf(game));
}

/*
  Screenshots and clips of the game on screen, by achievement (electron/achievementCaptures.js).
  The row titles let captures older than the index be found by their file name. Shared by the
  overview and the achievement right-click menu (ui/game.js).
*/
async function capturesOfOpenGame(appid) {
  const titles = {};
  $('#achievement .achievement[data-name]').each(function () {
    titles[this.getAttribute('data-name')] = $(this).find('.content .title').first().text().trim();
  });
  const byAchievement = await ipcRenderer.invoke('achievement-captures', { appid, gameTitles: app.captureGameTitles(appid) || [], titles }).catch(() => ({}));
  return { byAchievement: byAchievement || {}, titles };
}

function captureViewerStrings() {
  return {
    close: t('capture-viewer-close', 'Close', 'Fermer'),
    previous: t('capture-viewer-previous', 'Previous', 'Précédent'),
    next: t('capture-viewer-next', 'Next', 'Suivant'),
    count: t('capture-viewer-count', '{current} of {total}', '{current} sur {total}'),
    unavailable: t('capture-viewer-unavailable', 'This file can no longer be opened.', 'Ce fichier ne peut plus être ouvert.'),
    reveal: t('capture-viewer-folder', 'Show in folder', 'Afficher dans le dossier'),
  };
}

// Every capture of the game, newest first, for the overview's souvenirs and its viewer.
async function souvenirsOf(appid) {
  const { byAchievement, titles } = await capturesOfOpenGame(appid);
  const items = [];
  for (const [name, list] of Object.entries(byAchievement || {})) {
    for (const item of Array.isArray(list) ? list : []) items.push({ ...item, name: titles[name] || name, local: true });
  }
  return items.sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));
}

function formatReleaseDate(value) {
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? Date.parse(`${value}T12:00:00Z`) : NaN;
  return Number.isFinite(iso) ? intlFormat.formatDate(iso, uiLang(), { dateStyle: 'long' }) : String(value || '');
}

// A store that did not answer must not read as a store with nothing on the game.
function overviewDetails(answer) {
  if (!answer) return null;
  return answer.networkError ? { ...answer.details, unreachable: true } : answer.details || null;
}

// What the game page says about the player's own time: all in seconds, 0 when unknown. The first
// launch is recorded for games first played after 3.12.6; the others fall back on their first unlock.
function gamePagePlaytime(game) {
  const counters = PlaytimeTracking.ofGame(game);
  const list = game.achievement && Array.isArray(game.achievement.list) ? game.achievement.list : [];
  const unlocks = list.map((achievement) => (achievement && achievement.Achieved ? Number(achievement.UnlockTime) || 0 : 0)).filter((at) => at > 0);
  return {
    played: counters.playtime,
    last: counters.lastplayed,
    session: PlaytimeTracking.lastSession(game.appid),
    first: PlaytimeTracking.firstLaunch(game.appid),
    firstUnlock: unlocks.length ? Math.min(...unlocks) : 0,
  };
}

function showGameOverview(box, game) {
  const root = document.getElementById('game-overview');
  if (!root || !window.GameOverview) return;
  // A scan replaces tiles under an open page, and a tile out of the grid opens no menu.
  const tile = () => (gameElements.has(String(game.appid)) ? $(gameElements.get(String(game.appid))) : box);
  // The list's cog opens the same menu as the overview's, where Reset achievements is.
  $('#btn-game-menu').off('click').on('click', () => tile().trigger('contextmenu'));
  const tileButton = takeListOpen(game.appid);
  const pageSetting = app.config?.achievement?.libraryGamePage !== false;
  // Settings > Appearance can turn the game page off: the game then opens on its list, as before
  // 3.12.6, and the tile's top-left button opens the page instead of the list (#189).
  const pageShown = window.GameOverview.current() === game.appid && $('#achievement').attr('data-view') && $('#achievement').attr('data-overview') !== 'off';
  const pageOff = !pageSetting && !tileButton && !pageShown;
  const listWanted = pageSetting && tileButton;
  $('#achievement').attr('data-overview', pageOff ? 'off' : null);
  if (pageOff) {
    window.GameOverview.reset();
    setGameView('list', { animate: false });
    return;
  }
  const refresh = window.GameOverview.current() === game.appid && $('#achievement').attr('data-view');
  // Opened from the tile's trophy button, the list was the destination: back leads to the library.
  if (!refresh || listWanted) $('#achievement').attr('data-entry', listWanted ? 'list' : null);
  const counted = countedGame(game).achievement;
  const unlocked = Math.max(0, Math.floor(finiteNumber(counted.unlocked, 0)));
  const total = Math.max(Math.floor(finiteNumber(counted.total, 0)), unlocked);
  const catalogAppid = catalogAppidOf(game);
  const viewer = captureViewerStrings();
  const detailsRequest = { appid: game.appid, source: game.source, system: game.system, steamappid: game.steamappid, name: game.name, console: game.console, detailsTitle: game.detailsTitle, customTitle: gameTitle.customTitle(game), platform: game.platform };
  window.GameOverview.show(
    root,
    {
      appid: game.appid,
      title: gameDisplayTitle(game),
      launchable: isLaunchable(game),
      progress: { unlocked, total, percent: completionPercent(unlocked, total) },
      links: helpLinks({ catalogAppid, name: game.name, source: game.source, manual: !!game.manual || game.source === 'Manual' }),
    },
    {
      t,
      allGamesLabel: window.appLocale?.allGamesBackButton || 'All Games',
      viewerStrings: viewer,
      formatDate: (at) => intlFormat.formatDateTime(at, uiLang()),
      formatRelease: formatReleaseDate,
      actions: {
        play: () => app.onPlayButtonClick(tile()),
        achievements: () => setGameView('list'),
        cover: () => openCoverPicker(game, game.appid, catalogAppid || String(game.steamappid || game.appid)),
        health: () => app.onConfigButtonClick(tile()),
        settings: () => tile().trigger('contextmenu'),
        back: () => $('#btn-previous').trigger('click'),
      },
      loadDetails: () => ipcRenderer.invoke('get-game-details', { game: detailsRequest, lang: uiLang() }).then(overviewDetails),
      loadTimeToBeat: (year) => ipcRenderer.invoke('get-time-to-beat', { game: detailsRequest, year }),
      playtime: () => gamePagePlaytime(game),
      formatPlaytime,
      formatCompactPlaytime: compactPlaytime,
      // The total played and the last session follow Settings' playtime units, like the library tiles.
      formatSession: libraryPlaytime,
      formatDay: (unixSeconds) => intlFormat.formatDate(unixSeconds * 1000, uiLang(), { dateStyle: 'medium' }),
      loadSouvenirs: () => souvenirsOf(game.appid),
      // The overview's icon joins the list header's: same picture, same right-click menu.
      mountIcon: () => {
        paintGameHeaderIcon(game);
        bindGameHeaderIconMenu(game);
      },
      // Steam's library hero, else SteamGridDB's: wide art made for the top of a page.
      loadHeroArt: async () => {
        const art = await bandHeroArt(game, game.appid);
        return art ? imageDisplayUrl(art) : null;
      },
      openLink: openHelpLink,
      openExternal: (url) => remote.shell.openExternal(url),
      revealCapture: (item) => ipcRenderer.invoke('achievement-capture-reveal', item.url).catch(() => {}),
    }
  );
  $('#btn-overview').text(t('game-page-overview', 'Overview', "Vue d'ensemble"));
  if (listWanted || (pendingAchievementFocus && pendingAchievementFocus.appid === String(game.appid))) setGameView('list', { animate: false });
  else if (!refresh) setGameView('overview', { animate: false });
}

function updateGamePage(appid) {
  // Refresh details only when this game is already open.
  if (!$('#achievement').is(':visible')) return;
  if (String($('#achievement .wrapper > .header').attr('data-appid')) !== String(appid)) return;
  const el = gameElements.get(`${appid}`);
  if (!el) return;
  app.onGameBoxClick($(el), gameList);
}

// What a tile says of a game's progress: "12 / 40" and its rounded percentage.
function tileProgressOf(game) {
  const { total, unlocked } = countedGame(game).achievement;
  return { percent: completionPercent(unlocked, total), summary: `${formatCount(unlocked)} / ${formatCount(total)}` };
}

function paintTileProgress(game) {
  const gameEl = gameElements.get(String(game.appid));
  if (!gameEl || !gameHasAchievements(game)) return;
  const { percent, summary } = tileProgressOf(game);
  updateGameBox(game.appid, percent);
  gameEl.dataset.progress = percent;
  // No longer the markup the scan built: unmarked, a save restored to that state kept this count on screen.
  const signature = libraryTileSignatures.get(String(game.appid));
  if (signature && !signature.startsWith('repainted:')) libraryTileSignatures.set(String(game.appid), `repainted:${signature}`);
  const text = gameEl.querySelector('.library-achievement-summary .library-scroll-text');
  if (!text) return;
  text.setAttribute('title', summary);
  text.querySelector('.library-scroll-content').textContent = summary;
  paintLatestUnlock(gameEl, game);
}

function latestUnlockOf(game) {
  const list = Array.isArray(game.achievement.list) ? game.achievement.list : [];
  return list.reduce((latest, achievement) => {
    const unlockTime = Number(achievement && achievement.UnlockTime);
    if (!achievement || !achievement.Achieved || !Number.isFinite(unlockTime) || unlockTime <= 0) return latest;
    return !latest || unlockTime > Number(latest.UnlockTime) ? achievement : latest;
  }, null);
}

// The tile's last achievement and its date, which the "latest unlock" sort reads.
function paintLatestUnlock(gameEl, game) {
  const latest = latestUnlockOf(game);
  const seconds = latest ? Number(latest.UnlockTime) : 0;
  const name = latest ? latest.displayName || localeText('unlocked') : localeText('noneUnlocked');
  $(gameEl).attr('data-time', seconds).data('time', seconds);
  const cell = $(gameEl).find('.library-recent-unlock').toggleClass('is-empty', !latest);
  cell.children(':not(i):not(.library-recent-name)').remove();
  cell.children('.library-recent-name').attr('title', name).children('.library-scroll-content').text(name);
  cell.append(libraryRelativeTime(seconds));
}

function updateGameBox(appid, newProgress) {
  const gameEl = gameElements.get(`${appid}`);
  if (!gameEl) return;
  const progressBar = gameEl.querySelector('.progressBar');
  const meter = progressBar.querySelector('.meter');
  const value = progressBar.querySelector('.progress-value');
  meter.style.width = `${newProgress}%`;
  progressBar.dataset.percent = newProgress;
  if (value) {
    value.textContent = formatPercentValue(newProgress);
    value.title = value.textContent;
  }
}

// An account-only game gains or loses Play with its configured executable: the tile follows at once.
function syncTilePlayButton(appid) {
  const gameEl = gameElements.get(`${appid}`);
  const game = gameList.find((g) => String(g.appid) === String(appid));
  if (!gameEl || !game) return;
  const header = gameEl.querySelector('.header');
  const button = gameEl.querySelector('.play-button');
  const wanted = isLaunchable(game);
  if (!wanted && button) button.remove();
  if (!wanted || button || !header) return;
  const title = gameEl.querySelector('.info .title')?.getAttribute('title') || gameDisplayTitle(game);
  const play = document.createElement('button');
  play.type = 'button';
  play.className = 'play-button';
  play.setAttribute('aria-label', `${title} - ${t('launch-game', 'Launch game', 'Lancer le jeu')}`);
  play.innerHTML = '<i class="fas fa-play" aria-hidden="true"></i>';
  header.prepend(play);
}

/*
  Smart Find without its review step: an empty library has nothing to review. A folder already listed
  keeps its entry, so one the user switched off stays off. Returns how many folders were added.
*/
async function addDetectedGameFolders() {
  const key = (dir) => path.normalize(String(dir || '')).toLowerCase();
  const merge = (existing, found) => {
    const seen = new Set(existing.map((entry) => key(typeof entry === 'string' ? entry : entry.path)));
    const additions = found.filter((entry) => entry.path && !seen.has(key(entry.path)) && seen.add(key(entry.path)));
    return { all: [...existing, ...additions], added: additions.length };
  };
  const [saveDirs, libraries, discovered] = await Promise.all([
    userDir.getEntries(),
    libraryDirs.getEntries(),
    scanHost.findSmartFolders(),
  ]);
  const checkedSaves = discovered.saveEntries.filter(({ accepted }) => accepted).map(({ entry }) => entry);
  const savesMerge = merge(saveDirs, checkedSaves);
  const librariesMerge = merge(libraries, discovered.libraryEntries);
  if (savesMerge.added > 0) await userDir.save(savesMerge.all);
  if (librariesMerge.added > 0) await libraryDirs.save(librariesMerge.all);
  debug.log(`empty-state detection: ${savesMerge.added} save folder(s), ${librariesMerge.added} game library folder(s) added`);
  return savesMerge.added + librariesMerge.added;
}

// The evidence exeDetect weighs for one game: the emulator dlls, what the store declares, and the
// exes other games already own.
function exeDetectOptions(game, taken) {
  const emu = goldberg.detectEmulator(game.gameDir);
  return { dllPaths: emu.dll, taken, ...exeHints.exeHintsFor(game) };
}

function autodetectGameExe(game, taken) {
  if (!game || !game.gameDir) return null;
  try {
    // Require strong evidence; otherwise let the user choose the executable.
    const exeInfo = exeDetect.detectConfident(game.gameDir, game.name || '', exeDetectOptions(game, taken));
    if (exeInfo?.full && fs.existsSync(exeInfo.full)) return exeInfo.full;
  } catch (err) {
    debug.log(err);
  }
  return null;
}

/*
  "Find all" for executables (Settings > Folders, and once after the first-run guide's search):
  every game with a folder goes through the same rules as each scan (exeList.reconcile), then the
  games with no folder are looked for across the drives by the exe names Steam declares, names
  only. Answers { found, missing, truncated } over the games that had no working exe.
*/
async function findAllGameExecutables(onStep = () => {}) {
  const hasWorkingExe = (entries, game) => {
    const entry = entries.find((e) => String(e.appid) === String(game.appid));
    return !!(entry && entry.exe && fs.existsSync(entry.exe));
  };
  const before = await exeList.list();
  const pending = gameList.filter((game) => game && !hasWorkingExe(before, game));
  onStep(2);
  await scanHost.reconcileExeList(gameList);
  const afterReconcile = await exeList.list();
  const taken = new Set(afterReconcile.filter((e) => e.exe).map((e) => e.exe));
  const folderless = pending.filter((game) => !hasWorkingExe(afterReconcile, game) && !(game.gameDir && fs.existsSync(game.gameDir)));
  const blockedRoots = [...((await libraryDirs.get()) || []), ...((await userDir.get()) || []).map((entry) => entry && entry.path)];
  onStep(3);
  const { assigned, truncated } = await exeDiskSearch.findForFolderlessGames(folderless, {
    hintsFor: (game) => exeHints.exeHintsFor(game).hints,
    isGeneric: exeDetect.isGenericExeName,
    confirm: async (game, exePath) => {
      const gameDir = exeDetect.gameDirForExe(exePath, { blockedRoots });
      if (!gameDir) return '';
      // The check below is synchronous: let the window paint and take input between two of them.
      await new Promise((resolve) => setTimeout(resolve, 0));
      // A small budget: a stray match in a huge folder must not hold the window for long.
      const budget = { maxDirectories: 2000, timeLimitMs: 2000 };
      const sure = exeDetect.detectConfident(gameDir, game.name || '', { ...exeDetectOptions({ ...game, gameDir }, taken), ...budget });
      return sure && sure.full.toLowerCase() === exePath.toLowerCase() ? gameDir : '';
    },
  });
  for (const { game, exe, gameDir } of assigned) {
    const recorded = await exeList.fillIfUnchanged({ appid: String(game.appid), exe });
    if (recorded !== exe) continue;
    game.exe = exe;
    game.exeConfident = true;
    game.gameDir = gameDir;
  }
  const after = await exeList.list();
  const found = pending.filter((game) => hasWorkingExe(after, game)).length;
  // Only an installed game can still be missing one: a folderless game not found may not be on this PC at all.
  const missing = pending.filter((game) => !hasWorkingExe(after, game) && game.gameDir && fs.existsSync(game.gameDir)).length;
  debug.log(`[exe] find all: ${found} found, ${missing} to choose${truncated ? ', drive search cut short' : ''}`);
  return { found, missing, truncated };
}

const MAX_EXE_CHOICES = 5;

/*
  When no executable is sure, the likely ones are offered before the file dialog, as Windows command
  links (name, then where it sits in the game folder). Answers the chosen path, 'browse' for the file
  dialog, or '' when the user cancelled.
*/
async function chooseAmongExeCandidates(game, taken) {
  if (!game || !game.gameDir || !fs.existsSync(game.gameDir)) return 'browse';
  let ranked;
  try {
    ranked = exeDetect.rank(game.gameDir, game.name || '', exeDetectOptions(game, taken));
  } catch (err) {
    debug.log(err);
    return 'browse';
  }
  const choices = ranked.candidates.slice(0, MAX_EXE_CHOICES);
  if (choices.length === 0) return 'browse';
  const buttons = [
    // Two lines make a Windows command link; elsewhere the dialog keeps one line per button.
    ...choices.map((choice) => {
      const where = path.relative(game.gameDir, choice.full);
      return process.platform === 'win32' ? `${choice.name}\n${where}` : where;
    }),
    t('exe-choice-browse', 'Browse…', 'Parcourir…'),
    t('cancel', 'Cancel', 'Annuler'),
  ];
  const cancelId = buttons.length - 1;
  const { response } = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
    type: 'question',
    title: t('choose-the-game-executable', 'Choose the game executable', "Choisir l'exécutable du jeu"),
    message: t('exe-choice-message', 'Which file starts {game}?', 'Quel fichier lance {game} ?', { game: game.name || '' }),
    detail: ranked.truncated
      ? t('exe-choice-truncated', 'The game folder is too large to be searched completely, so this list may be missing the right file.', 'Le dossier du jeu est trop grand pour être fouillé en entier : le bon fichier peut manquer à cette liste.')
      : '',
    buttons,
    defaultId: 0,
    cancelId,
    noLink: false,
  });
  if (response === cancelId) return '';
  if (response === choices.length) return 'browse';
  return choices[response].full;
}

/*
  The install folder a configured executable proves, or '' when nothing can be proved safely. The
  user's own library and save roots are passed in as folders that are never one game: a game sitting
  loose in a library root leaves the folder unknown, exactly as it was before, rather than pointing
  the folder repairs - and "Delete game folder" - at somebody's whole collection. Unreadable roots
  answer '' for the same reason: without them a library cannot be told from a game folder.
*/
async function resolveGameDirFromExe(exePath, { saveRootsBlock = true } = {}) {
  if (!exePath || !fs.existsSync(exePath)) return '';
  let blockedRoots = [];
  try {
    const [library, saves] = await Promise.all([libraryDirs.get(), userDir.get()]);
    blockedRoots = [...(library || []), ...(saveRootsBlock ? saves || [] : []).map((entry) => entry && entry.path)];
  } catch (err) {
    debug.log(`[health] the configured roots could not be read, leaving the install folder unknown => ${formatErr(err)}`);
    return '';
  }
  const derived = exeDetect.gameDirForExe(exePath, { blockedRoots });
  return derived && fs.existsSync(derived) ? derived : '';
}

// The folder the emulator fix writes into, by the same rule Game Health reports on: the user's
// configured executable wins when it sits in a nested or sibling folder of the scanned one.
async function installDirForConfiguredExe(appid, gameDir) {
  let cfg = null;
  try {
    cfg = await exeList.get(appid);
  } catch (err) {
    debug.log(`[emu-fix] exeList lookup failed for ${appid} => ${formatErr(err)}`);
    return gameDir;
  }
  if (!cfg || !cfg.exe || !fs.existsSync(cfg.exe)) return gameDir;
  const derived = await resolveGameDirFromExe(cfg.exe);
  return exeDetect.installDirForConfiguredExe({ gameDir, gameDirExists: !!gameDir && fs.existsSync(gameDir), derived }) || gameDir;
}

// The folder a repair works in: the one the scan found, by that same rule; null when it is unknown.
async function knownInstallDir(appid, game) {
  return game?.gameDir && fs.existsSync(game.gameDir) ? installDirForConfiguredExe(appid, game.gameDir) : null;
}

// The same, else the folder the user picks; null when they do not.
async function gameInstallDir(appid, game, prompt) {
  const known = await knownInstallDir(appid, game);
  if (known) return known;
  const picked = await remote.dialog.showOpenDialog(remote.getCurrentWindow(), { ...prompt, properties: ['openDirectory', 'dontAddToRecent'] });
  return picked.canceled ? null : picked.filePaths?.[0] || null;
}

/*
  Ask for this game's executable and record it. Shared by the Executable tab's Edit button and by
  Game Health's "Locate the game": the choice is persisted on the spot (like Unlink already does)
  rather than waiting for Save, because the health report is re-run against it immediately.
  Returns the chosen path, or '' when the dialog was dismissed.
*/
async function pickGameExecutable(appid) {
  const cfg = (await exeList.get(appid)) || { appid: String(appid), exe: '', args: '' };
  // Start where the game lives when the recorded exe is gone (moved or renamed folder).
  const known = gameList.find((g) => g.appid == appid);
  const startDir = known && known.gameDir && fs.existsSync(known.gameDir) ? known.gameDir : undefined;
  const hasWorkingExe = !!cfg.exe && fs.existsSync(cfg.exe);
  // A game with a working executable is being changed on purpose: straight to the file dialog.
  // An account-only game's folder holds a ROM, not its program: no candidates from there.
  const accountOnly = !!known && !isPcSource(known);
  let filePath = hasWorkingExe || accountOnly ? 'browse' : await chooseAmongExeCandidates(known, await takenExePaths(appid));
  if (filePath === 'browse') {
    const dialog = await remote.dialog.showOpenDialog(remote.getCurrentWindow(), {
      title: t('choose-the-game-executable', 'Choose the game executable', "Choisir l'exécutable du jeu"),
      buttonLabel: t('select', 'Select', 'Sélectionner'),
      defaultPath: hasWorkingExe ? cfg.exe : startDir,
      filters: [{ name: t('dialog-filter-executables', 'Executables', 'Exécutables'), extensions: ['exe', 'bat', 'cmd'] }],
      properties: ['openFile', 'showHiddenFiles', 'dontAddToRecent'],
    });
    filePath = (dialog.filePaths || []).find((entry) => entry && entry.length > 0) || '';
  }
  if (!filePath) return '';

  cfg.exe = filePath;
  cfg.picked = true;
  await exeList.add(cfg);
  $('#game-config').find('.constant').text(filePath).attr('title', filePath);

  // exeList is the persisted truth, gameList is what the rest of the session reads. An executable
  // also settles where the game lives, which is what unlocks the folder-based checks and repairs.
  const game = gameList.find((g) => g.appid == appid);
  if (game) {
    game.exe = filePath;
    game.exeConfident = true;
    if (!game.gameDir || !fs.existsSync(game.gameDir)) {
      const derived = await resolveGameDirFromExe(filePath);
      if (derived) game.gameDir = derived;
    }
  }
  syncTilePlayButton(appid);
  return filePath;
}

// Build the set of exe paths already claimed by appids other than `appid`, for anti-collision.
async function takenExePaths(appid) {
  try {
    const all = await exeList.list();
    return new Set(all.filter((e) => String(e.appid) !== String(appid) && e.exe).map((e) => e.exe));
  } catch {
    return new Set();
  }
}

// A choice made in a game's right-click menu, kept in a small file of its own. False, and said, when it was not saved.
function saveGameChoice(label, save) {
  try {
    save();
    return true;
  } catch (err) {
    debug.error(`[game-menu] ${label} not saved => ${err}`);
    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'error',
      title: label,
      message: t('nothing-changed-files-locked', 'Nothing was changed: these files could not be written. Close the game if it is running, then try again.', 'Rien n’a été modifié : ces fichiers n’ont pas pu être écrits. Ferme le jeu s’il est lancé, puis réessaie.'),
      detail: `${err}`,
      noLink: true,
    });
    return false;
  }
}

let gameConfigFocusReturn = null;

// Game Health's title band, painted like the other game dialogs' (ui/artworkPicker.js): the game's
// hero art behind its own icon, the tile's cover only while nothing better arrives. The panel is
// reused from game to game, so a late answer checks the panel still shows the game it was asked for.
function paintGameConfigBand(game, appid, tileCover) {
  const panel = document.getElementById('game-config');
  const icon = document.getElementById('game-config-icon');
  panel.dataset.bandFor = String(appid);
  panel.style.setProperty('--gc-cover', tileCover || 'none');
  icon.classList.remove('has-icon');
  icon.style.removeProperty('--band-icon');
  if (!game) return;
  const stillShown = () => panel.dataset.bandFor === String(appid);
  bandHeroArt(game, appid)
    .then((hero) => {
      if (hero && stillShown()) panel.style.setProperty('--gc-cover', cssUrl(imageDisplayUrl(hero)));
    })
    .catch((err) => debug.warn(`[game-config] band artwork failed => ${err}`));
  resolveGameIcon(game)
    .then(async (url) => {
      if (!url || !(await imagePreviewReady(url)) || !stillShown()) return;
      icon.style.setProperty('--band-icon', cssUrl(url));
      icon.classList.add('has-icon');
    })
    .catch((err) => debug.warn(`[game-config] band icon failed => ${err}`));
}

var app = {
  args: getArgs(remote.process.argv),
  config: settings.load(),
  errorExit: function (err, message) {
    const text = message || t('unexpected-error-message', 'An unexpected error has occurred', 'Une erreur inattendue est survenue');
    remote.dialog.showMessageBoxSync({ type: 'error', title: t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'), message: `${text}`, detail: `${err}` });
    remote.app.quit();
  },
  onStart: function (options = {}) {
    let self = this;
    const activeScanScope = scanScope.normalizeScanScope(options && options.scanScope);
    const scanStartedAt = performance.now();
    let firstFreshTileAt = null;
    /*
      Any full rescan of a window already showing its library (F5, Settings, an account import, the
      refresh pass's library step): the page is left as it is, with its tiles, selection, scroll and
      open game page, and the scan runs behind it and is merged in (#269, util/libraryRevalidate.js).
    */
    const backgroundRefresh = libraryRevalidate.keepsShownLibrary({
      fastStart: !self.hasCompletedFirstScan,
      scoped: !!activeScanScope,
      preserveOnFailure: options && options.preserveExistingOnFailure === true,
      shown: [...gameElements.values()].filter((element) => element.isConnected).length,
    });
    // F5 and Settings may follow a language change; the refresh pass never does.
    const reloadsLocale = !(backgroundRefresh && options && options.refreshPass === true);

    // Coalesce overlapping scans so streaming tiles are not duplicated.
    if (self.listLoadInFlight) {
      self.listRescanPending = true;
      // "Recheck achievement lists" must survive coalescing: carry the force into the follow-up pass.
      if (options && options.forceAchievementRecheck === true) self.listRescanForceRecheck = true;
      // A full refresh takes precedence over queued selective retries.
      if (!activeScanScope) self.listRescanScope = null;
      else if (self.listRescanScope !== null) self.listRescanScope = activeScanScope;
      return self.listLoadPromise || Promise.resolve();
    }
    self.listLoadInFlight = true;
    clearTimeout(self.listLoadGuardTimer);
    // Safety net: a makeList that rejects outright must never wedge the guard permanently.
    self.listLoadGuardTimer = setTimeout(() => {
      self.listLoadInFlight = false;
    }, 5 * 60 * 1000);

    // The main process may have promoted legacy cache-backed cover overrides while clearing caches.
    // Refresh this snapshot before rebuilding tiles so the renderer uses the new durable paths.
    reloadCoverOverrides();
    reloadPlatformOverrides();

    debug.log(`${remote.app.name} loading...`);
    if (!backgroundRefresh) {
      libraryCoverBatches += 1;
      libraryCoverBatch = createCoverTally({
        title: libraryCoverBatches === 1 ? openingTitle(windowOpeningId) : 'scan',
        now: () => performance.now(),
        log: (line) => debug.log(line),
        onDone: () => windowTimeline.mark('covers ready'),
      });
    }
    const coverBatch = libraryCoverBatch;

    // Arm background detection so newly-installed games are picked up (and registered with the
    // watchdog for playtime tracking) without the user having to manually refresh.
    scheduleNewGameScan();

    if (!backgroundRefresh) $('title-bar')[0].inSettings = true;

    let loadingElem = {
      elem: $('#main-footer .loading'),
      progress: $('#main-footer .loading .progressBar'),
      meter: $('#main-footer .loading .progressBar > .meter'),
    };
    // The bar prints its own percentage once there is one; while it sweeps it says what it is doing
    // instead. Set again after the locale loads, since the first call can land before it is there.
    const setLoadingLabel = () => loadingElem.progress.attr('data-label', t('scanning', 'Scanning…', 'Analyse…'));

    if (reloadsLocale) {
      l10n
        .load(self.config.achievement.lang)
        .then((locale) => {
          moment.locale(locale);
          setLoadingLabel();
          // The loader writes the header labels from the locale, "Perfect Games" included, which the
          // trophy row swaps for a plain game count: put the live labels back over it.
          refreshProfileStats();
        })
        .catch((err) => {
          debug.log(err);
          app.errorExit(err, t('lang-load-failed', 'The interface language could not be loaded.', 'La langue de l’interface n’a pas pu être chargée.'));
        });
    }

    applyProfileLook();

    // Reuse the loading footer during refreshes.
    $('#main-footer').removeClass('done');
    // Marked indeterminate: discovery and the Steam ownership call both run before makeList's first
    // percentage, so the bar used to sit frozen on the previous scan's 100% (or a cold start's 0%).
    loadingElem.progress.attr('data-percent', 0).addClass('indeterminate');
    loadingElem.meter.css('--progress', '');
    setLoadingLabel();
    // Not shown yet. A launch that reuses the stored library finishes in a few hundred milliseconds,
    // and a progress bar that appears and disappears inside that window is noise, not feedback. The
    // footer goes up when there is either nothing to look at or a real scan to wait for.
    const showLoadingIndicator = () => {
      loadingElem.elem.show();
      // Show activity across the whole window while scanning.
      setLibraryBusyCursor(true);
    };

    if (!backgroundRefresh) {
      // The list is about to be rebuilt: its counters read 0 until it is back, so they wait for it.
      $('#home').addClass('library-pending');
      renderProfileStats(calculateLibraryStats([]));

      // Keep the profile summary in sync with the streamed list and active installed-only filter.
      sortOptions(); // reflect persisted sort state on the sort-box during load (real sort runs once at the end)
      $('#user-info').fadeTo('fast', 1).css('pointer-events', 'initial').prop('inert', false);
      $('#sort-box').fadeTo('fast', 1).css('pointer-events', 'initial').prop('inert', false);
      $('#search-bar').fadeTo('fast', 1).css('pointer-events', 'initial').prop('inert', false);
      $('title-bar')[0].inSettings = false;
    }
    // A scoped refresh replaces only entries under the selected roots.
    const preserveExistingOnFailure = options && options.preserveExistingOnFailure === true;
    const previousGames = activeScanScope || preserveExistingOnFailure ? gameList.slice() : [];
    // First scan of the session: serve cached data immediately (no cover/description re-fetch per
    // game) so the library appears fast; details refresh themselves when opened.
    const fastStart = !self.hasCompletedFirstScan;
    // A scan started on its own (a new install, an account import) serves cached data too, expired
    // network caches included; F5, Settings and the refresh pass renew them (util/cacheFreshness.js).
    const cacheFirst = fastStart || (options && options.cacheFirst === true);
    // Settings > Advanced > "Check now" bypasses the 3-day achievement-recheck cooldown for this scan.
    const forceAchievementRecheck = options && options.forceAchievementRecheck === true;
    const scanConfig = activeScanScope
      ? { ...self.config, scanScope: activeScanScope, fastStart: cacheFirst, forceAchievementRecheck }
      : { ...self.config, fastStart: cacheFirst, forceAchievementRecheck };
    const snapshotReadStartedAt = performance.now();
    const knownEntry =
      fastStart && !activeScanScope ? librarySnapshot.readEntry(getUserDataPath(), scanConfig, { isRemoved: storedGameRemoved() }) : null;
    const knownGames = knownEntry ? knownEntry.games : [];
    const snapshotReadMs = performance.now() - snapshotReadStartedAt;
    windowTimeline.mark('library read');
    // Read the manual-unlock sidecar once for this scan. Applying it in the streamed callback makes
    // tile percentages and profile counters survive an app restart without doing sync I/O per game.
    const manualUnlockMap = (() => {
      const file = manualUnlock.sidecarFile();
      return file ? manualUnlock.readMap(file) : {};
    })();
    // Tiles the grid actually showed, not gameList.length: installed-only can hide most of a
    // 200-game list. Placeholders promise what's coming, so count them the way the grid is filtered.
    const previousVisibleCount = $('#game-list ul > li').filter(function () {
      return $(this).css('display') !== 'none';
    }).length;
    if (!backgroundRefresh) gameList = [];
    const gameListIndex = new Map(backgroundRefresh ? gameList.map((game, index) => [String(game && game.appid), index]) : []);
    const freshRenderedAppids = new Set();
    // What each tile on screen was built from, so a rescan can leave an unchanged one alone.
    const tileSignatures = libraryTileSignatures;
    if (!backgroundRefresh) {
      tileSignatures.clear();
      // Reset the list and handlers so onStart() stays idempotent.
      $('#game-list ul').empty();
      $('#game-list .isEmpty').removeClass('is-filtered').hide();
      selectedGames = new Set();
      selectionAnchor = null;
      paintSelectionBar();
      clearSkeletonTiles();
      gameElements.clear();
      libraryArtwork.disconnect();
      libraryArtwork = createViewportWork();
      applyLibraryLayout(self.config.achievement.libraryLayout, self.config.achievement.thumbnailPortrait === true);
      applyLibraryChrome(self.config.achievement);
      $('#library-layout-select')
        .off('change.awLibraryLayout')
        .on('change.awLibraryLayout', function () {
          applyLibraryView($(this).val());
          settings.save(self.config).catch((err) => debug.log(`library layout save failed: ${err}`));
        });
      // Remove only handlers owned by this scan.
      $('#game-list').off('.awLibrary');
      $('#game-config').off('click', '.edit').off('click', '.unlink');
      $('#btn-game-config-save').off('click');
      $('#btn-game-config-cancel, #game-config .overlay').off('click');
    }
    const renderGame = (game, { fresh = true, deferStats = false } = {}) => {
          dressWithTranslation(game);
          manualUnlock.applyToGame(game, manualUnlockMap, game.appid, game.source);
          if (game.achievement.unlocked > 0 || self.config.achievement.hideZero == false) {
            const appidKey = String(game.appid);
            if (fresh && freshRenderedAppids.has(appidKey)) {
              debug.log(`[${game.appid}] duplicate streamed tile ignored`);
              return;
            }
            if (fresh) {
              freshRenderedAppids.add(appidKey);
              if (firstFreshTileAt === null) {
                firstFreshTileAt = performance.now();
                windowTimeline.mark('first paint');
                if (isDev)
                  debug.log(
                    `[perf] first fresh library tile in ${(firstFreshTileAt - scanStartedAt).toFixed(1)}ms (${firstFreshTileAt.toFixed(0)}ms after page start)`
                  );
              }
            }
            const existingIndex = gameListIndex.has(appidKey) ? gameListIndex.get(appidKey) : -1;
            const listIndex = existingIndex >= 0 ? existingIndex : gameList.length;
            const knownGame = existingIndex >= 0 ? gameList[existingIndex] : null;
            if (fresh && game.provisional && knownGame && !knownGame.provisional) {
              Object.assign(game, librarySnapshot.mergeKnownGame(game, knownGame));
              manualUnlock.applyToGame(game, manualUnlockMap, game.appid, game.source);
            }
            const stopBuild = perfTrace.start('tile:build');
            game.displayName = gameDisplayTitle(game);
            const tileTitle = gameTitleOf(game);
            const tileSortTitle = gameTitle.sortTitle(game);
            const hasAchievements = Number(game.achievement.total) > 0;
            const { percent: progress, summary: countSummary } = tileProgressOf(game);
            const progressLabel = !hasAchievements
              ? t('achievements-not-available', 'No achievements', 'Pas de succès')
              : formatPercentValue(progress);

            const latestUnlock = latestUnlockOf(game);
            const timeMostRecent = latestUnlock ? Number(latestUnlock.UnlockTime) : 0;

            // One registry read supplies both the activity row and the "recently played" sort.
            const stopPlaytimeRead = perfTrace.start('tile:playtime');
            const playtime = PlaytimeTracking.ofGame(game);
            stopPlaytimeRead();
            rememberLaunched(game.appid, playtime);
            const lastPlayed = Number(playtime.lastplayed) || 0;
            const totalPlaytime = Number(playtime.playtime) || 0;

            // Read the live value because a scan can still be streaming while the toolbar view is
            // changed; newly arriving tiles must use the same orientation as those already shown.
            const portrait = libraryLayout.isPortrait(self.config.achievement.libraryLayout);
            const sourceIcon = sourcePresentationFor(game);
            const recentUnlockText = !hasAchievements
              ? progressLabel
              : latestUnlock
                ? latestUnlock.displayName || localeText('unlocked')
                : localeText('noneUnlocked');
            const recentUnlockTime = libraryRelativeTime(timeMostRecent);
            const lastPlayedTime = libraryRelativeTime(lastPlayed);
            const playtimeText = libraryPlaytime(totalPlaytime);
            const neverPlayedText = localeText('neverPlayed');
            const achievementSummaryText = hasAchievements
              ? countSummary
              : progressLabel;
            // In trophy mode a game with its platinum wears the platinum colour on its trophy icon.
            const platinumAttr =
              hasAchievements && rarityGrading().mode === rarityTiers.MODE_TROPHY && platinumEarnedAt(game, linkedTrophyType, achievementCategoryOf, soloAsideOf(game), platinumScopeSetting()) !== null
                ? ' data-platinum="true"'
                : '';
            // Accessible names for the three icon-only controls on a tile.
            const tileEntry = tileEntryButton();
            const tileLabels = {
              play: t('launch-game', 'Launch game', 'Lancer le jeu'),
              achievements: localeText('achievements'),
              health: t('game-health-title', 'Game health', 'État du jeu'),
              achievementDate: localeText('latestAchievementEarned'),
              lastPlayed: localeText('sort.tooltip.played'),
              playtime: localeText('settings.notification.test.playtime'),
            };
            let template = `
            <li>
                <div class="game-box" data-index="${listIndex}" data-appid="${game.appid}" data-progress="${hasAchievements ? progress : -1}"${isPerfectTile(game) ? ' data-perfect' : ''}${isBeatenTile(game) ? ' data-beaten' : ''} data-installed="${
              game.installed ? 1 : 0
            }" data-ownership="${escapeHtml(game.ownership || '')}" data-time="${
              timeMostRecent > 0 ? timeMostRecent : 0
            }" data-lastplayed="${lastPlayed}" ${
              game.system ? `data-system="${game.system}"` : ''
            }>
                  <div class="loading-overlay"><div class="content"><i class="fas fa-spinner fa-spin"></i></div></div>
                  <div class="header" id="game-header-${game.appid}">
                  ${
                    isLaunchable(game)
                      ? `<button type="button" class="play-button" aria-label="${escapeHtml(`${tileTitle} - ${tileLabels.play}`)}"><i class="fas fa-play" aria-hidden="true"></i></button>`
                      : ''
                  }
                  </div>

                  <button type="button" class="achievement-button" data-game-title="${escapeHtml(tileTitle)}" title="${escapeHtml(tileEntry.label)}" aria-label="${escapeHtml(`${tileTitle} - ${tileEntry.label}`)}">
                    <i class="${tileEntry.icon}" aria-hidden="true"></i>
                  </button>

                  <button type="button" class="config-button" title="${escapeHtml(tileLabels.health)}" aria-label="${escapeHtml(`${tileTitle} - ${tileLabels.health}`)}">
                    <i class="fas fa-tools" aria-hidden="true"></i>
                  </button>

                  <div class="info">
                    <div class="info-head">
                      <div class="title library-scroll-text" title="${escapeHtml(tileTitle)}"${
                        tileTitle !== game.name && game.name ? ` data-original-title="${escapeHtml(game.name)}"` : ''
                      }${tileSortTitle ? ` data-sort-title="${escapeHtml(tileSortTitle)}"` : ''}><span class="library-scroll-content">${escapeHtml(tileTitle)}</span></div>
                      <div class="game-meta">
                        ${tileMarksHtml(game)}
                        ${
                          sourceIcon.img
                            ? `<img class="source-icon" src="${escapeHtml(sourceIcon.img)}" data-kind="${escapeHtml(sourceIcon.kind)}" title="${escapeHtml(
                                sourceIcon.label
                              )}" alt="${escapeHtml(sourceIcon.label)}" aria-label="${escapeHtml(sourceIcon.label)}">`
                            : ''
                        }
                      </div>
                    </div>
                    <div class="progressBar${!hasAchievements ? ' unavailable' : ''}${game.achievement.none ? ' is-none' : ''}" data-percent="${progress}"${
                      game.achievement.none ? ' aria-hidden="true"' : ''
                    }><span class="meter" style="width:${progress}%"></span><span class="progress-value library-scroll-text" title="${escapeHtml(
                      progressLabel
                    )}"><span class="library-scroll-content">${escapeHtml(
                      progressLabel
                    )}</span></span></div>
                    <div class="library-details${hasAchievements ? '' : ' no-achievements'}">
                      <span class="library-achievement-summary" data-label="${escapeHtml(tileLabels.achievements)}" title="${escapeHtml(tileLabels.achievements)}"${platinumAttr}><i class="fas fa-trophy" aria-hidden="true"></i><span class="library-scroll-text" title="${escapeHtml(
                        achievementSummaryText
                      )}"><span class="library-scroll-content">${escapeHtml(achievementSummaryText)}</span></span></span>
                      <span class="library-recent-unlock${latestUnlock ? '' : ' is-empty'}" data-label="${escapeHtml(tileLabels.achievementDate)}" title="${escapeHtml(tileLabels.achievementDate)}"><i class="fas fa-medal" aria-hidden="true"></i><span class="library-recent-name library-scroll-text" title="${escapeHtml(
                        recentUnlockText
                      )}"><span class="library-scroll-content">${escapeHtml(
                        recentUnlockText
                      )}</span></span>${recentUnlockTime}</span>
                      <span class="library-last-played${lastPlayedTime ? '' : ' is-empty'}" data-label="${escapeHtml(tileLabels.lastPlayed)}" title="${escapeHtml(tileLabels.lastPlayed)}"><i class="fas fa-gamepad" aria-hidden="true"></i>${
                        lastPlayedTime ||
                        `<span class="library-scroll-text" title="${escapeHtml(neverPlayedText)}"><span class="library-scroll-content">${escapeHtml(
                          neverPlayedText
                        )}</span></span>`
                      }</span>
                      <span class="library-playtime${playtimeText ? '' : ' is-empty'}" data-label="${escapeHtml(tileLabels.playtime)}" title="${escapeHtml(tileLabels.playtime)}"><i class="fas fa-hourglass-half" aria-hidden="true"></i><span class="library-scroll-text" title="${escapeHtml(
                        playtimeText || '—'
                      )}"><span class="library-scroll-content">${
                        playtimeText ? escapeHtml(playtimeText) : '—'
                      }</span></span></span>
                    </div>
                  </div>
                </div>
            </li>
            `;

            stopBuild();
            const existingElement = gameElements.get(appidKey);
            // A rescan mostly hands back the game already on screen. Rebuilding that tile changed
            // nothing visible but re-requested its cover, so an identical one keeps its element.
            const artworkKey = JSON.stringify([game.img || null, game.steamappid || '', game.source || '', portrait]);
            const signature = template + artworkKey;
            const previousSignature = tileSignatures.get(appidKey);
            if (existingElement && existingElement.isConnected && existingIndex >= 0 && previousSignature === signature) {
              gameList[existingIndex] = game;
              return;
            }
            tileSignatures.set(appidKey, signature);
            const stopParse = perfTrace.start('tile:parse');
            const item = $(template);
            stopParse();
            const stopInsert = perfTrace.start('tile:insert');
            if (existingElement && existingElement.closest('li')) {
              // Only the text changed (a tile painted before the locale loaded): keep the cover shown.
              if (previousSignature && previousSignature.endsWith(artworkKey)) carryPaintedCover(existingElement.querySelector('.header'), item.find('.header')[0]);
              replaceTile(existingElement, item);
            } else replaceSkeletonWith(item);
            stopInsert();
            const headerEl = item.find('.header').first();
            if (existingIndex >= 0) {
              gameList[existingIndex] = game;
            } else {
              gameListIndex.set(appidKey, gameList.length);
              gameList.push(game);
            }
            gameElements.set(appidKey, item.find('.game-box')[0]);
            window.awLibrarySearch?.applyToTile(item[0]);
            window.awCollections?.applyToTile(item[0], game);
            if (!deferStats) {
              const now = performance.now();
              if (now >= nextProfileStatsAt) {
                refreshProfileStats();
                nextProfileStatsAt = now + Math.max(PROFILE_STATS_MIN_INTERVAL_MS, (performance.now() - now) * PROFILE_STATS_COST_RATIO);
              }
            }

            scheduleLibraryCover(game, headerEl, portrait);
          }
        };

    if (knownGames.length > 0) {
      perfTrace.reset('tile:');
      for (const game of knownGames) renderGame(game, { fresh: false, deferStats: true });
      refreshProfileStats();
      const knownPainted = gameElements.size;
      if (knownPainted > 0) {
        markLibraryDelivered();
        updateInstalledEmptyState();
        sort($('#game-list ul'), sortOptions());
        windowTimeline.mark('first paint');
        if (isDev)
          debug.log(
            `[perf] painted ${knownPainted} known library game(s) in ${(performance.now() - scanStartedAt).toFixed(1)}ms ` +
              `(snapshot read ${snapshotReadMs.toFixed(1)}ms, ${performance.now().toFixed(0)}ms after page start) ` +
              `[${perfTrace.summary({ prefix: 'tile:' })}]`
          );
      }
    }

    // Nothing known to show: placeholders stand in until the first fresh tile arrives.
    if (gameElements.size === 0) {
      showLoadingIndicator();
      addSkeletonTiles(
        previousVisibleCount > 0
          ? Math.min(MAX_SKELETON_TILES, previousVisibleCount + EXTRA_SKELETON_TILES)
          : DEFAULT_SKELETON_TILES
      );
    }

    // Whether the stored library is served as-is. Decided one frame later, never in front of the
    // first paint; the check stats every folder and unlock file the last scan read, in the scan host.
    let reuseLibrary = false;
    // A stored library that may not be reused is still shown and usable at once; the scan then runs
    // in the background and its result is merged into the tiles on screen (#269).
    const revalidateKnown = libraryRevalidate.revalidates({ fastStart, scoped: !!activeScanScope, shown: gameElements.size });
    let revalidating = backgroundRefresh;
    // What the scan host reports beside the list: the fingerprint and discovery stored with it.
    let scanResult = null;

    // Releases the re-entry guard; a refresh asked for meanwhile runs now, and its promise is returned.
    const releaseScanGuard = () => {
      clearTimeout(self.listLoadGuardTimer);
      self.listLoadInFlight = false;
      if (!self.listRescanPending) return null;
      self.listRescanPending = false;
      const nextScope = self.listRescanScope;
      const forceRecheck = self.listRescanForceRecheck === true;
      self.listRescanScope = undefined;
      self.listRescanForceRecheck = false;
      return self.onStart(nextScope ? { scanScope: nextScope, forceAchievementRecheck: forceRecheck } : { forceAchievementRecheck: forceRecheck });
    };

    // What a finished list hands to the rest of the app: tile dots, titles, the Watchdog's game index
    // and the executable list. Run for the list shown first, then again for a background scan's.
    const settleLibrary = (list) => {
      clearSkeletonTiles();
      markLibraryDelivered();
      updateInstalledEmptyState();
      sort($('#game-list ul'), sortOptions());
      window.awCollections?.settle();
      refreshHealthDots();
      refreshLocalizedTitles(list).catch((err) => debug.log(`[titles] ${err.message || err}`));

      // Clear duplicate executable assignments before playtime tracking.
      try {
        const cleared = gameIndex.reconcile(gameList);
        if (cleared > 0) debug.log(`[gameIndex] reconcile cleared ${cleared} duplicate binary assignment${cleared === 1 ? '' : 's'}`);
      } catch (err) {
        debug.log(err);
      }
      // The scan just (re)seeded cfg/gameIndex.json; let the Watchdog reload it so freshly added
      // non-Steam games are tracked without waiting for a Watchdog restart.
      ipcRenderer.invoke('watchdog-reload-playtime-index').catch((err) => debug.log(err));

      scanHost
        .reconcileExeList(gameList)
        .then(async (n) => {
          if (n > 0) debug.log(`[exeList] reconcile fixed ${n} entr${n === 1 ? 'y' : 'ies'}`);
          if (window.awFindExecutablesAfterScan) {
            window.awFindExecutablesAfterScan = false;
            findAllGameExecutables().catch((err) => debug.log(err));
          }
          // exeList signal for "installed only": a configured launch exe on disk counts as installed even
          // if discovery found no folder. Known non-game executables (R.exe from SPSS) never do.
          try {
            const withExe = installState.appidsWithLaunchExe(await exeList.list(), {
              exists: fs.existsSync,
              isNonGameExe: (exe) => exeDetect.isKnownNonGameExe(path.basename(exe)),
            });
            const upgraded = gameList.filter((game) => !game.installed && withExe.has(String(game.appid)));
            for (const game of upgraded) game.installed = true;
            for (const box of document.querySelectorAll('#game-list .game-box[data-installed="0"]')) {
              if (withExe.has(String(box.dataset.appid))) box.dataset.installed = '1';
            }
            // They had no dot while not installed: draw one, then let the full report have its say.
            for (const game of upgraded) repaintStatusBadge(game);
            if (upgraded.length > 0) refreshHealthDots();
            window.applyInstalledFilter?.();
          } catch (err) {
            debug.log(err);
          }
        })
        .catch((err) => debug.log(err));
    };

    // A background refresh keeps the page and its handlers as they are: only the scan below runs.
    const listLoadPromise = backgroundRefresh
      ? Promise.resolve()
      : new Promise((resolve) => setTimeout(resolve, 0))
      .then(async () => {
        const reuseCheckStartedAt = performance.now();
        const reuseRefusal = fastStart && !activeScanScope ? await libraryReuseRefusal(knownEntry, options) : 'a refresh always rescans';
        reuseLibrary = reuseRefusal === '';
        if (reuseLibrary) {
          debug.log(
            `[library] reusing the ${knownGames.length} game(s) the last scan built - nothing they were read from changed ` +
              `(checked in ${(performance.now() - reuseCheckStartedAt).toFixed(0)}ms)`
          );
          // The background new-install poll compares against the folders a scan read. Hand it the
          // stored ones, or its very next tick falls back to walking every library folder again.
          scanHost.restoreScanFingerprint(knownEntry.fingerprint);
          return knownGames;
        }
        debug.log(`[library] full scan: ${reuseRefusal}`);
        if (knownEntry && knownEntry.fingerprint) scanHost.hintScanFolders(knownEntry.fingerprint);
        if (revalidateKnown) {
          revalidating = true;
          debug.log(`[library] showing the ${gameElements.size} stored game(s) while the scan runs in the background`);
          return knownGames;
        }
        if (gameElements.size > 0) showLoadingIndicator();
        scanResult = await scanHost.makeList(
          scanConfig,
          (percent, total) => {
            // The opening report is 0 of N: it sizes the skeletons, but the Steam ownership call
            // still runs before any game resolves. Ending the sweep on it would put the bar back on
            // a flat, empty 0% for that whole stretch, so keep sweeping until a game has landed.
            setSkeletonExpected(total);
            if (percent <= 0) return;
            loadingElem.progress.removeClass('indeterminate').attr('data-percent', percent).attr('data-percent-text', formatPercentValue(percent));
            loadingElem.meter.css('--progress', percent + '%');
          },
          (game) => renderGame(game)
        );
        return scanResult.list;
      })
      .then((list) => {
        // Scan finished - release the re-entry guard. If a refresh was requested while this run was in
        // flight, run exactly one more pass now (the just-finished list is stale) and skip finalising it.
        // A background scan still holds the guard: it is released when that scan ends.
        if (!revalidating) {
          const rescan = releaseScanGuard();
          if (rescan) return rescan;
        }
        self.hasCompletedFirstScan = true;
        // Clearing steam_cache forces a fresh schema lookup; if that happens offline, keep the last
        // complete in-memory game instead of a provisional 0-achievement card. Next recheck replaces it.
        if (preserveExistingOnFailure && previousGames.length > 0 && Array.isArray(list)) {
          const previousByAppid = new Map(previousGames.map((game) => [String(game && game.appid), game]));
          if (list.length === 0) {
            list.push(...previousGames);
            for (const game of previousGames) renderGame(game, { fresh: false });
          } else {
            for (let index = 0; index < list.length; index += 1) {
              const candidate = list[index];
              const previous = previousByAppid.get(String(candidate && candidate.appid));
              if (!previous || !candidate.provisional || previous.provisional) continue;
              list[index] = previous;
              // The provisional candidate was already streamed as a fresh tile. Use the non-fresh path
              // so the complete record replaces that tile instead of being discarded by the duplicate-stream guard.
              renderGame(previous, { fresh: false });
            }
          }
        }
        // Baseline for the background detector: the appids this scan was built from. Passing the
        // rendered list also records which discovered appids produced no tile, so a flickering
        // phantom stops re-triggering full refreshes.
        // A background scan seeds it when it ends, from what it discovered.
        if (reuseLibrary && Array.isArray(knownEntry.discoveredAppids) && knownEntry.discoveredAppids.length > 0) {
          // No discovery ran this time, so take the baseline the scan that built this library left.
          knownDiscoveredAppids = new Set(knownEntry.discoveredAppids);
          seedLauncherDatabaseBaseline();
          armFolderWatch();
        } else if (!revalidating) {
          seedNewGameScanBaseline(list);
        }
        if (activeScanScope && previousGames.length > 0 && Array.isArray(list)) {
          const freshAppids = new Set(list.map((game) => String(game && game.appid)));
          const preserved = previousGames.filter(
            (game) => game && !freshAppids.has(String(game.appid)) && !gameTouchesScanScope(game, activeScanScope)
          );
          for (const game of preserved) {
            list.push(game);
            renderGame(game);
          }
        }
        const currentAppids = new Set(list.map((game) => String(game && game.appid)));
        for (const [appid, element] of gameElements) {
          if (currentAppids.has(appid)) continue;
          element.closest('li')?.remove();
          gameElements.delete(appid);
        }
        gameList = gameList.filter((game) => currentAppids.has(String(game && game.appid)));
        gameListIndex.clear();
        gameList.forEach((game, index) => gameListIndex.set(String(game && game.appid), index));
        // Rewriting a reused library would only move its saved timestamp forward, and that timestamp
        // is what caps how long the reuse is allowed to go on: leave the file exactly as it is.
        if (!activeScanScope && !reuseLibrary && !revalidating) {
          librarySnapshot
            .writeAsync(getUserDataPath(), scanConfig, list, {
              appVersion: runningVersion(),
              fingerprint: scanResult ? scanResult.fingerprint : null,
              discoveredAppids: scanResult ? scanResult.discoveredAppids : null,
            })
            .catch((err) => debug.log(`[library-snapshot] save failed: ${err.message || err}`));
        }
        if (reuseLibrary) {
          reloadUndescribedGames(knownEntry, scanConfig, (game) => {
            // A scan started since then paints the library itself.
            if (self.listLoadInFlight) return;
            renderGame(game, { fresh: false });
            refreshProfileStats();
            sort($('#game-list ul'), sortOptions());
          });
        }
        if (isDev) debug.log(`[perf] fresh library scan finished in ${(performance.now() - scanStartedAt).toFixed(1)}ms`);
        windowTimeline.mark('library ready');
        // Covers started from here on (scrolling, a layout switch) belong to no batch.
        coverBatch.close();
        // A background scan asks for these once, for the list it ends with.
        if (!revalidating) {
          requestPsnTrophyLinks(list, { keepExpired: scanConfig.fastStart === true });
          requestTranslations(list);
          learnOwnPlatinums(list).catch((err) => debug.log(`[platinum] own platinums not read: ${err.message || err}`));
        }
        loadingElem.elem.hide();
        $('#main-footer').addClass('done');
        setLibraryBusyCursor(false);

        if (list.length == 0) {
          debug.log('No game found !');
          clearSkeletonTiles();
          markLibraryDelivered();
          $('#game-list .isEmpty').show();
          return;
        }
        // A background scan still needs the browser; it closes it when it ends.
        if (!revalidating) ipcRenderer.send('close-puppeteer');
        debug.log('Populating game list ...');
        settleLibrary(list);

        let elem = $('#game-list ul');

        elem.find('.game-box').each(function () {
          const appid = this.dataset.appid;
          gameElements.set(appid, this);
        });

        $('#btn-game-config-cancel, #game-config .overlay').on('click', function () {
          self.onGameConfigCancelClick($(this));
        });

        $('#btn-game-config-save').click(async function () {
          self.onGameConfigSaveClick($(this));
        });

        $(document)
          .off('keydown.librarySelection')
          .on('keydown.librarySelection', (event) => {
            if (event.key === 'Escape' && selectedGames.size > 0) clearLibrarySelection();
          });

        $('#game-list')
          .on('mouseenter.awLibrary', '.library-scroll-text', function () {
            startLibraryTextScroll(this);
          })
          .on('mouseleave.awLibrary', '.library-scroll-text', function () {
            stopLibraryTextScroll(this);
          })
          // Runs before the tile's own click below, which then opens the game on its list.
          .on('click.awLibrary', '.game-box .achievement-button', function () {
            pendingListOpen = String($(this).closest('.game-box').attr('data-appid'));
          })
          .on('click.awLibrary', '.game-box', function (e) {
            if (librarySelection.isSelectionClick(e)) {
              pendingListOpen = null;
              onSelectionClick(this, e);
              return;
            }
            clearLibrarySelection();
            // Achievement-less entries use the exact same detail-page flow as every other game.
            // Only the explicit play control below launches an executable.
            self.onGameBoxClick($(this), gameList);
          })
          .on('click.awLibrary', '.game-box .play-button', async function (e) {
            if (librarySelection.isSelectionClick(e)) return;
            e.stopPropagation();
            self.onPlayButtonClick($(this));
          })
          .on('click.awLibrary', '.game-box .config-button', async function (e) {
            if (librarySelection.isSelectionClick(e)) return;
            e.stopPropagation();
            self.onConfigButtonClick($(this), gameList, await exeList.get());
          });

        $('#game-config').on('click', '.edit', async function (e) {
          e.stopPropagation();
          const appid = $('#game-config .header').attr('title');
          const picked = await pickGameExecutable(appid);
          // Game Health was reported without an executable, so it is worth re-running now.
          if (picked && String($('#game-health').attr('data-appid')) === String(appid)) await renderGameHealth(appid);
        });

        $('#game-config')
          .on('mouseenter', '#dirlist .path', function () {
            const text = this.querySelector('.constant');
            if (!text) return;
            const overflow = Math.max(0, Math.ceil(text.scrollWidth - this.clientWidth));
            this.classList.toggle('overflow', overflow > 2);
            if (overflow <= 2) return;

            this._scrollAnimation?.cancel();
            this._scrollAnimation = text.animate(
              [
                { transform: 'translateX(0)', offset: 0 },
                { transform: 'translateX(0)', offset: 0.14 },
                { transform: `translateX(-${overflow}px)`, offset: 0.78 },
                { transform: `translateX(-${overflow}px)`, offset: 1 },
              ],
              {
                duration: Math.max(3400, overflow * 18),
                iterations: Infinity,
                direction: 'alternate',
                easing: 'ease-in-out',
              }
            );
          })
          .on('mouseleave', '#dirlist .path', function () {
            this._scrollAnimation?.cancel();
            this._scrollAnimation = null;
          });

        // Unlink: clear the configured executable for this game and persist immediately.
        $('#game-config').on('click', '.unlink', async function (e) {
          e.stopPropagation();
          let appid = $('#game-config .header').attr('title');
          let cfg = await exeList.get(appid);
          cfg.exe = '';
          await exeList.add(cfg);
          $('#game-config').find('.constant').text('').attr('title', '');
          syncTilePlayButton(appid);
        });

        // Delegated, and read from the live gameList: a background scan replaces tiles and records.
        $('#game-list').on('contextmenu.awLibrary', '.game-box', function (e) {
          e.preventDefault();
          const selection = librarySelection.visibleSelection(selectedGames, visibleTileIds());
          if (selection.length > 1 && selection.includes(String(this.getAttribute('data-appid')))) {
            popupSelectionMenu(selection);
            return;
          }
          clearLibrarySelection();
          let self = $(this);
          let appid = self.data('appid');
          // Never write a synthetic local id to steam_appid.txt; use a real Steam id when available.
          let writableAppid = /^[0-9]+$/.test(String(appid)) ? appid : gameList.find((g) => g.appid == appid)?.steamappid || null;
          const ctxGame = gameList.find((g) => g.appid == appid);
          const gameSource = ctxGame?.source || '';
          const isManualGame = !!ctxGame?.manual || gameSource === 'Manual';
          // Offer GBE for non-Steam and non-native-launcher installs.
          const isLegitSteamOwned = gameSource.startsWith('Steam (');
          const isNativeLauncher = gameSource === 'gog' || gameSource === 'epic';
          // Console-emulator records do not use Steam/Ubisoft tools; Uplay is the exception.
          const rawSystem = self.data('system');
          const isConsoleSystem = !!rawSystem && rawSystem !== 'uplay';
          // A mod, port or runtime with its own state file has no Steam emulator to set up either.
          const hasNoEmulatorTools = isConsoleSystem || sourceIdentity.hasOwnRuntime(gameSource);
          // Manual per-game override (right-click -> Emulator source) forces GBE Fork or Uplay R1/R2
          // when the on-disk heuristic (isUbisoftGame) guesses wrong. `null` means no override, keep automatic detection.
          const emulatorSourceForced = emulatorSourceOverride.get(appid);
          // The checks below each walk the game folder; one listing memo lets them read it once.
          contextMenuListings.beginScope();
          let isUplayR2Source, isUbisoftSource, initialGbeEligibility, crackReplaceEligibility;
          try {
            isUplayR2Source =
              emulatorSourceForced === 'ubisoft' ? true : emulatorSourceForced === 'steam' ? false : uplayR2.isUplayR2Game(ctxGame, appid);
            // A hand-added game says nothing about Uplay in its source; a Uplay crack in its folder does.
            isUbisoftSource =
              emulatorSourceForced === 'ubisoft' ? true : emulatorSourceForced === 'steam' ? false : uplayR2.isUbisoftGame(ctxGame, appid) || isUplayR2Source;
            const gbeEligibilityArgs = {
              gameDir: ctxGame?.gameDir,
              gameName: ctxGame?.name,
              source: gameSource,
              // A platform picked by hand counts: a game set to a console is no Steam game to set up.
              system: rawSystem || platformChoiceFor(ctxGame),
              isUbisoft: isUbisoftSource,
              manual: isManualGame,
              allowManual: isManualGame,
              // Steam publishes no achievements for this game: there is nothing for a setup to record.
              noAchievements: !!(ctxGame?.achievement && ctxGame.achievement.none),
            };
            initialGbeEligibility = emulatorFixEligibility.inspect(gbeEligibilityArgs);
            // A scene crack refused above may still be replaced, but only from this game's own entry.
            crackReplaceEligibility =
              initialGbeEligibility.reason === 'existing-source-fix' || emulatorFixEligibility.isReplaceableCrack(initialGbeEligibility.existingFix)
                ? emulatorFixEligibility.inspect({ ...gbeEligibilityArgs, replaceCrack: true })
                : null;
          } finally {
            contextMenuListings.endScope();
          }
          const ubisoftTools = isUbisoftSource ? uplayR2.getGameToolPaths(ctxGame, appid) : null;
          const catalogAppid = String(
            (ubisoftTools && ubisoftTools.steamAppid) || ctxGame?.steamappid || steamAppidOf(ctxGame || { appid })
          );
          const { Menu, MenuItem, nativeImage } = remote;
          // Native Windows menus render icons at their natural size; the bundled 32x32 icons look
          // oversized at typical DPI, so every context-menu icon is normalized to 16x16.
          const menuIcon = (name) => {
            const img = nativeImage.createFromPath(path.join(appPath, 'resources/img', name));
            if (img.isEmpty()) return img;
            return img.resize({ width: 16, height: 16, quality: 'best' });
          };

          // CrakFiles community fixes: appended by whichever branch below applies. Matched by game
          // NAME (holds no appids), so nothing about it is Steam-specific; it used to be Steam-only, denying it to cracked Ubisoft games.
          const appendCrackFixItem = () => {
            // Community "Fixes & Bypasses" from CrakFiles, a SEPARATE launch helper that can overwrite
            // game files (incl. steam_api); warns the emulator fix may need re-applying. Backed up under .aw-crackfix-backups/.
            emulatorMenu.append(
              new MenuItem({
                icon: menuIcon('file-text.png'),
                label: localeText('contextMenu.crackfix'),
                async click() {
                  // Hoisted so the catch's "pixeldrain captcha → apply a manually-downloaded file" flow
                  // can reach the resolved game / fix / install dir.
                  let game = null;
                  let top = null;
                  let fix = null;
                  let gameDir = null;
                  const crackFix = require(path.join(appPath, 'parser/crackFix.js'));
                  try {
                    game = gameList.find((g) => g.appid == appid);
                    if (!game?.name) {
                      remote.dialog.showMessageBoxSync({ type: 'info', title: t('crakfiles', 'CrakFiles'), message: t('unknown-game-name', 'Unknown game name.', 'Nom de jeu inconnu.') });
                      return;
                    }
                    const cacheDir = appToolCaches.toolCacheDir(getUserDataPath(), 'crackfiles');
                    setGameBoxBusy(self, t('searching-fixes', 'Searching fixes…', 'Recherche de fixes…'));
                    const cfList = await crackFix.fetchList({ cacheDir, log: debug });
                    clearGameBoxBusy(self);
                    const matches = crackFix.findFixes(cfList, game.name, { limit: 5 });
                    if (matches.length === 0) {
                      const c = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                        type: 'info',
                        title: t('crakfiles', 'CrakFiles'),
                        message: t('no-fix-found-for-x', 'No fix found for "{name}".', 'Aucun fix trouvé pour « {name} ».', { name: game.name }),
                        detail: t('the-crakfiles-list-is-community-maintained-and-limited', 'The CrakFiles list is community-maintained and limited.', 'La liste CrakFiles est communautaire et limitée.'),
                        buttons: [t('ok', 'OK', 'OK'), t('open-crakfiles', 'Open CrakFiles', 'Ouvrir CrakFiles')],
                        defaultId: 0,
                        cancelId: 0,
                        noLink: true,
                      });
                      if (c === 1) remote.shell.openExternal('https://github.com/KoriaPolis/CrakFiles');
                      return;
                    }
                    top = matches[0];
                    // Pick the best fix instead of blindly the first listed: prefer an auto-installable
                    // (pixeldrain) link and the build matching the game's architecture when detectable.
                    let arch = null;
                    try {
                      const installed = await knownInstallDir(appid, game);
                      if (installed) {
                        const pe = require(path.join(appPath, 'util/pe.js'));
                        const emu0 = goldberg.detectEmulator(installed);
                        const exe0 = exeDetect.detect(installed, game.name || '', { dllPaths: emu0.dll });
                        if (exe0 && exe0.full) arch = pe.exeArch(exe0.full);
                      }
                    } catch {}
                    fix = crackFix.pickBestFix(top, { arch }) || (top.fixes && top.fixes[0]) || {};
                    const badges = (fix.badges || []).join(', ');
                    const choice = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
                      type: 'warning',
                      title: t('crakfiles', 'CrakFiles'),
                      message: t('fix-found-x', 'Fix found: {name}', 'Fix trouvé : {name}', { name: top.name }),
                      detail:
                        (fix.filename ? `${fix.filename}${badges ? ` [${badges}]` : ''}\n` : '') +
                        t(
                          'crackfix-overwrite-warning',
                          '\n⚠ A community crack may overwrite game files (incl. steam_api(64).dll). Achievement detection runs through the emulator - if the crack replaces steam_api, re-run "Apply emulator fix" afterwards. Overwritten files are backed up.',
                          "\n⚠ Un crack communautaire peut écraser des fichiers du jeu (dont steam_api(64).dll). La détection des succès passe par l'émulateur - si le crack remplace steam_api, relance « Appliquer le fix émulateur » après. Les fichiers écrasés sont sauvegardés."
                        ),
                      // NB: Windows treats `&` in a button label as the Alt-mnemonic marker and hides
                      // it ("Download  apply"); double it so a literal ampersand shows.
                      buttons: [
                        t('cancel', 'Cancel', 'Annuler'),
                        t('open-download-page', 'Open download page', 'Ouvrir la page de téléchargement'),
                        t('open-source', 'Open source', 'Ouvrir la source'),
                        t('download-apply', 'Download && apply', 'Télécharger && appliquer'),
                      ],
                      defaultId: 1,
                      cancelId: 0,
                      noLink: true,
                    });
                    if (choice.response === 0) return;
                    if (choice.response === 1) {
                      if (fix.href) openCatalogLink(fix.href);
                      return;
                    }
                    if (choice.response === 2) {
                      const src = (top.source_crack || [])[0];
                      if (src) openCatalogLink(src);
                      return;
                    }
                    gameDir = await gameInstallDir(appid, game, { title: t('game-install-folder', 'Game install folder', "Dossier d'installation du jeu") });
                    if (!gameDir) return;
                    if (!crackFix.pixeldrainDirectUrl(fix.href)) {
                      const c = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                        type: 'info',
                        title: t('crakfiles', 'CrakFiles'),
                        message: t('this-link-cannot-be-applied-automatically', 'This link cannot be applied automatically.', 'Ce lien ne peut pas être appliqué automatiquement.'),
                        detail: t('open-the-download-page-and-apply-it-manually', 'Open the download page and apply it manually.', 'Ouvre la page de téléchargement et applique-le manuellement.'),
                        buttons: [t('ok', 'OK', 'OK'), t('open', 'Open', 'Ouvrir')],
                        defaultId: 1,
                        cancelId: 0,
                        noLink: true,
                      });
                      if (c === 1 && fix.href) openCatalogLink(fix.href);
                      return;
                    }
                    setGameBoxBusy(self, t('downloading-fix', 'Downloading fix…', 'Téléchargement du fix…'));
                    const res = await journaledCrackApply(appid, gameDir, () =>
                      crackFix.downloadAndApply({ fix, gameDir, cacheDir, entryName: top.name, expectedAppid: writableAppid, proxyFallback: (app.config?.emulator || {}).pixeldrainProxyFallback !== false, log: debug })
                    );
                    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                      type: 'info',
                      title: t('crakfiles', 'CrakFiles'),
                      message: t('applied-x-file-s', 'Applied {count} file(s).', '{count} fichier(s) appliqué(s).', { count: res.applied.length }),
                      detail:
                        gameDir +
                        (res.backupDir ? `\n${t('backup', 'Backup:', 'Sauvegarde :')} ${res.backupDir}` : '') +
                        '\n\n' + t('n-nif-steam-api-was-replaced-re-run-apply-emulator-fix-to-keep-a', 'If steam_api was replaced, re-run "Apply emulator fix" to keep achievement detection.', 'Si steam_api a été remplacé, relance « Appliquer le fix émulateur » pour garder la détection des succès.'),
                      noLink: true,
                    });
                  } catch (err) {
                    // Pixeldrain rate-limits popular files (403): can't auto-download, only fetch via
                    // browser (captcha). Walk the user through downloading it, then hand the file to AW to extract + apply.
                    if (err && err.code === 'PIXELDRAIN_UNAVAILABLE') {
                      const href = err.href || fix?.href;
                      const choice = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
                        type: 'warning',
                        title: t('crakfiles', 'CrakFiles'),
                        message: t('pixeldrain-captcha-required-for-this-file', 'Pixeldrain captcha required for this file.', 'Captcha pixeldrain requis pour ce fichier.'),
                        detail: t(
                          'pixeldrain-rate-limited',
                          "Pixeldrain rate-limited this file (too many downloads): you must solve a captcha in the browser.\n\n1) Open the page and download the .rar.\n2) Come back and select the downloaded file - AW will extract and apply it automatically (overwritten files are backed up).",
                          "Pixeldrain limite ce fichier (trop de téléchargements) : il faut résoudre un captcha dans le navigateur.\n\n1) Ouvre la page et télécharge le .rar.\n2) Reviens et sélectionne le fichier téléchargé - AW l'extraira et l'appliquera automatiquement (les fichiers écrasés sont sauvegardés)."
                        ),
                        buttons: [
                          t('cancel', 'Cancel', 'Annuler'),
                          t('open-page', 'Open page', 'Ouvrir la page'),
                          t('select-downloaded-file', 'Select downloaded file…', 'Sélectionner le fichier téléchargé…'),
                        ],
                        defaultId: 1,
                        cancelId: 0,
                        noLink: true,
                      });
                      if (choice.response === 0) return;
                      if (choice.response === 1) {
                        if (href) openCatalogLink(href);
                        // Wait (non-blocking modal) for the user to finish the browser download, then let
                        // them pick the file. Cancelling here just leaves the page open.
                        const after = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
                          type: 'info',
                          title: t('crakfiles', 'CrakFiles'),
                          message: t('once-the-download-is-finished', 'Once the download is finished…', 'Une fois le téléchargement terminé…'),
                          detail: t('select-the-downloaded-file-rar-zip-7z-to-apply-it', 'Select the downloaded file (.rar/.zip/.7z) to apply it.', 'Sélectionne le fichier téléchargé (.rar/.zip/.7z) pour l’appliquer.'),
                          buttons: [t('cancel', 'Cancel', 'Annuler'), t('select-file', 'Select file…', 'Sélectionner le fichier…')],
                          defaultId: 1,
                          cancelId: 0,
                          noLink: true,
                        });
                        if (after.response !== 1) return;
                      }
                      const picked = await remote.dialog.showOpenDialog(remote.getCurrentWindow(), {
                        title: t('select-the-downloaded-crack', 'Select the downloaded crack', 'Sélectionne le crack téléchargé'),
                        properties: ['openFile', 'dontAddToRecent'],
                        filters: [
                          { name: t('archives', 'Archives', 'Archives'), extensions: ['rar', 'zip', '7z'] },
                          { name: t('all-files', 'All files', 'Tous les fichiers'), extensions: ['*'] },
                        ],
                      });
                      if (picked.canceled || !picked.filePaths || picked.filePaths.length === 0) return;
                      // Resolve the install folder (the try-scoped one may be unset if we failed early).
                      const applyDir =
                        (gameDir && fs.existsSync(gameDir) && gameDir) ||
                        (await gameInstallDir(appid, game, { title: t('game-install-folder', 'Game install folder', "Dossier d'installation du jeu") }));
                      if (!applyDir) return;
                      try {
                        setGameBoxBusy(self, t('applying-file', 'Applying file…', 'Application du fichier…'));
                        const res = await journaledCrackApply(appid, applyDir, () =>
                          crackFix.applyLocalArchive({
                            archivePath: picked.filePaths[0],
                            gameDir: applyDir,
                            fix: fix && fix.href ? fix : null,
                            entryName: top?.name || '',
                            expectedAppid: writableAppid,
                            log: debug,
                          })
                        );
                        clearGameBoxBusy(self);
                        remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                          type: 'info',
                          title: t('crakfiles', 'CrakFiles'),
                          message: t('applied-x-file-s', 'Applied {count} file(s).', '{count} fichier(s) appliqué(s).', { count: res.applied.length }),
                          detail:
                            applyDir +
                            (res.backupDir ? `\n${t('backup', 'Backup:', 'Sauvegarde :')} ${res.backupDir}` : '') +
                            '\n\n' + t('n-nif-steam-api-was-replaced-re-run-apply-emulator-fix-to-keep-a', 'If steam_api was replaced, re-run "Apply emulator fix" to keep achievement detection.', 'Si steam_api a été remplacé, relance « Appliquer le fix émulateur » pour garder la détection des succès.'),
                          noLink: true,
                        });
                      } catch (e2) {
                        remote.dialog.showMessageBoxSync({ type: 'error', title: t('crakfiles', 'CrakFiles'), message: t('apply-failed', 'Apply failed.', 'Échec de l’application.'), detail: formatErr(e2) });
                      }
                    } else {
                      remote.dialog.showMessageBoxSync({ type: 'error', title: t('crakfiles', 'CrakFiles'), message: t('failed', 'Failed.', 'Échec.'), detail: formatErr(err) });
                    }
                  } finally {
                    clearGameBoxBusy(self);
                  }
                },
              })
            );
          };
          const menu = new Menu();
          // The menu reads top to bottom as play, per-game settings, progress, tools, then the
          // destructive entries last. Each bucket below is filled in code order and assembled at the end.
          const gameSettingsMenu = new Menu();
          const identityItems = [];
          const progressMenu = new Menu();
          const manageItems = [];
          const playtimeItems = [];
          const emulatorMenu = new Menu();
          const folderMenu = new Menu();
          const linkMenu = new Menu();
          // One list, shared with Game Health: a second hand-maintained copy is how the two views
          // came to disagree about which issues the very same repair can fix.
          const diagnosisRepairCodes = new Set(gameHealth.REPAIRABLE_GOLDBERG_CODES);
          const canRepairGoldbergReport = (report) => report.issues.some((i) => diagnosisRepairCodes.has(i.code));
          const buildGoldbergDiagnosisLines = (report) => {
            const emuLabel =
              report.loader ||
              {
                gbe: 'GBE Fork',
                goldberg: 'Goldberg (classic)',
                none: t('diagnosis-emulator-none', 'none detected', 'aucun détecté'),
              }[report.emulator] ||
              report.emulator;
            const lines = [];
            lines.push(t('diagnosis-emulator', 'Emulator: {emulator}', 'Émulateur : {emulator}', { emulator: emuLabel }));
            lines.push(
              report.steamSettings
                ? t('diagnosis-steam-settings', 'steam_settings: {path}', 'steam_settings : {path}', { path: report.steamSettings })
                : t('diagnosis-steam-settings-missing', 'steam_settings: not found', 'steam_settings : introuvable')
            );
            if (report.achievements.expected != null) {
              lines.push(
                t('diagnosis-achievements-count', 'achievements: {found} in file / {expected} in schema', 'succès : {found} dans le fichier / {expected} dans le schéma', {
                  found: report.achievements.found,
                  expected: report.achievements.expected,
                })
              );
            }
            if (report.issues.length === 0) {
              lines.push('');
              lines.push(t('diagnosis-no-problems', 'No problems detected.', 'Aucun problème détecté.'));
            } else {
              lines.push('');
              for (const i of report.issues) lines.push(`[${i.level}] ${i.message}`);
            }
            return lines;
          };
          const repairGoldbergSetup = async ({ report, gameDir, game, journal = true, interactive = true }) => {
            const request = require('request-zero');
            // Same target resolution as Game Health, and for the same reason: rewriting a
            // steam_settings that has no dll beside it reports success and leaves the game
            // reading nothing (SETTINGS_NOT_BESIDE_DLL).
            const { target } = gameHealthRepair.planAchievementDataRepair({
              steamSettings: report.steamSettings,
              gameDir,
              dllDirs: report.dllDirs || [],
              exePath: game?.exe || '',
            });
            const downloadIcon = async (url, dir) => {
              // See steam.js resolveWorkingIconUrl: the raw schema URL 404s for a new appid whose
              // achievement art is not on Steam's primary CDN yet, well after the store art is.
              const resolved = (await steamParser.resolveWorkingIconUrl(writableAppid, url)) || url;
              const r = await request.download(resolved, dir);
              return r && r.path;
            };
            // Also enable all DLCs (configs.app.ini) and stamp the app's username/language into
            // configs.user.ini - the full GBE setup, not just achievements.json.
            const identity = goldberg.userIdentity(app.config, schemaLanguage.get(appid) || app.config?.achievement?.lang);
            // #196: the game's own account is replaced only with the setting on AND a yes here.
            const conflicts =
              app.config?.emulator?.stampIdentity === true
                ? ghSettingsStep.plan({ steamSettings: target, gameDir, identity, stamp: true }).conflicts
                : [];
            // A silent run (showDialog false) asks nothing and so keeps the game's own account.
            const replaceIdentity = interactive && conflicts.length > 0 && ghAskReplaceIdentity(conflicts);
            const run = async () => {
              // The cached list may predate a DLC, and the emulator only knows what is written here.
              await steamParser.refreshListBeforeWrite(
                {
                  appID: writableAppid,
                  lang: schemaLanguage.get(appid) || app.config?.achievement?.lang,
                  disableAutoRefresh: app.config?.achievement?.disableAutoRefresh === true,
                },
                game?.achievement?.list
              );
              return goldberg.repair({
                steamSettings: target,
                appid: writableAppid,
                schema: inOwnTexts(game),
                downloadIcon,
                fetchDlc: (id) => steamParser.getDLCList(id),
                fetchStats: (id) => require(path.join(appPath, 'parser/statProgress.js')).fetchCommunityStats(id, { cacheDir: getUserDataPath() }),
                // A repair fixes achievements. Enabling every DLC and stamping an account name are
                // separate decisions with their own settings, and a setting that says "leave my DLC
                // alone" has to hold here too, or it just moves the surprise to another button.
                writeDlc: app.config?.emulator?.manageDlc === true,
                online: report.issues.some((issue) => issue.code === 'EMULATOR_OFFLINE'),
                ...goldberg.userIdentity(app.config, schemaLanguage.get(appid) || app.config?.achievement?.lang),
                replaceIdentity,
              });
            };
            // Inside the emulator fix, that flow's own record already covers these files.
            if (!journal) return run();
            return journaledRepair(game?.appid ?? appid, 'repair', () => repairJournal.gbeRoots({ settingsDirs: [target], files: launchAppIdFiles(gameDir) }), run);
          };
          const diagnoseGoldbergSetup = async ({ game, gameDir, autoRepair = false, showDialog = true }) => {
            await require(path.join(appPath, 'parser/statProgress.js')).attachOfficialCounters(game, writableAppid, { cacheDir: getUserDataPath() }).catch(() => 0);
            let report = goldberg.diagnose({ gameDir, appid: writableAppid, schema: game });
            let repaired = null;
            let repairError = null;
            const canRepair = canRepairGoldbergReport(report);

            if (autoRepair && canRepair) {
              try {
                repaired = await repairGoldbergSetup({ report, gameDir, game, journal: false, interactive: showDialog });
                report = goldberg.diagnose({ gameDir, appid: writableAppid, schema: game });
              } catch (err) {
                repairError = err;
              }
            }

            if (showDialog) {
              const lines = buildGoldbergDiagnosisLines(report);
              if (repaired) {
                lines.push('');
                lines.push(
                  t('diagnosis-auto-repair-wrote', 'Auto-repair wrote {count} achievements to {path}', 'La réparation automatique a écrit {count} succès dans {path}', {
                    count: repaired.achievementsJson.length,
                    path: repaired.steamSettings,
                  })
                );
                lines.push(
                  t('diagnosis-icons-summary', 'icons: {downloaded} downloaded, {failed} failed, {skipped} skipped', 'icônes : {downloaded} téléchargées, {failed} en échec, {skipped} ignorées', {
                    downloaded: repaired.icons.downloaded,
                    failed: repaired.icons.failed,
                    skipped: repaired.icons.skipped,
                  })
                );
                // A whole set that 404s means Steam hasn't published the art yet, not a broken
                // install; without this the report is a bare "150 failed" and sends the user hunting for a fault that isn't there.
                if (repaired.icons.unavailable) lines.push(t('diagnosis-icons-unavailable', 'Steam has no achievement artwork for this game yet, so no icon could be downloaded. The achievement list itself is complete; run the repair again once the artwork is published.', "Steam n'a pas encore d'illustrations de succès pour ce jeu : aucune icône n'a pu être téléchargée. La liste des succès est complète ; relancez la réparation une fois les illustrations publiées."));
                if (repaired.wroteAppId) lines.push(t('diagnosis-steam-appid-created', 'steam_appid.txt created', 'steam_appid.txt créé'));
                if (repaired.main && repaired.main.changed) {
                  lines.push(t('diagnosis-configs-main-updated', 'configs.main.ini updated (new_app_ticket + gc_token)', 'configs.main.ini mis à jour (new_app_ticket + gc_token)'));
                }
                if (repaired.main && repaired.main.wentOnline) lines.push(gameHealthOfflineTurnedOffLine());
                if (repaired.dlc) {
                  lines.push(
                    t('diagnosis-configs-app-updated', 'configs.app.ini updated ({count} DLC entries, unlock_all={unlockAll})', 'configs.app.ini mis à jour ({count} entrées DLC, unlock_all={unlockAll})', {
                      count: repaired.dlc.count,
                      unlockAll: repaired.dlc.unlockAll ? '1' : '0',
                    })
                  );
                }
                if (repaired.user && repaired.user.changed) lines.push(t('diagnosis-configs-user-updated', 'configs.user.ini updated', 'configs.user.ini mis à jour'));
              }
              if (repairError) {
                lines.push('');
                lines.push(
                  t('diagnosis-auto-repair-failed', 'Auto-repair failed: {error}', 'La réparation automatique a échoué : {error}', {
                    error: repairError.message || repairError,
                  })
                );
              }

              const choice = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
                type: report.ok && !repairError ? 'info' : 'warning',
                title: t('goldberg-diagnosis-title', 'Goldberg/GBE diagnosis - {gameName}', 'Diagnostic Goldberg/GBE - {gameName}', { gameName: game?.name || appid }),
                message: report.ok
                  ? t('setupLooksValid', 'Setup looks valid.', 'La configuration semble valide.')
                  : t('problemsWereDetected', 'Problems were detected.', 'Des problèmes ont été détectés.'),
                detail: lines.join('\n'),
                buttons: !autoRepair && canRepair
                  ? ['OK', t('repairSteamSettings', 'Repair steam_settings (write schema + icons)…', 'Réparer steam_settings (écrire le schéma + les icônes)…')]
                  : ['OK'],
                defaultId: 0,
                cancelId: 0,
                noLink: true,
              });

              if (!autoRepair && canRepair && choice.response === 1) {
                try {
                  const summary = await repairGoldbergSetup({ report, gameDir, game });
                  remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                    type: 'info',
                    title: t('repair-complete', 'Repair complete', 'Réparation terminée'),
                    message: t(
                      'repair-complete-message',
                      'Wrote {count} achievements to {path}',
                      '{count} succès écrits dans {path}',
                      { count: summary.achievementsJson.length, path: summary.steamSettings }
                    ),
                    detail:
                      t('diagnosis-icons-summary', 'icons: {downloaded} downloaded, {failed} failed, {skipped} skipped', 'icônes : {downloaded} téléchargées, {failed} en échec, {skipped} ignorées', {
                        downloaded: summary.icons.downloaded,
                        failed: summary.icons.failed,
                        skipped: summary.icons.skipped,
                      }) +
                      (summary.icons.unavailable ? '\n' + t('diagnosis-icons-unavailable', 'Steam has no achievement artwork for this game yet, so no icon could be downloaded. The achievement list itself is complete; run the repair again once the artwork is published.', "Steam n'a pas encore d'illustrations de succès pour ce jeu : aucune icône n'a pu être téléchargée. La liste des succès est complète ; relancez la réparation une fois les illustrations publiées.") : '') +
                      (summary.wroteAppId ? '\n' + t('diagnosis-steam-appid-created', 'steam_appid.txt created', 'steam_appid.txt créé') : '') +
                      (summary.main && summary.main.changed ? '\n' + t('diagnosis-configs-main-updated', 'configs.main.ini updated (new_app_ticket + gc_token)', 'configs.main.ini mis à jour (new_app_ticket + gc_token)') : '') +
                      (summary.main && summary.main.wentOnline ? '\n' + gameHealthOfflineTurnedOffLine() : '') +
                      (summary.dlc
                        ? '\n' +
                          t('diagnosis-configs-app-updated', 'configs.app.ini updated ({count} DLC entries, unlock_all={unlockAll})', 'configs.app.ini mis à jour ({count} entrées DLC, unlock_all={unlockAll})', {
                            count: summary.dlc.count,
                            unlockAll: summary.dlc.unlockAll ? '1' : '0',
                          })
                        : '') +
                      (summary.user && summary.user.changed ? '\n' + t('diagnosis-configs-user-updated', 'configs.user.ini updated', 'configs.user.ini mis à jour') : ''),
                    noLink: true,
                  });
                } catch (err) {
                  remote.dialog.showMessageBoxSync({ type: 'error', title: t('repair-failed', 'Repair failed', 'Échec de la réparation'), message: t('could-not-write-steam-settings', 'Could not write steam_settings.', 'Impossible d\'écrire steam_settings.'), detail: `${err}` });
                }
              }
            }

            return { report, repaired, repairError };
          };
          // A console game's list comes from its own files, never from Steam.
          const steamListId = !isConsoleSystem && /^[0-9]+$/.test(catalogAppid) ? catalogAppid : null;
          if (steamListId || isUbisoftSource) {
            manageItems.push(
              new MenuItem({
                label: t('refresh-game-data', 'Refresh game data', 'Actualiser les données du jeu'),
                click: () => app.refreshGameDataAction(self, appid, steamListId),
              })
            );
          }
          manageItems.push(
            new MenuItem({
              icon: menuIcon('cross.png'),
              label: localeText('removeFromList'),
              click: () => removeGamesFromLibrary([appid]),
            })
          );

          const simpleMenu = interfaceIsSimple();
          // The name shown for the game, for every source and in both interface modes.
          if (ctxGame) {
            const customTitle = gameTitle.customTitle(ctxGame);
            identityItems.push(
              new MenuItem({
                icon: menuIcon('file-text.png'),
                label: t('rename-game', 'Rename…', 'Renommer…'),
                async click() {
                  const typed = await promptText(
                    t(
                      'rename-game-prompt',
                      'Name to show for this game. Leave it empty to go back to the original name ({name}).',
                      'Nom à afficher pour ce jeu. Laisse le champ vide pour revenir au nom d’origine ({name}).',
                      { name: ctxGame.name || String(ctxGame.appid) }
                    ),
                    gameTitleOf(ctxGame),
                    'text',
                    {
                      allowEmpty: true,
                      maxLength: gameTitle.MAX_TITLE_LENGTH,
                      title: t('rename-game', 'Rename…', 'Renommer…'),
                      icon: 'fa-pen',
                    }
                  );
                  if (typed !== null) renameGame(ctxGame, typed);
                },
              })
            );
            if (customTitle) {
              identityItems.push(
                new MenuItem({
                  label: t('rename-game-reset', 'Restore the original name', 'Rétablir le nom d’origine'),
                  click() {
                    renameGame(ctxGame, '');
                  },
                })
              );
            }
            // #56: the name the library sorts it under, "Witcher 3" for "The Witcher 3".
            identityItems.push(
              new MenuItem({
                label: t('sort-title', 'Sort as…', 'Trier comme…'),
                async click() {
                  const typed = await promptText(
                    t(
                      'sort-title-prompt',
                      'Name to sort this game under in the library. Leave it empty to sort it by the name shown.',
                      'Nom sous lequel trier ce jeu dans la bibliothèque. Laisse le champ vide pour le trier par le nom affiché.'
                    ),
                    gameTitle.sortTitle(ctxGame),
                    'text',
                    {
                      allowEmpty: true,
                      maxLength: gameTitle.MAX_TITLE_LENGTH,
                      title: t('sort-title', 'Sort as…', 'Trier comme…'),
                      icon: 'fa-sort-alpha-down',
                    }
                  );
                  if (typed !== null) renameGame(ctxGame, typed, gameTitle.setSortTitle);
                },
              })
            );
          }
          // Manual override for which emulator family this game's tools target, for a Ubisoft title
          // that trips the on-disk heuristic the wrong way. Hidden for legit Steam/GOG/Epic and console records, where neither fix applies.
          // Simple leaves both overrides out, like the emulator submenu they steer, but keeps one that
          // is already set so it can still be seen and undone.
          if (!hasNoEmulatorTools && !isLegitSteamOwned && !isNativeLauncher && (!simpleMenu || emulatorSourceForced !== null)) {
            const emulatorSourceMenu = new Menu();
            const emulatorSourceOptions = [
              { value: null, labelKey: 'emulator-source-auto', labelEn: 'Automatic (detected)', labelFr: 'Automatique (détecté)' },
              { value: 'steam', labelKey: 'emulator-source-steam', labelEn: 'Steam / GBE Fork', labelFr: 'Steam / GBE Fork' },
              { value: 'ubisoft', labelKey: 'emulator-source-ubisoft', labelEn: 'Ubisoft (Uplay R1/R2)', labelFr: 'Ubisoft (Uplay R1/R2)' },
            ];
            for (const opt of emulatorSourceOptions) {
              emulatorSourceMenu.append(
                new MenuItem({
                  type: 'radio',
                  label: t(opt.labelKey, opt.labelEn, opt.labelFr),
                  checked: emulatorSourceForced === opt.value,
                  click() {
                    saveGameChoice(t('emulator-source', 'Emulator source', 'Source de l’émulateur'), () => emulatorSourceOverride.set(appid, opt.value));
                  },
                })
              );
            }
            identityItems.push(
              new MenuItem({
                icon: menuIcon('file-text.png'),
                label: t('emulator-source', 'Emulator source', 'Source de l’émulateur'),
                submenu: emulatorSourceMenu,
              })
            );
          }

          // Manual per-game appid, for a folder whose name matches more than one Steam release: the
          // automatic name-based match (fuzzyAppid.js) cannot tell them apart, and picks one only
          // once, when steam_appid.txt does not exist yet - this is the only way to correct it.
          if (!hasNoEmulatorTools && !isLegitSteamOwned && !isNativeLauncher && ctxGame?.gameDir) {
            const currentAppidOverride = appidOverride.get(ctxGame.gameDir);
            if (!simpleMenu) identityItems.push(
              new MenuItem({
                icon: menuIcon('file-text.png'),
                label: t('appid-override', 'Set AppID manually…', 'Définir l’AppID manuellement…'),
                async click() {
                  const typed = await promptText(
                    t(
                      'appid-override-prompt',
                      'Steam appid to use for "{name}" ({folder}). This overrides AW Next\'s own name-based guess - useful when another game shares this folder\'s name.',
                      'Appid Steam à utiliser pour « {name} » ({folder}). Ceci remplace la détection par nom d’AW Next - utile quand un autre jeu porte le même nom que ce dossier.',
                      { name: ctxGame.name || '', folder: ctxGame.gameDir }
                    ),
                    String(currentAppidOverride || writableAppid || ''),
                    'text',
                    { title: t('appid-override', 'Set AppID manually…', 'Définir l’AppID manuellement…'), icon: 'fa-hashtag' }
                  );
                  if (!typed) return;
                  if (!/^[0-9]+$/.test(typed)) {
                    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                      type: 'error',
                      title: t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'),
                      message: t('gh-appid-not-numeric', 'A Steam appid is a number.', 'Un appid Steam est un nombre.'),
                    });
                    return;
                  }
                  if (!saveGameChoice(t('appid-override', 'Set AppID manually…', 'Définir l’AppID manuellement…'), () => appidOverride.set(ctxGame.gameDir, typed))) return;
                  try {
                    const steamSettings = path.join(ctxGame.gameDir, 'steam_settings');
                    await journaledRepair(appid, 'appid-override', repairJournal.gbeRoots({ files: [path.join(steamSettings, 'steam_appid.txt')] }), () =>
                      goldberg.writeSteamAppId({ steamSettings, appid: typed })
                    );
                  } catch (err) {
                    debug.log(`[appid-override] could not write steam_appid.txt for ${ctxGame.gameDir}: ${err}`);
                  }
                  app.onStart();
                },
              })
            );
            if (currentAppidOverride) {
              identityItems.push(
                new MenuItem({
                  label: t('appid-override-clear', 'Clear the manual AppID override', 'Effacer l’AppID manuel'),
                  click() {
                    if (saveGameChoice(t('appid-override-clear', 'Clear the manual AppID override', 'Effacer l’AppID manuel'), () => appidOverride.set(ctxGame.gameDir, null))) app.onStart();
                  },
                })
              );
            }
          }

          // Launching and picking the executable are not Ubisoft-specific; onPlayButtonClick works
          // for any source. These used to sit inside the Ubisoft branch, denying Steam/GOG/Epic games a way to start.
          // A tile drawn before its executable was set has no button yet; the next refresh adds it.
          if (isLaunchable(ctxGame) && self.find('.play-button').length > 0) {
            menu.append(
              new MenuItem({
                label: t('launch-game', 'Launch game', 'Lancer le jeu'),
                async click() {
                  await app.onPlayButtonClick(self.find('.play-button'));
                },
              })
            );
          }
          // Both entries open the same panel on one of its two tabs, and both the health dot and the
          // tools button they duplicate can be turned off (Settings > Appearance > Library tiles), so
          // they need a home that never moves. One submenu rather than two loose top-level entries.
          gameSettingsMenu.append(
            new MenuItem({
              label: t('game-health-title', 'Game health', 'État du jeu'),
              async click() {
                await app.onConfigButtonClick(self.find('.config-button'));
              },
            })
          );
          // Offered to account-only games too: setting an executable is how they gain Play.
          gameSettingsMenu.append(
            new MenuItem({
              label: t('configure-executable', 'Configure executable…', 'Configurer l’exécutable…'),
              async click() {
                // The panel always opens on Game health; this entry names a different tab, so land
                // on it once the panel has finished loading rather than making the user click again.
                await app.onConfigButtonClick(self.find('.config-button'));
                setGameConfigView('exe-config');
              },
            })
          );
          // For a game that draws its own achievement popups. Still tracked; only AW's notifications stop.
          gameNotificationPreset.invalidate();
          gameSettingsMenu.append(
            new MenuItem({
              type: 'checkbox',
              label: t('game-notifications-toggle', 'Show notifications', 'Afficher les notifications'),
              checked: gameNotificationPreset.notificationsEnabled(appid),
              async click(menuItem) {
                const result = await ipcRenderer.invoke('game-preset:notifications', { appid: String(appid), enabled: menuItem.checked }).catch((err) => ({ ok: false, err }));
                if (!result || !result.ok) debug.log(`[game-preset] could not turn notifications ${menuItem.checked ? 'on' : 'off'} for ${appid} => ${formatErr(result && result.err)}`);
                else refreshMutedMark(appid);
              },
            })
          );
          // Issue #90: one game in another language than the rest of the library.
          if (!isManualGame) {
            const currentLanguage = schemaLanguage.get(appid);
            const languageMenu = new Menu();
            const pickLanguage = (value) => {
              if (saveGameChoice(t('schema-language-menu', 'Achievement language', 'Langue des succès'), () => schemaLanguage.set(appid, value))) resetUI();
            };
            languageMenu.append(
              new MenuItem({
                type: 'radio',
                label: t('schema-language-global', 'Same as the app ({language})', 'Comme l’application ({language})', {
                  language: (steamLanguageList.find((entry) => entry.api === app.config.achievement.lang) || { native: app.config.achievement.lang }).native,
                }),
                checked: !currentLanguage,
                click: () => pickLanguage(null),
              })
            );
            // No separator here: it would split the radio group in two, and Electron checks the first
            // item of a group with nothing checked, so the first language always looked selected.
            for (const language of steamLanguageList) {
              languageMenu.append(
                new MenuItem({
                  type: 'radio',
                  label: language.native,
                  checked: currentLanguage === language.api,
                  click: () => pickLanguage(language.api),
                })
              );
            }
            gameSettingsMenu.append(new MenuItem({ type: 'separator' }));
            gameSettingsMenu.append(
              new MenuItem({
                label: t('schema-language-menu', 'Achievement language', 'Langue des succès'),
                submenu: languageMenu,
              })
            );
          }
          // A recompiled Switch port with two lists: its own achievements, or TrophyNX's (parser/switchPorts.js).
          if (ctxGame?.listChoice) {
            const listTitle = t('achievement-list-menu', 'Achievement list', 'Liste de succès');
            const listItem = (label, value) =>
              new MenuItem({
                type: 'radio',
                label,
                checked: ctxGame.listChoice === value,
                click() {
                  if (saveGameChoice(listTitle, () => achievementListChoice.set(appid, value))) resetUI();
                },
              });
            const ownList = listItem(portListLabel(ctxGame.source), achievementListChoice.OWN);
            gameSettingsMenu.append(new MenuItem({ label: listTitle, submenu: Menu.buildFromTemplate([ownList, listItem('TrophyNX', achievementListChoice.TROPHYNX)]) }));
          }
          // How AW Next identifies this game: advanced, and rarely touched, so after the everyday entries.
          if (identityItems.length) {
            gameSettingsMenu.append(new MenuItem({ type: 'separator' }));
            for (const item of identityItems) gameSettingsMenu.append(item);
          }
          menu.append(
            new MenuItem({
              label: t('game-settings-menu', 'Game settings', 'Réglages du jeu'),
              submenu: gameSettingsMenu,
            })
          );

          // Every game has a tracked playtime, console ones included, so no source gate here. It used
          // to sit in the PC emulator block, which left PlayStation and other console games with no way to fix it.
          playtimeItems.push(
            editPlaytimeMenuItem(appid, ctxGame),
            editLastPlayedMenuItem(appid, ctxGame),
            new MenuItem({
              label: localeText('contextMenu.resetPlaytime'),
              async click() {
                if (!confirmPlaytimeReset(appid, ctxGame)) return;
                self.css('pointer-events', 'none');
                await PlaytimeTracking.reset(appid).catch((err) => debug.error(err));
                paintTilePlaytime(appid);
                self.css('pointer-events', 'initial');
              },
            })
          );

          if (!isManualGame) {
            progressMenu.append(
              new MenuItem({
                label: progressMute.isMuted(appid)
                  ? localeText('contextMenu.unmuteProgress')
                  : localeText('contextMenu.muteProgress'),
                click(item) {
                  saveGameChoice(item.label, () => progressMute.toggle(appid));
                },
              })
            );
          }

          // A PlayStation list read over FTP: this game alone, from the console it came from.
          if (ctxGame && ctxGame.psnConsole) {
            progressMenu.append(
              new MenuItem({
                label: t('psn-ftp-update-menu', 'Update from the console', 'Mettre à jour depuis la console'),
                async click() {
                  self.css('pointer-events', 'none');
                  try {
                    const res = (await ipcRenderer.invoke('psn:console-update', appid)) || {};
                    const { psnConsoleErrorText, psnImportText } = require(path.join(appPath, 'util/psnMessages.js'));
                    if (!res.ok) {
                      await remote.dialog.showMessageBox(remote.getCurrentWindow(), { type: 'warning', message: psnConsoleErrorText(res.error) });
                    } else if (!res.result.total) {
                      const text = t('psn-ftp-update-missing', 'This list is no longer on the console account.', 'Cette liste n’est plus sur le compte de la console.');
                      await remote.dialog.showMessageBox(remote.getCurrentWindow(), { type: 'info', message: text });
                    } else if (res.result.failed) {
                      // The console answered but the list could not be read or saved; the log says why.
                      await remote.dialog.showMessageBox(remote.getCurrentWindow(), { type: 'warning', message: psnImportText(res.result).text });
                    }
                  } catch (err) {
                    debug.error(err);
                  } finally {
                    self.css('pointer-events', 'initial');
                  }
                },
              })
            );
          }

          // Resets achievements so they can be earned again. Deliberately outside every source/emulator
          // gate above: every source except a platform-owned (server-side) unlock keeps unlocks somewhere AW can zero.
          if (progressMenu.items.length) progressMenu.append(new MenuItem({ type: 'separator' }));
          progressMenu.append(
            new MenuItem({
              icon: menuIcon('cross.png'),
              label: t('reset-ach-menu', 'Reset achievements…', 'Réinitialiser les succès…'),
              async click() {
                self.css('pointer-events', 'none');
                try {
                  await app.resetAchievementsAction(appid);
                } finally {
                  self.css('pointer-events', 'initial');
                }
              },
            })
          );
          {
            const backups = achievementReset.listBackups(appid);
            if (backups.length > 0) {
              const restoreMenu = new Menu();
              // Newest first, capped: this is an undo, not an archive browser.
              for (const backup of backups.slice(0, 10)) {
                restoreMenu.append(
                  new MenuItem({
                    label: `${intlFormat.formatDateTime(backup.at, uiLang()) || backup.id} - ${t('reset-ach-backup-files', '{count} file(s)', '{count} fichier(s)', {
                      count: backup.files,
                    })}`,
                    async click() {
                      self.css('pointer-events', 'none');
                      try {
                        await app.restoreAchievementsAction(appid, backup.id);
                      } finally {
                        self.css('pointer-events', 'initial');
                      }
                    },
                  })
                );
              }
              progressMenu.append(
                new MenuItem({
                  label: t('reset-ach-restore-menu', 'Restore an achievement backup', 'Restaurer une sauvegarde de succès'),
                  submenu: restoreMenu,
                })
              );
            }
          }
          if (!isManualGame) {
            manageItems.push(
              new MenuItem({
                icon: menuIcon('cross.png'),
                label: t('forget-game-menu', 'Clear this game’s data…', 'Effacer les infos du jeu…'),
                async click() {
                  self.css('pointer-events', 'none');
                  try {
                    await app.forgetGameAction(appid);
                  } finally {
                    self.css('pointer-events', 'initial');
                  }
                },
              })
            );
          }

          // Native-platform records skip Steam-emulator tools; Ubisoft and explicit PC games are
          // exceptions (opt-in only, excluded from bulk config). Gated on isConsoleSystem, not
          // isUbisoftSource, so a forced override still opens this block.
          if (!hasNoEmulatorTools) {
            if (!isUbisoftSource) {
            if (app.config.notification_advanced.iconPrefetch) {
              if (!isManualGame) emulatorMenu.append(
                new MenuItem({
                  icon: menuIcon('image.png'),
                  label: localeText('buildIconPrefetchCache'),
                  async click() {
                    self.css('pointer-events', 'none');
                    self.addClass('wait');
                    try {
                      const request = require('request-zero');
                      const cache = appIconCacheDir(remote.app.getPath('userData'), appid);

                      for (let achievement of gameList.find((game) => game.appid == appid).achievement.list) {
                        await Promise.all([request.download(achievement.icon, cache), request.download(achievement.icongray, cache)]).catch(() => {});
                      }
                    } catch (err) {
                      remote.dialog.showMessageBoxSync({
                        type: 'error',
                        title: t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'),
                        message: t('icon-cache-build-failed', 'Failed to build icon cache', 'Échec de la construction du cache d’icônes'),
                        detail: `${err}`,
                      });
                    }
                    self.removeClass('wait');
                    self.css('pointer-events', 'initial');
                  },
                })
              );
            }

            emulatorMenu.append(
              new MenuItem({
                icon: menuIcon('file-text.png'),
                label: localeText('contextMenu.generateAchievementsJson'),
                async click() {
                  self.css('pointer-events', 'none');
                  try {
                    const request = require('request-zero');

                    let dialog = await remote.dialog.showSaveDialog(remote.getCurrentWindow(), {
                      title: t('choose-where-to-generate-achievements-json', 'Choose where to generate achievements.json', 'Choisir où générer achievements.json'),
                      buttonLabel: t('generate', 'Generate', 'Générer'),
                      defaultPath: 'achievements.json',
                      properties: ['showHiddenFiles', 'dontAddToRecent'],
                    });

                    self.addClass('wait');

                    if (dialog.filePath.length > 0) {
                      const filePath = dialog.filePath;
                      const dir = path.parse(filePath).dir;
                      const achievements = inOwnTexts(gameList.find((game) => game.appid == appid)).achievement.list;

                      let result = [];

                      for (let achievement of achievements) {
                        try {
                          let icons = await Promise.all([
                            request.download(achievement.icon, path.join(dir, 'images')),
                            request.download(achievement.icongray, path.join(dir, 'images')),
                          ]);
                          result.push({
                            description: achievement.description || '',
                            displayName: achievement.displayName,
                            hidden: achievement.hidden == 1 ? '1' : '0',
                            icon: 'images/' + path.parse(icons[0].path).base,
                            icongray: 'images/' + path.parse(icons[1].path).base,
                            name: achievement.name,
                          });
                        } catch {
                          result.push({
                            description: achievement.description || '',
                            displayName: achievement.displayName,
                            hidden: achievement.hidden == 1 ? '1' : '0',
                            name: achievement.name,
                          });
                        }
                      }

                      if (result.length > 0) {
                        fs.mkdirSync(path.dirname(filePath), { recursive: true });
                        fs.writeFileSync(filePath, JSON.stringify(result, null, 2));
                      }
                    }
                  } catch (err) {
                    remote.dialog.showMessageBoxSync({
                      type: 'error',
                      title: t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'),
                      message: t('generate-achievements-json-failed', 'Failed to generate achievements.json', 'Échec de la génération de achievements.json'),
                      detail: `${err}`,
                    });
                  }
                  self.removeClass('wait');
                  self.css('pointer-events', 'initial');
                },
              })
            );

            // Three visually distinct tool clusters: data, diagnostics/backups, then game-file fixes.
            emulatorMenu.append(new MenuItem({ type: 'separator' }));
            emulatorMenu.append(
              new MenuItem({
                icon: menuIcon('file-text.png'),
                label: localeText('contextMenu.diagnose'),
                async click() {
                  try {
                    const game = gameList.find((g) => g.appid == appid);
                    const gameDir = await gameInstallDir(appid, game, {
                      title: t('select-install-folder-emulator-dll', "Select the game's install folder (where the emulator .dll is)", "Sélectionne le dossier d'installation du jeu (où se trouve la .dll de l'émulateur)"),
                      buttonLabel: t('diagnose', 'Diagnose', 'Diagnostiquer'),
                    });
                    if (!gameDir) return;
                    await diagnoseGoldbergSetup({ game, gameDir });
                  } catch (err) {
                    remote.dialog.showMessageBoxSync({ type: 'error', title: t('diagnose-failed', 'Diagnose failed', 'Échec du diagnostic'), message: t('could-not-diagnose-the-setup', 'Could not diagnose the setup.', 'Impossible de diagnostiquer la configuration.'), detail: `${err}` });
                  }
                },
              })
            );

            const backupGame = gameList.find((g) => g.appid == appid);
            if (backupGame?.gameDir && fs.existsSync(backupGame.gameDir)) {
              emulatorMenu.append(
                new MenuItem({
                  icon: menuIcon('folder-open.png'),
                  label: localeText('contextMenu.backupGBE'),
                  async click() {
                    try {
                      const picked = await remote.dialog.showOpenDialog(remote.getCurrentWindow(), {
                        title: t('where-should-aw-save-the-gbe-goldberg-setup', 'Where should AW save the GBE/Goldberg setup?', 'Où sauvegarder GBE/Goldberg (steam_settings + steam_api) ?'),
                        buttonLabel: t('create-backup', 'Create backup', 'Créer la sauvegarde'),
                        defaultPath: remote.app.getPath('documents'),
                        properties: ['openDirectory', 'createDirectory', 'dontAddToRecent'],
                      });
                      if (picked.canceled || !picked.filePaths || picked.filePaths.length === 0) return;
                      const result = goldberg.backupSetup({
                        gameDir: backupGame.gameDir,
                        steamSettings: backupGame.steamSettings,
                        destinationRoot: picked.filePaths[0],
                      });
                      rememberGbeBackup({
                        appid,
                        gameDir: backupGame.gameDir,
                        backupDir: result.backupDir,
                        manifest: result.manifest,
                      });
                      const choice = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                        type: 'info',
                        title: t('gbe-goldberg-backup-created', 'GBE/Goldberg backup created', 'Sauvegarde GBE/Goldberg créée'),
                        message: t('backed-up-x-item-s-steam-settings-steam-dlls', 'Backed up {count} item(s): steam_settings + Steam DLLs.', '{count} élément(s) sauvegardé(s) : steam_settings + DLL Steam.', { count: result.files.length }),
                        detail: formatGbeBackupDetail({ backupDir: result.backupDir, manifest: result.manifest, createdAt: result.manifest?.createdAt }, backupGame),
                        buttons: [t('ok', 'OK', 'OK'), t('open-backup-folder', 'Open backup folder', 'Ouvrir la sauvegarde')],
                        defaultId: 0,
                        cancelId: 0,
                        noLink: true,
                      });
                      if (choice === 1) remote.shell.openPath(result.backupDir);
                    } catch (err) {
                      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                        type: 'error',
                        title: t('gbe-goldberg-backup-failed', 'GBE/Goldberg backup failed', 'Échec de la sauvegarde GBE/Goldberg'),
                        message: t('could-not-back-up-steam-settings-and-steam-dlls-for-this-game', 'Could not back up steam_settings and Steam DLLs for this game.', 'Impossible de sauvegarder steam_settings et les DLL Steam de ce jeu.'),
                        detail: formatErr(err),
                      });
                    }
                  },
                })
              );

              // Counterpart to "Back up GBE/Goldberg setup": copies files from a backup folder
              // (backup.json manifest) back over the live install, the manual undo for a bad emulator fix / DLC edit / DRM strip.
              emulatorMenu.append(
                new MenuItem({
                  icon: menuIcon('redo-alt.png'),
                  label: localeText('contextMenu.restoreGBE'),
                  async click() {
                    try {
                      let backup = findLatestGbeBackup({ ...backupGame, appid });
                      if (!backup) {
                        const picked = await remote.dialog.showOpenDialog(remote.getCurrentWindow(), {
                          title: t('no-known-backup-choose-a-gbe-goldberg-backup-folder', 'No known backup: choose a GBE/Goldberg backup folder', 'Aucune sauvegarde connue : choisir un dossier GBE/Goldberg'),
                          buttonLabel: t('restore-this-folder', 'Restore this folder', 'Restaurer ce dossier'),
                          defaultPath: remote.app.getPath('documents'),
                          properties: ['openDirectory', 'dontAddToRecent'],
                        });
                        if (picked.canceled || !picked.filePaths || picked.filePaths.length === 0) return;
                        const backupDir = path.resolve(picked.filePaths[0]);
                        const manifest = backupManifestFor(backupDir);
                        if (!manifest) throw new Error('restore: backup.json manifest is missing - not an AW Next GBE backup');
                        backup = { backupDir, manifest, createdAt: manifest.createdAt, source: 'manual' };
                      }
                      const confirm = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                        type: 'warning',
                        title: t('restore-gbe-goldberg-backup', 'Restore GBE/Goldberg backup?', 'Restaurer la sauvegarde GBE/Goldberg ?'),
                        message: t('aw-will-restore-the-saved-steam-settings-and-steam-dlls-for-this', 'AW will restore the saved steam_settings and Steam DLLs for this game.', 'AW va restaurer steam_settings et les DLL Steam sauvegardées pour ce jeu.'),
                        detail: formatGbeBackupDetail(backup, backupGame),
                        buttons: [t('cancel', 'Cancel', 'Annuler'), t('restore', 'Restore', 'Restaurer')],
                        defaultId: 1,
                        cancelId: 0,
                        noLink: true,
                      });
                      if (confirm !== 1) return;
                      // Journaled like a repair: a restore that stops half way puts the setup back as it was.
                      const roots = () => emulatorFixRoots({ gameDir: backupGame.gameDir, game: backupGame, writableAppid: appid });
                      const result = await journaledRepair(appid, 'restore-gbe', roots, () =>
                        goldberg.restoreSetup({
                          backupDir: backup.backupDir,
                          gameDir: backupGame.gameDir,
                        })
                      );
                      rememberGbeBackup({
                        appid,
                        gameDir: backupGame.gameDir,
                        backupDir: backup.backupDir,
                        manifest: backup.manifest || result.manifest,
                      });
                      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                        type: 'info',
                        title: t('gbe-goldberg-restore-complete', 'GBE/Goldberg restore complete', 'Restauration GBE/Goldberg terminée'),
                        message: t('restored-x-item-s', 'Restored {count} item(s).', '{count} élément(s) restauré(s).', { count: result.files.length }),
                        detail: formatGbeBackupDetail({ ...backup, manifest: result.manifest }, { ...backupGame, gameDir: result.gameDir }),
                        noLink: true,
                      });
                    } catch (err) {
                      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                        type: 'error',
                        title: t('gbe-goldberg-restore-failed', 'GBE/Goldberg restore failed', 'Échec de la restauration GBE/Goldberg'),
                        message: t('could-not-restore-this-gbe-goldberg-backup', 'Could not restore this GBE/Goldberg backup.', 'Impossible de restaurer cette sauvegarde GBE/Goldberg.'),
                        detail: formatErr(err),
                      });
                    }
                  },
                })
              );

              /*
                Versions up to 3.10.6 wrote configs.app.ini, configs.main.ini and configs.user.ini
                during an ordinary scan, whatever the automatic-repair setting said, and never backed
                them up. Restoring is therefore not an option for anyone affected - so this takes only
                AW Next's own lines back out, leaving every value somebody else chose exactly where it is.
              */
              emulatorMenu.append(
                new MenuItem({
                  icon: menuIcon('cross.png'),
                  label: localeText('contextMenu.removeAwConfig'),
                  async click() {
                    try {
                      const dirs = gbeSteamSettingsDirsFor(backupGame);
                      const plan = dirs
                        .map((dir) => ({ dir, result: awManagedConfig.strip(dir, { dryRun: true }) }))
                        .filter((entry) => entry.result.changed);
                      if (plan.length === 0) {
                        remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                          type: 'info',
                          title: t('aw-config-none-title', 'Nothing to remove', 'Rien à retirer'),
                          message: t('aw-config-none-message', 'This game carries no configuration written by AW Next.', "Ce jeu ne contient aucune configuration écrite par AW Next."),
                          noLink: true,
                        });
                        return;
                      }
                      const detail = plan
                        .flatMap(({ result }) =>
                          result.removed.map((r) => {
                            const what =
                              r.removed === 'folder'
                                ? t('aw-config-delete-folder', 'folder created by AW Next, deleted', 'dossier créé par AW Next, supprimé')
                                : r.removed === 'file'
                                  ? t('aw-config-delete-file', 'file deleted', 'fichier supprimé')
                                  : t('aw-config-keys-only', 'AW Next lines only', 'lignes AW Next uniquement');
                            return `${r.file}  (${what})`;
                          })
                        )
                        .join('\n');
                      const confirm = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                        type: 'warning',
                        title: t('aw-config-remove-title', "Remove AW Next's emulator configuration?", 'Retirer la configuration émulateur écrite par AW Next ?'),
                        message: t(
                          'aw-config-remove-message',
                          'Only the DLC section, switches and identity keys AW Next wrote are removed. Anything you or the repack set is kept, and a file is deleted only when nothing else is left in it.',
                          "Seuls la section DLC, les options et les clés d'identité écrites par AW Next sont retirées. Ce que vous ou le repack avez défini est conservé, et un fichier n'est supprimé que s'il ne reste rien d'autre dedans."
                        ),
                        detail,
                        buttons: [t('cancel', 'Cancel', 'Annuler'), t('aw-config-remove-button', 'Remove', 'Retirer')],
                        defaultId: 0,
                        cancelId: 0,
                        noLink: true,
                      });
                      if (confirm !== 1) return;
                      const roots = repairJournal.gbeRoots({ settingsDirs: plan.map(({ dir }) => dir), files: launchAppIdFiles(backupGame.gameDir) });
                      const removed = await journaledRepair(appid, 'remove-aw-config', roots, () =>
                        plan.reduce((count, { dir }) => count + awManagedConfig.strip(dir).removed.length, 0)
                      );
                      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                        type: 'info',
                        title: t('aw-config-removed-title', 'Configuration removed', 'Configuration retirée'),
                        message: t('aw-config-removed-message', 'Cleaned {count} file(s).', '{count} fichier(s) nettoyé(s).', { count: removed }),
                        detail,
                        noLink: true,
                      });
                    } catch (err) {
                      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                        type: 'error',
                        title: t('aw-config-remove-failed', 'Could not remove the configuration', 'Impossible de retirer la configuration'),
                        message: t('aw-config-remove-failed-message', "AW Next's configuration could not be removed from this game.", "La configuration d'AW Next n'a pas pu être retirée de ce jeu."),
                        detail: formatErr(err),
                      });
                    }
                  },
                })
              );
            }

            // Ubisoft installs use Uplay R1/R2, not the Steam GBE fix. A game with an existing setup
            // gets a RE-APPLY option even though the bulk scan stays conservative and refuses it, so a repack update or wrong appid stays fixable.
            const replacingCrack = !!(crackReplaceEligibility && crackReplaceEligibility.eligible);
            // A crack-labelled game whose folder already holds a GBE setup (SteamAutoCrack) gets the re-apply entry.
            const sceneGameSetup = crackReplaceEligibility?.existingFix?.kind === 'steam-settings' ? crackReplaceEligibility.existingFix : null;
            const gbeExistingFix = replacingCrack ? null : initialGbeEligibility.reason === 'existing-fix' ? initialGbeEligibility.existingFix : sceneGameSetup;
            // A release that loads its own renamed GBE build only needs its data repaired (Game health).
            const releaseRuntime = gbeExistingFix && gbeExistingFix.kind === 'proxied-runtime';
            if (!isLegitSteamOwned && !isNativeLauncher && !isUbisoftSource && !releaseRuntime && (initialGbeEligibility.eligible || gbeExistingFix || replacingCrack)) {
              emulatorMenu.append(new MenuItem({ type: 'separator' }));
              // Held so the antivirus dialog can re-run this entry itself; a package blocked by
              // security software is the one failure the user can act on and retry.
              let gbeInstallItem = null;
              emulatorMenu.append(
                new MenuItem({
                  icon: menuIcon('file-text.png'),
                  label: replacingCrack
                    ? t('replace-crack-menu', 'Replace the crack with the emulator fix…', 'Remplacer le crack par le fix émulateur…')
                    : (gbeExistingFix
                        ? localeText('contextMenu.reinstallGBE')
                        : localeText('contextMenu.installGBE')),
                  async click(menuItem) {
                    if (menuItem) gbeInstallItem = menuItem;
                    let fixRecord = null;
                    // Set once the first file may change: a failure before that left the game untouched.
                    let mutating = false;
                    try {
                      if (replacingCrack && !confirmCrackReplace(crackReplaceEligibility.crack)) return;
                      // Re-applying overwrites a setup that is already there, so it asks first and
                      // names what was found. The write path below backs everything up either way.
                      // An online-fix setup gets its own warning below instead, about online play.
                      if (gbeExistingFix && gbeExistingFix.name !== 'OnlineFix') {
                        const proceed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                          type: 'warning',
                          title: t('reapply-gbe-title', 'Re-apply the emulator fix?', 'Ré-appliquer le fix émulateur ?'),
                          message: t('reapply-gbe-message', 'This game already has a setup ({name}). Re-applying replaces it with a freshly generated one.', 'Ce jeu a déjà une configuration ({name}). La ré-appliquer la remplace par une configuration régénérée.', {
                            name: gbeExistingFix.name || '',
                          }),
                          detail: `${gbeExistingFix.path || ''}\n${t('reapply-gbe-detail', 'The current files are backed up first and can be restored from this same menu.', 'Les fichiers actuels sont sauvegardés au préalable et peuvent être restaurés depuis ce même menu.')}`,
                          buttons: [t('cancel', 'Cancel', 'Annuler'), t('reapply-gbe-button', 'Re-apply', 'Ré-appliquer')],
                          defaultId: 0,
                          cancelId: 0,
                          noLink: true,
                        });
                        if (proceed !== 1) return;
                      }
                      const game = gameList.find((g) => g.appid == appid);
                      const gameDir = await gameInstallDir(appid, game, {
                        title: t('select-install-folder-steam-api', "Select the game's install folder (where steam_api(64).dll should go)", "Sélectionne le dossier d'installation du jeu (où doit aller steam_api(64).dll)"),
                        buttonLabel: t('install-here', 'Install here', 'Installer ici'),
                      });
                      if (!gameDir) return;
                      if (!confirmOnlineFixReplace(gameDir)) return;

                      // Emulator setup is driven by the Settings → Emulator section: Regular DLL setup,
                      // optional Steamless pre-unpack, and whether to re-check GitHub for a newer GBE build.
                      const emuCfg = app.config?.emulator || {};
                      const forceUpdate = emuCfg.checkUpdates !== false;
                      const steamless = await chooseManualSteamless({ gameDir, game, emuCfg });
                      if (!steamless) return;

                      /*
                        Every download first, before a single file of the game changes (#195): the fix
                        once unpacked the exe with Steamless, then had its GBE archive blocked by the
                        antivirus and stopped with the exe already rewritten.
                      */
                      setGameBoxBusy(self, t('downloading-gbe-fork', 'Downloading GBE Fork…', 'Téléchargement de GBE Fork…'));
                      const dlls = await gbeInstaller.ensureEmulatorDlls({ cacheDir: appToolCaches.toolCacheDir(getUserDataPath(), 'gbeFork'), force: forceUpdate, log: debug });
                      let steamlessCli = null;
                      if (steamless.run) {
                        setGameBoxBusy(self, t('downloading-steamless', 'Downloading Steamless…', 'Téléchargement de Steamless…'));
                        steamlessCli = await require(path.join(appPath, 'parser/steamless.js')).ensureSteamless({ cacheDir: appToolCaches.toolCacheDir(getUserDataPath(), 'steamless'), log: debug });
                      }
                      const bypassDlls =
                        emuCfg.apiCheckBypass && steamless.hasSteamStub
                          ? await apiCheckBypass.ensureBypassDlls({ cacheDir: appToolCaches.toolCacheDir(getUserDataPath(), 'apiCheckBypass'), log: debug })
                          : null;

                      setGameBoxBusy(self, t('preparing', 'Preparing…', 'Préparation…'));
                      const readiness = await manualFixInterfacesReady({ gameDir, game, writableAppid });
                      if (!readiness.ready) {
                        debug.log(`[${appid}] emulator fix refused: no steam_interfaces.txt can be made (${readiness.reason})`);
                        remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                          type: 'warning',
                          title: (gbeInstallItem && gbeInstallItem.label) || '',
                          message: t(
                            'gh-switch-runtime-refused',
                            'This game cannot switch emulators safely. It is an older game that needs the list of its Steam interfaces, and the crack replaced the original Steam file that list is read from. The switch would stop the game from starting, so nothing was changed.',
                            "Ce jeu ne peut pas changer d'émulateur sans risque. C'est un jeu ancien qui a besoin de la liste de ses interfaces Steam, et le crack a remplacé le fichier Steam d'origine d'où elle est lue. Le changement empêcherait le jeu de démarrer, donc rien n'a été modifié."
                          ),
                          noLink: true,
                        });
                        return;
                      }

                      // Every write below goes into one undo record, which Game Health can take back,
                      // and which puts the game back at once should a later step fail.
                      mutating = true;
                      fixRecord = startRepairRecord(appid, 'emulator-fix', () => emulatorFixRoots({ gameDir, game, writableAppid, exePath: steamless.exePath }));

                      // 1a - Create a portable restore point before any write step, so the pre-fix
                      // steam_settings + steam_api(64).dll state can be undone from "Restore latest GBE/Goldberg backup".
                      setGameBoxBusy(self, t('backing-up-before-fix', 'Backing up before fix…', 'Sauvegarde avant fix…'));
                      const preFixBackup = createAutomaticGbeBackup({
                        appid,
                        gameDir,
                        steamSettings: game?.steamSettings,
                      });
                      const preFixBackupNote = preFixBackup && preFixBackup.backupDir
                        ? '\n\n' + t('n-nbackup-before-fix-nx', 'Backup before fix:\n{dir}', 'Sauvegarde avant fix:\n{dir}', { dir: preFixBackup.backupDir })
                        : '\n\n' + t('n-nbackup-before-fix-no-existing-steam-settings-steam-api-found', 'Backup before fix: no existing steam_settings / steam_api found.', 'Sauvegarde avant fix: aucun steam_settings / steam_api existant.');

                      // Apply a confident CrakFiles fix before the emulator repair.
                      let crackApplied = false;
                      let crackNote = '';
                      if ((app.config?.emulator || {}).autoApplyCrackFix !== false) {
                        try {
                          const crackFix = require(path.join(appPath, 'parser/crackFix.js'));
                          let arch = null;
                          let exe0 = null;
                          try {
                            const pe = require(path.join(appPath, 'util/pe.js'));
                            const emu0 = goldberg.detectEmulator(gameDir);
                            exe0 = exeDetect.detect(gameDir, game?.name || '', { dllPaths: emu0.dll });
                            if (exe0 && exe0.full) arch = pe.exeArch(exe0.full);
                          } catch {}
                          const gameNameCandidates = [game?.name, path.basename(gameDir || ''), exeDetect.exeBaseName(path.basename((exe0 && (exe0.full || exe0.name)) || ''))].filter(Boolean);
                          setGameBoxBusy(self, t('checking-community-crack', 'Checking community crack…', 'Recherche d’un crack communautaire…'));
                          const cf = await crackFix.applyBestFix({
                            cacheDir: appToolCaches.toolCacheDir(getUserDataPath(), 'crackfiles'),
                            gameName: game?.name || '',
                            gameNames: gameNameCandidates,
                            gameDir,
                            appid: writableAppid,
                            arch,
                            proxyFallback: (app.config?.emulator || {}).pixeldrainProxyFallback !== false,
                            log: debug,
                          });
                          if (cf && cf.applied) {
                            crackApplied = true;
                            // Written anywhere in the game, with its own copy of each file it overwrote.
                            repairJournal.note(
                              fixRecord,
                              (cf.files || []).map((rel) => ({ file: path.join(gameDir, rel), original: cf.backupDir ? path.join(cf.backupDir, rel) : null }))
                            );
                            crackNote = t(
                              'ncommunity-crack-x-applied-x-file-s',
                              '\nCommunity crack: "{name}" applied ({count} file(s))',
                              '\nCrack communautaire : « {name} » appliqué ({count} fichier(s))',
                              { name: cf.entry?.name, count: (cf.files || []).length }
                            );
                            debug.log(`[${appid}] CrakFiles (manual emu fix): applied "${cf.entry?.name}" via "${cf.matchedName || game?.name}" (${(cf.files || []).length} file(s))`);
                          } else if (cf && cf.skipped && cf.reason === 'already-applied') {
                            crackApplied = true;
                            crackNote = t('ncommunity-crack-x-already-applied', '\nCommunity crack: "{name}" already applied', '\nCrack communautaire : « {name} » déjà appliqué', { name: cf.entry?.name });
                            debug.log(`[${appid}] CrakFiles (manual emu fix): already applied "${cf.entry?.name}" via "${cf.matchedName || game?.name}"`);
                          } else if (cf && cf.reason === 'pixeldrain-unavailable') {
                            // A crack matched but pixeldrain rate-limited it (captcha/paid), so it can't
                            // be auto-fetched: note it for the user to grab manually, and let the emulator install proceed.
                            crackNote = t(
                              'ncommunity-crack-found-but-pixeldrain-rate-limited-captcha-requi',
                              '\nCommunity crack found but pixeldrain-rate-limited (captcha required) - download it manually: {url}',
                              '\nCrack communautaire trouvé mais limité par pixeldrain (captcha requis) - à télécharger à la main : {url}',
                              { url: cf.href || '' }
                            );
                            debug.log(`[${appid}] CrakFiles (manual emu fix): pixeldrain-unavailable (${cf.availability}) ${cf.href || ''}`);
                          } else {
                            debug.log(`[${appid}] CrakFiles (manual emu fix): nothing applied (${cf && cf.reason})`);
                          }
                        } catch (e) {
                          debug.log(`[${appid}] CrakFiles (manual emu fix) failed => ${formatErr(e)}`);
                        }
                      }

                      // 1b - with no real Steam appid yet, resolve one interactively via fuzzy name
                      // search and write it via repair below. Skipped silently when the name yields no candidates.
                      if (!writableAppid && game?.name) {
                        const candidates = await steamParser.findAppidCandidatesByName(game.name, 3);
                        if (candidates.length > 0) {
                          const labels = candidates.map((c) => `${c.name} (${c.appid})`);
                          const pick = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
                            type: 'question',
                            title: t('identify-game-title', 'Identify the game (Steam AppID)', 'Identifier le jeu (AppID Steam)'),
                            message: t('which-game-is-x', 'Which game is "{name}"?', 'Quel jeu est « {name} » ?', { name: game.name }),
                            detail: t('pick-the-match-to-write-the-correct-steam-appid-txt-correct-achi', 'Pick the match to write the correct steam_appid.txt (correct achievements + DLCs), or skip.', 'Choisis la correspondance pour écrire le bon steam_appid.txt (succès + DLC corrects), ou ignore.'),
                            buttons: [...labels, t('skip', 'Skip', 'Ignorer')],
                            defaultId: 0,
                            cancelId: labels.length,
                            noLink: true,
                          });
                          if (pick.response < candidates.length) writableAppid = candidates[pick.response].appid;
                        }
                      }

                      // 2 - detect where the dll currently lives. Both arches are handled: existing
                      // dll(s) are replaced in place; a folder with neither (fresh install) gets a 64-bit dll by default.
                      setGameBoxBusy(self, t('preparing', 'Preparing…', 'Préparation…'));
                      const emu = goldberg.detectEmulator(gameDir);
                      // The exe also decides which exe Steamless unpacks and which architecture goes in.
                      const runtimePlan = manualFixRuntimePlan({ gameDir, game, emu });
                      const detectedRuntimeExe = runtimePlan.exe;
                      const dllDirs = runtimePlan.dirs;

                      // Advanced steam_settings: shells out to generate_emu_config for deeper coverage,
                      // merged without clobbering AW's own files. Optional Steam login pulls anonymous-hidden data; returns a one-line note.
                      const runAdvanced = async (steamSettingsDirs) => {
                        if (emuCfg.steamSettingsMode !== 'advanced') return '';
                        if (!/^[0-9]+$/.test(String(writableAppid || ''))) {
                          return '\n' + t('diagnosis-advanced-data-skipped', 'Advanced data: skipped (no numeric AppID)', 'Données avancées : ignorées (AppID numérique absent)');
                        }
                        try {
                          setGameBoxBusy(self, t('advanced-data-generate-emu-config', 'Advanced data (generate_emu_config)…', 'Données avancées (generate_emu_config)…'));
                          const genEmu = require(path.join(appPath, 'parser/genEmuConfig.js'));
                          const tool = await genEmu.ensureGenerateEmuConfig({
                            cacheDir: appToolCaches.toolCacheDir(getUserDataPath(), 'emuConfig'),
                            preferredTag: dlls && dlls.tag ? dlls.tag : null,
                            log: debug,
                          });
                          let login = null;
                          if (emuCfg.login === 'steam') {
                            // Credentials saved in Settings → Emulator first. Without them, a sign-in the
                            // tool already saved is enough: only ask when there is neither (#125).
                            let user = emuCfg.loginAccountName || '';
                            let pass = emuCfg.loginPassword || '';
                            if (!genEmu.hasSavedSignIn(tool)) {
                              if (!user)
                                user = await promptText(
                                  t('steam-username-throwaway-account-only', 'Steam username:', 'Identifiant Steam :'),
                                  ''
                                );
                              if (user && !pass) pass = await promptText(t('steam-password', 'Steam password:', 'Mot de passe Steam :'), '', 'password');
                              if (!user || !pass) return '\n' + t('diagnosis-advanced-data-login-cancelled', 'Advanced data: login cancelled', 'Données avancées : connexion annulée');
                            }
                            login = { username: user, password: pass };
                          }
                          const onPrompt = (q) => promptText(`generate_emu_config - ${q}`);
                          const res = await genEmu.generate({ tool, appid: writableAppid, login, onPrompt, log: debug });
                          let added = 0;
                          for (const dir of steamSettingsDirs) added += genEmu.mergeIntoGame(res.steamSettings, dir).length;
                          try {
                            fs.rmSync(res.workDir, { recursive: true, force: true });
                          } catch {}
                          debug.log(`[${appid}] Advanced data: merged ${added} file(s) from generate_emu_config ${tool.tag || ''}`);
                          return (
                            '\n' +
                            t('diagnosis-advanced-data-merged', 'Advanced data: merged {count} extra file(s) (generate_emu_config {tag})', 'Données avancées : {count} fichier(s) supplémentaire(s) fusionné(s) (generate_emu_config {tag})', {
                              count: added,
                              tag: tool.tag || '',
                            })
                          );
                        } catch (e) {
                          // The note below reaches the diagnosis dialog, but nothing else recorded why
                          // the step ended - a timed-out run left the log showing only the launch line.
                          debug.log(`[${appid}] Advanced data failed => ${formatErr(e)}`);
                          return '\n' + t('diagnosis-advanced-data-failed', 'Advanced data: {error}', 'Données avancées : {error}', { error: e.message || e });
                        }
                      };

                      let drmNote = '';
                      // Read below (Steam API check bypass): only meaningful with a SteamStub-wrapped
                      // exe - see that block for why.
                      let hasSteamStub = false;

                      // SteamStub: strip it with Steamless so the plain DLL works (the SteamAutoCrack
                      // way), only when Settings or the user's answer above allowed it. No ColdClient
                      // fallback: if Steamless can't strip it, the plain DLL is still installed and the game may fail to launch.
                      try {
                        const pe = require(path.join(appPath, 'util/pe.js'));
                        // Skip DRM stripping when the community crack already replaced the runtime - a
                        // cracked exe is DRM-free, same call the auto flow makes.
                        hasSteamStub = !crackApplied && !!(detectedRuntimeExe && detectedRuntimeExe.full && pe.detectSteamStub(detectedRuntimeExe.full));
                        const shouldRunSteamless = !crackApplied && !!steamlessCli && !!(detectedRuntimeExe && detectedRuntimeExe.full);
                        if (!shouldRunSteamless && hasSteamStub && !steamless.run) {
                          drmNote = t('ndrm-steamstub-kept', '\nDRM: SteamStub left in place (Steamless is off); the plain DLL may not load', '\nDRM : SteamStub laissé en place (Steamless est désactivé) ; la DLL seule risque de ne pas charger');
                        }
                        if (shouldRunSteamless) {
                          const steamlessMod = require(path.join(appPath, 'parser/steamless.js'));
                          let stripped = false;
                          let reason = '';
                          try {
                            setGameBoxBusy(self, t('removing-drm', 'Removing DRM…', 'Retrait du DRM…'));
                            const r = await steamlessMod.stripDrm({ steamless: steamlessCli, exePath: detectedRuntimeExe.full, experimental: !!emuCfg.steamlessExperimental, log: debug });
                            stripped = !!(r && r.stripped);
                            reason = (r && r.reason) || '';
                          } catch (e) {
                            reason = e.message || String(e);
                            debug.log(`[${appid}] Steamless failed => ${e}`);
                          }
                          if (stripped) {
                            drmNote = t('ndrm-steamstub-removed-x', '\nDRM: SteamStub removed ({exe})', '\nDRM : SteamStub retiré ({exe})', { exe: path.basename(detectedRuntimeExe.full) });
                          } else if (hasSteamStub) {
                            drmNote = t('ndrm-steamstub-present-steamless-failed-x-the-plain-dll-may-not-', '\nDRM: SteamStub present, Steamless failed ({reason}); the plain DLL may not load', '\nDRM : SteamStub présent, Steamless a échoué ({reason}) ; la DLL seule risque de ne pas charger', { reason });
                          } else if (emuCfg.steamlessAutoUnpack) {
                            drmNote = t('ndrm-x', '\nDRM: {label}', '\nDRM : {label}', {
                              label: reason === 'no-steamstub' ? t('noSteamStub', 'no SteamStub', 'pas de SteamStub') : reason,
                            });
                          }
                        }
                      } catch (e) {
                        debug.log(`[${appid}] DRM auto-detect skipped => ${e}`);
                      }

                      // GBE/GSE setup requires steam_interfaces.txt generated from the original game
                      // steam_api DLL, run before replacing anything; on a repeated repair generateInterfaces prefers the original .bak.
                      const runtimeDirKeys = new Set(dllDirs.map((dir) => path.resolve(dir).toLowerCase()));
                      const placedDlls = require(path.join(appPath, 'util/unityLayout.js')).placeStraySetup(dllDirs);
                      const interfaceDlls = [...emu.dll, ...placedDlls].filter(
                        (file) => /^(steam_api(64)?\.dll|libsteam_api\.so)$/i.test(path.basename(file)) && runtimeDirKeys.has(path.resolve(path.dirname(file)).toLowerCase())
                      );
                      for (const dllPath of interfaceDlls) {
                        const dest = path.join(path.dirname(dllPath), 'steam_settings');
                        const interfaces = await gbeInstaller.generateInterfaces({ dllPath, steamSettings: dest, dlls, log: debug });
                        if (!interfaces.generated) debug.log(`[${writableAppid}] steam_interfaces.txt skipped (${interfaces.reason})`);
                      }

                      {
                        // Standalone (replace steam_api dll) - the only emulator-apply path
                        setGameBoxBusy(self, t('installing-the-dll', 'Installing the DLL…', 'Installation de la DLL…'));
                        const pe = require(path.join(appPath, 'util/pe.js'));
                        const missingArch = detectedRuntimeExe && detectedRuntimeExe.full ? pe.exeArch(detectedRuntimeExe.full) : 'x64';
                        // A native Linux game takes libsteam_api.so of its own architecture instead.
                        const nativeArch = detectedRuntimeExe && detectedRuntimeExe.full ? require(path.join(appPath, 'util/elf.js')).elfArch(detectedRuntimeExe.full) : null;
                        // Over a release's own dlls only those are replaced: nothing is seeded beside them.
                        const replaceOnly = Array.isArray(runtimePlan.replace) ? runtimePlan.replace : null;
                        const installResult = gbeInstaller.installDlls({
                          dllDirs,
                          dlls,
                          writeIfMissing: nativeArch || replaceOnly ? null : missingArch || 'x64',
                          nativeArch: replaceOnly ? null : nativeArch,
                          only: replaceOnly,
                          log: debug,
                        });
                        gbeInstaller.ensureTitleSetup({ appid: writableAppid, dirs: dllDirs, log: debug });
                        // Pre-create the save folder the installed build writes to, so the game is listed before its first launch.
                        try {
                          fs.mkdirSync(achievements.emulatorFixSaveFolder(writableAppid, emuCfg, gameDir), { recursive: true });
                        } catch (e) {
                          debug.log(`[${writableAppid}] could not pre-create the GBE save folder => ${e}`);
                        }
                        // A throw here reaches the catch below, which puts the whole fix back.
                        const replacedCrackNote = replacingCrack
                          ? await replaceCrackLeftovers({ game, gameDir, dirs: [gameDir, ...dllDirs, ...emu.dll.map((dll) => path.dirname(dll))], settingsDirs: dllDirs.map((dir) => path.join(dir, 'steam_settings')), backup: preFixBackup, writableAppid, emuCfg })
                          : '';
                        // Optional, opt-in: SteamAutoCrack's proxy-DLL bypass redirects steam_api64.dll
                        // to the pre-swap original on the exe's FIRST access, so a SteamStub integrity re-check sees the untouched DLL and passes.
                        // Windows loads a DLL once per process, so without that first-access redirect the GBE Fork DLL is never reached.
                        if (bypassDlls && hasSteamStub && detectedRuntimeExe && detectedRuntimeExe.full) {
                          try {
                            setGameBoxBusy(self, t('steam-api-check-bypass', 'Steam API check bypass…', 'Contournement du contrôle API Steam…'));
                            const rb = apiCheckBypass.applyBypass({ gameDir, exePath: detectedRuntimeExe.full, dlls: bypassDlls, log: debug });
                            debug.log(`[${writableAppid}] Steam API check bypass: ${rb.applied ? `applied (${rb.dll})` : `skipped (${rb.reason})`}`);
                          } catch (e) {
                            debug.log(`[${writableAppid}] Steam API check bypass failed => ${e}`);
                          }
                        }
                        setGameBoxBusy(self, t('configuring-achievements-dlcs', 'Configuring (achievements + DLCs)…', 'Configuration (succès + DLC)…'));
                        let repairedDirs = 0;
                        const diagnosisLines = [];
                        const repairErrors = [];
                        for (const dir of dllDirs) {
                          const result = await diagnoseGoldbergSetup({ game, gameDir: dir, autoRepair: true, showDialog: false });
                          if (result.repaired) repairedDirs++;
                          if (result.repaired && result.repaired.main && result.repaired.main.wentOnline) diagnosisLines.push(gameHealthOfflineTurnedOffLine());
                          if (result.repairError) repairErrors.push(`${dir}: ${result.repairError.message || result.repairError}`);
                          diagnosisLines.push(
                            t('diagnosis-dir-status-line', '{dir}: {status}', '{dir} : {status}', {
                              dir,
                              status: result.report.ok
                                ? t('diagnosis-dir-status-ok', 'ok', 'ok')
                                : t('diagnosis-dir-status-attention', 'needs attention', 'à vérifier'),
                            })
                          );
                        }
                        // A release can ship a complete achievement list and still no stats.json, so no
                        // stat-driven achievement ever unlocks. Filled in here whatever the diagnosis said.
                        try {
                          const community = await require(path.join(appPath, 'parser/statProgress.js')).fetchCommunityStats(writableAppid, { cacheDir: getUserDataPath() });
                          for (const dir of dllDirs) {
                            const added = goldberg.applyCommunityStats(path.join(dir, 'steam_settings'), community);
                            if (added.stats || added.progress) debug.log(`[${writableAppid}] ${dir}: declared ${added.stats} stat(s), ${added.progress} progress threshold(s)`);
                          }
                        } catch (e) {
                          debug.log(`[${writableAppid}] stats.json from games-infos-datas failed => ${e}`);
                        }
                        const regAdvNote = await runAdvanced(dllDirs.map((d) => path.join(d, 'steam_settings')));
                        const installedDlls = [...new Set(installResult.perDir.flatMap((d) => d.wrote))].join(', ') || 'steam_api64.dll';
                        remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                          type: 'info',
                          title: t('gbe-fork-installed', 'GBE Fork installed', 'GBE Fork installé'),
                          message: t('gbe-fork-installed-message', '{installed} installed to {count} location(s)', '{installed} installée(s) dans {count} emplacement(s)', {
                            installed: installedDlls,
                            count: installResult.installed,
                          }),
                          detail:
                            dllDirs.join('\n') +
                            '\n\n' +
                            t('diagnosis-version', 'Version: {version}', 'Version : {version}', {
                              version: dlls.tag || t('diagnosis-version-unknown', 'unknown', 'inconnue'),
                            }) +
                            (installResult.backedUp > 0
                              ? '\n' +
                                t('diagnosis-dlls-backed-up-locations', 'Existing dll(s) backed up as *.bak in {count} location(s)', 'Dll(s) existante(s) sauvegardée(s) en .bak dans {count} emplacement(s)', {
                                  count: installResult.backedUp,
                                })
                              : '') +
                            preFixBackupNote +
                            replacedCrackNote +
                            crackNote +
                            drmNote +
                            '\n\n' +
                            t('diagnosis-after-install', 'Diagnostic after install:', 'Diagnostic après installation :') +
                            '\n' +
                            diagnosisLines.join('\n') +
                            (repairedDirs > 0
                              ? '\n\n' +
                                t('diagnosis-auto-repaired-steam-settings', 'Auto-repaired steam_settings (schema + icons + DLCs) in {count} location(s)', 'steam_settings réparé automatiquement (schéma + icônes + DLC) dans {count} emplacement(s)', {
                                  count: repairedDirs,
                                })
                              : '') +
                            (repairErrors.length > 0
                              ? '\n' +
                                t('diagnosis-auto-repair-failed-for', 'Auto-repair failed for: {paths}', 'La réparation automatique a échoué pour : {paths}', {
                                  paths: repairErrors.join('; '),
                                })
                              : '') +
                            regAdvNote,
                          noLink: true,
                        });
                      }
                    } catch (err) {
                      // A step failed: whatever the fix had already written goes back before anything is reported.
                      failRepairRecord(fixRecord, err);
                      fixRecord = null;
                      debug.log(`[${appid}] emulator fix failed => ${formatErr(err)}`);
                      if (!(await reportEmulatorPackageBlocked(err, { retry: () => gbeInstallItem && setTimeout(() => gbeInstallItem.click(), 0) }))) {
                        remote.dialog.showMessageBoxSync({
                          type: 'error',
                          title: t('gbe-fork-install-failed', 'GBE Fork install failed', 'Échec de l\'installation de GBE Fork'),
                          message: t('could-not-download-or-install-gbe-fork', 'Could not download or install GBE Fork.', 'Impossible de télécharger ou d\'installer GBE Fork.'),
                          detail:
                            formatErr(err) +
                            (mutating ? rollbackNote(err) : '\n\n' + t('repair-nothing-changed', 'Nothing in the game folder was changed.', 'Rien n’a été modifié dans le dossier du jeu.')),
                        });
                      }
                    } finally {
                      endRepairRecord(fixRecord);
                      clearGameBoxBusy(self);
                    }
                  },
                })
              );

              // These advanced file-rewriting actions remain hidden for a manually-added library
              // entry. Its basic GBE diagnosis/config tools above are enough for an explicit opt-in.
              if (!isManualGame) emulatorMenu.append(
                new MenuItem({
                  icon: menuIcon('file-text.png'),
                  label: localeText('contextMenu.removeDRM'),
                  async click() {
                    try {
                      const game = gameList.find((g) => g.appid == appid);
                      const gameDir = await gameInstallDir(appid, game, {
                        title: t('select-game-install-folder', "Select the game's install folder", "Choisir le dossier d'installation du jeu"),
                      });
                      if (!gameDir) return;

                      // Detect the main game exe (name-aware); let the user override the guess.
                      const emu = goldberg.detectEmulator(gameDir);
                      const detected = exeDetect.detect(gameDir, game?.name || '', { dllPaths: emu.dll });
                      let exePath = detected && detected.full ? detected.full : null;

                      const confirm = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
                        type: 'question',
                        title: t('remove-steam-drm-steamless', 'Remove Steam DRM (Steamless)', 'Retirer le DRM Steam (Steamless)'),
                        message: exePath
                          ? t('remove-steamstub-from-x', 'Remove SteamStub from: {exe}?', 'Retirer le SteamStub de : {exe} ?', { exe: path.basename(exePath) })
                          : t('no-exe-detected-choose-one', 'No exe detected - choose one?', 'Aucun exe détecté - en choisir un ?'),
                        detail: t(
                          'steamless-detail',
                          'Modifies the game executable (the original is kept as .steamstub.bak). No effect if the game has no SteamStub DRM.',
                          "Modifie l'exécutable du jeu (l'original est conservé en .steamstub.bak). Sans effet si le jeu n'a pas de DRM SteamStub."
                        ),
                        buttons: [t('cancel', 'Cancel', 'Annuler'), t('choose-an-exe', 'Choose an .exe…', 'Choisir un .exe…'), t('remove-drm', 'Remove DRM', 'Retirer le DRM')],
                        defaultId: exePath ? 2 : 1,
                        cancelId: 0,
                        noLink: true,
                      });
                      if (confirm.response === 0) return;
                      if (confirm.response === 1) {
                        const picked = await remote.dialog.showOpenDialog(remote.getCurrentWindow(), {
                          title: t('select-game-executable', 'Select the game executable', "Choisir l'exécutable du jeu"),
                          defaultPath: gameDir,
                          filters: [{ name: 'Executable', extensions: ['exe'] }],
                          properties: ['openFile', 'dontAddToRecent'],
                        });
                        if (picked.canceled || !picked.filePaths || picked.filePaths.length === 0) return;
                        exePath = picked.filePaths[0];
                      }
                      if (!exePath) return;

                      setGameBoxBusy(self, t('downloading-steamless', 'Downloading Steamless…', 'Téléchargement de Steamless…'));
                      const steamlessMod = require(path.join(appPath, 'parser/steamless.js'));
                      const cli = await steamlessMod.ensureSteamless({ cacheDir: appToolCaches.toolCacheDir(getUserDataPath(), 'steamless'), log: debug });
                      setGameBoxBusy(self, t('removing-drm', 'Removing DRM…', 'Retrait du DRM…'));
                      // The exe's folder, one level: the rewritten exe comes back from its .steamstub.bak.
                      const result = await journaledRepair(appid, 'remove-drm', repairJournal.gbeRoots({ runtimeDirs: [path.dirname(exePath)] }), () =>
                        steamlessMod.stripDrm({ steamless: cli, exePath, log: debug })
                      );

                      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                        type: result.stripped ? 'info' : 'warning',
                        title: t('steamless', 'Steamless'),
                        message: result.stripped
                          ? t('steamstub-drm-removed', 'SteamStub DRM removed.', 'DRM SteamStub retiré.')
                          : result.reason === 'no-steamstub'
                          ? t('no-steamstub-drm-detected-exe-left-unchanged', 'No SteamStub DRM detected - exe left unchanged.', 'Aucun DRM SteamStub détecté - exe inchangé.')
                          : t('drm-removal-failed', 'DRM removal failed.', 'Échec du retrait du DRM.'),
                        detail:
                          path.basename(exePath) +
                          (result.stripped ? `\n${t('original-kept-as', 'Original kept as:', 'Original conservé :')} ${path.basename(result.backup)}` : '') +
                          (result.reason && result.reason !== 'no-steamstub' && result.reason !== 'unpacked' ? `\n${result.reason}` : '') +
                          `\n\nSteamless ${cli.tag || ''}`,
                        noLink: true,
                      });
                    } catch (err) {
                      remote.dialog.showMessageBoxSync({
                        type: 'error',
                        title: t('steamless-failed', 'Steamless failed', 'Échec de Steamless'),
                        message: t('could-not-remove-the-steam-drm', 'Could not remove the Steam DRM.', 'Impossible de retirer le DRM Steam.'),
                        detail: `${err}`,
                      });
                    } finally {
                      clearGameBoxBusy(self);
                    }
                  },
                })
              );

              if (!isManualGame) appendCrackFixItem();
            }
            }

            // Ubisoft/uPlay counterpart of the GBE Fork block above: maps to the Steam equivalent,
            // writes the Uplay R1/R2 achievements_schema.json, and redirects saves into %AppData%\GSE Saves\<steamAppid>.
            if (isUplayR2Source) {
              if (emulatorMenu.items.length) {
                emulatorMenu.append(new MenuItem({ type: 'separator' }));
              }

              const diagnoseUplayR2Setup = async ({ game, gameDir, showDialog = true }) => {
                const identity = uplayR2.resolveGameIdentity({ ...game, appid, gameDir }, appid);
                const report = uplayR2.diagnose({ gameDir, appid, name: game?.name, mapping: identity.mapping });
                if (showDialog) {
                  const lines = [];
                  lines.push(
                    report.mapping
                      ? t('diagnosis-steam-appid', 'Steam AppID: {appid} ({name})', 'Steam AppID : {appid} ({name})', {
                          appid: report.mapping.steam_appid,
                          name: report.mapping.steam_name,
                        })
                      : t('diagnosis-steam-appid-not-resolved', 'Steam AppID: not resolved', 'Steam AppID : non résolu')
                  );
                  lines.push('');
                  for (const issue of report.issues) lines.push(`[${issue.level}] ${issue.code}: ${issue.message}`);
                  remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                    type: report.ok ? 'info' : 'warning',
                    title: t('uplay-r2-diagnosis-title', 'Uplay R1/R2 diagnosis - {gameName}', 'Diagnostic Uplay R1/R2 - {gameName}', { gameName: game?.name || appid }),
                    message: report.ok
                      ? t('setupLooksValid', 'Setup looks valid.', 'La configuration semble valide.')
                      : t('problemsWereDetected', 'Problems were detected.', 'Des problèmes ont été détectés.'),
                    detail: lines.join('\n'),
                    noLink: true,
                  });
                }
                return report;
              };

              emulatorMenu.append(
                new MenuItem({
                  icon: menuIcon('file-text.png'),
                  label: t('apply-emulator-fix-uplay-r2', 'Apply the Ubisoft achievement fix…', 'Appliquer le correctif de succès Ubisoft…'),
                  async click() {
                    try {
                      const game = gameList.find((g) => g.appid == appid);
                      const gameDir = await gameInstallDir(appid, game, {
                        title: t('select-install-folder-uplay-r2-loader', "Select the game's install folder (where the Uplay R1/R2 loader .dll should go)", "Sélectionne le dossier d'installation du jeu (où doit aller la .dll du loader Uplay R1/R2)"),
                        buttonLabel: t('install-here', 'Install here', 'Installer ici'),
                      });
                      if (!gameDir) return;
                      if (!confirmOnlineFixReplace(gameDir)) return;

                      await applyUplayR2Repair({ game, gameDir, appid, box: self, interactive: true, showResult: true });
                    } catch (err) {
                      // Same as the Game Health path: an antivirus quarantine gets its own explanation.
                      if (await reportEmulatorPackageBlocked(err)) return;
                      remote.dialog.showMessageBoxSync({
                        type: 'error',
                        title: t('uplay-r2-install-failed', 'Uplay R1/R2 install failed', 'Échec de l\'installation de Uplay R1/R2'),
                        message: t('could-not-install-or-configure-goldberg-uplay-r2', 'Could not install or configure Goldberg Uplay R1/R2.', 'Impossible d\'installer ou de configurer Goldberg Uplay R1/R2.'),
                        detail: formatErr(err),
                      });
                    } finally {
                      clearGameBoxBusy(self);
                    }
                  },
                })
              );

              // The achievement proxy: removable whenever it is in place, offered only while Settings turns it on.
              {
                const proxyDir = ctxGame?.gameDir;
                const proxyInstalled = uplayProxyInstalled(proxyDir);
                if (proxyInstalled || uplayProxyCanOffer(proxyDir)) {
                  emulatorMenu.append(
                    new MenuItem({
                      icon: menuIcon('file-text.png'),
                      label: proxyInstalled
                        ? `${t('gh-action-remove-uplay-proxy', 'Remove the achievement proxy', 'Retirer le proxy de succès')}…`
                        : `${t('gh-action-install-uplay-proxy', 'Set up the achievement proxy', 'Installer le proxy de succès')}…`,
                      async click() {
                        try {
                          const game = gameList.find((g) => g.appid == appid);
                          if (proxyInstalled) await removeUplayProxy({ gameDir: proxyDir });
                          else await applyUplayProxy({ game, gameDir: proxyDir, appid, box: self });
                        } catch (err) {
                          debug.error(`[${appid}] achievement proxy failed => ${formatErr(err)}`);
                          reportUplayProxyFailure(err);
                        } finally {
                          clearGameBoxBusy(self);
                        }
                      },
                    })
                  );
                }
              }

              emulatorMenu.append(
                new MenuItem({
                  icon: menuIcon('file-text.png'),
                  label: t('diagnose-uplay-r2-setup', 'Diagnose Uplay R1/R2 setup', 'Diagnostiquer la configuration Uplay R1/R2'),
                  async click() {
                    try {
                      const game = gameList.find((g) => g.appid == appid);
                      const gameDir = await gameInstallDir(appid, game, {
                        title: t('select-install-folder-uplay-r2-loader-diagnose', "Select the game's install folder (where the Uplay R1/R2 loader .dll is)", "Sélectionne le dossier d'installation du jeu (où se trouve la .dll du loader Uplay R1/R2)"),
                        buttonLabel: t('diagnose', 'Diagnose', 'Diagnostiquer'),
                      });
                      if (!gameDir) return;
                      await diagnoseUplayR2Setup({ game, gameDir });
                    } catch (err) {
                      remote.dialog.showMessageBoxSync({ type: 'error', title: t('diagnose-failed', 'Diagnose failed', 'Échec du diagnostic'), message: t('could-not-diagnose-the-uplay-r2-setup', 'Could not diagnose the Uplay R1/R2 setup.', 'Impossible de diagnostiquer la configuration Uplay R1/R2.'), detail: `${err}` });
                    }
                  },
                })
              );

              emulatorMenu.append(
                new MenuItem({
                  icon: menuIcon('steam.png'),
                  label: t('identify-game-title', 'Identify the game (Steam AppID)', 'Identifier le jeu (AppID Steam)'),
                  async click() {
                    try {
                      const game = gameList.find((g) => g.appid == appid);
                      const gameDir = await gameInstallDir(appid, game, {
                        title: t('select-game-install-folder', "Select the game's install folder", "Choisir le dossier d'installation du jeu"),
                      });
                      if (!gameDir) return;
                      await replaceUplayR2SteamMapping({ game, gameDir, appid, box: self });
                    } catch (err) {
                      remote.dialog.showMessageBoxSync({
                        type: 'error',
                        title: t('identify-game-title', 'Identify the game (Steam AppID)', 'Identifier le jeu (AppID Steam)'),
                        message: t(
                          'the-uplay-r2-fix-needs-the-steam-version-of-the-game-to-fetch-th',
                          'The Uplay R1/R2 fix needs the Steam version of the game to fetch the achievement schema.',
                          'Le fix Uplay R1/R2 a besoin de la version Steam du jeu pour récupérer le schéma des succès.'
                        ),
                        detail: formatErr(err),
                      });
                    } finally {
                      clearGameBoxBusy(self);
                    }
                  },
                })
              );

              // Undo the last fix: every Uplay R1/R2 repair snapshots the schema + ini files it
              // overwrites, but nothing read those back until this entry. Only offered when a snapshot exists.
              {
                const restoreDir = ctxGame?.gameDir;
                if (latestUplayR2Backup(restoreDir)) {
                  emulatorMenu.append(
                    new MenuItem({
                      icon: menuIcon('redo-alt.png'),
                      label: t('restore-uplay-r2-config', 'Restore the previous Uplay R1/R2 configuration…', 'Restaurer la configuration Uplay R1/R2 précédente…'),
                      async click() {
                        await restoreUplayR2Backup(restoreDir, appid);
                      },
                    })
                  );
                }
              }

              // A cracked Ubisoft game is exactly what the CrakFiles list is full of, and the entry
              // needs nothing Steam-specific - it was simply unreachable from this branch.
              appendCrackFixItem();

              if (ubisoftTools.steamAppid || ubisoftTools.uplayId) emulatorMenu.append(new MenuItem({ type: 'separator' }));
              if (ubisoftTools.steamAppid) {
                emulatorMenu.append(
                  new MenuItem({
                    label: `${t('copy-steam-appid', 'Copy Steam AppID', 'Copier l’AppID Steam')} (${ubisoftTools.steamAppid})`,
                    click() {
                      copyText(ubisoftTools.steamAppid);
                    },
                  })
                );
              }
              if (ubisoftTools.uplayId) {
                emulatorMenu.append(
                  new MenuItem({
                    label: `${t('copy-ubisoft-product-id', 'Copy Ubisoft product ID', 'Copier l’ID produit Ubisoft')} (${ubisoftTools.uplayId})`,
                    click() {
                      copyText(ubisoftTools.uplayId);
                    },
                  })
                );
              }
            }

            // GOG UniverseLAN: the files in the game's own folder are the gate (mirrors the Ubisoft block
            // above), not the tile's source label, so a manually-added cracked GOG install qualifies the
            // same as an already-repaired one.
            {
              const universeLanTarget = gogFixTarget(appid, ctxGame);
              if (universeLanTarget) {
                if (emulatorMenu.items.length) emulatorMenu.append(new MenuItem({ type: 'separator' }));
                emulatorMenu.append(
                  new MenuItem({
                    icon: menuIcon('file-text.png'),
                    label: t('apply-emulator-fix-gog-universelan', 'Apply the GOG achievement fix (UniverseLAN)…', 'Appliquer le correctif de succès GOG (UniverseLAN)…'),
                    async click() {
                      setGameBoxBusy(self, t('applying-universelan-fix', 'Applying the UniverseLAN fix…', 'Application du correctif UniverseLAN…'));
                      try {
                        await applyGogUniverseLanFix(appid, universeLanTarget);
                        app.onStart();
                      } catch (err) {
                        reportUniverseLanFailure(err);
                      } finally {
                        clearGameBoxBusy(self);
                      }
                    },
                  })
                );
              }
            }
          }

          // Folders and links are not Steam-specific, so console games get them too (the PS4/PS3/Xenia
          // link branches below were unreachable while this sat in the PC-only block). Install folder
          // first, when AW resolved one (Goldberg/GBE scan or name-based folder match).
          const gameForDir = gameList.find((g) => g.appid == appid);
          if (gameForDir?.gameDir && fs.existsSync(gameForDir.gameDir)) {
            folderMenu.append(
              new MenuItem({
                icon: menuIcon('folder-open.png'),
                label: localeText('contextMenu.openInstallLocation'),
                click() {
                  remote.shell.openPath(gameForDir.gameDir);
                },
              })
            );
          }

          // Keeps the top-level menu short while retaining useful maintenance paths. Some sources
          // point at the save FILE itself, so reveal it rather than trying to open a file as a folder.
          const revealDataPath = (target) => {
            try {
              if (!fs.existsSync(target)) return;
              if (fs.statSync(target).isDirectory()) remote.shell.openPath(target);
              else remote.shell.showItemInFolder(target);
            } catch (err) {
              debug.error(err);
            }
          };
          // A merged card can have several sources. Keep each real source available in one
          // submenu instead of silently picking a fallback or filling the parent menu with paths.
          const seenDataPaths = new Set();
          // extraDataFolders: shown here only, never a reset or crack-replace target (parser/achievements.js).
          const dataPaths = [
            ...(gameForDir?.dataPaths?.length ? gameForDir.dataPaths : [{ source: '', path: gameForDir?.dataPath }]),
            ...(gameForDir?.extraDataFolders || []),
          ].filter(
            (entry) => {
              if (!entry.path || seenDataPaths.has(entry.path) || !fs.existsSync(entry.path)) return false;
              seenDataPaths.add(entry.path);
              return true;
            }
          );
          if (dataPaths.length) {
            const dataMenu = new Menu();
            const segments = (folderPath) => folderPath.replace(/[\\/]+$/, '').split(/[\\/]/).filter(Boolean);
            const rootOf = (folderPath) => segments(folderPath).slice(-2)[0] || segments(folderPath).pop() || folderPath;
            const labels = dataPaths.map((entry) => entry.source || rootOf(entry.path));
            const labelCounts = labels.reduce((counts, label) => counts.set(label, (counts.get(label) || 0) + 1), new Map());
            dataPaths.forEach((entry, index) => {
              const label = labels[index];
              dataMenu.append(
                new MenuItem({
                  icon: menuIcon('folder-open.png'),
                  label: labelCounts.get(label) > 1 ? `${label} - ${rootOf(entry.path)}` : label,
                  click: () => revealDataPath(entry.path),
                })
              );
            });
            dataMenu.append(new MenuItem({ type: 'separator' }));
            dataMenu.append(
              new MenuItem({
                label: t('copy-achievement-data-path', 'Copy achievement data path', 'Copier le chemin des données de succès'),
                click() {
                  copyText(dataPaths.map((entry) => entry.path).join('\r\n'));
                },
              })
            );
            folderMenu.append(
              new MenuItem({
                icon: menuIcon('folder-open.png'),
                label: t('achievement-data-folders', 'Achievement data', 'Données de succès'),
                submenu: dataMenu,
              })
            );
          }

          // These are the Steam schema and icon caches; console parsers read their own trophy files and
          // never write there, so the entries would open nothing for them.
          if (!isConsoleSystem) {
            const cacheMenu = new Menu();
            cacheMenu.append(
              new MenuItem({
                icon: menuIcon('folder-open.png'),
                label: localeText('contextMenu.openIconCache'),
                click() {
                  remote.shell.openPath(appIconCacheDir(getUserDataPath(), catalogAppid || appid));
                },
              })
            );
            cacheMenu.append(
              new MenuItem({
                icon: menuIcon('folder-open.png'),
                label: localeText('contextMenu.openDbCache'),
                click() {
                  remote.shell.showItemInFolder(
                    path.join(getUserDataPath(), 'steam_cache', 'schema', `${app.config.achievement.lang}`, `${catalogAppid || appid}.db`)
                  );
                },
              })
            );
            folderMenu.append(
              new MenuItem({
                icon: menuIcon('folder-open.png'),
                label: t('cache-folders', 'Caches', 'Caches'),
                submenu: cacheMenu,
              })
            );
          }

          // Catalog links use the mapped Steam appid for Ubisoft records (including namespaced
          // uplay-<productId> official entries); util/gameLinks.js never emits a URL with a local id.
          // The game page's "Help and links" shows the same list.
          const linkGame = gameList.find((g) => g.appid == appid);
          let guidesStarted = false;
          for (const link of helpLinks({ catalogAppid, name: linkGame && linkGame.name, source: linkGame && linkGame.source, manual: isManualGame })) {
            // Guides sit below the store and wiki pages, set apart by a line.
            if (link.kind === 'guide' && !guidesStarted) {
              guidesStarted = true;
              if (linkMenu.items.length) linkMenu.append(new MenuItem({ type: 'separator' }));
            }
            linkMenu.append(
              new MenuItem({
                icon: menuIcon('globe.png'),
                label: link.label,
                click() {
                  openHelpLink(link);
                },
              })
            );
          }

          // Uninstall (opt-in via Settings > General): Steam only when the client confirms the AppID,
          // otherwise a real local uninstaller or recoverable Recycle Bin removal. Removing the AW entry stays separate.
          if (app.config?.general?.uninstallContextMenu !== false) {
            const uninstallGame = gameList.find((g) => g.appid == appid);
            // A ROM's folder is wherever the file was saved, Downloads often: only the file itself goes.
            const uninstallRom = uninstallGame && uninstallGame.romPath ? uninstallGame.romPath : null;
            const uninstallDir =
              !uninstallRom && uninstallGame && uninstallGame.gameDir && fs.existsSync(uninstallGame.gameDir)
                ? path.resolve(uninstallGame.gameDir)
                : null;
            const uninstallMenu = new Menu();
            let uninstallEntries = 0;

            // 1) Steam client uninstall (steam://uninstall/<appid>): offered for real Steam-owned
            //    games, or any numeric AppID the Steam client confirms installed (covers GreenLuma-style libraries too).
            const steamUrl = uninstall.steamUninstallUrl(catalogAppid);
            if (steamUrl) {
              const steamInfo = uninstall.getSteamUninstallInfo(catalogAppid);
              if (isLegitSteamOwned || steamInfo.installed === true) {
                uninstallMenu.append(
                  new MenuItem({
                    icon: menuIcon('steam.png'),
                    label: localeText('contextMenu.uninstallViaSteam'),
                    async click() {
                      const gameName = gameList.find((g) => g.appid == appid)?.name || String(appid);
                      const confirm = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
                        type: 'warning',
                        title: t('uninstall-via-steam', 'Uninstall via Steam', 'Désinstaller via Steam'),
                        message: t('uninstall-x-via-steam', 'Uninstall "{name}" via Steam?', 'Désinstaller « {name} » via Steam ?', { name: gameName }),
                        detail: t(
                          'steam-uninstall-detail',
                          "Steam will remove the game's local files. You can reinstall it later from your library.",
                          'Steam supprimera les fichiers locaux du jeu. Tu pourras le réinstaller plus tard depuis ta bibliothèque.'
                        ),
                        buttons: [t('cancel', 'Cancel', 'Annuler'), t('uninstall', 'Uninstall', 'Désinstaller')],
                        defaultId: 1,
                        cancelId: 0,
                        noLink: true,
                      });
                      if (confirm.response !== 1) return;
                      try {
                        await remote.shell.openExternal(steamUrl);
                      } catch (err) {
                        remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                          type: 'error',
                          title: t('steam-uninstall-failed', 'Steam uninstall failed', 'Échec de la désinstallation Steam'),
                          message: t('steam-uninstall-open-failed', 'Could not open Steam to uninstall this game.', "Impossible d'ouvrir Steam pour désinstaller ce jeu."),
                          detail: formatErr(err),
                        });
                        return;
                      }
                      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                        type: 'info',
                        title: t('steam-opened', 'Steam opened', 'Steam ouvert'),
                        message: t('steam-will-handle-the-uninstall-the-game-list-will-refresh-autom', 'Steam will handle the uninstall. The game list will refresh automatically.', 'Steam va gérer la désinstallation. La liste se rafraîchira automatiquement.'),
                        noLink: true,
                      });
                      if (uninstallDir) {
                        pollUninstallCompletion({ appid: catalogAppid, gameDir: uninstallDir, mode: 'steam' });
                      } else {
                        // No local folder to watch and the registry may be unavailable:
                        // give Steam a moment, then refresh once.
                        setTimeout(() => app.onStart(), 12000);
                      }
                    },
                  })
                );
                uninstallEntries++;
              }
            }

            // 2) Local uninstaller / folder removal - never for legit Steam games
            //    (Steam owns those files and should be the one removing them).
            if (uninstallDir && !isLegitSteamOwned) {
              const local = uninstall.findLocalUninstaller(uninstallDir);
              if (local) {
                uninstallMenu.append(
                  new MenuItem({
                    icon: menuIcon('file-text.png'),
                    label: localeText('contextMenu.runUninstaller'),
                    async click() {
                      const gameName = gameList.find((g) => g.appid == appid)?.name || String(appid);
                      const confirm = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
                        type: 'warning',
                        title: t('uninstall-game', 'Uninstall game', 'Désinstaller le jeu'),
                        message: t('uninstall-x-with-x', 'Uninstall "{name}" with {uninstaller}?', 'Désinstaller « {name} » avec {uninstaller} ?', { name: gameName, uninstaller: local.name }),
                        detail:
                          uninstallDir +
                          '\n\n' +
                          t(
                            'n-nno-reliable-silent-mode-was-detected-follow-the-uninstaller-p',
                            'The uninstaller opens its own window: follow its prompts.',
                            'Le désinstalleur ouvre sa propre fenêtre : suis ses invites.'
                          ),
                        buttons: [t('cancel', 'Cancel', 'Annuler'), t('uninstall', 'Uninstall', 'Désinstaller')],
                        defaultId: 1,
                        cancelId: 0,
                        noLink: true,
                      });
                      if (confirm.response !== 1) return;
                      // The tile stays busy while the uninstaller works, so a long uninstall reads as work in
                      // progress instead of a click that did nothing.
                      setGameBoxBusy(self, t('uninstalling-game', 'Uninstalling…', 'Désinstallation…'));
                      const uninstallFailed = (err) => {
                        debug.warn(`[uninstall] ${local.file} => ${formatErr(err)}`);
                        clearGameBoxBusy(self);
                        remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                          type: 'error',
                          title: t('launch-failed', 'Launch failed', 'Échec du lancement'),
                          message: t('could-not-launch-the-uninstaller', 'Could not launch the uninstaller.', 'Impossible de lancer le désinstalleur.'),
                          detail: formatErr(err),
                        });
                      };
                      const uninstallStarted = () => {
                        remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                          type: 'info',
                          title: t('uninstall-started', 'Uninstall started', 'Désinstallation lancée'),
                          message: t('the-uninstaller-was-started-the-game-list-will-refresh-automatic', 'The uninstaller was started. The game list will refresh automatically.', 'Le désinstalleur a été lancé. La liste se rafraîchira automatiquement.'),
                          noLink: true,
                        });
                        pollUninstallCompletion({ appid, gameDir: uninstallDir, mode: 'local' });
                      };
                      // spawn() is CreateProcess, which refuses an uninstaller whose manifest asks for administrator
                      // (EACCES) even though it runs fine from Explorer. ShellExecute honours the manifest and raises
                      // the UAC prompt, so that failure retries through it. There is no exit code on that path: the
                      // folder poll is what notices the uninstall finished.
                      const uninstallViaShell = async (error) => {
                        if (process.platform !== 'win32' || !windowsShellLaunch.isElevationLikeError(error)) {
                          uninstallFailed(error);
                          return;
                        }
                        const viaShell = await ipcRenderer.invoke('launch-game-via-shell', {
                          executable: local.file,
                          args: local.args.map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg)).join(' '),
                          workingDirectory: uninstallDir,
                          elevate: false,
                        });
                        clearGameBoxBusy(self);
                        if (viaShell && viaShell.ok) {
                          uninstallStarted();
                          return;
                        }
                        // A dismissed UAC prompt is a decision, not a failure: nothing ran, nothing to report.
                        if (viaShell && viaShell.declined) return;
                        uninstallFailed((viaShell && viaShell.error) || error);
                      };
                      let child;
                      try {
                        child = spawn(local.file, local.args, { cwd: uninstallDir, detached: true, stdio: 'ignore' });
                      } catch (err) {
                        await uninstallViaShell(err);
                        return;
                      }
                      child.on('error', (err) => {
                        uninstallViaShell(err);
                      });
                      // Refresh once the uninstaller exits, and clear the stub it was told to leave behind.
                      child.on('exit', (code) => {
                        if (code === 0) uninstall.cleanupUninstallerLeftovers(local);
                        clearGameBoxBusy(self);
                        setTimeout(() => app.onStart(), 1500);
                      });
                      child.unref();
                      // No pid means the spawn was refused (an elevation-only uninstaller, most often):
                      // the 'error' handler above takes over, so nothing is announced as started here.
                      if (child.pid) uninstallStarted();
                    },
                  })
                );
                uninstallEntries++;
              } else if (uninstall.isSafeTrashTarget(uninstallDir)) {
                uninstallMenu.append(
                  new MenuItem({
                    icon: menuIcon('folder-open.png'),
                    label: localeText('contextMenu.deleteFolder'),
                    async click() {
                      const gameName = gameList.find((g) => g.appid == appid)?.name || String(appid);
                      const confirm = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
                        type: 'warning',
                        title: t('delete-game-folder', 'Delete game folder', 'Supprimer le dossier du jeu'),
                        message: t('move-x-s-folder-to-the-recycle-bin', 'Move "{name}"\'s folder to the Recycle Bin?', 'Déplacer le dossier de « {name} » vers la Corbeille ?', { name: gameName }),
                        detail:
                          uninstallDir +
                          '\n\n' +
                          t(
                            'n-nno-uninstaller-was-found-in-this-folder-the-files-will-be-mov',
                            'No uninstaller was found in this folder. The files will be moved to the Recycle Bin (recoverable).',
                            'Aucun désinstalleur n’a été trouvé dans ce dossier. Les fichiers seront déplacés vers la Corbeille (récupérables).'
                          ),
                        buttons: [t('cancel', 'Cancel', 'Annuler'), t('delete', 'Delete', 'Supprimer')],
                        // Cancel is the default: Enter on a dialog nobody read must not delete a
                        // game folder. Deleting takes a deliberate click.
                        defaultId: 0,
                        cancelId: 0,
                        noLink: true,
                      });
                      if (confirm.response !== 1) return;
                      // Moving a game folder to the Recycle Bin takes as long as the folder is big;
                      // the same spinner the emulator fix uses shows the work started and is still going.
                      setGameBoxBusy(self, t('deleting-game-folder', 'Moving to the Recycle Bin…', 'Déplacement vers la Corbeille…'));
                      const removal = await ipcRenderer.invoke('delete-game-folder', { dir: uninstallDir });
                      clearGameBoxBusy(self);
                      if (!removal || !removal.ok) {
                        /*
                          Windows says "Failed to perform delete operation" and nothing else, whatever the
                          reason. The main process looked the folder over, so the file still open is named
                          here, and the two ways out of the failure are on the dialog: do it by hand in
                          Explorer, or delete for good when the Recycle Bin is what is refusing.
                        */
                        const reason = removal && removal.busy
                          ? t(
                              'delete-blocked-by-open-file',
                              'A file in this folder is still open: {file}\nClose the game and its launcher, then try again.',
                              'Un fichier de ce dossier est encore ouvert : {file}\nFerme le jeu et son lanceur, puis réessaie.',
                              { file: removal.busy }
                            )
                          : removal && removal.denied
                            ? t(
                                'delete-blocked-by-permissions',
                                'This file is not writable by your account: {file}\nDeleting the folder needs administrator rights.',
                                'Ce fichier n’est pas modifiable par ton compte : {file}\nLa suppression du dossier demande des droits administrateur.',
                                { file: removal.denied }
                              )
                            : t(
                                'delete-recycle-bin-refused',
                                'Windows refused to recycle this folder. That happens when a file is still open, when the drive has no Recycle Bin (a removable or network drive), or when the folder is too big for it.',
                                'Windows a refusé de mettre ce dossier à la Corbeille. Cela arrive quand un fichier est encore ouvert, quand le disque n’a pas de Corbeille (disque amovible ou réseau), ou quand le dossier est trop gros pour elle.'
                              );
                        const choice = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                          type: 'error',
                          title: t('delete-failed', 'Delete failed', 'Échec de la suppression'),
                          message: t('could-not-move-the-folder-to-the-recycle-bin', 'Could not move the folder to the Recycle Bin.', 'Impossible de déplacer le dossier vers la Corbeille.'),
                          detail: [
                            uninstallDir,
                            '',
                            reason,
                            '',
                            t(
                              'delete-permanently-detail',
                              'A permanent delete skips the Recycle Bin: the files cannot be restored.',
                              'Une suppression définitive ignore la Corbeille : les fichiers ne pourront pas être restaurés.'
                            ),
                          ].join('\n'),
                          buttons: [
                            t('cancel', 'Cancel', 'Annuler'),
                            t('gh-action-open-folder', 'Open the game folder', 'Ouvrir le dossier du jeu'),
                            t('delete-permanently', 'Delete permanently', 'Supprimer définitivement'),
                          ],
                          defaultId: 0,
                          cancelId: 0,
                          noLink: true,
                        });
                        if (choice === 1) {
                          remote.shell.openPath(uninstallDir);
                          return;
                        }
                        if (choice !== 2) return;
                        setGameBoxBusy(self, t('uninstalling-game', 'Uninstalling…', 'Désinstallation…'));
                        const forced = await ipcRenderer.invoke('delete-game-folder', { dir: uninstallDir, permanent: true });
                        clearGameBoxBusy(self);
                        if (!forced || !forced.ok) {
                          remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                            type: 'error',
                            title: t('delete-failed', 'Delete failed', 'Échec de la suppression'),
                            message: t('could-not-delete-the-folder', 'Could not delete the folder.', 'Impossible de supprimer le dossier.'),
                            detail: [uninstallDir, '', (forced && forced.error) || ''].join('\n'),
                          });
                          return;
                        }
                      }
                      app.onStart();
                    },
                  })
                );
                uninstallEntries++;
              }
            }

            if (uninstallRom && uninstall.isSafeRomTarget(uninstallRom)) {
              uninstallMenu.append(
                new MenuItem({
                  icon: menuIcon('file-text.png'),
                  label: t('move-rom-to-recycle-bin', 'Move the ROM to the Recycle Bin…', 'Mettre la ROM à la Corbeille…'),
                  async click() {
                    const gameName = gameList.find((g) => g.appid == appid)?.name || String(appid);
                    const confirm = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
                      type: 'warning',
                      title: t('move-rom-to-recycle-bin', 'Move the ROM to the Recycle Bin…', 'Mettre la ROM à la Corbeille…'),
                      message: t('move-x-rom-to-the-recycle-bin', 'Move the ROM of "{name}" to the Recycle Bin?', 'Mettre la ROM de « {name} » à la Corbeille ?', { name: gameName }),
                      detail:
                        uninstallRom +
                        '\n\n' +
                        t(
                          'rom-trash-detail',
                          'Only this file is moved, nothing else in its folder. It can be restored from the Recycle Bin. Your RetroAchievements progress stays on your account.',
                          'Seul ce fichier est déplacé, rien d’autre dans son dossier. Il pourra être restauré depuis la Corbeille. Ta progression RetroAchievements reste sur ton compte.'
                        ),
                      buttons: [t('cancel', 'Cancel', 'Annuler'), t('delete', 'Delete', 'Supprimer')],
                      defaultId: 0,
                      cancelId: 0,
                      noLink: true,
                    });
                    if (confirm.response !== 1) return;
                    const removal = await ipcRenderer.invoke('trash-rom-file', { file: uninstallRom });
                    if (!removal || !removal.ok) {
                      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
                        type: 'error',
                        title: t('delete-failed', 'Delete failed', 'Échec de la suppression'),
                        message: t('could-not-move-the-rom-to-the-recycle-bin', 'Could not move the ROM to the Recycle Bin.', 'Impossible de mettre la ROM à la Corbeille.'),
                        detail: [uninstallRom, '', (removal && removal.error) || ''].join('\n'),
                      });
                      return;
                    }
                    app.onStart();
                  },
                })
              );
              uninstallEntries++;
            }

            if (uninstallEntries > 0) {
              manageItems.push(
                new MenuItem({
                  icon: menuIcon('cross.png'),
                  label: localeText('contextMenu.uninstallGroup'),
                  submenu: uninstallMenu,
                })
              );
            }
          }

          // Native Electron menu labels treat a lone "&" as an accelerator marker (swallowed at
          // render time), so it's doubled here; locale strings keep the single "&" since they're also used in HTML.
          const groupLabel = (key) => localeText(`contextMenu.${key}`).replace(/&/g, '&&');
          if (playtimeItems.length) {
            if (progressMenu.items.length) progressMenu.append(new MenuItem({ type: 'separator' }));
            for (const item of playtimeItems) progressMenu.append(item);
          }
          if (progressMenu.items.length) {
            menu.append(new MenuItem({ label: t('ctx-group-progress', 'Achievements & playtime', 'Succès et temps de jeu').replace(/&/g, '&&'), submenu: progressMenu }));
          }
          menu.append(new MenuItem({ type: 'separator' }));
          // The emulator submenu is the GBE runtime / Steamless / Uplay R1/R2 surface, so it belongs to
          // Advanced. Nothing is disabled by hiding it: the safe per-game repairs (rewrite the
          // achievement data, restore the emulator file) stay on the Game Health panel in both
          // modes, and switching to Advanced brings the full menu straight back.
          if (emulatorMenu.items.length && !interfaceIsSimple() && isPcSource(ctxGame))
            menu.append(
              new MenuItem({
                label: isUbisoftSource ? 'Ubisoft Connect' : groupLabel('groupEmulator'),
                submenu: emulatorMenu,
              })
            );
          if (folderMenu.items.length) menu.append(new MenuItem({ label: groupLabel('groupFolders'), submenu: folderMenu }));
          if (linkMenu.items.length) menu.append(new MenuItem({ label: groupLabel('groupLinks'), submenu: linkMenu }));

          // Cover art management (re-download / alternate AppID / local image)
          const coverGame = gameList.find((g) => g.appid == appid);
          if (coverGame) {
            const coverCacheAppid = catalogAppid || String(coverGame.steamappid || appid);
            const coverOrientation = app.config?.achievement?.thumbnailPortrait ? 'portrait' : 'landscape';
            const defaultCoverUrl = () => {
              const img = coverGame.img || {};
              return app.config?.achievement?.thumbnailPortrait
                ? img.portrait || img.header || img.landscape || null
                : img.header || img.landscape || img.portrait || null;
            };
            const refetchDefaultCover = async () => {
              if (sourceIdentity.readsEmulatorData(coverGame.source)) {
                applyCoverBackground(appid, (coverGame.img && coverGame.img.header) || 'none');
                return true;
              }
              const headerEl = $(`#game-header-${appid}`).first();
              const url = defaultCoverUrl();
              const applied = await applyCoverWithFallback(coverGame, headerEl, url, coverOrientation);
              if (applied.ok) return true;
              const recovered = await recoverLibraryCover(coverGame, coverOrientation, { force: true });
              applyCoverBackground(appid, recovered.path || 'none');
              return Boolean(recovered.path);
            };

            const coverMenu = new Menu();
            coverMenu.append(
              new MenuItem({
                label: t('re-download-cover', 'Re-download cover', 'Retélécharger la jaquette'),
                async click() {
                  const painted = $(`#game-header-${appid}`).first().css('background-image');
                  try {
                    // The cached art goes first, or fetch-icon would hand the stale file back.
                    const folders = [...new Set([String(appid), coverCacheAppid])].map((id) => appIconCacheDir(getUserDataPath(), id));
                    if (await redownloadCover(folders, refetchDefaultCover)) {
                      coverStore.remove(appid, coverOrientation);
                      reloadCoverOverrides();
                      return;
                    }
                  } catch (err) {
                    debug.warn(`[cover] redownload failed => ${err}`);
                  }
                  $(`#game-header-${appid}`).css({ backgroundImage: painted, backgroundSize: 'cover', backgroundPosition: 'center center', backgroundRepeat: 'no-repeat' });
                  remote.dialog.showMessageBox({ type: 'warning', message: t('artwork-fetch-failed', 'Could not fetch artwork. Check your connection.', 'Impossible de récupérer les illustrations. Vérifie ta connexion.') });
                },
              })
            );
            coverMenu.append(
              new MenuItem({
                label: t('chooseAnotherCover', 'Choose another cover…', 'Choisir une autre jaquette…'),
                click() {
                  openCoverPicker(coverGame, appid, coverCacheAppid);
                },
              })
            );
            coverMenu.append(
              new MenuItem({
                label: t('use-another-steam-appid', 'Use another Steam AppID…', 'Utiliser un autre AppID Steam…'),
                async click() {
                  const alt = await promptText(
                    t('steam-appid-to-pull-cover-art-from', 'Steam AppID to pull cover art from:', 'AppID Steam à utiliser pour la jaquette :'),
                    /^[0-9]+$/.test(catalogAppid) ? catalogAppid : '',
                    'text',
                    { title: t('use-another-steam-appid', 'Use another Steam AppID…', 'Utiliser un autre AppID Steam…'), icon: 'fa-image' }
                  );
                  if (!alt || !/^[0-9]+$/.test(alt)) return;
                  const alternate = {
                    ...coverGame,
                    appid: String(appid),
                    steamappid: alt,
                    img: {},
                  };
                  const recovered = await recoverLibraryCover(alternate, coverOrientation, { force: true });
                  if (!recovered.path || !recovered.source) {
                    remote.dialog.showMessageBox({ type: 'warning', message: t('no-steam-cover-art-for-appid', 'No Steam cover art found for AppID {appid}.', 'Aucune jaquette Steam trouvée pour l\'AppID {appid}.', { appid: alt }) });
                    return;
                  }
                  try {
                    const stored = coverStore.persist(appid, recovered.source, getUserDataPath(), coverOrientation);
                    if (!stored) throw new Error('downloaded cover could not be persisted');
                    reloadCoverOverrides();
                    applyCoverBackground(appid, recovered.path);
                  } catch (err) {
                    debug.warn(`[cover] cover from AppID ${alt} not saved => ${err}`);
                    remote.dialog.showMessageBox({ type: 'error', message: t('could-not-set-cover', 'Could not set cover: {error}', 'Impossible de définir la jaquette : {error}', { error: err.message || err }) });
                  }
                },
              })
            );
            coverMenu.append(
              new MenuItem({
                label: t('choose-local-image', 'Choose local image…', 'Choisir une image locale…'),
                click() {
                  const files = remote.dialog.showOpenDialogSync({
                    title: t('choose-cover-image', 'Choose cover image', 'Choisir une jaquette'),
                    properties: ['openFile'],
                    filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif'] }],
                  });
                  if (!files || !files[0]) return;
                  try {
                    const url = coverStore.persist(appid, pathToFileURL(files[0]).href, getUserDataPath(), coverOrientation);
                    if (!url) throw new Error('selected image could not be persisted');
                    reloadCoverOverrides();
                    applyCoverBackground(appid, url);
                  } catch (err) {
                    debug.warn(`[cover] local image failed => ${err}`);
                    remote.dialog.showMessageBox({ type: 'error', message: t('could-not-set-cover', 'Could not set cover: {error}', 'Impossible de définir la jaquette : {error}', { error: err.message || err }) });
                  }
                },
              })
            );
            if (coverOverrideFor(appid, coverOrientation)) {
              coverMenu.append(new MenuItem({ type: 'separator' }));
              coverMenu.append(
                new MenuItem({
                  label: t('reset-cover-to-default', 'Reset cover to default', 'Réinitialiser la jaquette'),
                  async click() {
                    coverStore.remove(appid, coverOrientation);
                    reloadCoverOverrides();
                    await refetchDefaultCover();
                  },
                })
              );
            }
            // The achievement page background, painted from this pick the next time the page opens.
            coverMenu.append(new MenuItem({ type: 'separator' }));
            coverMenu.append(
              new MenuItem({
                label: t('choose-background-image', 'Choose background image…', "Choisir une image d'arrière-plan…"),
                click() {
                  const files = remote.dialog.showOpenDialogSync({
                    title: t('choose-background-image', 'Choose background image…', "Choisir une image d'arrière-plan…"),
                    properties: ['openFile'],
                    filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif'] }],
                  });
                  if (!files || !files[0]) return;
                  try {
                    const url = backgroundStore.persist(appid, pathToFileURL(files[0]).href, getUserDataPath());
                    if (!url) throw new Error('selected image could not be persisted');
                  } catch (err) {
                    debug.warn(`[background] local image failed => ${err}`);
                    remote.dialog.showMessageBox({ type: 'error', message: t('could-not-set-background', 'Could not set background: {error}', "Impossible de définir l'arrière-plan : {error}", { error: err.message || err }) });
                  }
                },
              })
            );
            if (backgroundOverrideFor(appid)) {
              coverMenu.append(
                new MenuItem({
                  label: t('reset-background-to-default', 'Reset background to default', "Réinitialiser l'arrière-plan"),
                  click() {
                    backgroundStore.remove(String(appid));
                  },
                })
              );
            }
            menu.append(new MenuItem({ label: groupLabel('groupCover'), submenu: coverMenu }));
            menu.append(new MenuItem({ label: t('manual-game-platform', 'Platform', 'Plateforme'), submenu: platformMenuFor(coverGame) }));
          }

          const collectionsItem = window.awCollections ? window.awCollections.gameMenuItem(appid) : null;
          if (collectionsItem) {
            menu.append(new MenuItem({ type: 'separator' }));
            menu.append(collectionsItem);
          }
          const hideItem = window.awCollections ? window.awCollections.hideMenuItem(appid) : null;
          if (hideItem) menu.append(hideItem);

          if (manageItems.length) {
            menu.append(new MenuItem({ type: 'separator' }));
            for (const item of manageItems) menu.append(item);
          }

          menu.popup({ window: remote.getCurrentWindow() });
        });

        // Compared in JS instead of interpolated into a selector: stripping non-digits kept the
        // selector safe but mangled every non-numeric appid, so clicking a toast for UPLAY123 or
        // xlln-4D5307E6 opened nothing - or, worse, whatever Steam game happened to own the digits
        // left over ("UPLAY123" -> "123"). Matching the attribute value exactly is both safe and right.
        if (self.args.appid) {
          const wanted = String(self.args.appid);
          $('#game-list .game-box')
            .filter(function () {
              return String(this.dataset.appid) === wanted;
            })
            .first()
            .trigger('click');
        }
      })
      .catch((err) => {
        loadingElem.elem.hide();
        $('#main-footer').addClass('done');
        setLibraryBusyCursor(false);
        clearSkeletonTiles();
        markLibraryDelivered();
        if (gameElements.size > 0) updateInstalledEmptyState();
        else $('#game-list .isEmpty').show();
        remote.dialog.showMessageBoxSync({
          type: 'error',
          title: t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'),
          message: t('game-list-generation-failure', 'Game list generation failure', 'Échec de la génération de la liste des jeux'),
          detail: `${err}`,
        });
        // Held, it would turn every F5 into a request nobody answers until it times out.
        if (self.listLoadInFlight && !revalidating) releaseScanGuard();
      })
      .finally(() => {
        $('#user-info').fadeTo('fast', 1).css('pointer-events', 'initial').prop('inert', false);
        $('#sort-box').fadeTo('fast', 1).css('pointer-events', 'initial').prop('inert', false);
        $('#search-bar').fadeTo('fast', 1).css('pointer-events', 'initial').prop('inert', false);
        $('title-bar')[0].inSettings = false;
        // The typed library search outlives the refresh: the rebuilt tiles are filtered by it again.
        $('#search-bar input[type=search]').trigger('keyup');
        // Behind a background scan the page stays as it is until that scan's data is in.
        if (!revalidating) reopenKeptGamePage();
      });

    /*
      The scan behind a stored library shown at once: its games stream into the tiles already on
      screen (an unchanged tile is left alone, see renderGame), then what it no longer lists goes.
      The footer bar is its only sign; nothing is blocked while it runs.
    */
    const revalidateLibrary = async () => {
      const startedAt = performance.now();
      const shownBefore = new Set(gameElements.keys());
      loadingElem.progress.attr('data-percent', 0).addClass('indeterminate');
      loadingElem.meter.css('--progress', '');
      $('#main-footer').removeClass('done');
      loadingElem.elem.show();
      let result = null;
      try {
        result = await scanHost.makeList(
          scanConfig,
          (percent) => {
            if (percent <= 0) return;
            loadingElem.progress.removeClass('indeterminate').attr('data-percent', percent).attr('data-percent-text', formatPercentValue(percent));
            loadingElem.meter.css('--progress', percent + '%');
          },
          (game) => renderGame(game)
        );
      } catch (err) {
        debug.log(`[library] background scan failed, the stored library stays: ${err.message || err}`);
      }
      loadingElem.elem.hide();
      $('#main-footer').addClass('done');
      if (result && Array.isArray(result.list)) applyScannedList(result, shownBefore, startedAt);
      const finalList = result && Array.isArray(result.list) ? result.list : gameList;
      requestPsnTrophyLinks(finalList, { keepExpired: scanConfig.fastStart === true });
      requestTranslations(finalList);
      learnOwnPlatinums(finalList).catch((err) => debug.log(`[platinum] own platinums not read: ${err.message || err}`));
      ipcRenderer.send('close-puppeteer');
      // A page opened from the stored library while this scan ran still shows the stored data.
      if (gamePageToKeep === null && $('#achievement').is(':visible')) keepGamePageOpen($('#achievement .wrapper > .header').attr('data-appid'));
      const rescan = releaseScanGuard();
      // A refresh asked for meanwhile repaints the kept game page when it ends instead.
      if (!rescan) reopenKeptGamePage();
      return rescan;
    };

    // Merges a background scan's result into the library on screen and stores it.
    const applyScannedList = ({ list, fingerprint, discoveredAppids }, shownBefore, startedAt) => {
      const pruned = libraryRevalidate.pruneToScan({
        games: gameList,
        elements: gameElements,
        kept: freshRenderedAppids,
        removeElement: (element) => element.closest('li')?.remove(),
      });
      const removed = pruned.removed;
      gameList = pruned.games;
      gameListIndex.clear();
      for (const [appid, position] of pruned.index) gameListIndex.set(appid, position);
      for (const appid of tileSignatures.keys()) if (!gameElements.has(appid)) tileSignatures.delete(appid);
      // A tile finds its record by this index: jQuery caches data-* on first read, so drop that too.
      for (const [appid, element] of gameElements) {
        element.dataset.index = String(gameListIndex.get(appid));
        $(element).removeData('index');
      }
      librarySnapshot
        .writeAsync(getUserDataPath(), scanConfig, list, { appVersion: runningVersion(), fingerprint, discoveredAppids })
        .catch((err) => debug.log(`[library-snapshot] save failed: ${err.message || err}`));
      seedNewGameScanBaseline(list);
      selectedGames = new Set([...selectedGames].filter((appid) => gameElements.has(appid)));
      if (selectionAnchor != null && !gameElements.has(String(selectionAnchor))) selectionAnchor = null;
      paintLibrarySelection();
      refreshProfileStats();
      settleLibrary(list);
      $('#search-bar input[type=search]').trigger('keyup');
      window.applyInstalledFilter?.();
      if (gameList.length === 0) $('#game-list .isEmpty').show();
      const added = [...gameElements.keys()].filter((appid) => !shownBefore.has(appid)).length;
      debug.log(
        `[library] background scan done in ${((performance.now() - startedAt) / 1000).toFixed(1)}s: ` +
          `${gameList.length} game(s) shown, ${added} added, ${removed} removed`
      );
    };

    const settled = listLoadPromise.then(() => (revalidating ? revalidateLibrary() : undefined));
    self.listLoadPromise = settled;
    return settled;
  },
  onGameBoxClick: function (self, list) {
    self.css('pointer-events', 'none');

    // The appid alone settles it when the index went stale (a background scan reorders the list).
    let game =
      list.find((elem) => elem.appid == self.data('appid') && list.indexOf(elem) == self.data('index')) ||
      list.find((elem) => elem.appid == self.data('appid'));

    // A list/DOM desync (stale index after a re-sort or removal) can leave no match; bail out instead
    // of dereferencing game.img below and throwing an uncaught error that strands the click.
    if (!game) {
      debug.warn(`onGameBoxClick: no game for appid=${self.data('appid')} index=${self.data('index')}`);
      self.css('pointer-events', 'initial');
      // No page renders, so a trophy request must not wait for a later, unrelated open.
      pendingListOpen = null;
      return;
    }

    // Merge manually-unlocked achievements (user overrides) before anything renders, so the header
    // counters, unlocked/locked lists and sorting all reflect them consistently.
    manualUnlock.loadAndApplyToGame(game, game.appid, game.source);

    if (self.data('time') > 0) $('#unlock > .header .sort-ach .sort.time').addClass('show');
    $('#achievement .sort-ach .sort.alpha').addClass('show');

    // Every game page picture, whatever its source, goes under the one veil app.css defines:
    // darkening it anywhere else as well is how pages came out black (issue #61).
    const paintBackdrop = (url) => $('body').fadeIn().attr('style', `--game-backdrop-image: ${url}`);
    const drawPage = function () {
      const keepTyping = String($('#achievement .wrapper > .header').attr('data-appid')) === String(game.appid) ? keepStepTyping($('#achievement')) : () => {};
      paintBackdrop(`url('../resources/img/ach_background.jpg')`);
      const customBackground = backgroundOverrideFor(game.appid);
      const fetchArt = (url) => (url ? ipcRenderer.invoke('fetch-icon', url, game.steamappid || game.appid) : Promise.resolve(null));
      // A source with no page background (a Ubisoft title, a fetch that failed) still has its cover:
      // the banner first, the portrait after, rather than the generic picture.
      const coverArt = () => fetchArt(game.img.header).then((art) => art || fetchArt(game.img.portrait));
      // The pre-blurred picture first (its own folder, see util/stylizedArtwork.js); the plain
      // one covers the time before it is built.
      const stylized = customBackground ? null : stylizedArtwork.existingStylizedBackground(getUserDataPath(), game.appid, game.img.background);
      const pageBackground = () => (stylized ? Promise.resolve(stylized) : ipcRenderer.invoke('fetch-icon', game.img.background, game.steamappid || game.appid));
      const ownBackground = () => (game.img.background ? pageBackground() : Promise.resolve(null));
      const steamPage = isSteamPageBackground(game.img.background);
      const background = customBackground
        ? Promise.resolve(customBackground)
        : bandHeroArt(game, game.appid)
            .catch(() => null)
            .then((hero) => hero || (steamPage ? null : ownBackground()))
            .then((art) => art || coverArt())
            .then((art) => art || (steamPage ? ownBackground() : null));
      background.then((localPath) => {
        // This fetch can outlive the page that asked for it: going back before it resolved used to
        // repaint the *home* screen. The header's data-appid only exists while that page is on screen, so it doubles as the freshness check.
        if (!localPath || String($('#achievement .wrapper > .header').attr('data-appid')) !== String(game.appid)) return;
        paintBackdrop(cssUrl(localPath));
      });

      // Mark which game the detail view is currently showing, so a live unlock toast only
      // refreshes this page when it belongs to the game on screen (see updateGamePage).
      $('#achievement .wrapper > .header').attr('data-appid', game.appid);
      $('#achievement .wrapper > .header').attr('data-source', game.source || '');

      // Which source these achievements come from, the same badge and wording the library tile
      // carries. Without it the game screen says nothing, so an imported Xbox game reads exactly
      // like the local copy it sits beside in the list.
      {
        paintHeaderSourceBadge(game);

        // The tile's status mark beside that badge: on the game screen the tile is out of sight.
        paintHeaderStatusBadge(game);
      }

      if (game.system) {
        $('#achievement .wrapper > .header').attr('data-system', game.system);
      } else {
        $('#achievement .wrapper > .header').removeAttr('data-system');
      }
      if (gameBrand(game)) $('#achievement .wrapper > .header').attr('data-brand', gameBrand(game));
      else $('#achievement .wrapper > .header').removeAttr('data-brand');

      // The header box is square; Steam's clienticon (32x32, blurry) is often missing entirely for
      // new releases, so this asks the host for the same square logo a notification uses (community set, then cropped artwork).
      // `background` is deliberately excluded: it's a blurred decorative wash that crops to a flat, empty-looking gradient.
      paintGameHeaderIcon(game);
      bindGameHeaderIconMenu(game);

      // First span only: the badges after it are spans of their own, and would each be given the name.
      $('#achievement .wrapper > .header .title > span').first().text(gameDisplayTitle(game));
      // Never let the denominator fall below what's actually displayed: a desynced schema could leave
      // total at 0 for a completed game, rendering "39 / 0" and a NaN%/Infinity% percentage.
      const counted = countedGame(game).achievement;
      const unlockedCount = Math.max(0, Math.floor(finiteNumber(counted.unlocked, 0)));
      const counterMax = Math.max(Math.floor(finiteNumber(counted.total, 0)), counted.list.length, unlockedCount);
      $('#achievement .wrapper > .header .stats .counter')
        .attr('data-count', unlockedCount)
        .attr('data-max', counterMax)
        .attr('data-percent', formatPercentValue(completionPercent(unlockedCount, counterMax)));

      renderGameGradeBreakdown(game);

      $('#achievement .wrapper > .header .playtime').hide();
      $('#achievement .wrapper > .header .lastplayed').hide();
      // PlayStation emulators have no per-game process to attribute; every other source (Steam,
      // official Ubisoft Connect, Uplay R1/R2, Epic, GOG, EA, Xbox PC, ...) can be tracked by exe.
      if (game.system !== 'playstation') {
        PlaytimeTracking(game.appid)
          .then(({ playtime, lastplayed: recorded }) => {
            const lastplayed = recorded || PlaytimeTracking.ofGame(game).lastplayed;
            if (playtime > 0) {
              // Past a day the exact hours are still the useful number, with the rounded days beside it.
              const exactUnits = libraryChrome.playtimeUnits(playtime, libraryPlaytimeMode === 'seconds' ? 'seconds' : 'hours');
              const exact = formatPlaytime(playtime, { units: exactUnits || ['seconds'] });
              const rounded = playtime >= 86400 ? formatPlaytime(playtime, { units: ['days', 'hours'] }) : '';
              $('#achievement .wrapper > .header .playtime span').text(rounded ? `${exact} (~ ${rounded})` : exact);
              $('#achievement .wrapper > .header .playtime').css('display', 'inline-block');
            }

            if (lastplayed > 0) {
              $('#achievement .wrapper > .header .lastplayed span').text(intlFormat.formatDate(lastplayed, uiLang()));
              $('#achievement .wrapper > .header .lastplayed').css('display', 'inline-block');
            }
          })
          .catch((err) => {
            debug.error(err);
          });
      }

      $('#achievement .sort-ach .sort').removeClass('active');
      let unlock = $('#unlock ul');
      let lock = $('#lock ul');
      unlock.empty();
      lock.empty();

      const hiddenDescLabel = localeText('hiddenDescriptionPlaceholder');

      // Every lookup below used to run once per achievement: a jQuery selector plus a data() parse,
      // a locale lookup and a file URL rebuild, several hundred times before a single row was shown.
      const globalStatLabel = localeText('globalStat');
      const manualTitle = escapeHtml(localeText('contextMenu.manualUnlocked'));
      const loadingIcon = cssUrl(pathToFileURL(path.join(appPath, 'resources/img/loading.gif')).href);
      // A source with no picture of its own for a locked achievement repeats the unlocked one, or has
      // none: that picture is greyed while locked, as Steam's locked pictures are.
      const hasNoLockedPicture = (achievement) => !achievement.icongray || achievement.icongray === achievement.icon;
      const stepsByName = achievementSteps.stepsForGame(game.appid);
      const pinnedNames = new Set(pinsAfterUnlocks(game));
      const pinLabel = escapeHtml(t('ach-pinned', 'Pinned', 'Épinglé'));
      const stepLabels = achievementStepLabels();
      // Rows are collected and inserted in one append per list. jQuery parses the markup and splices
      // it into the live DOM on every call, so appending row by row cost one layout pass per row.
      const unlockRows = [];
      const lockRows = [];
      const pinnedRows = [];
      // The base game and each DLC get a section of their own (ui/sort.js draws the headings), as on Steam.
      const categoryOf = (achievement) => achievementCategoryOf(game, achievement);
      const groups = achievementGroups.achievementGroups(game.achievement.list, categoryOf, soloAsideOf(game));
      const groupIndex = achievementGroups.hasDlc(groups) ? new Map(groups.map((group, index) => [group.key, index])) : null;
      window.achievementGroupHeads = groupIndex
        ? groups.map((group) => ({ key: group.key, label: group.key || t('ach-group-base', 'Base game', 'Jeu de base'), unlocked: group.unlocked, total: group.total }))
        : [];
      // What Steam no longer lists (parser/achievements.js keeps it apart): greyed below the others.
      const removedList = Array.isArray(game.achievement.removed) ? game.achievement.removed : [];
      const shownList = removedList.length ? game.achievement.list.concat(removedList) : game.achievement.list;
      const removedRows = { unlock: [], lock: [] };
      const removedLabel = escapeHtml(t('ach-removed', 'No longer on Steam', 'Retiré de Steam'));
      // With DLC, the base-game achievements the platinum waits for wear a small mark (util/platinumScope.js).
      const inPlatinum = platinumScope.platinumFilter(game.achievement.list, { scope: app.config.notification?.platinumScope, categoryOf, aside: soloAsideOf(game) });
      const platinumNeedLabel = escapeHtml(t('platinum-needed', 'Needed for the platinum', 'Requis pour le platine'));
      paintPlatinumOnly(Boolean(inPlatinum));
      // The page reads the English schema once, so the row the notifier pops as the platinum wears it.
      ownPlatinumName(game, { readEnglish: true });
      renderGameLevelPoints(game);

      requestPsnTrophyLinks([game], { opened: true });
      requestTranslations([game], { opened: true });

      const isRetro = isRetroAchievementsGame(game);
      paintRetroAchievementsHeader(game);
      let i = 0;
      for (let achievement of shownList) {
        const isRemoved = Boolean(achievement.removed);
        const platinumNeed = Boolean(inPlatinum) && !isRemoved && inPlatinum(achievement);
        const iconId = achievementIconId(achievement.name);
        const unlockLang = uiLang();
        const unlockAt = intlFormat.formatDateTime(achievement.UnlockTime, unlockLang, { dateStyle: 'short', timeStyle: 'short' });
        const unlockAgo = intlFormat.formatRelativeTime(achievement.UnlockTime, unlockLang);
        const steps = stepsByName[achievement.name] || [];
        const ownProgress = getAchievementProgressState(achievement);
        const progress = achievementStepsView.barState(ownProgress, steps, Boolean(achievement.Achieved));
        const progressMax = progress.hasProgress ? progress.max : 0;
        const barLabel = counterBarLabel(progress, achievement, ownProgress.hasProgress);

        // Hidden + still locked + "show hidden" off => mask the description inline; the real text
        // sits in data-desc and is revealed in place on click, instead of a separate bottom "reveal all" section.
        const isHiddenMasked = achievement.hidden == 1 && !app.config.achievement.showHidden && !achievement.Achieved;
        const realDesc = achievement.description || '...';
        // A translated description keeps the game's own words under the pointer.
        const sourceDescription = (achievement.sourceText && achievement.sourceText.description) || '';
        // A RetroAchievements type (progression, missable) is not a trophy grade: it has its own tag.
        const trophyType = isRetro ? '' : achievement.type || linkedTrophyType(game, achievement);
        const category = categoryOf(achievement);
        const descHtml = isHiddenMasked
          ? `<div class="description masked-desc" role="button" tabindex="0" data-desc="${escapeHtml(realDesc)}">${escapeHtml(hiddenDescLabel)}</div>`
          : `<div class="description"${sourceDescription ? ` title="${escapeHtml(sourceDescription)}"` : ''}>${escapeHtml(realDesc)}</div>`;

        const pinned = !isRemoved && !achievement.Achieved && pinnedNames.has(String(achievement.name));
        const groupAttr = groupIndex && !isRemoved ? ` data-group="${groupIndex.get(String(category || '').trim())}"` : '';
        const platinumAttr = inPlatinum ? ` data-platinum-need="${platinumNeed ? 1 : 0}"` : '';
        let template = `
                <li>

                         <div class="achievement${achievement.manual ? ' manual' : ''}${pinned ? ' is-pinned' : ''}${isRemoved ? ' removed' : ''}" data-name="${escapeHtml(achievement.name)}" data-index="${i}"${groupAttr}${platinumAttr} data-pinned="${pinned ? 1 : 0}" data-achieved="${
          achievement.Achieved ? 1 : 0
        }" data-manual="${achievement.manual ? 1 : 0}" title="${achievement.manual ? manualTitle : ''}">
                            <div class="box">
                              <div class="glow mask contain">
                                  <div class="glow mask ray ">
                                    <div class="glow fx"></div>
                                  </div>
                              </div>
                              <div class="icon${hasNoLockedPicture(achievement) ? ' grey-when-locked' : ''}" id="achievement-${iconId}" style="background: ${loadingIcon};"></div>
                            </div>
                            <div class="content">
                                <div class="title">${
          platinumNeed && trophyType !== 'P' ? `<i class="fas fa-link ach-platinum-need" title="${platinumNeedLabel}" aria-label="${platinumNeedLabel}"></i> ` : ''
        }${
                                  game.system === 'playstation' || trophyType
                                    ? `<i class="fas fa-trophy" data-type="${escapeHtml(trophyType)}"></i> ${escapeHtml(achievement.displayName)}`
                                    : `${escapeHtml(achievement.displayName)}`
                                }${pinned ? ` <i class="fas fa-thumbtack ach-pin" title="${pinLabel}" aria-label="${pinLabel}"></i>` : ''}</div>
                                ${
                                  isRemoved
                                    ? `<div class="ach-category ach-removed">${removedLabel}</div>`
                                    : category
                                    ? `<div class="ach-category">${escapeHtml(category)}</div>`
                                    : ''
                                }
                                ${descHtml}
                                ${isRemoved ? '' : ownRowTags(game, achievement)}
                                <div class="progressBar" data-current="${progress.current}" data-max="${progressMax}" data-percent="${
          progress.percent
        }" data-percent-text="${escapeHtml(formatPercentValue(progress.percent))}" data-label="${barLabel}">
                                <span class="meter" style="width:${progress.hasProgress ? progress.percent : 0}%"></span></div>
                                ${achievementStepsView.blockHtml({
                                  steps,
                                  achieved: Boolean(achievement.Achieved),
                                  expanded: openStepBlocks.has(stepBlockKey(game.appid, achievement.name)),
                                  labels: stepLabels,
                                })}
                            </div>
                            <div class="stats">
                              <div class="time" data-time="${achievement.UnlockTime}"><i class="fas fa-clock"></i>
                                <span>${escapeHtml(unlockAt)}</span>
                                <span>${escapeHtml(unlockAgo)}</span>
                              </div>
                              <div class="community"><i class="fab fa-steam"></i> <span class="data">--</span> <span class="global-stat">${globalStatLabel}</span></div>
                              <div class="at-unlock" hidden></div>
                              <div class="row-extras"></div>
                            </div>
                        </div>

                </li>
                `;

        // Hidden achievements are no longer collected into a separate "reveal all" row - they render
        // inline in the locked list like any other (with their description masked, click to reveal).
        if (isRemoved) {
          removedRows[achievement.Achieved ? 'unlock' : 'lock'].push(template);
        } else if (achievement.Achieved) {
          unlockRows.push(template);
        } else if (pinned) {
          pinnedRows.push(template);
        } else {
          lockRows.push(template);
        }
        i += 1;
      }

      const platinumRow = psnPlatinumRow(game, groupIndex ? groupIndex.get(achievementGroups.BASE) : undefined);
      if (platinumRow) (platinumRow.achieved ? unlockRows : lockRows).unshift(platinumRow.html);
      // Pinned rows lead the locked list, ahead of the PlayStation platinum.
      lockRows.unshift(...pinnedRows);
      unlockRows.push(...removedRows.unlock);
      lockRows.push(...removedRows.lock);
      if (unlockRows.length) unlock.append(unlockRows.join(''));
      if (lockRows.length) lock.append(lockRows.join(''));
      paintRowPoints(game);
      window.paintCaptureButtons?.(String(game.appid));
      if (platinumRow) paintLinkedPlatinumRate(game).catch((err) => debug.log(`[psn] platinum rate not painted: ${err.message || err}`));

      // Paints the first candidate that actually decodes and reports whether one did. A row stays
      // on its placeholder rather than a broken image, so the caller can try the next source.
      function setAchievementImage(selector, candidates) {
        const list = (Array.isArray(candidates) ? candidates : [candidates]).map(imageDisplayUrl).filter(Boolean);
        return new Promise((resolve) => {
          const attempt = (index) => {
            if (index >= list.length) return resolve(false);
            const img = new Image();
            img.onload = () => {
              // The same freshness check the header artwork uses: an icon fetched for a game the
              // user has already left must not paint over the one now on screen.
              if (String($('#achievement .wrapper > .header').attr('data-appid')) !== String(game.appid)) return resolve(false);
              $(selector).css('background', cssUrl(list[index]));
              resolve(true);
            };
            img.onerror = () => attempt(index + 1);
            img.src = list[index];
          };
          attempt(0);
        });
      }
      // Nothing decoded: park the row on the neutral trophy rather than the loading gif, which
      // otherwise spins for good. Locked icons of an emulated set (Xenia, for one) simply do not
      // exist, so no candidate can ever land.
      const missingIcon = cssUrl(pathToFileURL(path.join(appPath, 'resources/img/achievement.svg')).href);
      function setMissingAchievementImage(selector) {
        if (String($('#achievement .wrapper > .header').attr('data-appid')) !== String(game.appid)) return;
        $(selector).css('background', missingIcon);
      }
      // A Steam-emulated install already holds every achievement image (what the emulator paints in
      // game); reading them costs one readdir and works offline, instead of a page of spinners with no CDN access.
      const localIconIndex = localIcons.readIndex(game);
      const imageCache = new Map(); // hash -> promise
      const cachedIcon = (hash) => {
        if (!imageCache.has(hash)) imageCache.set(hash, ipcRenderer.invoke('fetch-icon', hash, game.steamappid || game.appid));
        return imageCache.get(hash);
      };
      const preloadPromises = shownList.map(async (achievement) => {
        const selector = `#achievement-${achievementIconId(achievement.name)}`;
        const hash = achievement.Achieved ? achievement.icon : achievement.icongray;
        const local = localIcons.achievementIcon(localIconIndex, achievement, !!achievement.Achieved);
        // These emulator sources already store a local path in the schema: nothing to download.
        if (sourceIdentity.readsEmulatorData(game.source)) {
          if (!(await setAchievementImage(selector, [hash, local])) && !(await setGameIconImage(selector, achievement))) setMissingAchievementImage(selector);
          return;
        }
        if (local && (await setAchievementImage(selector, [local]))) return;
        const downloaded = await cachedIcon(hash).catch(() => null);
        if (!(await setAchievementImage(selector, [downloaded, local])) && !(await setGameIconImage(selector, achievement))) setMissingAchievementImage(selector);
      });
      // An achievement its game gives no picture at all (Dusklight and DKR-R draw theirs as text)
      // shows the game's own icon rather than the blank trophy.
      async function setGameIconImage(selector, achievement) {
        const gameIcon = game.img && game.img.icon;
        if (achievement.icon || achievement.icongray || !gameIcon) return false;
        const downloaded = await cachedIcon(gameIcon).catch(() => null);
        return setAchievementImage(selector, [downloaded, gameIcon]);
      }

      /*
        Deliberately not awaited: every icon paints as it lands instead of holding the achievement
        list back until the slowest one. Collected all the same, because a rejection here (a
        setAchievementImage that throws) used to leave the icon unpainted with nothing said about
        it anywhere but the global unhandledrejection handler.
      */
      Promise.allSettled(preloadPromises).then((results) => {
        const failed = results.filter((r) => r.status === 'rejected');
        if (failed.length) debug.warn(`[achievements] ${failed.length} icon(s) failed to paint => ${failed[0].reason}`);
      });

      restoreAchievementSorts();
      window.applyAchievementSearch?.();

      let count_unlocked = game.achievement.list.filter(
        (elem) => elem.Achieved
      ).length;
      let count_locked = game.achievement.list.length - count_unlocked;

      $('#unlock .header .title').attr('data-count', count_unlocked).attr('data-total', game.achievement.list.length);
      $('#lock .header .title').attr('data-count', count_locked);

      if (game.achievement.list.length === 0) {
        $('#unlock').hide();
        $('#lock').show();
        const title = game.manual
          ? t('achievements-not-available', 'No achievements', 'Pas de succès')
          : t('no-steam-achievements-found', 'No Steam achievements found', 'Aucun succès Steam trouvé');
        const detail = game.manual
          ? ''
          : game.unconfigured
          ? t('no-ach-unconfigured', 'This folder does not have a Goldberg/GBE setup with a reliable Steam AppID yet.', "Ce dossier n'a pas encore de configuration Goldberg/GBE avec un AppID Steam fiable.")
          : t('no-ach-no-schema', 'AW can show the game, but Steam did not provide an achievement schema for this AppID.', 'AW affiche le jeu, mais Steam ne fournit aucun schéma de succès pour cet AppID.');
        lock.append(`
              <li>
                <div class="notice empty-achievement-notice">
                  <p><i class="fas fa-trophy"></i> ${title}</p>
                  ${detail ? `<p>${detail}</p>` : ''}
                </div>
              </li>`);
      } else {
        $('#unlock').show();
      }

      if (game.achievement.list.length > 0 && count_unlocked == 0) {
        let template = `
              <li>
                <div class="notice">
                  <p>${localeText('noneUnlocked')}</p>
                  <p class="notice-aside">${localeText('noneUnlockedHint')} <a href="${links.docs('troubleshooting', uiLang())}" target="_blank">${localeText('settings.help.troubleshootTitle')} ↗</a></p>
                  </div>
              </li>`;
        // Above the locked rows the one-list mode may already have moved here (ui/sort.js).
        unlock.prepend(template);
      }

      if (game.achievement.list.length > 0 && count_locked == 0) {
        $('#lock').hide();
      } else {
        $('#lock').show();
      }

      let elem = $('#achievement .achievement-list ul > li');
      elem.removeClass('highlight');

      // Reconciled rarity: sources that map to Steam (Uplay R1/R2, Ubisoft id bridge, Epic-with-Steam)
      // get the same Steam column; console emulators use Exophase, Xbox PC its import cache, EA hides it.
      dropPendingRarity();
      const rarityContext = resolveGameRarityContext(game);
      if (!rarityContext) {
        $('.achievement:not(.psn-platinum) .stats .community').hide();
      } else {
        $('.achievement:not(.psn-platinum) .stats .community').show();
        const rarityIcon =
          game.system === 'playstation' && rarityContext.kind !== 'steam' ? 'fab fa-playstation' : rarityContext.kind === 'emulator' || rarityContext.source === 'RetroAchievements' ? 'fas fa-trophy' : 'fab fa-steam';
        $('.achievement:not(.psn-platinum) .stats .community i').attr('class', rarityIcon);
        const ownList = inOwnTexts(game).achievement.list;
        if (rarityContext.kind === 'xbox') {
          // Rarity was cached at import time on each schema entry - paint it directly, no network.
          const entries = (game.achievement.list || [])
            .filter((a) => a && a.rarityPct != null && Number.isFinite(Number(a.rarityPct)))
            .map((a) => ({ name: a.name, percent: Number(a.rarityPct) }));
          applyRarity(entries);
          hideUnknownRarity();
        } else if (rarityContext.kind === 'steam-bridge') {
          getGlobalStat(rarityContext.cacheId, 'steam-bridge', game.name, ownList, rarityContext);
        } else if (rarityContext.kind === 'emulator') {
          getGlobalStat(game.appid, rarityContext.source, game.name, ownList, { gameNames: game.rarityTitles, npCommId: game.npCommId });
        } else if (rarityContext.kind === 'steam') {
          getGlobalStat(rarityContext.appid, 'steam', game.name, ownList);
        } else {
          getGlobalStat(rarityContext.appid, rarityContext.source, game.name, ownList);
        }
      }

      if (rarityContext) showUnlockRates([game.appid, rarityContext.appid]);
      showAchievementTags(game, rarityContext).catch((err) => debug.log(`[tags] not shown for ${game.appid}: ${err.message || err}`));

      showGameOverview(self, game);
      keepTyping();

      $('#achievement').fadeIn(260, function () {
        // Focus is requested per open (setAchievementFocus), not read from app.args on every render:
        // launch args never change, so the old check re-fired every time and threw on an empty `.offset()`, stranding the clicked tile.
        const focusName = takeAchievementFocus(game.appid);
        if (focusName) {
          focusAchievementRow($, $(this), elem, focusName, {
            onMissing: (missing) => debug.warn(`[open-game] no achievement row named '${missing}'`),
          });
        }

        // The rarity pass handing out `.rare` runs before this fade while every row measures zero,
        // so this fade-in callback is the first moment the on-screen halos can be picked (see refreshRareGlow).
        scheduleRareGlowRefresh(0);

        self.css('pointer-events', 'initial');
      });
    };
    // The library already hidden (the open page drawn again), there is no fade to wait for: Back
    // pressed during that wait would have the page come back over the library.
    if ($('#home').css('display') === 'none') drawPage();
    else $('#home').fadeOut(180, drawPage);
  },
  // Mark/clear a manually-unlocked achievement (right-click on an achievement row) and re-render
  // the current game view so counters/lists reflect the override immediately.
  manualUnlockAction: async function (appid, source, name, action, at) {
    try {
      const result = manualUnlock.saveUpdate(appid, source, name, action, at);
      if (!result.changed) return result;
      const box = $('#game-list .game-box')
        .filter(function () {
          return String($(this).data('appid')) === String(appid);
        })
        .first();
      if (box.length) {
        // Re-rendering the detail view re-applies the overrides to the in-memory game, so the tile
        // and header counters refresh from it, instead of showing the percentage from the last full scan.
        this.onGameBoxClick(box, gameList);
      }
      refreshLibraryProgressFor(appid, gameList);
      return result;
    } catch (err) {
      debug.warn(`[manualUnlock] ${err && err.stack ? err.stack : err}`);
      return { changed: false };
    }
  },
  // The same override for every row picked in the game view, saved together and repainted once.
  manualUnlockManyAction: async function (appid, source, names, action, at) {
    let changed = false;
    try {
      const file = manualUnlock.sidecarFile();
      if (!file) return { changed: false };
      let map = manualUnlock.readMap(file, { strict: true });
      for (const name of names || []) {
        const result = manualUnlock.update(map, appid, source, name, action, at);
        map = result.map;
        changed = changed || result.changed;
      }
      if (changed) manualUnlock.writeMap(file, map);
    } catch (err) {
      debug.warn(`[manualUnlock] ${err && err.stack ? err.stack : err}`);
      return { changed: false };
    }
    if (changed) repaintGameView(appid);
    return { changed };
  },
  // Pins or unpins a locked achievement of the game on screen, then tells the overlay.
  setAchievementPinned: function (name, pinned) {
    const appid = $('#achievement .wrapper > .header').attr('data-appid');
    const game = gameList.find((g) => g && String(g.appid) === String(appid));
    if (!game) return;
    let result;
    try {
      result = achievementPins.setPinned(String(game.appid), String(name), pinned);
    } catch (err) {
      debug.warn(`[pins] could not save a pin of ${game.appid}: ${err && err.stack ? err.stack : err}`);
      return;
    }
    if (!result.changed) return;
    paintAchievementPins(result.pins);
    ipcRenderer.send('achievement-pins-changed', String(game.appid));
  },
  // Opens or closes a row's steps; `focusNew` puts the cursor in the field that adds one.
  toggleAchievementSteps: function (name, { open, focusNew = false } = {}) {
    const appid = $('#achievement .wrapper > .header').attr('data-appid');
    const game = gameList.find((g) => g && String(g.appid) === String(appid));
    const row = $('#achievement .achievement').filter((index, el) => String($(el).attr('data-name')) === String(name)).first();
    if (!game || !row.length) return;
    const key = stepBlockKey(game.appid, name);
    const opening = typeof open === 'boolean' ? open : !openStepBlocks.has(key);
    if (opening) openStepBlocks.add(key);
    else openStepBlocks.delete(key);
    repaintAchievementSteps(game, row);
    if (opening) row.find('.ach-steps').addClass('is-opening');
    if (opening && focusNew) row.find('.ach-step-new input').trigger('focus');
  },
  // Adds, ticks, renames or removes one step of the game on screen, then tells the overlay.
  achievementStepAction: function (name, edit) {
    const appid = $('#achievement .wrapper > .header').attr('data-appid');
    const game = gameList.find((g) => g && String(g.appid) === String(appid));
    if (!game) return { changed: false };
    let result;
    try {
      result = achievementSteps.saveEdit(game.appid, name, edit);
    } catch (err) {
      debug.warn(`[steps] could not save a step of ${game.appid}: ${err && err.stack ? err.stack : err}`);
      return { changed: false };
    }
    if (!result.changed) return result;
    const row = $('#achievement .achievement').filter((index, el) => String($(el).attr('data-name')) === String(name)).first();
    if (row.length) repaintAchievementSteps(game, row);
    ipcRenderer.send('achievement-steps-changed', String(game.appid));
    return result;
  },
  // Saves the game's steps as a file to share: the texts, not the ticks.
  exportAchievementSteps: async function () {
    const game = gameOnScreen();
    if (!game) return null;
    const file = achievementSteps.sidecarFile();
    const payload = achievementSteps.exportGame(file ? achievementSteps.readMap(file) : {}, game, { rarity: shownRarity() });
    const win = remote.getCurrentWindow();
    if (!payload) {
      remote.dialog.showMessageBoxSync(win, { type: 'info', message: t('steps-export-none', 'This game has no steps to export yet.', "Ce jeu n'a encore aucune étape à exporter.") });
      return null;
    }
    const safeName = String(gameTitleOf(game) || game.appid).replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').trim() || String(game.appid);
    const { canceled, filePath } = await remote.dialog.showSaveDialog(win, {
      defaultPath: `${safeName} - steps.json`,
      filters: [{ name: t('steps-file', 'Achievement steps', 'Étapes de succès'), extensions: ['json'] }],
    });
    if (canceled || !filePath) return null;
    try {
      fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf8');
      return filePath;
    } catch (err) {
      remote.dialog.showMessageBoxSync(win, { type: 'error', message: t('steps-export-failed', 'Could not save the steps file.', "Impossible d'enregistrer le fichier d'étapes."), detail: `${err}` });
      return null;
    }
  },
  // Sends the game's steps to the gallery from a short form; offline, the dialog offers Export instead.
  shareAchievementSteps: async function () {
    const game = gameOnScreen();
    if (!game) return;
    const file = achievementSteps.sidecarFile();
    const payload = achievementSteps.exportGame(file ? achievementSteps.readMap(file) : {}, game, { rarity: shownRarity() });
    if (!payload) {
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), { type: 'info', message: t('steps-export-none', 'This game has no steps to export yet.', "Ce jeu n'a encore aucune étape à exporter.") });
      return;
    }
    const text = JSON.stringify(payload, null, 2);
    const read = require(path.join(appPath, 'util/stepsPackage.js')).readStepsPackage(text);
    const picker = require(path.join(appPath, 'ui/stepsGalleryPicker.js'));
    await picker.shareSteps({
      gameName: gameTitleOf(game),
      counts: read.ok ? { achievements: read.achievements, steps: read.steps } : null,
      problem: read.ok ? '' : read.error,
      limits: require(path.join(appPath, 'util/stepsGallery.js')).SUBMIT_LIMITS,
      submit: (fields) => ipcRenderer.invoke('steps-gallery:submit', { ...fields, text }),
      saveFile: () => app.exportAchievementSteps(),
    });
  },
  // Lists the gallery's sets for the game on screen and imports the one picked, like a file.
  browseSharedSteps: async function () {
    const game = gameOnScreen();
    if (!game) return;
    const names = [...new Set([game.name, gameTitleOf(game)].filter((name) => typeof name === 'string' && name.trim()))];
    const picker = require(path.join(appPath, 'ui/stepsGalleryPicker.js'));
    await picker.browseSharedSteps({
      gameName: gameTitleOf(game),
      list: () => ipcRenderer.invoke('steps-gallery:list', { appid: String(game.appid), names }),
      importSet: async (entry) => {
        const answer = await ipcRenderer.invoke('steps-gallery:fetch', { slug: entry.slug, source: entry.source });
        if (!answer || !answer.ok) return stepsFetchErrorText(answer);
        const outcome = importStepsText(game, answer.text);
        if (outcome.ok) {
          remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), { type: 'info', message: outcome.message });
          return true;
        }
        return outcome.message;
      },
      share: () => app.shareAchievementSteps(),
      openGallery: require(path.join(appPath, 'util/stepsGallery.js')).pageOnline(remote.app.getVersion()) ? () => openExternalSafe(remote.shell, links.stepsGallery) : null,
    });
  },
  // Adds the steps of a shared file to the game on screen; the steps already there keep their ticks.
  importAchievementSteps: async function () {
    const game = gameOnScreen();
    if (!game) return;
    const win = remote.getCurrentWindow();
    const { canceled, filePaths } = await remote.dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: t('steps-file', 'Achievement steps', 'Étapes de succès'), extensions: ['json'] }],
    });
    if (canceled || !filePaths || !filePaths[0]) return;
    let text = null;
    try {
      if (fs.statSync(filePaths[0]).size <= achievementSteps.MAX_FILE_BYTES) text = fs.readFileSync(filePaths[0], 'utf8');
    } catch {
      text = null;
    }
    const outcome = text === null ? { ok: false, message: t('steps-import-refused', 'This file is not an AW Next steps file.', "Ce fichier n'est pas un fichier d'étapes d'AW Next.") } : importStepsText(game, text);
    remote.dialog.showMessageBoxSync(win, { type: outcome.ok ? 'info' : 'warning', message: outcome.message });
  },
  // The same reset for several selected games (#192): one confirmation naming every game, and the
  // games whose platform keeps the unlocks are skipped and named. Each game keeps its own backup.
  resetAchievementsManyAction: async function (appids) {
    const games = appids.map((id) => gameList.find((g) => g && String(g.appid) === String(id))).filter(Boolean);
    if (games.length === 0) return false;
    const win = remote.getCurrentWindow();
    const title = t('reset-ach-title', 'Reset achievements', 'Réinitialiser les succès');
    const running = await isAnyGameRunning();
    if (running !== false) {
      const [message, detail] = relockRefusalText({ reason: running ? 'running' : 'running-unknown' });
      remote.dialog.showMessageBoxSync(win, { type: 'info', title, message, detail });
      return false;
    }
    const { ready, skipped } = achievementResetMany.planMany(games, { library: gameList });
    for (const entry of [...ready, ...skipped]) logRefusedResetTargets(entry.game.appid, entry.plan ? entry.plan.blocked : entry.blocked);
    const detail = resetManyConfirmDetail(ready, skipped);
    if (ready.length === 0) {
      remote.dialog.showMessageBoxSync(win, {
        type: 'info',
        title,
        message: t('reset-many-none', 'None of these games has achievements AW Next can reset.', 'Aucun de ces jeux n’a de succès qu’AW Next peut réinitialiser.'),
        detail,
      });
      return false;
    }
    const confirmed = remote.dialog.showMessageBoxSync(win, {
      type: 'warning',
      title: t('reset-many-confirm-title', 'Reset the achievements of these games?', 'Réinitialiser les succès de ces jeux ?'),
      message: t('reset-many-confirm-message', 'Every achievement of {count} game(s) goes back to locked, so they can be unlocked again.', 'Tous les succès de {count} jeu(x) repassent en verrouillé, pour qu’ils puissent être débloqués à nouveau.', {
        count: ready.length,
      }),
      detail,
      buttons: [t('cancel', 'Cancel', 'Annuler'), t('reset-ach-confirm-button', 'Reset', 'Réinitialiser')],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (confirmed !== 1) return false;

    const { done, failed } = achievementResetMany.runMany(ready);
    // Only the tiles: repaintGameView would open each game's page in turn.
    for (const entry of done) {
      for (const id of achievementReset.baselineAppids(entry.game)) await forgetWatchdogBaseline(id);
      lockGameInMemory(entry.game);
      refreshLibraryProgressFor(entry.game.appid, gameList);
    }
    showResetManyDone(done, failed);
    if (done.some((entry) => entry.plan.blocked.length > 0 || entry.plan.switchRecord)) rereadLibrary();
    return done.length > 0;
  },
  // Resets a game's achievements so they can be earned and announced again. Everything is backed up
  // first and the user approves the file list; the Watchdog drops its baseline too, or re-earned achievements never notify.
  resetAchievementsAction: async function (appid) {
    const game = gameList.find((g) => g && String(g.appid) === String(appid));
    if (!game) return false;

    let resetPlan;
    try {
      resetPlan = achievementReset.plan(game, { library: gameList });
      logRefusedResetTargets(appid, resetPlan.blocked);
    } catch (err) {
      debug.error(`[reset] planning failed for ${appid} => ${formatErr(err)}`);
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
        type: 'error',
        title: t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'),
        message: t('reset-ach-failed', 'The achievements could not be reset.', 'Les succès n’ont pas pu être réinitialisés.'),
        detail: `${err && (err.message || err)}`,
      });
      return false;
    }

    if (!resetPlan.supported) {
      // Say which it is: held by the platform, only read by AW Next, or simply nothing recorded yet.
      const heldBy = (reason) => resetPlan.blocked.some((entry) => entry.reason === reason);
      const [message, detail] = heldBy(resetReason.OFFICIAL)
        ? relockRefusalText({ reason: 'official' })
        : heldBy(resetReason.READ_ONLY)
          ? relockRefusalText({ reason: 'read-only' })
          : [
              t('reset-ach-nothing', 'There is nothing to reset for this game yet.', 'Il n’y a rien à réinitialiser pour ce jeu.'),
              t('reset-ach-nothing-detail', 'AW Next has not recorded any unlock for it, and found no achievement save to clear.', 'AW Next n’a enregistré aucun déblocage et n’a trouvé aucune sauvegarde de succès à effacer.'),
            ];
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), { type: 'info', title: t('reset-ach-title', 'Reset achievements', 'Réinitialiser les succès'), message, detail });
      return false;
    }

    const shown = resetPlan.files.slice(0, 8).map((entry) => `• ${entry.path}`);
    if (resetPlan.files.length > shown.length) {
      shown.push(t('reset-ach-more-files', '…and {count} more', '…et {count} de plus', { count: resetPlan.files.length - shown.length }));
    }
    // A PS4 port has no file to clear here, only AW Next's own record of it: no "0 files" line then.
    const detail = [
      ...(resetPlan.files.length > 0
        ? [
            t('reset-ach-detail-count', '{count} achievement file(s) will be backed up, then cleared:', '{count} fichier(s) de succès seront sauvegardés, puis effacés :', {
              count: resetPlan.files.length,
            }),
            ...shown,
            '',
          ]
        : []),
      t('reset-ach-detail-backup', 'Backup: {path}', 'Sauvegarde : {path}', { path: achievementReset.gameBackupRoot(resetPlan.appid) }),
    ];
    if (resetPlan.unlockJournals.length > 0) {
      detail.push(
        t(
          'reset-ach-detail-journal',
          'AW Next’s own record of this game’s unlocks will be cleared. Reset the trophies in the port’s launcher too, or the port will report them again.',
          'Le relevé des déblocages qu’AW Next garde pour ce jeu sera effacé. Réinitialise aussi les trophées dans le lanceur du port, sinon il les signalera de nouveau.'
        )
      );
    }
    if (resetPlan.switchRecord && resetPlan.switchRecord.holdsUnlocks) detail.push(keptUnlocksText());
    if (resetPlan.registry.length > 0) {
      detail.push(t('reset-ach-detail-registry', '{count} registry key(s) will have their values set to 0.', '{count} clé(s) du registre verront leurs valeurs remises à 0.', { count: resetPlan.registry.length }));
    }
    if (resetPlan.manualEntries > 0) {
      detail.push(t('reset-ach-detail-manual', 'Manual unlocks for this game will also be cleared ({count}).', 'Les déblocages manuels de ce jeu seront aussi effacés ({count}).', { count: resetPlan.manualEntries }));
    }
    if (resetPlan.blocked.length > 0) {
      detail.push(
        t('reset-ach-detail-blocked', 'Unlocks held by {sources} cannot be reset from here and are left untouched.', 'Les succès gérés par {sources} ne peuvent pas être réinitialisés ici et restent intacts.', {
          sources: [...new Set(resetPlan.blocked.map((entry) => entry.source).filter(Boolean))].join(', '),
        })
      );
    }

    const confirmed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'warning',
      title: t('reset-ach-confirm-title', 'Reset this game’s achievements?', 'Réinitialiser les succès de ce jeu ?'),
      message: t('reset-ach-confirm-message', 'Every achievement of {game} goes back to locked, so the game can unlock them again.', 'Tous les succès de {game} repassent en verrouillé, pour que le jeu puisse les débloquer à nouveau.', {
        game: game.name || resetPlan.appid,
      }),
      detail: detail.join('\n'),
      buttons: [t('cancel', 'Cancel', 'Annuler'), t('reset-ach-confirm-button', 'Reset', 'Réinitialiser')],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (confirmed !== 1) return false;

    let result;
    try {
      result = achievementReset.run(resetPlan);
    } catch (err) {
      debug.error(`[reset] failed for ${appid} => ${formatErr(err)}`);
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
        type: 'error',
        title: t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'),
        message: t('reset-ach-failed', 'The achievements could not be reset.', 'Les succès n’ont pas pu être réinitialisés.'),
        detail: `${err && (err.message || err)}`,
      });
      return false;
    }
    // Rolled back: the saves are as they were, so the Watchdog and the view keep their unlocks.
    if (!result.ok) {
      debug.error(`[reset] rolled back for ${appid}: ${result.errors.map((entry) => `${entry.stage} ${entry.message}`).join('; ')}`);
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
        type: 'error',
        title: t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'),
        message: t('reset-ach-failed', 'The achievements could not be reset.', 'Les succès n’ont pas pu être réinitialisés.'),
        detail: runFailureText(result),
      });
      return false;
    }

    for (const id of achievementReset.baselineAppids(game)) await forgetWatchdogBaseline(id);
    repaintGameAfterReset(appid, game);

    const answer = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: result.errors.length > 0 ? 'warning' : 'info',
      title: t('reset-ach-done-title', 'Achievements reset', 'Succès réinitialisés'),
      message: t('reset-ach-done-message', '{count} file(s) cleared. Unlock them again in game and they will be announced as new.', '{count} fichier(s) effacé(s). Débloque-les à nouveau en jeu et ils seront annoncés comme neufs.', {
        count: result.files,
      }),
      detail:
        result.errors.length > 0
          ? `${t('reset-ach-done-detail', 'Backup: {path}', 'Sauvegarde : {path}', { path: result.backupDir })}\n${result.errors
              .map((entry) => `• ${entry.path} - ${entry.message}`)
              .join('\n')}`
          : t('reset-ach-done-detail', 'Backup: {path}', 'Sauvegarde : {path}', { path: result.backupDir }),
      buttons: [t('ok', 'OK', 'OK'), t('open-backup-folder', 'Open backup folder', 'Ouvrir la sauvegarde')],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (answer === 1) remote.shell.openPath(result.backupDir);
    // What another source or a Switch game's save holds stays unlocked: read it back rather than show it locked.
    if (resetPlan.blocked.length > 0 || resetPlan.switchRecord) rereadLibrary();
    return true;
  },
  // The names a game's capture folder may carry: the title shown now, then the one before a rename.
  captureGameTitles: function (appid) {
    const game = gameList.find((g) => g && String(g.appid) === String(appid));
    return game ? [...new Set([gameTitleOf(game), game.name].filter(Boolean).map(String))] : [];
  },
  capturesOfOpenGame: (appid) => capturesOfOpenGame(appid),
  captureViewerStrings: () => captureViewerStrings(),
  // Re-locks one achievement so the game can unlock it again and AW Next announces it as new. Same
  // safety as the reset: the user approves the file list, and everything touched is backed up first.
  // `name` can be a list of rows picked together: one plan, one confirmation, one backup.
  relockAchievementAction: async function (appid, name) {
    const game = gameList.find((g) => g && String(g.appid) === String(appid));
    if (!game) return false;
    if (Array.isArray(name)) return relockManyAchievements(game, appid, name);
    let relockPlan;
    try {
      relockPlan = achievementRelock.plan(game, name, { gameRunning: await isAnyGameRunning(), library: gameList });
    } catch (err) {
      debug.error(`[relock] planning failed for ${appid}/${name} => ${formatErr(err)}`);
      showRelockFailure(err);
      return false;
    }
    if (relockPlan.refusal) {
      const [message, detail] = relockRefusalText(relockPlan.refusal);
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), { type: 'info', title: t('relock-ach-title', 'Re-lock achievement', 'Reverrouiller le succès'), message, detail });
      return false;
    }
    const listed = (game.achievement && Array.isArray(game.achievement.list) ? game.achievement.list : []).find((entry) => entry && String(entry.name) === String(name));
    const confirmed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'warning',
      title: t('relock-ach-confirm-title', 'Re-lock this achievement?', 'Reverrouiller ce succès ?'),
      message: t('relock-ach-confirm-message', '{achievement} goes back to locked in {game}, so the game can unlock it again.', '{achievement} repasse en verrouillé dans {game}, pour que le jeu puisse le débloquer à nouveau.', {
        achievement: (listed && listed.displayName) || name,
        game: game.name || relockPlan.appid,
      }),
      detail: relockConfirmDetail(relockPlan),
      buttons: [t('cancel', 'Cancel', 'Annuler'), t('relock-ach-confirm-button', 'Re-lock', 'Reverrouiller')],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (confirmed !== 1) return false;
    let result;
    try {
      // Asked again: a game started while the dialog was open would write its unlocks back on exit.
      result = achievementRelock.run(relockPlan, { gameRunning: await isAnyGameRunning() });
    } catch (err) {
      debug.error(`[relock] failed for ${appid}/${name} => ${formatErr(err)}`);
      showRelockFailure(err);
      return false;
    }
    if (result.refusal) {
      const [message, detail] = relockRefusalText(result.refusal);
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), { type: 'info', title: t('relock-ach-title', 'Re-lock achievement', 'Reverrouiller le succès'), message, detail });
      return false;
    }
    // Rolled back: the saves are as they were, so neither the Watchdog nor the view may say otherwise.
    if (!result.ok) {
      debug.error(`[relock] rolled back for ${appid}/${name}: ${result.errors.map((entry) => `${entry.stage} ${entry.message}`).join('; ')}`);
      showRelockFailure(runFailureText(result));
      return false;
    }
    await relockWatchdogBaseline([...new Set([game.appid, game.steamappid].filter((id) => id != null && id !== '').map(String))], [relockPlan.achievement]);
    repaintGameAfterRelock(appid, game, relockPlan.achievement);
    showRelockDone(result);
    return true;
  },
  /*
    Everything AW Next keeps about one game, in one confirmed step: its unlock saves (backed up, as
    Reset achievements does), playtime, caches, per-game settings and the configuration it wrote into
    the game folder. The next scan then meets the game as new. Removing a game only ever hid it.
  */
  // Asks Steam again for one game's achievement list and texts, then rescans to show them.
  refreshGameDataAction: async function ($box, appid, steamAppid) {
    let answered = !steamAppid;
    if (steamAppid) {
      setGameBoxBusy($box, t('force-recheck-started', 'Checking for new achievements…', 'Recherche de nouveaux succès…'));
      // An id once unknown to Steam is remembered for days: asked by hand, it is looked up again.
      steamParser.forgetUnresolved(steamAppid);
      try {
        await steamParser.getGameData({
          appID: steamAppid,
          lang: schemaLanguage.get(appid) || app.config.achievement.lang,
          showHidden: app.config.achievement.showHidden === true,
          forceRecheck: true,
          onRecheck: (succeeded) => (answered = succeeded),
        });
      } catch (err) {
        // "No such game" is an answer too: the library is read again all the same.
        answered = steamParser.unresolvedSince(steamAppid) !== null;
        debug.log(`[refresh] ${appid}: ${formatErr(err)}`);
      } finally {
        clearGameBoxBusy($box);
      }
    }
    debug.log(`[refresh] ${appid}: ${answered ? 'achievement list asked again' : 'Steam did not answer'}`);
    if (!answered) {
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
        type: 'warning',
        title: t('refresh-game-data', 'Refresh game data', 'Actualiser les données du jeu'),
        message: t('refresh-game-data-failed', 'Steam did not answer. Nothing was changed, try again in a moment.', 'Steam n’a pas répondu. Rien n’a été modifié, réessaie dans un instant.'),
        noLink: true,
      });
      return false;
    }
    await app.onStart();
    return true;
  },
  forgetGameAction: async function (appid) {
    const game = gameList.find((g) => g && String(g.appid) === String(appid));
    if (!game) return false;

    let resetPlan = null;
    try {
      resetPlan = achievementReset.plan(game, { library: gameList });
      logRefusedResetTargets(appid, resetPlan.blocked);
    } catch (err) {
      debug.log(`[forget] no achievement reset plan for ${appid} => ${formatErr(err)}`);
    }
    const appids = [game.appid, game.steamappid].filter(Boolean).map(String);
    const filePlan = forgetGame.plan({ userDataPath: getUserDataPath(), appids, source: game.source, settingsDirs: gbeSteamSettingsDirsFor(game) });
    const configCount = filePlan.config.reduce((sum, entry) => sum + entry.removed.length, 0);

    const detail = [];
    const keptRecord = resetPlan && resetPlan.switchRecord;
    if (resetPlan && resetPlan.supported && (resetPlan.files.length > 0 || !keptRecord)) {
      detail.push(t('forget-game-detail-ach', '• Achievements: {count} save file(s), backed up then cleared', '• Succès : {count} fichier(s) de sauvegarde, sauvegardés puis effacés', { count: resetPlan.files.length }));
    }
    if (keptRecord && keptRecord.ids.length > 0) detail.push(`• ${keptUnlocksText()}`);
    detail.push(t('forget-game-detail-playtime', '• Playtime', '• Temps de jeu'));
    if (filePlan.caches.length > 0) {
      detail.push(t('forget-game-detail-cache', '• Cached achievement list, icons and unlocks ({count})', '• Liste des succès, icônes et déblocages en cache ({count})', { count: filePlan.caches.length }));
    }
    if (configCount > 0) {
      detail.push(t('forget-game-detail-config', '• Configuration AW Next wrote in the game folder ({count})', '• Configuration écrite par AW Next dans le dossier du jeu ({count})', { count: configCount }));
    }
    detail.push(t('forget-game-detail-settings', '• Its executable, AppID, emulator source, language and progress settings in AW Next', '• Son exécutable, son AppID, sa source d’émulateur, sa langue et ses réglages de progression dans AW Next'));
    if (resetPlan && resetPlan.blocked.length > 0) {
      detail.push(
        '',
        t('reset-ach-detail-blocked', 'Unlocks held by {sources} cannot be reset from here and are left untouched.', 'Les succès gérés par {sources} ne peuvent pas être réinitialisés ici et restent intacts.', {
          sources: [...new Set(resetPlan.blocked.map((entry) => entry.source).filter(Boolean))].join(', '),
        })
      );
    }

    const confirmed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'warning',
      title: t('forget-game-confirm-title', 'Clear the data of {game}?', 'Effacer les infos de {game} ?', { game: gameTitleOf(game) || appid }),
      message: t(
        'forget-game-confirm-message',
        'AW Next resets everything it keeps about this game. The next scan finds it again as a new game.',
        'AW Next efface tout ce qu’il conserve sur ce jeu. Le prochain scan le retrouvera comme un nouveau jeu.'
      ),
      detail: detail.join('\n'),
      buttons: [t('cancel', 'Cancel', 'Annuler'), t('forget-game-button', 'Clear', 'Effacer')],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (confirmed !== 1) return false;

    const errors = [];
    const attempt = async (label, step) => {
      try {
        await step();
      } catch (err) {
        errors.push(`• ${label} - ${formatErr(err)}`);
      }
    };
    // AW Next's own records go too, even when the unlocks themselves are out of reach.
    if (resetPlan && (resetPlan.supported || resetPlan.baseline || resetPlan.consoleBaselines.length > 0 || resetPlan.linkedBaselines.length > 0 || resetPlan.switchRecord)) {
      await attempt('achievements', async () => {
        const result = achievementReset.run(resetPlan);
        for (const entry of result.errors) errors.push(`• ${entry.path} - ${entry.message}`);
      });
    }
    for (const id of appids) await attempt('baseline', () => forgetWatchdogBaseline(id));
    await attempt('playtime', () => PlaytimeTracking.reset(game.appid));
    await attempt('files', () => {
      for (const entry of forgetGame.run(filePlan).errors) errors.push(`• ${entry.path} - ${entry.error}`);
    });
    // One attempt each: a file locked for a moment must not keep the others from being cleared.
    const settingsSteps = [
      () => emulatorSourceOverride.set(game.appid, null),
      () => game.gameDir && appidOverride.get(game.gameDir) && appidOverride.set(game.gameDir, null),
      () => progressMute.isMuted(game.appid) && progressMute.toggle(game.appid),
      () => schemaLanguage.set(game.appid, null),
      () => achievementListChoice.get(game.appid) && achievementListChoice.set(game.appid, null),
      () => gameTitle.customTitle(game) && gameTitle.setCustomTitle(game, ''),
      () => exeList.remove(String(game.appid)),
      () => gameIndex.remove(String(game.appid)),
    ];
    for (const step of settingsSteps) await attempt('settings', step);

    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: errors.length > 0 ? 'warning' : 'info',
      title: t('forget-game-done-title', 'Game data cleared', 'Infos du jeu effacées'),
      message: t('forget-game-done-message', 'The library is scanned again now.', 'La bibliothèque est rescannée maintenant.'),
      detail: errors.join('\n'),
      noLink: true,
    });
    resetUI();
    return true;
  },
  // Put a backup back exactly where it came from, including the unlock baseline, so restored
  // achievements do not arrive as a burst of new notifications.
  restoreAchievementsAction: async function (appid, backupId) {
    const backups = achievementReset.listBackups(appid);
    const backup = backups.find((entry) => entry.id === backupId) || backups[0];
    if (!backup) return false;

    const confirmed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'warning',
      title: t('reset-ach-restore-title', 'Restore this achievement backup?', 'Restaurer cette sauvegarde de succès ?'),
      message: t('reset-ach-restore-message', 'The {count} file(s) saved on {date} go back to their original location, replacing what is there now.', 'Les {count} fichier(s) sauvegardés le {date} retournent à leur emplacement d’origine et remplacent ce qui s’y trouve.', {
        count: backup.files,
        date: intlFormat.formatDateTime(backup.at, uiLang()) || backup.id,
      }),
      detail: backup.path,
      buttons: [t('cancel', 'Cancel', 'Annuler'), t('restore', 'Restore', 'Restaurer')],
      defaultId: 1,
      cancelId: 0,
      noLink: true,
    });
    if (confirmed !== 1) return false;

    let result;
    try {
      result = achievementReset.restore(appid, backup.id);
    } catch (err) {
      debug.error(`[reset] restore failed for ${appid} => ${formatErr(err)}`);
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
        type: 'error',
        title: t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'),
        message: t('restore-failed', 'Restore failed', 'Échec de la restauration'),
        detail: `${err && (err.message || err)}`,
      });
      return false;
    }
    if (result.rolledBack) {
      // One file could not be written: the others went back to how they were, nothing half restored.
      debug.error(`[reset] restore of ${appid} taken back => ${result.errors.map((entry) => `${entry.path}: ${entry.message}`).join('; ')}`);
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
        type: 'error',
        title: t('restore-failed', 'Restore failed', 'Échec de la restauration'),
        message: t('nothing-changed-files-locked', 'Nothing was changed: these files could not be written. Close the game if it is running, then try again.', 'Rien n’a été modifié : ces fichiers n’ont pas pu être écrits. Ferme le jeu s’il est lancé, puis réessaie.'),
        detail: result.errors.map((entry) => entry.path).join('\n'),
        noLink: true,
      });
      return false;
    }

    const restoredGame = gameList.find((g) => g && String(g.appid) === String(appid)) || { appid };
    for (const id of achievementReset.baselineAppids(restoredGame)) await forgetWatchdogBaseline(id, { keepFile: true });
    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: result.errors.length > 0 ? 'warning' : 'info',
      title: t('reset-ach-restore-done', 'Achievement backup restored', 'Sauvegarde de succès restaurée'),
      message: t('restored-x-item-s', 'Restored {count} item(s)', '{count} élément(s) restauré(s)', { count: result.restored }),
      detail: result.errors.map((entry) => `• ${entry.path} - ${entry.message}`).join('\n'),
    });
    // The restored save is the truth again: the page and the tiles are painted from it.
    rereadLibrary();
    return true;
  },
  onPlayButtonClick: async function (self) {
    let appid = self.closest('.game-box').data('appid');
    const gameRecord = gameList.find((game) => String(game.appid) === String(appid));
    if (steamClientLinks.shouldOfferSteamInstall(gameRecord)) {
      const answer = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
        type: 'question',
        title: t('steam-install-title', 'Game not installed', 'Jeu non installé'),
        message: t(
          'steam-install-message',
          'This Steam game is not installed on this PC. Install it through Steam?',
          'Ce jeu Steam n’est pas installé sur ce PC. L’installer via Steam ?'
        ),
        buttons: [t('cancel', 'Cancel', 'Annuler'), t('steam-install-confirm', 'Install via Steam', 'Installer via Steam')],
        defaultId: 1,
        cancelId: 0,
        noLink: true,
      });
      if (answer === 1) remote.shell.openExternal(steamClientLinks.steamInstallUrl(gameRecord.appid));
      return;
    }
    // A Steam game on Linux runs through Proton or the native build, both of which only Steam can start.
    if (process.platform === 'linux') {
      const plan = linuxGameLaunch.planLaunch({ game: gameRecord });
      if (plan && plan.kind === 'uri') {
        await openLinuxLaunchUri(plan);
        return;
      }
    }
    let cfg = await exeList.get(appid);
    let choice = 'browse';
    // An account-only game's folder is a ROM's (often Downloads): never guess a program from it.
    const accountOnly = !isPcSource(gameRecord);
    if (!accountOnly && (!cfg?.exe || cfg.exe === '' || !fs.existsSync(cfg.exe))) {
      const game = gameList.find((g) => g.appid == appid);
      const taken = await takenExePaths(appid);
      let detected = game && game.exe && game.exeConfident && fs.existsSync(game.exe) ? game.exe : autodetectGameExe(game, taken);
      if (detected) {
        const launchArgs = game && game.launchArgs && detected === game.exe ? game.launchArgs : undefined;
        cfg.exe = (await exeList.fillIfUnchanged({ appid: cfg.appid, exe: detected, args: launchArgs }, cfg.exe)) || detected;
        if (launchArgs && cfg.exe === detected && !cfg.args) cfg.args = launchArgs;
      } else {
        choice = await chooseAmongExeCandidates(game, taken);
        if (!choice) return;
        if (choice !== 'browse') {
          cfg.exe = choice;
          cfg.picked = true;
          await exeList.add(cfg);
        }
      }
    }
    if (choice === 'browse' && (!cfg?.exe || cfg.exe === '' || !fs.existsSync(cfg.exe))) {
      let dialog = await remote.dialog.showOpenDialog(remote.getCurrentWindow(), {
        title: t('choose-the-game-executable', 'Choose the game executable', 'Choisir l\'exécutable du jeu'),
        buttonLabel: t('select', 'Select', 'Sélectionner'),
        defaultPath: cfg?.exe || '',
        // Native Linux programs carry no extension, so the Windows filter would hide them.
        filters:
          process.platform === 'linux'
            ? [
                { name: t('dialog-filter-all-files', 'All files', 'Tous les fichiers'), extensions: ['*'] },
                { name: t('dialog-filter-windows-programs', 'Windows programs', 'Programmes Windows'), extensions: ['exe', 'bat', 'cmd'] },
              ]
            : [{ name: t('dialog-filter-executables', 'Executables', 'Exécutables'), extensions: ['exe', 'bat', 'cmd'] }],
        properties: ['openFile', 'showHiddenFiles', 'dontAddToRecent'],
      });

      if (dialog.filePaths.length > 0 && dialog.filePaths[0].length > 0) {
        const filePath = dialog.filePaths[0];
        if (!fs.existsSync(filePath)) return;
        cfg.exe = filePath;
        cfg.picked = true;
        await exeList.add(cfg);
      }
    }
    if (!cfg.exe || cfg.exe === '' || !fs.existsSync(cfg.exe)) return;
    if (fs.statSync(cfg.exe).isFile()) {
      const gameBox = self.closest('.game-box');
      setGameBoxBusy(gameBox, t('launch-game', 'Launch game', 'Lancer le jeu'));
      if (gameRecord && gameRecord.manual) {
        const recovery = apiCheckBypass.quarantineBrokenBypass({ exePath: cfg.exe, log: debug });
        if (recovery.changed) {
          debug.warn(`[${appid}] disabled broken Steam API bypass before launch: ${recovery.files.map((file) => file.from).join(', ')}`);
        }
      }
      // spawn() has no callback overload, so the old 4th-arg callback was dead code and launch
      // failures were swallowed silently. Listen on 'error' instead and surface it.
      const reportLaunchFailure = (error) => {
        clearGameBoxBusy(gameBox);
        debug.error(`Failed to launch ${cfg.exe}: ${error}`);
        remote.dialog.showMessageBoxSync({
          type: 'error',
          title: t('launch-failed', 'Launch failed', 'Échec du lancement'),
          message: t('could-not-start-the-game', 'Could not start the game.', 'Impossible de démarrer le jeu.'),
          detail: `${error}`,
        });
      };
      const shellLaunch = (elevate = false) =>
        ipcRenderer.invoke('launch-game-via-shell', {
          executable: cfg.exe,
          args: cfg.args || '',
          workingDirectory: path.dirname(cfg.exe),
          elevate,
        });
      // spawn() is CreateProcess, which can't start an exe whose manifest requires administrator
      // (Windows fails it as EACCES even though it runs fine from Explorer). ShellExecute honours the
      // manifest and raises the UAC prompt, so an EACCES retries through it; a refusal offers an explicit elevated retry.
      const recoverFromLaunchDenied = async (error) => {
        if (process.platform !== 'win32' || !windowsShellLaunch.isElevationLikeError(error)) {
          reportLaunchFailure(error);
          return;
        }
        debug.warn(`[${appid}] direct launch was denied (${error && error.code ? error.code : error}) - retrying through the Windows shell`);
        const viaShell = await shellLaunch(false);
        if (viaShell && viaShell.ok) {
          clearGameBoxBusy(gameBox);
          hideToTrayAfterLaunch();
          return;
        }
        if (viaShell && viaShell.declined) {
          // The UAC prompt was dismissed. Nothing failed, so nothing is reported.
          clearGameBoxBusy(gameBox);
          return;
        }
        const answer = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
          type: 'question',
          title: t('launch-failed', 'Launch failed', 'Échec du lancement'),
          message: t(
            'launch-needs-admin',
            'Windows refused to start this game without administrator rights.',
            'Windows a refusé de démarrer ce jeu sans les droits administrateur.'
          ),
          detail: t(
            'launch-needs-admin-detail',
            'Retry as administrator? Windows will ask you to confirm. AW Next itself stays unelevated - only the game is started with administrator rights.',
            'Réessayer en tant qu’administrateur ? Windows vous demandera de confirmer. AW Next reste sans élévation : seul le jeu est démarré avec les droits administrateur.'
          ),
          buttons: [t('cancel', 'Cancel', 'Annuler'), t('launch-as-admin', 'Run as administrator', 'Exécuter en tant qu’administrateur')],
          defaultId: 1,
          cancelId: 0,
          noLink: true,
        });
        if (answer !== 1) {
          clearGameBoxBusy(gameBox);
          return;
        }
        const elevated = await shellLaunch(true);
        if (elevated && elevated.ok) {
          clearGameBoxBusy(gameBox);
          hideToTrayAfterLaunch();
          return;
        }
        if (elevated && elevated.declined) {
          clearGameBoxBusy(gameBox);
          return;
        }
        reportLaunchFailure((elevated && elevated.error) || (viaShell && viaShell.error) || error);
      };
      try {
        // Longshot's built game refuses to start by itself: its starter or its launcher does.
        const portFolder = gameRecord && gameRecord.knownPort === 'longshot' ? gameRecord.gameDir : '';
        const watched = [...(await libraryDirs.get()), ...(await userDir.get()).map((entry) => entry.path)];
        const portStart = longshotPort.startCommand({ exe: cfg.exe, picked: cfg.picked === true, gameDir: portFolder }, { hosts: appHosts(), folders: watched });
        if (portStart) {
          debug.log(`[${appid}] ${cfg.exe} is started by ${portStart.file} ${portStart.args || ''}`);
          cfg = { ...cfg, exe: portStart.file, args: portStart.args === null ? cfg.args : portStart.args, loader: undefined };
        }
        // A port RecompLauncher installed starts through the launcher, which hands it its settings;
        // the exe stays the game's, so playtime and live unlocks still follow its process.
        const viaRecompLauncher = recompLauncher.playCommand(cfg.exe, { hosts: appHosts() });
        if (viaRecompLauncher) debug.log(`[${appid}] starting ${cfg.exe} through RecompLauncher (--play ${viaRecompLauncher.id})`);
        if (process.platform === 'linux' && !viaRecompLauncher) {
          const plan = linuxGameLaunch.planLaunch({ exe: cfg.exe, game: gameRecord });
          if (plan.kind === 'uri') {
            await openLinuxLaunchUri(plan);
            clearGameBoxBusy(gameBox);
            return;
          }
          if (plan.kind === 'open') {
            debug.log(`[${appid}] no launcher owns ${cfg.exe} - opening it with the desktop's file association`);
            const failure = await remote.shell.openPath(cfg.exe);
            if (failure) throw new Error(failure);
            clearGameBoxBusy(gameBox);
            hideToTrayAfterLaunch();
            return;
          }
        }
        if (process.platform === 'win32' && !viaRecompLauncher && ((gameRecord && gameRecord.manual) || windowsShellLaunch.isBatchScript(cfg.exe))) {
          // ShellExecute gives GUI/.NET programs a normal Windows launch environment. Ryujinx
          // crashes in Console.Title when started as a detached child with ignored stdio handles.
          const result = await shellLaunch(false);
          if (!result || !result.ok) {
            if (result && result.declined) {
              clearGameBoxBusy(gameBox);
              return;
            }
            throw new Error((result && result.error) || 'Windows shell launch failed');
          }
          clearGameBoxBusy(gameBox);
          hideToTrayAfterLaunch();
          return;
        }
        // args_split (argv-split) strips its own grouping quotes; the old hand-rolled regex kept
        // them, so spawn() (no shell) re-quoted the token and a game got literal quotes in a path like -savedir "D:\My Games\Save".
        // Game Health's "Play through the ColdClient loader", checked again now: it passes the args on to the exe.
        // Required here: gameHealthPanel.js shares this page's scope and already declares `coldClient`.
        const loaderWanted = process.platform === 'win32' && !viaRecompLauncher && !!cfg.loader;
        const viaLoader = loaderWanted ? require(path.join(appPath, 'util/coldClient.js')).launchCommand({ loader: cfg.loader, exe: cfg.exe }) : null;
        if (loaderWanted && !viaLoader) debug.warn(`[${appid}] the ColdClient loader no longer starts ${cfg.exe} - starting the exe itself`);
        const command = viaRecompLauncher
          ? { file: viaRecompLauncher.file, args: viaRecompLauncher.args, cwd: path.dirname(viaRecompLauncher.file) }
          : { file: viaLoader ? viaLoader.file : cfg.exe, args: splitLaunchArgs(cfg.args, (m) => debug.log(m)), cwd: viaLoader ? viaLoader.cwd : path.dirname(cfg.exe) };
        let game = spawn(command.file, command.args, {
          cwd: command.cwd,
          detached: true,
          stdio: 'ignore',
        });
        game.once('spawn', () => {
          setTimeout(() => clearGameBoxBusy(gameBox), 350);
          hideToTrayAfterLaunch();
        });
        // 'error' fires after the click has already returned, so the recovery has to own its own
        // failures: an unhandled rejection here would leave the tile spinning with nothing said.
        game.on('error', (error) => {
          recoverFromLaunchDenied(error).catch((err) => reportLaunchFailure(err));
        });
        game.unref();
      } catch (error) {
        await recoverFromLaunchDenied(error);
      }
    }
  },
  onConfigButtonClick: async function (self) {
    let appid = self.closest('.game-box').data('appid');
    // A short CSS entrance, as Settings has, instead of jQuery's 400 ms opacity tween.
    // A close still fading would hide the panel from its callback, so it is finished first.
    $('#game-config .box').stop(true, true);
    const gameConfig = $('#game-config');
    gameConfig.removeClass('is-opening').show();
    $('#game-config .box').show();
    void gameConfig[0].offsetWidth;
    gameConfig.addClass('is-opening');
    $('#game-config .header').attr('title', appid);
    // Empty until this game's own values are read: the panel still holds those of the game before.
    const exeLbl = $('#game-config').find('.constant').attr('title', '').text('');
    const argsInput = $('#launch-args').val('').prop('disabled', true);
    gameConfig.removeAttr('data-exe-loaded');
    $('#game-health').attr('data-appid', String(appid));
    showGameHealthChecking();
    // The panel covers several tabs now, so it is titled after the game rather than after one of them.
    const named = gameList.find((g) => g.appid == appid);
    $('#game-config-title').text(named?.name || t('game-config-title', 'Executable configuration', "Configuration de l'exécutable"));
    paintGameConfigBand(named, appid, self.closest('.game-box').find('.header.glow').css('background-image'));
    applyGameConfigTabLabels();
    // Health opens first: it answers "is this game ready" without the user knowing which tab to
    // look in. The executable configuration is one click away and still loads below either way.
    setGameConfigView('health');
    // Keyboard focus goes into the panel and comes back to the tile button on close.
    gameConfigFocusReturn = document.activeElement;
    $('#game-config-tabs button.active')[0]?.focus({ preventScroll: true });
    loadGameNotificationSettings(appid);

    // Resolves (and persists) the executable BEFORE the report is collected: renderGameHealth() reads
    // the same exeList, and fired un-awaited it used to race auto-detection and report "no executable" wrongly.
    let cfg = await exeList.get(appid);
    if (!cfg?.exe || cfg.exe === '' || !fs.existsSync(cfg.exe)) {
      const game = gameList.find((g) => g.appid == appid);
      let detected =
        game && game.exe && game.exeConfident && fs.existsSync(game.exe) ? game.exe : autodetectGameExe(game, await takenExePaths(appid));
      if (detected) {
        const launchArgs = game && game.launchArgs && detected === game.exe ? game.launchArgs : undefined;
        cfg.exe = (await exeList.fillIfUnchanged({ appid: cfg.appid, exe: detected, args: launchArgs }, cfg.exe)) || detected;
        if (launchArgs && cfg.exe === detected && !cfg.args) cfg.args = launchArgs;
      }
    }
    // Another game was opened in the meantime: the panel is its own now.
    if ($('#game-config .header').attr('title') !== String(appid)) return;
    renderGameHealth(appid);
    exeLbl.attr('title', cfg.exe);
    exeLbl.text(cfg.exe);
    argsInput.val(cfg.args).prop('disabled', false);
    gameConfig.attr('data-exe-loaded', 'true');
  },
  onGameConfigCancelClick: async function (self) {
    self.css('pointer-events', 'none');
    // The entrance animation holds the panel's opacity while its class stays, so it goes first.
    $('#game-config').removeClass('is-opening');
    $('#game-config .box').fadeOut(140, () => {
      $('#game-config').hide();
      self.css('pointer-events', 'initial');
      if (gameConfigFocusReturn && gameConfigFocusReturn.isConnected) gameConfigFocusReturn.focus({ preventScroll: true });
      gameConfigFocusReturn = null;
    });
  },
  onGameConfigSaveClick: async function (self) {
    // Nothing was read yet, so nothing was changed: saving would erase what is stored.
    if (!$('#game-config').attr('data-exe-loaded')) return this.onGameConfigCancelClick(self);
    let appid = $('#game-config .header').attr('title');
    let cfg = await exeList.get(appid);
    let exeLbl = $('#game-config').find('.constant');
    let argsInput = $('#launch-args');
    // Only a path the user changed here is theirs; the field also shows what a scan filled in.
    if (exeLbl.text() !== cfg.exe) cfg.picked = true;
    cfg.exe = exeLbl.text();
    cfg.args = argsInput.val() === undefined ? '' : argsInput.val();
    await exeList.add(cfg);
    // Carries the choice into the in-memory game too: exeList is the persisted truth, but gameList is
    // what the rest of the session reads. Left stale, it looked like picking an executable did nothing.
    const chosen = gameList.find((g) => g.appid == appid);
    if (chosen && cfg.exe) {
      chosen.exe = cfg.exe;
      chosen.exeConfident = true;
    }
    syncTilePlayButton(appid);
    this.onGameConfigCancelClick(self);
  },
};

// The Game Health panel lives in ui/gameHealthPanel.js; the handlers below reach its helpers by
// name, the same global scope every ui/ script shares.
(function ($, window, document) {
  $(function () {
    if (isDev) debug.log(`[perf] renderer scripts ready ${performance.now().toFixed(0)}ms after page start`);
    windowTimeline.mark('scripts ready');
    applyExternalLinks();
    // Game Health: registered once, not per scan, because the panel outlives every list rebuild.
    $('#game-config-tabs').on('click', 'button', function () {
      setGameConfigView($(this).attr('data-gc-view'));
    });

    $('#game-notifications').on('change', 'select', async function () {
      const root = $('#game-notifications');
      const controls = root.find('select');
      const reposition = $('#game-notification-reposition');
      const appid = String(root.attr('data-appid') || '');
      if (!appid || root.attr('data-loaded') !== 'true') return;
      // Folds at once rather than after the save comes back.
      if (this.id === 'game-notification-shown') showGameNotificationDetails(this.value !== 'off');
      let previous = {};
      try {
        previous = JSON.parse(root.attr('data-saved-settings') || '{}');
      } catch {}
      const settings = gameNotificationSettingsFromPanel();
      controls.prop('disabled', true);
      reposition.prop('disabled', true);
      try {
        const result = await ipcRenderer.invoke('game-preset:set', { appid, settings });
        if (!result || !result.ok) throw new Error('preset-save-failed');
        refreshMutedMark(appid);
        if (String(root.attr('data-appid')) === appid) {
          const saved = gameNotificationPreset.normalizeSettings(result.settings || {});
          applyGameNotificationPanelSettings(saved);
          root.attr('data-saved-settings', JSON.stringify(saved));
          controls.prop('disabled', false);
          reposition.prop('disabled', false);
        }
      } catch (err) {
        debug.log(`[game-preset] could not save ${appid} => ${formatErr(err)}`);
        if (String(root.attr('data-appid')) === appid) {
          applyGameNotificationPanelSettings(previous);
          controls.prop('disabled', false);
          reposition.prop('disabled', false);
        }
      }
    });

    $('#game-notification-reposition').on('click', async function () {
      const root = $('#game-notifications');
      const controls = root.find('select');
      const appid = String(root.attr('data-appid') || '');
      if (!appid || root.attr('data-loaded') !== 'true') return;
      let previous = {};
      try {
        previous = JSON.parse(root.attr('data-saved-settings') || '{}');
      } catch {}
      $('#game-notification-position').val('custom');
      const settings = gameNotificationSettingsFromPanel();
      controls.prop('disabled', true);
      $(this).prop('disabled', true);
      try {
        const result = await ipcRenderer.invoke('game-preset:set', { appid, settings });
        if (!result || !result.ok) throw new Error('custom-position-save-failed');
        const saved = gameNotificationPreset.normalizeSettings(result.settings || {});
        if (String(root.attr('data-appid')) !== appid) return;
        applyGameNotificationPanelSettings(saved);
        root.attr('data-saved-settings', JSON.stringify(saved));
        const game = await notificationPreviewGame(appid);
        window.repositionAchievementWatcherNotification(saved, game, appid);
      } catch (err) {
        debug.log(`[game-preset] could not start custom positioning for ${appid} => ${formatErr(err)}`);
        if (String(root.attr('data-appid')) === appid) applyGameNotificationPanelSettings(previous);
      } finally {
        if (String(root.attr('data-appid')) === appid) {
          controls.prop('disabled', false);
          $(this).prop('disabled', false);
        }
      }
    });

    ipcRenderer.on('game-preset:custom-position', (event, payload = {}) => {
      const root = $('#game-notifications');
      if (String(root.attr('data-appid') || '') !== String(payload.appid || '')) return;
      const customPosition = gameNotificationPreset.normalizeCustomPosition(payload.customPosition);
      if (!customPosition) return;
      const settings = gameNotificationSettingsFromPanel();
      settings.position = 'custom';
      settings.customPosition = customPosition;
      const saved = gameNotificationPreset.normalizeSettings(settings);
      applyGameNotificationPanelSettings(saved);
      root.attr('data-saved-settings', JSON.stringify(saved));
    });

    $('#game-notification-tests').on('click', '[data-notification-kind]', async function () {
      const appid = String($('#game-config .header').attr('title') || '');
      if (!appid) return;
      try {
        await testGameNotification(appid, String($(this).attr('data-notification-kind') || 'toast'), this);
      } catch (err) {
        debug.log(`[game-preset] notification test failed for ${appid} => ${formatErr(err)}`);
      }
    });

    // A value too long for its card scrolls while the card is hovered, like the library tiles. At
    // rest it keeps its ellipsis, which an animated inline-block could not show.
    $('#game-health')
      .on('mouseenter', '.gh-checks li', function () {
        const value = this.querySelector('.gh-check-value');
        if (!value) return;
        value.classList.add('is-scrolling');
        if (!startLibraryTextScroll(value, value.querySelector(':scope > .gh-check-text'))) value.classList.remove('is-scrolling');
      })
      .on('mouseleave', '.gh-checks li', function () {
        const value = this.querySelector('.gh-check-value');
        stopLibraryTextScroll(value);
        value?.classList.remove('is-scrolling');
      });

    // The copied report goes into issues: masked like the log export (#127), shown in full here.
    $('#game-health').on('click', '.gh-copy', function () {
      const icon = $(this).find('i');
      const { redactText, localUsernames } = require(path.join(appPath, 'util/redact.js'));
      copyText(redactText($('#game-health .gh-technical-dump').text(), { usernames: localUsernames() })).then((written) => {
        icon.attr('class', written ? 'fas fa-check' : 'fas fa-times');
        setTimeout(() => icon.attr('class', 'fas fa-copy'), 1200);
      });
    });

    /*
      The last-check stamp navigates to the control that forces the check; it does not run it - a
      full-library rescan is a lot of surprising work to start from a line of small print, and the
      setting it points at already explains the cadence. Closing the game panel first makes the jump
      visible: #game-config sits above #settings and would otherwise hide the row we just flashed.
    */
    $('#game-health').on('click', '.gh-verified', function () {
      $('#btn-game-config-cancel').trigger('click');
      jumpToAdvancedSetting('#force-achievement-recheck');
    });

    function jumpToAdvancedSetting(selector) {
      $('title-bar').trigger('open-settings');
      $("#settingNav li[data-view='advanced']").trigger('click');
      const row = $(selector).closest('li');
      if (!row.length) return;
      row[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
      row.removeClass('gh-jump-flash');
      // Reflow between removal and re-add, or re-clicking the link would not replay the animation.
      void row[0].offsetWidth;
      row.addClass('gh-jump-flash');
      setTimeout(() => row.removeClass('gh-jump-flash'), 2000);
    }

    $('#attention-repair-hint').on('click', () => jumpToAdvancedSetting('#repair-data'));

    $('#game-health').on('click', '[data-gh-ignore]', async function () {
      const button = $(this);
      const appid = $('#game-health').attr('data-appid');
      if (!appid || button.prop('disabled')) return;
      button.prop('disabled', true);
      try {
        const signature = button.attr('data-gh-ignore');
        if (button.attr('data-gh-ignored') === '1') healthIgnores().unignore(appid, signature);
        else healthIgnores().ignore(appid, signature);
        await renderGameHealth(appid);
      } catch (err) {
        debug.error(`[health] ignore failed for ${appid} => ${formatErr(err)}`);
        button.prop('disabled', false);
      }
    });

    $('#game-health').on('click', '[data-gh-action]', async function () {
      const button = $(this);
      const action = button.attr('data-gh-action');
      const appid = $('#game-health').attr('data-appid');
      if (!appid || button.prop('disabled')) return;
      button.prop('disabled', true);
      try {
        // A repair that changed something re-runs the report, so the user sees the new state
        // instead of the one that justified the button they just pressed.
        // A long repair can end on the panel of another game, which it leaves alone.
        const stillShown = () => $('#game-health').attr('data-appid') === String(appid);
        if (await runGameHealthAction(appid, action, button)) {
          if (GAME_HEALTH_ACTIONS_NEEDING_RESCAN.has(action)) {
            if (stillShown()) {
              showGameHealthChecking();
              setGameHealthProgress({ phase: 'rescan' });
            }
            await refreshLibraryAfterGameHealthRepair();
          }
          if (stillShown()) await renderGameHealth(appid);
        }
      } catch (err) {
        debug.error(`[health] action ${action} failed for ${appid} => ${formatErr(err)}`);
        remote.dialog.showMessageBoxSync({
          type: 'error',
          title: t('repair-failed', 'Repair failed', 'Échec de la réparation'),
          message: t('gh-action-failed', 'That repair could not be completed.', 'Cette réparation n’a pas pu être effectuée.'),
          detail: `${err && (err.message || err)}${rollbackNote(err)}`,
        });
      } finally {
        // Whatever path ended the action, no bar is left sweeping over a finished panel.
        setGameHealthProgress(null);
        button.prop('disabled', false);
      }
    });

    try {
      // Apply the saved app theme before anything renders (Settings > General > Theme).
      const savedTheme = app.config.general?.theme || 'default';
      document.documentElement.dataset.theme = userThemes.usesInjectedCss(savedTheme) ? 'default' : savedTheme;
      cornerStyle.apply(document, cornerStyle.isSquare(app.config.general));
      // ui/earlyTheme.js already injected this theme's CSS from <head>; it stays until the payload
      // below replaces it, so a custom theme never drops back to the default colours in between.
      // The main process keeps the window hidden until this is sent, so the first thing on screen is
      // already the chosen theme. A built-in theme is painted by the attribute above: nothing to wait for.
      const themeReady = () => {
        reportThemeBackground();
        ipcRenderer.send('theme-applied');
      };
      if (!userThemes.usesInjectedCss(savedTheme)) themeReady();
      ipcRenderer
        .invoke('get-theme-payload', savedTheme)
        .then((payload) => {
          if (!payload) return;
          const css = [payload.appCss || '', payload.userCss || ''].join('\n');
          userThemes.applyCss(css);
        })
        .catch(() => userThemes.applyCss(''))
        .finally(themeReady);

      // Game configuration panel: its labels are (re)applied every time it opens, in
      // onConfigButtonClick - this startup pass only covers it being inspected before its first open.
      try {
        $('#game-config-title').text(t('game-config-title', 'Executable configuration', "Configuration de l'exécutable"));
        applyGameConfigTabLabels();
      } catch (err) {
        debug.log(`game-config i18n failed: ${err}`);
      }

      // Profile stats panel: only the trigger is labelled here, by applyProfileCompact below. Everything
      // inside the panel is labelled on open, because the locale tree localeText() reads is not loaded
      // at this point and those keys would silently render blank.
      $('#profile-stats-open').on('click', () => openProfileStats());

      applyProfileCompact(app.config.achievement.profileCompact === true);
      $('#profile-compact-toggle').on('click', () => {
        app.config.achievement.profileCompact = !$('#home').hasClass('profile-compact');
        applyProfileCompact(app.config.achievement.profileCompact);
        settings.save(app.config).catch((err) => debug.log(`profile banner save failed: ${err}`));
      });
      $('#profile-trophies').on('click', () => openProfileStats({ section: 'profile-stats-trophies' }));
      $('#profile-stats-scope').on('click', () => window.toggleInstalledOnly?.());
      $('#profile-stats-platform').on('change', function () {
        profileStatsPlatform = String(this.value || '');
        window.refreshProfileStatsPanel?.();
      });
      $('#profile-stats .profile-stats-platforms .profile-stats-table').on('click', '.profile-stats-sort', function () {
        sortProfileStatsBy($(this).closest('th').attr('data-sort'));
      });
      $('#profile-stats-all-open').on('click', showAllAchievements);
      $('#profile-stats-playtime-open').on('click', showPlaytimeList);
      $('#profile-stats-back').on('click', leaveProfileStatsList);
      $('#profile-stats-playtime-filter').on('input', renderPlaytimeList);
      $('#profile-stats .profile-stats-playtime-table').on('click', '.profile-stats-sort', function () {
        playtimeListSort = nextPlaytimeSort(playtimeListSort, $(this).closest('th').attr('data-sort'));
        renderPlaytimeList();
      });
      // The name is a button for the keyboard; a click anywhere on the row opens the game the same way.
      $('#profile-stats-playtime-view').on('click', 'tr[data-appid]', function () {
        openTrophyRow(this);
      });
      $('#profile-stats')
        // Hovered with the mouse or selected with the pad or the keyboard, a row scrolls its long names.
        .on('mouseenter focusin', '.profile-stats-trophy-list li, #profile-stats-all-list li', function () {
          this.querySelectorAll('.library-scroll-text').forEach((container) => startLibraryTextScroll(container));
        })
        .on('mouseleave focusout', '.profile-stats-trophy-list li, #profile-stats-all-list li', function () {
          this.querySelectorAll('.library-scroll-text').forEach(stopLibraryTextScroll);
        })
        .on('click', '.profile-stats-trophy-list li[data-appid], #profile-stats-all-list li[data-appid]', function () {
          openTrophyRow(this);
        })
        .on('keydown', '.profile-stats-trophy-list li[data-appid], #profile-stats-all-list li[data-appid]', function (event) {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          openTrophyRow(this);
        });
      $('#profile-stats-close, #profile-stats > .overlay').on('click', closeProfileStats);
      $(document).on('keydown.profile-stats', (event) => {
        if (event.key === 'Escape' && $('#profile-stats').attr('aria-hidden') === 'false') {
          // Escape steps back out of the full list first, like its back button.
          if (allAchievementsOpen() || playtimeListOpen()) leaveProfileStatsList();
          else closeProfileStats();
        }
      });

      // Manual library entries are first-class launch/playtime records even when no achievement
      // provider supports the game. Picking the executable asks the library's own readers what it is
      // (util/manualGameDetect.js), so the dialog says whether its achievements will follow.
      const manualGameDetect = require(path.join(appPath, 'util/manualGameDetect.js'));
      const manualSteam = require(path.join(appPath, 'parser/steam.js'));
      const MANUAL_DETECT_SOURCES = { steamEmu: true, rpcs3: true, shadps4: true, kytyps5: true, xenia: true, xlln: true, markerpatch: true, madnesspatch: true, pcports: true, socialClub: true, ps4recomp: true, ps3recomp: true, ps5recomp: true };
      const manualDialog = $('#manual-game');
      const manualPicker = $('#manual-game-pick-exe');
      let manualExe = '';
      let manualFound = null;
      let manualView = null;
      let manualAutoAppid = '';
      let manualAutoName = '';
      // Read when written, not once here: this runs before the language file has landed.
      const addManualGameLabel = () => t('add-game-manually', 'Add game manually', 'Ajouter un jeu manuellement');
      const pickExeLabel = () => t('choose-the-game-executable', 'Choose the game executable', "Choisir l'exécutable du jeu");
      registerLocaleRefresh(function applyManualGameLabels() {
        $('#add-game-manually span').text(addManualGameLabel());
        $('#add-game-manually').attr({ title: addManualGameLabel(), 'aria-label': addManualGameLabel() });
        $('#manual-game-name-label').text(t('manual-game-name', 'Game name', 'Nom du jeu'));
        $('#manual-game-exe-label').text(pickExeLabel());
        $('#manual-game-platform-label').text(t('manual-game-platform', 'Platform', 'Plateforme'));
        $('#manual-game-platform-other').text(t('manual-game-platform-other', 'Other', 'Autre'));
        $('#manual-game-platform-nintendo').text(t('platform-nintendo', 'Nintendo', 'Nintendo'));
        $('#manual-game-appid-label').text(t('manual-game-appid-optional', 'Steam AppID (optional)', 'AppID Steam (facultatif)'));
        $('#manual-game-appid-hint').html(`<i class="fas fa-check" aria-hidden="true"></i> ${escapeHtml(t('manual-game-appid-detected', 'detected', 'détecté'))}`);
        $('#manual-game-cancel').text(t('cancel', 'Cancel', 'Annuler'));
      });

      const setManualBandImage = (selector, property, url) => {
        const el = $(selector).toggleClass(property === '--mg-art' ? 'has-art' : 'has-icon', !!url);
        if (url) el[0].style.setProperty(property, cssUrl(url));
        else el[0].style.removeProperty(property);
        return el;
      };
      const renderManualChecks = (checks, fresh) => {
        const list = $('#manual-game-checks');
        list.children('li').each((index, li) => {
          const check = checks[index];
          $(li).attr('data-state', check.state);
          $(li).children('i').attr('class', check.icon);
          $(li).find('small').text(check.label);
          $(li).find('b').text(check.value).attr('title', check.value);
        });
        // Restarting the animation is what makes a new verdict arrive the way Game Health's checks do.
        list.removeClass('is-fresh');
        if (fresh) {
          void list[0].offsetWidth;
          list.addClass('is-fresh');
        }
      };
      const pendingManualChecks = () => {
        const pending = t('manual-game-pending', 'To detect', 'À détecter');
        const card = (label) => ({ state: 'pending', icon: 'far fa-circle', label, value: pending });
        return [
          card(t('manual-game-check-emulator', 'Emulator', 'Émulateur')),
          card(t('manual-game-check-appid', 'Steam AppID', 'AppID Steam')),
          card(t('manual-game-check-achievements', 'Achievements', 'Succès')),
          { ...card(t('manual-game-check-playtime', 'Playtime', 'Temps de jeu')), value: t('manual-game-playtime-tracked', 'Tracked when it runs', 'Suivi au lancement') },
        ];
      };
      const setManualVerdict = (verdict) => {
        const chip = $('#manual-game-verdict');
        if (!verdict) return chip.prop('hidden', true).empty();
        return chip
          .attr('class', `manual-game-verdict is-${verdict.tone}`)
          .html(`<i class="${verdict.icon}" aria-hidden="true"></i> ${escapeHtml(verdict.text)}`)
          .prop('hidden', false);
      };
      const setManualNote = (text) => {
        $('#manual-game-note')
          .html(text ? `<i class="fas fa-info-circle" aria-hidden="true"></i> ${escapeHtml(text)}` : '')
          .toggle(!!text);
      };
      const syncManualTitle = () => $('#manual-game-title').text((manualExe && $('#manual-game-name').val().trim()) || addManualGameLabel());
      const syncManualAppidHint = () => $('#manual-game-appid-hint').prop('hidden', !manualAutoAppid || $('#manual-game-appid').val().trim() !== manualAutoAppid);
      // Add stays off until there is something to add, so the form says what it still needs.
      const syncManualSave = () => {
        const following = manualView && manualView.route === 'folder';
        const ready = !!manualExe && (following ? manualView.canAdd : !!$('#manual-game-name').val().trim());
        $('#manual-game-save').prop('disabled', !ready).text(following ? t('manual-game-follow-folder', 'Follow this folder', 'Suivre ce dossier') : t('blacklist-add-button', 'Add', 'Ajouter'));
      };

      const resetManualGame = () => {
        manualExe = '';
        manualFound = null;
        manualView = null;
        manualAutoAppid = '';
        manualAutoName = '';
        $('#manual-game-name, #manual-game-appid').val('').prop('disabled', false);
        $('#manual-game-platform').val('PC').prop('disabled', false);
        $('#manual-game-exe-path').text(t('manual-game-drop-hint', 'or click to choose it', 'ou clique pour le choisir')).removeAttr('title');
        manualPicker.removeClass('has-file is-drop-target');
        manualPicker.find('.manual-exe-action').text(t('manual-game-drop', 'Drop the executable here', "Glisse l'exécutable ici"));
        manualPicker.find('.manual-exe-change').text('');
        manualPicker.find('.manual-exe-icon').removeClass('has-icon fa-file').addClass('fa-file-import').css('background-image', '');
        setManualBandImage('#manual-game .manual-game-band', '--mg-art', '');
        setManualBandImage('#manual-game .manual-game-band-icon', '--mg-icon', '').removeClass('is-exe-icon');
        $('#manual-game-subtitle').text(t('manual-game-subtitle-empty', 'Pick its executable, AW Next recognises the rest', "Choisis son exécutable, AW Next reconnaît le reste"));
        $('#manual-game-appid-hint').prop('hidden', true);
        renderManualChecks(pendingManualChecks(), false);
        setManualVerdict(null);
        setManualNote('');
        syncManualTitle();
        syncManualSave();
      };
      const closeManualGame = () => {
        if (manualDialog.attr('aria-hidden') === 'true') return;
        manualExe = '';
        // The dialog plays its opening backwards before it is hidden (app.css .simple-modal.is-closing).
        manualDialog.attr('aria-hidden', 'true').addClass('is-closing');
        setTimeout(() => {
          if (manualDialog.attr('aria-hidden') === 'true') manualDialog.removeClass('is-closing').hide();
        }, 150);
        $('#add-game-manually').trigger('focus');
      };

      // The executable's own icon, read from its resources: the shell's answer is a generic glyph
      // for a file that carries none (util/exeIcon.js).
      const exeIconUrl = (exe) => {
        const icon = require(path.join(appPath, 'util/exeIcon.js')).extractIcon(exe);
        return icon ? `data:${icon.format === 'png' ? 'image/png' : 'image/x-icon'};base64,${icon.data.toString('base64')}` : '';
      };
      const isWatchedFolder = async (folder) => {
        const key = path.resolve(folder).toLowerCase();
        return (await userDir.get()).some((entry) => entry && entry.path && path.resolve(entry.path).toLowerCase() === key);
      };
      const isInLibrary = (appid) => !!appid && gameList.some((game) => game && (String(game.appid) === appid || String(game.steamappid) === appid));

      const applyManualDetection = (found, view) => {
        renderManualChecks(view.checks, true);
        setManualVerdict(view.verdict);
        setManualNote(view.note);
        // The detector names the console ("Nintendo Switch"); the list offers its maker.
        const foundPlatform = /nintendo|switch/i.test(found.platform || '') ? 'Nintendo' : found.platform;
        $('#manual-game-platform').val(found.name === 'Steam' ? 'Steam' : foundPlatform || 'PC');
        const typed = $('#manual-game-appid').val().trim();
        if (/^\d+$/.test(found.appid) && (!typed || typed === manualAutoAppid)) {
          manualAutoAppid = found.appid;
          $('#manual-game-appid').val(found.appid);
        }
        syncManualAppidHint();
        $('#manual-game-name, #manual-game-platform, #manual-game-appid').prop('disabled', view.route === 'folder');
        syncManualSave();
        if (!/^\d+$/.test(found.appid)) return;
        // Steam's own name beats the exe's product string ("Leading Brand UNDERTALE-type Software"),
        // unless the user already typed one.
        manualSteam
          .getAppNameByAppid(found.appid)
          .then((name) => {
            if (!name || manualFound !== found || $('#manual-game-name').val().trim() !== manualAutoName) return;
            manualAutoName = name;
            $('#manual-game-name').val(name);
            syncManualTitle();
          })
          .catch((err) => debug.log(`[manual-game] no Steam name for ${found.appid}: ${formatErr(err)}`));
        steamHeroBackground({ appid: found.appid })
          .then((art) => {
            if (art && manualFound === found) setManualBandImage('#manual-game .manual-game-band', '--mg-art', imageDisplayUrl(art));
          })
          .catch((err) => debug.log(`[manual-game] no artwork for ${found.appid}: ${formatErr(err)}`));
      };
      const detectManualExe = async (exe) => {
        let found;
        try {
          const readers = manualGameDetect.defaultReaders({ folderGames: (dir) => achievements.previewWatchedFolder(dir, MANUAL_DETECT_SOURCES) });
          // Read-only probe: a save folder the user follows can be the picked game's own folder (#250).
          found = await manualGameDetect.detectManualGame(exe, { ...readers, gameDirFor: (file) => resolveGameDirFromExe(file, { saveRootsBlock: false }) });
        } catch (err) {
          debug.log(`[manual-game] could not read ${exe} => ${formatErr(err)}`);
          found = { kind: 'none', name: '', appid: '', platform: 'PC', achievements: 'none', count: 0, games: [] };
        }
        // The scan resolves a nameless emulator the same way (achievements.js manualSteamAppid), so
        // the dialog can already show the AppID, the artwork and the name it will end up with.
        if (found.achievements === 'by-title') {
          const byName = String((await manualSteam.findAppidByName($('#manual-game-name').val().trim()).catch(() => '')) || '');
          if (/^\d+$/.test(byName)) found = { ...found, appid: byName, achievements: 'tracked' };
        }
        const watched = found.folder ? await isWatchedFolder(found.folder).catch(() => false) : false;
        if (manualExe !== exe) return;
        manualFound = found;
        manualView = manualGameDetect.describeDetection(found, { t, watched, inLibrary: isInLibrary(found.appid) });
        debug.log(`[manual-game] ${exe}: ${found.kind} ${found.name || '-'} appid=${found.appid || '-'} achievements=${found.achievements}`);
        applyManualDetection(found, manualView);
      };
      const chooseManualExe = (chosen) => {
        manualExe = chosen;
        manualFound = null;
        manualView = null;
        const iconUrl = exeIconUrl(chosen);
        // The picker becomes the file: its own icon, its name, and the folder it sits in below.
        manualPicker.addClass('has-file').find('.manual-exe-action').text(path.basename(chosen));
        manualPicker.find('.manual-exe-change').text(t('manual-game-change', 'Change', 'Changer'));
        manualPicker
          .find('.manual-exe-icon')
          .toggleClass('has-icon', !!iconUrl)
          .removeClass('fa-file-import')
          .toggleClass('fa-file', !iconUrl)
          .css('background-image', iconUrl ? cssUrl(iconUrl) : '');
        $('#manual-game-exe-path').text(path.dirname(chosen)).attr('title', chosen);
        // What the previous file filled in goes with it; what the user typed stays.
        if ($('#manual-game-appid').val().trim() === manualAutoAppid) $('#manual-game-appid').val('');
        manualAutoAppid = '';
        $('#manual-game-appid-hint').prop('hidden', true);
        const typedName = $('#manual-game-name').val().trim();
        if (!typedName || typedName === manualAutoName) {
          let detectedName = '';
          try {
            detectedName = require(path.join(appPath, 'util/pe.js')).readExeProductName(chosen) || '';
          } catch (err) {
            debug.log(`[manual-game] no product name in ${chosen} => ${formatErr(err)}`);
          }
          manualAutoName = detectedName || path.basename(chosen, path.extname(chosen));
          $('#manual-game-name').val(manualAutoName);
        }
        setManualBandImage('#manual-game .manual-game-band', '--mg-art', '');
        setManualBandImage('#manual-game .manual-game-band-icon', '--mg-icon', iconUrl).toggleClass('is-exe-icon', !!iconUrl);
        $('#manual-game-subtitle').text(addManualGameLabel());
        renderManualChecks(pendingManualChecks(), false);
        setManualVerdict(null);
        setManualNote('');
        syncManualTitle();
        syncManualSave();
        return detectManualExe(chosen);
      };

      $('#manual-game-name').on('input', () => {
        syncManualTitle();
        syncManualSave();
      });
      $('#manual-game-appid').on('input', syncManualAppidHint);
      $('#add-game-manually').on('click', () => {
        resetManualGame();
        manualDialog.removeClass('is-closing').attr('aria-hidden', 'false').show();
        setTimeout(() => manualPicker.trigger('focus'), 0);
      });
      $('#manual-game-cancel, #manual-game > .overlay').on('click', closeManualGame);
      $(document).on('keydown.manual-game', (event) => {
        if (event.key === 'Escape' && manualDialog.attr('aria-hidden') === 'false') closeManualGame();
      });
      manualPicker.on('click', async () => {
        const dialog = await remote.dialog.showOpenDialog(remote.getCurrentWindow(), {
          title: pickExeLabel(),
          filters: [{ name: t('dialog-filter-executables', 'Executables', 'Exécutables'), extensions: ['exe', 'bat', 'cmd'] }],
          properties: ['openFile', 'showHiddenFiles', 'dontAddToRecent'],
        });
        if (dialog.filePaths && dialog.filePaths[0]) chooseManualExe(dialog.filePaths[0]);
      });
      // A file dropped anywhere on the dialog is taken as the executable; without this Chromium would
      // open the dropped file in place of the app.
      manualDialog.on('dragover', (event) => {
        event.preventDefault();
        event.originalEvent.dataTransfer.dropEffect = 'copy';
        manualPicker.addClass('is-drop-target');
      });
      manualDialog.on('dragleave', (event) => {
        if (!manualDialog[0].contains(event.originalEvent.relatedTarget)) manualPicker.removeClass('is-drop-target');
      });
      manualDialog.on('drop', (event) => {
        event.preventDefault();
        manualPicker.removeClass('is-drop-target');
        const file = event.originalEvent.dataTransfer.files[0];
        const dropped = file ? require('electron').webUtils.getPathForFile(file) : '';
        if (/\.(exe|bat|cmd)$/i.test(dropped)) chooseManualExe(dropped);
      });

      const followManualFolder = async (folder) => {
        const key = path.resolve(folder).toLowerCase();
        const entries = await userDir.getEntries();
        const known = entries.some((entry) => path.resolve(entry.path).toLowerCase() === key);
        const next = known
          ? entries.map((entry) => (path.resolve(entry.path).toLowerCase() === key ? { ...entry, enabled: true } : entry))
          : [...entries, { path: folder, notify: true, origin: 'manual', enabled: true }];
        await userDir.save(next);
      };
      $('#manual-game form').on('submit', async (event) => {
        event.preventDefault();
        try {
          await saveManualGame();
        } catch (err) {
          debug.warn(`[manual-game] save failed => ${formatErr(err)}`);
          setManualNote(formatErr(err));
        }
      });
      // Adding by hand is a deliberate choice: it lifts the removal of exactly the ids that would hide
      // the new game (its AppIDs, its folder's local ids), never the listing that was removed.
      const liftRemovalsFor = async (folder, appids) => {
        const gameDir = await resolveGameDirFromExe(manualExe).catch(() => '');
        const localIds = [folder, gameDir].flatMap((dir) => blacklist.idsOf({ appid: '', data: { gameDir: dir } }));
        // A failed write must not lose the game being added: it is saved either way.
        await blacklist.lift([...appids.map(String), ...localIds]).catch((err) => debug.error(err));
      };
      const saveManualGame = async () => {
        if (manualView && manualView.route === 'folder') {
          if (!manualView.canAdd) return;
          await liftRemovalsFor(manualFound.folder, (manualFound.games || []).map((game) => game.appid));
          await followManualFolder(manualFound.folder);
          closeManualGame();
          app.onStart();
          return;
        }
        const title = $('#manual-game-name').val().trim();
        if (!title || !manualExe || !fs.existsSync(manualExe)) {
          if (!title) $('#manual-game-name').trigger('focus');
          else manualPicker.trigger('focus');
          return;
        }
        await liftRemovalsFor(path.dirname(manualExe), [$('#manual-game-appid').val().trim(), (manualFound && manualFound.appid) || '']);
        const entry = manualGames.upsert({
          title,
          exe: manualExe,
          platform: $('#manual-game-platform').val() || 'PC',
          storeAppId: $('#manual-game-appid').val().trim(),
        });
        await exeList.add({ appid: entry.id, exe: entry.exe, args: '', picked: true });
        gameIndex.upsert({ appid: entry.id, name: entry.title, binary: path.basename(entry.exe), exePath: entry.exe, source: 'Manual', steamappid: entry.storeAppId });
        closeManualGame();
        app.onStart();
      };

      // On a genuine first run, defer the initial library scan until the onboarding guide is done:
      // onboarding lets the user set their profile (and game folders), and finish()/skip()
      // trigger the first scan via resetUI()/onStart(). Scanning here too would run a duplicate
      // pass before the user has chosen folders or sources.
      if (app.config.general?.onboardingCompleted === true) {
        app.onStart();
      }
      // After an update to a newer stable version, Settings > What's new opens once on its notes.
      if (window.AchievementWhatsNew) window.AchievementWhatsNew.afterStart(app);

      // Empty-state call to action: jump straight to Settings → Folders so a first-time user with no
      // detected games knows where to point the app. Bound once (static element, survives onStart re-runs).
      $('#empty-open-folders').on('click', function () {
        $('title-bar').trigger('open-settings');
        $("#settingNav li[data-view='folder']").trigger('click');
      });

      $('#empty-detect-games').on('click', async function () {
        const self = $(this);
        if (self.hasClass('is-busy')) return;
        const status = $('#game-list .isEmpty .empty-status');
        self.addClass('is-busy').attr('aria-disabled', 'true');
        status.text(t('empty-detect-running', 'Looking for games on this PC…', 'Recherche des jeux sur ce PC…'));
        try {
          const added = await addDetectedGameFolders();
          if (added === 0) {
            status.text(t('empty-detect-none', 'Nothing new found. Add a folder yourself if a game is missing.', 'Rien de nouveau trouvé. Ajoute un dossier toi-même si un jeu manque.'));
            return;
          }
          status.text(t('empty-detect-found', 'Folders found: {count}. Loading your games…', 'Dossiers trouvés : {count}. Chargement de tes jeux…', { count: added }));
          app.onStart();
        } catch (err) {
          debug.error(`empty-state detection failed => ${formatErr(err)}`);
          status.text(t('error-while-auto-finding-folder-s', 'Error while auto-finding folder(s)', 'Erreur lors de la recherche automatique de dossiers'));
        } finally {
          self.removeClass('is-busy').removeAttr('aria-disabled');
        }
      });

      // Reveal a hidden achievement's masked description in place. Delegated from the stable #achievement
      // container (the list is rebuilt on every game open), so it's bound exactly once here.
      $('#achievement').on('click', '.achievement .content .description.masked-desc', function () {
        const el = $(this);
        const real = el.data('desc');
        if (real == null) return;
        // Plain text now, but still the focused element: tabindex -1 keeps the keyboard where it was.
        el.text(real).removeClass('masked-desc').removeAttr('role').attr('tabindex', '-1');
      });

      // Settings → Ubisoft / Uplay R1/R2: keep the bundled package and the targeted batch action
      // visible without exposing loader filenames, architecture switches or INI details. The package
      // verification is the same import/PE/capability gate used immediately before an installation.
      let uplayPackageCheck = null;
      let uplayBatchRunning = false;
      const uplaySettingsText = (key, fallback, params = {}) => {
        const localized = window.appLocale && window.appLocale.settings && window.appLocale.settings.emulator && window.appLocale.settings.emulator.uplay;
        return String(appInterpolate((localized && localized[key]) || fallback, params));
      };
      const setUplayPackageStatus = (state, text) => {
        const status = $('#uplay-r2-package-status');
        const icon = state === 'checking' ? 'fa-circle-notch fa-spin' : state === 'ready' ? 'fa-check-circle' : 'fa-exclamation-circle';
        status.attr('data-state', state).find('i').attr('class', `fas ${icon}`);
        $('#uplay-r2-package-status-text').text(text);
      };
      const verifyUplayPackage = async ({ announce = false } = {}) => {
        if (uplayPackageCheck) return uplayPackageCheck;
        const button = $('#verify-uplay-r2-package');
        setUplayPackageStatus('checking', uplaySettingsText('checking', 'Checking…'));
        button.prop('disabled', true);
        uplayPackageCheck = (async () => {
          try {
            const cache = await uplayR2Installer.ensureBundledEmulatorDlls({
              cacheDir: appToolCaches.toolCacheDir(getUserDataPath(), 'uplayR2'),
              log: debug,
            });
            if (!cache.complete) throw new Error('The integrated Uplay R1/R2 repair package is incomplete');
            setUplayPackageStatus(
              'ready',
              cache.customNames.length
                ? uplaySettingsText('customReady', 'Custom DLLs ready')
                : uplaySettingsText('ready', 'Ready')
            );
            if (announce) $('#uplay-r2-settings-result').text(uplaySettingsText('verifySuccess', 'The integrated repair package is valid and ready.'));
            return cache;
          } catch (err) {
            debug.error(`[uplayR2 settings] package verification failed => ${formatErr(err)}`);
            setUplayPackageStatus('error', uplaySettingsText('attention', 'Needs attention'));
            $('#uplay-r2-settings-result').text(
              uplaySettingsText('verifyFailure', 'The integrated repair package could not be verified. No game files were changed.')
            );
            return null;
          } finally {
            button.prop('disabled', false);
            uplayPackageCheck = null;
          }
        })();
        return uplayPackageCheck;
      };

      // Opening the tab prepares the private validated cache in the background. The explicit button
      // deliberately runs the integrity check again and reports its result in the card.
      $("#settingNav li[data-view='uplay']").on('click', function () {
        if ($('#uplay-r2-package-status').attr('data-state') !== 'ready') verifyUplayPackage();
      });
      $('#verify-uplay-r2-package').on('click', function () {
        verifyUplayPackage({ announce: true });
      });
      $('#import-uplay-r2-loaders').on('click', async function () {
        const button = $(this);
        const picked = await remote.dialog.showOpenDialog(remote.getCurrentWindow(), {
          title: uplaySettingsText('import', 'Import or replace DLLs'),
          properties: ['openFile', 'multiSelections', 'dontAddToRecent'],
          filters: [
            { name: t('uplay-r2-dll-filter', 'Uplay R1/R2 loader', 'Loader Uplay R1/R2'), extensions: ['dll'] },
            { name: t('archives', 'Archives', 'Archives'), extensions: ['7z', 'zip'] },
          ],
        });
        if (picked.canceled || !picked.filePaths || picked.filePaths.length === 0) return;
        button.prop('disabled', true);
        try {
          const cacheDir = appToolCaches.toolCacheDir(getUserDataPath(), 'uplayR2');
          for (const packagePath of picked.filePaths) {
            await uplayR2Installer.importPackage({ packagePath, cacheDir, log: debug });
          }
          await uplayR2Installer.ensureBundledEmulatorDlls({ cacheDir, log: debug });
          setUplayPackageStatus('ready', uplaySettingsText('customReady', 'Custom DLLs ready'));
          $('#uplay-r2-settings-result').text(
            uplaySettingsText('importSuccess', '{count} selected file(s) imported for the next repair.', { count: picked.filePaths.length })
          );
        } catch (err) {
          debug.error(`[uplayR2 settings] loader import failed => ${formatErr(err)}`);
          setUplayPackageStatus('error', uplaySettingsText('attention', 'Needs attention'));
          $('#uplay-r2-settings-result').text(uplaySettingsText('importFailure', 'The selected DLL could not be imported.'));
        } finally {
          button.prop('disabled', false);
        }
      });
      $('#restore-uplay-r2-loaders').on('click', async function () {
        const button = $(this).prop('disabled', true);
        try {
          await uplayR2Installer.ensureBundledEmulatorDlls({
            cacheDir: appToolCaches.toolCacheDir(getUserDataPath(), 'uplayR2'),
            log: debug,
            replaceExisting: true,
          });
          setUplayPackageStatus('ready', uplaySettingsText('ready', 'Ready'));
          $('#uplay-r2-settings-result').text(uplaySettingsText('restoreSuccess', 'The integrated DLLs have been restored.'));
        } catch (err) {
          debug.error(`[uplayR2 settings] integrated loader restore failed => ${formatErr(err)}`);
          setUplayPackageStatus('error', uplaySettingsText('attention', 'Needs attention'));
          $('#uplay-r2-settings-result').text(uplaySettingsText('verifyFailure', 'The integrated repair package could not be verified. No game files were changed.'));
        } finally {
          button.prop('disabled', false);
        }
      });
      /*
        Steam / GBE Fork: a dll the user imported by hand replaces the downloaded one for its own
        architecture, on every fix and every automatic fix. The state is read from the cache folder
        and never from GitHub, because opening a settings tab must not start a release download.
      */
      const gbeSettingsText = (key, fallback, params = {}) => {
        const localized = window.appLocale && window.appLocale.settings && window.appLocale.settings.emulator && window.appLocale.settings.emulator.gbe;
        return String(appInterpolate((localized && localized[key]) || fallback, params));
      };
      const gbeCacheDir = () => appToolCaches.toolCacheDir(getUserDataPath(), 'gbeFork');
      const refreshGbeDllStatus = () => {
        let state = 'error';
        let text = gbeSettingsText('attention', 'Needs attention');
        try {
          const info = gbeInstaller.describeCache(gbeCacheDir());
          if (info.invalid.length > 0) {
            $('#gbe-dll-result').text(info.invalid.map((entry) => `${entry.name}: ${entry.error}`).join(', '));
          } else if (info.custom.length > 0) {
            state = 'ready';
            text = gbeSettingsText('customReady', 'Imported DLL in use ({files})', { files: info.custom.join(', ') });
          } else if (info.tag) {
            state = 'ready';
            text = gbeSettingsText('officialReady', 'Official build ({tag})', { tag: info.tag });
          } else {
            state = 'pending';
            text = gbeSettingsText('notDownloaded', 'Downloaded on the first fix');
          }
        } catch (err) {
          debug.error(`[gbe settings] cache state could not be read => ${formatErr(err)}`);
        }
        const icon = state === 'ready' ? 'fa-check-circle' : state === 'pending' ? 'fa-cloud-download-alt' : 'fa-exclamation-circle';
        $('#gbe-dll-status').attr('data-state', state === 'ready' ? 'ready' : state === 'pending' ? 'checking' : 'error').find('i').attr('class', `fas ${icon}`);
        $('#gbe-dll-status-text').text(text);
      };
      $("#settingNav li[data-view='emulator']").on('click', refreshGbeDllStatus);

      // Consoles & ports (#226): each switch that is on says how many games it brought in, or what to do when none.
      const refreshPortStatus = () => {
        const words = (window.appLocale && window.appLocale.settings && window.appLocale.settings.emulator && window.appLocale.settings.emulator.ports) || {};
        const counts = portSources.portGameCounts(gameList);
        for (const key of Object.keys(portSources.PORT_SOURCES)) {
          const status = portSources.portStatus($(`#option_${key}`).val() === 'true', counts[key]);
          const line = $(`#port-status-${key}`);
          line.attr('data-state', status.kind).prop('hidden', !status.kind);
          if (status.kind === 'found') line.text(String(appInterpolate(words.found || '{count} found in your library', { count: status.count })));
          if (status.kind === 'none') line.text(String(words.none || 'None found yet: run Smart Find in Settings > Folders, or add its folder there.'));
        }
      };
      $("#settingNav li[data-view='ports']").on('click', refreshPortStatus);
      $('#options-source-consoles select, #options-source-recomp select, #options-source-ports select').on('change', refreshPortStatus);
      refreshGbeDllStatus();

      $('#import-gbe-dll').on('click', async function () {
        const button = $(this);
        const picked = await remote.dialog.showOpenDialog(remote.getCurrentWindow(), {
          title: gbeSettingsText('import', 'Import or replace the DLL'),
          properties: ['openFile', 'multiSelections', 'dontAddToRecent'],
          filters: [
            { name: gbeSettingsText('dllFilter', 'steam_api DLL'), extensions: ['dll'] },
            { name: t('archives', 'Archives', 'Archives'), extensions: ['7z', 'zip'] },
          ],
        });
        if (picked.canceled || !picked.filePaths || picked.filePaths.length === 0) return;
        button.prop('disabled', true);
        try {
          const cacheDir = gbeCacheDir();
          const names = new Set();
          for (const packagePath of picked.filePaths) {
            const imported = await gbeInstaller.importCustomDlls({ packagePath, cacheDir, log: debug });
            for (const name of imported.custom.names) names.add(name);
          }
          $('#gbe-dll-result').text(gbeSettingsText('importSuccess', '{files} will be installed by the next fix.', { files: [...names].join(', ') }));
        } catch (err) {
          debug.error(`[gbe settings] dll import failed => ${formatErr(err)}`);
          $('#gbe-dll-result').text(gbeSettingsText('importFailure', 'The selected file could not be imported: {reason}', { reason: formatErr(err) }));
        } finally {
          button.prop('disabled', false);
          refreshGbeDllStatus();
        }
      });

      $('#restore-gbe-dll').on('click', function () {
        const button = $(this).prop('disabled', true);
        try {
          gbeInstaller.clearCustomDlls({ cacheDir: gbeCacheDir() });
          $('#gbe-dll-result').text(gbeSettingsText('restoreSuccess', 'The official GBE Fork build is used again.'));
        } catch (err) {
          debug.error(`[gbe settings] imported dll could not be removed => ${formatErr(err)}`);
          $('#gbe-dll-result').text(gbeSettingsText('restoreFailure', 'The imported DLL could not be removed.'));
        } finally {
          button.prop('disabled', false);
          refreshGbeDllStatus();
        }
      });

      $('#repair-all-uplay-r2').on('click', async function () {
        if (uplayBatchRunning) return;
        const button = $(this);
        const result = $('#uplay-r2-settings-result');
        const targets = gameList.filter(
          // A batch never takes online play away: online-fix games are fixed one by one, after a warning.
          (game) =>
            game && game.gameDir && fs.existsSync(game.gameDir) && uplayR2.isUplayR2Game(game, game.appid) && !crackLoaderDetect.servesOnlinePlay(game.gameDir)
        );
        if (targets.length === 0) {
          result.text(uplaySettingsText('noGames', 'No detected Uplay R1/R2 game has a known installation folder.'));
          return;
        }
        const repairPackage = await verifyUplayPackage();
        if (!repairPackage) return;
        const confirmation = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
          type: 'question',
          buttons: [uplaySettingsText('repairConfirm', 'Repair games'), t('cancel', 'Cancel', 'Annuler')],
          defaultId: 0,
          cancelId: 1,
          noLink: true,
          title: uplaySettingsText('repairTitle', 'Repair detected Uplay R1/R2 games'),
          message: uplaySettingsText(
            'repairConfirmMessage',
            'Repair {count} detected Uplay R1/R2 game(s)? Existing files are backed up and every result is validated.',
            { count: targets.length }
          ),
        });
        if (confirmation.response !== 0) return;

        uplayBatchRunning = true;
        button.prop('disabled', true);
        let repaired = 0;
        let unchanged = 0;
        let failed = 0;
        try {
          for (let index = 0; index < targets.length; index++) {
            const game = targets[index];
            result.text(
              uplaySettingsText('repairing', 'Repairing {current} / {total} — {game}', {
                current: index + 1,
                total: targets.length,
                game: game.name || game.appid,
              })
            );
            try {
              const summary = await applyUplayR2Repair({
                game,
                gameDir: game.gameDir,
                appid: game.appid,
                interactive: false,
                showResult: false,
              });
              if (!summary) throw new Error('Uplay R1/R2 repair did not produce a validated result');
              if (summary.changed) repaired++;
              else unchanged++;
            } catch (err) {
              failed++;
              debug.error(`[uplayR2 settings] ${game.appid} (${game.name}) failed => ${formatErr(err)}`);
            }
          }
          result.text(
            uplaySettingsText('repairResult', 'Done — {repaired} repaired, {unchanged} already healthy, {failed} failed.', {
              repaired,
              unchanged,
              failed,
            })
          );
        } finally {
          button.prop('disabled', false);
          uplayBatchRunning = false;
        }
      });

      // Settings → Advanced: "Fix all games". Runs the same emulator-fix chain the per-scan auto-apply
      // uses (achievements.autoApplyEmulatorFix) over every emulator-detected game that has a real
      // install folder. Sequential + per-game try/catch so one failure never aborts the batch.
      let fixAllRunning = false;
      $('#fix-all-games').on('click', async function () {
        if (fixAllRunning) return;
        const result = $('#fix-all-result');
        // Only games with a live install dir, a usable appid/schema and an emulator signal -
        // never touch plain legit Steam installs.
        const detected = gameList.filter((g) => {
          if (!g || !g.gameDir || !fs.existsSync(g.gameDir)) return false;
          // As in the Uplay batch: an online-fix game is only ever fixed on its own, after a warning.
          if (crackLoaderDetect.servesOnlinePlay(g.gameDir)) return false;
          const isUplay = uplayR2.isUplayR2Game(g, g.appid);
          const isSteamEmulator =
            /^\d+$/.test(String(g.appid)) &&
            g.achievement &&
            Array.isArray(g.achievement.list) &&
            g.achievement.list.length > 0 &&
            (g.hasSteamApiDll === true || !!g.steamSettings || g.source === 'GBE Fork' || g.source === 'Goldberg');
          return isUplay || isSteamEmulator;
        });
        if (detected.length === 0) {
          result.text(t('no-detected-game-with-a-known-install-folder-to-fix', 'No detected game with a known install folder to fix.', 'Aucun jeu détecté avec un dossier d’installation connu à réparer.'));
          return;
        }
        // Games a crack serves are asked about one by one: a pass never replaces a crack on its own.
        const button = $(this);
        const finish = () => {
          button.css('pointer-events', 'initial');
          $('#repair-data').prop('disabled', false);
          fixAllRunning = false;
        };
        fixAllRunning = true;
        button.css('pointer-events', 'none');
        $('#repair-data').prop('disabled', true);
        let cracks = new Map();
        let picked = null;
        try {
          const steamGames = detected.filter((g) => !uplayR2.isUplayR2Game(g, g.appid));
          cracks = await bulkCracksOf(steamGames, (done, total) => result.text(`${t('gh-loading', 'Checking…', 'Vérification…')} ${done} / ${total}`));
          picked = await confirmFixAll(detected.length - cracks.size, [...cracks.values()]);
        } catch (err) {
          debug.log(`[fix-all] could not start => ${formatErr(err)}`);
        }
        result.text('');
        if (!picked) {
          finish();
          return;
        }
        const replacing = new Set(picked);
        const targets = detected.filter((g) => !cracks.has(String(g.appid)) || replacing.has(String(g.appid)));
        const kept = [...cracks.values()].filter((entry) => entry.kept);
        for (const { game, name } of kept) debug.log(`[fix-all] ${game.appid} (${game.name}) skipped - runs on ${name}, which the fix does not replace`);
        let fixed = 0;
        let failed = 0;
        for (let i = 0; i < targets.length; i++) {
          const game = targets[i];
          result.text((t('fixing', 'Fixing', 'Réparation')) + ` ${i + 1} / ${targets.length} - ${game.name}`);
          // One undo record per game, so Game Health can take this game's part of the pass back.
          let bulkRecord = null;
          try {
            if (uplayR2.isUplayR2Game(game, game.appid)) {
              const summary = await applyUplayR2Repair({
                game,
                gameDir: game.gameDir,
                appid: game.appid,
                interactive: false,
                showResult: false,
              });
              if (!summary) throw new Error('Uplay R1/R2 repair did not produce a validated result');
              debug.log(
                `[fix-all] ${game.appid} (${game.name}) Uplay R1/R2 ${summary.changed ? 'repaired' : 'already valid'} in ${summary.runtimeDirs.join(', ')}`
              );
              fixed++;
              continue;
            }
            const crack = cracks.get(String(game.appid)) || null;
            if (crack) {
              const readiness = await manualFixInterfacesReady({ gameDir: game.gameDir, game, writableAppid: game.appid });
              if (!readiness.ready) {
                debug.log(`[fix-all] ${game.appid} (${game.name}) skipped - no steam_interfaces.txt can be made (${readiness.reason})`);
                continue;
              }
            }
            const detectedEmu = goldberg.detectEmulator(game.gameDir);
            const detectedExe = exeDetect.detect(game.gameDir, game.name || '', { dllPaths: detectedEmu.dll });
            bulkRecord = startRepairRecord(game.appid, 'fix-all', () => emulatorFixRoots({ gameDir: game.gameDir, game, writableAppid: game.appid, exePath: detectedExe && detectedExe.full }));
            const backup = createAutomaticGbeBackup({
              appid: game.appid,
              gameDir: game.gameDir,
              steamSettings: game.steamSettings || detectedEmu.steamSettings,
            });
            if (crack && !(backup && backup.backupDir)) throw new Error('no restore point could be made before replacing the crack');
            const schema = {
              name: game.name,
              achievement: {
                total: game.achievement && game.achievement.total,
                list: game.achievement && Array.isArray(game.achievement.list) ? game.achievement.list.map((a) => ({ ...machineTranslation.sourceTextsOf(a) })) : [],
              },
            };
            // Written into every folder below: a cached list that predates a DLC would leave it out.
            await steamParser.refreshListBeforeWrite(
              {
                appID: game.appid,
                lang: schemaLanguage.get(game.appid) || (app.config.achievement && app.config.achievement.lang),
                disableAutoRefresh: app.config.achievement?.disableAutoRefresh === true,
              },
              schema.achievement.list
            );
            const setup = await achievements.autoApplyEmulatorFix({
              gameDir: game.gameDir,
              gameName: game.name,
              appid: game.appid,
              steamSettings: game.steamSettings || detectedEmu.steamSettings,
              option: app.config,
              detectedEmu,
              detectedExe,
              skipAdvanced: true,
              schema,
            });
            // Left as it was (a SteamStub exe with Steamless off): counted as skipped, not fixed.
            if (setup.skipped) {
              debug.log(`[fix-all] ${game.appid} (${game.name}) skipped - ${setup.reason}`);
              continue;
            }
            const repairDirs = new Set(setup.steamSettingsDirs || []);
            if (crack) {
              const runtimeDirs = [...repairDirs].map((dir) => path.dirname(dir));
              await replaceCrackLeftovers({
                game,
                gameDir: game.gameDir,
                dirs: [game.gameDir, ...runtimeDirs, ...detectedEmu.dll.map((dll) => path.dirname(dll))],
                settingsDirs: [...repairDirs],
                backup,
                writableAppid: game.appid,
                emuCfg: app.config.emulator || {},
              });
              debug.log(`[fix-all] ${game.appid} (${game.name}) replaced ${crack.name}`);
            }
            if (game.steamSettings) repairDirs.add(game.steamSettings);
            if (detectedEmu.steamSettings) repairDirs.add(detectedEmu.steamSettings);
            const downloadIcon =
              app.config.achievement && app.config.achievement.goldbergDownloadIcons
                ? (() => {
                    const request = require('request-zero');
                    return async (url, dir) => {
                      const r = await request.download(url, dir);
                      return r && r.path;
                    };
                  })()
                : undefined;
            for (const steamSettingsDir of repairDirs) {
              if (!steamSettingsDir) continue;
              const summary = await goldberg.repair({
                steamSettings: steamSettingsDir,
                appid: game.appid,
                schema,
                downloadIcon,
                fetchDlc: (id) => steamParser.getDLCList(id),
                fetchStats: (id) => require(path.join(appPath, 'parser/statProgress.js')).fetchCommunityStats(id, { cacheDir: getUserDataPath() }),
                // Same two opt-ins as the single-game repair - all the more so here, where one click
                // rewrites dozens of folders at once.
                writeDlc: app.config.emulator && app.config.emulator.manageDlc === true,
                ...goldberg.userIdentity(app.config, schemaLanguage.get(game.appid) || (app.config.achievement && app.config.achievement.lang)),
              });
              // The bulk pass has no per-game dialog to report into, so the log is the only record.
              // Worth keeping: it is the one path that can repair dozens of games in a row.
              debug.log(
                `[fix-all] ${game.appid} (${game.name}) wrote ${summary.achievementsJson.length} entries to ${steamSettingsDir}` +
                  (downloadIcon ? ` + icons: ${summary.icons.downloaded} dl, ${summary.icons.failed} fail` : '') +
                  (summary.icons.unavailable ? ' (no achievement artwork published for this appid yet)' : '')
              );
              try {
                goldberg.seedRuntimeSave({
                  appid: game.appid,
                  schema,
                  steamSettings: steamSettingsDir,
                  types: ['gbe'],
                });
              } catch (seedErr) {
                debug.log(`[fix-all] ${game.appid} (${game.name}) runtime seed failed => ${seedErr}`);
              }
            }
            fixed++;
          } catch (err) {
            failed++;
            // This game goes back to how it was; the others in the pass are untouched by its failure.
            failRepairRecord(bulkRecord, err);
            bulkRecord = null;
            debug.log(`[fix-all] ${game.appid} (${game.name}) failed => ${err}`);
            // A quarantined package fails every remaining game in exactly the same way, so stop the
            // bulk pass and explain it once instead of counting dozens of identical failures.
            if (isEmulatorPackageBlocked(err)) {
              await reportEmulatorPackageBlocked(err);
              break;
            }
          } finally {
            endRepairRecord(bulkRecord);
          }
        }
        // Every other game: runs on a crack the fix leaves alone, was not ticked, or has no use for it.
        const skipped = detected.length - fixed - failed;
        result.text(
          t('done-x-game-s-fixed-x-skipped-x-failed', 'Done - {fixed} game(s) fixed, {skipped} skipped, {failed} failed.', 'Terminé - {fixed} jeu(x) réparé(s), {skipped} ignoré(s), {failed} en échec.', { fixed, skipped, failed })
        );
        finish();
      });

      remote.app.on('second-instance', () => {});
    } catch (err) {
      debug.log(err);
      app.errorExit(err);
    }
  });
})(window.jQuery, window, document);

function getArgs(argv) {
  if (argv[1]) {
    if (argv[1].includes('ach:')) {
      argv[1] = argv[1].replace('ach:', '');
      argv = args_split(argv[1]);
    }
  }

  return args(argv);
}
