'use strict';

const { crc32 } = require('../util/crc32.js');
const gameFolderName = require('./gameFolderName.js');
const { toolCacheDir } = require('../util/toolCaches.js');
const path = require('path');
const fs = require('fs');
const appPath = __dirname;
const { buildAchievementSchemaIndex, findAchievementInSchema } = require('./achievementSchemaIndex.js');
const { ipcInvoke, ipcCall, ipcSend } = require('../util/ipcInvoke.js');
const { mapLimit } = require('../util/onboardingDetect.js');
const cacheFreshness = require('../util/cacheFreshness.js');
const { ubisoftLevel } = require('../util/sourceLevels.js');
const gog = require(path.join(appPath, 'gog.js'));
const gogOfficial = require(path.join(appPath, 'gogOfficial.js'));
const gogAccount = require(path.join(appPath, 'gogAccount.js'));
const gogUniverseLan = require(path.join(appPath, 'gogUniverseLan.js'));
const ubisoftOfficial = require(path.join(appPath, 'ubisoftOfficial.js'));
const ubisoftAccount = require(path.join(appPath, 'ubisoftAccount.js'));
const runeUplay = require(path.join(appPath, 'runeUplay.js'));
const runeUplayGame = require(path.join(appPath, 'runeUplayGame.js'));
const epic = require(path.join(appPath, 'epic.js'));
const epicOfficial = require(path.join(appPath, 'epicOfficial.js'));
const ea = require(path.join(appPath, 'ea.js'));
const anadiusNative = require(path.join(appPath, 'anadiusNative.js'));
const rockstarOfficial = require(path.join(appPath, 'rockstarOfficial.js'));
const rockstarAuth = require('../util/rockstarAuth.js');
const steam = require(path.join(appPath, 'steam.js'));
const exophase = require(path.join(appPath, 'exophase.js'));
const uplay = require(path.join(appPath, 'uplay.js'));
const rpcs3 = require(path.join(appPath, 'rpcs3.js'));
const shadps4 = require(path.join(appPath, 'shadps4.js'));
const shadps4Ports = require(path.join(appPath, 'shadps4Ports.js'));
const kytyps5 = require(path.join(appPath, 'kytyps5.js'));
const xenia = require(path.join(appPath, 'xenia.js'));
const x360Profile = require(path.join(appPath, 'x360Profile.js'));
const trophynx = require(path.join(appPath, 'trophynx.js'));
const greeny = require(path.join(appPath, 'greeny.js'));
const companionList = require(path.join(appPath, 'companionList.js'));
const switchEmu = require(path.join(appPath, 'switchEmu.js'));
const switchEmuLists = require(path.join(appPath, 'switchEmuLists.js'));
const switchPorts = require(path.join(appPath, 'switchPorts.js'));
const greenluma = require(path.join(appPath, 'greenluma.js'));
const userDir = require(path.join(appPath, 'userDir.js'));
const socialclub = require(path.join(appPath, 'socialclub.js'));
const ff7 = require(path.join(appPath, 'ff7.js'));
const xlln = require(path.join(appPath, 'xlln.js'));
const markerpatch = require(path.join(appPath, 'markerpatch.js'));
const madnesspatch = require(path.join(appPath, 'madnesspatch.js'));
const protoachievements = require(path.join(appPath, 'protoachievements.js'));
const meritline = require(path.join(appPath, 'meritline.js'));
const pcports = require(path.join(appPath, 'pcports.js'));
const recompPorts = require(path.join(appPath, 'recompPorts.js'));
const x360Recomp = require(path.join(appPath, 'x360Recomp.js'));
const ps4Recomp = require(path.join(appPath, 'ps4Recomp.js'));
const ps3Recomp = require(path.join(appPath, 'ps3Recomp.js'));
const ps5Recomp = require(path.join(appPath, 'ps5Recomp.js'));
const recompAchievements = require(path.join(appPath, 'recompAchievements.js'));
const libraryDirs = require(path.join(appPath, 'libraryDirs.js'));
const saveRoots = require(path.join(appPath, 'saveRoots.js'));
const downloadsGames = require(path.join(appPath, 'downloadsGames.js'));
const launcherDetect = require(path.join(appPath, 'launcherDetect.js'));
const blacklist = require(path.join(appPath, 'blacklist.js'));
const watchdog = require(path.join(appPath, 'watchdog.js'));
const rememberedGames = require(path.join(appPath, 'rememberedGames.js'));
// The Watchdog cache of this app's data folder: nothing ever pointed it there, so it read nothing.
const watchdogCache = () => {
  watchdog.setUserDataPath(_userDataPath || userDataDir());
  return watchdog;
};
const goldberg = require(path.join(appPath, 'goldberg.js'));
const appidOverride = require(path.join(appPath, 'appidOverride.js'));
const schemaLanguage = require(path.join(appPath, 'schemaLanguage.js'));
const uplayR2 = require(path.join(appPath, 'uplayR2.js'));
const uplayR2Live = require(path.join(appPath, 'uplayR2Live.js'));
const uplayR2Installer = require(path.join(appPath, 'uplayR2Installer.js'));
const uplayCatalogue = require(path.join(appPath, 'uplayCatalogue.js'));
const { steamCdnImages } = require('../util/steamCdn.js');
const { isLaunchBootstrapper, pickTrackedExe } = require('../util/launchBootstrappers.js');
const { consoleEmulatorFor, consoleEmulatorFamily } = require('../util/manualGameDetect.js');
const steamCategoryBorrow = require('../util/steamCategoryBorrow.js');
const { hostPaths, pathKey, withHostsMemo } = require('../util/winHosts.js');
const { appHosts } = require('../util/appHosts.js');

// A whole scan shares one crack-loader answer per folder and one Wine/Proton host list (#244).
const inScan = (fn) => crackLoaderDetect.withScanMemo(() => withHostsMemo(fn));
const { compatdataDirs } = require('../util/winePrefixes.js');
const portFinder = require(path.join(appPath, 'portFinder.js'));
const knownPorts = require(path.join(appPath, 'knownPorts.js'));
const longshotPort = require(path.join(appPath, 'longshotPort.js'));
const gameTitle = require(path.join(appPath, '..', 'util', 'gameTitle.js'));
const portLaunchers = require('../util/portLaunchers.js');
const { xdgAppDirs } = require('../util/xdgAppDirs.js');
const uplayAutoMap = require(path.join(appPath, 'uplayAutoMap.js'));
const gbeInstaller = require(path.join(appPath, 'gbeInstaller.js'));
const pe = require(path.join(appPath, '..', 'util', 'pe.js'));
const { elfArch, isElf } = require(path.join(appPath, '..', 'util', 'elf.js'));
const crackLoaderDetect = require(path.join(appPath, '..', 'util', 'crackLoaderDetect.js'));
const runeSeed = require(path.join(appPath, 'runeSeed.js'));
const unrealLayout = require(path.join(appPath, '..', 'util', 'unrealLayout.js'));
const unityLayout = require(path.join(appPath, '..', 'util', 'unityLayout.js'));
const emulatorFixEligibility = require(path.join(appPath, '..', 'util', 'emulatorFixEligibility.js'));
const emulatorSourceOverride = require(path.join(appPath, 'emulatorSourceOverride.js'));
const gameHealthRepair = require(path.join(appPath, '..', 'util', 'gameHealthRepair.js'));
const repairJournal = require(path.join(appPath, '..', 'util', 'repairJournal.js'));
const autoFixPlan = require(path.join(appPath, '..', 'util', 'autoFixPlan.js'));
const gbeBackup = require(path.join(appPath, '..', 'util', 'gbeBackup.js'));
const editionTitle = require(path.join(appPath, '..', 'util', 'editionTitle.js'));
const { computeFolderContentVersion } = require(path.join(appPath, '..', 'util', 'contentVersion.js'));
const steamless = require(path.join(appPath, 'steamless.js'));
const apiCheckBypass = require(path.join(appPath, 'apiCheckBypass.js'));
const crackFix = require(path.join(appPath, 'crackFix.js'));
const genEmuConfig = require(path.join(appPath, 'genEmuConfig.js'));
const gameIndex = require(path.join(appPath, 'gameIndex.js'));
const { userDataDir } = require(path.join(appPath, '..', 'util', 'userDataPath.js'));
const lastDiscovery = require(path.join(appPath, '..', 'util', 'lastDiscovery.js'));
const saveRedirects = require(path.join(appPath, '..', 'util', 'saveRedirects.js'));
const shortcutSaveIds = require(path.join(appPath, '..', 'util', 'shortcutSaveIds.js'));
const runtimeAppid = require(path.join(appPath, '..', 'util', 'runtimeAppid.js'));
const { resolveAchievementDataPath, achievementDataPaths } = require(path.join(appPath, '..', 'util', 'achievementDataPath.js'));
const scanFingerprint = require(path.join(appPath, '..', 'util', 'scanFingerprint.js'));
const exeDetect = require(path.join(appPath, 'exeDetect.js'));
const installState = require(path.join(appPath, 'installState.js'));
const { resolveProgressSchema, fetchCommunityProgressSchema, fetchEpicProgressSchema, fetchCommunityStats } = require(path.join(appPath, 'statProgress.js'));

// The Steam client's appcache/stats folder, looked up once per run; null without a client.
let _steamStatsDir;
function steamStatsDir() {
  if (_steamStatsDir === undefined) {
    _steamStatsDir = steam
      .getSteamPath()
      .then((steamPath) => (steamPath ? path.join(steamPath, 'appcache', 'stats') : null))
      .catch(() => null);
  }
  return _steamStatsDir;
}
const scanScope = require(path.join(appPath, 'scanScope.js'));
const manualGames = require(path.join(appPath, 'manualGames.js'));
const sgdbAssetCache = require('../util/sgdbAssetCache.js');
const { fillArt } = require('../util/artFallback.js');
const libraryReuse = require('../util/libraryReuse.js');
const xboxLiveIcons = require('../util/xboxLiveIcons.js');
const gameNameCache = require(path.join(appPath, '..', 'util', 'gameNameCache.js'));
const readAhead = require('../util/readAhead.js');
const perfTrace = require(path.join(appPath, '..', 'util', 'perfTrace.js'));
const dirCache = require(path.join(appPath, '..', 'util', 'dirCache.js'));
// The recompilation walk shares the scan's directory memo, so its folders count in the reuse fingerprint.
x360Recomp.setDirectoryReader((dir) => dirCache.readdir(dir));
const exeCandidateCache = require(path.join(appPath, '..', 'util', 'exeCandidateCache.js'));
const dirFingerprint = require(path.join(appPath, '..', 'util', 'dirFingerprint.js'));
let debug;
let _userDataPath = null; // cache root for automatic emulator setup and downloaded tools

module.exports.initDebug = ({ isDev, userDataPath }) => {
  if (debug) {
    return;
  }
  _userDataPath = userDataPath;
  // On in installed builds too: discovery marks its ~30 phases, one summary line per scan.
  perfTrace.enable(true);
  exeCandidateCache.setUserDataPath(userDataPath);
  uplayR2.setUserDataPath(userDataPath);
  appidOverride.setUserDataPath(userDataPath);
  schemaLanguage.setUserDataPath(userDataPath);
  uplayCatalogue.initDebug({ isDev, userDataPath });
  uplayAutoMap.initDebug({ isDev, userDataPath });
  userDir.setUserDataPath(userDataPath);
  libraryDirs.setUserDataPath(userDataPath);
  manualGames.setUserDataPath(userDataPath);
  gog.initDebug({ isDev, userDataPath });
  gogOfficial.initDebug({ isDev, userDataPath });
  gogAccount.setUserDataPath(userDataPath);
  ubisoftOfficial.initDebug({ isDev, userDataPath });
  rockstarOfficial.initDebug({ isDev, userDataPath });
  runeUplayGame.initDebug({ isDev, userDataPath });
  require(path.join(appPath, 'steamOfficial.js')).initDebug({ isDev, userDataPath });
  require(path.join(appPath, 'steamAppInfo.js')).initDebug({
    logger: new (require('../util/logger'))({
      console: isDev || false,
      file: path.join(userDataPath, 'logs/parser.log'),
    }),
  });
  epic.initDebug({ isDev, userDataPath });
  epicOfficial.initDebug({ isDev, userDataPath });
  ea.initDebug({ isDev, userDataPath });
  steam.initDebug({ isDev, userDataPath });
  exophase.initDebug({ isDev, userDataPath });
  uplay.initDebug({ isDev, userDataPath });
  socialclub.initDebug({ isDev, userDataPath });
  ff7.initDebug({ isDev, userDataPath });
  // These walk the same folders as discovery, each with its own readdir: give them the scan's memo.
  // Untracked, so a game writing into its own folder does not invalidate the stored library.
  const listDirectory = (dir) => dirCache.readdir(dir, { track: false });
  require(path.join(appPath, '../util/fsProbe.js')).setKnownMissing(dirCache.knownMissing);
  xlln.initDebug({ isDev, userDataPath, listDirectory });
  kytyps5.initDebug({ isDev, userDataPath });
  markerpatch.initDebug({ isDev, userDataPath, listDirectory });
  madnesspatch.initDebug({ isDev, userDataPath, listDirectory });
  protoachievements.initDebug({ isDev, userDataPath, listDirectory });
  meritline.initDebug({ isDev, userDataPath });
  pcports.initDebug({ isDev, userDataPath, listDirectory });
  recompPorts.initDebug({ isDev, userDataPath, listDirectory });
  x360Recomp.initDebug({ isDev, userDataPath });
  ps4Recomp.initDebug({ isDev, userDataPath, listDirectory });
  ps3Recomp.initDebug({ isDev, userDataPath, listDirectory });
  ps5Recomp.initDebug({ isDev, userDataPath, listDirectory });
  recompAchievements.initDebug({ isDev, userDataPath });
  blacklist.initDebug({ isDev, userDataPath });
  debug = new (require('../util/logger'))({
    console: isDev || false,
    file: path.join(userDataPath, 'logs/parser.log'),
  });
  xboxLiveIcons.setLogger((message) => debug.log(message));
};

// One raw save entry reduced to { Achieved, CurProgress, MaxProgress?, UnlockTime }, by the rule the
// Watchdog shares (parser/emuSave.js).
const { normalizeSaveEntry } = require(path.join(appPath, 'emuSave.js'));
// What a save says about each achievement, read exactly as the Watchdog reads it.
const { saveState, entryState, addSaveStats } = require(path.join(appPath, 'saveState.js'));
const { hasStatFiles, needsProgressMapping } = require(path.join(appPath, 'gbeStatFiles.js'));
const { MILLISECOND_THRESHOLD } = require('../util/unlockTime.js');
// A millisecond stamp past this is the year 2286 too: what is left is not a time in any unit we read.
const UNREADABLE_TIME = MILLISECOND_THRESHOLD * 1000;

// Steam shows an archived achievement only to players who earned it; it no longer counts for others.
function withoutUnearnedArchived(achievement) {
  const list = achievement.list.filter((ach) => !ach.archived || ach.Achieved == 1);
  if (list.length === achievement.list.length) return achievement;
  const total = Math.max(0, (Number(achievement.total) || 0) - (achievement.list.length - list.length));
  return { ...achievement, list, total };
}

/*
  One entry of the first save a game is read from, onto its schema achievement. The same save can name
  it twice in two cases (RUNE: "Lumiere" beside LUMIERE): a locked twin, before or after, never takes
  the unlock back. `earned` holds the achievements this save already unlocked.
*/
function applyOwnSourceEntry(achievement, parsed, earned) {
  if (!parsed.Achieved && earned.has(achievement)) return;
  Object.assign(achievement, parsed);
  if (parsed.Achieved) earned.add(achievement);
}

/*
  An achievement Steam no longer lists (parser/steam.js marks it removed) leaves the list and every
  count, earned or not; it travels apart in `removed`, which the page shows greyed below the others.
*/
function withoutRemoved(achievement) {
  const removed = achievement.list.filter((ach) => ach && ach.removed);
  if (removed.length === 0) return achievement;
  const list = achievement.list.filter((ach) => !(ach && ach.removed));
  const total = Math.max(0, (Number(achievement.total) || 0) - removed.length);
  return { ...achievement, list, removed, total };
}

function normalizeGameName(name, appid) {
  if (typeof name === 'string') return name;
  if (name && typeof name === 'object') {
    if (typeof name.name === 'string' && name.name.trim()) return name.name;
    if (typeof name.english === 'string' && name.english.trim()) return name.english;
    const firstString = Object.values(name).find((v) => typeof v === 'string' && v.trim());
    if (firstString) return firstString;
  }
  if (typeof name === 'number') return String(name);
  return String(appid);
}

/*
  The game an exe under a hub appid really is (util/editionTitle.js): its title and store art, once
  Steam confirms a DLC page of that exact name. The appid, and with it the achievements and every
  cache, stays the hub's.
*/
async function adoptHubEdition(game, appid, lang) {
  const exe = appid.data && appid.data.exe;
  if (!exe || typeof game.name !== 'string') return;
  const candidate = editionTitle.editionCandidate(game.name, pe.readExeProductName(exe));
  if (!candidate) return;
  try {
    const sid = String((await steam.findAppidByName(candidate)) || '');
    if (!sid || sid === String(appid.appid)) return;
    const page = await steam.getStorePageInfo(sid, lang);
    if (!page || page.productType !== 'dlc' || editionTitle.normalize(page.name) !== editionTitle.normalize(candidate)) return;
    game.name = page.name;
    game.editionAppid = sid;
    game.img = { ...game.img, header: page.header || game.img.header, portrait: page.portrait || game.img.portrait, background: page.background || game.img.background };
    debug.log(`[${appid.appid}] ${path.basename(exe)} is ${page.name} (Steam ${sid}), shown under its own title and art`);
  } catch (err) {
    debug.log(`[${appid.appid}] edition lookup failed: ${err.message || err}`);
  }
}

// Everything the machine already knows about this appid's title, without touching the network. The
// bare appid is a legitimate LAST resort, ordered most authoritative first.
function resolveLocalGameName(appid) {
  const id = String((appid && appid.appid) || '').trim();
  const record = (appid && appid.data) || {};

  // cfg/gameIndex.json survives cache clearing and is shared with the Watchdog/menu paths; prefer its last resolved title while the disposable metadata caches rebuild.
  if (id) {
    const indexed = gameIndex.getName(id);
    if (indexed) return indexed;
  }

  // A name the discovery record itself carried (launcher manifests, manual entries, GBE configs).
  const declared = String((appid && appid.name) || '').trim();
  if (declared && declared !== id) return declared;

  // A recompiled Xbox 360 port knows its game by name even when no list could be read yet; without
  // this the provisional card took the install's last folder ("runtime" for Forza Horizon ReImagined,
  // #242). Only there: a PS4 port's `port` is an internal key ("tsv", "native", "bloodborne").
  const ported = id.startsWith('x360-') ? String(record.port || '').trim() : '';
  if (ported && ported !== id) return ported;

  if (id) {
    // Written for every game the app has ever listed, so it survives a failed lookup.
    try {
      const cached = gameNameCache.lookupSchemaCacheName(_userDataPath || userDataDir(), id);
      if (cached && cached !== id) return cached;
    } catch {
      /* cache unreadable - keep going */
    }
    // Offline appid -> name dump (cfg/steamdb.json, else the appList copy).
    try {
      const dumped = gameNameCache.lookupSteamDbName(id);
      if (dumped && dumped !== id) return dumped;
    } catch {
      /* dump missing - keep going */
    }
  }

  // Last local resort: the folder the game actually lives in - never the save folder, which is named after the appid and would just hand the appid back.
  const dir = String(record.gameDir || '').trim();
  if (dir) {
    const base = path.basename(dir);
    if (base && base !== id && !/^[0-9]+$/.test(base)) return base;
  }
  return '';
}

// The watchdog cannot derive artwork from synthetic/manual appids: persist the already-resolved scan
// assets alongside the legacy Steam icon hash so playtime cards use the same cached cascade as the library. Empty fields are ignored by gameIndex.upsert, preserving a previously good asset.
function gameIndexArtwork(game) {
  const img = (game && game.img) || {};
  const iconSource = img.icon || img.logo || '';
  let icon = '';
  if (iconSource) {
    const clean = String(iconSource).split(/[?#]/)[0].replace(/\\/g, '/');
    icon = path.basename(clean, path.extname(clean));
  }
  return {
    icon,
    iconUrl: iconSource,
    headerUrl: img.background || img.header || img.landscape || '',
    portraitUrl: img.portrait || img.header || img.landscape || '',
  };
}

function cloneDiscoveryRecord(record) {
  if (!record || record.appid == null) return null;
  const copy = { ...record };
  if (record.data && typeof record.data === 'object') copy.data = { ...record.data };
  delete copy._sources;
  return copy;
}

/*
  A discovery list another scan can be handed again. The merge and the per-game load write into the
  records they are given, so a scan served from the cached list must work on copies: otherwise the
  previous scan's merge decides the next one's (#111).
*/
function copyDiscoveryRecord(record) {
  if (!record || typeof record !== 'object') return record;
  const copy = { ...record };
  if (record.data && typeof record.data === 'object') copy.data = { ...record.data };
  if (Array.isArray(record._sources)) copy._sources = record._sources.map(copyDiscoveryRecord);
  return copy;
}

function copyDiscoveryList(list) {
  return Array.isArray(list) ? list.map(copyDiscoveryRecord) : list;
}

function sourceKey(record) {
  const data = (record && record.data) || {};
  return [
    String(record && record.appid),
    String(record && record.source),
    String(data.type || ''),
    String(data.path || ''),
    String(data.root || ''),
    String(data.gameDir || ''),
    String(data.steamSettings || ''),
  ].join('\n');
}

function mergeDiscoveryData(target, incoming) {
  if (!incoming || typeof incoming !== 'object') return target || incoming;
  const data = target && typeof target === 'object' ? target : {};
  for (const [key, value] of Object.entries(incoming)) {
    if (value == null || value === '') continue;
    if (key === 'needsSchema' || key === 'trustedInstalled' || key === 'hasSteamApiDll' || key === 'uplayR2') {
      data[key] = !!data[key] || !!value;
    } else if (data[key] == null || data[key] === '') {
      data[key] = value;
    }
  }
  return data;
}

function mergeDiscoveryRecord(target, incoming) {
  if (!target || !incoming) return target || incoming;

  if (!Array.isArray(target._sources)) target._sources = [cloneDiscoveryRecord(target)];
  const seen = new Set(target._sources.map(sourceKey));
  const incomingSources = Array.isArray(incoming._sources) && incoming._sources.length > 0 ? incoming._sources : [incoming];
  for (const rawSource of incomingSources) {
    const source = cloneDiscoveryRecord(rawSource);
    if (!source) continue;
    const key = sourceKey(source);
    if (!seen.has(key)) {
      target._sources.push(source);
      seen.add(key);
    }
  }

  if (!target.name && incoming.name) target.name = incoming.name;
  if (!target.source && incoming.source) target.source = incoming.source;
  if (!target.steamappid && incoming.steamappid) target.steamappid = incoming.steamappid;
  target.data = mergeDiscoveryData(target.data || {}, incoming.data || {});
  return target;
}

/*
  OnlineFix's Friend's Pass sends unlocks through real Steam, yet the game recreates an empty
  OnlineFix\<appid> folder on every launch. That folder says nothing, so the installed Steam copy
  keeps the card's identity (source, ownership, the Steam reader) instead of flipping to it.
*/
function isEmptySaveFolderRecord(record) {
  const data = record && record.data;
  if (!data || data.type !== 'file' || typeof data.path !== 'string' || !data.path) return false;
  try {
    return !fs.readdirSync(data.path, { withFileTypes: true }).some((entry) => entry.isFile());
  } catch {
    return false;
  }
}

function isInstalledSteamRecord(record) {
  const data = record && record.data;
  return !!data && data.type === 'steamAPI' && data.installed !== false;
}

// Reads Steam stats records, scanning Steam's install manifests once for all of them.
function steamStatsReader() {
  let installs = null;
  const readInstalls = () => (installs = installs || steam.scanLocalInstalls());
  return (appid) => steam.steamStatsRecord(appid, { readInstalls });
}

/*
  The same Friend's Pass on a game Steam never installed here (Split Fiction): no Steam record is
  listed, so the empty OnlineFix folder was all the card read and the unlocks only showed while
  Steam rewrote its stats file. The Steam client's own stats for that appid are the save then.
*/
async function addSteamStatsForEmptyOnlineFix(data, { statsRecord = steamStatsReader() } = {}) {
  const withSteam = new Set(data.filter((record) => record?.data?.type === 'steamAPI').map((record) => String(record.appid)));
  const wanted = new Set();
  for (const record of data) {
    const appid = String(record?.appid ?? '');
    if (!appid || withSteam.has(appid) || String(record.source || '').toLowerCase() !== 'onlinefix') continue;
    if (isEmptySaveFolderRecord(record)) wanted.add(appid);
  }
  const added = [];
  for (const appid of wanted) {
    try {
      const record = await statsRecord(appid);
      if (!record) continue;
      added.push(record);
      debug.log(`[onlinefix] ${appid} has an empty OnlineFix folder; reading the Steam client's stats for it`);
    } catch (err) {
      debug.log(`[onlinefix] ${appid}: could not read the Steam client's stats => ${err}`);
    }
  }
  return added.length > 0 ? data.concat(added) : data;
}

/*
  A game LuaTools or SteamTools added to the Steam client is not one the account owns, so the
  official-games setting does not cover it: with that setting off it had no record at all, and Steam's
  own stats file, the only place its unlocks are kept, was never read.
*/
async function addSteamStatsForLuaGames(data, { luaAppids = () => steam.luaAddedAppids(), statsRecord = steamStatsReader() } = {}) {
  let appids = [];
  try {
    appids = await luaAppids();
  } catch (err) {
    debug.log(`[steam] could not list the games added through LuaTools => ${err}`);
  }
  const withSteam = new Set(data.filter((record) => record?.data?.type === 'steamAPI').map((record) => String(record.appid)));
  const wanted = appids.map(String).filter((appid) => !withSteam.has(appid));
  const added = [];
  for (const appid of wanted) {
    try {
      const record = await statsRecord(appid);
      if (!record) continue;
      added.push(record);
      debug.log(`[steam] ${appid} was added to Steam through a lua script; reading the Steam client's stats for it`);
    } catch (err) {
      debug.log(`[steam] ${appid}: could not read the Steam client's stats => ${err}`);
    }
  }
  return added.length > 0 ? data.concat(added) : data;
}

/*
  A scene crack's save beside a GBE Fork save of the same game: the crack was replaced by the emulator
  (its unlocks were carried into that save), so GBE is what the card is now. Both saves are still read.
*/
const SCENE_SAVE_SOURCES = new Set(['rune', 'codex']);
// The save-folder scan labels a GBE save Goldberg, the install scan GBE Fork.
const GBE_SAVE_SOURCES = new Set(['Goldberg', 'GBE Fork']);
function gbeSaveSupersedes(gbeRecord, sceneRecord) {
  const isFile = (record) => record?.data?.type === 'file' && typeof record.data.path === 'string';
  if (!isFile(gbeRecord) || !isFile(sceneRecord)) return false;
  if (!GBE_SAVE_SOURCES.has(gbeRecord.source) || !SCENE_SAVE_SOURCES.has(String(sceneRecord.source || '').toLowerCase())) return false;
  return fs.existsSync(path.join(gbeRecord.data.path, 'achievements.json'));
}

// Which GOG record of one product id is the richer: Galaxy's databases, the account, a UniverseLAN save.
const GOG_RECORD_RANK = { gogOfficial: 3, gogAccount: 2, gogUniverseLan: 1 };
const gogRank = (record) => GOG_RECORD_RANK[record?.data?.type] || 0;

function consolidateDiscoveryList(list) {
  const byAppid = new Map();
  const order = [];
  for (const raw of list || []) {
    const record = cloneDiscoveryRecord(raw);
    if (!record || record.appid == null) continue;
    const key = String(record.appid);
    if (!byAppid.has(key)) {
      record._sources = [cloneDiscoveryRecord(record)];
      byAppid.set(key, record);
      order.push(key);
      continue;
    }
    // GOG UniverseLAN's local save is a fallback for a cracked install with no real Galaxy client, and
    // the account's listing knows less than Galaxy's own databases: the richer GOG record always ends
    // up as the merge target, regardless of which scan happened to reach this appid first.
    const existing = byAppid.get(key);
    const preferIncoming =
      (gogRank(existing) > 0 && gogRank(record) > gogRank(existing)) ||
      (isEmptySaveFolderRecord(existing) && isInstalledSteamRecord(record)) ||
      gbeSaveSupersedes(record, existing);
    byAppid.set(key, preferIncoming ? mergeDiscoveryRecord(record, existing) : mergeDiscoveryRecord(existing, record));
  }
  const result = order.map((key) => byAppid.get(key)).filter(Boolean);
  const before = (list || []).length;
  if (debug && before !== result.length) debug.log(`[discover] consolidated ${before} source entr${before === 1 ? 'y' : 'ies'} into ${result.length} game(s)`);
  return result;
}

// Whether SOURCE_READERS says `kind` of a record type (its flags are described there).
const recordIs = (type, kind) => Object.hasOwn(SOURCE_READERS, type) && SOURCE_READERS[type][kind] === true;

// One of a record type's functions in SOURCE_READERS, asked about `record`; `fallback` when it has none.
function askReader(record, method, fallback) {
  const type = record && record.data && record.data.type;
  const reader = Object.hasOwn(SOURCE_READERS, type) ? SOURCE_READERS[type] : null;
  return reader && reader[method] ? reader[method](record) : fallback;
}

// A port or console install its own reader names: never the bare entry a scan made of its folder.
const claimsFolder = (record) => askReader(record, 'claimedDirs', null) !== null;

/*
  Adds to a merged card what only its store account lists, before any unlock is read: the unlocks
  then find those rows by title like the others. A legit Steam card keeps Steam's own list, or a game
  finished there would stop being complete.
*/
async function addAccountAchievements(game, dataType, records, lang) {
  if (dataType === 'steamAPI') return;
  const { missingAchievements } = require('../util/crossSchemaUnlocks.js');
  for (const record of records) {
    const type = record && record.data && record.data.type;
    const accountList = Object.hasOwn(SOURCE_READERS, type) ? SOURCE_READERS[type].accountList : null;
    if (type === dataType || !accountList) continue;
    try {
      const account = await accountList.read(record, lang);
      const missing = missingAchievements((account && account.achievement && account.achievement.list) || [], game.achievement.list, accountList.prefix);
      if (missing.length === 0) continue;
      const list = [...game.achievement.list, ...missing];
      game.achievement = { ...game.achievement, list, total: list.length };
      debug.log(`[${record.appid}] ${missing.length} achievement(s) only ${record.source} lists added to ${game.name}`);
    } catch (err) {
      debug.log(`[${record.appid}] ${record.source} list not compared with ${game.name}: ${err.message || err}`);
    }
  }
}

// How a discovery record is named in the log. One appid can carry several, and "the Uplay R2 record"
// says which one a message is about where the appid cannot.
function describeRecord(record) {
  const source = String(record?.source || '').trim();
  const type = String(record?.data?.type || '').trim();
  if (source && type) return `${source} (${type})`;
  return source || type || 'unnamed';
}

/*
  Which of two records for one game is the one to keep. Both are merged either way, so nothing is
  lost - this only decides which identity the tile carries, and therefore what the Play button
  launches and what Game Health repairs:

    4  a store copy the scan found installed here, folder and executable and all. Nothing describes
       a game better than the copy sitting on the disk.
    3  a save folder found on this PC. `gameDir` and `exe` are resolved after this runs, so an
       installed crack and a bare save folder look alike here - reading those fields to tell them
       apart is what silently handed four installed games to their Xbox listing. Either way the
       game is on this PC, which is more than a listing can say.
    2  the Steam account's own listing. Between two listings Steam is the one to keep.
    1  any other store listing.
    0  a listing that says outright the game is not installed here.
*/
function recordPrecedence(record) {
  const data = (record && record.data) || {};
  // A Watchdog cache import with nothing on disk behind it is dropped, or kept for its remembered
  // unlocks only, so a store listing folded into it could vanish with it (#111). It yields to anything.
  if (data.type === 'cached' && !data.gameDir && !data.path && !data.root) return -1;
  if (!recordIs(data.type, 'official')) return 3;
  if (data.gameDir || data.exe) return 4;
  if (data.installed === false) return 0;
  return data.type === 'steamAPI' ? 2 : 1;
}

/*
  The Steam target that is the same game as `title`, or null. Folding one game into another hides it
  for good, so a search hit is not enough here: the two titles must name the same game word for word
  and number for number (fuzzyAppid.sameTitleAppid). "Control Ultimate Edition" joins Control, while
  "Assassin's Creed III" stays apart from its Remastered release and Yakuza 0 from Yakuza 3 Remastered.
*/
function sameGameTarget(title, steamTargets) {
  return require('../util/fuzzyAppid.js').sameTitleAppid(title, steamTargets);
}

/*
  PlayStation lists of one game on two consoles, each mapped to the list whose card it joins. Worked
  out over every saved list, hidden ones included: hiding a card must not bring back the game's
  list from the other console as a card of its own.
*/
function samePsnGameLists(records) {
  if (!records.some((g) => g && g.data && g.data.type === 'psnLibrary')) return new Map();
  try {
    const psnLibrary = require(path.join(appPath, 'psnLibrary.js'));
    psnLibrary.setUserDataPath(_userDataPath || userDataDir());
    return psnLibrary.sameGameLists(psnLibrary.listCachedTitles());
  } catch (err) {
    if (debug) debug.warn(`[merge] PlayStation lists left apart => ${err}`);
    return new Map();
  }
}

// A save folder with no install behind it, and no account's unlocks merged into it.
function isLoneSave({ data, _sources }) {
  if (!data || data.type !== 'file' || data.gameDir || data.exe) return false;
  return !(_sources || []).some((source) => source.data && (source.data.type === 'ea' || recordIs(source.data.type, 'official')));
}

// `cachedNames` holds what gameNameCache.lookupSchemaCacheNames read for the whole list at once.
function mergeCrossSourceDuplicates(input, cachedNames = new Map()) {
  // The caller's records may be a cached discovery list the next scan is handed again.
  const appidList = copyDiscoveryList(input || []);
  const byAppid = new Map(appidList.map((g) => [String(g.appid), g]));
  const drop = new Set();
  // What matches the dropped card later in the list joins its holder instead of vanishing with it.
  const foldInto = (dropped, holder) => {
    drop.add(String(dropped.appid));
    byAppid.set(String(dropped.appid), holder);
  };
  // Looks in every cached language, not just english - the app writes only the user's own, so an
  // english-only lookup found nothing on a non-English profile and the dedupe below never ran.
  const cachedSteamName = (appid) => cachedNames.get(String(appid)) ?? gameNameCache.lookupSchemaCacheName(userDataDir(), appid);
  // Use named numeric appids as Steam targets; fill missing names from local caches. An account
  // library's own ids are numeric too (an Xbox titleId is all digits), and an entry that matched
  // itself by name would make the merge below depend on the order the list arrived in.
  const namedTargets = appidList
    .filter((g) => /^\d+$/.test(String(g.appid)) && !(g.data && (recordIs(g.data.type, 'accountLibrary') || recordIs(g.data.type, 'nativeNumericId'))))
    .map((g) => ({
      appid: g.appid,
      name: g.name || cachedSteamName(String(g.appid)) || gameNameCache.lookupSteamDbName(String(g.appid)) || '',
    }))
    .filter((t) => t.name);
  const steamTargets = require('../util/fuzzyAppid.js').titleIndex(namedTargets);
  const psnJoins = samePsnGameLists(appidList);
  const merged = [];
  for (const g of appidList) {
    if (drop.has(String(g.appid))) continue;
    const psnHolderId = psnJoins.get(String(g.appid));
    if (psnHolderId) {
      const psnHolder = byAppid.get(psnHolderId);
      if (psnHolder) mergeDiscoveryRecord(psnHolder, g);
      if (debug) debug.log(`[merge] ${g.appid} ${psnHolder ? 'merged into' : 'hidden with'} ${psnHolderId} (same game on another console)`);
      continue;
    }
    const isUbisoft = g && g.data && (g.data.type === 'ubisoftOfficial' || g.data.type === 'uplay') && g.data.uplayId;
    if (isUbisoft) {
      try {
        const mapping = uplayR2.resolveSteamMapping({ appid: `UPLAY${g.data.uplayId}` });
        const target = mapping && byAppid.get(String(mapping.steam_appid));
        if (target && target !== g) {
          mergeDiscoveryRecord(target, g);
          if (debug) debug.log(`[merge] ${g.appid} (${g.source}) merged into Steam ${mapping.steam_appid}`);
          continue;
        }
      } catch {
        /* no mapping - keep both entries */
      }
    }
    /*
      An account library keys its games by an id of its own - an Xbox titleId, an Epic namespace -
      that lines up with no Steam appid, so the same game came out as two tiles: the copy installed
      here at 0%, and the account entry holding the unlocks. Match them by name and fold the account
      entry into the local one, which is the record worth keeping: it can be launched, timed and
      repaired, and it gains the unlocks the account knows about. The install folder and the
      executable are resolved after this runs, so a local record is never judged on having them yet.
    */
    if (g && g.data && recordIs(g.data.type, 'accountLibrary') && g.data.title) {
      try {
        const hit = sameGameTarget(String(g.data.title), steamTargets);
        const target = hit && byAppid.get(String(hit));
        if (target && target !== g) {
          if (recordPrecedence(target) >= recordPrecedence(g)) {
            mergeDiscoveryRecord(target, g);
            if (debug) debug.log(`[merge] ${g.appid} (${g.source}) merged into ${target.appid} (${g.data.title})`);
            continue;
          }
          // Nothing stands behind that record - a bare save folder - so the store listing is the
          // better identity to keep. It still takes the other one's unlocks with it.
          mergeDiscoveryRecord(g, target);
          foldInto(target, g);
          if (debug) debug.log(`[merge] ${target.appid} merged into ${g.appid} (${g.source}, ${g.data.title})`);
        }
      } catch {
        /* no confident match - keep both entries */
      }
    }
    /*
      An EA app game is listed under EA's own id. When it is also a Steam game (bought there, or a
      save of the Steam release), it joins that tile: by the appmanifest owning its folder, else by
      the exact title. Always EA into Steam, so the result does not depend on the order.
    */
    if (g && g.data && g.data.type === 'ea') {
      try {
        const owned = g.steamappid && byAppid.get(String(g.steamappid));
        const hit = owned ? null : g.name && sameGameTarget(String(g.name), steamTargets);
        const target = owned || (hit && byAppid.get(String(hit)));
        if (target && target !== g) {
          mergeDiscoveryRecord(target, g);
          if (debug) debug.log(`[merge] ${g.appid} (${g.source}) merged into Steam ${target.appid} (${g.name})`);
          continue;
        }
      } catch {
        /* no confident match - keep both entries */
      }
    }
    // A Steam emulator set up in the folder before the GOG fix is the same copy: one card, with what
    // it had unlocked. Told by the folder, and only while the fix is in place.
    if (g && g.data && g.data.type === 'gogUniverseLan' && g.data.inPlace) {
      for (const target of byAppid.values()) {
        if (target === g || drop.has(String(target.appid)) || target.data?.type !== 'file' || !target.data.gameDir || !isPathWithin(target.data.gameDir, g.data.gameDir)) continue;
        mergeDiscoveryRecord(g, target);
        foldInto(target, g);
        if (debug) debug.log(`[merge] ${target.appid} (${target.source}) merged into the GOG copy ${g.appid} fixed in the same folder`);
      }
    }
    merged.push(g);
  }
  // Drop a save-only Steam phantom when a matching GOG install exists (native Galaxy data or a
  // UniverseLAN-repaired install). After the walk: a save another account's game joined is no phantom.
  for (const g of merged) {
    if (!(g && g.data && (g.data.type === 'gogOfficial' || g.data.type === 'gogUniverseLan') && g.data.title)) continue;
    try {
      const hit = sameGameTarget(String(g.data.title), steamTargets);
      const target = hit && byAppid.get(String(hit));
      if (target && target !== g && isLoneSave(target)) {
        drop.add(String(target.appid));
        if (debug) debug.log(`[merge] ${g.appid} (${g.source}) deduped phantom Steam ${target.appid} (${g.data.title})`);
      }
    } catch {
      /* no confident match - keep both entries */
    }
  }
  // `drop` is filled while walking the list, so the skip at the top only catches entries not visited
  // yet; filtering only at the end (not inline) keeps the result independent of arrival order.
  return drop.size > 0 ? merged.filter((g) => !drop.has(String(g.appid))) : merged;
}

function buildDiscoveryLookup(list) {
  const firstByAppid = new Map();
  const recordsByAppid = new Map();
  for (const record of Array.isArray(list) ? list : []) {
    if (!record) continue;
    const key = String(record.appid);
    if (!firstByAppid.has(key)) firstByAppid.set(key, record);
    let records = recordsByAppid.get(key);
    if (!records) {
      records = [];
      recordsByAppid.set(key, records);
    }
    records.push(record);
  }
  return { firstByAppid, recordsByAppid };
}

function getDiscoverySources(record, cachedList, lookup) {
  if (record && Array.isArray(record._sources) && record._sources.length > 0) return record._sources.map(cloneDiscoveryRecord).filter(Boolean);
  if (record && !record.data && cachedList) {
    const matches = lookup ? lookup.recordsByAppid.get(String(record.appid)) || [] : cachedList.filter((a) => String(a.appid) === String(record.appid));
    if (matches.length > 0) {
      return matches.flatMap((match) => (Array.isArray(match._sources) ? match._sources : [match])).map(cloneDiscoveryRecord).filter(Boolean);
    }
  }
  return [cloneDiscoveryRecord(record)].filter(Boolean);
}

// An emulator save or registry key holding an earned achievement is the user's emulator data, not a leftover (#211).
async function holdsEarnedAchievement(record) {
  const data = record && record.data;
  if (!data || !['file', 'reg'].includes(data.type) || typeof data.path !== 'string' || !data.path) return false;
  try {
    const entries = data.type === 'reg' ? await greenluma.getAchievements(data.root, data.path, data.host) : await steam.getAchievementsFromFile(data.path);
    return saveState(entries, { source: record.source }).some((item) => item.state.Achieved);
  } catch {
    return false;
  }
}

// The games a connected Steam account owns, from its saved list: the only local proof that one is bought.
function ownedOnSteamAccount() {
  try {
    const { owned } = JSON.parse(fs.readFileSync(path.join(_userDataPath || userDataDir(), 'steam_cache', 'library.json'), 'utf8'));
    return new Set(owned.map(String));
  } catch {
    return new Set();
  }
}

/*
  Drop records that describe a game Steam has installed, unless official Steam games are shown. An
  emulator save folder under %APPDATA% is its own source, so skipping just the install folder isn't
  enough. Left alone: a cracked copy, a Steam install cracked in place, a save with an unlock in it, and
  a game GreenLuma is set to track (its skip flag at 0) that the account does not own.
*/
async function dropSteamOwnedRecords(data, showLegitSteam) {
  if (showLegitSteam) return data;
  let installs;
  try {
    installs = await steam.scanLocalInstalls();
  } catch (err) {
    debug.log(`[steam] could not read local installs, keeping every record => ${err}`);
    return data;
  }
  if (!installs || installs.size === 0) return data;

  const dropped = new Map();
  const isSteamCopy = (record) => {
    const owned = installs.get(String(record && record.appid));
    if (!owned || !owned.gameDir || !fs.existsSync(owned.gameDir)) return false;
    const gameDir = (record.data && record.data.gameDir) || null;
    if (gameDir && !isPathWithin(gameDir, owned.gameDir)) return false; // a cracked copy of its own
    return !gameDir || launcherDetect.isOfficialLauncherInstall(gameDir); // else cracked in place
  };
  const bought = ownedOnSteamAccount();
  const kept = [];
  const keptForSave = new Set();
  for (const record of data) {
    if (!isSteamCopy(record)) kept.push(record);
    else if ((record.data && record.data.tracked && !bought.has(String(record.appid))) || (await holdsEarnedAchievement(record))) {
      kept.push(record);
      keptForSave.add(String(record.appid));
    } else {
      const owned = installs.get(String(record.appid));
      dropped.set(String(record.appid), owned.name || owned.gameDir);
    }
  }
  if (keptForSave.size > 0) debug.log(`[steam] installed by Steam but kept for their emulator's own record: ${[...keptForSave].join(', ')}`);
  for (const [appid, name] of dropped) {
    debug.log(`[steam] "${name}" (${appid}) is installed by Steam - hidden because official Steam games are disabled`);
  }
  return kept;
}

function isPathWithin(candidate, parent) {
  const relative = path.relative(path.resolve(parent), path.resolve(candidate));
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

// The port record an executable the player picked belongs to: that entry is the port, read by its reader.
function portRecordOwning(data, exe) {
  if (typeof exe !== 'string' || !path.isAbsolute(exe)) return null;
  return data.find((record) => {
    const root = askReader(record, 'portRoot', '');
    return root && isPathWithin(exe, root);
  }) || null;
}

// One Steam lookup per manual title per session. Discovery and the card's own schema both need the
// answer, and without this the same title was searched twice on every scan - a network round trip
// each time whenever the bulk app list is unreachable.
const _manualAppidByTitle = new Map();

async function manualSteamAppid(title) {
  const key = String(title || '').trim().toLowerCase();
  if (!key) return '';
  if (_manualAppidByTitle.has(key)) return _manualAppidByTitle.get(key);
  let resolved = '';
  try {
    resolved = String((await steam.findAppidByName(title)) || '');
  } catch (err) {
    if (debug) debug.log(`[manual-games] name lookup failed for "${title}": ${err.message || err}`);
    return '';
  }
  _manualAppidByTitle.set(key, resolved);
  return resolved;
}

/*
  A manual entry carries no achievement data of its own: the user typed a title, an executable and,
  optionally, a Steam AppID. That AppID is the only thing tying it to the rest of discovery, and
  without this the emulator save folders found under it stayed on their own record - so the library
  showed two cards for one game and the manual one was stuck at 0% forever, however much was played.

  Only a Steam emulator's saves are taken over: its folders (the 'file' type, read by the card's own
  reader) and GreenLuma's registry keys ('reg', read by theirs). A store's own listing (legit Steam,
  a GOG or Epic account library) says what you own rather than what is installed here, and a Uplay
  record answers to a reader of its own - none of them would survive being read as this card.
  SOURCE_READERS says which ones with `manualAdopts`.
*/
function adoptManualSaveSources(data, manualRecord, storeAppId) {
  if (!Array.isArray(data) || !manualRecord || !/^[0-9]+$/.test(String(storeAppId || ''))) return [];
  const wanted = String(storeAppId);
  const adopted = [];
  // Walked backwards so the splice below never skips the entry after the one it removed.
  for (let i = data.length - 1; i >= 0; i--) {
    const candidate = data[i];
    if (!candidate || candidate === manualRecord) continue;
    if (String(candidate.appid) !== wanted) continue;
    if (!candidate.data || !recordIs(candidate.data.type, 'manualAdopts')) continue;
    data.splice(i, 1);
    const copy = cloneDiscoveryRecord(candidate);
    copy.appid = manualRecord.appid;
    copy.steamappid = wanted;
    adopted.unshift(copy);
  }
  for (const record of adopted) data.push(record);
  return adopted;
}

/*
  Takes out of `data` the UniverseLAN-repaired install an executable the player picked lives in: the
  hand-added card reads its save and keeps its own id, with all that is stored under it. Null when
  there is none, or when the fix was undone before anything was unlocked.
*/
function takeUniverseLanInstall(data, exe) {
  if (typeof exe !== 'string' || !path.isAbsolute(exe)) return null;
  const index = data.findIndex((record) => record?.data?.type === 'gogUniverseLan' && isPathWithin(exe, record.data.gameDir));
  if (index < 0) return null;
  const [install] = data.splice(index, 1);
  return install.data.inPlace || gogUniverseLan.hasEarned(install.data) ? install.data : null;
}

// That install's save, as gog.js lists one, on the hand-added card.
function universeLanSaveOf(manualRecord, { localAppData, gogAppId, title, inPlace }) {
  return {
    appid: manualRecord.appid,
    source: 'UniverseLAN',
    steamappid: manualRecord.steamappid,
    data: { type: 'file', path: path.dirname(gogUniverseLan.achievementsIniPath({ localAppData, gogAppId })), localAppData, gogAppId, title, inPlace },
  };
}

// Collect the roots shown in Settings; Smart Find persists automatic detections there first, so a scan never reaches into an invisible Desktop or drive location.
async function goldbergScanRoots(scope = _activeScanScope) {
  const roots = [];
  const add = (p) => {
    if (p && !roots.some((r) => r.toLowerCase() === String(p).toLowerCase())) roots.push(p);
  };
  if (scope) {
    // Keep a selective rescan limited to its requested roots.
    for (const dir of scope.libraryDirs || []) add(dir);
    for (const dir of scope.userDirs || []) add(dir);
    return roots;
  }
  try {
    for (const dir of await libraryDirs.get()) add(dir);
  } catch (err) {
    debug.log(`[goldberg-scan] could not read library folders: ${err}`);
  }
  try {
    for (const dir of await userDir.get()) add(dir.path);
  } catch (err) {
    debug.log(`[goldberg-scan] could not read user folders: ${err}`);
  }
  return roots;
}

/*
  A Downloads folder Smart Find added is never read as a library: installers, archives and tools sit
  there too. Only the game folders it holds are scanned (downloadsGames.js); one the user added by
  hand stays a library like any other. Returns the libraries to walk and those game folders.
*/
async function splitDownloadsRoots(roots) {
  let guarded = [];
  try {
    const auto = (await libraryDirs.scanEntries()).filter((entry) => entry.enabled && entry.origin === 'auto');
    const folders = auto.length > 0 ? downloadsGames.downloadsFolders() : [];
    guarded = auto.filter((entry) => downloadsGames.isDownloadsFolder(entry.path, folders)).map((entry) => pathKey(entry.path));
  } catch (err) {
    debug.log(`[goldberg-scan] could not tell the Downloads folder apart: ${err}`);
  }
  const libraries = [];
  const gameDirs = [];
  for (const root of roots) {
    if (guarded.includes(pathKey(root))) gameDirs.push(...downloadsGames.gameFoldersIn(root));
    else libraries.push(root);
  }
  return { libraries, gameDirs };
}

// Index direct child folders so name-only installs can resolve their game directory.
let _folderIndex = null;
// Concurrent workers must share one folder-index build instead of each walking the same roots.
let _folderIndexPromise = null;
// Do not let name matching steal folders already linked by an authoritative appid.
let _claimedDirs = new Set();
// Keep the active scope with the folder index so later matching stays selective.
let _activeScanScope = null;

// Cache discovery walks briefly; unlock state is always read fresh.
let _discoverCache = null; // { key, time, appidList, folderIndex, claimedDirs }
const DISCOVER_TTL_MS = 60000;
// Timestamps of the folders the last full discovery walked, so the background poll can tell nothing on disk moved without walking them again.
let _discoverFingerprint = null;
// The folders the next discovery is expected to read, listed in parallel before it walks them
// (dirCache.prefetch). Only a read-ahead: a stale list costs a few wasted reads, never a wrong
// answer, so a manual refresh that forgets the fingerprint keeps this.
let _readAheadDirs = [];
let _readAheadListed = 0;
// The same folders plus every unlock file the listed games are read from, captured before the games
// load so anything written mid-scan reads as a change next time. Lets the renderer reuse a library
// it already has instead of rebuilding an identical one - see util/scanFingerprint.js.
let _scanFingerprint = null;
let _lastDiscoveredAppids = null;
const GAME_LOAD_TIMEOUT_MS = 30000;
const GAME_LOAD_CONCURRENCY = 16;
const WATCHED_FOLDER_CONCURRENCY = 4;

async function buildDiscoverCacheKey(option) {
  try {
    return JSON.stringify({
      src: option.achievement_source,
      main: option.steam.main,
      udirs: (await userDir.get()).map((d) => d.path),
      ldirs: await libraryDirs.get(),
      manual: manualGames.list().map((entry) => [entry.id, entry.title, entry.exe, entry.platform, entry.storeAppId]),
      bl: await blacklist.get(),
      scope: scanScope.cacheValue(scanScope.normalizeScanScope(option.scanScope)),
      accounts: scanFingerprint.captureFiles(accountLibraryFiles(option.achievement_source)),
    });
  } catch {
    return null;
  }
}

// The account libraries discovery lists games from. An import rewrites them and a sign-out deletes
// them, so they key the discovery cache and join the scan fingerprint.
const wantsSteamAccountLibrary = (source) => source.legitSteam > 1 && (source.steamAccountOwned || source.steamAccountFamily);

// The Ubisoft level (util/sourceLevels.js) from options that may predate it: the old on is Owned.
// A source block without the key leaves Ubisoft off, as it always did.
function ubisoftSourceLevel(source) {
  return source && source.ubisoftOfficial != null ? ubisoftLevel(source.ubisoftOfficial) : 0;
}

function accountLibraryFiles(source = {}) {
  const root = _userDataPath || userDataDir();
  const files = [];
  if (ubisoftSourceLevel(source) === 3) files.push(ubisoftAccount.libraryFile(root));
  if (source && Number(source.gogOfficial) === 3) files.push(gogAccount.libraryFile(root));
  if (source && wantsSteamAccountLibrary(source)) files.push(path.join(root, 'steam_cache', 'library.json'));
  return files;
}

// The display-name -> api-name table of a Steam game, in English and in the user's language, since
// the LSX emulator names achievements in the game's language.
async function steamNamesFor(appid, option) {
  const langs = [...new Set(['english', option.achievement.lang].filter(Boolean))];
  const names = {};
  for (const lang of langs) {
    try {
      const game = await steam.getGameData({ appID: appid, lang, fastStart: option.fastStart === true, disableAutoRefresh: option.achievement.disableAutoRefresh === true });
      for (const entry of (game && game.achievement && game.achievement.list) || []) {
        if (entry && entry.displayName && entry.name) names[entry.displayName] = entry.name;
      }
    } catch (err) {
      debug.log(`[anadius] no ${lang} schema for ${appid}: ${err.message || err}`);
    }
  }
  return names;
}

// Writes the achievement_watcher export from anadius' own XML, before the save folders are listed.
async function bridgeAnadiusSaves(option) {
  if (option.achievement_source && option.achievement_source.steamEmu === false) return;
  try {
    await anadiusNative.bridge({
      nativeDirs: hostPaths('LOCALAPPDATA', 'anadius', 'LSX emu'),
      resolveAppid: steam.findAppidByName,
      namesFor: (appid) => steamNamesFor(appid, option),
      mapFile: anadiusNative.mapFileIn(_userDataPath || userDataDir()),
      log: (line) => debug.log(line),
    });
  } catch (err) {
    debug.log(`[anadius] bridge failed: ${err.message || err}`);
  }
}

// An account import adds its games to a folder the walk read: serving the walk made before it left
// the game at the 0% it had. A scoped walk keeps no fingerprint, so it is served on its age alone.
const walkStillCurrent = (cached) => !cached.fingerprint || cached.fingerprint.length === 0 || dirFingerprint.matches(cached.fingerprint);

async function discoverWithCache(option, steamAccFilter) {
  const activeScope = scanScope.normalizeScanScope(option.scanScope);
  const cacheKey = await buildDiscoverCacheKey(option);
  if (cacheKey && _discoverCache && _discoverCache.key === cacheKey && Date.now() - _discoverCache.time < DISCOVER_TTL_MS && walkStillCurrent(_discoverCache)) {
    _activeScanScope = activeScope;
    _folderIndex = _discoverCache.folderIndex;
    _folderIndexPromise = null;
    _claimedDirs = _discoverCache.claimedDirs;
    // The folders belong to the walk, not to the call: a scan served from this cache read exactly
    // what the walk read, so it must end up describing the same folders. Without this a manual
    // refresh (which drops the fingerprint) left every following scan unable to prove anything.
    _discoverFingerprint = _discoverCache.fingerprint ? dirFingerprint.copy(_discoverCache.fingerprint) : null;
    debug.log(`[discover] reusing cached scan (${((Date.now() - _discoverCache.time) / 1000).toFixed(1)}s old)`);
    return copyDiscoveryList(_discoverCache.appidList);
  }
  _activeScanScope = activeScope;
  _folderIndex = null;
  _folderIndexPromise = null;
  _claimedDirs = new Set();
  const discoverStarted = Date.now();
  await bridgeAnadiusSaves(option);
  perfTrace.reset('discover:');
  _readAheadListed = 0;
  x360Profile.takeReadFiles();
  const appidList = await discover(option.achievement_source, steamAccFilter, activeScope);
  exeCandidateCache.flush();
  // Only a full scan is a usable baseline for the background poll; a scoped one looked at a subset.
  // Proton makes a game's prefix, where its saves go, on the first run: a new one calls for a scan.
  const prefixParents = process.platform === 'win32' ? [] : compatdataDirs();
  _discoverFingerprint = activeScope
    ? null
    : [...dirFingerprint.capture([...dirCache.lastVisitedDirs(), ...prefixParents], dirCache.visitedNamesKey), ...x360Profile.takeReadFiles()];
  if (!activeScope) _readAheadDirs = dirCache.lastVisitedDirs().slice();
  if (perfTrace.isEnabled())
    debug.log(
      `[perf] discover ${Date.now() - discoverStarted}ms, ${_readAheadListed} folder listing(s) read ahead - ${perfTrace.summary({ prefix: 'discover:' })}`
    );
  if (cacheKey && !activeScope) keepDiscovery(cacheKey, appidList);
  if (cacheKey)
    _discoverCache = {
      key: cacheKey,
      time: Date.now(),
      appidList: copyDiscoveryList(appidList),
      folderIndex: _folderIndex,
      claimedDirs: _claimedDirs,
      fingerprint: _discoverFingerprint,
    };
  return appidList;
}

// The overlay reads its game from this full discovery instead of running one of its own (#245).
function keepDiscovery(key, list) {
  try {
    lastDiscovery.write(lastDiscovery.fileIn(_userDataPath || userDataDir()), key, list);
  } catch (err) {
    debug.log(`[discover] could not keep the discovery for the overlay => ${err.message || err}`);
  }
}

// Track background emulator fixes so repeated scans do not launch the same fix twice.
let _emuFixInFlight = new Set();

// Same idea for the SteamDB launch-metadata lookup: it runs detached from the game load, so a second scan starting while the first fetches must not queue the same page again.
const _steamDbLaunchInFlight = new Set();

// The Ubisoft mapping pass a scan leaves running, not awaited by it.
let _uplayLearningInFlight = 0;

// True while work a scan started is still writing after makeList returned: the scan host is only
// stopped for being idle once this is false, never in the middle of an emulator setup.
module.exports.backgroundWorkPending = () =>
  _emuFixInFlight.size > 0 ||
  _steamDbLaunchInFlight.size > 0 ||
  _uplayLearningInFlight > 0 ||
  ubisoftOfficial.archiveFetchPending() ||
  recompAchievements.artPending() ||
  steam.backgroundRechecksPending();

// A library entry for a game whose metadata lookup failed or timed out. Discovery found real
// achievement data on disk; the Steam lookup only decorates it, so a failed lookup must never remove
// it. `provisional` marks it "known to exist, not yet described" and is never cached.
// A port found in its own game folder: discovery read that folder, so it is the install.
function portInstallRoot(data) {
  return data && data.type === recompPorts.TYPE && data.root ? data.root : '';
}

/*
  Folders the right-click menu may open that no reset, relock or crack replace may touch, so they stay
  out of dataPaths: a RetroAchievements game's cache folder, and RecompLauncher's achievements store,
  which every one of its games shares, or a port's save scored with TrophyNX's list.
*/
const menuOnlyDataFolders = (record) => askReader(record, 'menuFolders', []);

// Install proof the discovery record carries without any exe detection.
function recordClaimsInstall(appid) {
  const data = (appid && appid.data) || {};
  if (data.installed === true || data.trustedInstalled) return true;
  return askReader(appid, 'claimsInstall', false);
}

// The full load's rule, from disk alone, for a game whose load did not finish: under "installed
// only" a slow first load must not hide a new game until a later scan (#252).
function provisionalInstalled(appid, name) {
  const record = appid.data || {};
  let hasResolvedExe = !!(record.exe && fs.existsSync(record.exe));
  try {
    if (!hasResolvedExe && record.gameDir) hasResolvedExe = !!exeDetect.detect(record.gameDir, name || '');
  } catch {
    /* an unreadable folder is no proof */
  }
  return installState.isInstalled({ alwaysInstalled: recordIs(record.type, 'alwaysInstalled'), hasResolvedExe, trustedInstalled: recordClaimsInstall(appid) });
}

function buildProvisionalGame(appid, lang) {
  if (!appid || !appid.appid) return null;
  const id = String(appid.appid);
  const record = (appid && appid.data) || {};
  // Only for entries backed by something on disk; a record with no achievement data and no install folder is exactly the phantom cache import the keep-filter below exists to drop.
  const dataPath = resolveAchievementDataPath(record);
  const gameDir = record.gameDir || '';
  // An imported account library (Xbox, Epic) is evidence of its own: a load that times out must not
  // make one of its games vanish until a later scan happens to be faster (#111).
  const accountRecord = recordIs(record.type, 'accountLibrary');
  if (!dataPath && !gameDir && !accountRecord) return null;
  // A game only the Ubisoft account listed has nothing left behind it once that library is gone.
  if (record.account === true && !gameDir && !(dataPath && fs.existsSync(dataPath))) return null;

  const name = resolveLocalGameName(appid) || (accountRecord ? String(record.title || appid.name || '') : '');
  // Steam's CDN builds these from the appid, so a numeric appid still gets its real artwork even under
  // a numeric title. An account id (an Xbox titleId) is not a Steam appid and would borrow another game's.
  const img = accountRecord ? { icon: '' } : { ...steamCdnImages(id), icon: '' };

  // A Ubisoft product with no Steam release has no Steam CDN to borrow from, so its card would be
  // blank; Ubisoft publishes boxart for it on its own CDN, under this very id.
  const productId = String(record.uplayId || '') || (id.startsWith('uplay-') ? id.slice('uplay-'.length) : '');
  if (!img.portrait && /^[0-9]+$/.test(productId)) {
    const official = uplayCatalogue.artworkFor(productId);
    if (official) {
      img.portrait = official.cover || img.portrait;
      // Raw key art, unlike Steam's pre-darkened page backgrounds: the game screen veils it.
      if (official.background) {
        img.background = official.background;
        img.overlay = true;
      }
    }
  }

  // A numeric id steam.js has already put in its negative cache will not resolve until that cache
  // entry expires days from now. unresolvedSince is stamped once, the first time the miss was
  // confirmed - stable across scans, unlike Date.now() here, which would reset every time this
  // provisional record is rebuilt. libraryReuse.js uses the two together to stop letting one such
  // game force a full network rescan of the whole library on every launch. An Epic game Epic said
  // has no achievements is the same kind of answer: most owned Epic games are one (#137).
  let unresolvedSince = null;
  if (!accountRecord && /^\d+$/.test(id)) unresolvedSince = steam.unresolvedSince(id);
  else if (record.type === 'epicOfficial') unresolvedSince = epicOfficial.noAchievementsSince(record.namespace, lang);

  return {
    appid: appid.appid,
    name: name || id,
    nameUnresolved: !name,
    source: appid.source || '',
    gameDir: gameDir || undefined,
    dataPath: dataPath || undefined,
    installed: provisionalInstalled(appid, name),
    provisional: true,
    provisionalAt: unresolvedSince != null ? unresolvedSince : Date.now(),
    provisionalDefinitive: unresolvedSince != null,
    // What a reused library loads this game again from, without a scan of the whole disk (#157).
    retry: copyDiscoveryRecord(appid),
    img,
    achievement: { total: 0, unlocked: 0, list: [] },
  };
}

// Fetch a game's main executable from SteamDB and hand it to `apply`, off the critical path. It only
// decorates the watchdog's gameIndex, so it must never be awaited by a game load.
function seedPlaytimeFromSteamDb(appid, apply) {
  const id = String(appid || '');
  if (!id || _steamDbLaunchInFlight.has(id)) return Promise.resolve();
  _steamDbLaunchInFlight.add(id);
  return (async () => {
    try {
      const meta = await ipcInvoke('get-steamdb-launch', id);
      // Required here: the parser behind it is only needed once a lookup answered.
      const binary = meta ? require('./steamdbLaunch.js').trackedProcessName(meta) : '';
      if (binary) apply(binary);
      else if (meta) debug.log(`[${id}] SteamDB launch fallback: only launch bootstrappers declared, nothing seeded`);
    } catch (err) {
      debug.log(`[${id}] SteamDB launch fallback failed: ${err.message || err}`);
    } finally {
      _steamDbLaunchInFlight.delete(id);
    }
  })();
}

// An empty achievement file is a stable fact, re-read every scan; logged unconditionally it would
// dominate parser.log with repeats. Reported once per file per session.
const _emptyAchievementFilesWarned = new Set();

function warnEmptyAchievementFileOnce(appid, filePath) {
  const key = String(filePath || appid);
  if (_emptyAchievementFilesWarned.has(key)) return;
  _emptyAchievementFilesWarned.add(key);
  debug.warn(`[${appid}] Warning ! Achievement file in '${filePath}' is probably empty`);
}

// Record failed fixes and retry after a content change or cooldown.
let _emuSetupAttempts = new Map();
const EMU_SETUP_RETRY_MS = 6 * 60 * 60 * 1000;

// diagnoseForAutomaticFix's cache: codes only, not whole reports, and bounded - an unbounded
// per-game cache in this file is how the renderer grew to 700MB once already.
let _emuDiagnoseCache = new Map();
const EMU_DIAGNOSE_CACHE_MAX = 400;

// Cache emulator detection for the current scan; the filesystem is stable during it.
let _emuCache = new Map();
let _seededGameDirs = new Set();

function withTimeout(promise, ms, message) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

// A repaired Uplay R1/R2 game writes its unlocks to GSE Saves\<steamAppid>, so discovery finds it
// with no Uplay marking - silently skipping the objective-id remap and Watchdog uplayId (seen on
// AC Origins: 67 achievements never matched). Ordered cheapest-first.
function promoteUplayRecord(appid, game, gameDir) {
  if (!gameDir || !appid || !appid.data) return false;
  if (appid.data.uplayR2 || appid.data.type === 'ubisoftOfficial' || appid.data.type === 'lumaplay') return false;
  try {
    // The exe folder or the one above it (bin beside the game root), one readdir each.
    if (!uplayR2.looksLikeUplayInstall(gameDir) && !uplayR2.looksLikeUplayInstall(path.dirname(gameDir))) return false;
    const mapping = uplayR2.resolveSteamMapping({ name: game.name, gameDir });
    // The name match must land on THIS game: a fuzzy hit on a different Ubisoft title would attach the wrong product id, and the product id is what every save folder is named after.
    // A hand-added game is keyed manual-<hash>, so its Steam id is the one it was resolved to.
    const steamId = /^\d+$/.test(String(appid.appid)) ? String(appid.appid) : String(appid.steamappid || game.steamappid || '');
    const catalogued = mapping && steamId && String(mapping.steam_appid) === steamId ? String(mapping.uplay_id) : '';
    // What the install itself says - the only answer for a game no shipped table lists, and the
    // better one when they disagree, since the shipped row can be stale or a different regional SKU.
    const declared = uplayR2.readInstalledProductId(gameDir);
    const uplayId = declared || catalogued;
    if (!uplayId) return false;
    if (!uplayR2.hasEmulatorEvidence(gameDir)) return false;
    appid.data.uplayR2 = true;
    if (!appid.data.uplayId) appid.data.uplayId = uplayId;
    game.uplayR2 = true;
    game.system = 'uplay';
    // Remember it, so the synchronous lookups (Game Health, repair, the Watchdog's index) agree with
    // the scan instead of re-deriving - and so a game absent from the table stays resolved.
    if (!catalogued && /^[0-9]+$/.test(String(appid.appid))) {
      try {
        uplayR2.saveSteamMappingOverride({ gameDir, uplayId, steamAppid: String(appid.appid), steamName: game.name || '' });
      } catch (err) {
        debug.log(`[${appid.appid}] could not persist the learned Uplay mapping => ${err}`);
      }
    }
    debug.log(`[${appid.appid}] promoted to a Uplay record: emulator evidence in ${gameDir} (product ${uplayId})`);
    return true;
  } catch (err) {
    debug.log(`[${appid.appid}] Uplay promotion check failed => ${err}`);
    return false;
  }
}

// Take back the settings folder AW Next left in a game it does not serve: unread GSE configs beside
// a crack loader read as a fault. Removed only when EVERY entry is one AW Next itself wrote.
const AW_WRITTEN_SETTINGS = new Set(['achievements.json', 'configs.app.ini', 'configs.main.ini', 'configs.user.ini', 'images']);

function isEmptyAchievementList(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(parsed)) return parsed.length === 0;
    return !!parsed && typeof parsed === 'object' && Object.keys(parsed).length === 0;
  } catch {
    return false; // unreadable is not provably empty
  }
}

// Sections and keys AW Next writes into a GSE config, and nothing else. goldberg.js UPSERTS into
// these files rather than owning them, so one foreign key means the file is not ours to remove.
const AW_CONFIG_SECTIONS = new Set(['main::general', 'main::stats', 'user::general', 'app::dlcs']);
const AW_CONFIG_KEYS = new Set([
  'new_app_ticket',
  'gc_token',
  'stat_achievement_progress_functionality',
  'save_only_higher_stat_achievement_progress',
  'account_name',
  'language',
  'unlock_all',
]);

function isOwnEmulatorConfig(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return false;
  }
  if (text.includes('Managed by AW Next')) return true;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    const section = line.match(/^\[([^\]]+)\]$/);
    if (section) {
      if (!AW_CONFIG_SECTIONS.has(section[1].trim().toLowerCase())) return false;
      continue;
    }
    const key = line.match(/^([^=]+)=/);
    if (!key || !AW_CONFIG_KEYS.has(key[1].trim().toLowerCase())) return false;
  }
  return true;
}

function removeInertGoldbergSettings(steamSettings, appidLabel, loaderName) {
  let entries;
  try {
    entries = fs.readdirSync(steamSettings, { withFileTypes: true });
  } catch {
    return false; // nothing there, or not ours to read
  }
  if (entries.length === 0) return false;

  for (const entry of entries) {
    const name = entry.name.toLowerCase();
    if (!AW_WRITTEN_SETTINGS.has(name)) return false;
    const full = path.join(steamSettings, entry.name);
    if (entry.isDirectory()) {
      // The only folder AW Next writes here is images/, and only an empty one carries nothing.
      try {
        if (name !== 'images' || fs.readdirSync(full).length > 0) return false;
      } catch {
        return false;
      }
      continue;
    }
    if (name === 'achievements.json' && !isEmptyAchievementList(full)) return false;
    if (name.startsWith('configs.') && !isOwnEmulatorConfig(full)) return false;
  }

  try {
    fs.rmSync(steamSettings, { recursive: true, force: true });
    debug.log(`[${appidLabel}] removed the inert steam_settings folder: ${loaderName} serves this game and never reads it`);
    return true;
  } catch (err) {
    debug.log(`[${appidLabel}] could not remove the inert steam_settings folder => ${err}`);
    return false;
  }
}

// The registry-backed sources a card reads: they have no folder for dataPaths, and a reset must still reach them.
function registrySourcesOf(records) {
  return [...new Set(records.filter((record) => record && record.data && ['reg', 'lumaplay'].includes(record.data.type)).map((record) => record.source))].filter(Boolean);
}

/*
  RUNE records only an achievement its achievements.ini already names (#246, #278): every schema
  name goes in, locked, under the automatic-fix setting. Never CODEX or GBE (isRuneSaveDir). A game
  never started yet gets its list now: its first session would be lost to the empty one RUNE creates.
*/
async function seedRuneLists(appid, game, option, loader = null) {
  if (!option.emulator || option.emulator.autoApplyNewGames === false) return;
  const steamAppid = String(appid.steamappid || appid.appid);
  const dirs = (game.dataPaths || []).map((entry) => entry && entry.path).filter((dir) => runeSeed.isRuneSaveDir(dir) && path.basename(dir) === steamAppid);
  const list = (game.achievement && Array.isArray(game.achievement.list) && game.achievement.list) || [];
  // The title-only Steam fallback has no API names to give.
  const titlesOnly = list.every((entry) => entry && entry.name === entry.displayName) && list.some((entry) => /\s/.test(String(entry.name)));
  if (list.length === 0 || titlesOnly) return;
  const ahead = loader && !loader.replacedBy && loader.markers.includes('steam_emu.ini') ? userDir.runeSaveFolder(loader.dir, steamAppid) : null;
  if (dirs.length === 0 && !ahead) return;
  await runeSeed.seedMissing({
    dirs,
    ahead,
    names: list.map((entry) => entry && entry.name).filter(Boolean),
    gameRunning: () => ipcCall('game-activity:running'),
    record: (dir, file, work) => recordRepair(appid.appid, 'automatic-rune-list', repairJournal.gbeRoots({ files: [file] }), work),
    log: (line) => debug.log(`[${appid.appid}] ${line}`),
  });
}

// A Uplay R2 redirect can land bare Ubisoft objective ids ("1", "2", ...) inside what otherwise
// reads as a plain Steam-emulator save, without the folder being classified as uplayR2 THIS scan
// (the game was uninstalled, moved, or its folder no longer name-matches - see promoteUplayRecord).
// When every key already read is bare-numeric and the schema agrees on one shared prefix, remap
// them the same way readUplayR2Save does, so a game AW cannot currently redetect as Uplay does not
// sit at 0% forever over a save it already has on disk. Only for a Steam appid the Ubisoft table
// knows: plenty of ordinary Steam games also name achievements <prefix><digits>.
// The achievement proxy writes the api-names it was given beside bare ids, so those names may stand
// among the digits. A schema with no shared prefix maps through the objective table the app recorded.
function remapBareObjectiveKeys(fromFile, achievementList, steamAppid, { objectiveMap = uplayR2Live.objectiveMapFor } = {}) {
  const apiNames = (achievementList || []).map((a) => a && a.name).filter(Boolean);
  if (!uplayR2Live.isBareObjectiveSave(Object.keys(fromFile || {}), steamAppid, { apiNames, objectiveMap })) return fromFile;
  const convention = uplayR2.derivePrefixedIds(achievementList);
  let mapped;
  if (convention) {
    mapped = uplayR2.mapSaveToSchemaKeys(fromFile, { prefix: convention.prefix, apiNames, canonical: true });
  } else {
    const inSchema = new Set(apiNames.map((name) => String(name)));
    const objectiveIds = new Map(Object.entries(objectiveMap(steamAppid) || {}).filter(([, name]) => inSchema.has(String(name))).map(([id, name]) => [String(name), id]));
    if (objectiveIds.size === 0) return fromFile; // no shared prefix and no table - not this game's convention, leave it alone
    mapped = uplayR2.mapSaveToSchemaKeys(fromFile, { apiNames, objectiveIds });
  }
  return Object.keys(mapped).length > 0 ? mapped : fromFile;
}

// Read Uplay R2 saves and remap Ubisoft objective ids to Steam api-names.
function readUplayR2Save(appid, game) {
  const data = (appid && appid.data) || {};
  const list = (game && game.achievement && Array.isArray(game.achievement.list) && game.achievement.list) || [];
  const apiNames = list.map((a) => a && a.name).filter(Boolean);
  const gameDir = data.gameDir || '';
  // A repack may place the loader below the install root.
  const loader = gameDir ? (uplayR2.detectEmulator(gameDir).dll || [])[0] : '';

  const dirs = uplayR2.resolveAchievementSaveDirs({
    gameDir,
    runtimeDir: loader ? path.dirname(loader) : gameDir,
    uplayId: data.uplayId,
    steamAppid: appid.appid,
  });
  // Always try the folder that produced this game record.
  if (data.path && !dirs.includes(data.path)) dirs.unshift(data.path);

  const save = uplayR2.readAchievementSave(dirs);
  if (!save) {
    debug.log(`[${appid.appid}] no Uplay R2 save found in: ${dirs.join(', ') || '(none)'}`);
    return {};
  }

  // The keying is also the proof that objective ids may be compared numerically, so a save the loader
  // keyed "<prefix>1" still reads back onto an api-name spelled "<prefix>001".
  const keying = uplayR2.resolveObjectiveKeying({ achievementList: list, uplayId: data.uplayId });
  const prefix = (keying || {}).prefix || '';
  const mapped = uplayR2.mapSaveToSchemaKeys(save.entries, {
    prefix,
    apiNames,
    canonical: !!keying,
    objectiveIds: keying && keying.origin === 'ubisoft-archive' ? keying.objectiveIds : null,
  });
  const found = Object.keys(mapped).length;
  const total = Object.keys(save.entries).length;
  debug.log(`[${appid.appid}] Uplay R2 save '${save.file}': matched ${found}/${total} entr${total === 1 ? 'y' : 'ies'} to the Steam schema`);
  if (found === 0 && total > 0) {
    debug.warn(`[${appid.appid}] Uplay R2 save keys do not match this game's Steam api-names - re-apply the Uplay R2 fix to regenerate achievements_schema.json`);
  }
  return mapped;
}

function isPspcGame(gameDir) {
  try {
    for (const f of fs.readdirSync(gameDir)) {
      if (/^PlayStationSdk\.dll$/i.test(f) || /^PsPcSdk.*\.(dll|exe|msi)$/i.test(f) || /pspc_sdk_runtime/i.test(f)) return true;
    }
  } catch {
    /* unreadable folder - treat as non-PSPC */
  }
  return false;
}

function crackFixNameCandidates({ gameDir, gameName, detectedExe } = {}) {
  const names = [];
  const add = (value) => {
    const name = String(value || '').trim();
    if (!name || name.length < 3 || names.some((existing) => existing.toLowerCase() === name.toLowerCase())) return;
    names.push(name);
  };
  add(gameName);
  add(path.basename(gameDir || ''));
  add(exeDetect.exeBaseName(path.basename((detectedExe && (detectedExe.full || detectedExe.name)) || '')));
  return names;
}

async function tryApplyCrackFix({ gameDir, gameName, appid, detectedExe, proxyFallback = true }) {
  try {
    const arch = (detectedExe && detectedExe.full && pe.exeArch(detectedExe.full)) || null;
    const gameNames = crackFixNameCandidates({ gameDir, gameName, detectedExe });
    const cf = await crackFix.applyBestFix({
      cacheDir: toolCacheDir(_userDataPath, 'crackfiles'),
      gameName: gameName || '',
      gameNames,
      gameDir,
      appid,
      arch,
      proxyFallback,
      log: debug,
    });
    if (cf && cf.applied) {
      debug.log(
        `[${appid}] CrakFiles: applied "${cf.entry && cf.entry.name}" via "${cf.matchedName || gameName}" (${cf.fix && cf.fix.filename}, ${(cf.files || []).length} file(s)) - installing GBE DLL on top`
      );
      return true;
    }
    if (cf && cf.skipped && cf.reason === 'already-applied') {
      debug.log(`[${appid}] CrakFiles: "${cf.entry && cf.entry.name}" already applied via "${cf.matchedName || gameName}" - skipping Steamless, installing GBE DLL on top`);
      return true;
    }
    debug.log(`[${appid}] CrakFiles auto-apply did nothing (${cf && cf.reason})`);
    return false;
  } catch (e) {
    debug.log(`[${appid}] CrakFiles auto-apply failed => ${e}`);
    return false;
  }
}

// Called when a background emulator setup finishes successfully.
let _onEmulatorFixed = null;
module.exports.setEmulatorFixedHandler = (fn) => {
  _onEmulatorFixed = typeof fn === 'function' ? fn : null;
};

// Somebody who only switched the automatic emulator repair on would not connect the alert that
// follows to it: nearly every antivirus flags a downloaded Steam emulator. So the window gets told;
// the Watchdog (no window) leaves this unset and the failure just stays in the log.
let emulatorPackageBlockedHandler = null;

function onEmulatorPackageBlocked(handler) {
  emulatorPackageBlockedHandler = typeof handler === 'function' ? handler : null;
}

function reportEmulatorPackageBlocked(err) {
  const code = err && err.code;
  // Both packages, for the same reason: the Goldberg emulator this downloads and the Uplay loaders
  // it ships with. Only the first was passed on, so a quarantined Ubisoft loader was silent here.
  if ((code !== 'GBE_DOWNLOAD_BLOCKED' && code !== 'EMULATOR_PACKAGE_BLOCKED') || !emulatorPackageBlockedHandler) return;
  try {
    emulatorPackageBlockedHandler(err);
  } catch (handlerErr) {
    debug.log(`could not report the blocked emulator package => ${handlerErr}`);
  }
}

module.exports.onEmulatorPackageBlocked = onEmulatorPackageBlocked;

/*
  Anyone who switched automatic repair on before it started saying what to expect has never been
  told. The scan is where the setting acts and it has no dialog of its own, so it asks the window to
  say it once, the first time the setting is actually about to touch a game.

  Once per session at most, and the window only shows it once ever - it records that it did.
*/
let automaticFixNoticeHandler = null;
let automaticFixNoticeAsked = false;
let automaticFixAllowed = true;

function onAutomaticEmulatorFixStarting(handler) {
  automaticFixNoticeHandler = typeof handler === 'function' ? handler : null;
}

/*
  Returns whether to go ahead. Answering "turn it off" has to stop THIS game too, not only the next
  one: the scan read the setting before asking, so without this the very write the notice was about
  would happen anyway. The answer is remembered for the rest of the scan, where the same stale value
  would otherwise be read once per game.

  The handler answers 'defer' when it cannot be seen - the app sits in the tray with its window
  hidden, which is most of the time. Nothing is written then: a dialog nobody can see would stall the
  scan on an answer that is never coming, and writing anyway is the exact thing the notice exists to
  prevent - files landing in game folders, and an antivirus alert, with the app not even on screen.
  It stays unasked, so the next scan with the window open gives the notice and the repair runs.
*/
let automaticFixNoticeInFlight = null;

async function announceAutomaticEmulatorFix() {
  if (automaticFixNoticeAsked || !automaticFixNoticeHandler) return automaticFixAllowed;
  // Games are repaired concurrently, so several can reach this while the dialog is still open. They
  // wait on the one answer instead of stacking a modal each.
  if (!automaticFixNoticeInFlight) {
    automaticFixNoticeInFlight = (async () => {
      let answer = true;
      try {
        answer = await automaticFixNoticeHandler();
      } catch (err) {
        debug.log(`could not announce the automatic emulator fix => ${err}`);
      }
      if (answer === 'defer') return false;
      automaticFixNoticeAsked = true;
      automaticFixAllowed = answer !== false;
      return automaticFixAllowed;
    })().finally(() => {
      automaticFixNoticeInFlight = null;
    });
  }
  return automaticFixNoticeInFlight;
}

module.exports.onAutomaticEmulatorFixStarting = onAutomaticEmulatorFixStarting;

/*
  The scan host runs this module in another process, where these three moments happen with nobody
  to tell. It forwards them, and the process that started it answers with the handlers registered
  here - the once-per-session bookkeeping of the notice stays on the host's side.
*/
module.exports.hostEventHandlers = {
  emulatorFixed: (game) => (_onEmulatorFixed ? _onEmulatorFixed(game) : undefined),
  packageBlocked: (err) => reportEmulatorPackageBlocked(err),
  automaticFixStarting: async () => (automaticFixNoticeHandler ? automaticFixNoticeHandler() : true),
};

// Written only when the repair is allowed to complete the file (goldberg.repair's fillUserDefaults).
const USER_CONFIG_REPAIR_CODES = new Set(['NO_USER_CONFIG', 'BAD_USER_CONFIG', 'PLACEHOLDER_SAVE_PATH']);
/*
  Findings that actually stopped unlocks from being recorded. Clearing one of these earns the
  "emulator fix applied - achievements enabled" toast; completing a config file or fetching icons
  that were missing is housekeeping, and saying a game is now ready for it would be a lie.
*/
const BLOCKING_REPAIR_CODES = new Set([
  'NO_ACHIEVEMENTS_JSON',
  'BAD_ACHIEVEMENTS_JSON',
  'ACHIEVEMENTS_JSON_NOT_ARRAY',
  'MISSING_ACHIEVEMENTS',
  'NO_STEAM_SETTINGS',
  'SETTINGS_NOT_BESIDE_DLL',
  'UNREAL_ENGINE_DLL_UNCONFIGURED',
  'NO_APPID_TXT',
]);

/*
  The part of goldberg.diagnose()'s report the automatic fix needs, cached until the folder changes.
  diagnose() walks a game folder, so a library of healthy games would otherwise pay for that walk on
  every scan; the fingerprint is the same one the fix cool-down uses.
*/
function diagnoseForAutomaticFix({ appid, gameDir, steamSettings, schema }) {
  const key = `${appid}:${steamSettings || gameDir}`;
  let version = null;
  try {
    version = computeFolderContentVersion(steamSettings, { prefix: 'emudiag' });
  } catch (err) {
    debug.log(`[${appid}] steam_settings diagnosis fingerprint failed => ${err}`);
  }
  const cached = version ? _emuDiagnoseCache.get(key) : null;
  if (cached && cached.version === version) return cached.digest;

  const report = goldberg.diagnose({ gameDir, appid, schema });
  const digest = {
    codes: (report.issues || []).map((issue) => String((issue && issue.code) || '')).filter(Boolean),
    steamSettings: report.steamSettings || steamSettings || '',
    dllDirs: report.dllDirs || [],
  };
  if (version) {
    // A plain cap, not an LRU: this only exists to spare repeated walks within a session.
    if (_emuDiagnoseCache.size >= EMU_DIAGNOSE_CACHE_MAX) _emuDiagnoseCache.clear();
    _emuDiagnoseCache.set(key, { version, digest });
  }
  return digest;
}

/*
  Repair the findings Game Health would offer its "Rewrite the achievement data" button for, without
  touching the emulator dll: the schema, the icons, steam_appid.txt and the config files, written
  into the folder the emulator actually reads (which is not always the folder the settings are in -
  see gameHealthRepair.settingsTarget). The same call the panel's button makes, minus its dialogs.
*/
async function repairHealthFindings({ appid, gameDir, diagnosis, schema, option, exePath, codes = [] }) {
  const plan = gameHealthRepair.planAchievementDataRepair({
    steamSettings: diagnosis.steamSettings,
    gameDir,
    achievementCount: (schema && schema.achievement && schema.achievement.total) || 0,
    downloadIcons: !!(option.achievement && option.achievement.goldbergDownloadIcons),
    dllDirs: diagnosis.dllDirs,
    exePath: exePath || '',
  });
  const request = require('request-zero');
  const downloadIcon =
    option.achievement && option.achievement.goldbergDownloadIcons
      ? async (url, dir) => {
          const resolved = (await steam.resolveWorkingIconUrl(appid, url)) || url;
          const r = await request.download(resolved, dir);
          return r && r.path;
        }
      : undefined;
  const summary = await gameHealthRepair.repairAchievementData({
    goldberg,
    plan,
    appid,
    schema,
    downloadIcon,
    fetchDlc: (id) => steam.getDLCList(id),
    fetchStats: (id) => fetchCommunityStats(id, { cacheDir: _userDataPath || userDataDir() }),
    // The same two opt-ins the silent schema repair has always had: an automatic repair must not
    // quietly enable every DLC, and configs.user.ini is only completed when one of the user-config
    // findings is what it is being repaired for.
    writeDlc: option.emulator.manageDlc === true,
    fillUserDefaults: codes.some((code) => USER_CONFIG_REPAIR_CODES.has(code)),
    online: codes.includes('EMULATOR_OFFLINE'),
    ...goldberg.userIdentity(option, schemaLanguage.get(appid) || (option.achievement && option.achievement.lang)),
  });
  // The folder this repair just completed must not sit behind a remembered "not here".
  steam.forgetLocalSchemaLocations();
  try {
    const runtime = goldberg.seedRuntimeSave({ appid, schema, steamSettings: summary.steamSettings, types: ['gbe'] });
    if (runtime.created.length > 0) {
      debug.log(`[${appid}] seeded GBE runtime achievements (${runtime.entries} locked entries) at ${runtime.created.map((r) => r.file).join(', ')}`);
    }
  } catch (err) {
    debug.log(`[${appid}] could not seed GBE runtime achievements after the health repair => ${err}`);
  }
  return summary;
}

module.exports.autoApplyEmulatorFix = autoApplyEmulatorFix;
async function autoApplyEmulatorFix({ gameDir, gameName, appid, steamSettings, option, detectedEmu = null, detectedExe = null, skipAdvanced = false, schema = null, requireGameExecutable = false, onlyIfUnconfigured = false, beforeWrite = null } = {}) {
  if (!gameDir || !_userDataPath) throw new Error('game folder/user data path unavailable');
  // Scan and Fix all both land here: a folder with a Uplay layer never gets a GBE dll (unless forced to Steam).
  if (uplayR2.detectEmulator(gameDir).type !== 'none' && emulatorSourceOverride.get(appid) !== 'steam') {
    debug.log(`[${appid}] automatic emulator fix skipped - Uplay layer in ${gameDir}`);
    return { skipped: true, reason: 'uplay-r2', tag: '', steamSettingsDirs: [] };
  }
  if (onlyIfUnconfigured) {
    const eligibility = emulatorFixEligibility.inspect({ gameDir });
    if (!eligibility.eligible) {
      const existing = eligibility.existingFix ? ` (${eligibility.existingFix.name})` : '';
      debug.log(`[${appid}] automatic emulator fix skipped - ${eligibility.reason}${existing} in ${gameDir}`);
      return { skipped: true, reason: eligibility.reason, tag: '', steamSettingsDirs: [], eligibility };
    }
  }
  const cfg = option.emulator || {};
  detectedEmu = detectedEmu || goldberg.detectEmulator(gameDir);
  detectedExe = detectedExe || exeDetect.detect(gameDir, gameName || '', { dllPaths: detectedEmu.dll });
  const gameExePresent = () => !!(detectedExe && detectedExe.full && fs.existsSync(detectedExe.full));
  if (requireGameExecutable && !gameExePresent()) {
    debug.log(`[${appid}] automatic emulator fix skipped - no game executable found in ${gameDir}`);
    return { skipped: true, reason: 'no-game-executable', tag: '', steamSettingsDirs: [], emulator: detectedEmu };
  }
  /*
    Steamless is never run with its setting off (#195). A SteamStub exe needs it for the plain dll to
    load, so such a game is left exactly as it was, unless a community crack (its own opt-in) turns
    out to replace the runtime below.
  */
  const stubbedExe = !!(detectedExe && detectedExe.full && pe.detectSteamStub(detectedExe.full));
  const steamlessAllowed = cfg.steamlessAutoUnpack === true;
  const steamstubSkip = () => {
    debug.log(`[${appid}] emulator fix skipped - ${detectedExe.name || detectedExe.full} has SteamStub DRM and Steamless is off in Settings`);
    return { skipped: true, reason: 'steamstub-needs-steamless', tag: '', steamSettingsDirs: [], emulator: detectedEmu };
  };
  if (stubbedExe && !steamlessAllowed && cfg.autoApplyCrackFix !== true) return steamstubSkip();

  /*
    Every download before the first write: a blocked or failed one then leaves the game untouched.
    Automatic discovery must never force a full release download for every new game. The cache
    helper already performs the configured daily update check; `force` is reserved for the explicit
    right-click action. Forcing here could leave the final worker stuck at 98% on a large .7z.
  */
  const dlls = await gbeInstaller.ensureEmulatorDlls({ cacheDir: toolCacheDir(_userDataPath, 'gbeFork'), force: false, log: debug });
  const steamlessCli = steamlessAllowed && detectedExe && detectedExe.full ? await steamless.ensureSteamless({ cacheDir: toolCacheDir(_userDataPath, 'steamless'), log: debug }) : null;
  const bypassDlls = cfg.apiCheckBypass && detectedExe && detectedExe.full ? await apiCheckBypass.ensureBypassDlls({ cacheDir: toolCacheDir(_userDataPath, 'apiCheckBypass'), log: debug }) : null;

  // The restore point, now that something is going to be written: taken before the checks above, a
  // game they turn away got a fresh copy of its whole setup on every scan.
  if (beforeWrite) beforeWrite();
  // Apply a confident CrakFiles fix first; it is opt-in, backed up, and idempotent.
  const pspc = isPspcGame(gameDir);
  if (pspc) debug.log(`[${appid}] PlayStation-PSPC game detected - applying Goldberg/GBE anyway, plus trying a community crack; note PSN trophies never reach the Steam API, so live tracking needs a RUNE release`);
  let crackApplied = false;
  if (cfg.autoApplyCrackFix !== false) {
    crackApplied = await tryApplyCrackFix({ gameDir, gameName, appid, detectedExe, proxyFallback: cfg.pixeldrainProxyFallback !== false });
    if (crackApplied) {
      detectedEmu = goldberg.detectEmulator(gameDir);
      detectedExe = exeDetect.detect(gameDir, gameName || '', { dllPaths: detectedEmu.dll }) || detectedExe;
    } else if (pspc) {
      debug.log(`[${appid}] PSPC: no confident community crack for "${gameName}" - install a RUNE release; AW tracks it via %PUBLIC%\\Documents\\Steam\\RUNE`);
    }
  }

  // STEP 2 - SteamStub DRM: strip the stub with Steamless so the plain GBE steam_api DLL loads. No
  // fallback - if Steamless can't strip a detected stub the DLL is still installed regardless.
  const hasSteamStub = !crackApplied && !!(detectedExe && detectedExe.full && pe.detectSteamStub(detectedExe.full));
  // Nothing written yet but the crack, which did not apply: the game is still as it was.
  if (hasSteamStub && !steamlessAllowed) return steamstubSkip();
  const shouldRunSteamless = !crackApplied && !!steamlessCli && !!(detectedExe && detectedExe.full);
  if (shouldRunSteamless) {
    let stripped = false;
    let reason = '';
    try {
      const r = await steamless.stripDrm({ steamless: steamlessCli, exePath: detectedExe.full, experimental: !!cfg.steamlessExperimental, log: debug });
      stripped = !!(r && r.stripped);
      reason = (r && r.reason) || '';
      const prefix = hasSteamStub ? 'SteamStub' : 'Steamless';
      debug.log(`[${appid}] ${prefix}: Steamless ${stripped ? 'stripped the exe; using the plain DLL' : `did not strip (${reason})`}`);
    } catch (e) {
      reason = e.message || String(e);
      debug.log(`[${appid}] SteamStub: Steamless failed => ${e}`);
    }
    if (hasSteamStub && !stripped) {
      debug.log(`[${appid}] SteamStub: not stripped (${reason || 'unknown'}); installing the plain DLL anyway - the game may fail to launch`);
    }
  }

  const steamSettingsDirs = [];
  // A native Linux game takes libsteam_api.so of its own architecture, never a Windows dll.
  const nativeArch = detectedExe && detectedExe.full ? elfArch(detectedExe.full) : null;
  const wantedArch = nativeArch ? null : (detectedExe && detectedExe.full ? pe.exeArch(detectedExe.full) : 'x64') || 'x64';
  const runtimeDllDirs = gbeInstaller.runtimeDllDirs({
    gameDir,
    dllPaths: detectedEmu.dll,
    exePath: detectedExe && detectedExe.full,
    steamSettings,
    fallbackDir: gameDir,
  });
  if (unityLayout.placeStraySetup(runtimeDllDirs).length > 0) detectedEmu = goldberg.detectEmulator(gameDir);
  const runtimeDirKeys = new Set(runtimeDllDirs.map((dir) => path.resolve(dir).toLowerCase()));

  /*
    Official GSE setup requires steam_interfaces.txt generated from the ORIGINAL game DLL, so this
    runs before replacement. Every dll about to be replaced is a source, not only the ones
    detectEmulator counted as evidence: a packaged Unreal build's Engine/Binaries/ThirdParty copy is
    routinely still Valve's own, and it is both the file the engine loads and the only untouched
    original left on a repack. generateInterfaces prefers AW's one-time .bak on repeat repairs and
    refuses a source that is itself an emulator.
  */
  const interfaceDlls = [];
  for (const dir of runtimeDllDirs) {
    for (const name of [...Object.values(gbeInstaller.ARCH).map((arch) => arch.file), gbeInstaller.NATIVE_LIB]) {
      const file = path.join(dir, name);
      if (fs.existsSync(file)) interfaceDlls.push(file);
    }
  }
  for (const dllPath of interfaceDlls) {
    const dest = path.join(path.dirname(dllPath), 'steam_settings');
    const sameName = interfaceDlls.filter(
      (file) => file !== dllPath && path.basename(file).toLowerCase() === path.basename(dllPath).toLowerCase()
    );
    const interfaces = await gbeInstaller.generateInterfaces({ dllPath, steamSettings: dest, dlls, candidates: sameName, log: debug });
    if (!interfaces.generated) debug.log(`[${appid}] steam_interfaces.txt skipped for ${dllPath} (${interfaces.reason})`);
  }

  // Standalone (replace steam_api dll): the only emulator-apply path.
  const fallbackDllDir =
    steamSettings && path.basename(steamSettings).toLowerCase() === 'steam_settings'
      ? path.dirname(steamSettings)
      : gameDir;
  const dllDirs = runtimeDllDirs.length > 0 ? runtimeDllDirs : [fallbackDllDir];
  const wantedFile = gbeInstaller.ARCH[wantedArch] && gbeInstaller.ARCH[wantedArch].file;
  const hasWantedDll =
    wantedFile &&
    detectedEmu.dll.some(
      (file) => path.basename(file).toLowerCase() === wantedFile && runtimeDirKeys.has(path.resolve(path.dirname(file)).toLowerCase())
    );
  if (requireGameExecutable && !gameExePresent()) {
    debug.log(`[${appid}] automatic emulator fix cancelled - game executable disappeared from ${gameDir}`);
    return { skipped: true, reason: 'game-executable-gone', tag: '', steamSettingsDirs: [], emulator: detectedEmu };
  }
  gbeInstaller.installDlls({ dllDirs, dlls, writeIfMissing: wantedArch, nativeArch, log: debug });
  if (wantedArch && wantedFile && detectedEmu.dll.length > 0 && !hasWantedDll) {
    const exeDir = detectedExe && detectedExe.full ? path.dirname(detectedExe.full) : fallbackDllDir;
    if (requireGameExecutable && !gameExePresent()) {
      debug.log(`[${appid}] automatic emulator fix cancelled - game executable disappeared from ${gameDir}`);
      return { skipped: true, reason: 'game-executable-gone', tag: '', steamSettingsDirs: [], emulator: detectedEmu };
    }
    gbeInstaller.installDlls({ dllDirs: [exeDir], dlls, ensureArch: wantedArch, log: debug });
    if (!dllDirs.some((dir) => dir.toLowerCase() === exeDir.toLowerCase())) dllDirs.push(exeDir);
    debug.log(`[${appid}] seeded missing ${wantedFile} beside ${detectedExe && detectedExe.name ? detectedExe.name : 'the detected executable'}`);
  }
  gbeInstaller.ensureTitleSetup({ appid, dirs: dllDirs, log: debug });
  steamSettingsDirs.push(...dllDirs.map((dir) => path.join(dir, 'steam_settings')));
  if (steamSettings) steamSettingsDirs.push(steamSettings);

  // Create the save folder the installed build writes to, so the game is listed before its first launch.
  try {
    fs.mkdirSync(emulatorFixSaveFolder(appid, cfg, gameDir), { recursive: true });
  } catch (e) {
    debug.log(`[${appid}] could not pre-create the GBE save folder => ${e}`);
  }

  // Optionally apply SteamAutoCrack's ownership-check bypass.
  if (bypassDlls && detectedExe && detectedExe.full) {
    try {
      const r = apiCheckBypass.applyBypass({ gameDir, exePath: detectedExe.full, dlls: bypassDlls, log: debug });
      debug.log(`[${appid}] Steam API check bypass: ${r.applied ? `applied (${r.dll}, ${r.arch})` : `skipped (${r.reason})`}`);
    } catch (e) {
      debug.log(`[${appid}] Steam API check bypass failed => ${e}`);
    }
  }

  // Advanced setup is anonymous and best-effort; never block discovery on Steam Guard.
  if (cfg.steamSettingsMode === 'advanced' && !skipAdvanced) {
    try {
      const tool = await genEmuConfig.ensureGenerateEmuConfig({
        cacheDir: toolCacheDir(_userDataPath, 'emuConfig'),
        preferredTag: dlls.tag || null,
        log: debug,
      });
      // Cap unattended generation so one stalled game cannot block a batch repair. The short idle
      // budget matters more than the hard one here: an anonymous run that hangs after reaching a
      // Steam CM says nothing at all, and this path runs per game inside the scan.
      const generated = await genEmuConfig.generate({ tool, appid, login: null, timeout: 90000, idleTimeout: 20000, log: debug });
      try {
        for (const dir of new Set(steamSettingsDirs)) genEmuConfig.mergeIntoGame(generated.steamSettings, dir);
      } finally {
        try { fs.rmSync(generated.workDir, { recursive: true, force: true }); } catch {}
      }
    } catch (err) {
      debug.log(`[${appid}] advanced steam_settings skipped => ${err}`);
    }
  } else if (cfg.steamSettingsMode === 'advanced' && skipAdvanced) {
    debug.log(`[${appid}] advanced steam_settings skipped in bulk repair; regular GBE setup + AW schema repair will be applied`);
  }

  try {
    const seedDir =
      steamSettingsDirs.find((dir) => goldberg.readLocalSchema(dir).length > 0) ||
      steamSettings ||
      steamSettingsDirs[0] ||
      null;
    const runtime = goldberg.seedRuntimeSave({
      appid,
      schema,
      steamSettings: seedDir,
      types: ['gbe'],
    });
    if (runtime.created.length > 0) {
      debug.log(`[${appid}] seeded GBE runtime achievements (${runtime.entries} locked entries) at ${runtime.created.map((r) => r.file).join(', ')}`);
    } else if (runtime.skipped.length > 0) {
      debug.log(`[${appid}] GBE runtime achievements already present at ${runtime.skipped.map((r) => r.file).join(', ')}`);
    } else if (runtime.entries === 0) {
      debug.log(`[${appid}] GBE runtime achievements seed skipped (no schema entries available yet)`);
    }
  } catch (e) {
    debug.log(`[${appid}] could not seed GBE runtime achievements => ${e}`);
  }

  const refreshedEmu = refreshEmulatorCache(gameDir);
  return { tag: dlls.tag || '', steamSettingsDirs: [...new Set(steamSettingsDirs)], emulator: refreshedEmu };
}
function setEmulatorCache(gameDir, result) {
  if (!gameDir || !result) return result;
  _emuCache.set(gameDir.toLowerCase(), result);
  return result;
}
function refreshEmulatorCache(gameDir) {
  if (!gameDir) return goldberg.detectEmulator(gameDir);
  // A repair just wrote into this folder, and it may have written below its root - which leaves the
  // root's timestamp alone and would keep the memoized executable walk alive.
  exeCandidateCache.forget(gameDir);
  return setEmulatorCache(gameDir, goldberg.detectEmulator(gameDir));
}
function detectEmulatorCached(gameDir) {
  if (!gameDir) return goldberg.detectEmulator(gameDir);
  const key = gameDir.toLowerCase();
  const hit = _emuCache.get(key);
  if (hit) return hit;
  const r = goldberg.detectEmulator(gameDir);
  return setEmulatorCache(gameDir, r);
}

async function getFolderIndex() {
  if (_folderIndex) return _folderIndex;
  if (!_folderIndexPromise) {
    _folderIndexPromise = (async () => {
      const index = [];
      const seen = new Set();
      const desktopSet = new Set(desktopRoots().map((d) => d.toLowerCase()));
      const addDir = (dir) => {
        const key = path.resolve(dir).toLowerCase();
        if (seen.has(key)) return;
        if (_claimedDirs.has(key)) return; // already linked by appid - never name-match it
        seen.add(key);
        index.push({ dir, name: path.basename(dir) });
      };
      const { libraries, gameDirs } = await splitDownloadsRoots(await goldbergScanRoots());
      for (const dir of gameDirs) addDir(dir);
      for (const root of libraries) {
        const entries = dirCache.readdir(root);
        if (!entries) continue;
        for (const e of entries) {
          if (!e.isDirectory()) continue;
          const dir = path.join(root, e.name);
          addDir(dir);
          // One safe extra level under Desktop: only descend into library-like subfolders
          // (Desktop\Jeux\<game>), never loose Desktop folders.
          if (desktopSet.has(root.toLowerCase()) && saveRoots.isLibraryLikeFolderName(e.name)) {
            const children = dirCache.readdir(dir);
            if (!children) continue;
            for (const child of children) {
              if (child.isDirectory()) addDir(path.join(dir, child.name));
            }
          }
        }
      }
      _folderIndex = index;
      return index;
    })().catch((err) => {
      // A failed build must not poison the cache for the rest of the scan; retry next time.
      _folderIndexPromise = null;
      throw err;
    });
  }
  return _folderIndexPromise;
}

/*
  RecompLauncher's card for a GTA VI port (VODKA, sixmoon...) is GTA VI, not a game named after the
  port for the store matchers to mistake. The GTA VI card takes it over, with its install, playtime
  and index row, made for it when `create`; otherwise it stays, titled as the game. A port with a
  list of its own stays.
*/
async function foldGta6Runtimes(data, { create = false } = {}) {
  const modCounts = data.some((g) => g.appid === meritline.APPID && g.data && g.data.stateFile);
  const isRuntime = (g) => g.data.type === recompAchievements.TYPE && !recompAchievements.listsAchievements(g.data) && meritline.isRuntimeInstall(g.data, { modCounts });
  return foldIntoGta6(data, isRuntime, { create });
}

// Whether `dir` holds GTA VI's own files, by its program and the title written in it, never by a folder name.
function holdsGta6Files(dir) {
  const program = (dirCache.readdir(dir) || []).find((entry) => entry.isFile() && entry.name.toLowerCase() === meritline.GAME_EXE);
  return Boolean(program) && meritline.isTitle(pe.readExeProductName(path.join(dir, program.name)));
}

// GTA VI runtimes and game folders unzipped by hand, listed as unidentified installs: the same one card.
async function foldGta6Installs(data, { create = false } = {}) {
  const isInstall = (g) => Boolean(g.data) && g.data.type === 'unconfigured' && Boolean(g.data.gameDir);
  const folders = data.filter(isInstall).map((g) => ({ dir: g.data.gameDir, exe: g.data.exe, isGame: holdsGta6Files(g.data.gameDir) }));
  if (folders.length === 0) return data;
  const { dirs, install } = meritline.handInstalls(folders, appHosts());
  // A scan of some folders skips the launchers: their runtime still comes before a copy unzipped by hand.
  const missing = create && dirs.length > 0 && !data.some((g) => g.appid === meritline.APPID);
  const known = missing ? [...data, ...meritline.scan(appHosts())] : data;
  const records = await foldIntoGta6(known, (g) => isInstall(g) && dirs.includes(g.data.gameDir), { create, install });
  for (const dir of dirs) _claimedDirs.add(path.resolve(dir).toLowerCase());
  return records;
}

async function foldIntoGta6(data, isRuntime, options) {
  const { records, folded } = meritline.foldRuntimeRecords(data, isRuntime, options);
  for (const appid of folded) {
    debug.log(`[meritline] ${appid} is a GTA VI runtime: shown as ${meritline.APPID}`);
    try {
      if (await require('./playtime.js').carryOver(appid, meritline.APPID)) debug.log(`[meritline] playtime of ${appid} carried over to ${meritline.APPID}`);
      gameIndex.remove(appid);
    } catch (err) {
      debug.log(`[meritline] playtime of ${appid} not carried over: ${err.message || err}`);
    }
  }
  return records;
}

// A port AW learnt to read was a RecompLauncher card without achievements: its playtime follows it, once.
async function carryPortPlaytime(replaced, data) {
  for (const record of replaced) {
    const port = data.find((g) => g.data && g.data.type === recompPorts.TYPE && g.data.root && portFinder.isUnder(g.data.root, [record.data.installRoot]));
    if (!port) continue;
    try {
      if (await require('./playtime.js').carryOver(record.appid, port.appid)) debug.log(`[recomplauncher] playtime of ${record.appid} carried over to ${port.appid}`);
      switchPorts.carryOver(record.appid, port.appid);
      gameIndex.remove(record.appid);
    } catch (err) {
      debug.log(`[recomplauncher] playtime of ${record.appid} not carried over: ${err.message || err}`);
    }
  }
}

/*
  RecompLauncher keeps every unlock it saw, so a game whose own file was moved or started over still
  has them there: they are added to what the file says, never taken away. `launcherHeld` names them
  for a reset or a relock, which cannot clear the launcher's copy.
*/
function addLauncherUnlocks(game, records) {
  const byName = new Map(game.achievement.list.map((achievement) => [String(achievement.name), achievement]));
  const held = new Set();
  let added = 0;
  for (const { appid, data } of records) {
    if (!data || !data.launcherCopy || game.listName) continue;
    try {
      for (const { name, at, sure } of recompAchievements.copiedUnlocks(data.launcherCopy, game.achievement.list, { consoleIds: data.type !== recompPorts.TYPE })) {
        const achievement = byName.get(name);
        held.add(name);
        if (!achievement.Achieved) {
          Object.assign(achievement, { Achieved: true, UnlockTime: at });
          added += 1;
        } else if (sure && !(Number(achievement.UnlockTime) > 0)) achievement.UnlockTime = at;
      }
    } catch (err) {
      debug.log(`[${appid}] RecompLauncher's copy of its unlocks could not be read => ${err}`);
    }
  }
  if (held.size > 0) game.launcherHeld = [...held];
  if (added > 0) debug.log(`[${game.appid}] ${added} unlock${added === 1 ? '' : 's'} only RecompLauncher still holds`);
}

// The entries of `found` whose source and appid are not in `data` yet, each once: the same game can
// sit in two Wine prefixes.
function entriesNotIn(data, found) {
  const have = new Set(data.map((g) => `${g.source}:${g.appid}`));
  return found.filter((g) => {
    const key = `${g.source}:${g.appid}`;
    if (have.has(key)) return false;
    have.add(key);
    return true;
  });
}

function desktopRoots() {
  return [...hostPaths('USERPROFILE', 'Desktop'), ...hostPaths('PUBLIC', 'Desktop')];
}

/*
  A version resource that describes a tool rather than a game ("Wii U emulator" for the Cemu a port
  ships, "CDKey", "QuickSFV Application") says nothing about the game: the folder name does better.
*/
const TOOL_PRODUCT_NAME = /\b(?:emulator|cd ?key|keygen|crack|trainer|injector|launcher|loader|installer|setup|uninstall(?:er)?|updater|application|redistributable|runtime|utility|helper|bootstrappackagedgame)\b/i;

// Version resources of programs that are never a game, found in game libraries (#228).
const NON_GAME_PRODUCT = /^(?:python|qtwebengine internal process|rtpatch executable|blake3 hasher)$/i;
const isNonGameProduct = (name) => NON_GAME_PRODUCT.test(String(name || '').trim());

const lettersOf = (value) => String(value).toLowerCase().replace(/[^a-z0-9]/g, '');

/*
  The console emulator a folder is, by any of its programs (yuzu-cmd.exe sorts before yuzu.exe), when
  every other program is one of the emulator's own: a game's exe beside it keeps the folder a game.
*/
function consoleEmulatorExeIn(dir) {
  const programs = (dirCache.readdir(dir) || [])
    // An extensionless file is a program only when it is an ELF binary: a LICENSE or data file is not.
    .filter((entry) => entry.isFile() && (/\.(?:exe|appimage)$/i.test(entry.name) || (!path.extname(entry.name) && isElf(path.join(dir, entry.name)))))
    // The programs shallowGameExe() never takes for a game do not count either.
    .filter((entry) => ![...exeDetect.EXE_EXCLUDE, ...exeDetect.SOFT_PENALTY].some((rule) => rule.test(entry.name)) && !exeDetect.isKnownNonGameExe(entry.name))
    .map((entry) => entry.name);
  const emulator = programs.find((name) => consoleEmulatorFor(name));
  if (!emulator) return '';
  const prefix = lettersOf(consoleEmulatorFamily(emulator));
  return programs.every((name) => lettersOf(name).startsWith(prefix)) ? emulator : '';
}

// "_Yuzu", "ryujinx-1.1.1403-win_x64", "ava-ryujinx-1.1.1403": a folder named after the emulator it
// holds is that emulator's, whichever build (Ryujinx.Ava.exe, yuzu-cmd.exe) was found in it.
function isNamedAfter(dir, exeName) {
  const emulator = lettersOf(consoleEmulatorFamily(exeName));
  return !!emulator && lettersOf(path.basename(dir)).includes(emulator);
}

// Switch and Wii U dumps: what a folder of emulator builds and roms holds, never part of a PC game.
const CONSOLE_DUMP = /\.(?:nsp|xci|nsz|xcz|nca|wua|wux|wud)$/i;
const EMULATOR_COLLECTION = /^(?:emulators?|emus?|switch|nintendo[ _-]?switch|wii[ _-]?u|roms?)$/i;

// Does this folder, or one up to three levels below it, hold a console emulator?
function holdsConsoleEmulator(dir, depth = 3) {
  if (consoleEmulatorExeIn(dir)) return true;
  return depth > 1 && (dirCache.readdir(dir) || []).some((entry) => entry.isDirectory() && holdsConsoleEmulator(path.join(dir, entry.name), depth - 1));
}

// A Switch or Wii U dump in this folder or below it, leaving out the folders that hold an emulator.
function holdsConsoleDump(dir, depth = 3) {
  const entries = dirCache.readdir(dir) || [];
  if (entries.some((entry) => entry.isFile() && CONSOLE_DUMP.test(entry.name))) return true;
  return depth > 1 && entries.some((entry) => entry.isDirectory() && !holdsConsoleEmulator(path.join(dir, entry.name)) && holdsConsoleDump(path.join(dir, entry.name), depth - 1));
}

/*
  The folder above an emulator is a game's when it holds something besides emulators and console dumps
  (Bayonetta 2's code folder beside cemu), or when the emulator sits in a folder of its own name with
  no dump beside it (Bayonetta 2\cemu). A folder of Switch or Wii U dumps is a game of the emulator,
  not a PC game, unless a game program of its own sits there; a folder of builds is neither.
*/
function isGameAround(parent, dir, emulatorExe) {
  if (EMULATOR_COLLECTION.test(path.basename(parent))) return false;
  const entries = dirCache.readdir(parent) || [];
  if (holdsConsoleDump(parent)) return !!exeDetect.shallowGameExe(parent);
  const more = entries.some((entry) => (entry.isDirectory() ? !holdsConsoleEmulator(path.join(parent, entry.name)) : !CONSOLE_DUMP.test(entry.name)));
  return more || (isNamedAfter(dir, emulatorExe) && entries.length === 1);
}

// Prefer product metadata, then the folder name, then the executable name.
function unconfiguredDisplayName(folderName, exeName, productName, dir) {
  if (productName && !TOOL_PRODUCT_NAME.test(productName)) return productName;
  return /^[0-9]+$/.test(folderName) || folderName.length < 3 ? exeDetect.exeBaseName(exeName) : dir ? gameFolderName.folderDisplayName(dir) : gameFolderName.cleanReleaseName(folderName);
}

// Is this folder a collection root rather than a game folder - does it merely CONTAIN other games'
// installs (e.g. "The Jackbox Party Pack Collection")? Also requires no exe of its own, since a real
// game folder can still legitimately contain a claimed sub-install.
/*
  Whether a steam_settings folder is one an emulator will open: it exists, or a GBE dll sits where it
  would. Creating it beside Valve's own dll (MW4's launcher folder) changed nothing for the game and
  made the next scan take that folder for the install, hiding the real one.
*/
function emulatorReadsSettings(steamSettings) {
  if (fs.existsSync(steamSettings)) return true;
  const dir = path.dirname(steamSettings);
  return crackLoaderDetect.STEAM_API_DLLS.some((name) => crackLoaderDetect.isEmulatorDll(path.join(dir, name)));
}

// The runtime GSE configs (see runtimeConfigAllowed): DLC ownership and identity each behind their own
// switch, configs.main.ini with automatic repair itself.
/*
  Runs on every scan where automatic repair is on, so it records only the three files it writes: a
  scan that changes nothing leaves no undo entry. `record: false` inside a flow that keeps its own.
*/
function writeRuntimeConfigs({ appid, steamSettings, option, exePresent, record = true }) {
  const run = () => writeRuntimeConfigsNow({ appid, steamSettings, option, exePresent });
  if (!record) return run();
  const files = ['configs.app.ini', 'configs.main.ini', 'configs.user.ini'].map((name) => path.join(steamSettings, name));
  return recordRepair(appid, 'automatic-config', repairJournal.gbeRoots({ files }), run);
}

async function writeRuntimeConfigsNow({ appid, steamSettings, option, exePresent }) {
  // Originals a write below would change, kept before the repair further down backs up its own.
  const backupDir = goldberg.backupDirFor(steamSettings);
  try {
    if (option.emulator.manageDlc === true) {
      const appConfigFile = path.join(steamSettings, 'configs.app.ini');
      let needsDlcConfig = true;
      try {
        const current = fs.readFileSync(appConfigFile, 'utf8');
        needsDlcConfig = goldberg.dlcConfigMode(current) === 'none';
      } catch {}
      if (needsDlcConfig) {
        let dlcs = [];
        try { dlcs = await steam.getDLCList(appid); } catch {}
        if (exePresent()) {
          const dlc = goldberg.writeDlcConfig({ steamSettings, dlcs, unlockAll: true, backupDir });
          debug.log(`[${appid}] created configs.app.ini (unlock_all=1, ${dlc.count} DLC(s))`);
        }
      }
    }
    // configs.main.ini is not a DLC or identity decision: its keys are what makes a modern
    // Steamworks title report achievement progress at all, so it follows automatic repair itself.
    if (exePresent()) {
      const main = goldberg.writeMainConfig({ steamSettings, backupDir });
      if (main && main.changed) debug.log(`[${appid}] updated configs.main.ini (new_app_ticket=1, gc_token=1, allow_unknown_stats=1)`);
    }
    // The identity follows its own switch; a save folder chosen in Settings applies on its own.
    const identity = goldberg.userIdentity(option, schemaLanguage.get(appid) || (option.achievement && option.achievement.lang));
    if ((option.emulator.stampIdentity === true || identity.localSavePath) && exePresent()) {
      const user = goldberg.writeUserConfig({ steamSettings, ...identity, backupDir });
      if (user && user.changed) debug.log(`[${appid}] updated configs.user.ini (${user.accountName || 'default'}, ${user.language || 'default'})`);
    }
  } catch (err) {
    debug.log(`[${appid}] runtime GSE config generation failed => ${err}`);
  }
}

function holdsClaimedInstall(dir, claimedDirs = _claimedDirs) {
  if (!dir) return false;
  const prefix = path.resolve(dir).toLowerCase() + path.sep;
  for (const claimed of claimedDirs) {
    if (path.resolve(claimed).toLowerCase().startsWith(prefix)) return true;
  }
  return false;
}

function isGameCollectionDir(dir) {
  return holdsClaimedInstall(dir) && !exeDetect.shallowGameExe(dir);
}

async function resolveGameDirByName(gameName) {
  if (!gameName) return null;
  try {
    const candidates = (await getFolderIndex()).filter((f) => !isGameCollectionDir(f.dir));
    return exeDetect.bestFolderMatch(gameName, candidates);
  } catch {
    return null;
  }
}

// `gameDir` picks the host: on Linux the Wine prefix the game sits in (see goldberg.saveFolderFor).
function goldbergSaveFolder(emulator, appid, gameDir) {
  return goldberg.saveFolderFor(emulator === 'goldberg' ? 'goldberg' : 'gbe', appid, gameDir);
}

// The fix always installs GBE Fork, which writes under the save folder set on the Emulator identity
// card when there is one (local_save_path), under %APPDATA%\GSE Saves otherwise. Classic Goldberg's
// folder is still read, but nothing AW installs ever writes there.
function emulatorFixSaveFolder(appid, emulatorCfg, gameDir) {
  const custom = goldberg.settingsSavePath(emulatorCfg);
  if (custom) return path.join(custom, String(appid));
  return goldbergSaveFolder('gbe', appid, gameDir);
}
module.exports.emulatorFixSaveFolder = emulatorFixSaveFolder;

/*
  Everything an emulator fix or repair may write for one game, known before it decides anything:
  the game folder, every folder a steam_api dll or the runtime exe sits in, their steam_settings, the
  steam_appid.txt beside a Steam shortcut, and the save folders a placeholder may be created in.
  Shared by the right-click fix, the bulk pass and the automatic fix, so one undo covers each.
*/
function gbeFixRoots({ gameDir, gameName = '', steamSettings = '', writableAppid = null, exePath = '', option = {} } = {}) {
  const emu = goldberg.detectEmulator(gameDir);
  const exe = exeDetect.detectConfident(gameDir, gameName, { dllPaths: emu.dll });
  const dllDirs = gbeInstaller.runtimeDllDirs({ gameDir, dllPaths: emu.dll, exePath: exe && exe.full, steamSettings: emu.steamSettings, fallbackDir: gameDir });
  const exeDirs = [exe && exe.full, exePath].filter(Boolean).map((file) => path.dirname(file));
  const runtimeDirs = [gameDir, ...dllDirs, ...emu.dll.map((dll) => path.dirname(dll)), ...exeDirs];
  const settingsDirs = [emu.steamSettings, steamSettings, ...runtimeDirs.map((dir) => path.join(dir, 'steam_settings'))].filter(Boolean);
  const saveFolders = settingsDirs.flatMap((dir) => goldberg.runtimeSaveFolders({ steamSettings: dir, appid: writableAppid }));
  try {
    saveFolders.push(emulatorFixSaveFolder(writableAppid, (option && option.emulator) || {}, gameDir));
  } catch {
    /* no save folder to watch: the fix still runs */
  }
  const launchFiles = goldberg.shortcutLaunchDirs(gameDir).map((dir) => path.join(dir, 'steam_appid.txt'));
  return repairJournal.gbeRoots({ runtimeDirs, settingsDirs, saveFolders, files: launchFiles });
}
module.exports.gbeFixRoots = gbeFixRoots;

// The scan's own writes into a game's files, recorded so Game Health can undo them.
function recordRepair(appid, label, roots, work) {
  return repairJournal.record({ userDataPath: _userDataPath, appid, label, roots, log: (line) => debug.log(line) }, work);
}

// The begin/commit pair, for the automatic fix whose writes span a whole background pass.
function beginRecord(appid, label, roots) {
  if (!_userDataPath) return null;
  try {
    return repairJournal.begin({ userDataPath: _userDataPath, appid, label, roots });
  } catch (err) {
    debug.log(`[undo] ${appid}: no undo record for ${label} => ${err}`);
    return null;
  }
}

// The failure side of the pair: what the step wrote is put back before the pass goes on.
function failRecord(handle, err) {
  return repairJournal.rollbackAfterFailure(handle, err, (line) => debug.log(line));
}

function endRecord(handle) {
  if (!handle) return;
  try {
    repairJournal.commit(handle);
  } catch (err) {
    debug.log(`[undo] ${handle.appid}: could not keep the undo record => ${err}`);
  }
}

function isKnownNonGameToolInstall(gameDir) {
  if (!gameDir) return false;
  if (gameFolderName.isOwnInstall(gameDir)) return true; // AW's own folder ships emulator files and is never a game
  const base = path.basename(gameDir).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (['dolphin', 'dolphinx64', 'dolphinx86', 'dolphinmpn', 'dolphinemulator'].includes(base)) return true;
  const entries = dirCache.readdir(gameDir); // null for an unreadable folder - let the normal scanner decide
  if (!entries) return false;
  const names = new Set(entries.map((e) => e.name.toLowerCase()));
  const dirs = new Set(entries.filter((e) => e.isDirectory()).map((e) => e.name.toLowerCase()));
  if (names.has('dolphin.exe') && (names.has('dolphintool.exe') || dirs.has('sys') || dirs.has('qtplugins'))) return true;
  return false;
}

function isEmuSaveRecord(record) {
  const data = record && record.data;
  if (!data || data.type !== 'file' || !data.path) return false;
  return /[\\/]?(gse saves|goldberg steamemu saves)[\\/]/i.test(String(data.path));
}

// The Watchdog never reads steam_settings, so the redirected save folders it must watch come from here.
function recordSaveRedirects(found) {
  const redirectsBySettings = new Map();
  for (const g of found) {
    const steamSettings = g.steamSettings || (g.gameDir ? path.join(g.gameDir, 'steam_settings') : null);
    if (!steamSettings || !fs.existsSync(steamSettings)) continue;
    redirectsBySettings.set(steamSettings, goldberg.configuredSaveRoot(steamSettings));
    try {
      for (const file of goldberg.forgetMisplacedSeeds({ appid: g.appid, steamSettings })) {
        debug.log(`[${g.appid}] removed AW's untouched placeholder save from ${file} - this setup saves in its redirected folder`);
      }
    } catch (err) {
      debug.log(`[${g.appid}] could not check for a misplaced placeholder save => ${err}`);
    }
  }
  try {
    if (saveRedirects.update(saveRedirects.redirectsFile(userDataDir()), redirectsBySettings)) debug.log('[goldberg-scan] redirected save folders updated for the Watchdog');
  } catch (err) {
    debug.log(`[goldberg-scan] could not record redirected save folders => ${err}`);
  }
}

// Nor does it walk the library folders: the save folder each scene-emulator install resolves to
// ('' when none) goes into the same file, with its appid, even before the game creates it (#247).
function recordSceneSaves(sceneByGameDir) {
  try {
    if (saveRedirects.update(saveRedirects.redirectsFile(userDataDir()), sceneByGameDir)) debug.log('[goldberg-scan] scene-emulator save folders updated for the Watchdog');
  } catch (err) {
    debug.log(`[goldberg-scan] could not record scene-emulator save folders => ${err}`);
  }
}

// Where the scene crack of an install writes when it runs under `appid`: { path, source }, or null.
function crackSaveDir(gameDir, appid) {
  const loader = crackLoaderDetect.detectWorkingCrackLoader(gameDir, { scanMemo: true });
  if (!loader) return null;
  const ali213 = userDir.ali213SaveDir(loader.dir, { predict: true });
  if (ali213 && ali213.appid === String(appid)) return ali213;
  return userDir.findSceneSaveDir(gameDir, appid) || userDir.sceneSaveFallback(loader.dir, appid);
}

// A second appid may also be a plain mistake: its save folder is this game's only when it holds
// nothing, or nothing but achievements this game has.
function isSameGameSave(folder, steamSettings) {
  let saved;
  try {
    saved = JSON.parse(fs.readFileSync(path.join(folder, 'achievements.json'), 'utf8').replace(/^\ufeff/, ''));
  } catch (err) {
    // A scene crack's achievements.ini is a save too, only not one compared here.
    return err.code === 'ENOENT' && !steam.holdsSaveFile(folder);
  }
  const names = Object.keys(saved || {});
  const known = new Set(goldberg.readLocalSchema(steamSettings).map((entry) => entry && entry.name));
  return names.every((name) => known.has(name));
}

/*
  A game started from a non-Steam shortcut saves under the shortcut's own id (GSE Saves\<id>). Ties
  each such id to the game it starts, drops the stray "game" that folder would otherwise be, tells the
  Watchdog (cfg/shortcutSaveIds.json) and returns the extra save folders to read with the game's own.
  A second appid the install's files name is tied to it the same way (util/runtimeAppid.js).
*/
function foldShortcutSaves(found, data, scope) {
  const none = { links: new Map(), aliasPaths: new Map() };
  try {
    const entries = require(path.join(appPath, 'steamLibrary.js'))
      .shortcutEntries()
      .filter((entry) => entry.id);
    const file = shortcutSaveIds.idsFile(userDataDir());
    const recorded = shortcutSaveIds.recordedAppids(file);
    if (entries.length === 0 && recorded.length === 0 && !found.some((g) => g.otherAppids && g.otherAppids.length > 0)) return none;
    const games = found.filter((g) => g.gameDir && g.appid && /^[0-9]+$/.test(String(g.appid))).map((g) => ({ ...g, appid: String(g.appid) }));
    const settingsOf = (game) => game.steamSettings || path.join(game.gameDir, 'steam_settings');
    const sceneFolder = (id, game) => {
      const save = crackSaveDir(game.gameDir, id);
      return save ? save.path : '';
    };
    const folderFor = (id, game) =>
      goldberg.redirectedSaveDir({ steamSettings: settingsOf(game), appid: id }) || sceneFolder(id, game) || goldbergSaveFolder(game.emulator === 'goldberg' ? 'goldberg' : 'gbe', id, game.gameDir);
    const ownIds = new Set(games.map((game) => game.appid));
    for (const game of games) {
      const others = game.otherAppids || [];
      game.otherAppids = others.filter((id) => {
        if (id === game.runsAs) return true;
        const folder = folderFor(id, game);
        // A card reading another folder must hold nothing: that folder is not read with this game's.
        const elsewhere = data.filter((record) => record && String(record.appid) === id && record.data?.path && pathKey(record.data.path) !== pathKey(folder));
        return isSameGameSave(folder, settingsOf(game)) && elsewhere.every((record) => isSameGameSave(record.data.path, ''));
      });
      for (const id of others) if (!game.otherAppids.includes(id)) ownIds.add(id);
    }
    // A cache import with nothing on disk is no game of its own either, unless its unlocks are remembered.
    const runsAsFolders = new Set(games.filter((game) => game.runsAs).map((game) => pathKey(folderFor(game.runsAs, game))));
    const isRunsAsSave = (record) => record?.data?.type === 'file' && !!record.data.path && runsAsFolders.has(pathKey(record.data.path));
    const isSaveFolder = (record) => isEmuSaveRecord(record) || isRunsAsSave(record) || (recordPrecedence(record) < 0 && !rememberedGames.isRecorded(userDataDir(), record.appid));
    const result = shortcutSaveIds.foldAliasSaves({ data, games, entries, isSaveFolder, folderFor });
    // A second appid no found game claims any more, with a card of its own, is that card's again. Only a
    // full scan can tell: a scoped one did not look for the game.
    if (!scope) for (const id of recorded) if (data.some((record) => record && String(record.appid) === id)) ownIds.add(id);
    const liveIds = new Set([...entries.map((entry) => entry.id), ...recorded]);
    shortcutSaveIds.update(file, result.links, liveIds, ownIds);
    return result;
  } catch (err) {
    debug.log(`[goldberg-scan] could not tie shortcut save folders to their games => ${err}`);
    return none;
  }
}

// Find installed Goldberg/GBE games and flag known entries that need schema repair.
async function scanInstalledGoldbergGames(data, scope = _activeScanScope) {
  const additions = [];
  try {
    const { libraries, gameDirs } = await splitDownloadsRoots(await goldbergScanRoots(scope));
    // A Downloads game folder is walked as a root of its own: the walk reads a root's own markers first.
    const roots = [...libraries, ...gameDirs];
    if (roots.length === 0) return additions;
    debug.log(`[goldberg-scan] scanning ${roots.length} root(s): ${roots.join(', ')}`);

    const found = goldberg.findCompatibleGames(roots, {
      onSkip: (gameDir, steamAppid) => debug.log(`[goldberg-scan] skipped Steam library install (appid ${steamAppid}): ${gameDir}`),
    });
    // An appid set by hand wins over the one the emulator's files name.
    for (const g of found) {
      const chosen = g.gameDir ? appidOverride.get(g.gameDir) : null;
      const runsAs = chosen && runtimeAppid.loaderAppid(g.gameDir, goldberg.parseAppidFromConfig);
      if (!runsAs || runsAs === chosen || runsAs === runtimeAppid.SPACEWAR) continue;
      g.otherAppids = [runsAs, ...g.otherAppids.filter((id) => id !== chosen && id !== runsAs)];
      // The emulator keeps saving under its own appid: the user said whose unlocks those are.
      g.runsAs = runsAs;
      g.appid = chosen;
    }
    recordSaveRedirects(found);
    const aliasSaves = foldShortcutSaves(found, data, scope);
    for (const g of found) {
      if (g.gameDir && isKnownNonGameToolInstall(g.gameDir)) {
        if (g.appid) {
          for (let i = data.length - 1; i >= 0; i--) {
            if (String(data[i] && data[i].appid) === String(g.appid) && isEmuSaveRecord(data[i])) data.splice(i, 1);
          }
        }
        continue;
      }
      if (g.gameDir) _claimedDirs.add(path.resolve(g.gameDir).toLowerCase());
    }
    const byAppid = new Map(data.map((g) => [String(g.appid), g]));
    let attached = 0;
    const sceneByGameDir = new Map(found.filter((g) => g.gameDir).map((g) => [g.gameDir, '']));

    for (const g of found) {
      if (isKnownNonGameToolInstall(g.gameDir)) {
        debug.log(`[goldberg-scan] skipped non-game tool folder: ${g.gameDir}`);
        continue;
      }
      let appid = g.appid && /^[0-9]+$/.test(String(g.appid)) ? String(g.appid) : null;
      let detectedExe = null;
      let detectedEmu = null;
      // Exe detection runs regardless of whether the appid is already known: a nested identity marker
      // resolves the appid but says nothing about where the launchable exe lives.
      if (g.gameDir) {
        try {
          detectedEmu = detectEmulatorCached(g.gameDir);
          detectedExe = goldberg.findGameExe(g.gameDir, detectedEmu.dll);
        } catch {
          /* leave exe/emu detection empty - the merge/creation below tolerates nulls */
        }
      }
      if (!appid && g.gameDir) {
        // A manual override (right-click -> Set AppID manually) always wins: the folder-name match
        // below cannot tell two same-named games apart, and this is the one case it never gets a
        // second chance to run once steam_appid.txt exists (see appidOverride.js).
        const overridden = appidOverride.get(g.gameDir);
        if (overridden) {
          appid = overridden;
          debug.log(`[goldberg-scan] "${path.basename(g.gameDir)}" uses the manually set appid ${appid}`);
        }
      }
      if (!appid) appid = userDir.steamFixAppid(g.gameDir) || null;
      if (!appid && g.gameDir) {
        try {
          const resolved = await resolveUnconfiguredSteamAppid({
            name: gameFolderName.folderDisplayName(g.gameDir),
            data: {
              gameDir: g.gameDir,
              exe: detectedExe && detectedExe.full,
              hasSteamApiDll: detectedEmu && detectedEmu.dll.length > 0,
            },
          });
          if (resolved) {
            appid = String(resolved.appid);
            debug.log(`[goldberg-scan] resolved "${path.basename(g.gameDir)}" (${resolved.matchedName}) to appid ${appid}`);
          }
        } catch {
          /* no confident name match */
        }
      }

      if (!appid) {
        // This scan claims the steam_settings folder, so a missing steam_appid.txt must not drop the
        // game: keep it visible as a local install whenever a real exe identifies it.
        detectedEmu = detectedEmu || (g.gameDir ? detectEmulatorCached(g.gameDir) : null);
        detectedExe = detectedExe || (g.gameDir && detectedEmu ? goldberg.findGameExe(g.gameDir, detectedEmu.dll) : null);
        if (g.gameDir && detectedExe) {
          const id = 'local-' + (crc32(g.gameDir.toLowerCase()) >>> 0).toString(16);
          if (!byAppid.has(id)) {
            byAppid.set(id, true);
            additions.push({
              appid: id,
              name: gameFolderName.folderDisplayName(g.gameDir),
              source: 'Unconfigured',
              data: {
                type: 'unconfigured',
                gameDir: g.gameDir,
                steamSettings: (detectedEmu && detectedEmu.steamSettings) || g.steamSettings || (g.gameDir ? path.join(g.gameDir, 'steam_settings') : null),
                exe: detectedExe.full,
                hasSteamApiDll: !!(detectedEmu && detectedEmu.dll.length > 0),
              },
            });
          }
        }
        continue;
      }

      // A steam_settings folder a repack left beside OnlineFix made this a GBE game reading an empty
      // GSE folder, while the Friend's Pass sends every unlock and counter to the Steam client.
      if (g.gameDir && crackLoaderDetect.leavesStatsToSteam(crackLoaderDetect.detectWorkingCrackLoader(g.gameDir, { scanMemo: true }))) {
        const steamRecord = await steam.steamStatsRecord(appid);
        if (steamRecord) {
          const existing = byAppid.get(appid);
          if (!existing || existing.data?.type !== 'steamAPI') {
            const record = existing || steamRecord;
            record.source = steamRecord.source;
            record.data = { ...steamRecord.data, gameDir: g.gameDir, exe: detectedExe && detectedExe.full };
            if (!existing) {
              byAppid.set(appid, record);
              additions.push(record);
            }
            debug.log(`[goldberg-scan] ${appid} is served by OnlineFix through Steam; reading the Steam client's stats`);
          }
          continue;
        }
      }

      const emulatorType = g.emulator === 'goldberg' ? 'goldberg' : 'gbe';
      const steamSettings = g.steamSettings || (g.gameDir ? path.join(g.gameDir, 'steam_settings') : null);
      const hasSchema = steamSettings ? goldberg.readLocalSchema(steamSettings).length > 0 || g.hasSchema : g.hasSchema;
      // Portable repacks routinely redirect the emulator's save folder into the game directory, so
      // %APPDATA%\\GSE Saves stays empty; read the setup's own configured folder when it has one.
      let savePath = goldbergSaveFolder(emulatorType, appid, g.gameDir);
      let saveSource = null;
      try {
        // Also before the first save: the folder GSE Saves would name instead is one the game never writes.
        const redirected = goldberg.redirectedSaveDir({ steamSettings, appid });
        const steamFix = g.gameDir ? userDir.steamFixSaveDir(g.gameDir) : null;
        const ownSave = g.runsAs ? crackSaveDir(g.gameDir, g.runsAs) : null;
        if (ownSave) {
          savePath = ownSave.path;
          saveSource = ownSave.source;
          // Under the crack's own appid: the Watchdog ties it to this game through shortcutSaveIds.json.
          sceneByGameDir.set(g.gameDir, { dir: path.resolve(ownSave.path), appid: g.runsAs, source: ownSave.source });
          debug.log(`[goldberg-scan] ${appid} was set by hand; its crack saves as ${g.runsAs} in ${ownSave.path}`);
        } else if (redirected) {
          savePath = redirected;
          debug.log(`[goldberg-scan] ${appid} reads its saves from the configured local_save_path: ${redirected}`);
        } else if (steamFix) {
          savePath = steamFix.path;
          saveSource = steamFix.source;
          sceneByGameDir.set(g.gameDir, { dir: path.resolve(steamFix.path), appid, source: steamFix.source });
          debug.log(`[goldberg-scan] ${appid} is a SteamFix install; saves read from ${steamFix.path}`);
        } else if ((g.emulator === 'none' || g.loader) && g.gameDir) {
          // g.loader: a loader-served folder that keeps Valve's steam_api dll (RUNE's steamclient builds).
          // The scan also reaches non-Goldberg installs: a CODEX/RUNE release (steam_emu.ini) never
          // writes to %APPDATA%\\GSE Saves, but keeps the same Steam\\<SOURCE>\\<appid> tree, just
          // under the game folder when portable.
          const loader = crackLoaderDetect.detectWorkingCrackLoader(g.gameDir, { scanMemo: true });
          // An ALI213-style loader names its save folder in its own config, nowhere near the
          // Goldberg folders, and writes there before or after the first unlock alike (#247).
          const ali213 = userDir.ali213SaveDir(loader ? loader.dir : g.gameDir, { predict: true });
          const scene = ali213 && ali213.appid === String(appid) ? ali213 : userDir.findSceneSaveDir(g.gameDir, appid);
          let named = scene;
          if (scene) {
            savePath = scene.path;
            saveSource = scene.source;
            debug.log(`[goldberg-scan] ${appid} is a scene-emulator install; saves read from ${scene.path}`);
          } else {
            // Not launched yet, so there is no save to name the group from. It is still not a GBE
            // install, and labelling it one is what every later diagnosis keys off. A scene loader
            // also names the folder it will write to.
            named = loader && userDir.sceneSaveFallback(loader.dir, appid);
            if (named) savePath = named.path;
            if (loader) saveSource = named ? named.source : 'Steam-emulator';
          }
          if (named) sceneByGameDir.set(g.gameDir, { dir: path.resolve(named.path), appid, source: named.source });
        }
      } catch (err) {
        debug.log(`[goldberg-scan] ${appid} save-folder resolution failed => ${err}`);
      }

      const existing = byAppid.get(appid);
      if (existing) {
        // Already discovered (save folder / other source). Always attach the install steam_settings so
        // the offline description backfill can read its local schema; flag for repair only if broken.
        if (existing.data) {
          if (!existing.data.steamSettings && steamSettings) existing.data.steamSettings = steamSettings;
          if (!existing.data.gameDir && g.gameDir) existing.data.gameDir = g.gameDir;
          if (aliasSaves.aliasPaths.has(appid)) existing.data.aliasSavePaths = aliasSaves.aliasPaths.get(appid);
          if (detectedExe && !existing.data.exe) existing.data.exe = detectedExe.full;
          if (detectedEmu && detectedEmu.dll.length > 0) existing.data.hasSteamApiDll = true;
          // The record found earlier (from a %APPDATA% save folder the emulator created once and
          // then abandoned) points at a path with no progress in it. The install tells us where the
          // unlocks really are, so it wins - but only when its folder holds more of them.
          if (existing.data.type === 'file' && savePath !== existing.data.path && steam.goldbergSaveWins(savePath, existing.data.path)) {
            debug.log(`[goldberg-scan] ${appid} save folder corrected to ${savePath} (${steam.goldbergSaveWeight(savePath)} unlock(s) there against ${Math.max(0, steam.goldbergSaveWeight(existing.data.path))} in ${existing.data.path})`);
            existing.data.path = savePath;
            // The badge names whoever wrote the folder now read, not the one found first.
            if (saveSource) existing.source = saveSource;
          }
          if (!hasSchema && !existing.data.needsSchema) {
            existing.data.needsSchema = true;
            attached++;
          }
        }
        continue;
      }

      const item = {
        appid,
        // Naming a CODEX/RUNE install "GBE Fork" is wrong on the badge and wrong in every diagnosis
        // that keys off the source, so the resolved scene source wins when there is one.
        source: saveSource || (emulatorType === 'gbe' ? 'GBE Fork' : 'Goldberg'),
        data: {
          type: 'file',
          path: savePath,
          steamSettings,
          gameDir: g.gameDir,
          exe: detectedExe && detectedExe.full,
          hasSteamApiDll: !!(detectedEmu && detectedEmu.dll.length > 0),
          needsSchema: !hasSchema, // schema achievements.json missing/empty -> repair it lazily
          ...(aliasSaves.aliasPaths.has(appid) ? { aliasSavePaths: aliasSaves.aliasPaths.get(appid) } : {}),
        },
      };
      byAppid.set(appid, item);
      additions.push(item);
    }
    recordSceneSaves(sceneByGameDir);
    debug.log(`[goldberg-scan] ${found.length} install(s) found; added ${additions.length} new, flagged ${attached} for schema repair`);
  } catch (err) {
    debug.log(`[goldberg-scan] failed: ${err}`);
  }
  return additions;
}

  // Skip common redistributable, tool, and launcher folders.
const UNCONFIG_SKIP_DIR = /^(_?CommonRedist|_?Redist|redist|DirectX|dx|dotnet|prerequisites|prereq|Installers|__Installer|steam_settings|steamapps|common|SaveConverter|tools|Extras|Updater|app|bin|backups|cache|httpcache|media|Patches|support|Redistributables|Binaries|Engine|plugins|Modding|__.+)$/i;

// Configs a Steam emulator drops beside a game, each stating the AppID it stands in for.
const EMULATOR_APPID_CONFIGS = new Set(['ali213.ini', 'valve.ini', 'steamconfig.ini', 'steam_emu.ini', 'steam_api.ini', 'cpy.ini', 'hlm.ini', 'ds.ini']);
// Same configs, plus the file a legitimate Steamworks build always carries, since that folder is the
// engine's own and holds nothing else that could be mistaken for a game's identity.
const UNREAL_APPID_FILES = new Set(['steam_appid.txt', ...EMULATOR_APPID_CONFIGS]);

function declaredEmulatorAppid(dir, entries) {
  for (const entry of entries || []) {
    if (!entry.isFile() || !EMULATOR_APPID_CONFIGS.has(entry.name.toLowerCase())) continue;
    try {
      const declared = fs.readFileSync(path.join(dir, entry.name), 'utf8').match(/^\s*App(?:ID|Id)\s*=\s*([0-9]+)\s*$/im);
      if (declared && Number(declared[1]) > 0) return String(Number(declared[1]));
    } catch {
      /* unreadable config states nothing */
    }
  }
  return '';
}

/*
  The Steam appid a packaged Unreal build states beside the dll the engine loads. Every shallow read
  above looks at the game folder itself, and a UE build keeps steam_appid.txt (and a scene crack its
  own ini) six levels down under Engine/Binaries/ThirdParty/Steamworks - so a perfectly identified
  install was listed as "Unconfigured" with no achievements at all (Little Nightmares II Enhanced
  Edition, whose steam_appid.txt says 860510).
*/
function unrealDeclaredAppid(dir) {
  for (const file of unrealLayout.steamworksFiles(dir, UNREAL_APPID_FILES)) {
    try {
      const content = fs.readFileSync(file, 'utf8');
      const value = path.basename(file).toLowerCase() === 'steam_appid.txt'
        ? content.replace(/^﻿/, '').match(/^\s*([0-9]+)/)
        : content.match(/^\s*App(?:ID|Id)\s*=\s*([0-9]+)\s*$/im);
      if (value && Number(value[1]) > 0) return String(Number(value[1]));
    } catch {
      /* unreadable config states nothing */
    }
  }
  return '';
}

// The exes whose folders the unconfigured scan leaves alone: games with a Steam AppID, games added
// by hand, and account games (RetroAchievements, PlayStation) given a PC port's executable, which
// would otherwise come back a second time under their folder name, without the account's unlocks.
const CLAIMING_APPID = /^(?:[0-9]+|ra-[0-9]+|psn-[\w-]+)$/i;
function claimedInstallExes({ exeEntries = [], manualEntries = [] } = {}) {
  const fromExeList = exeEntries.filter((e) => e && e.exe && CLAIMING_APPID.test(String(e.appid))).map((e) => e.exe);
  const fromManual = manualEntries.filter((e) => e && e.exe).map((e) => e.exe);
  return [...new Set([...fromExeList, ...fromManual])];
}

// The Steam appid each exeList row gives its exe, for the installs whose save folder the library
// finds no other way (see scanUnconfiguredInstalls).
function exeListSteamAppids(exeEntries = []) {
  return exeEntries
    .filter((e) => e && e.exe && /^[0-9]+$/.test(String(e.appid)))
    .map((e) => ({ exe: e.exe, appid: String(e.appid) }));
}

async function scanUnconfiguredInstalls(linkedExes = [], scope = _activeScanScope, steamAppids = []) {
  const out = [];
  // Folders that already host a game configured under a real appid (from exeList): never surface them
  // again as "unconfigured", or the same game shows twice (e.g. LEGO Batman).
  // path.resolve forces native separators, so a folder recorded with the wrong slash style (fast-glob,
  // a hand-typed userdir entry) still matches the backslash paths the rest of the scan compares against.
  const linked = linkedExes.map((p) => path.resolve(String(p)).toLowerCase());
  const isLinkedSubtree = (dir) => {
    const d = path.resolve(dir).toLowerCase();
    return linked.some((p) => p === d || p.startsWith(d + path.sep));
  };
  // A SteamFix folder keeps its unlocks in the game folder and has no appid file, so this scan is the
  // only way the library finds it: exeList claiming the folder must hand over its appid, not hide it.
  const exeListAppidOf = (dir) => {
    if (!userDir.steamFixSaveDir(dir)) return '';
    const d = path.resolve(dir).toLowerCase();
    const row = steamAppids.find((e) => {
      const p = path.resolve(String(e.exe)).toLowerCase();
      return p === d || p.startsWith(d + path.sep);
    });
    return row ? row.appid : '';
  };
  const readEntries = (dir) => dirCache.readdir(dir);
  const desktopSet = new Set(desktopRoots().map((p) => p.toLowerCase()));
  const roots = [];
  const { libraries, gameDirs: downloadsGameDirs } = await splitDownloadsRoots(await goldbergScanRoots(scope));
  for (const dir of libraries) {
    if (desktopSet.has(dir.toLowerCase())) {
      // The Desktop itself is never scanned for unconfigured installs (too many shortcuts/random
      // folders), but a library-like subfolder (Desktop\Jeux, Desktop\Games, …) is a legitimate
      // games root and gets scanned like any other library.
      const entries = readEntries(dir);
      if (!entries) continue;
      for (const e of entries) {
        if (e.isDirectory() && saveRoots.isLibraryLikeFolderName(e.name)) roots.push(path.join(dir, e.name));
      }
    } else {
      roots.push(dir);
    }
  }

  const hasDll = (entries) => entries.some((e) => e.isFile() && /^steam_api(64)?\.dll$/i.test(e.name));
  const hasAppidMarker = (entries) =>
    entries.some((e) => (e.isFile() && e.name.toLowerCase() === 'steam_appid.txt') || (e.isDirectory() && e.name.toLowerCase() === 'steam_settings'));

  const isGameFolder = (dir, entries) => (entries && hasDll(entries)) || !!exeDetect.shallowGameExe(dir);

  const emit = (dir, entries) => {
    if (_claimedDirs.has(path.resolve(dir).toLowerCase())) return;
    if (isKnownNonGameToolInstall(dir)) return;
    if (launcherDetect.isOfficialLauncherInstall(dir)) return; // legit launcher game - never "Unconfigured"
    // A PS4 port with trophies is listed by its own source; one without its game yet is not a game.
    if (ps4Recomp.isPortFolder(dir) || ps3Recomp.isPortFolder(dir) || ps5Recomp.isPortFolder(dir)) return;
    // A folder already hosting a real-appid game is not listed again, unless that appid is all that finds its saves.
    const exeListAppid = isLinkedSubtree(dir) ? exeListAppidOf(dir) : '';
    if (isLinkedSubtree(dir) && !exeListAppid) return;
    const statedAppid = exeListAppid || userDir.steamFixAppid(dir);
    // A launcher above an install the appid scan already found (MW4's cod.exe over its GBE sp26
    // folder) is that same game, not a second one to name-match.
    if (holdsClaimedInstall(dir)) return;
    // A known port names its game, console and program; its launcher's version resource says nothing about them.
    const port = knownPorts.knownPortIn(dir, readEntries);
    const exe = port ? { name: path.basename(port.exe), full: port.exe } : exeDetect.detect(dir, path.basename(dir), {});
    if (!exe) return;
    // Repacks often rename the folder ("Game123", "0xDEADBEEF"); the exe's own version resource is a
    // better display name, unless it's a generic descriptor ("Installer", "Application").
    const rawProductName = port ? '' : (pe.readExeProductName(exe.full) || '').trim();
    if (exeDetect.isInstallerProductName(rawProductName)) return; // a repack's installer or update, not the game
    if (isNonGameProduct(rawProductName)) return;
    // A renamed emulator still says what it is in its version resource (Ryujinx.exe reads "Ryujinx"),
    // and so does one picked from a subfolder; a bundled Cemu that reads "Wii U emulator" is the game's.
    if (consoleEmulatorFor(rawProductName) && (path.dirname(exe.full) === dir || consoleEmulatorFor(exe.name))) return;
    const productName = rawProductName && !/^(application|app|launcher|loader|program|game|update|updater|uninstall|uninstaller|config|configuration|service|daemon|tool|tools|client)$/i.test(rawProductName)
      ? rawProductName
      : '';
    const folderName = path.basename(dir);
    const name = port ? port.title : unconfiguredDisplayName(folderName, exe.name, productName && productName.trim().length >= 3 ? productName.trim() : '', dir);
    // A crack loader states the Steam AppID it emulates in its own config (ALI213.ini and Hoodlum/
    // CODEX-style inis carry "AppID = <n>"), so it is not an unidentified install.
    const id = declaredEmulatorAppid(dir, entries) || unrealDeclaredAppid(dir) || 'local-' + (crc32(path.resolve(dir).toLowerCase()) >>> 0).toString(16);
    // A shallow hasDll() check misses Goldberg files under nested Unity/UE engine folders; use the
    // same recursive detection as the Goldberg scan so the record carries its Steam evidence.
    const emu = port && port.launched ? { dll: [], steamSettings: null } : detectEmulatorCached(dir);
    out.push({
      appid: id,
      name,
      source: 'Unconfigured',
      data: {
        type: 'unconfigured',
        gameDir: dir,
        // A known port's game program, never the launcher beside it: the Watchdog times that one.
        exe: exe.full,
        hasSteamApiDll: hasDll(entries || []) || emu.dll.length > 0,
        steamSettings: emu.steamSettings || null,
        productName: productName || '',
        ...(statedAppid ? { statedAppid } : {}),
        ...(port ? { knownPort: port.key, platform: port.console, exeConfident: port.launched === true } : {}),
        ...(launcherDetect.hasRuneEpicMarker(entries || [])
          ? {
              runeEpic: true,
              epicAppName: launcherDetect.runeEpicAppName(dir),
            }
          : {}),
      },
    });
  };

  // A port kept by its own launcher: one game for the whole folder, listed once its first build is done.
  const emitLaunchedPort = (dir) => {
    const port = knownPorts.launchedPortIn(dir, readEntries);
    if (port && port.exe) emit(port.gameDir, readEntries(port.gameDir));
    return Boolean(port);
  };

  const walk = (dir, depth) => {
    if (depth > 4) return;
    if (_claimedDirs.has(path.resolve(dir).toLowerCase())) return;
    if (isKnownNonGameToolInstall(dir)) return;
    if (launcherDetect.isOfficialLauncherInstall(dir)) return; // Ubisoft/GOG/Epic/MS legit install
    const entries = readEntries(dir);
    if (!entries) return;
    if (hasAppidMarker(entries)) return; // appid path handles this folder
    if (emitLaunchedPort(dir)) return;
    if (meritline.holdsRuntimeInBin(dir)) {
      emit(dir, entries);
      return;
    }
    const subdirs = entries.filter((e) => e.isDirectory() && !UNCONFIG_SKIP_DIR.test(e.name) && !exeDetect.ENGINE_DATA_DIRS.test(e.name));
    const childGameFolders = subdirs.filter((e) => {
      const cd = path.join(dir, e.name);
      return (
        !_claimedDirs.has(path.resolve(cd).toLowerCase()) &&
        !isKnownNonGameToolInstall(cd) &&
        !launcherDetect.isOfficialLauncherInstall(cd) &&
        isGameFolder(cd, readEntries(cd))
      );
    });
    // A folder holding a game exe of its own IS the game: only a container with no executable of its
    // own (a collection root, same rule as isGameCollectionDir()) is descended into.
    const ownExe = !!exeDetect.shallowGameExe(dir);
    if (ownExe || (isGameFolder(dir, entries) && childGameFolders.length === 0)) {
      // A console emulator is a tool, not a game. Inside a game's folder (Bayonetta 2 ships Cemu in
      // cemu\) the game is that folder; installed on its own it is nothing to list.
      const emulatorExe = ownExe ? consoleEmulatorExeIn(dir) : '';
      if (emulatorExe) {
        const parent = path.dirname(dir);
        if (depth > 1 && !saveRoots.isLibraryLikeFolderName(path.basename(parent)) && !isNamedAfter(parent, emulatorExe) && isGameAround(parent, dir, emulatorExe)) emit(parent, readEntries(parent));
        return;
      }
      emit(dir, entries); // game folder
      return;
    }
    for (const e of subdirs) walk(path.join(dir, e.name), depth + 1);
  };

  for (const root of roots) {
    if (root && fs.existsSync(root)) {
      // A root can itself BE a claimed game's folder (the "emulator saving inside the game folder"
      // detector adds the game folder directly, not its parent). walk() guards against this for every
      // folder it reaches by recursion, but a root is never walked itself - only its children are -
      // so without this check its own crack-launcher subfolders (NoDVD\..., a repack's alternate
      // Epic/Online Fix build) were scanned as unrelated unidentified installs.
      if (_claimedDirs.has(path.resolve(root).toLowerCase())) continue;
      const entries = readEntries(root);
      if (!entries) continue;
      if (hasAppidMarker(entries)) continue; // the root itself carries appid evidence, not a container
      if (emitLaunchedPort(root)) continue;
      for (const e of entries) {
        if (e.isDirectory() && !UNCONFIG_SKIP_DIR.test(e.name)) {
          const dir = path.join(root, e.name);
          if (!isKnownNonGameToolInstall(dir)) walk(dir, 1);
        }
      }
    }
  }
  for (const dir of downloadsGameDirs) {
    if (!isKnownNonGameToolInstall(dir)) walk(dir, 1);
  }
  // Longshot Launcher's versions, like the other port launchers' installs: no folder to add by hand.
  for (const folder of scope ? [] : longshotPort.launcherVersionFolders(appHosts())) {
    if (!out.some((game) => portFinder.isUnder(game.data.gameDir, [folder]))) emitLaunchedPort(folder);
  }
  return out;
}

function unconfiguredNameCandidates(u) {
  const values = [];
  const add = (v) => {
    const s = String(v || '').trim();
    if (!s || values.some((x) => x.toLowerCase() === s.toLowerCase())) return;
    values.push(s);
  };
  add(u && u.name);
  if (u && u.data) {
    add(u.data.productName);
    add(path.basename(u.data.gameDir || ''));
    add(exeDetect.exeBaseName(path.basename(u.data.exe || '')));
  }
  return values.filter((name) => !/^[0-9]+$/.test(name) && name.length >= 3);
}

async function resolveUnconfiguredSteamAppid(u) {
  for (const name of unconfiguredNameCandidates(u)) {
    try {
      const sid = await steam.findAppidByName(name);
      if (sid) return { appid: String(sid), matchedName: name };
    } catch {
      /* try next candidate */
    }
  }
  return null;
}

// A Ubisoft install found by the unconfigured scan has no Steam markers, so resolve it via
// uplay-steam.json like the Uplay R2 fix does. Returns the mapping or null.
async function resolveUplayR2Mapping(u) {
  const byInstallState = uplayR2.resolveSteamMapping({ gameDir: u && u.data && u.data.gameDir });
  if (byInstallState) return { ...byInstallState, matchedName: 'uplay_install.state' };
  for (const name of unconfiguredNameCandidates(u)) {
    const mapping = uplayR2.resolveSteamMapping({ name });
    if (mapping) return { ...mapping, matchedName: name };
  }

  // Reuse the same full-catalog name resolver used for Ubisoft rarity percentages and unconfigured
  // Steam-emulator installs; validated again against the schema before any repair writes files.
  const automatic = await resolveUnconfiguredSteamAppid(u);
  if (!automatic) return null;
  const gameDir = u && u.data && u.data.gameDir;
  const identity = uplayR2.resolveGameIdentity({
    ...u,
    gameDir,
    steamappid: automatic.appid,
    uplayR2: true,
  });
  const mapping = identity.mapping || uplayR2.resolvedSteamMapping({ steamAppid: automatic.appid, steamName: automatic.matchedName });
  // Ask the install for its own Ubisoft product id and remember the pair: the shipped table cannot
  // list a game that didn't exist when it was written, and the product id names the save folder to
  // watch. Learned once, every later lookup reads the override, so the table becomes a fast path.
  const learnedUplayId = String((mapping && mapping.uplay_id) || '') || uplayR2.readInstalledProductId(gameDir);
  if (gameDir && /^\d+$/.test(String(automatic.appid))) {
    try {
      const stored = uplayR2.saveSteamMappingOverride({
        gameDir,
        uplayId: learnedUplayId,
        steamAppid: String(automatic.appid),
        steamName: automatic.matchedName || (mapping && mapping.steam_name) || '',
      });
      debug.log(`[uplay] learned mapping for ${gameDir}: Ubisoft ${learnedUplayId || '(unknown)'} -> Steam ${automatic.appid}`);
      return { ...stored, matchedName: automatic.matchedName };
    } catch (err) {
      debug.log(`[uplay] could not persist the learned mapping for ${gameDir} => ${err}`);
    }
  }
  return { ...mapping, uplay_id: learnedUplayId || (mapping && mapping.uplay_id) || '', matchedName: automatic.matchedName };
}

const scanError = (err) => (err && err.message ? err.message : err);

// Whether Settings has a reader's switch on. An unset switch is off, but for the readers `onUnlessOff`.
const isSwitchedOn = ({ switchKey, onUnlessOff }, source) => (onUnlessOff ? source[switchKey] !== false : Boolean(source[switchKey]));

// A watched folder is tried with each reader that claims folders, in the table's order: the first that recognises it wins.
async function claimFolder(dir, source, kytyOptions) {
  for (const reader of Object.values(SOURCE_READERS)) {
    if (!reader.claimFolder || !isSwitchedOn(reader, source)) continue;
    const scanned = await reader.claimFolder(dir, { kytyOptions });
    if (scanned.length === 0) continue;
    debug.log(`-> emulator data added (${scanned[0].source || scanned[0].data?.type || 'unknown'})`);
    return { games: scanned, appidRoot: false };
  }
  if (source.socialClub && socialclub.isSocialClubPath(dir)) {
    // Goldberg SocialClub Emu Saves: game folders are named after the game, not a numeric AppID.
    return { games: await socialclub.scan(dir), appidRoot: false };
  }
  if (!source.steamEmu) return { games: [], appidRoot: false };
  // FINAL FANTASY VII (2013) first: it is a game folder, not an appid-named save folder, so the
  // generic emulator scan can never recognise it.
  const ff7Games = ff7.scan(dir);
  if (ff7Games.length > 0) return { games: ff7Games, appidRoot: false };
  const emulated = await userDir.scan(dir);
  if (emulated.length > 0) return { games: emulated, appidRoot: false };
  debug.log('-> will be scanned for appid folder(s)');
  return { games: [], appidRoot: true };
}

/*
  The games of the watched folders added to `data` in Settings order, the first folder winning a
  duplicate port; a PS4 port copied into several folders is one game, the copy played last (#266).
*/
function mergeWatchedFolders(data, folderGames) {
  let merged = data;
  for (const games of folderGames) {
    const others = games.filter((g) => g.data?.type !== ps4Recomp.TYPE);
    merged = merged.concat(others.filter((g) => !recordIs(g.data?.type, 'firstCopyWins') || !merged.some((known) => known.appid === g.appid)));
  }
  const ps4Games = ps4Recomp.oneRecordPerGame(folderGames.flat());
  return merged.concat(ps4Games.filter((g) => !merged.some((known) => known.appid === g.appid)));
}

/*
  What one watched folder holds for the library, with the same readers in the same order. A folder
  no reader claims is an appid-named save root (GSE Saves and its kind), read with the default roots.
*/
async function scanWatchedFolder(dir, source, kytyOptions = kytyps5.excludingOtherSources(() => [dir])) {
  let claimed = { games: [], appidRoot: false };
  try {
    claimed = await claimFolder(dir, source, kytyOptions);
  } catch (err) {
    debug.log(`[userdir] ${dir} could not be scanned: ${scanError(err)}`);
  }
  return { games: recompGamesIn(dir, source, claimed.games), appidRoot: claimed.appidRoot };
}

/*
  `listed` plus the recompiled games a folder holds. They sit among ordinary ones in a library
  folder, so they add to the other scans; a PS4 or PS3 port another reader already listed is left to it.
*/
function recompGamesIn(dir, source, listed = []) {
  const games = listed.slice();
  // A port recompPorts.js reads by its own file is not listed again by the generic PS4/PS3 readers (#188).
  const portRoots = new Set(listed.filter((g) => g.data && g.data.type === recompPorts.TYPE && g.data.root).map((g) => pathKey(g.data.root)));
  const unclaimed = (g) => !games.some((known) => known.appid === g.appid) && !(g.data && g.data.gameDir && portRoots.has(pathKey(g.data.gameDir)));
  for (const reader of Object.values(SOURCE_READERS)) {
    if (!reader.portsIn || !isSwitchedOn(reader, source)) continue;
    try {
      games.push(...reader.portsIn(dir, unclaimed));
    } catch (err) {
      debug.log(`[userdir] ${dir} could not be scanned for ${reader.portsName}: ${scanError(err)}`);
    }
  }
  if (source.shadps4) {
    try {
      // A port on a shadPS4 fork, read with shadPS4's files, unless another reader already took its folder.
      const taken = games.flatMap((g) => [g.data && g.data.gameDir, g.data && g.data.installRoot]).filter((root) => typeof root === 'string' && root);
      games.push(...shadps4Ports.scan(dir).filter((g) => unclaimed(g) && !portFinder.isUnder(g.data.installRoot, taken)));
    } catch (err) {
      debug.log(`[userdir] ${dir} could not be scanned for shadPS4 ports: ${scanError(err)}`);
    }
  }
  return games;
}

/*
  A recompiled port set straight in a game library is read at every scan, not only once Smart Find
  added its folder: one listing of each game folder's top (portFinder.js), its reader deciding.
*/
async function libraryPortGames(source, watchedDirs, scope) {
  const all = await libraryDirs.get();
  const roots = scope ? scanScope.filterSelectedDirectories(all, scope.libraryDirs) : all;
  const isWatched = (dir) => portFinder.isUnder(dir, watchedDirs);
  // A game folder's own listing is not part of what tells the library changed: its root is.
  const readdir = (dir) => dirCache.readdir(dir, { track: roots.includes(dir) });
  const games = [];
  for (const dir of portFinder.libraryPorts(roots, readdir, isWatched)) {
    try {
      games.push(...recompGamesIn(dir, source, source.pcports ? recompPorts.scan(dir) : []));
    } catch (err) {
      debug.log(`[library] ${dir} could not be scanned for recompiled ports: ${scanError(err)}`);
    }
  }
  return games;
}

// The games of the installs RecompLauncher and Quiver list, the console readers run on each folder.
function launcherGames(source, watchedDirs) {
  const games = [];
  for (const dir of portLaunchers.installFolders({ near: watchedDirs }).filter((folder) => !portFinder.isUnder(folder, watchedDirs))) {
    try {
      games.push(...recompGamesIn(dir, source, source.pcports ? recompPorts.scan(dir) : []));
    } catch (err) {
      debug.log(`[launchers] ${dir} could not be scanned: ${scanError(err)}`);
    }
  }
  return games;
}

// The games the library will find in one folder, appid-named save folders included: the guide's count.
async function previewWatchedFolder(dir, source) {
  const { games, appidRoot } = await scanWatchedFolder(dir, source);
  if (!appidRoot) return games;
  return games.concat(await steam.scanAppidRoots(saveRoots.expandKnownSteamSourceRoots(dir)));
}
module.exports.previewWatchedFolder = previewWatchedFolder;
// Smart Find's folder search, here so the scan host and its fallback run the same one.
module.exports.findSmartFolders = () => require(path.join(appPath, '../util/smartFindDiscovery.js')).discoverSmartFolders({ userDir, libraryDirs });

async function discover(source, steamAccFilter, scope = null) {
  // One pass reads the same folders from several walkers; serve each directory listing once, and
  // list the ones the last full pass read in parallel first. A scoped scan reads only part of them.
  return dirCache.withScope(async () => {
    if (!scope && _readAheadDirs.length > 0) {
      const readAheadStarted = Date.now();
      const listed = await dirCache.prefetch(_readAheadDirs);
      perfTrace.record('discover:readAhead', Date.now() - readAheadStarted);
      _readAheadListed = listed;
    }
    return discoverInScope(source, steamAccFilter, scope);
  });
}

// walkFolders false: the registry pass of detectRegistryAppids, which lists no game folder.
async function discoverInScope(source, steamAccFilter, scope, { walkFolders = true } = {}) {
  let data = [];
  // Phase timings: each mark closes the phase above it (see util/perfTrace.js).
  let phaseStart = Date.now();
  const mark = (label) => {
    if (!perfTrace.isEnabled()) return;
    const now = Date.now();
    perfTrace.record(`discover:${label}`, now - phaseStart);
    phaseStart = now;
  };

  let additionalSearch = [];
  const runeUplayFolders = [];
  let watchedPaths = [];
  try {
    const configuredDirs = await userDir.get();
    watchedPaths = configuredDirs.map((dir) => dir.path);
    let userDirs = configuredDirs;
    if (!walkFolders) userDirs = [];
    else if (scope) userDirs = scanScope.filterSelectedDirectories(configuredDirs, scope.userDirs, (dir) => dir.path);
    // No PS5 game lives inside a recompiled or ported game's install, wherever it is watched from.
    const kytyOptions = kytyps5.excludingOtherSources(() => configuredDirs.map((dir) => dir.path));
    for (let dir of userDirs) {
      // Per directory, not around the loop: one scanner throwing on one folder used to abandon every
      // folder after it, across every emulator source, with a single line in the log.
      try {
        debug.log(`[userdir] ${dir.path}`);

        // Scanned once with the default root below, so one folder is never listed twice.
        if (source.runeUplay && runeUplay.resolveAchievementsRoot(dir.path)) runeUplayFolders.push(dir.path);
      } catch (err) {
        debug.log(`[userdir] ${dir.path} could not be checked for RUNE Uplay: ${scanError(err)}`);
      }
    }
    // The folders are walked a few at a time, then merged in Settings order: the first one wins a duplicate.
    const scannedFolders = await mapLimit(userDirs, WATCHED_FOLDER_CONCURRENCY, (dir) => scanWatchedFolder(dir.path, source, kytyOptions));
    for (const [index, dir] of userDirs.entries()) if (scannedFolders[index].appidRoot) additionalSearch.push(dir.path);
    data = mergeWatchedFolders(data, scannedFolders.map(({ games }) => games));
    const libraryPorts = walkFolders ? entriesNotIn(data, await libraryPortGames(source, configuredDirs.map((dir) => dir.path), scope)) : [];
    if (libraryPorts.length > 0) debug.log(`-> recompiled ports in game libraries added (${libraryPorts.length})`);
    data = data.concat(libraryPorts);
    // Every port RecompLauncher or Quiver installed, wherever its library is: no folder to add by hand.
    const watched = configuredDirs.map((dir) => dir.path);
    const launcherPorts = walkFolders && !scope ? launcherGames(source, watched) : [];
    if (launcherPorts.length > 0) debug.log(`-> port launcher installs added (${launcherPorts.length})`);
    data = data.concat(entriesNotIn(data, launcherPorts));
  } catch (err) {
    debug.log(err);
  }

  mark('userdir');

  //Goldberg SocialClub Emulator - %APPDATA%\Goldberg SocialClub Emu Saves is auto-scanned like the
  //other known emulator roots, even when the user never added it to Settings.
  if (!scope && source.socialClub) {
    try {
      const scanned = (await Promise.all(socialclub.defaultRoots().map((root) => socialclub.scan(root)))).flat();
      // Kept until the end of the scan: the emulator's save that replaces it is read later.
      scanned.push(...socialclub.razorRoots().flatMap((root) => socialclub.scanRazor(root)));
      const extra = entriesNotIn(data, scanned);
      if (extra.length > 0) {
        data = data.concat(extra);
        debug.log(`-> Goldberg SocialClub (APPDATA) data added (${extra.length})`);
      }
    } catch (err) {
      debug.error(err);
    }
  }

  mark('socialClub');

  //FINAL FANTASY VII (2013) writes achievement.dat beside its saves in Documents\FINAL FANTASY VII.
  //That folder is auto-scanned like the other known locations, so nobody has to add it by hand.
  if (!scope && source.steamEmu) {
    try {
      const have = new Set(data.map((g) => `${g.source}:${g.appid}`));
      for (const root of ff7.defaultRoots()) {
        const extra = ff7.scan(root).filter((g) => !have.has(`${g.source}:${g.appid}`));
        if (extra.length === 0) continue;
        extra.forEach((g) => have.add(`${g.source}:${g.appid}`));
        data = data.concat(extra);
        debug.log('-> FINAL FANTASY VII (2013) (Documents) data added');
      }
    } catch (err) {
      debug.log(err);
    }
  }

  mark('ff7');

  //Recompiled ports keep their unlocks in the user's profile, and Quiver records where it put them.
  if (!scope && source.pcports) {
    try {
      const have = new Set(data.map((g) => `${g.source}:${g.appid}`));
      const extra = recompPorts.knownEntries().filter((g) => !have.has(`${g.source}:${g.appid}`));
      if (extra.length > 0) {
        data = data.concat(extra);
        debug.log(`-> recompiled ports (profile, Quiver) data added (${extra.length})`);
      }
    } catch (err) {
      debug.log(err);
    }
  }

  mark('recompPorts');

  //ReXGlue recompilations write Documents\<game>\achievements\<titleid>.toml unless the game moves it.
  if (!scope && source.x360recomp !== false) {
    try {
      // A known port still waiting for its list gives way to the list found here.
      const merged = x360Recomp.mergeRecords(data, x360Recomp.scanDocuments());
      if (merged.changed > 0) {
        data = merged.records;
        debug.log(`-> Xbox 360 recompilation (Documents) data added (${merged.changed})`);
      }
    } catch (err) {
      debug.log(err);
    }
  }

  // A patched Steam copy nobody added as a folder: Steam's own record says where the game is.
  if (!scope) {
    for (const { patchedGame, ...reader } of Object.values(SOURCE_READERS)) {
      if (!patchedGame || !isSwitchedOn(reader, source) || data.some((g) => g.appid === patchedGame.APPID)) continue;
      try {
        const found = patchedGame.knownInstallRoots().flatMap((root) => patchedGame.scan(root));
        if (found.length > 0) {
          data = data.concat(found.slice(0, 1));
          debug.log(`-> ${found[0].source} (Steam install) data added`);
        }
      } catch (err) {
        debug.log(err);
      }
    }
  }

  // GTA VI: Meritline's progress in %LOCALAPPDATA%, whatever folder the runtime sits in, or a runtime a launcher installed.
  if (!scope && source.markerpatch && !data.some((g) => g.appid === meritline.APPID)) {
    try {
      const found = meritline.scan(appHosts());
      if (found.length > 0) {
        data = data.concat(found);
        debug.log('-> Meritline data added');
        // As with Steam's, the larger of the two counters is kept.
        const played = meritline.ownPlaytime(appHosts());
        if (played && (await require('./playtime.js').seedFromSteam(meritline.APPID, played))) debug.log('[meritline] playtime advanced from the runtime that counted it');
      }
    } catch (err) {
      debug.log(err);
    }
  }

  // RecompLauncher's own achievements, for the recomps no reader above reads from their own files; the
  // others keep the launcher's copy beside theirs, a scoped scan included or its games would lose it.
  if (source.pcports) {
    try {
      const launched = recompAchievements.scan();
      data = switchPorts.withoutLaunchedPorts(data, launched);
      const kept = recompAchievements.withoutNativeDuplicates(launched, data);
      if (!scope) await carryPortPlaytime(launched.filter((record) => !kept.includes(record)), data);
      data = recompAchievements.withLauncherCopies(data, launched);
      const extra = scope ? [] : entriesNotIn(data, kept);
      if (extra.length > 0) {
        data = data.concat(extra);
        debug.log(`-> RecompLauncher achievements data added (${extra.length})`);
      }
    } catch (err) {
      debug.log(err);
    }
  }

  if (!scope) data = await foldGta6Runtimes(data, { create: Boolean(source.markerpatch) });

  // A recompiled game's folder is claimed, or the unconfigured scan lists it a second time as an
  // executable with no achievements.
  for (const g of data) for (const dir of askReader(g, 'claimedDirs', [])) if (dir) _claimedDirs.add(path.resolve(dir).toLowerCase());

  mark('x360recomp');

  //ShadPS4 stores trophies in %APPDATA%/shadPS4 regardless of where the .exe lives - auto-scan that
  //known location (on every host, and the Flatpak build's on Linux) so the user doesn't have to add
  //it as a watched folder. De-dupe against anything the watched-folder pass already found (portable
  //installs that keep game_data next to the binary).
  if (!scope && source.shadps4) {
    try {
      const roots = [...new Set([...hostPaths('APPDATA', 'shadPS4'), ...xdgAppDirs('shadps4')])];
      const known = (await Promise.all(roots.map((dir) => shadps4.scan(dir)))).flat();
      const extra = entriesNotIn(data, known);
      if (extra.length > 0) {
        data = data.concat(extra);
        debug.log(`-> ShadPS4 (APPDATA) data added (${extra.length})`);
      }
    } catch (err) {
      debug.log(err);
    }
  }

  mark('shadps4');

  // Switch games on Ryujinx or the yuzu family, scored with TrophyNX's lists (fetched at most daily).
  if (!scope && source.switchEmu) {
    try {
      await switchEmuLists.refresh({ log: (line) => debug.log(line) });
      const extra = entriesNotIn(data, switchEmu.scan({ extraDirs: watchedPaths, readDirectory: (dir) => dirCache.readdir(dir) }));
      if (extra.length > 0) {
        data = data.concat(extra);
        debug.log(`-> Switch emulator data added (${extra.length})`);
      }
    } catch (err) {
      debug.log(err);
    }
  }

  // Switch games recompiled for PC: the same lists, on the cards found above.
  data = switchPorts.attach(data, { enabled: Boolean(source.switchEmu), log: (line) => debug.log(line) });

  mark('switchEmu');
  if (source.steamEmu) {
    try {
      data = data.concat(await steam.scan(additionalSearch));
    } catch (err) {
      debug.error(err);
    }
  }

  mark('steamEmu');

  if (!scope && source.greenLuma) {
    try {
      data = data.concat(await greenluma.scan());
    } catch (err) {
      debug.error(err);
    }
  }

  mark('greenLuma');

  // Games left out because they sit in a Steam library the user hid; the account library must not
  // bring them back as owned.
  let steamHiddenAppids = new Set();
  if (!scope && source.legitSteam > 0) {
    try {
      let legit = await steam.scanLegit(source.legitSteam, steamAccFilter);
      let localInstalls;
      let localInstallsScanned = false;
      try {
        localInstalls = await steam.scanLocalInstalls();
        localInstallsScanned = true;
      } catch (err) {
        debug.log(`[steam] local install scan failed => ${err}`);
      }
      if (localInstallsScanned) {
        const reconciled = steam.reconcileLocalInstalls(legit, localInstalls, { installedOnly: source.legitSteam == 1 });
        const { attached, corrected } = reconciled;
        if (corrected > 0 && reconciled.records.length < legit.length) debug.log(`[steam] left out ${legit.length - reconciled.records.length} game(s) the registry calls installed but Steam has no install for`);
        legit = reconciled.records;
        if (attached > 0) debug.log(`[steam] linked ${attached} installed game(s) to their Steam install folders`);
        if (corrected > 0) debug.log(`[steam] corrected ${corrected} stale "installed" registry flag(s) with no matching on-disk install`);
      }
      const { kept, hidden } = steam.dropHiddenLibraryGames(legit, localInstalls, source.steamHiddenLibraries);
      if (hidden.size > 0) debug.log(`[steam] left out ${hidden.size} game(s) installed in a hidden Steam library`);
      steamHiddenAppids = hidden;
      data = data.concat(kept);
    } catch (err) {
      debug.error(err);
    }
  }

  // What the local Steam client knows stops at the games it has touched. With an account connected,
  // the rest of the library can be listed too - opt-in, because it turns a 115-game scan into a
  // 667-game one and every added game has to resolve its schema and artwork the first time.
  // Only under "owned": every game it adds is one this PC has not installed, so under "installed"
  // it used to bring the whole account back.
  if (!scope && wantsSteamAccountLibrary(source)) {
    try {
      const loaded = await loadSteamAccountLibrary();
      if (!loaded) debug.log('[steam] account library requested but no Steam account is connected');
      else {
        data = data.concat(
          await steam.scanAccountLibrary(loaded.library, {
            includeOwned: source.steamAccountOwned === true,
            includeFamily: source.steamAccountFamily === true,
            known: [...data.map((record) => record && record.appid), ...steamHiddenAppids],
            steamid: loaded.steamid,
            steamAccFilter,
          })
        );
      }
    } catch (err) {
      // The account library only ever ADDS games. Losing it costs the not-installed-here part of
      // the list, never the local scan that just ran.
      debug.log(`[steam] account library unavailable => ${err}`);
    }
  }

  mark('legitSteam');

  if (!scope && source.lumaPlay) {
    //Lumaplay (emulated/cracked Ubisoft - the actual point of this source toggle)
    try {
      data = data.concat(await uplay.scan());
    } catch (err) {
      debug.error(err);
    }

    // uplay.scanLegit() (legit Ubisoft Connect cache) is intentionally NOT called here: legit Ubisoft
    // Connect exposes no local unlock-state, so those entries always resolve to root = {} (see
    // getAchievements 'uplay' branch) and would show as permanent 0% clutter for games the user owns
    // legitimately. The "Émulateur Ubisoft Connect" toggle is for emulated saves only.
  }
  if (!scope && source.runeUplay) {
    // RUNE's Ubisoft emulator keeps its saves in Documents, so no folder has to be added. A folder
    // the user added goes through the same call: a file reached twice is listed once.
    try {
      data = data.concat(runeUplay.scan([...runeUplay.defaultRoots(), ...runeUplayFolders]));
    } catch (err) {
      debug.error(err);
    }
  } else if (scope && runeUplayFolders.length > 0) {
    try {
      data = data.concat(runeUplay.scan(runeUplayFolders));
    } catch (err) {
      debug.error(err);
    }
  }

  mark('lumaPlay');

  // Read once: gog.scan skips these ids, and they are added after gogOfficial's records below.
  let universeLanRepaired = [];
  if (!scope && source.gogOfficial > 0) {
    try {
      universeLanRepaired = gogUniverseLan.scan({ userDataPath: _userDataPath || userDataDir() });
    } catch (err) {
      debug.error(err);
    }
  }

  if (!scope && source.gog) {
    try {
      // A recorded id the folder no longer gives holds only the template copied there, not a save.
      const skipUniverseLanIds = universeLanRepaired.flatMap((record) => [record.data.gogAppId, record.data.recordedGogAppId].filter(Boolean));
      data = data.concat(await gog.scan({ skipUniverseLanIds }));
    } catch (err) {
      debug.error(err);
    }
  }

  mark('gog');

  //GOG Galaxy official (legit client data - schema, unlocks and rarity read from Galaxy's SQLite)
  // 1 = installed on this PC, 2 = every game Galaxy has play data for, installed or not,
  // 3 = that plus every game of the GOG account connected in Settings > Accounts.
  if (!scope && source.gogOfficial > 0) {
    try {
      const galaxy = await gogOfficial.scan();
      data = data.concat(source.gogOfficial == 1 ? gogOfficial.keepInstalled(galaxy) : galaxy);
    } catch (err) {
      debug.error(err);
    }
  }
  if (!scope && Number(source.gogOfficial) === 3) {
    try {
      data = data.concat(gogAccount.scan({ root: _userDataPath || userDataDir() }));
    } catch (err) {
      debug.error(err);
    }
  }

  // GOG UniverseLAN-repaired installs (no real Galaxy client data): added right after gogOfficial's
  // scan so, when both exist for the same GOG product id, gogOfficial's richer record is always the
  // consolidateDiscoveryList merge target - order-independent with respect to how long either scan
  // takes, since this is a fixed await sequence, not a race.
  data = data.concat(universeLanRepaired);

  mark('gogOfficial');

  //Ubisoft official (legit client data - spool unlock state + cached achievements archive)
  // 1 = installed on this PC, 2 = every game the Ubisoft app keeps achievement data for,
  // 3 = that plus every game of the Ubisoft account connected in Settings > Accounts.
  if (!scope && ubisoftSourceLevel(source) > 0) {
    try {
      // A Steam purchase that launches Ubisoft Connect is an owned Steam game, so "don't display
      // official Steam games" has to hide it too, even though its achievement data comes from Ubisoft.
      const ubisoft = ubisoftOfficial.partitionBySteamFilter(ubisoftOfficial.scanLevel(ubisoftSourceLevel(source)), source.legitSteam > 0);
      if (ubisoft.hidden.length > 0) {
        debug.log(`-> ${ubisoft.hidden.length} Ubisoft entrie(s) hidden: Steam purchases, and official Steam games are disabled`);
      }
      data = data.concat(ubisoft.kept);
    } catch (err) {
      debug.error(err);
    }
  }

  mark('ubisoftOfficial');

  //Epic official (installed Epic games - public localized schema + rarity; unlocks when connected)
  // 0 none, 1 only what is installed here, 2 everything the account owns.
  if (!scope && source.epicOfficial > 0) {
    try {
      const installed = epicOfficial.scan();
      data = data.concat(installed);
      if (source.epicOfficial > 1) {
        data = data.concat(await epicOfficial.scanOwned(new Set(installed.map((entry) => String(entry.appid)))));
      }
    } catch (err) {
      debug.error(err);
    }
  }

  mark('epicOfficial');

  if (!scope && source.epic) {
    try {
      data = data.concat(await epic.scan());
    } catch (err) {
      debug.error(err);
    }
  }

  mark('epic');

  if (!scope && source.ea && String(source.ea) !== '0') {
    try {
      // Read through the memo so a game the EA account import adds moves the scan fingerprint.
      const eaCache = ea.cacheRoot();
      if (eaCache && fs.existsSync(eaCache)) dirCache.readdir(eaCache);
      const eaGames = await ea.scan({ scanLocalInstalls: steam.scanLocalInstalls });
      // "Installed" keeps the games whose folder is on this PC; "owned" adds the account's others.
      data = data.concat(String(source.ea) === '1' ? eaGames.filter((g) => g.data && g.data.gameDir) : eaGames);
    } catch (err) {
      debug.error(err);
    }
  }

  mark('ea');

  //Rockstar Games Launcher official (titles from the registry; list from the Steam release)
  // 0 none, 1 only what is installed here, 2 adds what the connected account played on this PC.
  if (!scope && Number(source.rockstarOfficial) > 0) {
    const connected = fs.existsSync(rockstarAuth.authFile(_userDataPath || userDataDir()));
    data = data.concat(rockstarOfficial.scan(undefined, { played: connected && Number(source.rockstarOfficial) > 1 }));
  }

  mark('rockstarOfficial');

  //Xbox PC (Game Pass / Microsoft Store / Online-Fix) - local installs + imported Xbox Network cache.
  // 0 none, 1 only what is installed here, 2 everything the account owns (the imported library).
  if (!scope && source.xboxPc > 0) {
    try {
      const xboxPc = require(path.join(appPath, 'xboxPc.js'));
      xboxPc.setUserDataPath(_userDataPath || userDataDir());
      // Read through the memo so an import moves the scan fingerprint, as for RetroAchievements.
      fs.mkdirSync(xboxPc.cacheRoot(), { recursive: true });
      dirCache.readdir(xboxPc.cacheRoot());
      // 3 also lists the games played on an Xbox console.
      for (const titleId of source.xboxPc > 1 ? xboxPc.listCachedTitles() : []) {
        if (Number(source.xboxPc) !== 3 && xboxPc.cachedTitleIsConsole(titleId)) continue;
        // The name carries the record, so the dedupe below can tell that this is the same game
        // another source already found: a titleId lines up with no appid anywhere.
        const title = xboxPc.cachedTitleName(titleId);
        const titleSource = xboxPc.cachedTitleSource(titleId);
        // An Xbox 360 list is not the PC release's, so it is never matched to one by name.
        data.push({ appid: titleId, name: title, source: titleSource, data: { type: 'xboxPc', title: titleSource === xboxPc.XBOX_360_SOURCE ? '' : title } });
      }
      // Locally discovered installs (fs-only scan; Appx enumeration is reserved for the import action).
      const installed = await xboxPc.discoverXboxPcInstallations({ skipAppx: true });
      const known = new Set(data.filter((g) => g.data && g.data.type === 'xboxPc').map((g) => String(g.appid)));
      for (const inst of installed) {
        if (inst.titleId && !known.has(String(inst.titleId))) {
          const exeCandidate =
            inst.executable && inst.installLocation
              ? path.isAbsolute(inst.executable)
                ? inst.executable
                : path.join(inst.installLocation, inst.executable)
              : '';
          data.push({
            appid: inst.titleId,
            name: inst.title,
            source: xboxPc.XBOX_PC_SOURCE,
            data: {
              type: 'xboxPc',
              gameDir: inst.installLocation,
              executable: inst.executable,
              exe: exeCandidate && fs.existsSync(exeCandidate) ? exeCandidate : null,
              exeAuthoritative: !!(exeCandidate && fs.existsSync(exeCandidate)),
              aumid: inst.aumid,
            },
          });
          known.add(String(inst.titleId));
        }
      }
    } catch (err) {
      debug.log(err);
    }
  }

  mark('xboxPc');

  // RetroAchievements: the games imported from the account. Never merged by name with another
  // source - a Mega Drive set and a Steam re-release of the same title are different games.
  if (!scope && source.retroAchievements) {
    try {
      const retroAchievements = require(path.join(appPath, 'retroAchievements.js'));
      retroAchievements.setUserDataPath(_userDataPath || userDataDir());
      // Read through the memo so the root joins the scan fingerprint: a game imported or added by
      // the Watchdog moves its mtime, and the next start rescans instead of reusing the library.
      // Created up front, since a folder missing at scan time is not in the fingerprint at all.
      fs.mkdirSync(retroAchievements.cacheRoot(), { recursive: true });
      dirCache.readdir(retroAchievements.cacheRoot());
      // The ROM each game was played from, when RetroArch's playlists know it: the folder becomes the
      // game's install folder, so it reads as installed and "Open the game folder" works.
      const titles = retroAchievements.listCachedTitles();
      const retroArch = require(path.join(appPath, 'retroArchLibrary.js'));
      const romEntries = titles.length ? retroArch.readEntries() : [];
      for (const appid of titles) {
        const title = retroAchievements.cachedTitleName(appid);
        const schema = retroAchievements.readSchema(retroAchievements.normalizeGameId(appid));
        const rom = romEntries.length ? retroArch.findRom(romEntries, { title, console: schema && schema.console }) : null;
        const install = rom ? { romPath: rom.romPath, installed: true } : {};
        data.push({ appid, name: title, source: retroAchievements.SOURCE, data: { type: retroAchievements.DATA_TYPE, title, ...install } });
      }
    } catch (err) {
      debug.log(err);
    }
  }

  mark('retroAchievements');

  // PlayStation Network: the account's trophy lists, imported like the RetroAchievements games and
  // never merged by name either - a PS4 list and a PC achievement set unlock separately.
  if (!scope && source.psnLibrary) {
    try {
      const psnLibrary = require(path.join(appPath, 'psnLibrary.js'));
      psnLibrary.setUserDataPath(_userDataPath || userDataDir());
      // Read through the memo so an import moves the scan fingerprint, as for RetroAchievements.
      fs.mkdirSync(psnLibrary.cacheRoot(), { recursive: true });
      dirCache.readdir(psnLibrary.cacheRoot());
      for (const appid of psnLibrary.listCachedTitles()) {
        const title = psnLibrary.cachedTitleName(appid);
        data.push({ appid, name: title, source: psnLibrary.SOURCE, data: { type: psnLibrary.DATA_TYPE, title } });
      }
    } catch (err) {
      debug.log(err);
    }
  }

  mark('psnLibrary');

  // Xbox 360 profiles imported over FTP (x360ConsoleFtp.js) sit under userData, outside the Folders
  // list; a copy also listed there is kept once. Follows the Xenia switch, like a copied profile.
  if (!scope && source.xenia) {
    try {
      const root = x360Profile.importedRoot(_userDataPath || userDataDir());
      // Read through the memo so an import moves the scan fingerprint, as for RetroAchievements.
      fs.mkdirSync(root, { recursive: true });
      for (const entry of dirCache.readdir(root) || []) if (entry.isDirectory()) dirCache.readdir(path.join(root, entry.name));
      const extra = entriesNotIn(data, x360Profile.scan(root));
      if (extra.length > 0) {
        data = data.concat(extra);
        debug.log(`-> Xbox 360 console profile data added (${extra.length})`);
      }
    } catch (err) {
      debug.log(err);
    }
  }

  mark('x360Console');

  // The folders copied off a Switch over FTP (trophynxConsoleFtp.js) sit under userData; a
  // game also on a card in the Folders list stays one entry, read from the copy written last.
  if (!scope && source.trophynx) {
    try {
      const root = trophynx.importedRoot(_userDataPath || userDataDir());
      // Read through the memo so an import moves the scan fingerprint, as for RetroAchievements.
      fs.mkdirSync(root, { recursive: true });
      for (const dataDir of trophynx.findDataDirs(root)) for (const sub of ['', 'unlocks', 'overlay']) dirCache.readdir(path.join(dataDir, sub));
      for (const dataDir of greeny.findDataDirs(root)) for (const sub of ['', ...greeny.FOLDERS]) dirCache.readdir(path.join(dataDir, sub));
      const before = data.length;
      data = greeny.mergeNewest(trophynx.mergeNewest(data, trophynx.scan(root)), greeny.scan(root));
      if (data.length > before) debug.log(`-> Switch console data added (${data.length - before})`);
    } catch (err) {
      debug.log(err);
    }
  }

  mark('switchConsole');

  // Before anything looks a numeric id up on Steam: a companion program's own number is on no store.
  data = companionList.claimRecords(data);

  //Installed Goldberg/GBE games never launched yet (no %APPDATA% save folder). Runs last so it can
  //dedupe against every other source by appid.
  if (source.steamEmu && walkFolders) {
    try {
      data = data.concat(await scanInstalledGoldbergGames(data, scope));
    } catch (err) {
      debug.error(err);
    }
    mark('goldbergInstalls');

    // Installed games with no usable appid (no steam_appid.txt/steam_settings): surface them anyway so
    // they show in the app and can be right-clicked (Install GBE Fork, etc.). Runs after the Goldberg
    // scan so _claimedDirs is populated and these don't duplicate appid-identified installs.
    try {
      let exeEntries = [];
      try {
        const exeList = require(path.join(appPath, 'exeList.js'));
        exeEntries = await exeList.list();
      } catch {
        /* no exeList yet */
      }
      let manualEntries = [];
      try {
        manualEntries = manualGames.list();
      } catch {
        /* no manual games yet */
      }
      const linkedExes = claimedInstallExes({ exeEntries, manualEntries });
      const unconfigured = await scanUnconfiguredInstalls(linkedExes, scope, exeListSteamAppids(exeEntries));
      mark('unconfiguredScan');
      // Resolve unconfigured entries before concurrent game loading so installed detection sees gameDir.
      let added = 0,
        merged = 0;
      // SteamFix folders of installs named by their title, handed to the Watchdog like the scan's scene saves.
      const steamFixScenes = new Map();
      for (const u of unconfigured) {
        if (u.data && u.data.runeEpic && u.data.epicAppName) {
          try {
            const epicGame = await epicOfficial.resolveInstalledApp(u.data.epicAppName);
            if (epicGame) {
              const official = {
                appid: epicGame.namespace,
                name: epicGame.title,
                source: 'epic-official',
                data: {
                  type: 'epicOfficial',
                  namespace: epicGame.namespace,
                  catalogItemId: epicGame.catalogItemId,
                  appName: epicGame.appName,
                  title: epicGame.title,
                  artwork: epicGame.artwork,
                  gameDir: u.data.gameDir,
                  exe: u.data.exe,
                  exeAuthoritative: true,
                  runeEpic: true,
                  epicAppName: u.data.epicAppName,
                },
              };
              data.push(official);
              added++;
              debug.log(`[unconfigured-scan] resolved RUNE Epic AppName ${u.data.epicAppName} to ${epicGame.title}`);
              continue;
            }
          } catch (err) {
            debug.log(`[unconfigured-scan] RUNE Epic metadata lookup failed for ${u.data.epicAppName}: ${scanError(err)}`);
          }
        }
        const picked = exeEntries.find((e) => e && String(e.appid) === String(u.appid));
        const port = portRecordOwning(data, (picked && picked.exe) || (u.data && u.data.exe));
        if (port) {
          debug.log(`[unconfigured-scan] "${u.name}" promoted to a ${port.source} record: its executable is its port's`);
          continue;
        }
        let real = null;
        let resolved = null;

        // Ubisoft/uPlay install (Goldberg Uplay R2 territory - no steam_api.dll to look at). Identify it
        // against the deterministic map first, then the automatic Steam catalog resolver, and promote
        // it to its Steam appid: the game then gets its title, art, schema and global percentages from
        // the ordinary Steam pipeline, with unlocks read from GSE Saves\<steamAppid>, where the repair redirects them.
        if (u.data && uplayR2.isUbisoftInstall(u.data.gameDir) && uplayR2.hasEmulatorEvidence(u.data.gameDir)) {
          u.source = 'Uplay R2';
          u.data.uplayR2 = true;
          u.data.system = 'uplay';
          const mapping = await resolveUplayR2Mapping(u);
          if (!mapping) {
            data.push(u); // keep it visible; the Uplay R2 fix can still be run on it manually
            added++;
            debug.log(`[unconfigured-scan] Ubisoft install "${u.name}" has no safe automatic Steam match - left unconfigured`);
            continue;
          }
          const known = data.find((g) => String(g.appid) === String(mapping.steam_appid));
          if (known) {
            if (!known.data || typeof known.data !== 'object') known.data = {};
            if (!known.data.gameDir) known.data.gameDir = u.data.gameDir;
            if (!known.data.exe) known.data.exe = u.data.exe;
            known.data.uplayR2 = true;
            known.data.system = 'uplay';
            merged++;
          } else {
            data.push({
              appid: String(mapping.steam_appid),
              source: 'Uplay R2',
              data: {
                type: 'file',
                path: goldbergSaveFolder('gbe', mapping.steam_appid, u.data.gameDir),
                gameDir: u.data.gameDir,
                exe: u.data.exe,
                uplayR2: true,
                system: 'uplay',
                hasSteamApiDll: false,
              },
            });
            added++;
          }
          // Also read the emulator's own save location for loaders that ignore redirection.
          data.push({
            appid: String(mapping.steam_appid),
            source: 'Uplay R2',
            data: {
              type: 'uplayR2',
              path: '',
              uplayId: String(mapping.uplay_id || ''),
              gameDir: u.data.gameDir,
              exe: u.data.exe,
              uplayR2: true,
              system: 'uplay',
            },
          });
          debug.log(`[unconfigured-scan] Ubisoft install "${u.name}" (${mapping.matchedName}) mapped to Steam appid ${mapping.steam_appid} (${mapping.steam_name})`);
          continue;
        }

        const hasLocalSteamEvidence = !!(u.data && (u.data.hasSteamApiDll || u.data.steamSettings));
        try {
          if (u.data && u.data.statedAppid) resolved = { appid: u.data.statedAppid, matchedName: 'exeList or SteamFix.ini' };
          else if (hasLocalSteamEvidence) resolved = await resolveUnconfiguredSteamAppid(u);
          if (resolved) real = data.find((g) => String(g.appid) === String(resolved.appid));
        } catch {
          /* no match - keep as unconfigured */
        }
        const steamFix = resolved ? userDir.steamFixSaveDir(u.data.gameDir) : null;
        if (steamFix) steamFixScenes.set(u.data.gameDir, { dir: path.resolve(steamFix.path), appid: String(resolved.appid), source: steamFix.source });
        if (real) {
          if (real.data) {
            if (!real.data.gameDir) real.data.gameDir = u.data.gameDir;
            if (!real.data.exe) real.data.exe = u.data.exe;
            if (u.data.hasSteamApiDll) real.data.hasSteamApiDll = true;
            if (steamFix && real.data.type === 'file' && steam.goldbergSaveWins(steamFix.path, real.data.path)) {
              real.data.path = steamFix.path;
              real.source = steamFix.source;
            }
          }
          merged++;
          debug.log(`[unconfigured-scan] matched "${u.name}" (${resolved.matchedName}) to existing appid ${resolved.appid}`);
        } else if (resolved) {
          // findAppidByName only returns confident exact/strong-token matches. Promote that detected
          // game even when steam_api is entirely absent: the full setup must be able to seed the
          // architecture-matching GSE DLL, not require the file it is responsible for creating.
          data.push({
            appid: String(resolved.appid),
            source: steamFix ? steamFix.source : 'GBE Fork',
            data: {
              type: 'file',
              path: steamFix ? steamFix.path : goldbergSaveFolder('gbe', resolved.appid, u.data.gameDir),
              steamSettings: path.join(u.data.gameDir, 'steam_settings'),
              gameDir: u.data.gameDir,
              exe: u.data.exe,
              hasSteamApiDll: !!u.data.hasSteamApiDll,
              needsSchema: !steamFix,
            },
          });
          merged++;
          debug.log(`[unconfigured-scan] promoted "${u.name}" (${resolved.matchedName}) to appid ${resolved.appid}`);
        } else {
          data.push(u);
          added++;
        }
      }
      data = await foldGta6Installs(data, { create: Boolean(source.markerpatch) });
      if (steamFixScenes.size > 0) recordSceneSaves(steamFixScenes);
      if (added + merged > 0) {
        debug.log(`[unconfigured-scan] surfaced ${added} install(s) without an appid, merged ${merged} into already-known appid(s)`);
      }
    } catch (err) {
      debug.error(err);
    }
  }

  mark('unconfiguredResolve');

  if (!scope) {
    try {
      for (const entry of manualGames.list()) {
        const port = portRecordOwning(data, entry.exe);
        if (port) {
          debug.log(`[manual-games] "${entry.title}" promoted to a ${port.source} record: ${entry.exe} is its port's`);
          continue;
        }
        let storeAppId = /^\d+$/.test(entry.storeAppId) ? entry.storeAppId : '';
        const isConsole = /playstation|xbox|nintendo|switch/i.test(String(entry.platform || ''));
        const repaired = takeUniverseLanInstall(data, entry.exe);
        // GOG's own id says which game this is better than the title does.
        if (!storeAppId && repaired) {
          try {
            storeAppId = String((await gog.steamIdForGogId(repaired.gogAppId)) || '');
          } catch (err) {
            debug.log(`[manual-games] no Steam release looked up for GOG id ${repaired.gogAppId}: ${err.message || err}`);
          }
        }
        // The AppID field is optional and most people leave it empty, so the title is the only
        // thing left to go on. Resolved exactly the way the card's schema is resolved further
        // down, so a manual entry cannot end up listing achievements it can never fill in. Asked
        // only while there is still an unclaimed save folder to gain, since it can reach Steam.
        if (!storeAppId && !isConsole && data.some((record) => record && record.data && recordIs(record.data.type, 'manualAdopts'))) {
          storeAppId = await manualSteamAppid(entry.title);
          if (storeAppId) debug.log(`[manual-games] "${entry.title}" resolved to Steam AppID ${storeAppId} by name`);
        }
        const record = {
          appid: entry.id,
          name: entry.title,
          source: 'Manual',
          steamappid: storeAppId || undefined,
          data: {
            type: 'manual',
            gameDir: path.dirname(entry.exe),
            exe: entry.exe,
            exeAuthoritative: true,
            platform: entry.platform,
            storeAppId: storeAppId || entry.storeAppId,
          },
        };
        data.push(record);
        const adopted = adoptManualSaveSources(data, record, storeAppId);
        if (adopted.length > 0) {
          debug.log(`[manual-games] "${entry.title}" took over ${adopted.length} save source(s) found under Steam AppID ${storeAppId}`);
        }
        if (repaired) {
          data.push(universeLanSaveOf(record, repaired));
          debug.log(`[manual-games] "${entry.title}" took over the UniverseLAN save of GOG id ${repaired.gogAppId}`);
        }
      }
    } catch (err) {
      debug.log(`[manual-games] could not load entries: ${err.message || err}`);
    }
  }

  mark('manual');

  // After every other source: a game found by its install reads its own save, this copy only once that is gone.
  if (!scope && source.importCache) {
    try {
      const found = new Set(data.filter((record) => !lostRememberedSave(record)).flatMap((record) => [record.appid, record.steamappid, record.data && record.data.listId]).filter(Boolean).map(String));
      // The other id of a game found here is not a game of its own.
      const links = shortcutSaveIds.read(shortcutSaveIds.idsFile(userDataDir()));
      const isShown = (id) => found.has(id) || found.has(shortcutSaveIds.appidFor(links, id));
      data = data.concat((await watchdogCache().scan()).filter((record) => !isShown(String(record.appid))));
    } catch (err) {
      debug.error(err);
    }
  }

  mark('importCache');

  // The Watchdog's copy of a game AW never showed with unlocks makes no card, so it hides none.
  const makesCard = ({ appid, data }) => !data || data.type !== 'cached' || rememberedGames.isRecorded(_userDataPath || userDataDir(), appid);
  data = rockstarOfficial.dropPlayedElsewhere(data, makesCard);
  data = await dropSteamOwnedRecords(data, source.legitSteam > 0);

  mark('dropSteamOwned');

  if (!scope) data = await addSteamStatsForEmptyOnlineFix(data);
  if (!scope) data = await addSteamStatsForLuaGames(data);

  data = consolidateDiscoveryList(socialclub.dropRazorStandIns(data));

  mark('consolidate');

  try {
    const isRemoved = blacklist.excludes(await blacklist.get(), claimsFolder);
    data = data.filter((record) => !isRemoved(record));
  } catch (err) {
    debug.error(err);
  }

  mark('blacklist');

  return data;
}

// A list a later scan gets back from an account or a store, never from a folder that can go, is not remembered.
const isRemembered = (type) => !recordIs(type, 'official') && !recordIs(type, 'accountLibrary') && !recordIs(type, 'readAgain');

const isRememberedGame = (appid, game) => game.achievement.unlocked > 0 && rememberedGames.isRecorded(_userDataPath || userDataDir(), appid.appid);

// A game AW showed with unlocks, found by its install alone: its save folder holds no save any more.
function lostRememberedSave(record) {
  const data = (record && record.data) || {};
  // Greeny's file can come back cut short: what AW saw unlocked is read beside it.
  if (data.type === greeny.TYPE) return rememberedGames.isRecorded(_userDataPath || userDataDir(), record.appid);
  if (data.type !== 'file' || data.uplayR2 || !rememberedGames.isRecorded(_userDataPath || userDataDir(), record.appid)) return false;
  return ![data.path, ...(Array.isArray(data.aliasSavePaths) ? data.aliasSavePaths : [])].some((dir) => steam.holdsSaveFile(dir));
}

/*
  "Remember seen unlocks": a game shown with unlocks is noted, with those unlocks. A Steam emulator's
  save is the Watchdog's to follow, yet one it never saw change holds unlocks only the library read.
*/
function rememberSeenGame(option, appid, dataType, game) {
  if (!(option.achievement_source && option.achievement_source.importCache === true)) return;
  if (!dataType || !isRemembered(dataType) || !(game.achievement.unlocked > 0)) return;
  const userDataPath = _userDataPath || userDataDir();
  try {
    rememberedGames.record(userDataPath, appid.appid);
    const tracked = !(Object.hasOwn(SOURCE_READERS, dataType) && SOURCE_READERS[dataType].schema);
    // remember() refuses a number from a source with its own list (GOG, Xbox 360): it would come back as Steam's.
    if (rememberedGames.remember({ userDataPath, lang: option.achievement.lang, appid: appid.appid, game, tracked })) debug.log(`[${appid.appid}] remembered for when its files are gone`);
  } catch (err) {
    debug.log(`[${appid.appid}] could not remember its list and unlocks => ${err}`);
  }
}

/*
  Reading one discovery record's unlock state through its SOURCE_READERS entry. `dataType` is the
  PRIMARY record's type, because a merged game reads every one of its records the way its main
  record is read; an account library is the exception and is dispatched on its own type first.

  Answers the raw unlock map the callers merge into the schema, or NO_RECORD_TO_READ when the record
  carries nothing to read at all.
*/
const NO_RECORD_TO_READ = Symbol('no record to read');

async function readRecordUnlocks(dataType, appid, game, option, helpers) {
  // The Steam account's record and a save folder under the same appid each need their own reader:
  // read the Steam one as a folder and its unlocks vanished behind an empty OnlineFix folder.
  const ownType = appid.data && appid.data.type;
  // The Watchdog's copy joined to an install whose save is gone.
  if (ownType === 'cached' && dataType !== 'cached') return SOURCE_READERS.cached.unlocks(appid);
  // EA numbers its achievements: on another source's tile its unlocks are matched by title.
  if (ownType === 'ea' && dataType !== 'ea') return await ea.unlocksForSchema(appid, (game && game.achievement && game.achievement.list) || []);
  // Before the pairs below, which read a record by its own keys: an account's are not the card's.
  if (appid.data && recordIs(appid.data.type, 'accountLibrary') && dataType !== appid.data.type) {
    if (appid.data.type === 'xboxPc') return SOURCE_READERS.xboxPc.unlocks(appid, { game });
    return await epicOfficial.unlocksForSchema(appid, game.achievement.list, option.achievement.lang, {
      forceRecheck: option.forceAchievementRecheck === true,
    });
  }
  // GreenLuma's registry key and a save folder of the same game: neither reader understands the other's path.
  if (ownType && ownType !== dataType && (ownType === 'reg' || dataType === 'reg')) return readRecordUnlocks(ownType, appid, game, option, helpers);
  if (ownType && ownType !== dataType && (ownType === 'steamAPI' || dataType === 'steamAPI' || ownType === 'runeUplay' || dataType === 'runeUplay')) {
    return readRecordUnlocks(ownType, appid, game, option, helpers);
  }
  // A Switch game on a console and on an emulator: one id, the same list ids, each record read by its own reader.
  if (ownType !== dataType && recordIs(ownType, 'trophynxList') && recordIs(dataType, 'trophynxList')) return readRecordUnlocks(ownType, appid, game, option, helpers);
  // The GOG account's unlocks are keyed like Galaxy's: on a Galaxy tile they are read as they are.
  if (ownType === 'gogAccount' && dataType !== ownType) return SOURCE_READERS.gogAccount.unlocks(appid);
  // No discovery record (e.g. the overlay was opened for an appid that is not in the library):
  // there is no local save to read, so the schema-only game still loads.
  if (!dataType) return {};
  const reader = Object.hasOwn(SOURCE_READERS, dataType) ? SOURCE_READERS[dataType].unlocks : null;
  if (!reader) throw `Unsupported achievement source type "${dataType}" for appid ${appid.appid}`;
  return await reader(appid, { game, option, helpers });
}

/*
  A save folder's unlocks. A merged game reads every one of its records with the primary record's
  reader, and a record from another source can carry no save folder at all (a Ubisoft loader entry
  beside a Steam-emulator save): reading nothing is the right answer there. A manual entry holds no
  save itself, but the emulator folders it took over at discovery are plain Steam-emulator saves.
*/
async function readSaveFolderUnlocks(appid, { game, helpers }) {
  const { readUplayR2Save, warnEmptyAchievementFileOnce } = helpers;
  if (!appid.data || typeof appid.data.path !== 'string' || !appid.data.path) {
    // The manual record itself never has one, so saying so on every scan would only be noise.
    if (!appid.data || appid.data.type !== 'manual') {
      debug.log(`[${appid.appid}] no save folder on the ${describeRecord(appid)} record - nothing to read from it`);
    }
    return NO_RECORD_TO_READ;
  }
  // Saves under a shortcut's own id (see foldShortcutSaves) are the same game's: merged by name.
  const aliasPaths = Array.isArray(appid.data.aliasSavePaths) ? appid.data.aliasSavePaths.filter((dir) => typeof dir === 'string' && dir) : [];
  let fromFile =
    aliasPaths.length > 0
      ? await shortcutSaveIds.readMergedSaves(steam.getAchievementsFromFile, [appid.data.path, ...aliasPaths], {
          isEarned: (entry) => entryState(null, entry, appid.source).state.Achieved,
          timeOf: (entry) => entryState(null, entry, appid.source).state.UnlockTime,
          progressOf: (entry) => Number(entryState(null, entry, appid.source).state.CurProgress) || 0,
        })
      : await steam.getAchievementsFromFile(appid.data.path);
  // The same folder can hold a Steam-emulator save AND a Uplay loader's redirect target
  // ("AchSavePath = GSE Saves\<steamAppid>"). Keys the Uplay side can translate win, since a
  // bare objective id means nothing to the Steam reader.
  if (appid.data.uplayR2) fromFile = { ...fromFile, ...readUplayR2Save(appid, game) };
  // Same redirect, but the loader was not detected this scan - bare digit keys against a
  // single-prefixed schema still translate on their own (see remapBareObjectiveKeys).
  // A folder a hand-added card took over is keyed manual-<hash>; its Steam id is in steamappid.
  else fromFile = remapBareObjectiveKeys(fromFile, game.achievement && game.achievement.list, /^\d+$/.test(String(appid.appid)) ? appid.appid : appid.steamappid);
  // An empty file is a 0% game, not an error - warn instead of throwing.
  if (fromFile.constructor === Object && Object.entries(fromFile).length === 0) warnEmptyAchievementFileOnce(appid.appid, appid.data.path);
  return fromFile;
}

// An account library's module, pointed at this profile's data folder. Loaded on first use only.
function accountLibrary(file) {
  const library = require(path.join(appPath, file));
  library.setUserDataPath(_userDataPath || userDataDir());
  return library;
}

// Steam's own capsule fills a header the source has none of; the name resolves against the app list.
function borrowSteamHeader(game, sid) {
  const borrowed = steamCdnImages(sid);
  game.img.header = borrowed.header;
  game.img.background = game.img.background || borrowed.background;
  game.img.portrait = game.img.portrait || borrowed.portrait;
}

// A store that only says "DLC" without naming the set (Epic) takes the Steam release's set names.
const genericDlcLabel = (entry) => Boolean(entry && entry.dlc === true && entry.category);

async function borrowSteamCategories(game, appid, option) {
  const list = game.achievement && game.achievement.list;
  const borrows = recordIs(appid.data && appid.data.type, 'borrowsCategories') || appid.source === 'epic';
  const ownLabel = (entry) => entry && entry.category && !genericDlcLabel(entry);
  if (!borrows || !Array.isArray(list) || list.length === 0 || list.some(ownLabel)) return;
  try {
    const sid = /^\d+$/.test(String(game.steamappid || '')) ? String(game.steamappid) : await steam.findAppidByName(game.name);
    if (!sid) return;
    const steamGame = await steam.getGameData({
      appID: sid,
      lang: option.achievement.lang,
      fastStart: option.fastStart === true,
      disableAutoRefresh: option.achievement.disableAutoRefresh === true,
    });
    const bare = list.map((entry) => (genericDlcLabel(entry) ? { ...entry, category: undefined } : entry));
    const steamList = steamGame && steamGame.achievement && steamGame.achievement.list;
    let borrowed = steamCategoryBorrow.borrowCategories(bare, steamList);
    // A store list left in English while Steam's is translated is matched on Steam's English titles.
    if (!borrowed && option.achievement.lang !== 'english' && Array.isArray(steamList) && steamList.some((entry) => entry && entry.category)) {
      const englishGame = await steam.getGameData({ appID: sid, lang: 'english', fastStart: option.fastStart === true, disableAutoRefresh: option.achievement.disableAutoRefresh === true });
      borrowed = steamCategoryBorrow.borrowCategories(bare, steamList, { englishSteamList: englishGame && englishGame.achievement && englishGame.achievement.list });
    }
    if (!borrowed) return;
    // An achievement Steam leaves unlabelled keeps the store's own "DLC".
    game.achievement.list = borrowed.map((entry, index) => (entry && !entry.category && genericDlcLabel(list[index]) ? list[index] : entry));
    debug.log(`[${appid.appid}] DLC labels borrowed from Steam ${sid} (${borrowed.filter((entry) => entry && entry.category).length} achievement(s))`);
  } catch (err) {
    debug.log(`[${appid.appid}] no DLC labels from Steam: ${err.message || err}`);
  }
}

async function readManualSchema(appid, { option, appids = [] }) {
  const requestedTitle = appid.name || path.basename(appid.data.exe || '', path.extname(appid.data.exe || ''));
  let steamappid = /^\d+$/.test(String(appid.data.storeAppId || '')) ? String(appid.data.storeAppId) : '';
  // Same answer discovery already settled on, so the schema and the save folders it took over
  // can never end up describing two different games.
  if (!steamappid) steamappid = await manualSteamAppid(requestedTitle);
  let game;
  if (steamappid) {
    try {
      game = await steam.getGameData({
        appID: steamappid,
        lang: option.achievement.lang,
        showHidden: !!option.achievement.showHidden,
        fastStart: option.fastStart === true,
        disableAutoRefresh: option.achievement.disableAutoRefresh === true,
      });
    } catch {
      /* no Steam schema: the entry below is built from community art */
    }
  }
  if (!game) {
    game = await manualPlaceholderGame(appid, requestedTitle);
    // A game only GOG sells: the list is what UniverseLAN has written so far.
    const universeLan = appids.find((record) => record.source === 'UniverseLAN' && record.data.gogAppId);
    if (universeLan) game.achievement = gogUniverseLan.getGameData(universeLan).achievement;
  }
  game.appid = appid.appid;
  game.steamappid = steamappid || undefined;
  game.name = game.name || requestedTitle;
  game.manual = true;
  game.installed = fs.existsSync(appid.data.exe);
  game.gameDir = path.dirname(appid.data.exe);
  game.exe = appid.data.exe;
  game.exeConfident = true;
  game.detailsTitle = game.detailsTitle || portLaunchers.portedGame(game.gameDir) || undefined;
  if (portLaunchers.fromRecompLauncher(game.gameDir)) game.recompLauncher = true;
  const system = manualSystemOf(appid.data.platform);
  if (system) game.system = system;
  return game;
}

function manualSystemOf(platform) {
  const name = String(platform || '').toLowerCase();
  if (/playstation/.test(name)) return 'playstation';
  if (/xbox/.test(name)) return 'xbox';
  if (/nintendo|switch/.test(name)) return 'nintendo';
  return '';
}

/*
  The names a game's art is searched under: the title the user gave it first (a rename is how a name
  no catalogue knows gets fixed), then its own, so a personal title that finds nothing costs no art.
  `identity` is { appid, source, system }, what gameTitle keys a rename on.
*/
// The user's name for the game first, then the English titles a source knows it by, then its own (#266).
function artSearchNames(identity, name, englishTitles = []) {
  gameTitle.setUserDataPath(_userDataPath || userDataDir());
  const titles = [gameTitle.customTitle(identity), ...(Array.isArray(englishTitles) ? englishTitles : []), name].map((title) => String(title || '').trim());
  return [...new Map(titles.filter(Boolean).map((title) => [title.toLowerCase(), title])).values()];
}

// The program of an install RecompLauncher or Quiver made: a known port's own game, when the launcher records its starter.
function launchedPortProgram(gameDir) {
  const recorded = portLaunchers.gameProgram(gameDir);
  const port = recorded ? knownPorts.launchedPortIn(gameDir, (dir) => dirCache.readdir(dir, { track: false })) : null;
  return (port && port.exe) || recorded;
}

function seedKnownPortPlaytime(appid, name) {
  // The exe the user chose for this game stays what is watched, not the port's own.
  const chosen = gameIndex.isPickedExe(appid.appid) ? gameIndex.configuredExe(appid.appid) : '';
  const exePath = longshotPort.timedProgram(String(appid.data.exe), chosen);
  const binary = path.basename(exePath);
  try {
    const claimable = !gameIndex.binaryClaimedByBetterMatch(appid.appid, name, binary, exePath);
    gameIndex.upsert({ appid: appid.appid, name, binary: claimable ? binary : '', exePath: claimable ? exePath : '', source: appid.source || 'Unconfigured' });
  } catch (err) {
    debug.log(`[${appid.appid}] port playtime seed failed: ${err.message || err}`);
  }
}

// The first answer `ask(name)` gives over `names`, in order, or null.
async function firstArtAnswer(names, ask) {
  for (const name of names) {
    const found = await ask(name);
    if (found) return found;
  }
  return null;
}

async function manualPlaceholderGame(appid, requestedTitle) {
  let links = {};
  try {
    const names = artSearchNames({ appid: appid.appid, source: appid.source || 'Manual', system: manualSystemOf(appid.data.platform) }, requestedTitle);
    links =
      (await firstArtAnswer(names, (name) =>
        ipcInvoke('get-images-for-game', {
          name,
          platform: appid.data.platform,
          gameId: appid.data.storeAppId,
        })
      )) || {};
  } catch {
    /* no community art - empty tile */
  }
  return {
    name: links.title || requestedTitle,
    appid: appid.appid,
    img: {
      header: links.landscape || '',
      background: links.background || '',
      portrait: links.portrait || '',
      icon: links.icon || links.logo || '',
      logo: links.logo || '',
    },
    achievement: { total: 0, unlocked: 0, list: [] },
  };
}

/*
  Uplay's configuration YAML carries no image file names for newer titles: Steam store art looked up
  by name stands in, as for unconfigured installs. The app list is in memory, so the cost is a find().
*/
async function readUplaySchema(appid, { lang }) {
  const game = await uplay.getGameData(appid.appid, lang);
  if (game && game.name && game.img && !game.img.header) {
    try {
      const sid = await steam.findAppidByName(game.name);
      if (sid) {
        game.steamappid = game.steamappid || sid;
        borrowSteamHeader(game, sid);
      }
    } catch {
      /* no Steam counterpart - Uplay's own picture stands */
    }
  }
  return game;
}

// EA ships no artwork, and its numeric id is not a Steam appid: borrow the Steam release's art.
async function readEaSchema(appid, { lang }) {
  const game = await ea.getGameData(appid, lang);
  if (game && game.img && !game.img.header) {
    const sid =
      appid.steamappid ||
      (await ea.resolveSteamAppid(
        { gameDir: appid.data.gameDir, name: game.name },
        { scanLocalInstalls: steam.scanLocalInstalls, findAppidByName: steam.findAppidByName }
      ));
    if (sid) {
      game.steamappid = sid;
      borrowSteamHeader(game, sid);
    }
  }
  return game;
}

/*
  Epic's catalog publishes a portrait for effectively every game and a landscape for almost none, so
  a game also on Steam takes Steam's capsule, which is the right shape; a game with no Steam release
  matches nothing and keeps Epic's own art.
*/
async function readEpicOfficialSchema(appid, { lang }) {
  const game = await epicOfficial.getGameData(appid, lang);
  if (game && game.name && game.img && !game.img.header) {
    try {
      const sid = await steam.findAppidByName(game.name);
      if (sid) borrowSteamHeader(game, sid);
    } catch {
      /* no Steam counterpart - Epic's own picture stands */
    }
  }
  return game;
}

async function readXboxPcSchema(appid, { lang }) {
  const xboxPc = accountLibrary('xboxPc.js');
  return (
    (await xboxPc.getGameData(appid.appid, lang)) || {
      appid: appid.appid,
      name: appid.name || `Xbox ${appid.appid}`,
      source: xboxPc.XBOX_PC_SOURCE,
      img: {},
      achievement: { total: 0, unlocked: 0, list: [] },
      installed: true,
      xboxPc: true,
    }
  );
}

async function readRetroAchievementsSchema(appid) {
  const game = await accountLibrary('retroAchievements.js').getGameData(appid.appid);
  // The background is a small raw screenshot: have it blurred and tinted like the Steam and Epic
  // ones, so it is ready by the time the game page opens. Where no channel reaches the main
  // process, the page paints the plain picture.
  if (game && game.img.background) ipcSend('stylize-background-for-appid', { background: game.img.background, appid: appid.appid });
  return game;
}

// No Steam art borrowed by name: console exclusives match unrelated PC games ("SingStar" found
// "Star Singularity"), so a list without a store picture keeps its own trophy icon.
function readPsnSchema(appid, { appids }) {
  const psnLibrary = accountLibrary('psnLibrary.js');
  const game = psnLibrary.getGameData(appid.appid);
  // A card holding the game's lists from several consoles is named for the game alone.
  if (game && appids.filter((record) => record && record.data && record.data.type === 'psnLibrary').length > 1) {
    game.name = psnLibrary.cachedGameName(appid.appid) || game.name;
  }
  return game;
}

function readPsnUnlocks(appid, { game }) {
  const psnLibrary = accountLibrary('psnLibrary.js');
  // The same game's list on another console numbers its trophies its own way.
  if (game.appid && String(appid.appid) !== String(game.appid)) return psnLibrary.unlocksForSchema(appid.appid, game.achievement.list);
  return psnLibrary.getAchievements(appid.appid);
}

async function readSteamSchema(appid, { option }) {
  const game = await steam.getGameData({
    appID: appid.appid,
    lang: option.achievement.lang,
    showHidden: !!(option.achievement && option.achievement.showHidden),
    fastStart: option.fastStart === true,
    forceRecheck: option.forceAchievementRecheck === true,
    disableAutoRefresh: option.achievement.disableAutoRefresh === true,
    // Known emulator config dir (Goldberg discover) - lets the schema fetch resolve cover art
    // from the local app_product_info.json dump before hitting the network.
    steamSettings: (appid.data && appid.data.steamSettings) || null,
  });
  if (game) await adoptHubEdition(game, appid, option.achievement.lang);
  return game;
}

const readNemirtingasEpicSchema = (appid, { lang }) => epic.getGameData({ appID: appid.appid, steamappid: appid.steamappid, lang });

// The companion's own file, else the copy remembered from the last good one: never Steam, whose ids these are not.
function readCompanionSchema(appid, { lang }) {
  const game = companionList.readList(appid.data.listDir) || readRememberedSchema(appid, { lang });
  if (!game) throw new Error(`${companionList.LIST_FILE} in ${appid.data.listDir} is not a valid achievement list`);
  return game;
}

// Steam rewrites one stats file per game per user: the only local proof that a legit game unlocked.
function steamStatsFiles({ appid, data }) {
  const user = data.userID && (data.userID.user || data.userID);
  return data.cachePath && user && appid ? [path.join(data.cachePath, `UserGameStats_${user}_${appid}.bin`)] : [];
}

const uplayProductInstalled = ({ data }) => Boolean(data.uplayId) && uplay.isInstalled(data.uplayId);

function retroAchievementsFolders({ appid }) {
  const ra = require(path.join(appPath, 'retroAchievements.js'));
  const id = ra.normalizeGameId(appid);
  return id ? [{ source: ra.SOURCE, path: path.join(ra.cacheRoot(), id) }] : [];
}

// The shape most console and recompilation parsers share: both readers take the record's data.
const sameModule = (parser) => ({
  schema: (appid, { lang }) => parser.getGameData(appid.data, lang),
  unlocks: (appid) => parser.getAchievements(appid.data),
});

// A port's reader, giving way to TrophyNX's list for a Switch game that shows it (switchPorts.js).
const withSwitchList = ({ schema, unlocks, stateFiles = () => [], menuFolders = () => [] }) => ({
  schema: async (record, context) => switchPorts.withList(await schema(record, context), record),
  unlocks: (record, context) => (switchPorts.isActive(record) ? switchPorts.getAchievements(record) : unlocks(record, context)),
  stateFiles: (record) => [...stateFiles(record), ...switchPorts.stateFiles(record)],
  menuFolders: (record) => switchPorts.saveFolders(record) || menuFolders(record),
});

/*
  How each discovery record type is read, one entry per type: `schema` builds the game (its list,
  names and art), `unlocks` reads one record's unlock state. Both take (record, ctx), ctx holding
  { option, lang, appids } for a schema and { game, option, helpers } for unlocks; a module wanting
  another argument gets it from its adapter here. A type without `schema` is read as a Steam game.
  What else sets a type apart sits on its entry too, so a new source is one entry here (and its label
  in util/sourceIdentity.js).

  In Settings > Folders (order matters, an earlier entry claims a folder first):
    switchKey      the [achievement_source] switch the reader follows, its own or its parent's
    onUnlessOff    the switch counts as on while it is unset
    claimFolder    (dir) => the games of a folder that is wholly this reader's, or []
    portsIn        (dir, unclaimed) => recompiled games sitting among ordinary ones, beside what claimed
                   the folder; `unclaimed` filters out what is listed already. `portsName` is for the log
    patchedGame    the parser of a modded PC game, also looked for where Steam installed that game

  Functions, all optional, asked about a record:
    stateFiles     where the unlocks live when it is not the record's own path (the reuse check reads them)
    portRoot       the port's own folder: an executable picked inside it belongs to that record
    claimedDirs    folders the unconfigured-install scan must not list a second time
    claimsInstall  install proof the record carries, before any executable is looked for
    needsUnlock    the record is only a guess until an unlock is read: no card without one
    menuFolders    folders the right-click menu may open that no reset, relock or crack replace may
                   touch, so they stay out of dataPaths (a cache, a store every game shares)
    accountList    { prefix, read }: the account's own list, for what a merged card's list lacks

  Flags:
    fullArtFallback    asks SteamGridDB for the whole art set, the source's own being thin
    official           a store account's own listing: what you own, under an id only that store uses
    accountLibrary     lists what an account owns, not what is installed here: it may describe a game another
                       source found, and names its achievements its own way (util/crossSchemaUnlocks.js)
    nativeNumericId    a numeric id that is not a Steam appid (EA's masterTitleId, an Xbox 360 titleId,
                       hex that is often digits only), so never a Steam target
    borrowsCategories  the store publishes no DLC grouping: its labels come from the same game on Steam
    alwaysInstalled    every entry is a real install, or its game cannot be seen from this PC (a ROM, a
                       console), and "installed only" would hide the whole source. steamAPI is absent: it
                       lists owned games too. shadps4 and kytyps5 are absent as well: they need disk proof
    manualAdopts       a hand-added game may take the record over
    readAgain          neither official nor an account library, yet a later scan gets it back: not remembered
    trophynxList       a Switch game scored with TrophyNX's list ids, on a console or an emulator
    firstCopyWins      a port found in several watched folders is the first folder's
*/
const SOURCE_READERS = {
  manual: { schema: readManualSchema, unlocks: readSaveFolderUnlocks, fullArtFallback: true, readAgain: true },
  file: { unlocks: readSaveFolderUnlocks, manualAdopts: true },
  [companionList.TYPE]: { schema: readCompanionSchema, unlocks: readSaveFolderUnlocks, stateFiles: (record) => companionList.stateFiles(record && record.data) },
  // Goldberg Uplay R2 resolves its save dir from its own ini, which a game update can move: uplayR2
  // looks in every plausible place and translates the objective ids onto Steam api-names.
  uplayR2: { unlocks: (appid, { game, helpers }) => helpers.readUplayR2Save(appid, game) },
  reg: { unlocks: (appid) => greenluma.getAchievements(appid.data.root, appid.data.path, appid.data.host), manualAdopts: true },
  steamAPI: {
    unlocks: (appid) =>
      steam.getAchievementsFromAPI({
        appID: appid.appid,
        user: appid.data.userID,
        path: appid.data.cachePath,
        // Lets the reader fall back to what Steam holds for a game this PC has never run.
        account: _steamSession,
      }),
    stateFiles: steamStatsFiles,
    official: true,
  },
  rpcs3: {
    schema: (appid) => rpcs3.getGameData(appid.data.path),
    unlocks: (appid, { game }) => rpcs3.getAchievements(appid.data.path, game.achievement.total),
    switchKey: 'rpcs3',
    claimFolder: (dir) => rpcs3.scan(dir),
    fullArtFallback: true,
    alwaysInstalled: true,
  },
  shadps4: {
    schema: (appid, { lang }) => shadps4.getGameData(appid.data.path, lang),
    unlocks: (appid) => shadps4.getAchievements(appid.data.path, appid.data.statePath),
    switchKey: 'shadps4',
    claimFolder: (dir) => shadps4.scan(dir),
    claimedDirs: ({ data }) => [data.installRoot],
    fullArtFallback: true,
  },
  kytyps5: { ...sameModule(kytyps5), switchKey: 'kytyps5', claimFolder: (dir, { kytyOptions }) => kytyps5.scan(dir, kytyOptions), fullArtFallback: true },
  xenia: {
    schema: (appid) => xenia.getGameData(appid.data.path),
    unlocks: (appid) => xenia.getAchievements(appid.data.path),
    switchKey: 'xenia',
    claimFolder: (dir) => xenia.scan(dir),
    fullArtFallback: true,
    nativeNumericId: true,
    alwaysInstalled: true,
  },
  // A profile copied off a modded Xbox 360 follows the Xenia switch.
  [x360Profile.TYPE]: {
    ...sameModule(x360Profile),
    switchKey: 'xenia',
    claimFolder: (dir) => x360Profile.scan(dir),
    fullArtFallback: true,
    nativeNumericId: true,
    alwaysInstalled: true,
  },
  [trophynx.TYPE]: {
    ...sameModule(trophynx),
    switchKey: 'trophynx',
    // An SD card of a Switch running TrophyNX, Greeny or both, or a copy of their folders.
    claimFolder: (dir) => [...trophynx.scan(dir), ...greeny.scan(dir)],
    stateFiles: (record) => trophynx.stateFiles(record && record.data),
    fullArtFallback: true,
    alwaysInstalled: true,
    trophynxList: true,
  },
  [greeny.TYPE]: { ...sameModule(greeny), stateFiles: (record) => greeny.stateFiles(record && record.data), fullArtFallback: true, alwaysInstalled: true },
  [switchEmu.TYPE]: { ...sameModule(switchEmu), stateFiles: (record) => switchEmu.stateFiles(record && record.data), fullArtFallback: true, alwaysInstalled: true, trophynxList: true },
  // Games for Windows LIVE installs running XLiveLessNess.
  xlln: { ...sameModule(xlln), switchKey: 'xlln', claimFolder: (dir) => xlln.scan(dir), fullArtFallback: true },
  markerpatch: { ...sameModule(markerpatch), switchKey: 'markerpatch', claimFolder: (dir) => markerpatch.scan(dir), patchedGame: markerpatch, stateFiles: () => markerpatch.stateFiles() },
  madnesspatch: { ...sameModule(madnesspatch), switchKey: 'madnesspatch', claimFolder: (dir) => madnesspatch.scan(dir), patchedGame: madnesspatch, stateFiles: () => madnesspatch.stateFiles() },
  // Prototype's ProtoAchievements follows the game-fix switch it is listed under.
  protoachievements: {
    ...sameModule(protoachievements),
    switchKey: 'markerpatch',
    claimFolder: (dir) => protoachievements.scan(dir),
    patchedGame: protoachievements,
    stateFiles: (record) => protoachievements.stateFiles(record && record.data),
  },
  [meritline.TYPE]: {
    ...sameModule(meritline),
    stateFiles: (record) => [...meritline.stateFiles(), ...meritline.packFiles(record && record.data)],
    claimedDirs: ({ data }) => [data.gameDir, ...(Array.isArray(data.claimedDirs) ? data.claimedDirs : [])],
    menuFolders: ({ data }) => (data.dataDir ? [{ source: meritline.SOURCE, path: data.dataDir }] : []),
  },
  // A recompiled port names its entry in recompPorts.js; Link's Awakening DX HD has none.
  pcports: {
    ...withSwitchList({
      schema: (appid, { lang }) => (appid.data.port ? recompPorts.getGameData(appid.data) : pcports.getGameData(appid.data, lang)),
      unlocks: (appid) => (appid.data.port ? recompPorts.getAchievements(appid.data) : pcports.getAchievements(appid.data)),
    }),
    switchKey: 'pcports',
    claimFolder: (dir) => {
      const found = pcports.scan(dir);
      return found.length > 0 ? found : recompPorts.scan(dir);
    },
    portRoot: ({ data }) => data.root,
    claimsInstall: ({ data }) => Boolean(data.root) && fs.existsSync(data.root),
  },
  x360recomp: {
    ...sameModule(x360Recomp),
    // settings.js fills x360recomp from the Xenia switch while it is unset (x360Recomp.isEnabled).
    switchKey: 'x360recomp',
    onUnlessOff: true,
    portsName: 'recompiled games',
    portsIn: (dir) => x360Recomp.scan(dir),
    portRoot: ({ data }) => data.gameDir,
    claimedDirs: ({ data }) => [data.gameDir],
    fullArtFallback: true,
    nativeNumericId: true,
  },
  ps4recomp: {
    ...sameModule(ps4Recomp),
    switchKey: 'ps4recomp',
    portsName: 'PS4 ports',
    portsIn: (dir, unclaimed) => ps4Recomp.scan(dir).filter(unclaimed),
    portRoot: ({ data }) => data.installRoot,
    claimedDirs: ({ data }) => [data.installRoot, data.dumpDir],
    fullArtFallback: true,
  },
  ps3recomp: {
    ...sameModule(ps3Recomp),
    switchKey: 'ps3recomp',
    onUnlessOff: true,
    portsName: 'PS3 ports',
    portsIn: (dir, unclaimed) => ps3Recomp.scan(dir).filter(unclaimed),
    portRoot: ({ data }) => data.installRoot,
    claimedDirs: ({ data }) => [data.installRoot, data.gameRoot],
    fullArtFallback: true,
    firstCopyWins: true,
  },
  ps5recomp: {
    ...sameModule(ps5Recomp),
    switchKey: 'ps5recomp',
    onUnlessOff: true,
    portsName: 'PS5 ports',
    portsIn: (dir, unclaimed) => ps5Recomp.scan(dir).filter(unclaimed),
    portRoot: ({ data }) => data.installRoot,
    claimedDirs: ({ data }) => [data.installRoot, ...(data.stores || []).map((store) => store.root)],
    fullArtFallback: true,
    firstCopyWins: true,
  },
  // The pictures are fetched after the game is read, never awaited: they show from the next read on.
  [recompAchievements.TYPE]: {
    ...withSwitchList({
      schema: async (appid) => {
        const game = await recompAchievements.getGameData(appid.data);
        recompAchievements.refreshArt(appid.data);
        return game;
      },
      unlocks: (appid) => recompAchievements.getAchievements(appid.data),
      stateFiles: ({ data }) => [recompAchievements.artFile(data), data && data.dataDir ? recompAchievements.storeFile(data.dataDir) : ''].filter(Boolean),
      menuFolders: ({ data }) => (data.dataDir ? [{ source: recompAchievements.SOURCE, path: path.dirname(recompAchievements.storeFile(data.dataDir)) }] : []),
    }),
    portRoot: ({ data }) => data.installRoot,
    claimedDirs: ({ data }) => [data.installRoot],
    fullArtFallback: true,
  },
  socialclub: {
    schema: (appid, { lang, option }) => socialclub.getGameData(appid, lang, option),
    unlocks: (appid) => socialclub.getAchievements(appid),
    alwaysInstalled: true,
  },
  // Legit Ubisoft Connect has no local unlock-state file: the game shows with everything locked
  // instead of a misleading "Not yet implemented" FAIL on every scan.
  uplay: { schema: readUplaySchema, unlocks: () => ({}), claimsInstall: (record) => uplay.isInstalled(record.appid), borrowsCategories: true },
  lumaplay: {
    schema: readUplaySchema,
    unlocks: (appid) => uplay.getAchievementsFromLumaPlay(appid.data.root, appid.data.path, appid.data.host),
    borrowsCategories: true,
  },
  ea: {
    schema: readEaSchema,
    unlocks: (appid) => ea.getAchievements(appid),
    accountList: { prefix: 'ea', read: (record) => ea.getGameData(record) },
    nativeNumericId: true,
    borrowsCategories: true,
    readAgain: true,
  },
  // Social Club's unlock file is encrypted with the account's key: unlocks come from the connected
  // Rockstar account through the main process, and without one the list shows all locked.
  rockstarOfficial: {
    schema: (appid, { lang }) => rockstarOfficial.getGameData(appid, lang, { resolveSteamAppId: socialclub.resolveSteamAppId, steam }),
    unlocks: (appid, { game }) => rockstarOfficial.getAchievements(appid, game, { invoke: ipcInvoke, steam }),
    needsUnlock: ({ data }) => data.played === true,
    official: true,
  },
  gogOfficial: { schema: (appid) => gogOfficial.getGameData(appid), unlocks: (appid) => gogOfficial.getAchievements(appid), official: true, borrowsCategories: true },
  // The GOG account's cached library (parser/gogAccount.js); its art is Galaxy's, from GOG's public API.
  gogAccount: {
    schema: (appid) => gogAccount.getGameData(appid, { root: _userDataPath || userDataDir(), images: gogOfficial.resolveGogImages }),
    unlocks: (appid) => gogAccount.getAchievements(appid, _userDataPath || userDataDir()),
    official: true,
    borrowsCategories: true,
  },
  // A GOG install repaired with UniverseLAN: unlock state is the Achievements.ini it writes itself,
  // the list the Steam release's when there is one.
  gogUniverseLan: {
    schema: (appid, ctx) =>
      gogUniverseLan.getSchema(appid, { steamIdForGogId: gog.steamIdForGogId, readSteamSchema: (record) => readSteamSchema(record, ctx), log: debug }),
    unlocks: (appid) => gogUniverseLan.readAchievements({ localAppData: appid.data.localAppData, gogAppId: appid.data.gogAppId }) || {},
    borrowsCategories: true,
  },
  ubisoftOfficial: {
    schema: (appid, { lang }) => ubisoftOfficial.getGameData(appid, lang),
    unlocks: (appid) => ubisoftOfficial.getAchievements(appid),
    claimsInstall: uplayProductInstalled,
    official: true,
    borrowsCategories: true,
  },
  runeUplay: {
    schema: (appid, { lang }) => runeUplayGame.getGameData(appid, lang),
    unlocks: (appid) => runeUplay.getAchievements(appid.data),
    claimsInstall: uplayProductInstalled,
    borrowsCategories: true,
  },
  epicOfficial: {
    schema: readEpicOfficialSchema,
    unlocks: (appid, { game, option }) => appid.data?.runeEpic
      ? epicOfficial.unlocksForSchema(appid, game?.achievement?.list || [], option.achievement.lang, {
          forceRecheck: option.forceAchievementRecheck === true,
        })
      : epicOfficial.getAchievements(appid, {
          forceRecheck: option.forceAchievementRecheck === true,
          lang: option.achievement.lang,
        }),
    accountList: { prefix: 'epic', read: (record, lang) => epicOfficial.getGameData(record, lang) },
    official: true,
    accountLibrary: true,
    borrowsCategories: true,
  },
  cached: { unlocks: (appid) => watchdogCache().getAchievements(appid.appid), readAgain: true },
  // Xbox Network unlock state comes with the imported schema: asked against the schema being built,
  // it lands on the right achievements even when that schema is a merged Steam game's.
  xboxPc: {
    schema: readXboxPcSchema,
    unlocks: (appid, { game }) => accountLibrary('xboxPc.js').unlocksForSchema(appid.appid, game.achievement.list),
    stateFiles: (record) => [accountLibrary('xboxPc.js').stateCacheFile(record.appid)],
    accountList: { prefix: 'xbox', read: (record) => accountLibrary('xboxPc.js').getGameData(record.appid) },
    official: true,
    accountLibrary: true,
    borrowsCategories: true,
  },
  retroAchievements: {
    schema: readRetroAchievementsSchema,
    unlocks: (appid) => accountLibrary('retroAchievements.js').getAchievements(appid.appid),
    stateFiles: (record) => [accountLibrary('retroAchievements.js').stateFile(record.appid)],
    menuFolders: retroAchievementsFolders,
    alwaysInstalled: true,
    readAgain: true,
  },
  psnLibrary: {
    schema: readPsnSchema,
    unlocks: readPsnUnlocks,
    stateFiles: (record) => {
      const psnLibrary = accountLibrary('psnLibrary.js');
      return [psnLibrary.stateFile(psnLibrary.normalizeListId(record.appid))];
    },
    fullArtFallback: true,
    alwaysInstalled: true,
    readAgain: true,
  },
};

// A remembered game's own list, kept under its namespaced id while its files were there.
const readRememberedSchema = (appid, { lang }) => rememberedGames.readSchema({ userDataPath: _userDataPath || userDataDir(), lang, appid: appid.appid });

function schemaReaderFor(appid) {
  const type = appid.data.type;
  if (type === 'cached' && rememberedGames.isRememberable(appid.appid)) return readRememberedSchema;
  const own = Object.hasOwn(SOURCE_READERS, type) ? SOURCE_READERS[type].schema : null;
  if (own) return own;
  // A Nemirtingas Epic save is a save-folder record told apart by its label alone.
  return appid.source === 'epic' ? readNemirtingasEpicSchema : readSteamSchema;
}

/*
  The in-game overlay's game, read through the records the last full discovery kept (#245).
  `savedOnly` serves what is on disk, expired copies included, and never walks the library. `walk`
  runs the full discovery elsewhere (the scan host), which keeps it on disk for this to read back.
*/
module.exports.getSavedAchievementsForOverlay = async (option, requestedAppid, { savedOnly = false, walk = null } = {}) => {
  const key = await buildDiscoverCacheKey(option);
  const file = lastDiscovery.fileIn(_userDataPath || userDataDir());
  const loadOption = savedOnly ? { ...option, fastStart: true } : option;
  const walkHere = async () => {
    const list = await discover(option.achievement_source, option.steam.main);
    if (key) keepDiscovery(key, list);
    return list;
  };
  const walkElsewhere = async () => {
    await walk();
    return (await lastDiscovery.read(file, key)) || [];
  };
  const game = await cacheFreshness.run(savedOnly, () =>
    lastDiscovery.loadGame({
      file,
      key,
      appid: requestedAppid.appid,
      load: (list) => module.exports.getSavedAchievementsForAppid(loadOption, requestedAppid, list, buildDiscoveryLookup(list)),
      discoverAll: savedOnly ? null : walk ? walkElsewhere : walkHere,
      log: (line) => debug.log(line),
    })
  );
  // RPCS3 and shadPS4 number their trophies: the overlay took 0 for a trophy with no name, and pins go by text.
  for (const achievement of game?.achievement?.list || []) if (achievement?.name != null) achievement.name = String(achievement.name);
  return game;
};

// The key a kept discovery is filed under: the settings that decide what a discovery finds.
module.exports.discoveryKey = (option) => buildDiscoverCacheKey(option);

module.exports.getSavedAchievementsForAppid = async (option, requestedAppid, cachedList, cachedLookup) => {
  // A game given its own language (issue #90) reads its schema, and its notifications, in that one.
  option = schemaLanguage.optionFor(option, requestedAppid && requestedAppid.appid);
  let game;
  let isDuplicate = false;

  try {
    const appidList = cachedList || (await discover(option.achievement_source, option.steam.main));
    let appids = getDiscoverySources(requestedAppid, appidList, cachedLookup);
    let appid =
      cloneDiscoveryRecord(cachedLookup ? cachedLookup.firstByAppid.get(String(requestedAppid.appid)) : appidList.find((a) => String(a.appid) === String(requestedAppid.appid))) ||
      cloneDiscoveryRecord(requestedAppid) ||
      appids[0];
    for (const sourceRecord of appids) appid = mergeDiscoveryRecord(appid, sourceRecord);
    if (!appid) return;

    // Unconfigured install (no appid): there is no Steam schema to fetch - return a minimal game so it
    // shows in the list (achievement-less) and can be right-clicked. Empty img fields are tolerated by
    // the renderer (guarded `if (game.img.*)`), so the box keeps its placeholder background.
    if (appid.data && appid.data.type === 'unconfigured') {
      const uname = appid.name || path.basename(appid.data.gameDir || '');
      // Borrow real Steam store art when the name resolves to a known appid (free GetAppList lookup),
      // otherwise leave img empty and the box keeps its placeholder background.
      let img = { header: '', icon: '', background: '', portrait: '' };
      let steamappid = null;
      try {
        const canBorrowSteamArt = !!(appid.data && (appid.data.hasSteamApiDll || appid.data.steamSettings));
        const sid = canBorrowSteamArt ? await steam.findAppidByName(uname) : null;
        if (sid) {
          steamappid = sid;
          img = steamCdnImages(sid);

        }
      } catch {
        /* no art - placeholder */
      }
      if (!img.header || !img.portrait || !img.background || !img.icon) {
        try {
          const names = artSearchNames({ appid: appid.appid, source: appid.source || 'Unconfigured', system: appid.data.uplayR2 ? 'uplay' : undefined }, uname);
          const fallback =
            (await firstArtAnswer(names, (name) =>
              ipcInvoke('get-images-for-game', {
                name,
                platform: appid.data.platform || 'PC',
                gameId: steamappid || appid.appid,
              })
            )) || {};
          img.header = img.header || fallback.landscape || '';
          img.portrait = img.portrait || fallback.portrait || '';
          // Community heroes are raw key art; only Steam's own page backgrounds come pre-darkened.
          if (!img.background && fallback.background) {
            img.background = fallback.background;
            img.overlay = true;
          }
          img.icon = img.icon || fallback.icon || fallback.logo || '';
          img.logo = img.logo || fallback.logo || '';
        } catch {
          /* no community art - placeholder */
        }
      }
      // A known port's program is certain, so the Watchdog times it like any detected game.
      if (appid.data.knownPort && appid.data.exe) seedKnownPortPlaytime(appid, uname);
      return {
        appid: appid.appid,
        steamappid,
        name: uname,
        source: appid.source || 'Unconfigured',
        system: appid.data.uplayR2 ? 'uplay' : undefined,
        gameDir: appid.data.gameDir,
        detailsTitle: portLaunchers.portedGame(appid.data.gameDir) || undefined,
        ...(portLaunchers.fromRecompLauncher(appid.data.gameDir) ? { recompLauncher: true } : {}),
        unconfigured: true,
        uplayR2: !!appid.data.uplayR2,
        ...(gogUniverseLan.isGogCopy(appid.data.gameDir) ? { gogCopy: true } : {}),
        // A known port carries the console it came from, for its platform and its art lookups.
        ...(appid.data.knownPort ? { knownPort: appid.data.knownPort, platform: appid.data.platform, ...(appid.data.exeConfident ? { exe: appid.data.exe, exeConfident: true } : {}) } : {}),
        installed: true,
        img,
        achievement: { total: 0, unlocked: 0, list: [] },
      };
    }

    const readSchema = schemaReaderFor(appid);
    // Only a list cached from Steam can be re-checked when a save names achievements it lacks.
    const steamSchemaAppid = readSchema === readSteamSchema ? String(appid.appid) : null;
    game = await readSchema(appid, { option, lang: option.achievement.lang, appids });
    if (!game) return;
    await borrowSteamCategories(game, appid, option);
    // The game a port recreates, whatever reader made the record: its page and its art are that game's.
    const portFolder = (appid.data && (appid.data.gameDir || portInstallRoot(appid.data))) || '';
    if (appid.data && appid.data.type !== 'retroAchievements' && !game.detailsTitle) game.detailsTitle = portLaunchers.portedGame(portFolder) || undefined;

    // Fill gaps only. SteamGridDB returns the full asset set in one cached lookup, which is useful
    // for emulator/manual entries where the native provider often has a title but no library art.
    game.img = game.img && typeof game.img === 'object' ? game.img : {};
    const needsPrimaryArt = !game.img.header && !game.img.portrait;
    const benefitsFromFullFallback = Object.hasOwn(SOURCE_READERS, appid.data.type) && SOURCE_READERS[appid.data.type].fullArtFallback === true;
    if (game.name && (needsPrimaryArt || benefitsFromFullFallback)) {
      try {
        /*
          The answer is a file in this app's own data folder, so it is read here. Only a question
          that has not been answered yet goes to the main process, where the network call belongs:
          asking it for every game put one round trip per game on the thread already serving every
          tile's icons, and the scan waited for each one.
        */
        const platform = sgdbAssetCache.artPlatform(appid, game);
        const names = artSearchNames({ appid: appid.appid, source: game.source || appid.source, system: game.system }, game.name, game.artTitles);
        const fallback =
          (await firstArtAnswer([...names, ...(game.detailsTitle ? [game.detailsTitle] : [])], async (name) => {
            const cached = sgdbAssetCache.readCached(_userDataPath || userDataDir(), name, platform, appid.appid);
            return cached === undefined ? ipcInvoke('get-images-for-game', { name, platform, gameId: appid.appid }) : cached;
          })) || {};
        game.img = fillArt(game.img, fallback, appid.data.type);
      } catch (err) {
        debug.log(`[${appid.appid}] artwork fallback failed: ${err.message || err}`);
      }
    }
    // A PlayStation list nobody has a cover for shows its square store icon on the portrait card, which
    // crops less of it than the wide key art would, else its trophy icon.
    if (appid.data.type === 'psnLibrary' && !game.img.portrait) game.img.portrait = game.img.icon || game.img.header;

    if (
      game.achievement &&
      Array.isArray(game.achievement.list) &&
      game.achievement.list.length === 0 &&
      appid.data &&
      appid.data.gameDir
    ) {
      const localSchema = steam.getLocalAchievementSchema(appid.data.gameDir, appid.appid, option.achievement.lang);
      if (localSchema.length > 0) {
        game.achievement.list = localSchema;
        game.achievement.total = localSchema.length;
        debug.log(`[${appid.appid}] loaded ${localSchema.length} achievement(s) from local TENOKE schema`);
      }
    }

    // Game titles are strings by contract, but some language-specific fetch/cache paths can leave
    // game.name as a non-string (e.g. a localized {english:"…", turkish:"…"} object), which renders as
    // "object"/"[object Object]" in the UI and only for certain languages. Normalize to a plain string
    // at this single chokepoint so every consumer gets a usable title, and log the raw value to pin down the source.
    if (typeof game.name !== 'string' || !game.name.trim() || game.name.trim() === String(appid.appid)) {
      const raw = game.name;
      const normalized = normalizeGameName(raw, appid.appid);
      // normalizeGameName's own fallback is the bare appid. Only accept that once every offline
      // source has been asked - a numeric title is a failure the user has to look at, not a name.
      game.name = normalized && normalized !== String(appid.appid) ? normalized : resolveLocalGameName(appid) || String(appid.appid);
      if (game.name === String(appid.appid)) {
        game.nameUnresolved = true;
        debug.warn(`[${appid.appid}] no title from Steam and none known locally - showing the appid. Raw: ${JSON.stringify(raw)}`);
      } else {
        debug.warn(`[${appid.appid}] schema 'name' was ${raw === null ? 'null' : typeof raw}, resolved to "${game.name}". Raw: ${JSON.stringify(raw)}`);
      }
    }

    if (appid.steamappid) game.steamappid = appid.steamappid;
    if (appid.data && appid.data.uplayR2) {
      game.uplayR2 = true;
      game.system = 'uplay';
    }
    game.source = appid.source;
    const dataType = appid.data && appid.data.type;

    // Surface the auto-discovered install folder on the game object itself so the renderer
    // (Play button, Diagnose, Install GBE Fork) can reuse it instead of asking the user to
    // re-browse to a path the app already found during discover().
    // Prefer the folder found by the Goldberg scan; fall back to a name-based folder match so
    // non-Goldberg installs (GOG/standalone, bare cracks) also get an install dir.
    let resolvedGameDir = (appid.data && (appid.data.gameDir || portInstallRoot(appid.data))) || null;    // A RetroAchievements game is a ROM played in an emulator: a PC folder matching its title is
    // some other game.
    if (!resolvedGameDir && game.name && dataType !== 'retroAchievements' && dataType !== 'psnLibrary') resolvedGameDir = await resolveGameDirByName(game.name);
    if (resolvedGameDir) game.gameDir = resolvedGameDir;
    if (portLaunchers.fromRecompLauncher(resolvedGameDir)) game.recompLauncher = true;
    /*
      The ROM's folder is shown as the install folder but kept out of resolvedGameDir: everything
      below it looks for a PC executable to launch and to follow for play time, and a ROM folder is
      often Downloads, where any installer would be claimed as this game.
    */
    if (dataType === 'retroAchievements' && appid.data.romPath) {
      game.gameDir = path.dirname(appid.data.romPath);
      game.romPath = appid.data.romPath;
    }
    promoteUplayRecord(appid, game, resolvedGameDir);
    if (appid.data && appid.data.steamSettings) game.steamSettings = appid.data.steamSettings;
    // The folder this entry's achievement data was parsed from, for the right-click "Open
    // achievement data folder" action. Empty for registry-backed sources.
    const dataPath = resolveAchievementDataPath(appid.data);
    if (dataPath) game.dataPath = dataPath;
    // One entry per source that contributed to this card. A merged card is the case where "where
    // does this come from?" is hardest to answer - the same game read from two emulators, or a GOG
    // copy sitting next to a Steam one - so each source keeps its own folder rather than collapsing
    // to whichever record happened to win the merge.
    // A hand-added record has no save of its own, only the path the merge copied into it: read last, so
    // the folder keeps the name of its emulator. A reset skips what is labelled "Manual".
    const perSource = [];
    const contributors = Array.isArray(appid._sources) && appid._sources.length > 0 ? appid._sources : [appid];
    const isManual = (record) => record?.data?.type === 'manual';
    for (const record of [...contributors.filter((entry) => !isManual(entry)), ...contributors.filter(isManual)]) {
      // shadPS4 0.19 keeps the unlocks apart from the trophy folder, in one file per user, and a
      // recompiled Xbox 360 game can keep one list per profile.
      for (const p of achievementDataPaths(record?.data)) {
        if (p && !perSource.some((s) => s.path.toLowerCase() === p.toLowerCase())) {
          perSource.push({ source: record?.source || appid.source || '', path: p });
        }
      }
    }
    if (perSource.length > 0) game.dataPaths = perSource;
    const registrySources = registrySourcesOf(Array.isArray(appid._sources) && appid._sources.length > 0 ? appid._sources : [appid]);
    if (registrySources.length > 0) game.registrySources = registrySources;
    const menuFolders = (Array.isArray(appid._sources) && appid._sources.length > 0 ? appid._sources : [appid]).flatMap(menuOnlyDataFolders);
    if (menuFolders.length > 0) game.extraDataFolders = menuFolders;
    let resolvedEmu = null;
    let resolvedExe = null;
    let resolvedExeConfident = false;
    let resolvedExeHint = null; // an unverified path from discovery: used only if detection finds nothing
    if (appid.data && appid.data.exe) {
      try {
        if (fs.existsSync(appid.data.exe)) {
          // Launcher manifests/DBs (Epic, GOG Galaxy, EA logs, Xbox config) name the exact exe the
          // launcher runs - that is authoritative. Unconfigured-scan hints are NOT authoritative:
          // they go through the same conservative confidence gate as any other folder.
          const authoritative = appid.data.exeAuthoritative === true;
          const supplied = {
            name: path.basename(appid.data.exe),
            full: appid.data.exe,
            size: fs.statSync(appid.data.exe).size,
            score: 0,
            confident: authoritative,
            confidence: authoritative ? 'authoritative' : 'hint',
          };
          if (authoritative) {
            resolvedExe = supplied;
            resolvedExeConfident = true;
          } else {
            // A hint is a starting point, never a veto: assigned to resolvedExe it would short-circuit
            // every `resolvedExe || exeDetect.detect(...)` below and leave the exe unconfirmed forever.
            resolvedExeHint = supplied;
          }
        }
      } catch {
        resolvedExe = null;
      }
    }

    // The launcher that installed a port (RecompLauncher, Quiver) records the program that runs: the Watchdog
    // times it, by its folder (#250), ahead of a guess at the biggest program of the install. Not offered
    // to Play: the launcher decides how the game starts.
    const portProgram = resolvedGameDir && dataType !== 'retroAchievements' ? launchedPortProgram(resolvedGameDir) : '';
    if (portProgram) {
      resolvedExe = { name: path.basename(portProgram), full: portProgram, size: 0, score: 0, confident: false, confidence: 'manifest' };
    }

    // Detect emulators for name-resolved file entries that skipped the strict Goldberg scan. A
    // manual PC entry naming a Steam AppID is the same situation: the user pointed straight at the
    // install, and Diagnose/Repair and the automatic fix all need to know what sits beside its
    // executable. Console entries are left alone - no Steam emulator is involved there.
    const manualPcEntry = !!(appid.data && appid.data.type === 'manual' && appid.steamappid && !game.system);
    if (appid.data && (appid.data.type === 'file' || manualPcEntry)) {
      // Every emulated/cracked ('file') game needs a definite boolean or the UI dot appears on only
      // some of them. False = no dll verified; legit Steam / RPCS3 / Uplay stay undefined (no dot).
      game.hasSteamApiDll = false;
      if (resolvedGameDir) {
        try {
          resolvedEmu = detectEmulatorCached(resolvedGameDir);
          game.hasSteamApiDll = resolvedEmu.dll.length > 0;
          // Valve's own dll counts in `dll` too: only an emulator dll, a crack loader or a
          // steam_settings folder records unlocks. Read by gameHealth.scannedState for the dot (#197).
          if (manualPcEntry) {
            game.noUnlockSource = !resolvedEmu.steamSettings && !resolvedEmu.loader && !resolvedEmu.dll.some((dll) => crackLoaderDetect.isEmulatorDll(dll));
          }
          if ((resolvedEmu.dll.length > 0 || resolvedEmu.steamSettings) && !appid.data.steamSettings) {
            const steamSettingsDir = resolvedEmu.steamSettings || path.join(path.dirname(resolvedEmu.dll[0]), 'steam_settings');
            game.steamSettings = steamSettingsDir;
            appid.data.steamSettings = steamSettingsDir;
            appid.data.needsSchema = goldberg.readLocalSchema(steamSettingsDir).length === 0;
          }
        } catch (err) {
          debug.log(`[${appid.appid}] emulator auto-detect on resolved gameDir failed => ${err}`);
        }
      }
    }

    // UniverseLAN records this game's unlocks: a Steam emulator left in the folder, or none, says nothing.
    if (appids.some((record) => (record.source === 'UniverseLAN' || record.data?.type === 'gogUniverseLan') && record.data.inPlace)) {
      game.universeLan = true;
      delete game.hasSteamApiDll;
      delete game.noUnlockSource;
    }

    // With an emulator in the folder the achievements are Steam's, and so is the card.
    if (dataType === 'manual' && !game.system && game.noUnlockSource !== false && gogUniverseLan.isGogCopy(resolvedGameDir)) game.gogCopy = true;

    // Auto-repair needs a real game binary; an uninstalled folder may only keep emulator files.
    if (resolvedGameDir && !(appid.data && appid.data.type === 'socialclub')) {
      resolvedExe = resolvedExe || exeDetect.detect(resolvedGameDir, game.name || '', { dllPaths: resolvedEmu ? resolvedEmu.dll : [] });
    }
    const realGameExePresent = () => !!(resolvedExe && resolvedExe.full && fs.existsSync(resolvedExe.full));

    // Repair missing emulator schemas and backfill blank descriptions from local files.
    if (appid.data && appid.data.steamSettings && game.achievement && Array.isArray(game.achievement.list)) {
      const showHidden = !!(option.achievement && option.achievement.showHidden);
      const hasBlank = game.achievement.list.some(
        (ac) => (ac.hidden != 1 || showHidden) && (!ac.description || String(ac.description).trim() === '')
      );
      if (hasBlank) {
        try {
          const local = goldberg.readLocalSchema(appid.data.steamSettings);
          if (local.length > 0) {
            const byName = new Map(local.filter((a) => a && a.name != null).map((a) => [String(a.name).toUpperCase(), a]));
            let filled = 0;
            for (const ac of game.achievement.list) {
              if (ac.hidden == 1 && !showHidden) continue; // skip hidden unless toggle is on
              const l = byName.get(String(ac.name).toUpperCase());
              if (!l) continue;
              if ((!ac.description || String(ac.description).trim() === '') && l.description && String(l.description).trim()) {
                ac.description = l.description;
                filled++;
              }
              if ((!ac.displayName || String(ac.displayName).trim() === '') && l.displayName && String(l.displayName).trim()) ac.displayName = l.displayName;
            }
            if (filled > 0) debug.log(`[${appid.appid}] backfilled ${filled} blank description(s) from local steam_settings schema`);
          }
        } catch (err) {
          debug.log(`[${appid.appid}] local schema backfill failed => ${err}`);
        }
      }
    }

    // A folder already served by a known crack loader (ALI213, OnlineFix, TENOKE, ...) supplies its
    // own Steam emulation and never reads a Goldberg steam_settings folder; writing GSE configs
    // beside it produced inert files Game Health then reported as a missing achievement list (seen
    // on ZOMBI, whose achievements come from ALI213 entirely).
    const foreignCrackLoader = resolvedGameDir ? crackLoaderDetect.detectWorkingCrackLoader(resolvedGameDir, { scanMemo: true }) : null;
    if (foreignCrackLoader && appid.data && appid.data.steamSettings && option.emulator && option.emulator.autoApplyNewGames !== false) {
      removeInertGoldbergSettings(appid.data.steamSettings, appid.appid, foreignCrackLoader.name);
    }
    try {
      await seedRuneLists(appid, game, option, foreignCrackLoader);
    } catch (err) {
      debug.log(`[${appid.appid}] RUNE list seed failed => ${err}`);
    }

    /*
      Runtime GSE configs: DLC ownership, the modern GBE switches, and the account identity. These
      used to be written on every scan with no gate at all - a scan with automatic repair switched
      OFF still rewrote configs.app.ini, configs.main.ini and configs.user.ini in every detected
      game folder, which is the exact opposite of what that setting promises. It is gated now, and
      DLC and identity each need their own opt-in on top: neither has anything to do with reading
      achievements, and both overwrite files people curate by hand.
    */
    const runtimeConfigAllowed = !!(
      appid.data &&
      appid.data.steamSettings &&
      emulatorReadsSettings(appid.data.steamSettings) &&
      !foreignCrackLoader &&
      /^[0-9]+$/.test(String(appid.appid)) &&
      realGameExePresent() &&
      option.emulator &&
      option.emulator.autoApplyNewGames !== false
    );
    if (runtimeConfigAllowed && !(await announceAutomaticEmulatorFix())) {
      debug.log(`[${appid.appid}] runtime GSE config generation stopped: automatic repair was switched off or not announced yet`);
    } else if (runtimeConfigAllowed) {
      await writeRuntimeConfigs({ appid: appid.appid, steamSettings: appid.data.steamSettings, option, exePresent: realGameExePresent });
    }

    const hasSteamAchievementSchema = !!(game.achievement && Array.isArray(game.achievement.list) && game.achievement.list.length > 0);

    // Keep a Uplay R2 setup alive across game updates: a repack update re-extracts its own files and
    // disables achievements, so re-apply the already-in-hand Steam schema, like the GBE side self-heals.
    if (appid.data && appid.data.uplayR2 && resolvedGameDir && /^[0-9]+$/.test(String(appid.appid))) {
      try {
        const repairIdentity = uplayR2.resolveGameIdentity(
          { ...game, appid: appid.appid, data: appid.data, gameDir: resolvedGameDir, uplayR2: true },
          appid.appid
        );
        // Skip the loader log: it can be tens of megabytes and only answers "why did nothing unlock",
        // the panel's question, not the scan's.
        const report = uplayR2.diagnose({
          gameDir: resolvedGameDir,
          appid: appid.appid,
          name: game.name,
          mapping: repairIdentity.mapping,
          readLog: false,
        });
        // The tile's status dot, answered by the scan instead of guessed at. Before this it fell back
        // to "is steam_api.dll on disk?", which a Uplay game never has.
        game.uplayHealthy = report.issues.every((issue) => issue.level !== 'error');
        const selfHealAllowed = !!(
          hasSteamAchievementSchema &&
          option.emulator &&
          option.emulator.autoApplyNewGames !== false
        );
        const repairableCodes = new Set([
          'NO_UPLAY_R2_DLL',
          'NOT_UPLAY_R2_LOADER',
          'LOADER_ARCH_MISMATCH',
          'LOADER_ARCH_UNKNOWN',
          'NO_SCHEMA_JSON',
          'BAD_SCHEMA_JSON',
          'ACHIEVEMENTS_DISABLED',
          'NO_INI',
          'BAD_SAVE_REDIRECT',
          'SCHEMA_KEYS_NOT_CANONICAL',
        ]);
        const broken = selfHealAllowed && report.issues.some((issue) => repairableCodes.has(issue.code));
        // Same reason as the interactive repair: a game keyed from Ubisoft's own data needs that data
        // present, and it is fetchable rather than something to ask the user to go and produce.
        if (broken && report.mapping) await ubisoftOfficial.ensureAchievementsArchive(report.mapping.uplay_id).catch(() => '');
        const prefixInfo =
          broken && report.mapping
            ? uplayR2.resolveObjectiveKeying({ achievementList: game.achievement.list, uplayId: report.mapping.uplay_id })
            : null;
        const releaseLoaderKept = (() => {
          if (!broken || !prefixInfo) return false;
          const paths = report.dll || [];
          const inspected = report.loader || uplayR2.inspectInstalledLoaders(paths);
          const swap = paths.length === 0 || !inspected.supportsAchievements || !inspected.architectureValid;
          return swap && !uplayR2Installer.mayReplaceLoaderUnattended({ loaderPaths: paths });
        })();
        // Files are about to be written into a game folder with nothing on screen. Said once, before
        // anything is copied - including into AW Next's own loader cache - and it can answer no.
        if (releaseLoaderKept) {
          debug.log(`[${appid.appid}] the release's own Uplay loader is left as it is: the fix is offered in Game Health, never applied by a scan`);
        } else if (broken && prefixInfo && !(await announceAutomaticEmulatorFix())) {
          debug.log(`[${appid.appid}] automatic Uplay repair stopped: automatic repair was switched off`);
        } else if (broken && prefixInfo) {
          const loaderPaths = report.dll || [];
          const loader = report.loader || uplayR2.inspectInstalledLoaders(loaderPaths);
          const needsLoader = loaderPaths.length === 0 || !loader.supportsAchievements || !loader.architectureValid;
          let installPlan = null;
          if (needsLoader) {
            if (!_userDataPath) throw new Error('user data path unavailable for Uplay package cache');
            resolvedExe = resolvedExe || exeDetect.detect(resolvedGameDir, game.name || '', { dllPaths: loaderPaths });
            // The generation the install actually loads decides which package may be seeded.
            const flavour =
              uplayR2Installer.detectInstallFlavour({
                gameDir: resolvedGameDir,
                loaderPaths,
                exePath: resolvedExe && resolvedExe.full,
              }) || 'r2';
            const cache = await uplayR2Installer.ensureBundledEmulatorDlls({
              cacheDir: path.join(_userDataPath, `cache/${uplayR2Installer.packageFor(flavour).cacheName}`),
              flavour,
              log: debug,
            });
            /*
              The flag that lands here was persisted by an earlier scan, and this branch exists
              precisely for a folder a repack update has since wiped, so it can be stale. The
              interactive repair refuses a folder Ubisoft Connect's own registry claims; a write
              started without anyone watching must refuse it too.
            */
            const trustedInstall = uplayR2Installer.canAdoptInstall({
              gameDir: resolvedGameDir,
              loaderPaths,
              exePath: resolvedExe && resolvedExe.full,
            });
            if (!trustedInstall) {
              throw new Error('this folder is a registered Ubisoft Connect install with no emulator evidence left');
            }
            installPlan = uplayR2Installer.planInstall({
              gameDir: resolvedGameDir,
              dlls: cache,
              loaderPaths,
              exePath: resolvedExe && resolvedExe.full,
              trustedInstall,
            });
            if (!installPlan.safe) {
              throw new Error(`no architecture-safe loader target (${installPlan.issues.map((issue) => issue.code).join(', ')})`);
            }
          }
          // Journaled like every scan write: Game Health can undo it, and a failure is rolled back whole.
          const uplayDirs = [resolvedGameDir, ...loaderPaths.map((file) => path.dirname(file)), ...(installPlan ? installPlan.targets.map((target) => target.dir) : [])];
          const summary = await recordRepair(appid.appid, 'automatic-uplay', repairJournal.gbeRoots({ runtimeDirs: uplayDirs }), () => uplayR2Installer.repairInstallation({
            gameDir: resolvedGameDir,
            installPlan,
            loaderPaths,
            steamAppid: report.mapping.steam_appid,
            uplayId: report.mapping.uplay_id,
            name: game.name,
            mapping: report.mapping,
            schema: game,
            prefix: prefixInfo.prefix,
            objectiveIds: prefixInfo.objectiveIds,
            accountName:
              (option.emulator && String(option.emulator.uplayUsername || '').trim()) ||
              (option.general && option.general.username),
            language:
              option.emulator && option.emulator.uplayLanguage && option.emulator.uplayLanguage !== 'auto'
                ? option.emulator.uplayLanguage
                : option.achievement && option.achievement.lang,
            logging: !!(option.emulator && option.emulator.uplayLogging),
            log: debug,
          }));
          debug.log(
            `[${appid.appid}] Uplay R2 setup was incomplete (${report.issues.map((i) => i.code).join(', ')}) - validated repair in ${summary.runtimeDirs.join(', ')}`
          );
        } else if (broken) {
          debug.log(`[${appid.appid}] Uplay R2 setup is incomplete but cannot be auto-repaired (${report.issues.map((i) => i.code).join(', ')})`);
        }
      } catch (err) {
        debug.log(`[${appid.appid}] Uplay R2 auto-repair failed => ${err}`);
        // Nobody connects an antivirus alert during a scan to a setting they switched on days ago,
        // and the scan has no dialog of its own - so this failure is handed to the window.
        reportEmulatorPackageBlocked(err);
      }
    }

    let needsRuntimeFix = false;
    let runtimeFixReason = '';
    if (
      appid.data &&
      appid.data.type === 'file' &&
      resolvedGameDir &&
      hasSteamAchievementSchema &&
      /^[0-9]+$/.test(String(appid.appid)) &&
      option.emulator &&
      option.emulator.autoApplyNewGames !== false
    ) {
      try {
        resolvedEmu = resolvedEmu || detectEmulatorCached(resolvedGameDir);
        resolvedExe = resolvedExe || exeDetect.detect(resolvedGameDir, game.name || '', { dllPaths: resolvedEmu.dll });
        const arch = (resolvedExe && resolvedExe.full && pe.exeArch(resolvedExe.full)) || 'x64';
        const wanted = gbeInstaller.ARCH[arch] && gbeInstaller.ARCH[arch].file;
        const runtimeDirs = gbeInstaller.runtimeDllDirs({
          gameDir: resolvedGameDir,
          dllPaths: resolvedEmu.dll,
          exePath: resolvedExe && resolvedExe.full,
          steamSettings: appid.data.steamSettings,
          fallbackDir: resolvedGameDir,
        });
        // Every target folder has to hold the supported build, not just the first one that does -
        // see gbeInstaller.runtimeDllState for what that guards against on a packaged Unreal build.
        const cacheDir = _userDataPath ? toolCacheDir(_userDataPath, 'gbeFork') : null;
        const runtime = gbeInstaller.runtimeDllState({ dllDirs: runtimeDirs, arch, cacheDir });
        needsRuntimeFix = !!wanted && !!appid.data.steamSettings && !runtime.ready;
        runtimeFixReason = needsRuntimeFix ? (runtime.stale ? `refresh-${wanted}` : `missing-${wanted}`) : '';
      } catch (err) {
        debug.log(`[${appid.appid}] runtime emulator fix check failed => ${err}`);
      }
    }

    // What the automatic fix should do to this game: the two signals discovery carries, plus every
    // repairable finding of the diagnosis Game Health shows.
    let autoFix = { act: !!(appid.data && (appid.data.needsSchema || needsRuntimeFix)), fullSetup: true, repairData: false, codes: [], reason: 'discovery-signals' };
    let autoFixDiagnosis = null;
    if (
      appid.data &&
      appid.data.steamSettings &&
      hasSteamAchievementSchema &&
      resolvedGameDir &&
      option.emulator &&
      option.emulator.autoApplyNewGames !== false &&
      /^[0-9]+$/.test(String(appid.appid))
    ) {
      try {
        autoFixDiagnosis = diagnoseForAutomaticFix({
          appid: appid.appid,
          gameDir: resolvedGameDir,
          steamSettings: appid.data.steamSettings,
          schema: game,
        });
        autoFix = autoFixPlan.plan({
          report: { issues: autoFixDiagnosis.codes.map((code) => ({ code })) },
          repairableCodes: autoFixPlan.repairableCodesFor(option),
          needsSchema: !!appid.data.needsSchema,
          needsRuntimeFix,
          mode: option.emulator.autoApplyMode,
        });
        if (!autoFix.act && autoFix.reason !== 'nothing-flagged') {
          debug.log(`[${appid.appid}] automatic fix stands down - ${autoFix.reason}${autoFix.codes.length > 0 ? ` (${autoFix.codes.join(', ')})` : ''}`);
        }
      } catch (err) {
        debug.log(`[${appid.appid}] health diagnosis for the automatic fix failed => ${err}`);
      }
    }

    if (
      appid.data &&
      appid.data.steamSettings &&
      hasSteamAchievementSchema &&
      autoFix.act
    ) {
      // Run slow emulator repair in the background, but never on a game a loader like OnlineFix
      // already hooks in place - swapping the DLL breaks its emulation. The manual "Apply emulator
      // fix" action can still override.
      const workingCrackLoader = foreignCrackLoader;
      if (workingCrackLoader) {
        debug.log(`[${appid.appid}] automatic emulator fix skipped - ${workingCrackLoader.name} loader already present in ${resolvedGameDir}`);
      }
      const canAutoApply = !!(
        option.emulator &&
        option.emulator.autoApplyNewGames !== false &&
        resolvedGameDir &&
        realGameExePresent() &&
        _userDataPath &&
        !workingCrackLoader
      );
      const fixKey = `${appid.appid}:${resolvedGameDir || appid.data.steamSettings}`;
      // Fingerprint the steam_settings content BEFORE the attempt: a successful setup writes into
      // the folder (schema/configs), so an unchanged version on a later scan means the last attempt
      // achieved nothing - don't relaunch it until the cool-down passes or someone changes the folder.
      let settingsVersion = null;
      try {
        settingsVersion = computeFolderContentVersion(appid.data.steamSettings, { prefix: 'emusetup' });
      } catch (err) {
        debug.log(`[${appid.appid}] steam_settings content-version failed => ${err}`);
      }
      const lastAttempt = settingsVersion ? _emuSetupAttempts.get(fixKey) : null;
      if (!realGameExePresent()) {
        debug.log(`[${appid.appid}] automatic emulator fix skipped - no game executable found in ${resolvedGameDir}`);
      } else if (_emuFixInFlight.has(fixKey)) {
        debug.log(`[${appid.appid}] emulator setup already running in background - will appear fixed on a later scan`);
      } else if (lastAttempt && lastAttempt.version === settingsVersion && Date.now() - lastAttempt.at < EMU_SETUP_RETRY_MS) {
        debug.log(`[${appid.appid}] emulator setup skipped - steam_settings unchanged since the last attempt (cool-down)`);
      } else {
        if (settingsVersion) _emuSetupAttempts.set(fixKey, { version: settingsVersion, at: Date.now() });
        _emuFixInFlight.add(fixKey);
        const bgAppid = appid.appid;
        const bgGameDir = resolvedGameDir;
        const bgSteamSettings = appid.data.steamSettings;
        const bgNeedsSchema = !!appid.data.needsSchema;
        const bgWorkingCrackLoader = workingCrackLoader;
        const bgGameName = game.name;
        const bgEmu = resolvedEmu;
        const bgExe = resolvedExe;
        const bgPlan = autoFix;
        const bgDiagnosis = autoFixDiagnosis;
        // Snapshot the schema (shallow-copied list entries) so goldberg.repair reads a stable copy and
        // never races the foreground unlock-state merge that mutates the original list elements below.
        const bgSchema = {
          name: game.name,
          achievement: {
            total: game.achievement && game.achievement.total,
            list: game.achievement && Array.isArray(game.achievement.list) ? game.achievement.list.map((a) => ({ ...a })) : [],
          },
        };
        // One undo record for everything this pass writes into the game; a step that fails is rolled back.
        let autoRecord = null;
        (async () => {
          const autoRoots = () => gbeFixRoots({ gameDir: bgGameDir, gameName: bgGameName, steamSettings: bgSteamSettings, writableAppid: bgAppid, exePath: bgExe && bgExe.full, option });
          autoRecord = beginRecord(bgAppid, 'automatic-fix', autoRoots);
          // A step that failed goes back at once; what the pass writes after it gets a fresh record.
          const rollBackFailedStep = (err) => {
            failRecord(autoRecord, err);
            autoRecord = beginRecord(bgAppid, 'automatic-fix', autoRoots);
          };
          let fixedSteamSettingsDirs = [];
          let fixApplied = false;
          let healthRepaired = false;
          // A restore point before anything is written, as the manual fix takes one.
          const backupBeforeWrite = () => {
            if (!_userDataPath) return;
            try {
              gbeBackup.createBackup({
                goldberg,
                userDataPath: _userDataPath,
                appid: bgAppid,
                gameDir: bgGameDir,
                steamSettings: bgSteamSettings,
                log: debug,
              });
            } catch (err) {
              debug.log(`[${bgAppid}] pre-fix backup failed, continuing => ${err}`);
            }
          };
          // Same gate as the Uplay path: nothing is downloaded or written before the notice, and
          // "turn it off" stops this game rather than only the next one.
          if (canAutoApply && !(await announceAutomaticEmulatorFix())) {
            debug.log(`[${bgAppid}] automatic emulator fix stopped: automatic repair was switched off or not announced yet`);
          } else if (canAutoApply && bgPlan.repairData && bgDiagnosis) {
            /*
              Repair the data in place: the findings Game Health lists are about files, not about the
              emulator dll, and reinstalling a runtime that already works is both slower and more
              intrusive than writing the files it reads.
            */
            try {
              backupBeforeWrite();
              const summary = await repairHealthFindings({
                appid: bgAppid,
                gameDir: bgGameDir,
                diagnosis: bgDiagnosis,
                schema: bgSchema,
                option,
                exePath: bgExe && bgExe.full,
                codes: bgPlan.codes,
              });
              healthRepaired = true;
              // Only a repair that unblocked recording says the game is ready; see BLOCKING_REPAIR_CODES.
              fixApplied = bgNeedsSchema || bgPlan.codes.some((code) => BLOCKING_REPAIR_CODES.has(code));
              fixedSteamSettingsDirs = [summary.steamSettings];
              debug.log(
                `[${bgAppid}] automatic health repair complete in ${summary.steamSettings} (${summary.achievementsJson.length} achievements` +
                  `${bgPlan.codes.length > 0 ? `, for ${bgPlan.codes.join(', ')}` : ''})`
              );
            } catch (err) {
              rollBackFailedStep(err);
              debug.log(`[${bgAppid}] automatic health repair failed => ${err}`);
              reportEmulatorPackageBlocked(err);
            }
          } else if (canAutoApply) {
            try {
              const setup = await autoApplyEmulatorFix({
                gameDir: bgGameDir,
                gameName: bgGameName,
                appid: bgAppid,
                steamSettings: bgSteamSettings,
                option,
                detectedEmu: bgEmu,
                detectedExe: bgExe,
                schema: bgSchema,
                requireGameExecutable: true,
                onlyIfUnconfigured: true,
                beforeWrite: backupBeforeWrite,
              });
              fixedSteamSettingsDirs = setup.steamSettingsDirs || [];
              fixApplied = !setup.skipped;
              if (setup.skipped) {
                debug.log(`[${bgAppid}] automatic emulator fix skipped - ${setup.reason}`);
              } else {
                debug.log(
                  `[${bgAppid}] automatic emulator fix complete (GBE Fork ${setup.tag || 'cached'}${runtimeFixReason ? `, ${runtimeFixReason}` : ''})`
                );
                // The scan's own pass skipped these while no emulator was there to read them.
                for (const dir of fixedSteamSettingsDirs) {
                  if (dir) await writeRuntimeConfigs({ appid: bgAppid, steamSettings: dir, option, exePresent: () => !!(bgExe && bgExe.full && fs.existsSync(bgExe.full)), record: false });
                }
              }
            } catch (err) {
              rollBackFailedStep(err);
              debug.log(`[${bgAppid}] automatic emulator fix failed => ${err}`);
              reportEmulatorPackageBlocked(err);
            }
          }

          /*
            Writing a missing achievements.json is still writing into someone's game folder, and it
            arrives with configs.app.ini/configs.main.ini/configs.user.ini in tow. It ran on every
            scan regardless of the automatic-repair setting; it follows the setting now, like the
            DLL swap above it.
          */
          const schemaRepairDirs = new Set();
          const gameExeStillPresent = () => !!(bgExe && bgExe.full && fs.existsSync(bgExe.full));
          if (healthRepaired) {
            // The health repair above wrote the schema into the folder the emulator reads; rewriting
            // it here would only undo its choice of folder.
          } else if (canAutoApply && (await announceAutomaticEmulatorFix())) {
            if (!bgWorkingCrackLoader && bgNeedsSchema && gameExeStillPresent() && goldberg.readLocalSchema(bgSteamSettings).length === 0) schemaRepairDirs.add(bgSteamSettings);
            for (const dir of fixedSteamSettingsDirs) {
              if (dir && gameExeStillPresent() && goldberg.readLocalSchema(dir).length === 0) schemaRepairDirs.add(dir);
            }
          } else if (bgNeedsSchema) {
            debug.log(`[${bgAppid}] schema repair skipped - automatic repair is off; use Repair on the game to write it`);
          }

          // Icons the last repair gave up on, retried on the same three-day cadence steam.js uses for
          // descriptions and covers, or a game whose art wasn't published yet would never look again.
          const iconRecheckDirs = new Set();
          for (const dir of [bgSteamSettings, ...fixedSteamSettingsDirs]) {
            if (!dir || schemaRepairDirs.has(dir) || !gameExeStillPresent()) continue;
            if (goldberg.needsArtworkRecheck(dir)) iconRecheckDirs.add(dir);
          }

          if (schemaRepairDirs.size > 0) {
            const downloadIcon =
              option.achievement && option.achievement.goldbergDownloadIcons
                ? (() => {
                    const request = require('request-zero');
                    return async (url, dir) => {
                      // The raw schema URL routinely 404s for a new appid whose achievement art is
                      // not on Steam's primary CDN yet (see resolveWorkingIconUrl); try the mirror
                      // list the same way AW's own icon cache already does before giving up on it.
                      const resolved = (await steam.resolveWorkingIconUrl(bgAppid, url)) || url;
                      const r = await request.download(resolved, dir);
                      return r && r.path;
                    };
                  })()
                : undefined;
            for (const steamSettingsDir of schemaRepairDirs) {
              try {
                const summary = await goldberg.repair({
                  steamSettings: steamSettingsDir,
                  appid: bgAppid,
                  schema: bgSchema,
                  downloadIcon,
                  fetchDlc: (id) => steam.getDLCList(id),
                  fetchStats: (id) => fetchCommunityStats(id, { cacheDir: _userDataPath || userDataDir() }),
                  // Same two opt-ins as the runtime configs above: repairing a schema must not
                  // quietly enable every DLC or stamp a Windows username into the emulator identity.
                  writeDlc: option.emulator.manageDlc === true,
                  ...goldberg.userIdentity(option, schemaLanguage.get(bgAppid) || (option.achievement && option.achievement.lang)),
                });
                debug.log(
                  `[${bgAppid}] wrote missing achievements.json schema (${summary.achievementsJson.length} entries) to ${steamSettingsDir}` +
                    (downloadIcon ? ` + icons: ${summary.icons.downloaded} dl, ${summary.icons.failed} fail` : '') +
                    // Say why, or the log reads as 150 mystery failures. A whole set that 404s is
                    // Steam not hosting this appid's achievement art yet, not a broken install.
                    (summary.icons.unavailable ? ' (no achievement artwork published for this appid yet)' : '') +
                    (summary.dlc ? ` + ${summary.dlc.count} DLC(s)` : '') +
                    (summary.user && summary.user.language ? ` + lang ${summary.user.language}` : '')
                );
                // The schema this repair just wrote must not sit behind a remembered "not here".
                steam.forgetLocalSchemaLocations();
                try {
                  const runtime = goldberg.seedRuntimeSave({
                    appid: bgAppid,
                    schema: bgSchema,
                    steamSettings: steamSettingsDir,
                    types: ['gbe'],
                  });
                  if (runtime.created.length > 0) {
                    debug.log(`[${bgAppid}] seeded GBE runtime achievements (${runtime.entries} locked entries) at ${runtime.created.map((r) => r.file).join(', ')}`);
                  }
                } catch (seedErr) {
                  debug.log(`[${bgAppid}] could not seed GBE runtime achievements after schema repair => ${seedErr}`);
                }
              } catch (err) {
                debug.log(`[${bgAppid}] could not auto-write achievements.json schema to ${steamSettingsDir} => ${err}`);
              }
            }
          }

          if (iconRecheckDirs.size > 0 && option.achievement && option.achievement.goldbergDownloadIcons) {
            const request = require('request-zero');
            for (const steamSettingsDir of iconRecheckDirs) {
              try {
                const summary = await goldberg.repair({
                  steamSettings: steamSettingsDir,
                  appid: bgAppid,
                  schema: bgSchema,
                  downloadIcon: async (url, dir) => {
                    const resolved = (await steam.resolveWorkingIconUrl(bgAppid, url)) || url;
                    const r = await request.download(resolved, dir);
                    return r && r.path;
                  },
                  // Art only: leave the schema, the appid file and every config exactly as they are.
                  preserveRichSchema: true,
                  writeAppId: false,
                  writeDlc: false,
                  writeMain: false,
                });
                debug.log(
                  `[${bgAppid}] artwork recheck in ${steamSettingsDir}: ${summary.icons.downloaded} dl, ${summary.icons.failed} fail` +
                    (summary.icons.unavailable ? ' (still not published - will look again in 3 days)' : '')
                );
              } catch (err) {
                debug.log(`[${bgAppid}] artwork recheck failed for ${steamSettingsDir} => ${err}`);
              }
            }
          }

          // Notify the daemon so it can fire the "emulator fix applied" toast (the old in-band
          // emulatorJustFixed marker can't reach it anymore - this setup finishes after onGame ran).
          if (fixApplied && _onEmulatorFixed) {
            try {
              _onEmulatorFixed({ appid: bgAppid, name: bgGameName });
            } catch (err) {
              debug.log(`[${bgAppid}] emulator-fixed handler failed => ${err}`);
            }
          }
        })()
          .catch((err) => debug.log(`[${bgAppid}] background emulator setup error => ${err}`))
          .finally(() => {
            endRecord(autoRecord);
            _emuFixInFlight.delete(fixKey);
          });
      }
    }

    // Auto-seed playtime tracking: when we know the game's install folder, detect its main executable
    // and pre-register it in the watchdog gameIndex so playtime is tracked without the user having to
    // launch the game once first. The same exe detection also doubles as the "really installed" disk
    // proof used by the "show installed only" toggle (see game.installed below).
    let hasResolvedExe = false;
    // Goldberg SocialClub has its own dedicated seed below (it needs the resolved Steam release and has
    // no install folder to run exe detection on). Without this guard the generic playtime seed would
    // run exe detection on the emulator's SAVE directory and register e.g. "SmartSteamEmu" as a real
    // game when a non-SocialClub watched folder was misclassified - folder roots must never become gameIndex entries.
    // A card titled with its bare appid must never reach the watchdog's index: that name is what
    // playtime cards and live notifications would show, and it would outlive the failed lookup that
    // produced it. Skip the seed and let the next scan write the real title.
    if (game.name && !game.nameUnresolved && !(appid.data && appid.data.type === 'socialclub')) {
      // Carry the Ubisoft product id into the watchdog's index. The emulator names its save folder
      // with that id, so without the pair the watchdog cannot tell which game an unlock under
      // "Goldberg UplayEmu Saves\<uplayId>" belongs to, and Uplay R2 games never fire a live
      // notification - they only appear after a manual refresh.
      const seedUplayId = (appid.data && appid.data.uplayId) || (appid.data && appid.data.uplayR2 ? uplayR2.resolveGameIdentity({ appid: appid.appid, name: game.name, gameDir: resolvedGameDir }).uplayId : '');
      // `exePath` is set when the binary was found on disk: the folder is what lets two games that
      // ship the same executable name both keep it (the Watchdog matches the running path).
      const seed = (binary, how, exePath = '') => {
        // A binary another game claims with better evidence stays there; writing the losing claim
        // only made reconcile() clear it again after every scan. The identity row still seeds.
        // GTA VI's launchers stay open beside the game, and the Watchdog knows its runtimes by itself.
        const refused = appid.appid === meritline.APPID && meritline.isLauncher(binary);
        const claimable = !refused && !gameIndex.binaryClaimedByBetterMatch(appid.appid, game.name, binary, exePath);
        gameIndex.upsert({
          appid: appid.appid,
          name: game.name,
          binary: claimable ? binary : '',
          exePath: claimable ? exePath : '',
          ...gameIndexArtwork(game),
          source: appid.source,
          steamappid: game.steamappid || undefined,
          uplayId: seedUplayId,
        });
        if (claimable) debug.log(`[${appid.appid}] auto-seeded playtime tracking${how}: binary="${binary}"`);
        else if (refused) debug.log(`[${appid.appid}] playtime seed kept without binary: "${binary}" only starts the game`);
        else debug.log(`[${appid.appid}] playtime seed kept without binary: "${binary}" belongs to another game`);
      };

      try {
        let seeded = false;
        // The executable the user picked (or the launch panel recorded) is what Play starts, so it is
        // also what gets watched: a rescan must never put a detected one back over it (#193).
        const configuredPath = gameIndex.configuredExe(appid.appid);
        const configured = configuredPath && /\.exe$/i.test(configuredPath) && fs.existsSync(configuredPath) ? configuredPath : '';
        // What the index already watches counts as an earlier detection: a scan that finds nothing
        // must not hand the watch from the game back to a configured launcher.
        // A bootstrapper named by launch metadata alone (no path) was never seen running as this game.
        const indexed = gameIndex.get(appid.appid);
        const strayBootstrapper = !!indexed && !indexed.exePath && isLaunchBootstrapper(indexed.binary);
        const known = indexed && !strayBootstrapper ? indexed.exePath || indexed.binary || '' : '';
        // The set, recorded or detected exe can be a launcher: the watch goes to the game it starts. Play is left alone.
        const gameStartedBy = (launcher, dir, opts) => {
          if (appid.appid !== meritline.APPID) return exeDetect.gameBehind(launcher, dir, game.name, opts);
          const runtime = meritline.isLauncher(launcher) ? meritline.runtimeBehind(launcher, appHosts()) : '';
          return runtime ? { name: path.basename(runtime), full: runtime } : null;
        };
        // GreenLuma's record names no folder, while Steam's manifest does.
        const seedDir = resolvedGameDir || (dataType === 'reg' ? require('./steamLibrary.js').installDirOf(appid.appid) : '');
        // 1) On-disk detection, when the install folder is known. This is also the "really
        //    installed" proof used by the "show installed only" toggle, so only a real executable
        //    found here may set hasResolvedExe.
        if (seedDir) {
          const gameDirKey = path.resolve(seedDir).toLowerCase();
          if (_seededGameDirs.has(gameDirKey) && !configured) {
            debug.log(`[${appid.appid}] playtime auto-seed skipped: install folder already has a detected executable`);
            // Another game seeded this folder first; that decides the watch, not whether this one is installed (#252).
            hasResolvedExe = !!(resolvedExe || resolvedExeHint);
            if (!hasResolvedExe && !resolvedGameDir) hasResolvedExe = !!exeDetect.detect(seedDir, game.name);
            seeded = true;
          } else {
            const emu = resolvedEmu || detectEmulatorCached(seedDir);
            const foundExe = resolvedExe || exeDetect.detect(seedDir, game.name, { dllPaths: emu.dll }) || resolvedExeHint;
            hasResolvedExe = !!foundExe;
            // Not offered to Play for a folder only Steam's manifest names: Steam starts that game.
            if (resolvedGameDir) {
              resolvedExe = foundExe || resolvedExe;
              if (!resolvedExeConfident && foundExe && foundExe.confident) resolvedExeConfident = true;
            }
            const exeInfo = (foundExe && gameStartedBy(foundExe.full || foundExe.name, seedDir, { dllPaths: emu.dll, named: dataType === 'manual' })) || foundExe;
            const tracked = pickTrackedExe(configured, exeInfo ? exeInfo.full || exeInfo.name : known);
            if (tracked) {
              _seededGameDirs.add(gameDirKey);
              const fromConfigured = tracked === configured;
              seed(path.basename(tracked), fromConfigured ? ' from the configured executable' : '', fromConfigured || (exeInfo && exeInfo.full) ? tracked : '');
              seeded = true;
            }
          }
        }

        // 2) The executable the user picked. A game known only through its emulator's save folder
        //    and not by a Steam appid (Nemirtingas Epic, #114) has no install folder for step 1.
        const behind = !seeded && configured && (!known || isLaunchBootstrapper(known)) ? gameStartedBy(configured, path.dirname(configured), { named: true }) : null;
        if (behind) {
          seed(behind.name, ' from the launcher set for it', behind.full);
          seeded = true;
        }
        if (!seeded && configured && pickTrackedExe(configured, known) === configured) {
          seed(path.basename(configured), ' from the configured executable', configured);
          seeded = true;
        }

        // 3) Launch metadata, for every game step 1 could not name a binary for - an obfuscated/renamed
        //    exe, a launcher-only install, or no install folder at all (the normal state for a game AW
        //    only knows through its emulator's save folder). Fetched through the main-process stealth
        //    browser (SteamDB 403s plain requests), disk-cached, best-effort - NOT awaited, since a
        //    5-20s serialized page load per game would blow the per-game load timeout and drop games.
        if (!seeded && /^[0-9]+$/.test(String(appid.appid)) && !gameIndex.has(appid.appid)) {
          const dirToMark = seedDir;
          seedPlaytimeFromSteamDb(appid.appid, (binary) => {
            if (dirToMark) _seededGameDirs.add(path.resolve(dirToMark).toLowerCase());
            seed(binary, ' from SteamDB');
          });
        }
      } catch (err) {
        debug.log(`[${appid.appid}] playtime auto-seed failed: ${err}`);
      }
    }

    // Surface the launch exe for the renderer's launch panel only when it is either supplied by
    // the launcher itself (Epic/GOG/EA/Xbox manifests) or passed the conservative confidence gate.
    // Ambiguous folders are deliberately NOT exposed here - reconcile() / Play will ask the user
    // instead of guessing.
    resolvedExe = resolvedExe || resolvedExeHint;
    if (resolvedExe && resolvedExeConfident) {
      game.exe = resolvedExe.full;
      game.exeConfident = true;
      // A collection launcher starts one of its games by arguments (EVAC's --game <id>).
      const launchArgs = appid.data && typeof appid.data.launchArgs === 'string' ? appid.data.launchArgs : '';
      if (launchArgs && appid.data.exe && path.resolve(appid.data.exe) === path.resolve(game.exe)) game.launchArgs = launchArgs;
    }

    // Goldberg SocialClub has no install folder (its data lives in %APPDATA%), but the Watchdog
    // still needs a gameIndex entry (with the resolved Steam release) to attribute a live unlock
    // under "Goldberg SocialClub Emu Saves\<Game>\<profile>\…" back to this game.
    if (appid.data && appid.data.type === 'socialclub' && game.name && game.steamappid && /^[0-9]+$/.test(String(game.steamappid))) {
      try {
        // The row itself is what the Watchdog needs; the binary only sharpens process matching.
        // Write the row now and let the (slow, browser-backed) SteamDB lookup fill the binary in
        // afterwards, so this never sits on the game-load critical path either.
        const row = {
          appid: appid.appid,
          name: game.name,
          ...gameIndexArtwork(game),
          source: appid.source,
          steamappid: game.steamappid,
        };
        gameIndex.upsert(row);
        debug.log(`[${appid.appid}] seeded SocialClub gameIndex (Steam ${game.steamappid})`);
        seedPlaytimeFromSteamDb(game.steamappid, (binary) => {
          gameIndex.upsert({ ...row, binary });
          debug.log(`[${appid.appid}] SocialClub gameIndex binary resolved: "${binary}"`);
        });
      } catch (err) {
        debug.log(`[${appid.appid}] SocialClub gameIndex seed failed: ${err.message || err}`);
      }
    }

    // Ubisoft Connect official entries also need a gameIndex row so the Watchdog's live spool watcher
    // can attribute a <productId>.spool change back to the app's resolved game name and Steam release
    // - including titles resolved generically from the configurations block or the local Steam library.
    if (appid.data && (appid.data.type === 'ubisoftOfficial' || appid.data.type === 'runeUplay') && game.name && appid.data.uplayId) {
      try {
        gameIndex.upsert({
          appid: appid.appid,
          name: game.name,
          binary: '',
          ...gameIndexArtwork(game),
          source: appid.source,
          steamappid: game.steamappid || undefined,
          uplayId: String(appid.data.uplayId),
        });
        debug.log(`[${appid.appid}] seeded Ubisoft Connect gameIndex (${game.name}${game.steamappid ? `, Steam ${game.steamappid}` : ''})`);
      } catch (err) {
        debug.log(`[${appid.appid}] Ubisoft Connect gameIndex seed failed: ${err.message || err}`);
      }
    }

    await addAccountAchievements(game, dataType, appids, option.achievement.lang);

    for (let appid of appids) {
      let appliedFromThisSource = false;
      // Achievements this save already unlocked under one spelling (RUNE: "Lumiere" beside LUMIERE).
      const earnedInThisSource = new Set();

      let root = {};
      try {
        /*
          The chain below is driven by the primary record's type, which is what a merged game reads
          each of its sources as. An account-library source is not a save file sitting beside the
          local copy: it carries its own state and its own reader, so it is dispatched on its own
          type before the chain, and only when it differs from the record's.
        */
        const read = await readRecordUnlocks(dataType, appid, game, option, { readUplayR2Save, warnEmptyAchievementFileOnce });
        if (read === NO_RECORD_TO_READ) continue;
        root = read;
      } catch (err) {
        // A missing save file is the normal 0%-game case (emulator made the folder but nothing is
        // unlocked yet) - the game still shows with its full schema, all locked. Log it as info, not
        // a scary error, so the debug log highlights real parse failures instead of expected 0% games.
        if (/No achievement (?:file )?found/.test(String(err))) {
          debug.log(`[${appid.appid}] No unlocked achievements yet (0%) in '${appid.data.path}'`);
        } else {
          // Which of a merged game's records failed is the first thing anyone reading this log
          // needs: the appid alone is shared by all of them.
          debug.error(`[${appid.appid}] Error parsing local achievements data from the ${describeRecord(appid)} record => ${err}`);
        }
      }

      const hasSteamSettings = Boolean(appid.data && appid.data.steamSettings);
      const saveFolders =
        typeof appid.data.path === 'string' && appid.data.path ? [appid.data.path, ...(Array.isArray(appid.data.aliasSavePaths) ? appid.data.aliasSavePaths : [])] : [];
      let progressSchema = [];
      if (needsProgressMapping(root, { steamSettings: hasSteamSettings ? appid.data.steamSettings : null, saveFolders })) {
        try {
          // Stats with nothing local to map them: a CODEX/RUNE stats file, or GBE stat files under a
          // steam_settings that ties no counter or under none AW located (#232).
          const hasStats = (Array.isArray(root.__rawStatKeys) && root.__rawStatKeys.length > 0) || hasStatFiles(saveFolders);
          // Those still map through the Steam client's schema when it has one.
          let schema = resolveProgressSchema({
            appid: appid.appid,
            localSchema: hasSteamSettings ? goldberg.readLocalSchema(appid.data.steamSettings) : [],
            steamStatsDir: hasStats ? await steamStatsDir() : null,
            cacheDir: _userDataPath,
          });
          // Else the community copy of Steam's schema.
          if (schema.length === 0 && hasStats) {
            schema = await (appid.source === 'epic' ? fetchEpicProgressSchema : fetchCommunityProgressSchema)(appid.appid, { cacheDir: _userDataPath, list: game.achievement.list });
            if (schema.length > 0) debug.log(`[${appid.appid}] progress schema fetched from games-infos-datas (${schema.length})`);
          }
          // GBE's stat files hold a counter's current value, in every save folder of the game (#168);
          // the Watchdog reads those of the folder it watches, typed by steam_settings when known.
          if (saveFolders.length > 0) addSaveStats(root, { folders: saveFolders, steamSettings: appid.data.steamSettings || null, schema });
          progressSchema = schema;
          if (schema.length > 0) debug.log(`[${appid.appid}] stats mapped through a progress schema of ${schema.length} achievement${schema.length === 1 ? '' : 's'}`);
        } catch (err) {
          debug.log(`[${appid.appid}] local stat progress mapping failed => ${err}`);
        }
      }

      // The save read as the Watchdog reads it: stats folded in and dropped, so a schema entry
      // literally named "stat_1" is never looked for, and each entry's state.
      let saved = saveState(root, { source: game.source, schema: progressSchema });

      if (game.achievement.list.length === 0 && saved.length > 0) {
        // No schema to match against at all (e.g. the game has no real Steam achievements) -
        // iterating would just spam one ACH_NOT_FOUND_IN_SCHEMA warning per save entry.
        debug.warn(`[${appid.appid}] Local save has ${saved.length} achievement entr${saved.length === 1 ? 'y' : 'ies'} but the schema has none - skipping match`);
        saved = [];
      }

      const includeCrc = saved.some((item) => item.crc);
      const schemaIndex = buildAchievementSchemaIndex(game.achievement.list, { includeCrc });

      // Counted, not logged one by one: a save whose api-names no longer line up with the schema
      // (renamed prefix, deleted achievements, a repack that swapped the emulator layer) misses on
      // every entry, and logging each one writes hundreds of identical lines per game per scan -
      // enough to churn the 2 MB parser.log rotation on its own. The aggregate carries the same signal.
      let badTimeLogged = false;
      const applySaved = (index, item) => {
        try {
          let achievement = findAchievementInSchema(index, item.entry, item.key);
          if (!achievement) throw 'ACH_NOT_FOUND_IN_SCHEMA';

          // Epoch seconds from here on (saveState.js); a stamp past milliseconds is a broken save, named once (#212).
          const parsed = { ...item.state };
          const rawTime = Number(item.rawUnlockTime);
          if (rawTime >= UNREADABLE_TIME && !badTimeLogged) {
            badTimeLogged = true;
            const readAs = parsed.UnlockTime > 0 ? `read as ${new Date(parsed.UnlockTime * 1000).toISOString()}` : 'left undated';
            debug.warn(`[${appid.appid}] "${game.name}" (${game.source}): ${item.key} unlock time ${rawTime} is not in seconds or milliseconds, ${readAs}`);
          }

          if (isDuplicate) {
            if (parsed.Achieved && !achievement.Achieved) {
              achievement.Achieved = true;
            }

            if (
              (!achievement.CurProgress && parsed.CurProgress > 0) ||
              (parsed.CurProgress > 0 && parsed.MaxProgress == achievement.MaxProgress && parsed.CurProgress > achievement.CurProgress)
            ) {
              achievement.CurProgress = parsed.CurProgress;
            }

            if (!achievement.MaxProgress && parsed.MaxProgress > 0) {
              achievement.MaxProgress = parsed.MaxProgress;
            }

            if (option.achievement.timeMergeRecentFirst) {
              if (!achievement.UnlockTime || achievement.UnlockTime == 0 || parsed.UnlockTime > achievement.UnlockTime) {
                achievement.UnlockTime = parsed.UnlockTime;
              }
            } else {
              if (!achievement.UnlockTime || achievement.UnlockTime == 0 || (parsed.UnlockTime > 0 && parsed.UnlockTime < achievement.UnlockTime)) {
                achievement.UnlockTime = parsed.UnlockTime;
              }
            }
          } else {
            applyOwnSourceEntry(achievement, parsed, earnedInThisSource);
          }
          appliedFromThisSource = true;
        } catch (err) {
          if (err === 'ACH_NOT_FOUND_IN_SCHEMA') return false;
          debug.error(`[${appid.appid}] Unexpected Error: ${err}`);
        }
        return true;
      };
      let missed = saved.filter((item) => !applySaved(schemaIndex, item));
      // Achievements an update or a DLC added: the save already has them, the cached list does not yet.
      if (missed.length > 0 && steamSchemaAppid) {
        const cfg = {
          appID: steamSchemaAppid,
          lang: option.achievement.lang,
          fastStart: option.fastStart === true,
          disableAutoRefresh: option.achievement.disableAutoRefresh === true,
        };
        if ((await steam.recheckForUnknownAchievements(cfg, game.achievement.list)) > 0) {
          const grownIndex = buildAchievementSchemaIndex(game.achievement.list, { includeCrc });
          missed = missed.filter((item) => !applySaved(grownIndex, item));
        }
      }
      const schemaMissCount = missed.length;
      if (schemaMissCount > 0) {
        debug.warn(
          `[${appid.appid}] ${schemaMissCount} saved achievement${schemaMissCount === 1 ? '' : 's'} not found in the game schema - probably deleted or renamed over time`
        );
      }
      // Only once a whole source has been applied is the next one a merge. Setting this per
      // achievement made every entry after the first take the merge branch inside its OWN source,
      // and that branch never writes a zero, so a counter still at 0 stayed undefined instead.
      if (appliedFromThisSource) isDuplicate = true;
    }
    addLauncherUnlocks(game, appids);
    game.achievement = withoutRemoved(withoutUnearnedArchived(game.achievement));
    game.achievement.unlocked = game.achievement.list.filter((ach) => ach.Achieved == 1).length;
    // Reconcile the denominator with the real achievement list. A schema/list desync could leave
    // `total` at 0 (or below the number actually displayed), producing the "39 / 0" the UI shows for a
    // completed game and percentages above 100%. The list is what the detail view renders, so it is the
    // authoritative count; never let total be smaller than it.
    if (!Number.isFinite(game.achievement.total) || game.achievement.total < game.achievement.list.length) {
      game.achievement.total = game.achievement.list.length;
    }

    /*
      Steam answered, and answered that this appid publishes no achievements at all (steam.js stamps
      emptyCheckedAt only on a lookup that came back). "This game has none" and "AW could not read
      the schema" both leave total at 0, and everything downstream used to read the second one into
      the first: The Sims 4 was reported as not tracked, and offered an emulator setup that has
      nothing to install. Only a verdict travels here - absent means "not settled", never "empty".
    */
    game.achievement.none = game.achievement.list.length === 0 && Number(game.emptyCheckedAt) > 0;

    // Does anything other than a cache entry say this game exists? A watchdog cache import with no
    // save and no install folder is kept only for unlocks of a game AW itself showed (rememberedGames).
    game.evidenceless =
      dataType === 'cached' && !resolveAchievementDataPath(appid.data || {}) && !(appid.data && appid.data.gameDir) && !isRememberedGame(appid, game) ||
      (askReader(appid, 'needsUnlock', false) && game.achievement.unlocked === 0);
    rememberSeenGame(option, appid, dataType, game);

    // Mark whether the game has a verified installation for the filter.
    game.installed = installState.isInstalled({
      alwaysInstalled: recordIs(dataType, 'alwaysInstalled'),
      hasResolvedExe,
      trustedInstalled: recordClaimsInstall(appid),
    });

    // The renderer never receives appid.data, but it needs to know an entry came from the legitimate
    // Steam account to offer a client install instead of a file picker.
    game.steamOfficial = dataType === 'steamAPI';

    // With no Steam connection, the Map is empty and everything stays owned: today's behavior.
    game.ownership = game.steamOfficial ? _steamOwnership.get(String(appid.appid)) || 'owned' : '';
    game.familyOwners = game.ownership === 'family' ? _steamFamilyOwners.get(String(appid.appid)) || [] : [];

    return game;
  } catch (err) {
    // `requestedAppid` is a discovery RECORD ({appid, data}), not an id - interpolating it printed
    // "[object Object]" and made the one error line in the log useless for finding the game.
    const id = requestedAppid?.appid ?? requestedAppid;
    if (err && err.code === 'NO_ACHIEVEMENTS') debug.log(`[${id}] ${err.message} - not listed`);
    else debug.error(`[${id}] Error parsing local achievements data => ${err} > SKIPPING`);
  }
};

// True when every folder the last full discovery read still has the timestamp it had then. The
// background new-install poll uses this to skip a scan it doesn't need; it only sees filesystem
// sources, so a caller must still run a real discovery for the ones in a database or the registry.
module.exports.discoveryInputsUnchanged = () => dirFingerprint.matches(_discoverFingerprint);

// The folders the latest discovery read, for a host started later to compare against.
module.exports.getDiscoverFingerprint = () => (_discoverFingerprint ? dirFingerprint.copy(_discoverFingerprint) : null);
module.exports.restoreDiscoverFingerprint = (dirs) => {
  if (!Array.isArray(dirs) || dirs.length === 0) return false;
  _discoverFingerprint = dirFingerprint.copy(dirs);
  return true;
};

// Every file the listed games' unlock state is read from. A record's own data path covers the
// emulator and crack sources; a legit Steam entry has no path of its own, but Steam rewrites one
// stats file per game per user, and that file is the only local proof one of them unlocked.
function achievementDataFiles(appidList) {
  const files = [];
  for (const entry of appidList || []) {
    const records = Array.isArray(entry && entry._sources) && entry._sources.length > 0 ? entry._sources : [entry];
    for (const record of records) {
      const data = (record && record.data) || {};
      files.push(...achievementDataPaths(data));
      if (data.launcherCopy) files.push(recompAchievements.storeFile(data.launcherCopy.dataDir));
      try {
        files.push(...askReader(record && record.appid ? record : { ...record, appid: entry && entry.appid }, 'stateFiles', []));
      } catch (err) {
        if (debug) debug.log(`[${record.appid}] unlock state files not listed for the reuse check => ${err}`);
      }
    }
  }
  return files;
}

// Every file a scan's list depends on beyond the folders it walked.
function scanInputFiles(appidList, source) {
  return [...achievementDataFiles(appidList), schemaLanguage.file(), ...accountLibraryFiles(source)];
}

// What the last full scan was built from, for the caller to store beside the library it produced.
// Null after a scoped scan: it looked at a subset, so it proves nothing about the whole library.
module.exports.getScanFingerprint = () => _scanFingerprint;

// The appids the last full scan discovered, rendered or not.
module.exports.getDiscoveredAppids = () => (_lastDiscoveredAppids ? _lastDiscoveredAppids.slice() : null);

// True when every folder and unlock file that fingerprint recorded still reads the same. Blind to
// sources with no file behind them (the official Epic library, Steam progress made on
// another PC - but not Ubisoft Connect, which does report a path), so
// the caller must cap how long a match is trusted.
module.exports.scanInputsUnchanged = (fingerprint) => scanFingerprint.matches(fingerprint);

// Reusing a stored library skips discovery, so hand the background poll the folders that library
// was built from - without them every one of its ticks would fall back to a full discovery walk.
module.exports.restoreScanFingerprint = (fingerprint) => {
  const dirs = fingerprint && Array.isArray(fingerprint.dirs) ? fingerprint.dirs : null;
  if (!dirs || dirs.length === 0) return false;
  module.exports.restoreDiscoverFingerprint(dirs);
  _scanFingerprint = { dirs: dirFingerprint.copy(_discoverFingerprint), files: Array.isArray(fingerprint.files) ? fingerprint.files : [] };
  _readAheadDirs = dirs.map(([dir]) => dir);
  return true;
};

// A stored library that is about to be rebuilt still says which folders the rebuild will read.
module.exports.hintScanFolders = (fingerprint) => {
  const dirs = fingerprint && Array.isArray(fingerprint.dirs) ? fingerprint.dirs : null;
  if (dirs && dirs.length > 0) _readAheadDirs = dirs.map(([dir]) => dir);
};

// Manual refresh: forget the memoized install-folder walks so a game patched in place is re-read.
module.exports.forgetInstallScanCache = () => {
  exeCandidateCache.forget();
  exeCandidateCache.flush();
  _discoverFingerprint = null;
  _scanFingerprint = null;
  // A title that matched nothing on Steam an hour ago (a release too new for the bulk app list) is
  // worth asking about again when someone hits refresh.
  _manualAppidByTitle.clear();
};

// F5 and the refresh button only: a folder added a few seconds ago must be walked now, while a
// Settings save keeps serving the discovery it ran a moment before.
module.exports.forgetDiscoveryCache = () => {
  _discoverCache = null;
};

// Lightweight discovery-only pass: runs the same folder/library walk makeList uses but skips the
// heavy per-game achievement/icon loading. Returns the list of discovered appids (as strings).
// Used by the renderer's periodic background detection to spot newly-installed games cheaply and
// decide whether a full refresh (which re-seeds the watchdog gameIndex) is worth running.
module.exports.detectInstalledAppids = async (option) => {
  try {
    const list = await inScan(() => discoverWithCache(option, option.steam.main));
    return list.map((g) => String(g.appid));
  } catch (err) {
    debug.error(`detectInstalledAppids failed => ${err}`);
    return [];
  }
};

// Started after this pass and never awaited, so a fetched game is new to the next pass, which refreshes the library.
function fetchUbisoftArchivesAfterPass(source) {
  ubisoftOfficial
    .fetchMissingArchives({ enabled: ubisoftSourceLevel(source) > 0 })
    .then((landed) => {
      if (landed === 0) return;
      _discoverCache = null;
      debug.log(`[ubisoft] fetched ${landed} achievement archive(s) for installed games - they appear from the next scan`);
    })
    .catch((err) => debug.log(`[ubisoft] archive fetch pass failed => ${err}`));
}

/*
  The periodic pass of the background poll once the folders the last full discovery read are proven
  unchanged: only the launcher databases, the registry and the account libraries can still hold a
  new game, so no game folder is walked (on hard drives that walk was heard every 15 minutes, #244)
  and the full pass's caches and baseline stay as they were. Its appids are only comparable with an
  earlier pass of its own: without the folder sources some games group under other ids.
*/
module.exports.detectRegistryAppids = async (option) => {
  try {
    const list = await withHostsMemo(() => dirCache.withScope(() => discoverInScope(option.achievement_source, option.steam.main, null, { walkFolders: false })));
    fetchUbisoftArchivesAfterPass(option.achievement_source);
    return list.map((g) => String(g.appid));
  } catch (err) {
    debug.error(`detectRegistryAppids failed => ${err}`);
    return [];
  }
};

// Steam ownership for the current refresh. Empty by default: with no Steam connection the Map stays
// empty, classify() reports nothing, and every entry keeps today's behavior.
// The whole step blocks the scan, and none of the calls under it carries its own deadline: a Steam
// endpoint that accepts the connection and then never answers used to hold the game list forever.
// Ownership only decorates entries, so giving up on it is always better than not listing the games.
const STEAM_OWNERSHIP_TIMEOUT_MS = 15000;
let _steamOwnership = new Map();
let _steamFamilyOwners = new Map();
// The connected session for this scan, so a game with no local stats file can still be asked about.
// Held here rather than fetched per game: one IPC round trip for the whole library.
let _steamSession = null;

// One read per refresh: steamAccount's 6-hour cache absorbs closely-spaced scans, and classify()
// marks nothing stale when the list comes back empty. The token comes from the main process, which
// owns the encrypted session; outside the renderer ipcInvoke returns null and this step is just skipped.
// Steam playtime copied into the local counter. A game played on another machine, or played for years
// before AW was installed, used to show an empty time even though Steam knew about it. The local
// counter stays authoritative afterward: the watchdog keeps incrementing from this value, and
// seedFromSteam only writes when it advances, so a scan that learns nothing never touches the registry.
async function seedPlaytimeFromSteamLibrary(steamPlaytime) {
  if (!steamPlaytime || steamPlaytime.size === 0) return;
  const playtime = require('./playtime.js');
  let seeded = 0;
  for (const [appid, value] of steamPlaytime) {
    try {
      if (await playtime.seedFromSteam(appid, value)) seeded++;
    } catch (err) {
      debug.log(`[steam] playtime seed failed for ${appid}: ${err && err.message ? err.message : err}`);
    }
  }
  if (seeded > 0) debug.log(`[steam] playtime: ${seeded} counter(s) advanced from the Steam library`);
}

// The connected account's library, or null when no account is connected. Shared by discovery and
// the ownership pass so one scan never fetches it twice; steamAccount caches it for six hours, so
// the second caller reads the file either way.
async function loadSteamAccountLibrary() {
  const { steamid } = (await withTimeout(ipcInvoke('steam:account'), STEAM_OWNERSHIP_TIMEOUT_MS, 'steam:account timed out')) || {};
  if (!steamid) return null;
  _steamSession = { steamid };

  const steamAccount = require('./steamAccount.js');
  const cacheDir = path.join(_userDataPath || userDataDir(), 'steam_cache');
  await fs.promises.mkdir(cacheDir, { recursive: true });
  const library = await steamAccount.loadLibrary({
    cacheFile: path.join(cacheDir, 'library.json'),
    steamid,
    // The main process holds the session Steam signs these calls with. The deadline is on this call
    // alone, so a Steam that never answers leaves the list of the last answer.
    fetchLibrary: async () => {
      const plain = await withTimeout(ipcInvoke('steam:library'), STEAM_OWNERSHIP_TIMEOUT_MS, 'steam library fetch timed out');
      if (!plain) throw new Error('steam-library-unavailable');
      return steamAccount.libraryFromPlain(plain);
    },
    log: (message) => debug.log(message),
  });
  _steamSession = { steamid, unlocks: library.unlocks };
  return { library, steamid };
}

async function refreshSteamOwnership(appidList) {
  _steamOwnership = new Map();
  _steamFamilyOwners = new Map();
  try {
    const steamRecords = (appidList || []).filter((rec) => rec && rec.data && rec.data.type === 'steamAPI');
    if (steamRecords.length === 0) return;

    const loaded = await loadSteamAccountLibrary();
    if (!loaded) return;
    const { library } = loaded;

    const steamAccount = require('./steamAccount.js');
    _steamOwnership = steamAccount.classify({
      owned: library.owned,
      family: library.family,
      played: library.played,
      outdated: library.outdated,
      installed: steamRecords.filter((rec) => rec.data.installed === true).map((rec) => rec.appid),
      listed: steamRecords.map((rec) => rec.appid),
    });
    _steamFamilyOwners = library.owners;

    let stale = 0;
    for (const state of _steamOwnership.values()) if (state === 'stale') stale++;
    debug.log(`[steam] ownership: ${_steamOwnership.size} listed, ${library.owned.length} owned, ${library.family.length} family, ${stale} stale`);

    await seedPlaytimeFromSteamLibrary(library.playtime);
  } catch (err) {
    debug.log(`[steam] ownership check skipped: ${err}`);
  }
}

// Pair the Ubisoft product ids this scan could not resolve with their Steam releases, and remember
// what is learned so the next scan resolves them synchronously. Deliberately after the scan and
// never awaited by it: it needs the network, and discovery must stay a function of what's on disk.
async function learnUplayProductMappings() {
  // Refresh first and unconditionally: the catalogue also NAMES a Ubisoft product and carries its
  // boxart, so gating it on "did anything fail to resolve" left it never fetched. refresh() is a
  // no-op inside its own TTL, so this is one request a week.
  try {
    await uplayCatalogue.refresh();
  } catch (err) {
    debug.log(`[uplay-automap] catalogue refresh failed => ${err}`);
  }

  const ids = uplayR2.takeUnresolvedProducts();
  if (ids.length === 0) return 0;
  let learned = 0;
  for (const id of ids) {
    try {
      const resolved = await uplayAutoMap.resolve(id, { steam });
      if (!resolved) continue;
      if (uplayR2.saveProductMapping({ uplayId: id, steamAppid: resolved.steamAppid, steamName: resolved.steamName })) learned++;
    } catch (err) {
      debug.log(`[uplay-automap] ${id} could not be resolved => ${err}`);
    }
  }
  if (learned > 0) {
    // A learned pairing is read synchronously by the next discovery, so the cached one - which
    // dropped those very save folders for having no Steam equivalent - must not be served again.
    // Without this the game stayed missing until the cache aged out or the app was restarted.
    _discoverCache = null;
    debug.log(`[uplay-automap] learned ${learned} Ubisoft product mapping(s) of ${ids.length} unknown - they apply from the next scan`);
  }
  return learned;
}

module.exports.learnUplayProductMappings = learnUplayProductMappings;

// One game of a scan: its own load, bounded, or the provisional entry its data on disk stands for.
// Null for an evidenceless cache import, which is never listed.
async function loadListedGame(option, appid, appidList, discoveryLookup) {
  const startTime = Date.now();
  debug.log(`[${appid.appid}] loading data...`);
  let game;
  try {
    game = await withTimeout(
      module.exports.getSavedAchievementsForAppid(option, appid, appidList, discoveryLookup),
      GAME_LOAD_TIMEOUT_MS,
      `[${appid.appid}] timed out after ${GAME_LOAD_TIMEOUT_MS / 1000}s`
    );
  } catch (err) {
    debug.error(`[${appid.appid}] load failed => ${err}`);
  }
  const endTime = Date.now();
  if (!game) {
    // Do NOT auto-blacklist on a failed load: getGameData() swallows every error (network
    // hiccup, rate-limit, CDN down) and returns undefined, so a single transient failure must
    // not permanently hide a real game. Just skip it for this scan and retry next time.
    // Intentional exclusions (hardcoded bogus list, server list, manual "blacklist" action) keep working untouched.
    debug.log(`[${appid.appid}] could not load (will retry next scan) - took ${(endTime - startTime) / 1000} seconds.`);
    // ...but the card must still appear. The achievement data on disk is what proves the game
    // exists; the lookup that failed only decorates it. Dropping the entry would make the
    // library depend on network luck - each scan listing a different handful of games, a
    // missing card indistinguishable from one that was never installed.
    game = buildProvisionalGame(appid, option.achievement && option.achievement.lang);
  }
  // Everything a real source found on this PC belongs in the library, whether or not it has
  // achievements and whether or not it is installed right now - a game with none renders as
  // "No achievements", the truth about it. Only an evidenceless cache import is dropped (see
  // game.evidenceless); a provisional entry stands for on-disk data found but not yet decorated.
  if (game && !game.evidenceless) {
    // What a removal must hide with the tile: the merged listings and the install's local id.
    const otherIds = blacklist.otherIdsOf(game.appid, getDiscoverySources(appid, appidList, discoveryLookup), claimsFolder);
    if (otherIds.length > 0) game.otherIds = otherIds;
    debug.log(`[${game.appid}] ${game.name} took ${(endTime - startTime) / 1000} seconds.`);
    return game.artPending === true ? libraryReuse.withArtRetry(game, copyDiscoveryRecord(appid)) : game;
  }
  return null;
}

/*
  Loads again only the games a reused library left undescribed, from the discovery records they
  carry, and streams each one like a scan does. One game whose list never arrived used to rebuild
  the whole library on every opening (#157). A game that fails again comes back provisional.
*/
module.exports.reloadGames = async (option, records, onGame = () => {}) => {
  const list = copyDiscoveryList((Array.isArray(records) ? records : []).filter((record) => record && record.appid != null));
  const games = [];
  if (list.length === 0) return games;
  const lookup = buildDiscoveryLookup(list);
  // Same bounded pool as makeList: each game streams out as it resolves, the list keeps record order.
  await inScanMode(option, () =>
    gameIndex.withBatch(async () => {
      const loaded = await mapLimit(list, GAME_LOAD_CONCURRENCY, async (record) => {
        const game = await loadListedGame(option, record, list, lookup);
        if (game) onGame(game);
        return game;
      });
      games.push(...loaded.filter(Boolean));
    })
  );
  return games;
};

// A scan that serves cached data first (fastStart: a window opening, a new install) keeps expired
// network caches as they are; the refresh pass's scan and an explicit recheck renew them.
const inScanMode = (option, fn) =>
  cacheFreshness.run(!!(option && option.fastStart === true && option.forceAchievementRecheck !== true), () => inScan(fn));

module.exports.makeList = (option, callbackProgress, onGame) =>
  inScanMode(option, () =>
    rememberedGames.writeTogether(
      () => makeListInScan(option, callbackProgress, onGame),
      (err) => debug.log(`could not note the games seen with unlocks => ${err}`)
    )
  );

const makeListInScan = async (option, callbackProgress, onGame = () => {}) => {
  try {
    debug.log('Scanning for games ...');
    _emuCache = new Map();
    _seededGameDirs = new Set();
    const scanStart = Date.now();

    let result = [];

    // Reuse the discovery phase if an identical scan ran within DISCOVER_TTL_MS (e.g. a settings-save
    // rescan moments after load). Per-game unlock state is still loaded fresh below.
    let appidList = await discoverWithCache(option, option.steam.main);
    let finalList = appidList;
    if (option.achievement.mergeDuplicate) {
      const unnamed = appidList.filter((game) => !game.name && /^\d+$/.test(String(game.appid))).map((game) => game.appid);
      appidList = mergeCrossSourceDuplicates(appidList, await gameNameCache.lookupSchemaCacheNames(userDataDir(), unnamed));

      const seen = new Map();
      const duplicates = new Set();
      // Named apart from the enclosing `result`, which it shadowed: the two hold different lists at
      // the same point in the function, and only the indentation said which one a line meant.
      const merged = [];
      for (const game of appidList) {
        if (seen.has(game.appid)) {
          duplicates.add(game.appid);
        } else {
          seen.set(game.appid, game);
        }
      }
      for (const game of appidList) {
        if (duplicates.has(game.appid)) {
          if (!merged.some((g) => g.appid === game.appid)) {
            merged.push({
              appid: game.appid,
              source: game.source,
            });
          }
        } else {
          merged.push(game);
        }
      }
      finalList = merged;
    }
    const discoveryLookup = buildDiscoveryLookup(appidList);
    // Captured here, before a single game loads: a save file written while this scan runs must make
    // the next launch scan again rather than trust a list built from what came before it.
    _scanFingerprint = _discoverFingerprint
      ? {
          dirs: dirFingerprint.copy(_discoverFingerprint),
          // The per-game language choice changes what a game shows without touching any of its files.
          files: scanFingerprint.captureFiles(scanInputFiles(appidList, option.achievement_source)),
          // The ids left out as removed: restoring one changes no file, so this is how a stored library knows.
          removed: (await blacklist.get()).map(String),
        }
      : null;
    // Every appid discovery found, rendered or not. Stored with the library so a reused one gives
    // the background new-install poll the same baseline a real scan would have left it. Null for a
    // scoped scan, for the same reason the fingerprint above is: it only looked at part of the disk.
    _lastDiscoveredAppids = _scanFingerprint ? appidList.map((entry) => String(entry && entry.appid)).filter(Boolean) : null;
    // Announce the real total before the first game resolves, so the UI can size its placeholders to
    // what is actually coming instead of guessing from the previous session. Reported before the
    // ownership call, not after: that call is network-bound, and until it returned the progress bar
    // had nothing to show but the previous scan's percentage.
    if (finalList.length > 0) callbackProgress(0, finalList.length);
    // Awaited on purpose: this call also seeds playtime from the Steam library, which the rows
    // below read as they are built. Its own two lookups are each bounded by STEAM_OWNERSHIP_TIMEOUT_MS.
    await refreshSteamOwnership(appidList);
    if (finalList.length > 0) {
      gameIndex.beginBatch();
      steam.warmProducts(finalList, option.achievement.lang);
      const ahead = readAhead.start(finalList, (record) => {
        const sources = getDiscoverySources(record, appidList, discoveryLookup);
        const saveDirs = sources.filter((source) => source.data?.type === 'file' && source.data.path).map((source) => source.data.path);
        return steam.filesReadFirst({ appID: record.appid, lang: option.achievement.lang, saveDirs });
      });
      try {
        let count = 0;
        // Bounded concurrency: firing every game at once would spike disk reads/sockets/file handles
        // all together. A small worker pool caps how many games load in parallel while they still
        // stream into the UI via onGame as each one resolves. mapLimit also yields between games,
        // so the timeouts and replies of the games still waiting are not held back (#244).
        await mapLimit(finalList, GAME_LOAD_CONCURRENCY, async (record) => {
          await ahead.ready(record);
          const game = await loadListedGame(option, record, appidList, discoveryLookup);
          ahead.done(record);
          if (game) {
            result.push(game);
            // Hand the game straight to the caller, never via requestAnimationFrame: rAF only fires
            // for a VISIBLE document, and this tray window is usually hidden with backgroundThrottling.
            onGame?.(game);
          }
          count++;
          callbackProgress(Math.floor((count / finalList.length) * 100), finalList.length);
        });
      } finally {
        ahead.stop();
        gameIndex.endBatch();
      }
    }
    // Loading a game walks install folders discovery never looked at; without this their memo is lost.
    exeCandidateCache.flush();
    debug.log(`makeList: ${result.length} game(s) in ${((Date.now() - scanStart) / 1000).toFixed(2)}s`);
    // Not awaited: the library is complete without it, and what it learns lands on the next scan.
    _uplayLearningInFlight += 1;
    learnUplayProductMappings()
      .catch((err) => debug.log(`[uplay-automap] background pass failed => ${err}`))
      .finally(() => {
        _uplayLearningInFlight -= 1;
      });
    callbackProgress(100);
    await new Promise((r) => setTimeout(r, 10));
    return result;
  } catch (err) {
    debug.error(err);
    throw err;
  }
};

// Exposed for unit tests.
module.exports._internal = {
  scanInstalledGoldbergGames,
  registrySourcesOf,
  SOURCE_READERS,
  claimedInstallExes,
  libraryPortGames,
  carryPortPlaytime,
  launcherGames,
  portRecordOwning,
  borrowSteamCategories,
  normalizeSaveEntry,
  withoutUnearnedArchived,
  withoutRemoved,
  applyOwnSourceEntry,
  removeInertGoldbergSettings,
  seedRuneLists,
  emulatorReadsSettings,
  holdsClaimedInstall,
  writeRuntimeConfigs,
  declaredEmulatorAppid,
  promoteUplayRecord,
  buildProvisionalGame,
  seedPlaytimeFromSteamDb,
  remapBareObjectiveKeys,
  resolveLocalGameName,
  achievementDataFiles,
  menuOnlyDataFolders,
  scanInputFiles,
  buildDiscoveryLookup,
  getDiscoverySources,
  consolidateDiscoveryList,
  addSteamStatsForEmptyOnlineFix,
  addSteamStatsForLuaGames,
  mergeCrossSourceDuplicates,
  foldGta6Runtimes,
  foldGta6Installs,
  copyDiscoveryList,
  isOfficialLauncherInstall: (dir) => launcherDetect.isOfficialLauncherInstall(dir),
  dropSteamOwnedRecords,
  adoptManualSaveSources,
  takeUniverseLanInstall,
  universeLanSaveOf,
  readRecordUnlocks,
  NO_RECORD_TO_READ,
  isLibraryLikeFolderName: (name) => saveRoots.isLibraryLikeFolderName(name),
  unconfiguredDisplayName,
  isNonGameProduct,
  scanUnconfiguredInstalls,
  artSearchNames,
  seedKnownPortPlaytime,
  launchedPortProgram,
  mergeWatchedFolders,
};
