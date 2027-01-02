'use strict';

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
  debug?.error?.(`Uncaught exception: ${err && err.stack ? err.stack : err}`); // debug may not be assigned yet if this fires during startup
  // The main process supervises and restarts the monitor.
  process.exit(1);
});

/*
  A rejection nobody handled means a subsystem gave up mid-flight, and the process kept running with
  it dead: the heartbeat still beat, so the supervisor saw a healthy monitor tracking nothing. The
  parent restarts this process on exit, so exiting is what actually recovers - but only for several
  close together, since one lost promise is not worth dropping every watcher for.
*/
const tooManyRejections = require('./util/rejectionBudget.js').createRejectionBudget();

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
  debug?.error?.(`Unhandled promise rejection: ${reason && reason.stack ? reason.stack : reason}`);
  if (!tooManyRejections()) return;
  debug?.error?.('Too many unhandled rejections - exiting so the app can start a healthy monitor');
  exitAfterSavingPlaytime(1);
});

// Terminate the controller HID worker thread cleanly when the monitor is asked to stop.
for (const signal of ['SIGTERM', 'SIGINT']) {
  try {
    process.on(signal, () => {
      try {
        overlayControllerService?.shutdown('signal');
      } catch {}
      exitAfterSavingPlaytime();
    });
  } catch {}
}

require('./util/exitWithParent.js').exitWithParent(process, {
  onExit: () => overlayControllerService?.shutdown('app-gone'),
  exit: () => exitAfterSavingPlaytime(),
});

// Quitting the app while a game runs used to drop the session; a stuck write never holds the exit.
function exitAfterSavingPlaytime(code = 0) {
  try {
    require('./notification/clip.js').shutdown();
  } catch {}
  try {
    universeLanServer.stop();
  } catch {}
  let save = Promise.resolve();
  try {
    save = playtimeMonitorEmitter?.saveActiveSessions?.() ?? save;
  } catch {}
  const timeout = new Promise((resolve) => setTimeout(resolve, 2000));
  Promise.race([save, timeout]).finally(() => process.exit(code));
}

const debug = require('./util/log.js');
// Use a separate mutex from the legacy watchdog.
const instance = new (require('single-instance'))('Achievement Watchdog 3.0');
const { spawn } = require('child_process');
const path = require('path');
const watch = require('./util/nodeWatch.js');
const { createFreshWrites } = require('./util/freshWrite.js');
// RPCS3 says which game it runs in its log; read only when the overlay shortcut opens.
const overlayTarget = require('./util/overlayTarget.js').createOverlayTarget({
  emulatorGame: () =>
    require('./console/rpcs3Current.js').currentGame({
      processes: () => (process.platform === 'win32' ? require('./util/processSnapshot.js') : require('./util/procSnapshot.js')).listSync(),
      emulatorDirs: () => require('./console/watcherKit.js').watchedFolders(),
      targets: () => require('./console/rpcs3Watch.js')._internal.discover(),
    }),
});
const tasklist = require('./util/tasklist');
const { queryUserNotificationState } = require('./queryUserNotificationState.js');
const { createUnlistedGameCheck } = require('./util/unlistedGame.js');
const moment = require('moment');
const websocket = require('./websocket.js');
const processPriority = require('./util/priority.js');
const fs = require('fs');
// Only reached when an unknown appid needs its Steam name resolved (see loadSteamData below).
const settings = require('./settings.js');
const monitor = require('./monitor.js');
const parseWithRetry = require('./util/parseWithRetry.js');
const waitForFileStable = require('./util/waitForFileStable.js');
const { createChangeCoalescer } = require('./util/changeCoalescer.js');
const { catchUpFiles, matchesRoot, unlockedSince } = require('./util/rootCatchUp.js');
const { createRemovedSaves, withoutRemoved } = require('./util/removedSaves.js');
const { answering } = require('./util/folderReach.js');
const { fileStamp, sameStamp } = require('./util/fileStamp.js');
const notificationDedup = require('./util/notificationDedup.js');
const { reachesProgressMilestone, onePopupPerStat } = require('./util/progressMilestone.js');
const { createProgressNotify } = require('./util/watcherProgress.js');
const steam = require('./steam.js');
const track = require('./track.js');
const { safeEnv } = require('./util/safeEnv.js');
const discoveryHost = require('./util/discoveryHost.js');
const subsystemHealth = require('./util/subsystemHealth.js');
const playtimeMonitor = require('./playtime/monitor.js');
const { describeActiveGames, runsGame } = require('./playtime/seed.js');
const notify = require('./notification/toaster.js');
const { notifyOptions, unlockRarity, createUnlockNotify } = require('./notification/notifyOptions.js');
const { souvenirOptions } = require('./notification/withSouvenir.js');
const shadps4Watch = require('./console/shadps4Watch.js');
const rpcs3Watch = require('./console/rpcs3Watch.js');
const kytyps5Watch = require('./console/kytyps5Watch.js');
const xeniaWatch = require('./console/xeniaWatch.js');
const x360ProfileWatch = require('./console/x360ProfileWatch.js');
const trophynxWatch = require('./console/trophynxWatch.js');
const greenyWatch = require('./console/greenyWatch.js');
const switchEmuWatch = require('./console/switchEmuWatch.js');
const switchPortsWatch = require('./console/switchPortsWatch.js');
const xllnWatch = require('./console/xllnWatch.js');
const markerpatchWatch = require('./console/markerpatchWatch.js');
const madnesspatchWatch = require('./console/madnesspatchWatch.js');
const protoachievementsWatch = require('./console/protoachievementsWatch.js');
const meritlineWatch = require('./console/meritlineWatch.js');
const pcportsWatch = require('./console/pcportsWatch.js');
const recompPortsWatch = require('./console/recompPortsWatch.js');
const x360RecompWatch = require('./console/x360RecompWatch.js');
const ps4RecompWatch = require('./console/ps4RecompWatch.js');
const ps3RecompWatch = require('./console/ps3RecompWatch.js');
const ps5RecompWatch = require('./console/ps5RecompWatch.js');
const recompLauncherWatch = require('./console/recompLauncherWatch.js');
const eaWatch = require('./console/eaWatch.js');
const gogWatch = require('./console/gogWatch.js');
const ubisoftWatch = require('./console/ubisoftWatch.js');
const runeUplayWatch = require('./console/runeUplayWatch.js');
const remedyEpicWatch = require('./console/remedyEpicWatch.js');
const retroAchievementsWatch = require('./console/retroAchievementsWatch.js');
const anadiusWatch = require('./console/anadiusWatch.js');
const { isWinRTAvailable, canAppShowToast } = require('./util/powertoast');
const { isFullscreenAppRunning } = require('./queryUserNotificationState.js');
const { createOverlayControllerService } = require('./console/controller/overlay-controller-service.js');
const humanizeDuration = require('humanize-duration');
const { resolvePowerShell } = require('./util/powershell.js');
const { sendEscapeToFocusedWindow, addExcludedPid } = require('./util/sendKey.js');
const toastIdentity = require('./util/toastIdentity.js');
const { userDataDir } = require('./util/userData.js');
const { platinumLikeForGame, finalCollectAllName } = require('./util/platinumLike.js');
const { completionOf, completionRate } = require('./util/completionPopup.js');
const { dlcSetOf } = require('./util/dlcSet.js');
const { steamHeaderImage, steamLibraryImage, steamSquareLogo, customGameIcon, executableIcon, highResExecutableIcon } = require('./util/steamArtwork.js');
const { sharedAppModulePath } = require('./util/sharedAppModule.js');
const { DEFAULT_HOTKEY, DEFAULT_CONTROLLER_BINDINGS } = require(sharedAppModulePath('settings.js'));
const { userDirFile } = require(sharedAppModulePath('parser/userDirEntries.js'));
const { SOURCE_LABEL } = require(sharedAppModulePath('util/sourceIdentity.js'));
const { gameIndexFiles, optionsFile } = require(sharedAppModulePath('util/dataLayout.js'));
const localIcons = require(sharedAppModulePath('util/localIcons.js'));
const rarityTiers = require(sharedAppModulePath('util/rarityTiers.js'));
const winHosts = require(sharedAppModulePath('util/winHosts.js'));
const saveRedirects = require(sharedAppModulePath('util/saveRedirects.js'));
const shortcutSaveIds = require(sharedAppModulePath('util/shortcutSaveIds.js'));
const xboxPc = require(sharedAppModulePath('parser/xboxPcCore.js'));
const progressMute = require(sharedAppModulePath('parser/progressMute.js'));
const playtimeText = require(sharedAppModulePath('util/playtimeText.js'));
progressMute.setUserDataPath(userDataDir());
const { configuredExecutable } = require(sharedAppModulePath('parser/exeList.js'));
const { findProgressSchema } = require(sharedAppModulePath('parser/statProgress.js'));
const { saveFileFor } = require(sharedAppModulePath('parser/emuSaveRoots.js'));
const psnTrophyLink = require(sharedAppModulePath('parser/psnTrophyLinkRead.js'));
const platinumScope = require(sharedAppModulePath('util/platinumScope.js'));
const soloPlatinum = require(sharedAppModulePath('parser/soloPlatinum.js'));
soloPlatinum.setUserDataPath(userDataDir());
// The GOG/Epic -> Steam appid maps (steam_cache/gog.db, epic.db), read and written by their parsers.
const gogMapping = require(sharedAppModulePath('parser/gog.js'));
const epicMapping = require(sharedAppModulePath('parser/epic.js'));
gogMapping.setUserDataPath(userDataDir());
epicMapping.setUserDataPath(userDataDir());
const epicOfficial = require(sharedAppModulePath('parser/epicOfficial.js'));
epicOfficial.setUserDataPath(userDataDir());
const unlockRates = require('./util/unlockRates.js');
const { keepUnlockRate, keepPayloadRate } = require('./util/unlockRateKeeper.js');
const { createReadMemory, isObservedLateUnlock } = require('./util/lateUnlock.js');
// Shared by every watched root: a save file's previous read, for unlocks it gets written late.
const previousSaveReads = createReadMemory();
const removedSaves = createRemovedSaves();
const saveReads = createChangeCoalescer();
const uplayR2 = require(sharedAppModulePath('parser/uplayR2Live.js'));
const { immediateChildDirOf, deriveAppIdFromDir, nestedAppIds } = require('./util/appidFolder.js');
const steamClientStats = require('./util/steamClientStats.js');
const gogUniverseLan = require(sharedAppModulePath('parser/gogUniverseLan.js'));
const universeLanServer = require('./util/universeLanServer.js').createUniverseLanServer({
  readInstalls: () => gogUniverseLan.readInstalls(userDataDir()),
  findGalaxyDlls: (dir) => gogUniverseLan.findGalaxyDlls(dir),
  isRunning: universeLanServerRunning,
  log: (line) => debug.log(line),
});

// Before a fixed game starts: no console window in it, and its server up.
function prepareUniverseLan(reason) {
  gogUniverseLan.hideConsoles({ userDataPath: userDataDir(), log: debug });
  universeLanServer.ensure(reason);
}

// Any UniverseLAN server already running, whoever started it.
function universeLanServerRunning() {
  try {
    return require('./util/processSnapshot.js')
      .listSync()
      .some((row) => /^universelanserver(64)?\.exe$/i.test(String(row.process || '')));
  } catch {
    return false;
  }
}
const steamClock = require('./util/steamClock.js').createSteamClock({ log: (line) => debug.log(line) });
const { freshUnlockTime } = require('./util/unlockAge.js');

/*
  The square slot of a notification card, best first, and in the same order the app resolves it in:
  the icon the user picked for this game, a community logo when one has been resolved for it, the
  game's own executable icon, the library poster, and finally whatever square artwork the install
  folder itself holds.

  Everything from the executable icon down needs no network - without those a player who cannot
  reach Steam's CDN gets a card with a broken thumbnail (issue #38) - and the poster comes after the
  executable icon because it is not icon-shaped: whoever paints it has to cut a square out of a 2:3
  grid, where the exe carries a real icon, regularly at 256x256.
*/
function notificationGameIcon(game) {
  const id = game.steamappid || game.appid;
  return (
    customGameIcon(game.appid) ||
    customGameIcon(id) ||
    highResExecutableIcon(id) ||
    highResExecutableIcon(game.appid) ||
    steamSquareLogo(id, game.name) ||
    executableIcon(id) ||
    executableIcon(game.appid) ||
    steamLibraryImage(id) ||
    localIcons.gameIconCandidates({ gameDir: game.gameDir, binary: configuredExecutable(game.appid) })[0] ||
    (game.source === SOURCE_LABEL.COMPANION && game.img && game.img.icon) ||
    undefined
  );
}

// Steam's header, or the one a companion program's own list names.
const notificationHeader = (game) =>
  game.source === SOURCE_LABEL.COMPANION ? (game.img && game.img.header) || undefined : steamHeaderImage(game.steamappid || game.appid);

/*
  The image an achievement's own card should paint. The schema value is a Steam CDN url; an emulated
  install ships the very same pictures next to the game, so a local copy is preferred whenever one
  exists - it costs no request and keeps working with no connection at all.
*/
function notificationAchievementIcon(game, achievement, achieved) {
  const schemaValue = achieved ? achievement.icon : achievement.icongray;
  try {
    const local = localIcons.achievementIconFor(
      { gameDir: game.gameDir, steamSettings: game.steamSettings, binary: configuredExecutable(game.appid) },
      achievement,
      achieved
    );
    if (local) return local;
  } catch (err) {
    debug.log(`[artwork] local achievement icon lookup failed: ${err.message || err}`);
  }
  return schemaValue;
}
const { companionGame } = require('./util/companionGame.js');
const { resolvePlaytimeArtwork } = require('./util/playtimeArtwork.js');
const { findIndexedSocialClubGame } = require('./util/socialClub.js');
const notifyStrings = require('./util/notifyStrings.js');
const { spawnDetached } = require('./util/spawnDetached.js');
const { SpawnOverlayNotification } = require('./notification/spawnOverlay.js');
const {
  buildSchemaIndex,
  findSchemaAchievement,
  buildPreviousAchievementIndex,
  foldOntoSchema,
  seedPreviewNames,
  requiredEntries,
  requiredCount,
  requiredUnlockedCount,
  freshRequiredUnlocks,
  platinumLastOrder,
  newUnknownUnlocks,
} = require('./util/achievementIndex.js');
const { sharedIndexedGameLookup } = require(sharedAppModulePath('util/indexedGameLookup.js'));
const { runXboxPoll, matchesActiveXboxPoll, xboxTitleForGame, startPollLoop, stopPollLoop, finishPollLoop } = require('./util/xboxPolling.js');
const { createEpicPolling } = require('./util/epicPolling.js');
const { createLudusaviBackup } = require('./util/ludusaviBackup.js');
const { createEpicAccountRequest } = require('./util/epicAccountRequest.js');
const { statsSiblingFile } = require('./util/statsSibling.js');
const { announcedLocally, countedLocally, recordAccountUnlock } = require('./util/accountUnlockDedupe.js');
const { sameTitleAppid } = require(sharedAppModulePath('util/fuzzyAppid.js'));
const { remapUnlocksOntoSchema, missingAchievements } = require(sharedAppModulePath('util/crossSchemaUnlocks.js'));

// A brand-new save folder whose first write carries more unlocks than this is a copied-in save.
const NEW_FOLDER_NOTIFY_MAX = 10;

/*
  Every live watcher that is not the Steam save-file path, with what each one reads:
    shadps4  PS4 emulator trophies
    rpcs3    PS3 emulator trophies
    kytyps5  PS5 emulator trophies, its _Trophies unlock files
    ea       EA Desktop's rotating verbose log
    xenia    Xbox 360 emulator GPD files under the user's saved folders
    x360profile  Xbox 360 profiles copied off a modded console, read again when copied over
    trophynx  TrophyNX's unlock stores on a Switch SD card or a copy of it, read again when written
    greeny   Greeny's unlock files on a Switch SD card or a copy of it, read again when written
    switchemu  Switch saves of Ryujinx and the yuzu family, scored with TrophyNX's lists when written
    switchports  the saves of Switch games recompiled for PC, scored with the same lists
    xlln     Games for Windows LIVE profile state, through XLiveLessNess
    markerpatch   Dead Space 2's settings.txt bitflag, through MarkerPatch
    madnesspatch  Alice: Madness Returns' per-profile Achievements.txt bitflag, through MadnessPatch
    protoachievements  Prototype's ProtoAchievementsDisplay.ini in the game folder, through ProtoAchievements
    meritline  GTA VI's progress.txt in %LOCALAPPDATA%\victory\Achievements or a runtime's own, through Meritline
    pcports  PC ports with their own unlock file (Link's Awakening DX HD)
    recompports  recompiled ports with their own unlock file (Dusklight, Ghostship, DKR-R...)
    x360recomp  Xbox 360 games recompiled for PC, their own unlock lists
    ps4recomp  PC ports of PS4 games, the trophies.log and last_run.log in each port's user folder
    ps3recomp  PS3Recomp ports of PS3 games, the gamedata/trophies/<NPWR>.json their runtime rewrites
    ps5recomp  AnyPS5 ports of PS5 games, the _trophy/<user>_<label>.txt beside their app0
    recomplauncher  RecompLauncher's own achievements, the achievements/store.json in its data folder
    gog      GOG Galaxy's gameplay.db, rewritten the moment an achievement pops
    ubisoft  Ubisoft Connect's spool files, protobuf unlock records appended on the spot
    rune-uplay  RUNE's Ubisoft emulator, one achievements.cfg per user and product under Documents
    retroachievements  the account's recent unlocks on retroachievements.org, asked often while an emulator or an RA game runs
*/
const CONSOLE_WATCHERS = [
  { name: 'shadps4', watcher: shadps4Watch },
  { name: 'rpcs3', watcher: rpcs3Watch },
  { name: 'kytyps5', watcher: kytyps5Watch },
  { name: 'ea', watcher: eaWatch },
  { name: 'xenia', watcher: xeniaWatch },
  { name: 'x360profile', watcher: x360ProfileWatch },
  { name: 'trophynx', watcher: trophynxWatch },
  { name: 'greeny', watcher: greenyWatch },
  { name: 'switchemu', watcher: switchEmuWatch },
  { name: 'switchports', watcher: switchPortsWatch },
  { name: 'xlln', watcher: xllnWatch },
  { name: 'markerpatch', watcher: markerpatchWatch },
  { name: 'madnesspatch', watcher: madnesspatchWatch },
  { name: 'protoachievements', watcher: protoachievementsWatch },
  { name: 'meritline', watcher: meritlineWatch },
  { name: 'pcports', watcher: pcportsWatch },
  { name: 'recompports', watcher: recompPortsWatch },
  { name: 'x360recomp', watcher: x360RecompWatch },
  { name: 'ps4recomp', watcher: ps4RecompWatch },
  { name: 'ps3recomp', watcher: ps3RecompWatch },
  { name: 'ps5recomp', watcher: ps5RecompWatch },
  { name: 'recomplauncher', watcher: recompLauncherWatch },
  { name: 'gog', watcher: gogWatch },
  { name: 'ubisoft', watcher: ubisoftWatch },
  { name: 'rune-uplay', watcher: runeUplayWatch },
  { name: 'remedy-epic', watcher: remedyEpicWatch },
  { name: 'retroachievements', watcher: retroAchievementsWatch },
  { name: 'anadius', watcher: anadiusWatch },
];

// Their walks through the game folders run in a process of their own, so nothing here waits for a slow disk.
discoveryHost.enable();

// Trailing-edge window used to fold a burst of options.ini writes into one watchdog restart.
const OPTIONS_RELOAD_DEBOUNCE_MS = 1500;

// A reload hands over to its new watchers this long before the old ones close: node-watch holds an
// event for 200 ms, and an unlock written in between would be reported by neither.
const WATCH_HANDOVER_MS = 1000;

// How often a save root that did not exist at startup is re-checked, so a game that creates its
// folder on first run is monitored without waiting for a restart. A pass over the missing roots of
// 200 Wine prefixes costs about 20 ms.
const NEW_ROOT_POLL_MS = 5 * 1000;
// How often Linux prefixes are listed again: a game's first unlock comes minutes after its first run.
const HOST_POLL_MS = 60 * 1000;

const cfg_file = {
  option: optionsFile(userDataDir()),
  userDir: userDirFile(userDataDir()),
  saveRedirects: saveRedirects.redirectsFile(userDataDir()),
  shortcutSaveIds: shortcutSaveIds.idsFile(userDataDir()),
};

// The same-named save file in each twin folder of the game (its own appid and its shortcut ids) that has one.
function twinSaveFiles(file) {
  const parsed = path.parse(file);
  return shortcutSaveIds
    .twinFolders(shortcutSaveIds.read(cfg_file.shortcutSaveIds), parsed.dir)
    .map((dir) => path.join(dir, parsed.base))
    .filter((twin) => fs.existsSync(twin));
}

// The save file as monitor.parse reads it, merged with its twins' when the game has any.
async function parseWithTwins(file, twinFiles, readOptions) {
  if (twinFiles.length === 0) return monitor.parse(file, readOptions);
  const [own, ...others] = await Promise.all([
    monitor.parse(file, readOptions),
    ...twinFiles.map((twin) => monitor.parse(twin, readOptions).catch((err) => {
        debug.warn(`Twin save "${twin}" skipped: ${err.message || err}`);
        return [];
      })),
  ]);
  return shortcutSaveIds.mergeParsedLists([own, ...others]);
}


let runningAppid;
let overlayOpened = false;
// The playtime monitor instance once init() resolves; used to reload the game index on request.
let playtimeMonitorEmitter = null;
const playtimePopups = require('./playtime/popupGate.js').createPlaytimePopupGate({ log: (line) => debug.log(line) });

// `playedSeconds` is null for a launch. The text is localized here: the monitor emits raw seconds.
function showPlaytimePopup(game, playedSeconds) {
  if (!app.options.notification?.playtime) return;
  const wdStrings = notifyStrings.forLang(app.options.achievement.lang);
  const hdLang = notifyStrings.humanizeLocale(app.options.achievement.lang);
  let description;
  let duration = '';
  if (playedSeconds != null) {
    duration =
      playedSeconds < 60
        ? humanizeDuration(playedSeconds * 1000, { language: hdLang, units: ['s'], round: true })
        : humanizeDuration(playedSeconds * 1000, { language: hdLang, units: ['h', 'm'], round: true });
    description = notifyStrings.interpolate(wdStrings.playedFor, { duration });
  } else {
    description = wdStrings.trackingPlaytime;
  }
  const artwork = resolvePlaytimeArtwork(game);
  notify(
    {
      notificationType: 'playtime',
      appid: game.appid,
      gameDisplayName: game.name,
      achievementDisplayName: game.name || wdStrings.playtime,
      achievementDescription: description,
      icon: artwork.icon,
      gameIcon: artwork.gameIcon,
      image: artwork.image,
      silent: true, // playtime overlay notifications never play a sound
      gameProgress: app.options.notification.playtimeProgress === true ? websocket.steamBridge()?.gameCounts(game.appid) : undefined,
      // The user's own words, filled in by toaster.js once the game's shown title is known.
      playtimeText: { phase: playedSeconds != null ? 'end' : 'launch', duration, texts: playtimeText.playtimeTextsOf(app.options.notification) },
    },
    notifyOptions(app.options, { toastId: app.toastID, attribution: 'AW Next', imageIntegration: '1', sound: false, rumble: false })
  );
}
let playtimeIndexReloadQueued = false;
let xboxPollState = null;
// The same notify as the live watchers below: souvenir, library report, linked trophy, 100% popup.
const xboxNotify = createUnlockNotify(notify, { getOptions: () => app.options, report: reportUnlockToApp, keepRate: keepWatcherRate });
// A counter that moved in a live watcher's game or on the Xbox account.
const notifyProgress = createProgressNotify(notify, {
  getOptions: () => app.options,
  getToastId: () => app.toastID,
  report: reportProgressToApp,
  isMuted: progressMute.isMuted,
});

function xboxTitleOf(game) {
  return xboxTitleForGame(game, {
    normalizeTitleId: xboxPc.normalizeTitleId,
    listTitles: xboxPc.listPollableTitles,
    titleName: xboxPc.cachedTitleName,
    sameTitleAppid,
  });
}

const schemaListOf = (schema) => (schema && schema.achievement && Array.isArray(schema.achievement.list) ? schema.achievement.list : []);

/*
  The achievement list the library shows for a game another source runs (#231): its unlocks are
  reported under that list's names, or the open tile would never tick. Read from the schema cache the
  library scan wrote; an Xbox PC game is shown with its own list.
*/
async function shownSchemaListOf(game) {
  if (String(game.source || '') === SOURCE_LABEL.XBOX_PC || !/^\d+$/.test(String(game.appid || ''))) return [];
  try {
    return schemaListOf(await steam.loadSteamData(String(game.appid), app.options.achievement.lang));
  } catch (err) {
    debug.warn(`[xbox-pc] no ${game.appid} schema to name the unlock after: ${err}`);
    return [];
  }
}

// The name the shown game's list gives an Xbox achievement, matched by title; '' when none does.
function shownNameOf({ schemaList, shownList }, id) {
  if (!shownList.length) return '';
  return Object.keys(remapUnlocksOntoSchema({ [id]: { Achieved: true } }, schemaList, shownList))[0] || '';
}

// The achievements only Xbox lists, by Xbox id, as the library added them to the shown game.
function addedByXboxId({ schemaList, shownList }) {
  return new Map(missingAchievements(schemaList, shownList, 'xbox').map((entry) => [entry.name.slice('xbox_'.length), entry]));
}

// Who the shown game is, and the name its list gives an Xbox achievement (`shownName`, else the one it was added under).
function xboxEventOf({ game, appid: titleId }) {
  const isXboxGame = String(game.source || '') === SOURCE_LABEL.XBOX_PC;
  return { source: isXboxGame ? SOURCE_LABEL.XBOX_PC : game.source, appid: isXboxGame ? titleId : String(game.appid), gameDisplayName: game.name || titleId };
}

function xboxNameOf(lists, id, shownName) {
  const added = shownName ? null : addedByXboxId(lists).get(id);
  return shownName || (added ? added.name : id);
}

// The counters under the names of the shown game's list, less those its own save already counts.
async function shownCounters(state, lists, progressed) {
  const counters = [];
  for (const counter of progressed) {
    const shownName = shownNameOf(lists, counter.id);
    if (shownName && (await countedLocally(track, state.game.appid, shownName))) continue;
    counters.push({ ...counter, id: xboxNameOf(lists, counter.id, shownName), xboxId: counter.id });
  }
  return counters;
}

function xboxProgressSchema({ schema, schemaList }, counters) {
  const img = (schema && schema.img) || {};
  const byId = new Map(schemaList.map((entry) => [String(entry.name), entry]));
  return { img: { icon: img.portrait, header: img.header }, achievement: { list: counters.map(({ id, xboxId }) => ({ displayName: id, ...byId.get(xboxId), name: id })) } };
}

function xboxUnlockPayload(state, { schema, schemaList, shownList }, id, shownName) {
  const ach = schemaList.find((a) => a && String(a.name) === id);
  const added = addedByXboxId({ schemaList, shownList });
  const rows = Object.entries(state.snapshot || {});
  // The list's names and texts let the platinum rules read it; without a schema, the bare ids count.
  const entries = schemaList.length ? schemaList.map((a) => (added.has(String(a.name)) ? { ...a, category: added.get(String(a.name)).category } : a)) : rows.map(([rowId]) => ({ name: rowId }));
  return {
    ...xboxEventOf(state),
    completion: completionOf(entries, rows.filter(([, row]) => row && row.earned).map(([rowId]) => rowId)),
    achievementName: xboxNameOf({ schemaList, shownList }, id, shownName),
    achievementDisplayName: (ach && ach.displayName) || id,
    achievementDescription: (ach && ach.description) || '',
    ...unlockRarity(ach ? ach.rarityPct : null, app.options),
    icon: (ach && ach.icon) || '',
    gameIcon: (schema && schema.img && schema.img.portrait) || '',
    image: (schema && schema.img && schema.img.header) || '',
    time: Math.floor(Date.now() / 1000),
  };
}

function pollXboxTitle(state) {
  const { game, appid: titleId } = state;
  // No toast sound and no rumble on an Xbox PC game: Game Bar may already announce its unlock.
  const quiet = String(game.source || '') === SOURCE_LABEL.XBOX_PC;
  const lists = { schema: null, schemaList: [], shownList: [] };
  return runXboxPoll({
    state,
    getCurrentState: () => xboxPollState,
    ensureSession: xboxPc.ensureSession,
    pollOnce: xboxPc.pollOnce,
    writeState: xboxPc.writeState,
    beforeNotifications: (newUnlocked) => {
      if (newUnlocked.length) debug.log(`[xbox-pc] ${newUnlocked.length} new unlock(s) for ${game.name}`);
      lists.schema = xboxPc.readSchema(titleId);
      lists.schemaList = schemaListOf(lists.schema);
    },
    notifyUnlock: async (id) => {
      if (!lists.shownList.length) lists.shownList = await shownSchemaListOf(game);
      const shownName = shownNameOf(lists, id);
      // The game's own save (OnlineFix's Stats.ini) may have announced it already.
      if (shownName && (await announcedLocally(track, game.appid, shownName))) {
        debug.log(`[xbox-pc] ${game.name}: ${shownName} already announced from the save`);
        return;
      }
      const payload = xboxUnlockPayload(state, lists, id, shownName);
      await xboxNotify(
        payload,
        notifyOptions(app.options, { toastId: app.toastID, attribution: 'AW Next', imageIntegration: '1', sound: !quiet, rumble: !quiet })
      );
      if (!shownName) return;
      await recordAccountUnlock(track, game.appid, shownName, payload.time).catch((err) => {
        debug.warn(`[xbox-pc] could not mark ${shownName} in the ${game.appid} baseline: ${err && err.message ? err.message : err}`);
      });
    },
    notifyProgress: async (progressed) => {
      if (!lists.shownList.length) lists.shownList = await shownSchemaListOf(game);
      const counters = await shownCounters(state, lists, progressed);
      await notifyProgress(xboxEventOf(state), counters, async () => xboxProgressSchema(lists, counters));
    },
    onError: (err) => {
      debug.warn(`[xbox-pc] poll failed${state.failures > 1 ? ` (${state.failures} in a row)` : ''}: ${err && err.message ? err.message : err}`);
    },
  });
}

/*
  Polls the Xbox account while a game whose unlocks live there runs: an Xbox PC game, or a game any
  other source runs that the account import holds (#231: online-fix's Forza Horizon 6 records nothing
  locally). One game at a time, the latest started; a game with no Xbox title leaves it alone.
*/
function startXboxPolling(game) {
  const auth = xboxPc.loadAuth();
  const titleId = auth ? xboxTitleOf(game) : null;
  if (!titleId) return false;
  stopXboxPolling();
  debug.log(`[xbox-pc] live polling started for ${game.name}(${titleId})${String(game.appid) !== titleId ? ` run as ${game.source} ${game.appid}` : ''}`);
  const snapshot = xboxPc.readState(titleId);
  const firstLookAt = Object.keys(snapshot).length ? 0 : Date.now();
  const state = { appid: titleId, game, auth, snapshot, firstLookAt, timer: null, polling: false, failures: 0 };
  xboxPollState = state;
  startPollLoop(state, () => pollXboxTitle(state));
  return true;
}

// `exitedGame` is the game that closed: it is polled once more for what it earned last. Without one
// (another game takes the slot, the Watchdog stops), polling ends at once.
function stopXboxPolling(exitedGame, { lastPoll = false } = {}) {
  const state = xboxPollState;
  if (!state || !matchesActiveXboxPoll(state, exitedGame, xboxPc.normalizeTitleId)) return;
  if (lastPoll && exitedGame) {
    debug.log(`[xbox-pc] ${state.game && state.game.name} closed, one last poll`);
    finishPollLoop(state, () => pollXboxTitle(state), () => {
      if (xboxPollState === state) xboxPollState = null;
    });
    return;
  }
  stopPollLoop(state);
  debug.log(`[xbox-pc] live polling stopped for ${state.game && state.game.name}`);
  xboxPollState = null;
}

// Epic games: the same following, asked through the app that holds the sign-in (util/epicPolling.js).
const epicAccount = createEpicAccountRequest({
  send: (message) => {
    if (typeof process.send !== 'function' || !process.connected) return false;
    process.send(message);
    return true;
  },
});
let settingsLoaded;
const epicPolling = createEpicPolling({
  ready: new Promise((resolve) => (settingsLoaded = resolve)),
  epic: epicOfficial,
  account: epicAccount,
  lang: () => app.options.achievement.lang,
  isEnabled: () => Number(app.options.achievement_source?.epicOfficial) > 0,
  shownListOf: shownSchemaListOf,
  announcedLocally: async (appid, name) => remedyEpicWatch.hasSeen(appid, name) || (await announcedLocally(track, appid, name)),
  recordUnlock: (appid, name, time) =>
    recordAccountUnlock(track, appid, name, time).catch((err) => debug.warn(`[epic] could not mark ${name} in the ${appid} baseline: ${err.message || err}`)),
  artworkOf: resolvePlaytimeArtwork,
  rarityOf: (percent) => unlockRarity(percent, app.options),
  // No toast sound and no rumble: Epic's own overlay may already announce the unlock.
  notify: (payload) =>
    xboxNotify(payload, notifyOptions(app.options, { toastId: app.toastID, attribution: 'AW Next', imageIntegration: '1', sound: false, rumble: false })),
  log: debug,
});
let runningGames = [];
const localProgressSchemaCache = new Map();

// A live IPC channel only proves the process exists, not that its event loop is responsive: a
// wedged monitor keeps the channel open while doing nothing. This ping is what the app treats as
// "responsive" (see getWatchdogState in app/electron/init.js); a missed beat means wedged.
const HEARTBEAT_INTERVAL_MS = 5000;

function sendHeartbeat() {
  if (typeof process.send !== 'function' || !process.connected) return;
  try {
    const failed = subsystemHealth.failed();
    process.send({ heartbeat: { at: Date.now(), ...(failed.length ? { failed } : {}) } });
  } catch {
    // The channel closed under us (the app is quitting). Its own exit handling covers this; a log
    // line here would fire every 5s for the rest of the shutdown.
  }
}

// After the startup scan's first burst (see util/installCompression.js). Setup has compressed an
// installed copy already; a portable one is done on its first start. The work runs off the event
// loop, so the heartbeat above keeps beating through it.
const INSTALL_COMPRESSION_DELAY_MS = 30 * 1000;

function scheduleInstallCompression() {
  if (process.platform !== 'win32') return; // WOF is an NTFS feature
  const timer = setTimeout(() => {
    require('./util/installCompression.js')
      .compressInstallation({ installDir: path.dirname(process.execPath) })
      .then((result) => {
        if (!result || result.files === 0) return;
        const mb = (bytes) => Math.round(bytes / 1048576);
        debug.log(
          `[install] compressed ${result.files} file(s): ${mb(result.before)} MB -> ${mb(result.after)} MB on disk` +
            (result.failed ? `, ${result.failed} left as they were` : '')
        );
      })
      .catch((err) => debug.warn(`[install] compression skipped => ${err}`));
  }, INSTALL_COMPRESSION_DELAY_MS);
  if (typeof timer.unref === 'function') timer.unref();
}

function startHeartbeat() {
  sendHeartbeat(); // report responsive at once instead of one interval late
  const timer = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);
  // Never let the heartbeat alone hold this process open: it must exit when its real work is done.
  if (typeof timer.unref === 'function') timer.unref();
  return timer;
}

// Tell the app how many games are running so updates can wait.
function forwardGameActivity() {
  if (typeof process.send !== 'function' || !process.connected) return;
  try {
    process.send({ gameActivity: { count: runningGames.length } });
  } catch (err) {
    debug.error(`[game-activity] IPC failed: ${err}`);
  }
}

// The clip recorder follows the latest game still running, with the current settings; the
// screenshot helper follows the same game's monitor.
function syncClipRecorder() {
  try {
    const game = runningGames.length > 0 ? runningGames[runningGames.length - 1] : null;
    require('./notification/souvenir.js').followGame(game);
    require('./notification/clip.js').sync(app.options.souvenir, game);
  } catch (err) {
    debug.error(`[clip] ${err}`);
  }
}

function readProgressSchemaFile(file) {
  try {
    if (!file || !fs.existsSync(file)) return [];
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
    if (!Array.isArray(parsed)) return [];
    return parsed.some((item) => item && item.progress && item.progress.value && item.progress.value.operand1) ? parsed : [];
  } catch {
    return [];
  }
}

/*
  The stat -> achievement table for a live update: the game's own steam_settings, else what the app
  saved or generated (statProgress.findProgressSchema, the library's own lookup). A miss is not
  remembered: the app may write the table while the Watchdog runs.
*/
// `tableId` is the id the library saved the table under: an Epic game keeps its own, whatever its Steam release.
function findLocalProgressSchema(appID, game, tableId = appID) {
  const key = `${tableId}:${game && game.gameDir ? game.gameDir : ''}`;
  if (localProgressSchemaCache.has(key)) return localProgressSchemaCache.get(key);

  const ownFiles = [];
  if (game && game.steamSettings) ownFiles.push(path.join(game.steamSettings, 'achievements.json'));
  if (game && game.gameDir) ownFiles.push(path.join(game.gameDir, 'steam_settings', 'achievements.json'));
  const localSchema = ownFiles.map(readProgressSchemaFile).find((schema) => schema.length > 0);
  const { schema } = findProgressSchema({ appid: tableId, localSchema, cacheDir: userDataDir() });
  if (schema.length > 0) localProgressSchemaCache.set(key, schema);
  return schema;
}

function findIndexedGame(appID) {
  return sharedIndexedGameLookup(gameIndexFiles(userDataDir()))(appID);
}

function mergeIndexedGameMetadata(game, appID) {
  const indexed = findIndexedGame(appID);
  if (!indexed || !game) return game;
  if (!game.binary && indexed.binary) game.binary = indexed.binary;
  if (!game.icon && indexed.icon) game.icon = indexed.icon;
  if (!game.name && indexed.name) game.name = indexed.name;
  if (!game.source && indexed.source) game.source = indexed.source;
  if (!game.steamappid && indexed.steamappid) game.steamappid = indexed.steamappid;
  return game;
}

// The app's main process owns this shortcut via Electron's globalShortcut (free there); this
// process only asks for it and reacts over IPC, instead of keeping a PowerShell host resident.
function RegisterOverlayHotkey(hotkey) {
  if (typeof process.send !== 'function' || !process.connected) {
    debug.warn('[hotkey] no channel to the app - the overlay shortcut stays unregistered');
    return;
  }
  try {
    process.send({ registerOverlayHotkey: { hotkey } });
  } catch (err) {
    debug.error(`[hotkey] could not ask the app for ${hotkey}: ${err.message || err}`);
  }
}

const ludusaviBackup = createLudusaviBackup({
  options: () => app.options && app.options.ludusavi,
  userData: userDataDir(),
  isRunning: (game) => runningGames.some((running) => running.appid === game.appid),
  log: (line) => debug.log(`[ludusavi] ${line}`),
});

const isUnlistedGameRunning = createUnlistedGameCheck({
  fullscreenState: queryUserNotificationState,
  processPath: (pid) => playtimeMonitor.longProcessPath(tasklist.getProcessPath(pid)),
  launchedGames: playtimeMonitor.launchedGamePaths,
  isMuted: (file) => playtimeMonitor.isMutedByPath(file, playtimeMonitor.mutedDirs),
  isOtherProgram: (name, file) => playtimeMonitor.isSteamClientProcess(name) || playtimeMonitor.isWallpaperEngineProcess(name, file) || file === process.execPath,
  log: (line) => debug.warn(line),
});

// Asks the app for the overlay. With no game known to run, a game nobody listed is told apart from none.
async function openOverlay(appid) {
  const args = ['--wintype=overlay', `--appid=${appid}`, '--description=open'];
  const game = runningGames.find((running) => String(running.appid) === String(appid));
  if (game && game.name) args.push(`--gameDisplayName=${game.name}`);
  if (appid === '0') {
    if (await isUnlistedGameRunning()) args.push('--unlisted=1');
    if (!overlayOpened) return; // closed again meanwhile
  }
  SpawnOverlayNotification(args);
}

// Shared open/close path for the overlay of the currently running game - used by both the keyboard
// hotkey and the controller "overlay.toggle" action so they stay in sync (overlayOpened tracks state).
function toggleOverlayForRunningGame(fromController = false) {
  const opening = !overlayOpened;
  // "Pause the game" helper: before the overlay takes focus, send Escape so many games open their
  // pause menu. Only for a controller-triggered open, with a game running and the option enabled.
  if (
    fromController &&
    opening &&
    runningAppid &&
    controllerOptions().sendEscapeOnControllerOpen === true
  ) {
    debug.log('[controller] sending Escape to the game on overlay open');
    sendEscapeToFocusedWindow();
  }
  // With a game running, the overlay follows it; an emulator game is known by its latest live
  // unlock. Without either, the main process resolves the open (or first) game.
  const appid = overlayTarget.appidFor(runningAppid);
  overlayOpened = opening;
  if (opening) openOverlay(appid);
  else SpawnOverlayNotification(['--wintype=overlay', `--appid=${appid}`, '--description=close']);
  overlayControllerService?.notifyOverlayPresentationChanged(overlayOpened, 'overlay-toggled');
}

// Steam's Game Mode: the Decky plugin's bridge (watchdog/decky/), Linux only.
function startDeckyBridge() {
  if (process.platform !== 'linux') return;
  try {
    require('./decky/index.js').start({
      steamBridge: websocket.steamBridge,
      userData: userDataDir(),
      runningAppid: () => runningAppid || null,
      language: () => (app.options && app.options.achievement && app.options.achievement.lang) || 'english',
      openOverlay: (appid) => {
        overlayOpened = true;
        openOverlay(String(appid || overlayTarget.appidFor(runningAppid)));
        overlayControllerService?.notifyOverlayPresentationChanged(true, 'overlay-toggled');
      },
      send: (message) => {
        if (typeof process.send !== 'function' || !process.connected) return false;
        process.send(message);
        return true;
      },
      log: (message) => debug.log(message),
    });
  } catch (err) {
    debug.error(`[decky] ${err.message || err}`);
  }
}

// Native controller input is polled here; window operations are forwarded to the main process.
let overlayControllerService = null;

// Parse a stored "BACK+START" binding string into the button-name array the manager expects.
function splitControllerBinding(value) {
  return String(value || '')
    .split('+')
    .map((p) => p.trim().toUpperCase())
    .filter(Boolean);
}

// The saved binding for `key`, or the app's default one when the setting is empty.
function controllerBinding(key) {
  const parts = splitControllerBinding(controllerOptions()[key]);
  return parts.length ? parts : splitControllerBinding(DEFAULT_CONTROLLER_BINDINGS[key]);
}

function controllerOptions() {
  return (app && app.options && app.options.controller) || {};
}

// Tells the app a game gained an unlock, so its open library moves now instead of at the next scan.
// The notification cannot carry this: a toast never passes through the app at all.
function reportUnlockToApp(game, name, unlockTime) {
  if (typeof process.send !== 'function' || !process.connected) return;
  try {
    process.send({
      achievementUnlocked: {
        appid: String(game.appid || ''),
        steamappid: String(game.steamappid || ''),
        name: String(name || ''),
        time: Number(unlockTime) || 0,
      },
    });
  } catch (err) {
    debug.error(`[library] unlock report failed: ${err}`);
  }
}

// A game that starts moves up "recently played" at once, and its tile takes the new total once the
// session is saved. `startedAt` (unix seconds) is 0 for a session that ended.
function reportSessionToApp(game, startedAt = 0) {
  if (typeof process.send !== 'function' || !process.connected) return;
  try {
    process.send({ gameSession: { appid: String(game.appid || ''), steamappid: String(game.steamappid || ''), startedAt } });
  } catch (err) {
    debug.error(`[library] session report failed: ${err}`);
  }
}

// Same route for a counter that moved without unlocking anything (a collectible picked up), which
// would otherwise sit at its old value in the library until the next scan.
function reportProgressToApp(game, name, current, max) {
  if (typeof process.send !== 'function' || !process.connected) return;
  try {
    process.send({
      achievementProgress: {
        appid: String(game.appid || ''),
        steamappid: String(game.steamappid || ''),
        name: String(name || ''),
        current: Number(current) || 0,
        max: Number(max) || 0,
      },
    });
  } catch (err) {
    debug.error(`[library] progress report failed: ${err}`);
  }
}

// The rate a live watcher's unlock had, for the game page (#208). Never blocks the popup.
function keepWatcherRate(payload) {
  keepPayloadRate(payload, { warn: (message) => debug.warn(message) });
}

// Asks the app to resolve this game's square logo now that it's running. The monitor never fetches
// artwork itself; doing this at launch gets the answer on disk before a toast needs it.
function requestArtworkPrefetch(game) {
  if (typeof process.send !== 'function' || !process.connected) return;
  try {
    process.send({
      // Both ids: artwork is cached under the Steam appid, while the executable this game was
      // linked to is recorded under the library one - which for a namespaced game is not the same.
      artworkPrefetch: {
        appid: String(game.steamappid || game.appid || ''),
        libraryAppid: String(game.appid || ''),
        name: String(game.name || ''),
      },
    });
  } catch (err) {
    debug.error(`[artwork] prefetch request failed: ${err}`);
  }
}

function forwardOverlayControl(action, payload) {
  if (typeof process.send === 'function' && process.connected) {
    try {
      process.send({ overlayControl: { action, payload: payload || {} } });
    } catch (err) {
      debug.error(`[controller] overlayControl IPC failed: ${err}`);
    }
  }
}

function notificationExpandOn() {
  return Boolean(app && app.options && app.options.overlay && app.options.overlay.notificationExpand === true);
}

// Pause and enlarge acts on the popup the app is showing (app/electron/notificationExpand.js).
function forwardNotificationExpand() {
  if (typeof process.send !== 'function' || !process.connected) return;
  try {
    process.send({ notificationExpand: true });
  } catch (err) {
    debug.error(`[controller] notificationExpand IPC failed: ${err}`);
  }
}

// Shows or hides the app's main window, wherever the user is.
function forwardWindowToggle() {
  if (typeof process.send !== 'function' || !process.connected) return;
  try {
    process.send({ toggleMainWindow: true });
  } catch (err) {
    debug.error(`[controller] window toggle IPC failed: ${err}`);
  }
}

function handleControllerAction(type, payload = {}) {
  const action = String(type || '');
  switch (action) {
    case 'notification.expand':
      forwardNotificationExpand();
      return;
    case 'window.toggle':
      forwardWindowToggle();
      return;
    case 'overlay.toggle':
      toggleOverlayForRunningGame(true);
      return;
    case 'overlay.control-mode':
      // Control mode makes stick and d-pad input interactive.
      forwardOverlayControl('control-mode', { active: payload.active === true });
      return;
    case 'overlay.ui-mode-toggle':
      forwardOverlayControl(action.replace('overlay.', ''), payload);
      return;
    case 'overlay.move-relative':
    case 'overlay.scroll-page':
    case 'overlay.nudge':
    case 'overlay.snap-cycle':
    case 'overlay.navigate':
    case 'overlay.activate':
    case 'overlay.context':
    case 'overlay.back':
      forwardOverlayControl(action.replace('overlay.', ''), payload);
      return;
    default:
      return;
  }
}

function syncOverlayController() {
  const opts = controllerOptions();
  if (!overlayControllerService) {
    // Avoid loading HID support until the user opts in.
    if (opts.enabled !== true) return;
    overlayControllerService = createOverlayControllerService({
      logger: {
        info: (event, data) => debug.log(`[controller] ${event} ${data ? JSON.stringify(data) : ''}`),
        warn: (event, data) => debug.warn(`[controller] ${event} ${data ? JSON.stringify(data) : ''}`),
        error: (event, data) => debug.error(`[controller] ${event} ${data ? JSON.stringify(data) : ''}`),
        debug: () => {},
      },
      isSupportEnabled: () => controllerOptions().enabled === true,
      getPreferredBackend: () => controllerOptions().backend || 'auto',
      isDebugLoggingEnabled: () => controllerOptions().debugLogging === true,
      getOverlayToggleBinding: () => controllerBinding('toggleBinding'),
      getOverlayControlModeBinding: () => controllerBinding('controlModeBinding'),
      getOverlayUiModeBinding: () => controllerBinding('uiModeBinding'),
      getNotificationExpandBinding: () => (notificationExpandOn() ? controllerBinding('notificationExpandBinding') : []),
      getWindowBinding: () => controllerBinding('windowBinding'),
      canEnterOverlayControlMode: () => overlayOpened === true,
      isOverlayPresented: () => overlayOpened === true,
      onAction: handleControllerAction,
      // Chromium only reads Linux pads through joydev, which the overlay cannot count on.
      onPadState: process.platform === 'linux' ? (state) => forwardOverlayControl('pad-state', state) : null,
    });
  }
  try {
    overlayControllerService.sync('settings');
  } catch (err) {
    debug.error(`[controller] sync failed: ${err}`);
  }
}


// The app reports every overlay window's actual open/close event (not just button presses), so
// `overlayOpened` can't drift from what's on screen; self-caused transitions are dropped below.
process.on('message', (msg) => {
  if (!msg || typeof msg !== 'object') return;
  // On Linux the app hands over its installation key once the keyring has answered, which can be
  // after this process started; util/aes.js reads it from the environment on every use.
  if (typeof msg.appSecret === 'string') {
    process.env.AW_SECRET = msg.appSecret;
    return;
  }
  if (msg.epicAccountAnswer) {
    epicAccount.answer(msg.epicAccountAnswer);
    return;
  }
  if (msg.appPid !== undefined) {
    // createMainWindow() runs after launchWatchdog(), so AW_APP_PIDS alone misses the renderer's
    // PID on a fresh launch; the main process sends it once the window actually exists.
    addExcludedPid(msg.appPid);
    return;
  }
  // What the app did with an overlay notification is the only evidence a popup appeared at all,
  // so the delivery layer plans from it rather than from process.send() having returned.
  if (msg.notificationResult && msg.notificationResult.id) {
    require('./notification/overlayAck.js').report(String(msg.notificationResult.id), msg.notificationResult);
    return;
  }
  // The app's software recorder folded an unlock into the clip it was already recording (Linux).
  if (msg.clipJoined && typeof msg.clipJoined.requested === 'string' && typeof msg.clipJoined.joined === 'string') {
    require('./notification/captureLinks.js').relink(msg.clipJoined.requested, msg.clipJoined.joined);
    return;
  }
  // Whether Windows took a toast the app posted for this process (util/powertoast.js).
  if (msg.windowsToastResult && msg.windowsToastResult.id) {
    require('./util/powertoast.js').reportAppToast(msg.windowsToastResult);
    return;
  }
  // The app reset a game's achievements. Its baseline file is already gone; this drops the copy this
  // process holds in memory, so the re-earned unlocks are seen as new and notify again.
  if (msg.forgetAchievementBaseline && msg.forgetAchievementBaseline.appid) {
    const appid = String(msg.forgetAchievementBaseline.appid);
    track
      .forget(appid, { keepFile: msg.forgetAchievementBaseline.keepFile === true })
      .then(() => debug.log(`[reset] achievement baseline dropped for ${appid}`))
      .catch((err) => debug.warn(`[reset] could not drop the baseline for ${appid}: ${err.message || err}`));
    return;
  }
  // The app relocked achievements of a game: they go back to locked in the baseline this process
  // diffs against, so earning one again notifies like a first unlock.
  if (msg.relockAchievement && msg.relockAchievement.appid && Array.isArray(msg.relockAchievement.names)) {
    const appid = String(msg.relockAchievement.appid);
    track
      .relock(appid, msg.relockAchievement.names)
      .then((count) => debug.log(`[relock] ${count} achievement(s) relocked in the baseline of ${appid}`))
      .catch((err) => debug.warn(`[relock] could not relock the baseline of ${appid}: ${err.message || err}`));
    return;
  }
  // The user set a game's "Last played": a session of it running now keeps that date when it saves.
  if (msg.pinLastPlayed && msg.pinLastPlayed.appid) {
    const pinned = playtimeMonitorEmitter?.pinLastPlayed?.(String(msg.pinLastPlayed.appid), msg.pinLastPlayed.at) === true;
    if (pinned) debug.log(`[Playtime] last played of ${msg.pinLastPlayed.appid} set by the user for the running session`);
    return;
  }
  // The app holds the overlay shortcut; this is the press coming back.
  if (msg.overlayHotkeyPressed === true) {
    toggleOverlayForRunningGame();
    return;
  }
  // The app went idle in the tray and wants resident memory handed back to Windows. The native
  // call lives here because this process already carries koffi.
  if (msg.trimWorkingSets) {
    const pids = Array.isArray(msg.trimWorkingSets.pids) ? msg.trimWorkingSets.pids : [];
    const trimmed = require('./util/workingSet.js').trim(pids);
    debug.log(`[memory] working set released for ${trimmed} process(es) (${msg.trimWorkingSets.reason || 'idle'})`);
    return;
  }
  if (msg.reloadPlaytimeIndex === true) {
    // Sent at the end of every library scan, which is also what rewrites the redirected save folders.
    // A UniverseLAN fix just applied is followed by one: its server is up before the game starts.
    prepareUniverseLan('library scan');
    switchPortsWatch.rescan();
    const redirectsStamp = fileStamp(cfg_file.saveRedirects);
    if ((redirectsStamp || app.redirectsStamp) && !sameStamp(app.redirectsStamp, redirectsStamp)) {
      debug.log('redirected save folders changed -> reloading watchers');
      app.scheduleOptionsReload();
      return;
    }
    if (playtimeMonitorEmitter && typeof playtimeMonitorEmitter.reloadGameIndex === 'function') {
      playtimeMonitorEmitter.reloadGameIndex().catch((err) => {
        debug.warn(`[Playtime] gameIndex reload failed => ${err}`);
      });
    } else {
      // The monitor may still be initializing; flush the reload once it is ready.
      playtimeIndexReloadQueued = true;
    }
    return;
  }
  if (!msg.overlayState) return;
  const opened = msg.overlayState.opened === true;
  if (opened === overlayOpened) return;
  overlayOpened = opened;
  overlayControllerService?.notifyOverlayPresentationChanged(opened, 'main-process-sync');
  debug.log(`[overlay] presentation state synced from the app: ${opened ? 'open' : 'closed'}`);
});

// Pick the AppUserModelID every toast is posted under (see util/toastIdentity.js for why the id has
// to be checked for existence rather than for format), then apply what that choice implies.
async function applyToastIdentity(self) {
  const chosen = await toastIdentity.resolveToastIdentity(self.options, { log: debug });
  self.toastID = chosen.id;

  if (toastIdentity.requiresLocalImages(self.toastID) && !self.options.notification_advanced.iconPrefetch) {
    self.options.notification_advanced.iconPrefetch = true;
    debug.warn('[Toast] desktop app id: forcing iconPrefetch so toasts keep their achievement icon');
  }

  if (process.platform !== 'win32') return;
  const send = process.send && process.send.bind(process);
  if (canAppShowToast({ aumid: self.toastID }, { send, connected: process.connected, appAumid: process.env.AW_AUMID })) {
    debug.log('[Toast] will be posted by the app');
  } else if ((await isWinRTAvailable()) === true && self.options.notification_transport.winRT === true) {
    debug.log('[Toast] will use WinRT');
  } else {
    debug.warn('[Toast] will use PowerShell (another app id than the app, or no app to post it)');
    // powertoast then shells out to PowerShell - if PowerShell is missing, toasts silently fail
    // with nothing shown. Look for it rather than start one at every launch.
    if (!fs.existsSync(resolvePowerShell()))
      debug.error(
        '[Toast] PowerShell is not reachable - PowerShell fallback toasts will NOT appear. ' +
          'Fix: enable WinRT in Settings, or repair Windows PowerShell at ' +
          'C:\\Windows\\System32\\WindowsPowerShell\\v1.0. (issue #46)'
      );
  }
}

var app = {
  isRecording: false,
  cache: [],
  options: {},
  watcher: [],
  toastID: toastIdentity.DEFAULT_TOAST_AUMID,
  starting: false,
  restartPending: false,
  optionsReloadTimer: null,
  redirectsStamp: null,
  // Settings autosave on every keystroke, so one gesture can rewrite options.ini repeatedly; a
  // restart per write would leave a gap where an unlock lands unwatched, so bursts coalesce.
  scheduleOptionsReload: function () {
    if (this.optionsReloadTimer) {
      clearTimeout(this.optionsReloadTimer);
    } else {
      debug.log('option file change detected -> reloading');
    }
    this.optionsReloadTimer = setTimeout(() => {
      this.optionsReloadTimer = null;
      if (playtimeMonitorEmitter && typeof playtimeMonitorEmitter.reloadGameIndex === 'function') {
        playtimeMonitorEmitter.reloadGameIndex().catch((err) => {
          debug.warn(`[Playtime] settings reload failed => ${err}`);
        });
      } else {
        // The monitor may still be initializing; apply the source filter as soon as it is ready.
        playtimeIndexReloadQueued = true;
      }
      this.start();
    }, OPTIONS_RELOAD_DEBOUNCE_MS);
    if (typeof this.optionsReloadTimer.unref === 'function') this.optionsReloadTimer.unref();
  },
  start: async function () {
    // Serialize settings reloads so concurrent starts cannot leak watchers.
    if (this.starting) {
      this.restartPending = true;
      debug.log('settings reload requested while starting > coalescing into the current pass');
      return;
    }
    this.starting = true;
    try {
      let self = this;
      self.cache = [];

      debug.log('Achievement Watchdog starting ...');
      const net = require('net');
      const PIPE_NAME = require(sharedAppModulePath('util/watchdogPipe.js')).watchdogPipePath();

      // The pipe survives settings reloads and must be opened only once.
      if (!self.pipeServer) {
        // A Unix socket outlives a crashed owner as a file; the instance lock above makes it ours.
        if (process.platform !== 'win32') fs.rmSync(PIPE_NAME, { force: true });
        self.pipeServer = net.createServer(() => {});
        self.pipeServer.on('error', (err) => debug.error(`[pipe] ${err}`));
        self.pipeServer.listen(PIPE_NAME, () => {
          debug.log('Watchdog process running, pipe open');
        });
      }
      processPriority
        .set('normal')
        .then(() => {
          debug.log('Process priority set to NORMAL (background daemon)');
        })
        .catch((err) => {
          debug.error(`Fail to set process priority: ${err && err.message ? err.message : err}`);
        });

      debug.log('Loading Options ...');
      // Stamped before the read, so a save landing during it still differs and reloads.
      self.optionsStamp = fileStamp(cfg_file.option);
      self.options = await settings.load(cfg_file.option);
      // A running game's list is in the language it was loaded in: loaded again at its next unlock, the old one
      // kept for when that fails. Copies: a save being read keeps its own.
      runningGames = runningGames.map((game) => ({ ...game, achievement: undefined, previousList: game.achievement || game.previousList }));
      // Windows toasts resolve their sound from the same overlay settings as the in-game
      // overlay (Sound / Random Sound / Volume); refresh on every settings reload too.
      notify.setOverlayOptions(self.options.overlay || {});
      notify.setRarityGrading(rarityTiers.gradingFrom(self.options.achievement));
      notify.setRouteOptions(self.options.notification_route || null);
      notify.setDeckyToastOptions(self.options.notification_decky || null);
      require('./util/trophyPicture.js').setEnabled(self.options.notification?.trophyPictures);
      require('./util/translatedTexts.js').configure(self.options);
      notify.setTitleOptions({
        // On by default: only an explicit false in options.ini turns translated titles off.
        localized: self.options.achievement?.localizedGameTitles !== false,
        lang: self.options.achievement?.lang,
      });
    // Whether an unlock may be marked urgent, i.e. allowed on screen while Do Not Disturb is on.
    // Refreshed on every settings reload, like the sound options above.
      require('./notification/transport/toast.js').setUrgentUnlocks(self.options.notification_toast?.urgent === true);
      debug.log('Options loaded');
      syncClipRecorder();

      RegisterOverlayHotkey(self.options.overlay.hotkey || DEFAULT_HOTKEY);
      syncOverlayController();

      if (process.platform !== 'win32') debug.log('[Toast] will use the desktop notification service (through the app)');

      applyToastIdentity(self).catch((err) => debug.error(`[Toast] identity resolution failed: ${err}`));

      let optionsWatcher = null;
      try {
        optionsWatcher = watch(cfg_file.option, function (evt) {
          if (evt === 'update' && !sameStamp(self.optionsStamp, fileStamp(cfg_file.option))) self.scheduleOptionsReload();
        });
        optionsWatcher.on('error', (err) => debug.error(`[watch:options] ${err}`));
      } catch (err) {
        debug.warn('No option file > settings live reloading disabled');
      }

      let i = 1;
      const missingRoots = [];
      const steamClientRoot = steamClientStats.steamClientRoot(self.options);
      if (steamClientRoot) {
        debug.log(`[steam] Steam client notifications on, following "${steamClientRoot.dir}"`);
        steamClock.offsetSeconds(); // measured now, so the first unlock is not kept waiting for it
      }
      self.redirectsStamp = fileStamp(cfg_file.saveRedirects);
      // A scene folder the game has not created yet joins the missing roots below and is waited for.
      const redirectedSaves = [...saveRedirects.roots(cfg_file.saveRedirects), ...saveRedirects.sceneSaves(cfg_file.saveRedirects)];
      const hosts = await monitor.watchHosts();
      self.knownHosts = new Set(hosts.map((host) => host.id));
      const saveFolders = await monitor.getFolders(cfg_file.userDir, self.options, redirectedSaves, hosts);
      self.retireWatchers();
      self.watcher = [optionsWatcher];
      for (let folder of [...saveFolders, ...(steamClientRoot ? [steamClientRoot] : [])]) {
        try {
          if (fs.existsSync(folder.dir)) {
            self.watch(i, folder.dir, folder.options);
            i = i + 1;
          } else {
            missingRoots.push(folder);
          }
        } catch (err) {
          debug.error(`[watch] could not watch ${folder.dir}: ${err.message || err}`);
        }
      }
      // A save root is created by the game itself, on its first run. Watching only what exists at
      // startup meant the very first unlock of a newly installed game was never seen - the folder
      // was armed on the next settings save or restart, and not before.
      self.nextWatchIndex = i;
      self.watchForNewRoots(missingRoots);

      /*
        The live watchers for everything that is not a Steam save file. They share one shape - start,
        watch, diff against a baseline, notify - so they start from one loop: seven copies of the
        same try/catch is how a fix ends up in only one of them. A watcher that cannot start is a
        degraded monitor, not a dead one, so its failure is recorded and the rest still run.
      */
      const watcherNotify = createUnlockNotify(notify, { getOptions: () => self.options, report: reportUnlockToApp, keepRate: keepWatcherRate });
      for (const entry of CONSOLE_WATCHERS) {
        try {
          await entry.watcher.start({
            options: self.options,
            getToastID: () => self.toastID,
            notify: overlayTarget.wrapNotify(watcherNotify),
            notifyProgress: overlayTarget.wrapNotify(notifyProgress),
            reportUnlock: reportUnlockToApp,
          });
          subsystemHealth.report(entry.name, true);
        } catch (err) {
          debug.error(`[${entry.name}] ${err}`);
          subsystemHealth.report(entry.name, false, err);
        }
      }
    } catch (err) {
      debug.error(err);
      instance.unlock();
      process.exit();
    } finally {
      this.starting = false;
    }
    if (this.restartPending) {
      this.restartPending = false;
      await this.start();
    }
  },
  // Closes the watchers of the previous pass once those of the new one have taken over. node-watch
  // tolerates closing an already-closed watcher.
  retireWatchers: function () {
    if (this.newRootTimer) {
      clearInterval(this.newRootTimer);
      this.newRootTimer = null;
    }
    const retired = this.watcher.filter(Boolean);
    if (retired.length === 0) return;
    const timer = setTimeout(() => {
      for (const watcher of retired) {
        try {
          watcher.close();
        } catch (err) {
          debug.error(`[watch] close failed: ${err && err.message ? err.message : err}`);
        }
      }
    }, WATCH_HANDOVER_MS);
    if (typeof timer.unref === 'function') timer.unref();
  },
  /*
    Re-check the save roots that did not exist yet, and arm each one as it appears. A poll rather
    than a watch on the parent: these roots sit directly under %APPDATA% / Documents / a drive root,
    all of them busy folders, and this costs one existsSync per missing root per minute. On Linux the
    hosts are listed again now and then: a Proton prefix appears on a game's first run.
  */
  watchForNewRoots: function (missing) {
    let self = this;
    if (self.newRootTimer) {
      clearInterval(self.newRootTimer);
      self.newRootTimer = null;
    }
    const missingSince = Date.now();
    let pending = (Array.isArray(missing) ? missing : []).map((folder) => ({ since: missingSince, ...folder }));
    self.pendingRoots = pending;
    const rediscover = process.platform !== 'win32';
    if (pending.length === 0 && !rediscover) return;
    let hostsListedAt = missingSince;

    if (pending.length) debug.log(`${pending.length} save root(s) do not exist yet - watching for them to appear`);
    const timer = setInterval(async () => {
      if (rediscover && Date.now() - hostsListedAt >= HOST_POLL_MS) {
        hostsListedAt = Date.now();
        pending.push(...self.rootsOfNewHosts().map((folder) => ({ since: missingSince, ...folder })));
      }
      const up = await answering(pending.map((folder) => folder.dir));
      if (self.newRootTimer !== timer) return;
      const stillMissing = [];
      for (const folder of pending) {
        try {
          if (!up.has(folder.dir) || !fs.existsSync(folder.dir)) {
            stillMissing.push(folder);
            continue;
          }
          debug.log(`New save root appeared, now monitored: "${folder.dir}"`);
          self.watch(self.nextWatchIndex, folder.dir, folder.options, { catchUpSince: folder.since, knownChildren: folder.knownChildren });
          self.nextWatchIndex += 1;
        } catch (err) {
          debug.log(err);
          stillMissing.push(folder);
        }
      }
      pending = stillMissing;
      self.pendingRoots = pending;
      if (pending.length === 0 && !rediscover) {
        clearInterval(self.newRootTimer);
        self.newRootTimer = null;
      }
    }, NEW_ROOT_POLL_MS);
    self.newRootTimer = timer;
    // Never a reason to keep the process alive on its own.
    if (typeof self.newRootTimer.unref === 'function') self.newRootTimer.unref();
  },
  // A watched root that disappeared (deleted, drive unplugged) waits with the ones not created yet.
  rootLost: function (folder) {
    debug.warn(`Save root disappeared, waiting for it to come back: "${folder.dir}"`);
    this.watchForNewRoots([...(this.pendingRoots || []), { ...folder, since: Date.now() }]);
  },
  // The save roots of the Wine and Proton prefixes listed since the last look, marked as known.
  rootsOfNewHosts: function () {
    try {
      const hosts = winHosts.listHosts();
      const roots = monitor.newHostRoots(this.knownHosts || new Set(), hosts, cfg_file.userDir);
      this.knownHosts = new Set(hosts.map((host) => host.id));
      if (roots.length) debug.log(`A new Wine/Proton prefix appeared: ${roots.length} save root(s) to monitor`);
      return roots;
    } catch (err) {
      debug.log(`[watch] prefix rediscovery failed: ${err && err.message ? err.message : err}`);
      return [];
    }
  },
  // `catchUpSince` (ms) marks a root that did not exist when watching started: everything in it was
  // written since then, including the first unlock no event will report (see util/rootCatchUp.js).
  watch: function (i, dir, options, { catchUpSince = 0, knownChildren = [] } = {}) {
    let self = this;
    debug.log(`Monitoring ach change in "${dir}" ...`);

    // Snapshotted once, when this root starts being watched - so a game's genuinely new appid folder
    // can be told apart from one that was already sitting here unwatched. Only the first case may
    // notify every achievement at once; the second is what boot-seed below must stay silent for. A
    // root that appeared after startup holds only new folders, so its snapshot stays empty; one that
    // came back keeps the folders it was known to hold.
    const preexistingChildren = new Set(knownChildren);
    const watchedSinceUnix = Math.floor((catchUpSince || Date.now()) / 1000);
    if (!catchUpSince) {
      try {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (entry.isDirectory()) preexistingChildren.add(path.join(dir, entry.name).toLowerCase());
        }
      } catch (err) {
        debug.log(err);
      }
    }

    const isFreshWrite = createFreshWrites(Date.now());
    // `seenAt` is when the change was reported, which a read at the end of a burst comes after.
    const onChange = async function (evt, name, catchUp = false, seenAt = Date.now()) {
      try {
        if (evt !== 'update') return;

        const currentTime = seenAt;
        const fileLastModified = fs.statSync(name).mtimeMs || 0;
        if (catchUp ? fileLastModified < catchUpSince : !isFreshWrite(name, fileLastModified, currentTime)) return;

        /*
          A counter moving rewrites only CODEX/RUNE's stats.ini or one of GBE's stats/<name> files.
          The achievement list beside it is what gets parsed, with the stats folded in below: parsing
          the stats themselves would save them as this game's baseline and replay every unlock.
          Names compare whatever their case: NTFS reports the on-disk casing, not the root's.
        */
        let saveFile = saveFileFor(name, options);
        if (!saveFile) return;
        // OnlineFix spells the list Achievements.ini, and Linux tells the two spellings apart (#231).
        if (options.statsSibling && path.basename(name).toLowerCase() === 'stats.ini') {
          saveFile = statsSiblingFile(name);
          if (!saveFile) return;
        }
        // GBE and the Epic emulator write no achievements.json before an unlock: their stats are the save.
        let statsOnly = false;
        if (saveFile !== name) {
          statsOnly = !fs.existsSync(saveFile);
          if (statsOnly && !options.statFolder && !options.statFile) return;
          name = saveFile;
        }
        const filePath = path.parse(name);

        debug.log('achievement file change detected');

        // A file written straight into the root (a single-game root) has no appid folder to be new.
        const inRootItself = path.relative(dir, filePath.dir) === '';
        const isNewAppidFolder = !inRootItself && !preexistingChildren.has(immediateChildDirOf(dir, filePath.dir).toLowerCase());

        let appID;
        if (options.steamClient) {
          const ids = steamClientStats.statsFileIds(filePath.base);
          if (!ids) return;
          appID = ids.appid;
        } else if (options.socialClub) {
          // Goldberg SocialClub folders are named after the game, not an AppID, so the only link
          // back to a library entry is the game index; it also carries the Steam release the
          // namespaced "socialclub-<slug>" id resolved to, since that id fails a direct lookup.
          const indexed = findIndexedSocialClubGame(dir, filePath.dir);
          if (!indexed) {
            throw 'Unable to find Goldberg SocialClub game for this save folder - run a library refresh so AW Next can map it';
          }
          const steamAppId = String(indexed.steamappid || '').trim();
          if (!/^\d+$/.test(steamAppId)) {
            throw `Goldberg SocialClub game "${indexed.name}" has no resolved Steam release - cannot load its achievement schema`;
          }
          debug.log(`[socialclub] save folder -> ${indexed.name} (${indexed.appid} -> Steam ${steamAppId})`);
          appID = steamAppId;
        } else if (dir.includes('NemirtingasEpicEmu')) {
          // <user>\<epicid>\achievements.json - epic ids can be non-numeric, take the folder name.
          appID = path.basename(filePath.dir);
        } else {
          appID = options.appid ? options.appid : deriveAppIdFromDir(filePath.dir);
          if (!appID) throw "Unable to find game's appID";
          // A repaired Uplay R2 setup can also write GSE Saves\<steamAppid>\<uplayId>\achievements.json
          // instead of its own root - two numeric segments instead of the usual one. The trailing one
          // is the Ubisoft product id, not a second Steam appid; the leading one is already the real
          // Steam appid, kept as a fallback when the id has not been mapped yet.
          if (!options.appid && !options.socialClub) {
            const nested = nestedAppIds(filePath.dir);
            if (nested) appID = uplayR2.steamAppIdForUplayId(nested.inner) || nested.outer;
          }
          // A game started from a non-Steam shortcut saves under the shortcut's own id; the library
          // scan recorded which game that is (cfg/shortcutSaveIds.json), as for a crack's own appid.
          if (!options.socialClub) {
            const linked = shortcutSaveIds.appidFor(shortcutSaveIds.read(cfg_file.shortcutSaveIds), appID);
            if (linked) {
              debug.log(`[shortcut] save folder ${appID} belongs to the game that shortcut starts: ${linked}`);
              appID = linked;
            }
          }
        }

        // The UniverseLAN root is keyed by GOG product id, like NemirtingasGalaxyEmu.
        const isUniverseLanRoot = winHosts.hostPaths('LOCALAPPDATA', 'UniverseLAN').some((root) => winHosts.pathKey(root) === winHosts.pathKey(dir));
        if (dir.includes('NemirtingasGalaxyEmu') || (isUniverseLanRoot && !options.appid)) {
          const mapped = await gogMapping.steamIdForGogId(appID);
          if (!mapped) throw `Unknown GOG id ${appID} - run a library refresh so AW Next can map it`;
          appID = mapped;
        } else if (dir.includes('NemirtingasEpicEmu')) {
          const mapped = epicMapping.steamIdForEpicId(appID);
          if (mapped) appID = mapped;
          else if (steam.hasCachedSchema(appID, self.options.achievement.lang)) {
            // An Epic exclusive has no Steam release; the library scan cached its Epic schema under
            // the Epic id, which is what the load below reads (#114).
            debug.log(`[epic] ${appID} has no Steam release - using the schema the library cached for it`);
          } else throw `Unknown Epic id ${appID} - run a library refresh so AW Next can map it`;
        }

        if (options.uplayR2) {
          const mapped = uplayR2.steamAppIdForUplayId(appID);
          if (!mapped) throw `Unknown Ubisoft product id ${appID} - run a library refresh so AW Next can map it`;
          debug.log(`[uplay-r2] product id ${appID} -> Steam appid ${mapped}`);
          appID = mapped;
        }

        const companion = options.steamClient ? null : companionGame(filePath.dir, self.options.achievement.lang);
        if (companion) appID = companion.appid;
        const running = runningGames.find((g) => String(g.appid) === appID);
        let game = companion ? mergeIndexedGameMetadata({ ...running, ...companion }, appID) : running || (await self.load(appID));
        if (game.achievement === undefined) {
          try {
            game.achievement = (await self.load(appID)).achievement;
          } catch (err) {
            if (!game.previousList) throw err;
            debug.warn(`[${appID}] no list in the new language, the previous one is used: ${err}`);
            game = { ...game, achievement: game.previousList };
          }
        }

        let isRunning = false;

        if (options.disableCheckIfProcessIsRunning === true) {
          isRunning = true;
        } else if (self.options.notification_advanced.checkIfProcessIsRunning) {
          // A card added by hand runs under an id of its own and carries the Steam appid beside it.
          if (runningGames.some((g) => String(g.appid) === appID || String(g.steamappid || '') === appID)) {
            // The playtime monitor already matched this appid tolerating a process name differing
            // from the index binary (e.g. tlou-ii.exe vs tlou-ii-l.exe); trust it over tasklist.
            isRunning = true;
            debug.log('Game already tracked as running by the playtime monitor. Assuming process is running');
          } else if (await isFullscreenAppRunning()) {
            isRunning = true;
            debug.log('Fullscreen application detected on primary display. Assuming process is running');
          } else if (game.binary) {
            // By name (and its -Win64-Shipping variant), from the game's own install when it is known:
            // another game's Game.exe is not this one (#250).
            const known = { ...game, exePath: game.exePath || (findIndexedGame(appID) || {}).exePath || '' };
            isRunning = await tasklist
              .list()
              .then((processes) => runsGame(known, processes, { resolvePath: tasklist.getProcessPath, exePathFor: configuredExecutable }))
              .catch((err) => {
                debug.error(err);
                debug.warn('Assuming process is NOT running');
                return false;
              });
          } else {
            debug.warn(`Warning! Missing "${game.name}" (${game.appid}) binary name > Overriding user choice to check if process is running`);
            isRunning = true;
          }
        } else {
          isRunning = true;
        }

        if (isRunning) {
          // Let the game finish writing the save file before reading it (node-watch has no
          // awaitWriteFinish). parseWithRetry below still guards the residual race.
          const lockedMs = await waitForFileStable(name);

          // The game's other save folders (its own appid and its shortcut ids) are one save: parsed together,
          // each read as the library reads it, stats folded in (saveState.js).
          const twinFiles = options.steamClient || options.appid ? [] : twinSaveFiles(name);
          const tableId = dir.includes('NemirtingasEpicEmu') ? path.basename(filePath.dir) : appID;
          const readOptions = { source: game.source, schema: findLocalProgressSchema(appID, game, tableId), steamSettings: game.steamSettings || null, statsOnly };
          const parseSave = options.steamClient ? async () => steamClientStats.readSteamClientUnlocks(name) : () => parseWithTwins(name, twinFiles, readOptions);
          let achievements = await parseWithRetry(parseSave, {
            onError: (err, attempt) => {
              debug.warn(`Achievement parse attempt ${attempt + 1} failed for "${name}": ${err.message || err}`);
            },
          });
          // Unlock ages are measured from this read, not from "now" inside the loop: each notify below
          // is awaited (up to several seconds for an overlay report), and a second unlock written in
          // the same save then aged past the threshold and was dropped as Outatime.
          const readAt = moment();
          // Nor does the time another program kept the save locked make its unlocks old.
          if (lockedMs > 0) readAt.subtract(lockedMs, 'milliseconds');
          // Steam stamps its unlocks with its own clock, which a PC's can be a minute away from.
          if (options.steamClient) readAt.add(await steamClock.offsetSeconds(), 'seconds');
          // A repaired setup redirects into GSE Saves, watched without the uplayR2 flag, so the ids
          // have to be re-keyed there too or a Ubisoft unlock is dropped as ACH_NOT_FOUND_IN_SCHEMA.
          // A card added by hand leaves no row under the Steam appid: the save's own bare ids decide, as in the library.
          const bareIds = achievements.map((achievement) => achievement && achievement.name);
          // The achievement proxy writes known api-names beside bare ids: those names do not disqualify the save.
          const schemaNames = ((game.achievement && game.achievement.list) || []).map((entry) => entry && entry.name);
          if (options.uplayR2 || uplayR2.isUplayR2SteamAppId(appID) || uplayR2.isBareObjectiveSave(bareIds, appID, { apiNames: schemaNames })) {
            const remapped = uplayR2.remapObjectiveIds(achievements, game.achievement && game.achievement.list, {
              objectiveIds: uplayR2.objectiveMapFor(appID),
            });
            if (remapped > 0) debug.log(`[uplay-r2] mapped ${remapped} objective id(s) onto the game's achievement names`);
            // A stat already folded in under the achievement's name now meets its renamed objective: keep one.
            if (remapped > 0) achievements = shortcutSaveIds.mergeParsedLists([achievements]);
          }

          if (achievements.length > 0) {
            let cache = await track.load(appID);
            const cameBack = removedSaves.take(name);
            if (cameBack) {
              debug.log(`"${name}" was deleted and is back: what it holds is earned again`);
              cache = withoutRemoved(cache, achievements);
            }

            // Global unlock % per achievement, used to flag a toast as "rare" (15% of players or fewer).
            const { rates: rarityMap, complete: ratesComplete } = await unlockRates.forPopup(game, appID);

            // Boot-seed / anti-avalanche: the first time a game is observed there is no persisted
            // baseline, so surface only the latest few unlocks then record the full state as baseline.
            // Only for an appid folder that already existed when this root started being watched - a
            // folder that appeared during this very session is a live first run, however many
            // achievements its first write happens to carry, and must notify every one of them. Past
            // a handful it is a save copied in rather than played, so it seeds like any other.
            const includeCrc = achievements.some((achievement) => achievement && achievement.crc);
            const previousIndex = buildPreviousAchievementIndex(cache);
            let schemaIndex = buildSchemaIndex(game.achievement.list, { includeCrc });
            // A DLC or an update added an unlock the cached list lacks: re-check that list first, or the
            // unlock is dropped as ACH_NOT_FOUND_IN_SCHEMA and recorded, so never notified.
            const steamListId = /^[0-9]+$/.test(appID) ? appID : game.steamappid;
            if (!self.options.achievement.disableAutoRefresh && newUnknownUnlocks(achievements, schemaIndex, previousIndex).length > 0) {
              if ((await steam.recheckForUnknownUnlocks(steamListId, self.options.achievement.lang, game.achievement.list)) > 0)
                schemaIndex = buildSchemaIndex(game.achievement.list, { includeCrc });
            }
            achievements = foldOntoSchema(achievements, schemaIndex);
            const preUnlocked = achievements.filter((a) => a.Achieved);
            const liveFirstRun = isNewAppidFolder && preUnlocked.length <= NEW_FOLDER_NOTIFY_MAX;
            // A baseline naming none of the game's achievements (dotted names once read as one entry) is no baseline.
            const hasBaseline = Array.isArray(cache) && cache.some((entry) => findSchemaAchievement(schemaIndex, entry));
            const seedOnly = !hasBaseline && preUnlocked.length > 1 && !liveFirstRun;
            const seedNotifyLimit = 3;
            // What this file held last time this Watchdog read it, for unlocks written late (#273).
            const readKey = winHosts.pathKey(name);
            const previousRead = previousSaveReads.previous(readKey);
            previousSaveReads.remember(
              readKey,
              readAt.unix(),
              achievements.filter((a) => !a.Achieved).map((a) => (findSchemaAchievement(schemaIndex, a) || {}).name).filter(Boolean)
            );
            const seedNotifyNames = seedOnly ? seedPreviewNames(preUnlocked, schemaIndex, seedNotifyLimit, { since: watchedSinceUnix }) : new Set();
            if (seedOnly)
              debug.log(
                `Boot-seed: first observation of ${appID} (${preUnlocked.length} pre-unlocked) > notifying latest ${seedNotifyNames.size}, then seeding baseline`
              );

            // Platinum detection: snapshot the prior unlock count so this fires only when the current
            // scan flips the game to fully unlocked and a real unlock notification also fired.
            // By default the platinum waits for the base game only, as the achievement page marks it.
            const psnLink = psnTrophyLink.readLink(game.appid);
            const soloAside = soloPlatinum.asideFor(game.appid, game.steamappid);
            const categoryOf = (achievement) => achievement.category || psnTrophyLink.linkedGroup(self.options, psnLink, achievement.name);
            const platinumInScope = platinumScope.platinumFilter(game.achievement.list, {
              scope: self.options.notification.platinumScope,
              categoryOf,
              aside: soloAside,
            });
            const platinumTotal = requiredCount(game.achievement.list, platinumInScope);
            const platinumPrevUnlocked = requiredUnlockedCount(cache, schemaIndex, platinumInScope);
            let platinumNewUnlock = false;
            let platinumIcon = null;
            // The game's own "every achievement" one, popped as the platinum in place of the 100% one.
            // Kept once the rates are complete: they help to tell which one it is.
            const ownPlatinum = game.__platinumLike === undefined ? platinumLikeForGame(game, self.options.achievement.lang, rarityMap) : game.__platinumLike;
            if (ratesComplete) game.__platinumLike = ownPlatinum;
            const platinumOn = self.options.notification.platinum !== false;
            // With "DLC included", neither is the platinum before the whole list is done.
            const wholeTotal = requiredCount(game.achievement.list);
            const ownStands = platinumScope.standsForPlatinum(
              self.options.notification.platinumScope,
              wholeTotal > 0 && requiredUnlockedCount(achievements, schemaIndex) >= wholeTotal
            );
            const platinumLike = platinumOn && ownStands ? ownPlatinum : null;
            // The achievement tied to the PlayStation platinum pops as the platinum, as on the live paths.
            const platinumTwin = platinumOn && ownStands ? psnTrophyLink.platinumTwinName(psnLink) : null;
            const gradeOf = (achievementName) => {
              const grade = psnTrophyLink.linkedGrade(self.options, psnLink, achievementName);
              return grade === 'platinum' && !ownStands ? undefined : grade;
            };
            // Without either, a "collect all" achievement whose unlock brings the game to 100% is its platinum.
            const completesNow =
              platinumTotal > 0 && platinumPrevUnlocked < platinumTotal && requiredUnlockedCount(achievements, schemaIndex, platinumInScope) >= platinumTotal;
            const platinumFinal =
              platinumOn && completesNow && !platinumLike && !platinumTwin && !psnTrophyLink.linkedPlatinum(psnLink) && !soloAside
                ? finalCollectAllName(game, freshRequiredUnlocks(achievements, schemaIndex, previousIndex, platinumInScope), self.options.achievement.lang)
                : null;
            let platinumLikeShown = false;
            const earnedNames = new Set(achievements.filter((a) => a.Achieved == 1).map((a) => (findSchemaAchievement(schemaIndex, a) || {}).name));
            const platinumTitle = notifyStrings.forLang(self.options.achievement.lang).platinumTitle;

            let j = 0;
            // Shown once the scan is done: a shared stat moves several achievements at once.
            const progressPopups = [];
            // The game's own platinum pops after the unlock that earns it, as on PlayStation (#215).
            for (const i of platinumLastOrder(achievements, schemaIndex, [platinumLike, platinumTwin, platinumFinal])) {
              if (Object.prototype.hasOwnProperty.call(achievements, i)) {
                try {
                  let ach = findSchemaAchievement(schemaIndex, achievements[i]);
                  if (!ach) throw 'ACH_NOT_FOUND_IN_SCHEMA';

                  if (achievements[i].crc) {
                    achievements[i].name = ach.name;
                    delete achievements[i].crc;
                  }

                  let previous = previousIndex.get(ach.name) || {
                    Achieved: false,
                    CurProgress: 0,
                    MaxProgress: 0,
                    UnlockTime: 0,
                  };

                  if (!previous.Achieved && achievements[i].Achieved) {
                    if (!achievements[i].UnlockTime || achievements[i].UnlockTime == 0) achievements[i].UnlockTime = readAt.unix();
                    achievements[i].UnlockTime = freshUnlockTime(Number(achievements[i].UnlockTime), readAt.unix());
                    /*
                      Steam's stats file holds years of real unlock times, and its first observation
                      is any game the account ever played: only an unlock that just happened may
                      notify there, never the latest three.
                    */
                    const justUnlocked = readAt.diff(moment.unix(achievements[i].UnlockTime), 'seconds') <= self.options.notification_advanced.timeTreshold;
                    const seedPreview =
                      seedOnly && seedNotifyNames.has(String(achievements[i].name || '').toUpperCase()) && (!options.steamClient || justUnlocked);
                    if (seedOnly && !seedPreview) continue; // baseline seeding: record the unlock, suppress older toasts
                    // Before the timestamp and dedup gates: those decide whether to notify, but an
                    // unlock too old to toast is still one the open library has not counted.
                    reportUnlockToApp(game, ach.name, achievements[i].UnlockTime);
                    let elapsedTime = readAt.diff(moment.unix(achievements[i].UnlockTime), 'seconds');
                    const inTime = elapsedTime >= 0 && elapsedTime <= self.options.notification_advanced.timeTreshold;
                    const lateButSeen = !inTime && isObservedLateUnlock(previousRead, ach.name, achievements[i].UnlockTime, readAt.unix());
                    if (lateButSeen) debug.log(`late unlock accepted (written ${elapsedTime}s after): ${ach.displayName}`);
                    const popsNow =
                      seedPreview ||
                      // A save put back from a copy brings its old unlocks with it, on these roots too.
                      (options.disableCheckTimestamp && !cameBack) ||
                      inTime ||
                      lateButSeen ||
                      (catchUp && unlockedSince(achievements[i].UnlockTime, catchUpSince));
                    // Same one-decimal rounding and rare cutoff as the achievement menu.
                    const { unlockRate, rarityPercent } = unlockRarity(rarityMap.get(ach.name), self.options);
                    // Before the popup gates: a counter unlock that reaches the save late keeps its rate (#273).
                    keepUnlockRate(
                      { appid: game.appid, source: game.source, name: ach.name, rate: unlockRate, unlockTime: achievements[i].UnlockTime },
                      { live: popsNow, warn: (message) => debug.warn(message) }
                    );
                    if (popsNow) {
                      debug.log('Unlocked:' + ach.displayName);

                      // Guards against duplicate toasts: a node-watch double-fire or a double-write
                      // emulator can race track.save, making two scans diff the same baseline.
                      if (!notificationDedup.shouldNotify({ appid: game.appid, achievementName: ach.name })) {
                        debug.log('Duplicate unlock event suppressed (dedup):' + ach.displayName);
                        continue;
                      }

                      try {
                        if (self.options.action.target) {
                          debug.log(`Action: ${self.options.action.target}`);
                          if (fs.existsSync(self.options.action.target)) {
                            spawnDetached(
                              spawn,
                              self.options.action.target,
                              [],
                              {
                                cwd: self.options.action.cwd || path.parse(self.options.action.target).dir,
                                stdio: 'ignore',
                                detached: true,
                                windowsHide: self.options.action.hide ?? true,
                                env: safeEnv({
                                  AW_APPID: appID.toString(),
                                  AW_GAME: game.name.toString(),
                                  AW_ACHIEVEMENT: ach.name.toString(),
                                  AW_DISPLAYNAME: ach.displayName.toString(),
                                  AW_DESCRIPTION: ach.description?.toString() || '',
                                  AW_ICON: ach.icon?.toString() || '',
                                  AW_TIME: achievements[i].UnlockTime.toString(),
                                }),
                              },
                              (err) =>
                                debug.error(
                                  `[action] Failed to start "${self.options.action.target}": ${err && err.message ? err.message : err}`
                                )
                            );
                          } else {
                            debug.warn('Action target missing');
                          }
                        } else {
                          debug.log('No action set');
                        }
                      } catch (err) {
                        debug.error(`Action failed: ${err}`);
                      }

                      // The percentage goes along so overlay presets can apply the matching tier.
                      const isRare = rarityPercent !== null;
                      const rarityLabel = notifyStrings.interpolate(
                        notifyStrings.forLang(self.options.achievement.lang).rare,
                        { percent: rarityPercent }
                      );
                      const isPlatinumLike = [platinumLike, platinumTwin, platinumFinal].some((own) => own && ach.name === own);
                      if (isPlatinumLike) debug.log(`Platinum (own achievement): ${game.name} - ${ach.displayName}`);
                      const attribution = isPlatinumLike ? `${game.name} · ${platinumTitle}` : isRare ? `${game.name} · ${rarityLabel}` : game.name;

                      await notify(
                        {
                          source: game.source,
                          appid: game.appid,
                          gameDisplayName: game.name,
                          achievementName: ach.name,
                          achievementDisplayName: ach.displayName,
                          achievementDescription: ach.description,
                          rarityPercent,
                          // The rate whatever its tier, and whether the schema hides the achievement:
                          // an imported SAN theme picks its state and draws its padlock from them.
                          unlockRate,
                          hidden: String(ach.hidden) === '1' || ach.hidden === true,
                          icon: notificationAchievementIcon(game, ach, true),
                          gameIcon: notificationGameIcon(game),
                          image: notificationHeader(game),
                          trophyGrade: gradeOf(ach.name),
                          // Counted like the platinum, so the enlarged popup's bar reaches 100% with it.
                          gameProgress:
                            platinumTotal > 0
                              ? { unlocked: Math.min(platinumTotal, requiredUnlockedCount(achievements, schemaIndex, platinumInScope)), total: platinumTotal }
                              : undefined,
                          dlcSet: dlcSetOf(game.achievement.list, ach, { categoryOf, isEarned: (entry) => earnedNames.has(entry.name) }),
                          time: achievements[i].UnlockTime,
                          delay: j,
                          ...(isPlatinumLike ? { notificationType: 'platinum', realPlatinum: true } : {}),
                        },
                        { ...notifyOptions(self.options, { toastId: self.toastID, attribution }), souvenir: souvenirOptions(self.options) }
                      );

                      j += 1;
                      if (isPlatinumLike) platinumLikeShown = true;
                      platinumNewUnlock = true;
                      platinumIcon = notificationAchievementIcon(game, ach, true);
                    } else {
                      debug.warn('Outatime:' + ach.displayName);
                    }
                  } else if (previous.Achieved && achievements[i].Achieved) {
                    debug.log('Already unlocked:' + ach.displayName);
                    if (previous.UnlockTime > 0 && previous.UnlockTime != achievements[i].UnlockTime)
                      achievements[i].UnlockTime = previous.UnlockTime;
                  } else if (!achievements[i].Achieved && achievements[i].MaxProgress > 0 && +previous.CurProgress < +achievements[i].CurProgress) {
                    debug.log('Progress update:' + ach.displayName);
                    // Before the seeding, mute and milestone gates: those only decide the popup, and
                    // a counter is an absolute value, so reporting it is right even on first sight.
                    reportProgressToApp(game, ach.name, achievements[i].CurProgress, achievements[i].MaxProgress);
                    if (
                      !seedOnly &&
                      self.options.notification.notifyOnProgress &&
                      !progressMute.isMuted(game.appid) &&
                      reachesProgressMilestone(
                        previous.CurProgress,
                        achievements[i].CurProgress,
                        achievements[i].MaxProgress,
                        self.options.notification.progressStep
                      )
                    )
                      progressPopups.push({
                        previous: Number(previous.CurProgress),
                        current: Number(achievements[i].CurProgress),
                        max: Number(achievements[i].MaxProgress),
                        show: () =>
                          notify(
                            {
                              appid: game.appid,
                              gameDisplayName: game.name,
                              achievementName: ach.name,
                              achievementDisplayName: ach.displayName,
                              achievementDescription: ach.description,
                              // Only the rate: a progress popup has no tier, so no rare styling follows.
                              unlockRate: unlockRarity(rarityMap.get(ach.name), self.options).unlockRate,
                              icon: notificationAchievementIcon(game, ach, false),
                              gameIcon: notificationGameIcon(game),
                              image: notificationHeader(game),
                              progress: {
                                // Float stat counters (e.g. distance) can carry long tails
                                // (3.3333333…); cap at 2 decimals for every transport at the source.
                                current: Math.round(Number(achievements[i].CurProgress) * 100) / 100,
                                max: Math.round(Number(achievements[i].MaxProgress) * 100) / 100,
                              },
                            },
                            notifyOptions(self.options, { toastId: self.toastID, attribution: game.name, sound: false, rumble: false })
                          ),
                      });
                  }
                } catch (err) {
                  if (err === 'ACH_NOT_FOUND_IN_SCHEMA') {
                    debug.warn(
                      `${
                        achievements[i].crc ? `${achievements[i].crc} (CRC32)` : `${achievements[i].name}`
                      } not found in game schema data ?! ... Achievement was probably deleted or renamed over time > SKIPPING`
                    );
                  } else {
                    debug.error(`Unexpected Error for achievement "${achievements[i].name}": ${err}`);
                  }
                }
              }
            }
            for (const popup of onePopupPerStat(progressPopups)) await popup.show();
            try {
              await track.save(appID, achievements);
            } catch (err) {
              debug.error(`[track] failed to persist baseline for ${appID}: ${err.message || err} - keeping the in-memory baseline for this session`);
            }

            // Fire a dedicated Platinum toast when this scan flips the game to 100%.
            const platinumNowUnlocked = requiredUnlockedCount(achievements, schemaIndex, platinumInScope);
            // With "DLC included", one earned on an earlier read popped as an ordinary unlock.
            const ownPoppedBefore =
              platinumScope.normalizeScope(self.options.notification.platinumScope) !== 'all' &&
              [platinumLike, platinumTwin].some((name) => name && previousIndex.get(name)?.Achieved);
            if (
              platinumNewUnlock &&
              platinumTotal > 0 &&
              platinumPrevUnlocked < platinumTotal &&
              platinumNowUnlocked >= platinumTotal &&
              self.options.notification.platinum !== false &&
              // Its own platinum achievement popped as the platinum, now or on an earlier read.
              !(platinumLikeShown || ownPoppedBefore)
            ) {
              debug.log(`Platinum (100%): ${game.name}`);
              const wdStrings = notifyStrings.forLang(self.options.achievement.lang);
              const platinumLabel = wdStrings.platinumTitle;
              // The game's own PlayStation platinum, when it has one, in the same popup.
              const realPlatinum = soloAside ? null : psnTrophyLink.linkedPlatinum(psnLink);
              // The game's own icon, as the preview shows it, not the icon of the unlock that completed it.
              const platinumGameIcon = notificationGameIcon(game);
              await notify(
                {
                  source: game.source,
                  appid: game.appid,
                  notificationType: 'platinum',
                  realPlatinum: Boolean(realPlatinum),
                  gameDisplayName: game.name,
                  achievementDisplayName: realPlatinum ? realPlatinum.name : game.name,
                  achievementDescription: realPlatinum ? realPlatinum.description : soloAside ? wdStrings.platinumSoloDesc : wdStrings.platinumDesc,
                  icon: (realPlatinum && realPlatinum.icon) || platinumGameIcon || platinumIcon || undefined,
                  gameIcon: platinumGameIcon,
                  image: notificationHeader(game),
                  gameProgress: { unlocked: platinumTotal, total: platinumTotal },
                  unlockRate: completionRate(requiredEntries(game.achievement.list, platinumInScope), (ach) => rarityMap.get(ach.name), {
                    link: realPlatinum ? psnLink : null,
                    appid: game.appid,
                  }),
                  time: moment().unix(),
                },
                {
                  ...notifyOptions(self.options, { toastId: self.toastID, attribution: `${game.name} · ${platinumLabel}`, imageIntegration: '1' }),
                  // A screenshot of the 100% moment, like any unlock.
                  souvenir: souvenirOptions(self.options),
                }
              );
            }
          }
        } else {
          debug.warn(`game's process "${game.binary}" not running`);
        }
      } catch (err) {
        debug.warn(err);
      }
    };

    /*
      One read of a save at a time, and the writes that land during a read folded into one more read
      of the final state, so two quick unlocks, or one next to another game's write, are both seen.
      Shared by every root: during a handover two watchers report one write.
    */
    const watcher = watch(dir, { recursive: options.recursive, filter: options.filter }, (evt, name) => {
      if (evt === 'remove' && !options.steamClient && (matchesRoot(name, options) || path.extname(name) === '')) removedSaves.note(name, dir);
      if (evt !== 'update') return;
      const seenAt = Date.now();
      // Keyed by the save read, so several stat files written at once make one read of it.
      saveReads.run(String(saveFileFor(name, options) || name).toLowerCase(), () => onChange(evt, name, false, seenAt));
    });
    self.watcher[i] = watcher;
    watcher.on('error', (err) => debug.error(`[watch:${dir}] ${err}`));
    // A retired watcher says nothing: the one that replaced it reports the loss.
    watcher.on('lost', () => self.watcher.includes(watcher) && self.rootLost({ dir, options, knownChildren: preexistingChildren }));

    if (catchUpSince) {
      const written = catchUpFiles(dir, options, catchUpSince);
      if (written.length > 0) debug.log(`Reading ${written.length} save file(s) written before "${dir}" was watched`);
      (async () => {
        for (const file of written) await onChange('update', file, true);
      })();
    }
  },
  load: async function (appID) {
    let self = this;

    debug.log(`loading steam schema for ${appID}`);

    let search = self.cache.find((game) => game.appid == appID);
    let game;

    if (search) {
      game = search;
      debug.log('from memory cache');
    } else {
      // Namespaced appids (e.g. Goldberg SocialClub's "socialclub-<slug>") can't be looked up on
      // Steam directly; load the game index's resolved Steam schema and re-key it for track/dedup.
      const indexed = findIndexedGame(appID);
      const steamAppId =
        !/^[0-9]+$/.test(String(appID)) && indexed && /^[0-9]+$/.test(String(indexed.steamappid || ''))
          ? String(indexed.steamappid)
          : String(appID);
      game = await steam.loadSteamData(steamAppId, self.options.achievement.lang);
      if (steamAppId !== String(appID)) {
        game.appid = String(appID);
        if (indexed && indexed.steamappid) game.steamappid = indexed.steamappid;
      }
      self.cache.push(game);
      debug.log('from file cache or remote');
    }

    return mergeIndexedGameMetadata(game, appID);
  },
};

(async () => {
  try {
    await instance.lock();

    // Only once the single-instance lock is held: a second copy that is about to exit must not
    // report itself as the live monitor.
    startHeartbeat();
    scheduleInstallCompression();
    prepareUniverseLan('monitor start');

    // Start WQL before other COM clients initialize security.
    const playtimeMonitorReady = playtimeMonitor
      .init()
      // Not named monitor: that is the achievement monitor module required at the top of this file.
      .then((playtimeEmitter) => {
        debug.log('Playtime monitoring activated');
        playtimeMonitorEmitter = playtimeEmitter;
        if (playtimeIndexReloadQueued) {
          playtimeIndexReloadQueued = false;
          playtimeEmitter.reloadGameIndex().catch((err) => {
            debug.warn(`[Playtime] queued gameIndex reload failed => ${err}`);
          });
        }

        const leaveOverlayOf = (game, reason) => {
          const next = overlayTarget.afterExit(runningAppid, game.appid, runningGames);
          const unchanged = next !== null && next === runningAppid;
          runningAppid = next;
          if (unchanged) return;
          // Only ask for a close when an overlay is actually up - an unsolicited close reaching the
          // app with nothing open made it open the overlay on the desktop instead.
          const wasOpen = overlayOpened;
          overlayOpened = false;
          if (wasOpen) {
            SpawnOverlayNotification([`--wintype=overlay`, `--appid=0`, `--description=close`]);
            overlayControllerService?.notifyOverlayPresentationChanged(false, reason);
          }
        };

        playtimeEmitter.on('disable-overlay', (game) => leaveOverlayOf(game, 'game-exited'));

        playtimeEmitter.on('source-disabled', (game) => {
          const index = runningGames.findIndex((running) => running.appid === game.appid);
          if (index !== -1) runningGames.splice(index, 1);
          stopXboxPolling(game);
          epicPolling.stop(game);
          leaveOverlayOf(game, 'source-disabled');
          forwardGameActivity();
          syncClipRecorder();
        });

        playtimeEmitter.on('enable-overlay', (appid) => {
          runningAppid = appid;
        });

        playtimeEmitter.on('session-saved', (game) => reportSessionToApp(game));

        playtimeEmitter.on('notify', async ([game, playedSeconds]) => {
          // Launch event emits [game]; the stop event emits [game, playedSeconds] (a number, possibly 0).
          const isExit = playedSeconds != null;
          if (isExit) {
            let gameIndex = runningGames.findIndex((g) => g.appid === game.appid);
            if (gameIndex !== -1) runningGames.splice(gameIndex, 1);
            stopXboxPolling(game, { lastPoll: true });
            epicPolling.stop(game, { lastPoll: true });
          } else {
            runningGames.push(game);
            reportSessionToApp(game, Math.floor(Date.now() / 1000));
            startXboxPolling(game);
            epicPolling.start(game);
            requestArtworkPrefetch(game);
            unlockRates.start(game, String(game.appid));
            if (game.appid === meritlineWatch.APPID) meritlineWatch.gameStarted(game.exePath);
          }
          forwardGameActivity();
          syncClipRecorder();
          // Tracking above starts at once; the popup waits for startup (options may not be loaded yet).
          playtimePopups.offer({ appid: game.appid, exit: isExit, show: () => showPlaytimePopup(game, isExit ? playedSeconds : null) });
          if (isExit) ludusaviBackup.gameClosed(game);
        });

        // Sync games already running when the monitor starts without fake launch notifications.
        const activeGames = typeof playtimeEmitter.getActiveGames === 'function' ? playtimeEmitter.getActiveGames() : [];
        const active = describeActiveGames(activeGames);
        if (active.games.length > 0) {
          runningGames = active.games;
          runningAppid = active.overlayGame.appid;
          // The latest game whose unlocks the Xbox account holds, whatever source runs it.
          active.games.toReversed().some((running) => startXboxPolling(running));
          active.games.toReversed().some((running) => epicPolling.start(running));
          debug.log(`[Process trail] synchronized ${active.games.length} already-running game(s)`);
          for (const game of active.games) if (game.appid === meritlineWatch.APPID) meritlineWatch.gameStarted(game.exePath);
        }
        forwardGameActivity();
        syncClipRecorder();
      })
      .catch((err) => {
        debug.error(err);
      });

    await playtimeMonitorReady;

    app
      .start()
      .catch((err) => {
        debug.log(err);
      })
      .finally(() => {
        settingsLoaded();
        playtimePopups.release();
      });

    try {
      websocket({ tests: require('./notification-test.js') });
    } catch (err) {
      debug.error(err);
    }
    startDeckyBridge();
  } catch (err) {
    debug.error(err);
    process.exit();
  }
})();
