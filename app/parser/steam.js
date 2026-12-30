'use strict';

const path = require('path');
const { lazyRequire } = require('../util/lazyRequire.js');
const glob = lazyRequire('fast-glob');
const ini = require('../util/ini');
const moment = require('moment');
const request = lazyRequire('request-zero');
const { createNetworkCircuit, isSteamTransportFailure, withDeadline } = require('../util/networkCircuit.js');
const steamDlc = require('../util/steamDlc.js');

/*
  Breakers for the two calls this module makes directly rather than through the main process. Both
  run once per game: the schema recheck on the background auto-fix pass (where there is no window,
  so no IPC to the main process's own breakers) and the DLC list. Offline, each was paying its full
  timeout for every game in the library.
*/
const directSchemaCircuit = createNetworkCircuit({ failureLimit: 2, cooldownMs: 10 * 60 * 1000, shouldCount: isSteamTransportFailure });
const storeCircuit = createNetworkCircuit({ failureLimit: 2, cooldownMs: 10 * 60 * 1000, shouldCount: isSteamTransportFailure });
const searchCircuit = createNetworkCircuit({ failureLimit: 2, cooldownMs: 10 * 60 * 1000, shouldCount: isSteamTransportFailure });

// How long a blank description/achievement list is left alone before Steam is asked again. Declared
// once: the two places that re-check were free to drift apart.
const DESC_RECHECK_MS = 3 * 24 * 60 * 60 * 1000;
const reg = require('../util/reg');
const { readRegistryString } = reg;
const steamLibrary = require(path.join(__dirname, 'steamLibrary.js'));
const { isSteamClientDir, steamClientDir } = steamLibrary;
const steamRegistry = () => steamLibrary.steamRegistry(process.platform, reg);
const appPath = path.join(__dirname, '../');
const steamID = require(path.join(appPath, 'util/steamID.js'));
const fuzzyAppid = require(path.join(appPath, 'util/fuzzyAppid.js'));
const { ROCKSTAR_STEAM_APPIDS, normalizeNameKey } = require('./socialclubNames.js');
const { ipcInvoke, ipcAvailable } = require(path.join(appPath, 'util/ipcInvoke.js'));
const steamLanguages = require(path.join(appPath, 'locale/steam.json'));
const { isUnambiguousRldBlob, decodeRldBlob } = require('../util/rldBlob.js');
const { writeFileAtomicSync } = require('../util/replaceFile.js');
const { decodeText } = require('../util/textBytes.js');
const readAhead = require('../util/readAhead.js');
const achievementLanguages = require('../util/achievementLanguages.js');
const cacheFreshness = require('../util/cacheFreshness.js');
const { realAccountIds } = require('../util/steamUserOptions.js');
const { iconCacheDir, iconCacheFilename } = require('../util/dataLayout.js');
const { flatArtUrls } = require('../util/steamCdn.js');
const emuSave = require(path.join(appPath, 'parser/emuSave.js'));
const saveState = require(path.join(appPath, 'parser/saveState.js'));
const ff7 = require(path.join(appPath, 'parser/ff7.js'));
const fs = require('fs');
const saveRoots = require(path.join(appPath, 'parser/saveRoots.js'));
const uplayR2 = require(path.join(appPath, 'parser/uplayR2.js'));
const uplayCatalogue = require(path.join(appPath, 'parser/uplayCatalogue.js'));
const steamAssets = require(path.join(appPath, 'util/steamAssets.js'));
const { isImageBuffer, usableCachedImageAsync, downloadPicture } = require(path.join(appPath, 'util/imageSniff.js'));
const { userDataDir } = require(path.join(appPath, 'util/userDataPath.js'));
const { mergeTranslatedAchievements } = require('./achievementTranslations.js');
const steamSchemaFetch = require(path.join(appPath, 'util/steamSchemaFetch.js'));
const achievementListRecheck = require(path.join(appPath, 'util/achievementListRecheck.js'));

let steamUsersList;
let appidListMap = new Map();
/*
  Silent until initDebug() installs the real logger. The main process reaches getSteamUsersList()
  and fetchIcon() through electron/ipc.js without ever initializing the parser, and an undefined
  logger turned the first debug.log() into a TypeError that getSteamUsersList() swallowed as an
  empty Steam account list.
*/
let debug = { log: () => {}, info: () => {}, warn: () => {}, error: () => {} };
let cacheRoot;
const iconFetchInFlight = new Map();
const ICON_FETCH_TIMEOUT_MS = 15000;
const workingLinkCache = new Map();
const appSearchCache = new Map();
const TENOKE_SCHEMA_FILE = 'tenoke.ini';
module.exports.setUserDataPath = (p) => {
  cacheRoot = p;
};

module.exports.initDebug = ({ isDev, userDataPath }) => {
  this.setUserDataPath(userDataPath);
  debug = new (require('../util/logger'))({
    console: isDev || false,
    file: path.join(userDataPath, 'logs/parser.log'),
  });
};

/*
  How much a Goldberg/GBE save folder is worth when the same appid sits under both %APPDATA% roots.
  -1 when nothing was ever written there, otherwise the number of unlocks the file records.

  Comparing on "does a file exist" was enough while only one root could hold a save. It stopped
  being enough once the automatic fix started creating both: an abandoned achievements.json with
  every achievement locked is a file, and being globbed first was all it took to hide a real save.
*/
function goldbergSaveWeight(dir) {
  const file = path.join(String(dir || ''), 'achievements.json');
  if (!fs.existsSync(file)) return tenokeSaveWeight(dir);
  try {
    // The readers accept a BOM and UTF-16, so the weight must too, or a real save scores like an empty one.
    const parsed = JSON.parse(decodeText(fs.readFileSync(file)));
    const entries = Array.isArray(parsed) ? parsed : Object.values(parsed || {});
    // Same predicate as goldberg.inspectSaveState, so the scan and the health panel never disagree
    // about whether a save holds progress.
    return entries.filter((e) => e && (e.earned === true || e.Achieved === true || e.earned === 1 || e.unlocked === true || String(e.earned) === '1'))
      .length;
  } catch {
    // Unreadable or truncated: it exists, but it proves no progress.
    return 0;
  }
}
module.exports.goldbergSaveWeight = goldbergSaveWeight;

// TENOKE's SteamData/user_stats.ini, weighed the same way: without it, a TENOKE folder found at the
// install never won over an empty %APPDATA% save folder seen first (issue #239).
function tenokeSaveWeight(dir) {
  const file = path.join(String(dir || ''), 'user_stats.ini');
  if (!fs.existsSync(file)) return ali213SaveWeight(dir);
  try {
    const entries = emuSave.decodeSaveEntries(emuSave.parseSaveFile(file, fs.readFileSync(file)));
    return Object.values(entries).filter((entry) => entry && entry.Achieved === '1').length;
  } catch {
    return 0;
  }
}

// ALI213's Achievements.Bin, so its folder beside the game can take over from an empty one (#247).
function ali213SaveWeight(dir) {
  const file = path.join(String(dir || ''), 'Achievements.Bin');
  if (!fs.existsSync(file)) return steamFixSaveWeight(dir);
  try {
    const entries = emuSave.decodeSaveEntries(emuSave.parseSaveFile(file, fs.readFileSync(file)));
    return Object.values(entries).filter((entry) => emuSave.normalizeSaveEntry(entry).Achieved).length;
  } catch {
    return 0;
  }
}

// SteamFix's FreeTP\UserData\Achievements.ini, anchored on that folder so no other Achievements.ini changes weight.
function steamFixSaveWeight(dir) {
  if (!/[\\/]FreeTP[\\/]UserData[\\/]?$/i.test(String(dir || ''))) return -1;
  const file = path.join(String(dir), 'Achievements.ini');
  if (!fs.existsSync(file)) return -1;
  try {
    const entries = emuSave.decodeSaveEntries(emuSave.parseSaveFile(file, fs.readFileSync(file)));
    return Object.values(entries).filter((entry) => emuSave.normalizeSaveEntry(entry).Achieved).length;
  } catch {
    return 0;
  }
}

/*
  Whether `candidate` should replace the save folder a game is read from. Only a folder proving more
  unlocks does: a CODEX or RUNE folder has no achievements.json and weighs -1, so a GSE file seeded
  with every achievement locked (weight 0) took its place and its unlocks were never read again.
*/
module.exports.goldbergSaveWins = (candidate, current) => goldbergSaveWeight(candidate) > Math.max(0, goldbergSaveWeight(current));

module.exports.scan = async (additionalSearch = []) => scanAppidRoots(saveRoots.defaultSteamScanRoots(additionalSearch));

// The appid-named save folders under the given roots, labelled by the emulator each root belongs to.
async function scanAppidRoots(roots) {
  // Escaped, since a root can hold glob characters: a Wine prefix named "Game (2020)", say.
  const search = roots.map((dir) => {
    return glob.convertPathToPattern(dir) + '/([0-9]+)';
  });

  let data = [];
  // A root that cannot be listed (a NAS that is off) only costs its own folders, not every other root's.
  for (let dir of await glob(search, { onlyDirectories: true, absolute: true, suppressErrors: true })) {
    let game = {
      appid: path.parse(dir).name,
      data: {
        type: 'file',
        path: dir,
      },
    };

    const dirKey = String(dir).replace(/\\/g, '/');
    // Without the account name, which names no emulator: C:\Users\Rune holds every other emulator's saves too.
    const dirKeyLower = dirKey.toLowerCase().replace(/\/(?:users|home)\/[^/]+(?=\/)/g, '');
    if (dirKeyLower.includes('codex') || dirKeyLower.includes('/steam/cpy/')) {
      game.source = 'Codex';
    } else if (dirKeyLower.includes('rune')) {
      game.source = 'Rune';
    } else if (dirKeyLower.includes('onlinefix')) {
      game.source = 'OnlineFix';
    } else if (dirKeyLower.includes('goldberg uplayemu') || dirKeyLower.includes('r1 uplayemu')) {
      // "Goldberg UplayEmu Saves" (R2) and "R1 UplayEmu Saves" folders are named with the Ubisoft
      // product id, not a Steam AppID; translate it and skip ids with no Steam counterpart.
      const productId = String(game.appid);
      const mapping = uplayR2.resolveSteamMapping({ appid: `UPLAY${productId}` });
      if (!mapping) {
        // Nothing known about this product yet. Record the id so the automatic resolver can try it
        // after the scan; discovery itself stays synchronous and drops the folder as before.
        uplayR2.noteUnresolvedProduct(productId);
        // scan() can run before initDebug() (the watchdog seeds its index straight from it).
        if (debug) debug.log(`[uplay-r2] ignoring save folder '${dir}' - no Steam equivalent for Ubisoft product id ${productId}`);
        continue;
      }
      game.data.type = 'uplayR2';
      game.data.uplayId = productId;
      game.data.uplayR2 = true;
      game.data.system = 'uplay';
      // A known product can deliberately have NO Steam release (Rayman 3, Prince of Persia, ...): an
      // empty AppID is not the same as an unknown product, so it's kept under its own Ubisoft identity.
      const steamAppid = /^[0-9]+$/.test(String(mapping.steam_appid || '')) ? String(mapping.steam_appid) : '';
      game.source = 'Goldberg Uplay';
      if (steamAppid) {
        game.appid = steamAppid;
        game.name = mapping.steam_name;
      } else {
        game.appid = `uplay-${productId}`;
        game.name = mapping.uplay_name || uplayCatalogue.nameFor(productId) || '';
        if (debug) debug.log(`[uplay-r2] '${dir}': Ubisoft product ${productId} has no Steam release - kept as ${game.appid}`);
      }
    } else if (dirKeyLower.includes('goldberg') || dirKeyLower.includes('gse')) {
      game.source = 'Goldberg';
      // The automatic emulator fix pre-creates both GBE Fork and classic Goldberg save roots per
      // appid; when the same appid turns up under both, a later empty duplicate must not shadow real progress.
      const dupIndex = data.findIndex((g) => g.source === 'Goldberg' && String(g.appid) === String(game.appid));
      if (dupIndex !== -1) {
        if (goldbergSaveWeight(dir) > goldbergSaveWeight(data[dupIndex].data.path)) data[dupIndex] = game;
        continue;
      }
    } else if (dirKeyLower.includes('empress')) {
      game.source = 'Goldberg (EMPRESS)';
      // Two shapes exist: <root>\<appid>\remote\<appid> (Public Documents) and
      // %APPDATA%\EMPRESS\remote\<appid>, where the matched folder already is the save folder.
      if (!/\/remote\/[0-9]+$/.test(dirKeyLower)) game.data.path = path.join(game.data.path, 'remote', game.appid);
    } else if (dirKeyLower.includes('.1911')) {
      game.source = 'Razor1911';
    } else if (dirKeyLower.includes('skidrow')) {
      game.source = 'Skidrow';
    } else if (dirKeyLower.includes('smartsteamemu')) {
      game.source = 'SmartSteamEmu';
    } else if (dirKeyLower.includes('programdata/steam')) {
      game.source = 'Reloaded - 3DM';
    } else if (dirKeyLower.includes('creamapi')) {
      game.source = 'CreamAPI';
    } else if (dirKeyLower.includes('anadius/lsx emu')) {
      // anadius' EA crack: the folder is named after the Steam appid, but the game is an EA one (#160).
      game.source = 'anadius (EA)';
    } else if (dirKey.toLowerCase().includes('steam')) {
      game.source = 'Steam';
    } else {
      // A custom watched folder that doesn't match any known emulator/scene layout by name still
      // holds a real numeric-AppID save folder - leaving source unset let the game object
      // downstream carry an undefined source instead of a readable label.
      game.source = 'Steam-emulator';
    }

    data.push(game);
  }
  return data;
}
module.exports.scanAppidRoots = scanAppidRoots;

// Steam's own runtimes install like games; without the catalogue their name is all that tells them apart.
const STEAM_TOOL_NAME = /^(proton\b|steam linux runtime|steamworks common redistributables|steamvr\b)/i;

// Widen the legit-Steam list from "played" to "owned or installed", without letting the noise in.
// `userID` is carried over from stats entries since the achievement reader is keyed by it.
async function addLocallyKnownSteamApps(
  list,
  {
    steamPath,
    listingType,
    stats,
    // Injected by the tests so they describe this function rather than the machine it runs on.
    readInstalls = () => module.exports.scanLocalInstalls(),
    readOwnedRegistry = () => steamRegistry().subkeys('Apps'),
  }
) {
  const appInfo = require('./steamAppInfo.js');
  const loaded = appInfo.load(steamPath);
  const hasCatalogue = Boolean(loaded) && loaded.size > 0;
  const catalogue = hasCatalogue ? loaded : new Map();

  const owners = [...new Set(stats.map((entry) => String(entry.userID)))];
  if (owners.length === 0) return list;
  if (!hasCatalogue) debug.log('[steam] no readable Steam catalogue (appcache/appinfo.vdf or appcache/appinfo/): only install manifests add games');

  const known = new Set(list.map((entry) => String(entry.appID)));
  const candidates = new Map(); // appid -> is it on disk right now?
  const installNames = new Map();
  try {
    for (const [appid, local] of await readInstalls()) {
      candidates.set(String(appid), true);
      installNames.set(String(appid), String((local && local.name) || ''));
    }
  } catch {
    /* no readable steamapps folder - the registry pass below may still find something */
  }
  // Without the catalogue an owned-only appid could be anything, DLC included.
  if (listingType == 2 && hasCatalogue) {
    for (const appid of readOwnedRegistry() || []) {
      if (/^\d+$/.test(String(appid)) && !candidates.has(String(appid))) candidates.set(String(appid), false);
    }
  }

  const added = [];
  const rejected = new Map();
  for (const [appid, installed] of candidates) {
    if (known.has(appid)) continue;
    const entry = catalogue.get(appid);
    // An app the client has never catalogued is not evidence of a game - except when there is an
    // install manifest for it, because that folder IS the game sitting on this disk. Owned-only
    // entries get no such benefit: that list is where DLC and tooling would come in unchecked.
    const steamTool = !hasCatalogue && STEAM_TOOL_NAME.test(installNames.get(appid) || '');
    const allowed = entry ? appInfo.LIBRARY_TYPES.has(entry.type) : installed && !steamTool;
    if (!allowed) {
      const reason = entry ? entry.type : steamTool ? 'Steam tool' : 'unknown';
      rejected.set(reason, (rejected.get(reason) || 0) + 1);
      continue;
    }
    for (const userID of owners) added.push({ userID, appID: appid });
  }
  if (added.length || rejected.size) {
    const skipped = [...rejected.entries()].map(([type, count]) => `${count} ${type}`).join(', ');
    const from = hasCatalogue ? 'the local Steam catalogue' : 'Steam install manifests';
    debug.log(`[steam] ${added.length} owned/installed game(s) added from ${from}${skipped ? ` (skipped ${skipped})` : ''}`);
  }
  return list.concat(added);
}

module.exports.scanLegit = async (listingType = 0, steamAccFilter = '0') => {
  let data = [];

  const registry = steamRegistry();
  if (registry.exists('') && listingType > 0) {
    let steamPath = await getSteamPath();
    let publicUsers = await getSteamUsers(steamPath);
    if (steamAccFilter !== '0' && publicUsers.find((p) => p.user === steamAccFilter))
      publicUsers = publicUsers.filter((u) => u.user === steamAccFilter);

    let steamCache = path.join(steamPath, 'appcache/stats');
    let list = (await glob('UserGameStats_*([0-9])_*([0-9]).bin', { cwd: steamCache, onlyFiles: true, absolute: false })).map((filename) => {
      let matches = filename.match(/([0-9]+)/g);
      return {
        userID: matches[0],
        appID: matches[1],
      };
    });

    // A stats file only exists once a game has reported statistics, so this source alone lists what
    // was PLAYED. App manifests and, in "owned" mode, registry keys close the gap to owned/installed.
    list = await addLocallyKnownSteamApps(list, { steamPath, listingType, stats: list });

    // The Linux client keeps no Apps key in registry.vdf, so there its install manifests answer.
    const linuxInstalls = process.platform === 'win32' ? null : await module.exports.scanLocalInstalls();
    for (let stats of list) {
      // Steam's own per-game registry flag: 1 when the game is on disk, missing/0 when it is
      // merely owned. Capture it for every entry so "owned" mode never makes the installed
      // filter trust a game that isn't actually installed (e.g. Assassin's Creed Mirage).
      const installedFlag = linuxInstalls ? linuxInstalls.has(String(stats.appID)) : registry.integer(`Apps/${stats.appID}`, 'Installed') === 1;
      const isInstalled = listingType == 1 ? installedFlag : true;

      let user = publicUsers.find((user) => user.user == stats.userID);

      if (user && isInstalled) {
        data.push({
          appid: stats.appID,
          source: `Steam (${user.name})`,
          data: {
            type: 'steamAPI',
            userID: user,
            cachePath: steamCache,
            installed: installedFlag,
          },
        });
      }
    }
  } else {
    throw 'Legit Steam not found or disabled.';
  }

  return data;
};

/*
  The Steam reader for one game this client keeps stats for, whoever installed it. scanLegit() only
  lists what Steam installed, so a crack that leaves its achievements to the Steam client (OnlineFix's
  Friend's Pass) is read through this instead. A stats file outlives the game (LuaTools leaves its
  script too), so only a Steam install manifest whose folder is on disk makes the game installed.
*/
async function steamInstallOf(appid, readInstalls) {
  try {
    const local = (await readInstalls()).get(String(appid));
    if (local && local.gameDir && fs.existsSync(local.gameDir)) return { gameDir: local.gameDir, installed: true };
  } catch {
    /* no readable steamapps folder: nothing proves an install */
  }
  return { installed: false };
}

module.exports.steamStatsRecord = async (
  appid,
  { readSteamPath = () => getSteamPath(), readUsers = () => getSteamUsersList(), readInstalls = () => module.exports.scanLocalInstalls() } = {}
) => {
  let steamPath;
  try {
    steamPath = await readSteamPath();
  } catch {
    return null;
  }
  const cachePath = path.join(steamPath, 'appcache/stats');
  const bins = require('./steamOfficial.js').listUserBins(cachePath, appid);
  if (bins.length === 0) return null;
  const users = (await readUsers()) || [];
  for (const bin of bins) {
    const user = users.find((u) => String(u.user) === bin.accountId);
    if (user) return { appid: String(appid), source: `Steam (${user.name})`, data: { type: 'steamAPI', userID: user, cachePath, ...(await steamInstallOf(appid, readInstalls)) } };
  }
  return null;
};

/*
  The games LuaTools and SteamTools added to this Steam client, by scripts in config/stplug-in
  (<appid>.lua, or SteamTools' single steamtools.lua). Steam runs them unowned and keeps their unlocks
  in appcache/stats like any game it sells. Only those with a stats file are returned (one listing of
  that folder, not one per game): the others have nothing to read.
*/
const LUA_GAME_SCRIPT = /^(\d+)\.lua$/i;
// SteamTools writes every game into one steamtools.lua; depots are listed the same way, and drop out
// because Steam keeps no stats file for them.
const LUA_SCRIPT = /\.lua$/i;
const ADDAPPID = /\baddappid\s*\(\s*(\d+)/gi;
const MAX_SCRIPT_BYTES = 1024 * 1024;

module.exports.luaAddedAppids = async ({ readSteamPath = () => getSteamPath() } = {}) => {
  let steamPath;
  try {
    steamPath = await readSteamPath();
  } catch {
    return [];
  }
  const root = String(steamPath || '');
  // Through dirCache so a newly added script changes the discovery fingerprint and calls for a scan.
  // The stats folder is listed directly: Steam rewrites it on every unlock, which must not.
  const scripts = require('../util/dirCache.js').readdir(path.join(root, 'config', 'stplug-in'));
  if (!scripts) return [];
  let stats = [];
  try {
    stats = fs.readdirSync(path.join(root, 'appcache', 'stats'));
  } catch {
    return [];
  }
  const withStats = new Set(stats.map((name) => (name.match(/^UserGameStats_\d+_(\d+)\.bin$/i) || [])[1]).filter(Boolean));
  const appids = [];
  for (const e of scripts) {
    if (!e.isFile() || !LUA_SCRIPT.test(e.name)) continue;
    const named = e.name.match(LUA_GAME_SCRIPT);
    if (named) appids.push(named[1]);
    appids.push(...scriptAppids(path.join(root, 'config', 'stplug-in', e.name)));
  }
  return [...new Set(appids.filter((appid) => withStats.has(appid)))];
};

function scriptAppids(file) {
  try {
    if (fs.statSync(file).size > MAX_SCRIPT_BYTES) return [];
    return [...fs.readFileSync(file, 'utf8').matchAll(ADDAPPID)].map((m) => m[1]);
  } catch {
    return [];
  }
}

/*
  The games the connected Steam account owns, whether or not this PC has ever heard of them.

  scanLegit() can only see what the local client touched - a stats file, an install manifest, a
  registry key - so an account with 667 games and 570 shared through Family listed 115 tiles on a
  machine where most of it had never been installed (issue #80). The account library is the
  authority on what is owned; this turns it into discovery records.

  Opt-in, and never a replacement for scanLegit(): the records it produces know the install folder
  and the real "installed" flag, so only appids missing from `known` are added here.
*/
module.exports.scanAccountLibrary = async (
  library,
  {
    includeOwned = false,
    includeFamily = false,
    known = [],
    steamid = '',
    steamAccFilter = '0',
    // Injected by the tests so they describe this function rather than the machine it runs on.
    readSteamPath = () => getSteamPath(),
    readUsers = () => getSteamUsersList(),
  } = {}
) => {
  const groups = [
    { ids: includeOwned ? (library && library.owned) || [] : [], ownership: 'owned' },
    { ids: includeOwned ? (library && library.played) || [] : [], ownership: 'played' },
    { ids: includeFamily ? (library && library.family) || [] : [], ownership: 'family' },
  ];
  if (groups.every((group) => group.ids.length === 0)) return [];

  let steamPath;
  try {
    steamPath = await readSteamPath();
  } catch (err) {
    debug.log(`[steam] account library skipped - no local Steam install (${err})`);
    return [];
  }

  // The signed-in account first: these games read ITS unlocks, and a shared PC can hold several.
  let users = (await readUsers()) || [];
  if (steamAccFilter !== '0' && users.some((u) => u.user === steamAccFilter)) users = users.filter((u) => u.user === steamAccFilter);
  const user = users.find((u) => String(u.id) === String(steamid)) || users[0];
  if (!user) {
    debug.log('[steam] account library skipped - no public Steam profile on this PC to attribute the games to');
    return [];
  }

  const appInfo = require('./steamAppInfo.js');
  const catalogue = appInfo.load(steamPath);
  const cachePath = path.join(steamPath, 'appcache/stats');
  const names = (library && library.names) || new Map();
  const seen = new Set((known || []).map(String));

  const data = [];
  let skipped = 0;
  for (const { ids, ownership } of groups) {
    for (const rawId of ids) {
      const appid = String(rawId);
      if (seen.has(appid)) continue;
      seen.add(appid);
      // GetOwnedGames answers "this is in my library", and it still lists tools and soundtracks. The
      // local catalogue is consulted only to REJECT: an appid it has never heard of is exactly the
      // never-installed-here game this source exists for, so an unknown type is kept.
      const entry = catalogue && catalogue.get(appid);
      if (entry && !appInfo.LIBRARY_TYPES.has(entry.type)) {
        skipped++;
        continue;
      }
      data.push({
        appid,
        name: names.get(appid) || '',
        source: `Steam (${user.name})`,
        data: {
          type: 'steamAPI',
          userID: user,
          cachePath,
          installed: false,
          accountLibrary: ownership,
        },
      });
    }
  }
  debug.log(`[steam] account library: ${data.length} game(s) added from the connected account${skipped > 0 ? ` (skipped ${skipped} non-game app(s))` : ''}`);
  return data;
};

module.exports.getCachedData = (cfg) => {
  if (!steamLanguages.some((language) => language.api === cfg.lang)) {
    throw 'Unsupported API language code';
  }

  const cache = path.join(cacheRoot, 'steam_cache/schema', cfg.lang);
  let result;
  try {
    let filePath = path.join(`${cache}`, `${cfg.appID}.db`);
    if (fs.existsSync(filePath)) {
      result = JSON.parse(readAhead.readFileSync(filePath));
    }
  } catch (err) {
    // A schema cut short mid-write is a cache miss: the lookup that follows rewrites it.
    if (err instanceof SyntaxError) return undefined;
    if (err.code) throw `Could not load Steam data: ${err.code} - ${err.message}`;
    else throw `Could not load Steam data: ${err}`;
  }
  return result;
};

// A cached schema with a resolved name but an empty achievement list is ambiguous: genuinely none
// (UNDERTALE), a fetch that reached the store page but not the schema, or a game added before its
// release (#256). The verdict is re-checked often while young and backs off as it ages, so a game
// with none costs a handful of requests a month, not one per scan.
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const EMPTY_RECHECK_TIERS = [
  { until: 7 * DAY_MS, every: 12 * HOUR_MS },
  { until: 30 * DAY_MS, every: 2 * DAY_MS },
];
const EMPTY_RECHECK_OLD_MS = 7 * DAY_MS;
// A verdict stamped before emptySince existed has no known age: ask again after a day, then it has one.
const EMPTY_RECHECK_UNDATED_MS = DAY_MS;

function emptyRecheckInterval(cached, now) {
  const since = Number(cached.emptySince);
  if (!(since > 0)) return EMPTY_RECHECK_UNDATED_MS;
  const age = Math.max(0, now - since);
  const tier = EMPTY_RECHECK_TIERS.find((t) => age < t.until);
  return tier ? tier.every : EMPTY_RECHECK_OLD_MS;
}

// A re-check that got no answer waits 1h, then twice as long after each new failure, up to a day.
const EMPTY_RECHECK_FAILED_BASE_MS = HOUR_MS;

function failedRecheckBackoff(cached) {
  const failures = Math.max(1, Math.min(10, Number(cached.emptyRecheckFailures) || 1));
  return Math.min(DAY_MS, EMPTY_RECHECK_FAILED_BASE_MS * 2 ** (failures - 1));
}

module.exports.isStaleEmptySchema = (cached, now = Date.now()) => {
  if (!cached || !cached.name) return false;
  const list = cached.achievement && cached.achievement.list;
  if (!Array.isArray(list) || list.length > 0) return false;
  const failedAt = Number(cached.emptyRecheckFailedAt);
  if (Number.isFinite(failedAt) && failedAt > 0 && failedAt <= now && now - failedAt < failedRecheckBackoff(cached)) return false;
  const at = Number(cached.emptyCheckedAt);
  return !(Number.isFinite(at) && at > 0 && at <= now && now - at < emptyRecheckInterval(cached, now));
};

// emptySince keeps the first time the list was seen empty: it sets how long the verdict has stood.
function stampEmptyVerdict(record, now = Date.now()) {
  record.emptyCheckedAt = now;
  if (!(Number(record.emptySince) > 0)) record.emptySince = now;
  delete record.emptyRecheckFailedAt;
  delete record.emptyRecheckFailures;
}

// A re-check that came back with nothing is no verdict, but asking again at every scan is what
// cost a few seconds per such game on every scan (#269): it backs off instead.
function stampFailedEmptyRecheck(filePath, record, now = Date.now()) {
  if (!record || !record.name) return;
  record.emptyRecheckFailedAt = now;
  record.emptyRecheckFailures = Math.min(10, (Number(record.emptyRecheckFailures) || 0) + 1);
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    writeFileAtomicSync(filePath, JSON.stringify(record, null, 2));
  } catch (err) {
    debug.log(`[${record.appid}] could not note the failed re-check: ${err.message || err}`);
  }
}

/*
  An empty list already cached is shown as it is and checked again off the scan's path: the
  re-check asks Steam, the community page and SteamHunters, seconds per game, and a game with no
  achievements is asked again every few hours for a week (#269). The cache it writes is what the
  next scan and the Watchdog read. One re-check per game and language at a time.
*/
const emptyRechecksInFlight = new Map();

function recheckEmptySchemaInBackground(cfg) {
  const key = `${cfg.lang}\0${cfg.appID}`;
  if (emptyRechecksInFlight.has(key)) return;
  const job = Promise.resolve()
    .then(() => module.exports.getGameData({ ...cfg, emptyRecheckNow: true }))
    .catch((err) => debug.log(`[${cfg.appID}] background re-check of an empty list failed: ${err.message || err}`))
    .finally(() => emptyRechecksInFlight.delete(key));
  emptyRechecksInFlight.set(key, job);
}

/*
  SteamHunters refuses a large library asked all at once, and the DLC labels of the games it did not
  answer for were never asked again. Those games are loaded without them, marked groupsPending, and
  asked one by one here; what comes back is written in the cached list, which the next scan reads.
*/
const groupsWanted = new Map();
let groupsJob = null;
const GROUPS_GIVE_UP_AFTER = 3;

function fillGroupsInBackground(cfg) {
  groupsWanted.set(`${cfg.lang}\0${cfg.appID}`, { appid: String(cfg.appID), filePath: path.join(cacheRoot, 'steam_cache/schema', cfg.lang, `${cfg.appID}.db`) });
  if (!groupsJob) groupsJob = fillWantedGroups().finally(() => (groupsJob = null));
}

async function fillWantedGroups() {
  // Never on the scan's path, not even for its first step.
  await new Promise((resolve) => setImmediate(resolve));
  let unanswered = 0;
  for (const [key, { appid, filePath }] of groupsWanted) {
    const answer = await ipcInvoke('get-steam-data', { appid, type: 'steamgroups', patient: true });
    if (!answer || answer.ok !== true) {
      // Refused or unreachable: the games left keep their mark for the next scan.
      if ((unanswered += 1) >= GROUPS_GIVE_UP_AFTER) break;
      continue;
    }
    unanswered = 0;
    groupsWanted.delete(key);
    try {
      const record = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (!record.groupsPending) continue;
      delete record.groupsPending;
      record.achievement.list = steamSchemaFetch.applySteamHuntersGroups(record.achievement.list, answer.groups);
      writeFileAtomicSync(filePath, JSON.stringify(record, null, 2));
    } catch (err) {
      debug.log(`[${appid}] DLC labels could not be saved: ${err.code || err}`);
    }
  }
  groupsWanted.clear();
}

// For the scan host: background work still writing the cache.
module.exports.backgroundRechecksPending = () => emptyRechecksInFlight.size > 0 || groupsJob !== null;
module.exports._waitForBackgroundRechecks = () => Promise.all([...emptyRechecksInFlight.values(), groupsJob]);

// Cache definitive Steam misses briefly; never cache a network outage.
const NEGATIVE_CACHE_TTL_MS = 3 * 24 * 60 * 60 * 1000;
let _negativeCache = null;

function negativeCacheFile() {
  return cacheRoot ? path.join(cacheRoot, 'steam_cache', 'unresolved.json') : '';
}

function loadNegativeCache() {
  if (_negativeCache) return _negativeCache;
  _negativeCache = new Map();
  try {
    const file = negativeCacheFile();
    if (file && fs.existsSync(file)) {
      // Expired misses are kept too: an automatic scan still honours them, the refresh pass retries.
      for (const [key, at] of Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')) || {})) {
        if (Number.isFinite(Number(at))) _negativeCache.set(key, Number(at));
      }
    }
  } catch {
    /* A corrupt cache is equivalent to an empty cache. */
  }
  return _negativeCache;
}

function isKnownUnresolved(appID) {
  const at = loadNegativeCache().get(String(appID));
  return Number.isFinite(at) && cacheFreshness.isFresh(Date.now() - at, NEGATIVE_CACHE_TTL_MS);
}

// Read-only query for callers outside this module: when was this appid FIRST confirmed to have no
// Steam data, or null if it isn't a known miss. Stable across scans (rememberUnresolved only stamps
// once), unlike Date.now() at read time - the provisional-game builder needs that stability to know
// how long a confirmed miss has been standing rather than how long ago it was last re-checked.
module.exports.unresolvedSince = (appID) => (isKnownUnresolved(appID) ? loadNegativeCache().get(String(appID)) : null);

function rememberUnresolved(appID) {
  const cache = loadNegativeCache();
  cache.set(String(appID), Date.now());
  try {
    const file = negativeCacheFile();
    if (!file) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(Object.fromEntries(cache)));
  } catch {
    /* The in-memory copy remains usable. */
  }
}

/*
  A miss is meaningful only when Steam actually answered. That used to be inferred from the app list
  having loaded, but Valve retired GetAppList, so appidListMap is empty on every machine and the
  memo was never written again: a delisted appid paid a full lookup on every scan, for ever. What
  proves reachability now is the lookup itself having come back rather than thrown or reported a
  network error - the caller passes that as `answered`.

  A loaded app list is deliberately NOT a second way in any more. The endpoint is gone, so any dump
  still on disk is frozen at the day it was downloaded and only ages: a game released after it CANNOT
  be listed, and reading that absence as "no such AppID" blacklisted brand-new games for three days -
  the reported case was a March 2026 release (issue #55). `answered` covers the same ground without
  the false positive.
*/
module.exports.shouldRememberUnresolved = ({ hasResult, inAppList, answered } = {}) =>
  !hasResult && !inAppList && !!answered;

// Drop the memo for one appid (or all of them) so a manual retry really re-checks Steam.
module.exports.forgetUnresolved = (appID) => {
  const cache = loadNegativeCache();
  if (appID == null) cache.clear();
  else cache.delete(String(appID));
  try {
    const file = negativeCacheFile();
    if (file) fs.writeFileSync(file, JSON.stringify(Object.fromEntries(cache)));
  } catch {
    /* Best effort. */
  }
};

// Shared with the Watchdog, which reads the same cached list (see app/util/achievementListRecheck.js).
module.exports.reconcileAchievementList = achievementListRecheck.reconcileAchievementList;

/*
  A save holding achievements the cached list has never heard of is the one sign that an update or a
  DLC added some: the periodic re-check runs every 3 days and never on a session's first scan, so the
  unlock would stay hidden until then. See recheckCachedList; returns how many the live list gained.
*/
module.exports.recheckForUnknownAchievements = async (cfg, list, { fetchSchema = getSchemaAchievements } = {}) => {
  if (cfg.fastStart) return 0;
  return recheckSteamList(cfg, list, fetchSchema, false);
};

/*
  Rewriting a game's achievements.json (the emulator fix, a repair, Game Health) asks Steam for the
  list first, whenever it was last checked: the cached one may predate a DLC, and the emulator never
  learns of an achievement that file lacks. Returns how many the list being written gained.
*/
module.exports.refreshListBeforeWrite = async (cfg, list, { fetchSchema = getSchemaAchievements } = {}) => recheckSteamList(cfg, list, fetchSchema, true);

function recheckSteamList(cfg, list, fetchSchema, force) {
  if (cfg.disableAutoRefresh || !cacheRoot || !/^[0-9]+$/.test(String(cfg.appID))) return Promise.resolve(0);
  if (!steamLanguages.some((language) => language.api === cfg.lang)) return Promise.resolve(0);
  return achievementListRecheck.recheckCachedList({
    filePath: path.join(cacheRoot, 'steam_cache/schema', cfg.lang, `${cfg.appID}.db`),
    list,
    fetchSchema: () => fetchSchema(cfg),
    log: (line) => debug.log(`[${cfg.appID}] ${line}`),
    force,
  });
}

// A translated list about to replace one on disk keeps the texts a fetch handed back in English.
function keepTranslationsOnSave(record, filePath, englishPath) {
  const listOf = (file) => {
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      return saved && saved.achievement && Array.isArray(saved.achievement.list) ? saved.achievement.list : null;
    } catch {
      return null;
    }
  };
  if (!record.achievement || !Array.isArray(record.achievement.list)) return;
  const saved = listOf(filePath);
  const english = saved && listOf(englishPath);
  if (english) record.achievement.list = achievementLanguages.keepSavedTranslations(record.achievement.list, saved, english);
}

/*
  Steam cannot be reached and the game was never read in this language: the record of another one, as
  it is on disk, English first. The language changed offline emptied every game otherwise. Never
  saved under the new language, so the next scan that reaches Steam asks for the real texts.
*/
function savedInAnotherLanguage({ appID, lang }) {
  const root = path.join(cacheRoot, 'steam_cache/schema');
  let langs = [];
  try {
    langs = fs.readdirSync(root).filter((name) => name !== lang && steamLanguages.some((language) => language.api === name));
  } catch {
    return null;
  }
  for (const other of langs.sort((a, b) => (b === 'english') - (a === 'english'))) {
    try {
      const record = JSON.parse(fs.readFileSync(path.join(root, other, `${appID}.db`), 'utf8'));
      if (record?.name && record.achievement?.list?.length > 0) return record;
    } catch {
      /* not read in this language either, or damaged */
    }
  }
  return null;
}

module.exports.getGameData = async (cfg) => {
  if (!steamLanguages.some((language) => language.api === cfg.lang)) {
    throw 'Unsupported API language code';
  }
  let result;
  let needSaving = false;
  const fastStart = cfg.fastStart === true;
  const cache = path.join(cacheRoot, 'steam_cache/schema', cfg.lang);
  let filePath = path.join(`${cache}`, `${cfg.appID}.db`);

  try {
    result = this.getCachedData(cfg);
    // Ambiguous empty entry (see isStaleEmptySchema): fall through to the fetch path below, but
    // keep the record so a failed re-check can hand it back untouched. Skipped when the user
    // disabled auto-refresh, unless this is an explicit forced recheck.
    const staleEmpty = (cfg.forceRecheck || !cfg.disableAutoRefresh) && module.exports.isStaleEmptySchema(result) ? result : undefined;
    // Only an explicit recheck waits for the answer; a scan keeps the cached list and the background
    // re-check does everything else this call would (one writer per record).
    // A scan that keeps expired copies leaves the re-check to the refresh pass's own scan.
    if (staleEmpty && !cfg.forceRecheck && !cfg.emptyRecheckNow) {
      if (!cacheFreshness.keepsExpired()) recheckEmptySchemaInBackground(cfg);
      return result;
    }
    if (staleEmpty) result = undefined;
    if ((!result || !result.name) && isKnownUnresolved(cfg.appID)) {
      debug.log(`[${cfg.appID}] skipped: known to have no Steam data (cached miss)`);
      return staleEmpty;
    }
    if (!result || !result.name) {
      // A brand-new appid may not be in the GetAppList dump yet; getProductInfo/store still resolve
      // it, so only give up when the fetch comes back empty AND the id was never listed.
      let inAppList = false;
      try {
        [inAppList, result] = await Promise.all([findInAppList(+cfg.appID), getSteamDataFromSRV(cfg.appID, cfg.lang)]);
      } catch (err) {
        // Offline, every one of these lookups throws. This is a re-check of an entry we already
        // have, so a throw must not be able to lose it - otherwise one offline scan drops every
        // re-checked game at once. With nothing cached, the original error path is untouched.
        const known = staleEmpty ? null : savedInAnotherLanguage(cfg);
        if (known) return known;
        if (!staleEmpty) throw err;
        debug.log(`[${cfg.appID}] empty-schema re-check could not run, keeping the cached entry: ${err.code || err}`);
        stampFailedEmptyRecheck(filePath, staleEmpty);
        return staleEmpty;
      }
      if (result && result.networkError === true && !staleEmpty) return savedInAnotherLanguage(cfg);
      // findInAppList() is an INDEPENDENT lookup from the product-info call in getSteamDataFromSRV,
      // so when that one comes back nameless the name is often already in hand here.
      const listedName = typeof inAppList === 'string' && inAppList.trim() ? inAppList.trim() : '';
      if (result && !result.name && listedName) {
        result.name = listedName;
        debug.log(`[${cfg.appID}] product info returned no name; using the app-list name "${listedName}"`);
      }

      if ((!result || !result.name) && staleEmpty) {
        // The re-check came back empty-handed (offline, rate-limited, store 404). Hand back the
        // record we already had, unverified, and try again after a backoff. Dropping it here would
        // empty the list on every offline scan.
        stampFailedEmptyRecheck(filePath, staleEmpty);
        return staleEmpty;
      }
      /*
        A name and an achievement list come from different hosts, so one can fail while the other
        succeeds. Losing the whole game over the missing half is what made a rate-limited scan render
        a bare AppID with no achievements at all, when the schema had been fetched and was sitting
        right here (issue #55): the reporter's logs show 589 games doing exactly that, then coming
        back over the next dozen scans. Keep what was found; achievements.js fills the title in from
        gameIndex or the discovery record, and the next scan replaces it with the real one. Nothing
        is cached without a name, so this cannot persist a nameless record.
      */
      if (result && !result.name && Array.isArray(result.achievement?.list) && result.achievement.list.length > 0) {
        debug.log(`[${cfg.appID}] no name available, but ${result.achievement.list.length} achievement(s) were fetched - keeping the game`);
        return result;
      }

      if ((!result || !result.name) && !inAppList) {
        // Only a miss against a list we actually have says anything about this appid (see the
        // negative-cache comment above); offline, everything misses.
        // Reaching here means the lookup returned: a throw or a networkError was handled above. A
        // metadata call that never answered is not a verdict on the AppID either, or a rate-limited
        // scan blacklists for three days every game it could not reach (issue #55).
        const answered = !!result && result.networkError !== true && result.metadataUnanswered !== true;
        if (module.exports.shouldRememberUnresolved({ hasResult: !!(result && result.name), inAppList, answered })) {
          rememberUnresolved(cfg.appID);
        }
        const known = answered ? null : savedInAnotherLanguage(cfg);
        if (known) return known;
        throw `Error trying to load steam data for ${cfg.appID}`;
      }
      needSaving = true;
      // Expired misses stay on file until a lookup answers (see loadNegativeCache).
      if (loadNegativeCache().has(String(cfg.appID))) module.exports.forgetUnresolved(cfg.appID);
      // A first answer of "none" is a verdict too: unstamped, the very next scan asked again.
      if (!staleEmpty && result.name && Array.isArray(result.achievement?.list) && result.achievement.list.length === 0 && !result.schemaUnanswered) {
        stampEmptyVerdict(result);
      }
      // A list just received needs no re-check: the next scan asked for every new game a second time.
      if (result.achievement?.list?.length > 0 && !result.schemaUnanswered) result.listAnsweredAt = Date.now();
    }

    if (staleEmpty && result && result.schemaUnanswered === true) {
      stampFailedEmptyRecheck(filePath, staleEmpty);
      return staleEmpty;
    }
    if (staleEmpty && Array.isArray(result?.achievement?.list) && result.achievement.list.length === 0) {
      // Verified: this game really has no achievements. Keep the entry we already had - its
      // artwork may have been resolved over several runs - and stamp the check onto it.
      result = staleEmpty;
      stampEmptyVerdict(result);
      needSaving = true;
    }

    // Self-repair: patch blank fields and pick up achievements a game update added (Steam gives no
    // change notification). Runs every 3 days, or immediately if forced (Settings > Advanced, or one game's menu).
    // A user who hand-curates steam_cache can turn this off entirely; forceRecheck is still honored
    // since that is an explicit, one-off action rather than the automatic background pass.
    const lastAnswerAt = Math.max(result?.descBackfilledAt || 0, result?.listAnsweredAt || 0, result?.emptyCheckedAt || 0);
    const triedRecently = !cfg.forceRecheck && (cfg.disableAutoRefresh || cacheFreshness.youngerThan(Date.now() - lastAnswerAt, DESC_RECHECK_MS));
    if ((!fastStart || cfg.forceRecheck) && result && result.achievement && Array.isArray(result.achievement.list) && !triedRecently) {
      let recheckSucceeded = false;
      let attemptedDirect = false;
      try {
        const freshResult = await getSchemaAchievements(cfg);
        const fresh = Array.isArray(freshResult) ? freshResult : freshResult.achievements || [];
        recheckSucceeded = !(freshResult && freshResult.networkError === true);
        attemptedDirect = !!(freshResult && freshResult.attempted === true);
        const { addedCount, removedCount } = module.exports.reconcileAchievementList(result.achievement.list, fresh);
        if (addedCount) {
          result.achievement.total = result.achievement.list.length;
          debug.log(`[${cfg.appID}] picked up ${addedCount} new achievement(s) from a game update`);
        }
        if (removedCount) debug.log(`[${cfg.appID}] ${removedCount} achievement(s) no longer on Steam, shown apart and left out of the counts`);
      } catch (err) {
        debug.log(`Could not refresh schema descriptions [${cfg.appID}]: ${err.code ? `${err.code} - ${err.message}` : err}`);
      }
      // A failed direct request still counts as the periodic attempt (no retry every scan), but only
      // an answer is a verdict: nothing below may stamp "none" or clear a list on a failure.
      if (attemptedDirect && !recheckSucceeded) {
        result.descBackfilledAt = Date.now();
        needSaving = true;
      }
      if (typeof cfg.onRecheck === 'function') cfg.onRecheck(recheckSucceeded);
      if (recheckSucceeded) {
        result.descBackfilledAt = Date.now();
        /*
          The same lookup that backfills descriptions also settles "does this appid publish any
          achievements at all". Stamping the verdict here is what lets a game like The Sims 4 be
          reported as having none rather than as a schema AW failed to read - and clearing it again
          keeps a game that gained achievements in an update from staying marked empty for a week.
        */
        if (result.achievement.list.length === 0) stampEmptyVerdict(result);
        else {
          delete result.emptyCheckedAt;
          delete result.emptySince;
        }
        needSaving = true;
      }
    }

    needSaving =
      needSaving ||
      (!fastStart &&
        (await GetMissingData(result, cfg.showHidden, cfg.lang, cfg.steamSettings, { forceRecheck: cfg.forceRecheck, disableAutoRefresh: cfg.disableAutoRefresh })));
    const describe = !fastStart && wantsDescriptions(result, cfg);
    // Only an explicit re-check waits for the texts.
    if (describe && cfg.forceRecheck && (await fillBlankDescriptions(result, cfg.lang))) needSaving = true;
    if (needSaving) {
      // A record with no name is a failed lookup wearing one, not a schema; keep it in memory for
      // this scan only and let the next one retry the fetch.
      if (result && result.name) {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        // networkError and metadataUnanswered describe THIS lookup, not the game. A name recovered
        // from another source can make a record with either flag worth keeping, and writing them
        // would carry a transient outage into the cache for as long as the schema lives.
        const { networkError: _networkError, metadataUnanswered: _metadataUnanswered, schemaUnanswered: _schemaUnanswered, ...record } = result;
        if (cfg.lang !== 'english') keepTranslationsOnSave(record, filePath, path.join(cacheRoot, 'steam_cache/schema', 'english', `${cfg.appID}.db`));
        writeFileAtomicSync(filePath, JSON.stringify(record, null, 2));
      } else {
        debug.log(`[${cfg.appID}] not caching a schema with no name - the next scan will retry the lookup`);
      }
    }
    if (result?.groupsPending === true && result.name && !cfg.disableAutoRefresh) fillGroupsInBackground(cfg);
    if (describe && !cfg.forceRecheck && result.name) fillDescriptionsInBackground(result, cfg.lang, filePath);
    return result;
  } catch (err) {
    if (err.code) debug.log(`Could not load Steam data [${cfg.appID}]: ${err.code} - ${err.message}${err.url ? ' url=' + err.url : ''}`);
    else debug.log(`Could not load Steam data [${cfg.appID}]: ${err}`);
  }
};

// Tells the main process which games a scan is about to look up, so Steam is asked for all of them at once.
module.exports.warmProducts = (records, lang) => {
  const wanted = records.map((record) => String(record?.appid ?? '')).filter((appid) => /^\d{1,10}$/.test(appid));
  const unknown = [...new Set(wanted)].filter((appid) => !isKnownUnresolved(appid) && !fs.existsSync(path.join(cacheRoot, 'steam_cache/schema', lang, `${appid}.db`)));
  if (unknown.length > 1) ipcInvoke('warm-steam-products', unknown);
};

module.exports._internal = Object.assign({}, module.exports._internal, {
  isUnambiguousRldBlob,
  decodeRldBlob,
  parseRazorAchievementFile: emuSave.parseRazorAchievementFile,
});

// The save file names a save folder is probed for, first found wins. The formats themselves are
// read by parser/emuSave.js, the decoder the Watchdog shares.
const SAVE_FOLDER_FILES = [
  'achievements.ini',
  'achievements.json',
  'stats.json',
  'achiev.ini',
  'stats.ini',
  'Achievements.Bin',
  'achieve.dat',
  'Achievements.ini',
  'stats/achievements.ini',
  'stats.bin',
  'stats/CreamAPI.Achievements.cfg',
  'SteamEmu/UserStats/achiev.ini',
  'user_stats.ini',
  'achievement',
];

// The first save file of the folder that parses, as { local, matchedFile }.
function readFirstSaveFile(filePath) {
  // Most candidates do not exist in a given folder, so a missing file is not worth reporting. A file
  // that IS there and could not be read is: the failure then says "locked" or "corrupt" instead.
  let lastReadError = null;
  for (const file of SAVE_FOLDER_FILES) {
    try {
      return { local: emuSave.parseSaveFile(file, readAhead.readFileSync(path.join(filePath, file))), matchedFile: file };
    } catch (e) {
      if (e && e.code !== 'ENOENT' && e.code !== 'ENOTDIR') lastReadError = { file, error: e };
    }
  }
  if (lastReadError) {
    throw `No readable achievement file in '${filePath}': ${lastReadError.file} => ${lastReadError.error.message || lastReadError.error}`;
  }
  throw `No achievement file found in '${filePath}'`;
}

// What getGameData() and getAchievementsFromFile() open first for a game: its cached list and, in
// each save folder, the first save file by the order above. For util/readAhead.js.
module.exports.filesReadFirst = async ({ appID, lang, saveDirs = [] }) => {
  const saves = saveDirs.map(async (dir) => {
    const names = new Set((await fs.promises.readdir(dir)).map((name) => name.toLowerCase()));
    const file = SAVE_FOLDER_FILES.find((name) => names.has(name.toLowerCase()));
    return file ? path.join(dir, file) : null;
  });
  const found = await Promise.all(saves.map((save) => save.catch(() => null)));
  return [path.join(cacheRoot, 'steam_cache/schema', lang, `${appID}.db`), ...found.filter(Boolean)];
};

// Whether a save folder holds a file its unlocks can be read from.
module.exports.holdsSaveFile = (dir) => typeof dir === 'string' && dir !== '' && [...SAVE_FOLDER_FILES, 'achievement.dat'].some((file) => fs.existsSync(path.join(dir, file)));

module.exports.getAchievementsFromFile = async (filePath) => {
  // Said plainly rather than as the "path must be of type string" thrown by the first candidate
  // read, which reported a save folder named "undefined" and hid the caller that had none.
  if (typeof filePath !== 'string' || !filePath) throw `No save folder to read achievements from (got ${filePath === '' ? 'an empty path' : typeof filePath})`;

  // FINAL FANTASY VII (2013) keeps an 8-byte bitfield in achievement.dat, checked only for a folder
  // proven to be that game - the filename is generic enough to otherwise misdecode another save.
  const ff7State = ff7.getAchievementsFromFile(filePath);
  if (ff7State) return ff7State;

  const { local, matchedFile } = readFirstSaveFile(filePath);
  const result = emuSave.decodeSaveEntries(local);
  // Its Stats.ini, read as the Watchdog reads it (saveState.js).
  saveState.addSiblingStats(result, path.join(filePath, matchedFile));
  return result;
};

// How long an unlock list fetched from the account is trusted before Steam is asked again. A scan
// touching a whole library fires one request per game, so this is what keeps a second launch on the
// same day from repeating all of them.
const ACCOUNT_UNLOCKS_TTL_MS = 6 * 60 * 60 * 1000;
/*
  One dead host must not make every remaining game in the library wait out its own timeout. Rate
  limiting and server errors count here as well as transport failures: a whole library is one
  request per game, which is exactly the shape of traffic Steam answers with 429, and the default
  transport test does not recognise an HTTP status as a reason to stop.
*/
const accountUnlocksCircuit = createNetworkCircuit({
  failureLimit: 3,
  cooldownMs: 10 * 60 * 1000,
  shouldCount: (err) => isSteamTransportFailure(err) || /steam-api-http-(429|5\d\d)/.test(String((err && err.message) || err || '')),
});
// Opening the breaker also cancels the requests already out. Left to their own timeouts (two
// requests of 15s each) they held a scan worker apiece for 30s after Steam had refused (#137).
let accountUnlocksAbort = new AbortController();

/*
  The unlocks Steam holds for a game this PC has no stats file for, or null when the question could
  not be asked. `cfg.account` carries the connected session; without one there is nothing to ask.

  Cached on disk like the local path's answers, and re-read within the TTL rather than re-fetched:
  a library of several hundred never-installed games is several hundred requests otherwise, every
  single scan.
*/
// Empty lists cached before issue #98 was fixed were the Web API refusing the token, not the
// account's answer, so they are asked again once.
const ACCOUNT_UNLOCKS_TRUSTED_SINCE = Date.UTC(2026, 9, 5);

function isPoisonedAccountCache(cacheFile, cachedAt) {
  if (!(cachedAt > 0) || cachedAt >= ACCOUNT_UNLOCKS_TRUSTED_SINCE) return false;
  try {
    const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    return Array.isArray(cached) && cached.length === 0;
  } catch {
    return false;
  }
}

// { list, at } of one cached answer, or null: a damaged one, newer than Steam's file for ever, is no answer.
function readUnlockCache(file) {
  try {
    const list = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(list) ? { list, at: moment(fs.statSync(file).mtime).valueOf() } : null;
  } catch (err) {
    if (err instanceof SyntaxError || err.code === 'ENOENT') return null;
    throw err;
  }
}

async function readAccountUnlocks(cfg, cacheFile, cachedAt) {
  const account = cfg && cfg.account;
  if (!account || !account.steamid) return null;
  const poisoned = isPoisonedAccountCache(cacheFile, cachedAt);
  if (cachedAt > 0 && cacheFreshness.isFresh(Date.now() - cachedAt, ACCOUNT_UNLOCKS_TTL_MS) && !poisoned) return null;
  if (accountUnlocksCircuit.unavailable()) return null;

  let unlocks;
  const { signal } = accountUnlocksAbort;
  try {
    const steamAccount = require('./steamAccount.js');
    unlocks = await steamAccount.fetchPlayerAchievements({
      steamid: account.steamid,
      appid: cfg.appID,
      answer: account.unlocks?.get(String(cfg.appID)) || null,
      log: (message) => debug.log(message),
      signal,
    });
    accountUnlocksCircuit.recordSuccess();
  } catch (err) {
    // Cancelled because the breaker opened: that failure is already counted.
    if (signal.aborted) return null;
    if (accountUnlocksCircuit.recordFailure(err)) {
      debug.log(`[steam] account unlocks unreachable, skipping them for ${accountUnlocksCircuit.cooldownMs / 60000} minute(s) => ${err}`);
      accountUnlocksAbort.abort();
      accountUnlocksAbort = new AbortController();
    }
    return null;
  }

  try {
    writeFileAtomicSync(cacheFile, JSON.stringify(unlocks, null, 2));
  } catch (err) {
    debug.log(`[${cfg.appID}] account unlocks could not be cached => ${err}`);
  }
  const earned = unlocks.filter((entry) => entry.achieved).length;
  if (earned > 0) debug.log(`[${cfg.appID}] ${earned} unlock(s) read from the connected Steam account`);
  return unlocks;
}

module.exports.getAchievementsFromAPI = async (cfg) => {
  try {
    let result;

    let cache = {
      local: path.join(cacheRoot, 'steam_cache/user', cfg.user.user, `${cfg.appID}.db`),
      steam: path.join(`${cfg.path}`, `UserGameStats_${cfg.user.user}_${cfg.appID}.bin`),
    };

    const cached = readUnlockCache(cache.local);
    let time = {
      local: cached ? cached.at : 0,
      steam: 0,
    };

    if (!fs.existsSync(cache.steam)) {
      // Steam writes no stats file until a game first reports one HERE, so this is every game the
      // account owns but has not played on this PC. "Nothing unlocked" is only the right answer
      // when the account cannot be asked; with a connected account, ask it.
      const remote = await readAccountUnlocks(cfg, cache.local, time.local);
      if (remote) return remote;
      return cached ? cached.list : [];
    }
    let steamStats = fs.statSync(cache.steam);
    if (Object.keys(steamStats).length > 0) {
      time.steam = moment(steamStats.mtime).valueOf();
    } else {
      throw 'No Steam cache file found';
    }

    if (time.steam > time.local) {
      // Local-first: parse the freshly rewritten bin together with the sibling UserGameStatsSchema
      // bin instead of asking the network. Falls back to the WebAPI round-trip only when unreadable.
      const steamOfficial = require('./steamOfficial.js');
      result = steamOfficial.readLocalUserStats({ statsDir: cfg.path, appid: cfg.appID, accountId: cfg.user.user });
      if (result) {
        debug.log(`[${cfg.appID}] user stats read locally from appcache (${result.filter((r) => r.achieved).length} unlocked)`);
      } else {
        result = await getSteamUserStatsFromSRV(cfg.user.id, cfg.appID);
      }
      writeFileAtomicSync(cache.local, JSON.stringify(result, null, 2));
    } else {
      result = cached.list;
    }

    return result;
  } catch (err) {
    if (err.code) throw `Could not load Steam User Stats: ${err.code} - ${err.message}`;
    else throw `Could not load Steam User Stats: ${err}`;
  }
};

const getSteamPath = (module.exports.getSteamPath = async () => {
  // Some SteamEmu change HKCU/Software/Valve/Steam/SteamPath to the game's dir; fall back to
  // Software/WOW6432Node/Valve/Steam/InstallPath (the Steam client corrects the key on startup).
  if (process.platform !== 'win32') {
    const linuxRoot = steamClientDir();
    if (!linuxRoot) throw 'Steam Path not found';
    return linuxRoot;
  }

  const regHives = [
    { root: 'HKCU', key: 'Software/Valve/Steam', name: 'SteamPath' },
    { root: 'HKLM', key: 'Software/WOW6432Node/Valve/Steam', name: 'InstallPath' },
  ];

  let steamPath;

  for (let regHive of regHives) {
    steamPath = readRegistryString(regHive.root, regHive.key, regHive.name);
    if (steamPath) {
      if (fs.existsSync(path.join(steamPath, 'steam.exe'))) {
        break;
      }
    }
  }

  if (!steamPath) throw 'Steam Path not found';
  return steamPath;
});

// A Steam install's folder is authoritative: appmanifest_<appid>.acf names the installdir, and
// libraryfolders.vdf names every library root - powers exe detection for the launch panel.
const { unescapeSteamVdf, parseSteamLibraryFoldersVdf, parseSteamAppManifestAcf, isInsideAnyFolder } = require(path.join(__dirname, 'steamLibrary.js'));

/*
  Steam's own library manifests against scanLegit's per-app registry "Installed" flag, which goes
  stale (a folder deleted outside Steam, a manifest pointing at a common\<installdir> that is gone).
  A manifest whose folder exists attaches that folder for exe detection. Under "installed",
  scanLegit kept games on the flag alone, so one the manifests prove missing leaves the list.
*/
module.exports.reconcileLocalInstalls = (records, localInstalls, { installedOnly = false, exists = fs.existsSync } = {}) => {
  let attached = 0;
  let corrected = 0;
  for (const rec of records) {
    const local = localInstalls.get(String(rec.appid));
    rec.data = rec.data || {};
    if (local && local.gameDir && exists(local.gameDir)) {
      rec.data.gameDir = local.gameDir;
      rec.data.installed = true;
      attached++;
    } else if (rec.data.installed) {
      rec.data.installed = false;
      corrected++;
    }
  }
  const kept = installedOnly ? records.filter((rec) => rec.data.installed === true) : records;
  return { records: kept, attached, corrected };
};

/*
  A library the user keeps connected but does not want listed (an external drive used as storage,
  Settings > Sources). Its games leave the list whatever the listing mode; `hidden` lets the account
  library skip them too, or it would add them back as owned. What counts is a Steam manifest found
  there, folder on disk or not: an unplugged drive lists none, so its games stay as before.
*/
module.exports.dropHiddenLibraryGames = (records, localInstalls, hiddenFolders) => {
  const hidden = new Set();
  if (!hiddenFolders || hiddenFolders.length === 0) return { kept: records, hidden };
  const kept = records.filter((rec) => {
    const local = localInstalls && localInstalls.get(String(rec.appid));
    if (!local || !isInsideAnyFolder(local.gameDir, hiddenFolders)) return true;
    hidden.add(String(rec.appid));
    return false;
  });
  return { kept, hidden };
};

// Map of appid -> { name, gameDir } for every app with an appmanifest on disk. Rebuilt on each
// scan (a handful of small ACF files) so newly installed Steam games are picked up immediately.
module.exports.scanLocalInstalls = async () => {
  let steamPath;
  try {
    steamPath = await getSteamPath();
  } catch {
    return new Map();
  }
  if (!isSteamClientDir(steamPath)) return new Map();

  const libraryFile = path.join(steamPath, 'steamapps', 'libraryfolders.vdf');

  const roots = [path.join(steamPath, 'steamapps')];
  try {
    if (fs.existsSync(libraryFile)) {
      roots.push(...parseSteamLibraryFoldersVdf(fs.readFileSync(libraryFile, 'utf8')).map((r) => path.join(r, 'steamapps')));
    }
  } catch {
    /* unreadable library file - the main steamapps root still works */
  }

  const installs = new Map();
  const seen = new Set();
  for (const root of roots) {
    let files = [];
    try {
      files = fs.readdirSync(root).filter((f) => /^appmanifest_\d+\.acf$/i.test(f));
    } catch {
      continue;
    }
    for (const file of files) {
      try {
        const manifest = parseSteamAppManifestAcf(fs.readFileSync(path.join(root, file), 'utf8'));
        const appid = String(manifest.appid || '').trim();
        if (!/^\d+$/.test(appid) || seen.has(appid)) continue;
        const installDir = String(manifest.installDir || '').trim();
        if (!installDir) continue;
        seen.add(appid);
        installs.set(appid, {
          name: String(manifest.name || '').trim(),
          gameDir: path.join(root, 'common', installDir),
        });
      } catch {
        /* skip one corrupt manifest */
      }
    }
  }

  return installs;
};

// Which local Steam accounts were confirmed public, remembered across runs. Only a real answer is
// written here, never a guess made while offline; read only when the check could not run at all.
function publicSteamUsersPath() {
  return cacheRoot ? path.join(cacheRoot, 'steam_cache', 'steamUsers.json') : '';
}

function readPublicSteamUsers() {
  try {
    const parsed = JSON.parse(fs.readFileSync(publicSteamUsersPath(), 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePublicSteamUsers(users) {
  const file = publicSteamUsersPath();
  if (!file) return;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(users || [], null, 2));
  } catch {
    /* cache write failure is non-fatal */
  }
}

const getSteamUsers = (module.exports.getSteamUsers = async (steamPath) => {
  let result = [];

  let users = steamRegistry().subkeys('Users');
  if (!users || users.length == 0) users = await glob('*([0-9])', { cwd: path.join(steamPath, 'userdata'), onlyDirectories: true, absolute: false });

  users = realAccountIds(users);
  if (users.length == 0) throw 'No Steam User ID found';

  /*
    A private profile used to drop the whole legit-Steam source, but unlocks are read from the
    local appcache first and that needs no profile at all. It is also the only way to follow games
    Valve's servers will not report on: private "game details", or titles added through SteamTools,
    LuaTools or GreenLuma, whose stats Steam still writes to appcache/stats (issue #91). So every
    local account is kept; the profile only supplies a display name and an avatar when it answers.
  */
  const remembered = readPublicSteamUsers();
  const personas = readLoginUserPersonas(steamPath);
  let unreachable = false;
  result = await Promise.all(
    users.map(async (user) => {
      const id = steamID.to64(user);
      const data = await steamID.whoIs(id);
      if (data.privacyState === 'public') {
        debug.log(`${user} - ${id} (${data.steamID}) is public`);
        return {
          user,
          id,
          name: data.steamID,
          profile: data,
        };
      }
      if (data.networkError === true) {
        // Not an answer about the account: the name and avatar confirmed on an earlier scan still stand.
        unreachable = true;
        const known = remembered.find((entry) => entry && String(entry.user) === String(user));
        if (known) {
          debug.log(`${user} - ${id} could not be checked (offline); reusing the profile confirmed earlier`);
          return known;
        }
        debug.log(`${user} - ${id} could not be checked (offline); reading it from the local appcache only`);
        return { user, id, name: personas.get(id) || user, profile: null, local: true };
      }
      debug.log(`${user} - ${id} is not public; reading it from the local appcache only`);
      return { user, id, name: data.steamID || personas.get(id) || user, profile: data.steamID ? data : null, local: true };
    })
  );
  if (!unreachable) writePublicSteamUsers(result.filter((entry) => !entry.local));
  return result;
});

// SteamID64 -> PersonaName from config/loginusers.vdf: the name of an account whose profile could
// not be read, rather than a bare account number on every one of its tiles.
function readLoginUserPersonas(steamPath) {
  const personas = new Map();
  try {
    const text = fs.readFileSync(path.join(String(steamPath || ''), 'config', 'loginusers.vdf'), 'utf8');
    const re = /"(\d{17})"\s*\{([^}]*)\}/g;
    let m = null;
    while ((m = re.exec(text))) {
      const name = m[2].match(/"PersonaName"\s+"([^"]*)"/i);
      if (name && name[1]) personas.set(m[1], unescapeSteamVdf(name[1]));
    }
  } catch {
    /* no loginusers.vdf: the account number stands in */
  }
  return personas;
}

const getSteamUsersList = (module.exports.getSteamUsersList = async () => {
  if (steamUsersList) return steamUsersList;
  if (!steamRegistry().exists('')) return [];
  try {
    let steamPath = await getSteamPath();
    let publicUsers = await getSteamUsers(steamPath);
    steamUsersList = publicUsers;
    return publicUsers;
  } catch (e) {
    return [];
  }
});

async function getSteamUserStatsFromSRV(user, appID) {
  const result = await ipcInvoke('get-steam-data', { appid: appID, user, type: 'user' });
  // ipcInvoke answers null outside a renderer and on a rejected handler, and the handler answers an
  // object on a transport failure. The caller caches whatever comes back, so only a list gets
  // through: anything else would record "this user unlocked nothing" for a question never answered.
  if (!Array.isArray(result)) throw 'Steam user stats could not be fetched';
  return result;
}

// Resolve a game's library portrait: product info first, then SteamDB's hashed store_item_assets
// path, then SteamGridDB. Shared by the cache-MISS and cached-schema repair paths. A truthy
// non-http value is a fetch-icon token the renderer resolves itself, returned untouched.
// How long a single game will hold its scan worker waiting for the shared SteamDB browser queue.
const STEAMDB_COVER_WAIT_MS = 6000;

// Resolve to null once the budget is spent, leaving the underlying request running. Rejections are
// swallowed the same way the direct call already did.
function waitBounded(promise, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    Promise.resolve(promise).then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      }
    );
  });
}

async function resolvePortrait({ appid, name, portrait, invoke, steamdbWaitMs = STEAMDB_COVER_WAIT_MS }) {
  // ipcInvoke, not ipcRenderer: GetMissingData also runs from the main process, where ipcRenderer is
  // undefined and a direct call would throw out of this function instead of falling through.
  const send = invoke || ipcInvoke;
  if (!name && !appid) return portrait || null;

  if (portrait && /^https?:\/\//i.test(portrait)) {
    // Verify a guessable CDN url actually downloads: modern titles live under hashed
    // store_item_assets paths, so a dead url would leave the tile blank while SteamDB knows better.
    try {
      const local = await send('fetch-icon', portrait, appid).catch(() => null);
      if (!local || local === portrait) portrait = null;
    } catch {
      return portrait; // keep the product-info url; the renderer will retry it
    }
  }

  // Steam CDN is cheap and deterministic for the portrait path. Try it before SteamDB's browser
  // scrape, and stop the chain immediately when its status says the network is unavailable. This
  // keeps a cache-clear scan from launching one 45-second SteamDB page per game while offline.
  if (!portrait) {
    const cdn = await send('get-steam-cdn-covers-status', appid, 'portrait').catch(() => null);
    if (cdn && cdn.networkError === true) return null;
    for (const url of Array.isArray(cdn?.urls) ? cdn.urls : []) {
      const local = await send('fetch-icon', url, appid).catch(() => null);
      if (local && local !== url) {
        // Keep the source URL in the schema. The downloaded file belongs to steam_cache and must be
        // disposable when the user clears caches; the renderer can resolve this URL again later.
        portrait = url;
        break;
      }
    }
  }
  // SteamDB is the only step that runs a browser, and every game shares one global queue to reach
  // it, so a cold scan can wait out the 30s per-game budget. Bound the wait, not the chain: the
  // scrape keeps running and writes its cache entry regardless.
  if (!portrait) portrait = (await waitBounded(send('get-steamdb-cover', appid), steamdbWaitMs)) || null;
  // The appid lets SteamGridDB answer by identity; the name is only the fallback handle for a game
  // that has no Steam appid at all.
  if (!portrait) portrait = (await send('get-steamgriddb-cover', name, appid).catch(() => null)) || null;
  return portrait || null;
}

module.exports.resolvePortrait = resolvePortrait;

/*
  Name, type and art of a store page, for a game sold as a DLC of the hub appid it plays under (see
  util/editionTitle.js). The art comes back as absolute urls: a relative asset name would be resolved
  against the hub's appid and show the hub's picture again.
*/
module.exports.getStorePageInfo = async (appid, lang) => {
  const langObj = steamLanguages.find((language) => language.api === lang) || steamLanguages.find((language) => language.api === 'english');
  const info = await ipcInvoke('get-steam-data', { appid: Number(appid), type: 'common', lang: langObj });
  if (!info || typeof info.name !== 'string' || !info.name.trim()) return null;
  const url = (value) => (value ? steamAssets.buildSteamAssetUrls(appid, [value])[0] || '' : '');
  return {
    name: info.name.trim(),
    productType: String(info.productType || '').trim().toLowerCase(),
    header: url(info.header),
    portrait: url(info.portrait),
    background: /^https?:\/\//i.test(info.background || '') ? info.background : '',
  };
};

/*
  Does a fetched achievement list belong to this entry? Steam's product type answers that - but only
  when Steam actually answered. A rate-limited or unreachable product-info/store call leaves the type
  UNKNOWN, and reading unknown as "not a game" threw away a schema the keyless chain had already
  fetched: the tile then rendered as a bare appid with no achievements, and the only cure was to
  rescan until enough calls happened to land inside Steam's budget (issue #55). So unknown keeps the
  list, and only a type Steam named, which is not a game, drops it.
*/
module.exports.shouldKeepFetchedAchievements = (metadata) => {
  if (!metadata || typeof metadata !== 'object') return true;
  if (metadata.isGame === true) return true;
  return String(metadata.productType || '').trim() === '';
};

async function getSteamDataFromSRV(appID, lang) {
  const langObj = steamLanguages.find((language) => language.api === lang);
  // ipcInvoke, not ipcRenderer: this runs from the main process too, where ipcRenderer is undefined
  // and every one of these calls threw the same bare "Cannot read properties of undefined (reading
  // 'invoke')" into parser.log, once per game. Each result below is already treated as optional.
  // Product info and achievements are independent: fetch them in parallel so the keyless HTTP
  // chain (official endpoint / SteamHunters JSON) never waits behind the anonymous Steam login.
  const [resultRaw, steamhunters] = await Promise.all([
    ipcInvoke('get-steam-data', { appid: appID, type: 'common', lang: langObj }),
    ipcInvoke('get-steam-data', { appid: appID, type: 'steamhunters', lang }),
  ]);
  const result = resultRaw || {};
  const networkError = result.networkError === true && steamhunters && steamhunters.networkError === true;

  // The supplemental fetchers can legitimately come back empty (obscure title, scrape failed, site
  // unreachable). Default to [] instead of dereferencing `.achievements` on the result, or the whole
  // load throws and the game silently vanishes from the list.
  const keepAchievements = module.exports.shouldKeepFetchedAchievements(result);
  let achievements = keepAchievements && Array.isArray(steamhunters?.achievements) ? steamhunters.achievements : [];

  // SteamCommunity translations are only needed when the primary source is English-only
  // (SteamHunters JSON or the browser scrape). The official endpoint is already localized.
  const needsTranslations =
    achievements.length > 0 &&
    lang !== 'english' &&
    result.translated &&
    steamhunters?.source !== 'official' &&
    steamhunters?.source !== 'steamcommunity';
  const steamcommunity = needsTranslations ? await ipcInvoke('get-steam-data', { appid: appID, type: 'steamcommunity', lang: langObj }) : null;
  const translatedAchievements = Array.isArray(steamcommunity?.achievements) ? steamcommunity.achievements : [];

  mergeTranslatedAchievements(achievements, translatedAchievements);

  // SteamHunters groups tag DLC/update achievements by apiName. Only worth asking for a real game
  // with achievements whose Steam schema has no sets of its own. Best-effort: untagged entries are
  // left untouched, a failure never fails the load.
  const wantsGroups = achievements.length > 0 && !achievements.some((achievement) => achievement && achievement.category);
  // Product info often carries no library capsule at all (brand-new appids above all); see
  // resolvePortrait for the recovery chain. If both Steam transports already reported an outage,
  // don't launch SteamDB/Puppeteer to confirm the same missing portrait - retry next scan.
  const [groupsResult, portrait] = await Promise.all([
    wantsGroups ? ipcInvoke('get-steam-data', { appid: appID, type: 'steamgroups' }) : null,
    networkError ? null : resolvePortrait({ appid: appID, name: result.name, portrait: result.portrait }),
  ]);
  const groupsPending = wantsGroups && groupsResult?.ok !== true;
  if (Array.isArray(groupsResult?.groups) && groupsResult.groups.length) {
    achievements = steamSchemaFetch.applySteamHuntersGroups(achievements, groupsResult.groups);
  }

  return {
    name: result.name,
    appid: appID,
    binary: null,
    img: {
      header: result.header || 'header',
      background: result.background || 'page_bg_generated_v6b',
      // Never fall back to the literal "portrait" placeholder: it is truthy, so the portrait view
      // would prefer it over the real header and render a blank tile. Null lets the grid use the
      // header (or the alternate fallback) instead.
      portrait: portrait || null,
      icon: result.icon,
    },
    achievement: {
      total: achievements.length,
      list: achievements,
    },
    ...(groupsPending ? { groupsPending: true } : {}),
    ...(networkError ? { networkError: true } : {}),
    // Kept apart from `networkError`, which only fires when BOTH transports failed. The negative
    // cache is about the name, so it needs to know whether anything answered about the product -
    // a rate-limited metadata call with a working schema call is still "no verdict on the title".
    // No reply at all (null) is a scan with no route to the lookup: no verdict either.
    ...(!resultRaw || result.networkError === true ? { metadataUnanswered: true } : {}),
    // The same for the list: an empty one is "none" only when the schema chain answered.
    ...(!steamhunters || steamhunters.networkError === true || steamhunters.source === 'none' || !Array.isArray(steamhunters.achievements)
      ? { schemaUnanswered: true }
      : {}),
  };
}

// IPlayerService/GetGameAchievements gives real descriptions for hidden achievements too, unlike
// the legacy GetSchemaForGame (which always blanks them). Mapped to the same achievement-list shape
// so it's a drop-in replacement for every caller below.
async function getGameAchievementsFromWebAPI(cfg) {
  // A failed or unreadable answer is "no verdict", never an empty list: callers stamp an empty list
  // as "Steam publishes none".
  const noVerdict = { achievements: [], networkError: true, attempted: true };
  if (directSchemaCircuit.unavailable()) return noVerdict;
  try {
    const url = `https://api.steampowered.com/IPlayerService/GetGameAchievements/v1/?appid=${cfg.appID}&language=${cfg.lang}`;
    const data = await request.getJson(url);
    directSchemaCircuit.recordSuccess();
    if (!data || typeof data.response !== 'object' || data.response === null) return noVerdict;
    return steamSchemaFetch.mapOfficialAchievements(data.response, cfg.appID);
  } catch (err) {
    debug.log(`[${cfg.appID}] keyless GetGameAchievements failed (${err.code || err.message || err})`);
    if (directSchemaCircuit.recordFailure(err)) debug.log('[steam] the schema endpoint is unreachable; not asked again this cooldown');
    return noVerdict;
  }
}

// Lean, schema-only fetch: just the authoritative achievement list (no Steam store page, no icon
// downloads). Used to backfill blank descriptions/displayNames into a stale cached schema without
// paying for the full getSteamDataFromSRV() round-trip.
async function getSchemaAchievements(cfg) {
  // In the renderer, reuse the main process's complete official -> SteamHunters ->
  // SteamCommunity -> browser chain. Anywhere else - the main process, plain-Node tests - there is
  // no channel to reach it through, and the direct, browser-free endpoint below answers instead.
  if (ipcAvailable()) {
    const result = await ipcInvoke('get-steam-data', { appid: cfg.appID, type: 'steamhunters', lang: cfg.lang });
    if (result && result.networkError === true) return { achievements: [], networkError: true };
    // Any answer at all is the answer, empty included. Only a null - no channel, or a handler that
    // rejected - is a non-answer, and falls through to the direct endpoint below.
    if (result) return Array.isArray(result.achievements) ? result.achievements : [];
  }
  return getGameAchievementsFromWebAPI(cfg);
}

// Lists cached before v2 held the store's DLC only.
const DLC_CACHE_VERSION = 2;
const DLC_CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000;
// Longer than the main process's own bounds (login, product info), so a stuck one cannot hang a repair.
const PRODUCT_DLC_TIMEOUT_MS = 20000;

// The DLC ids on the store page; null when the store gave no answer, which is not "no DLC".
async function getStoreDlcIds(id) {
  if (storeCircuit.unavailable()) return null;
  try {
    const base = await request.getJson(`https://store.steampowered.com/api/appdetails?appids=${id}&l=english`, { timeout: 20000 });
    storeCircuit.recordSuccess();
    // A throttled call answers a literal null; `success: false` is a real "no page for this appid".
    if (typeof base?.[id]?.success !== 'boolean') return null;
    return steamDlc.cleanDlcIds(id, base[id].data?.dlc);
  } catch (err) {
    debug.log(`[${id}] DLC list fetch failed => ${err}`);
    if (storeCircuit.recordFailure(err)) debug.log('[steam] the store is unreachable; not asked again this cooldown');
    return null;
  }
}

// Null when product info is out of reach or did not answer (see getSteamDlc in electron/init.js).
const askProductDlc = (query) =>
  withDeadline(ipcInvoke('get-steam-dlc', query), PRODUCT_DLC_TIMEOUT_MS, 'product info timed out').catch(() => null);

async function getStoreDlcNames(ids) {
  const names = new Map();
  for (let i = 0; i < ids.length && !storeCircuit.unavailable(); i += 50) {
    const chunk = ids.slice(i, i + 50);
    try {
      const detail = await request.getJson(
        `https://store.steampowered.com/api/appdetails?appids=${chunk.join(',')}&filters=basic&l=english`,
        { timeout: 20000 }
      );
      for (const did of chunk) {
        const entry = detail && detail[did];
        if (entry && entry.success && entry.data && entry.data.name) names.set(did, String(entry.data.name).trim());
      }
    } catch (err) {
      /* this chunk's names stay blank -> the caller uses a generic label */
      if (storeCircuit.recordFailure(err)) break;
    }
  }
  return names;
}

/*
  Every DLC of a game, for configs.app.ini: product info and the store page together. An entry the
  store does not show carries `unlisted: true`. Cached only when both answered.
*/
module.exports.getDLCList = async (appID) => {
  const id = parseInt(appID, 10);
  if (!Number.isInteger(id) || id <= 0) return [];

  const cacheFile = path.join(cacheRoot, 'steam_cache/dlc', `${id}.json`);
  try {
    if (fs.existsSync(cacheFile) && cacheFreshness.youngerThan(Date.now() - fs.statSync(cacheFile).mtimeMs, DLC_CACHE_TTL_MS)) {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (cached.version === DLC_CACHE_VERSION && Array.isArray(cached.dlcs)) return cached.dlcs;
    }
  } catch {
    /* corrupt cache - refetch */
  }

  const [storeIds, productIds] = await Promise.all([getStoreDlcIds(id), askProductDlc({ appid: id })]);
  const onStore = new Set(storeIds || []);
  const ids = [...new Set([...(productIds || []), ...onStore])];
  // Product info names a whole batch, hidden DLC included; the store refuses more than one id a call.
  const names = (productIds && ids.length > 0 && (await askProductDlc({ names: ids }))) || {};
  const storeNames = await getStoreDlcNames(ids.filter((did) => !names[did] && onStore.has(did)));
  const dlcs = ids.map((did) => ({
    appid: did,
    name: names[did] || storeNames.get(did) || `DLC ${did}`,
    ...(onStore.has(did) ? {} : { unlisted: true }),
  }));
  const count = (list) => (list ? list.length : 'no answer');
  debug.log(`[${id}] resolved ${dlcs.length} DLC(s) (Steam product info: ${count(productIds)}, store: ${count(storeIds)})`);

  if (storeIds && productIds) {
    try {
      fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
      fs.writeFileSync(cacheFile, JSON.stringify({ version: DLC_CACHE_VERSION, time: Date.now(), dlcs }, null, 2));
    } catch {
      /* cache write failure is non-fatal */
    }
  }
  return dlcs;
};

// Load the app-list map, nothing else. Kept apart from findInAppList so a caller that only wants
// the map warmed never pays for that function's per-appid fallbacks. Valve retired
// ISteamApps/GetAppList, so the only source left is a copy downloaded before then, whatever its age;
// searchAppsByName() is the keyless way to resolve anything newer.
async function ensureAppListLoaded() {
  if (appidListMap.size > 0) return;
  const filepath = path.join(cacheRoot, 'steam_cache/schema', 'appList.json');
  let list;
  try {
    list = JSON.parse(fs.readFileSync(filepath, 'utf-8'));
  } catch {
    return; // no copy, or a corrupt one: every caller has its own fallback
  }
  if (Array.isArray(list) && list.length > 0) appidListMap = new Map(list.map((a) => [a.appid, a]));
}

async function findInAppList(appID) {
  if (!appID || !(Number.isInteger(appID) && appID > 0)) throw 'ERR_INVALID_APPID';

  await ensureAppListLoaded();

  const app = appidListMap.get(appID);
  if (app) return app.name;
  // Steam retired GetAppList, so the map above is usually empty; the Steam client's own local
  // catalogue answers the same "what's this appid called" question from disk instead of the network.
  const localName = await localSteamCatalogueName(appID);
  if (localName) return localName;
  // Every caller already treats a non-string as "not found" and keeps its own fallback name.
  const name = await ipcInvoke('get-steam-data', { appid: appID, type: 'name' });
  return name;
}

// Steam's local appinfo cache. The registry lookup behind it is resolved once per session, and a
// machine with no Steam install simply has no answer here - every caller keeps its own fallback.
let steamCataloguePath = null;
async function localSteamCatalogueName(appID) {
  try {
    if (steamCataloguePath === null) steamCataloguePath = (await getSteamPath().catch(() => '')) || '';
    if (!steamCataloguePath) return '';
    return require('./steamAppInfo.js').nameOf(steamCataloguePath, appID) || '';
  } catch {
    return '';
  }
}

// Resolve an AppID back to its canonical store name (app-list cache first, then the store data
// IPC). Returns '' when neither path is reachable; callers keep their own fallback name.
module.exports.getAppNameByAppid = async (appid) => {
  try {
    const name = await findInAppList(Number(appid));
    return name && String(name).trim() ? String(name).trim() : '';
  } catch {
    return '';
  }
};

// Since GetAppList was retired, this search is the only way a title resolves to an AppID; its memo
// is written to disk so a launch doesn't re-search every unconfigured install over the network.
// Only a completed request is stored, empty results included; a failed request throws uncached, so
// an outage is never remembered as an answer.
const APP_SEARCH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
let _appSearchDisk = null;

function appSearchCacheFile() {
  return cacheRoot ? path.join(cacheRoot, 'steam_cache', 'appsearch.json') : '';
}

function loadAppSearchCache() {
  if (_appSearchDisk) return _appSearchDisk;
  _appSearchDisk = new Map();
  try {
    const file = appSearchCacheFile();
    if (file && fs.existsSync(file)) {
      for (const [key, entry] of Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')) || {})) {
        if (entry && Array.isArray(entry.apps) && cacheFreshness.youngerThan(Date.now() - Number(entry.at), APP_SEARCH_TTL_MS)) _appSearchDisk.set(key, entry);
      }
    }
  } catch {
    /* A corrupt cache is equivalent to an empty cache. */
  }
  return _appSearchDisk;
}

function rememberAppSearch(key, apps) {
  const cache = loadAppSearchCache();
  cache.set(key, { at: Date.now(), apps });
  try {
    const file = appSearchCacheFile();
    if (!file) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(Object.fromEntries(cache)));
  } catch {
    /* The in-memory copy remains usable. */
  }
}

// Manual refresh means "look again properly", so the remembered searches must not survive it.
module.exports.forgetAppSearches = () => {
  appSearchCache.clear();
  _appSearchDisk = new Map();
  try {
    const file = appSearchCacheFile();
    if (file && fs.existsSync(file)) fs.rmSync(file, { force: true });
  } catch {
    /* Best effort. */
  }
};

async function searchAppsByName(name) {
  const term = String(name || '').trim();
  if (!term) return [];
  const key = term.toLowerCase();
  if (appSearchCache.has(key)) return appSearchCache.get(key);
  const stored = loadAppSearchCache().get(key);
  if (stored) {
    appSearchCache.set(key, Promise.resolve(stored.apps));
    return stored.apps;
  }
  // One 20s search per unmapped title, run in a row: offline that is the whole batch's cost.
  if (searchCircuit.unavailable()) return [];

  const pending = (async () => {
    const url = `https://steamcommunity.com/actions/SearchApps/${encodeURIComponent(term)}`;
    const data = await request.getJson(url, { timeout: 20000 });
    if (!Array.isArray(data)) return [];
    return data
      .map((app) => ({
        appid: /^[0-9]+$/.test(String(app.appid || '')) ? Number(app.appid) : app.appid,
        name: app.name,
        icon: app.icon,
        logo: app.logo,
      }))
      .filter((app) => app.appid && app.name);
  })();

  appSearchCache.set(key, pending);
  try {
    const apps = await pending;
    rememberAppSearch(key, apps);
    searchCircuit.recordSuccess();
    return apps;
  } catch (err) {
    if (debug) debug.log(`Steam app search failed for "${term}" (${err.code || err})`);
    if (searchCircuit.recordFailure(err) && debug) debug.log('[steam] the app search is unreachable; not asked again this cooldown');
    appSearchCache.delete(key);
    return [];
  }
}

async function loadAppListBestEffort() {
  try {
    // Only the map is wanted here. This used to go through findInAppList(753), whose miss path ran
    // the Steam catalogue read and a get-steam-data round trip for an appid nobody asked about -
    // and since GetAppList was retired the map is always empty, so that miss happened every time.
    await ensureAppListLoaded();
  } catch {
    /* list unavailable - callers can fall back to direct Steam search */
  }
}

// The raw candidate list behind findAppidByName, for callers needing a stricter rule than "best
// confident match" - the Uplay product mapping refuses anything but a single exact title.
module.exports.searchAppsByName = (name) => searchAppsByName(name);

module.exports.findAppidByName = async (name) => {
  if (!name) return null;
  const rockstar = ROCKSTAR_STEAM_APPIDS.get(normalizeNameKey(name));
  if (rockstar) return rockstar;
  await loadAppListBestEffort();

  if (appidListMap.size > 0) {
    const hit = fuzzyAppid.bestConfidentAppid(name, appidListMap.values());
    if (hit) return hit;
  }

  // GetAppList is not guaranteed to be reachable anymore and stale cached copies miss brand-new
  // releases. Fall back to Steam's lightweight app search, then apply the same confident matcher.
  const apps = await searchAppsByName(name);
  return fuzzyAppid.bestConfidentAppid(name, apps);
};

function stripIniValue(value) {
  return String(value == null ? '' : value)
    .replace(/\s+#.*$/, '')
    .trim()
    .replace(/^"|"$/g, '');
}

function localizedTenokeValue(local, key, lang) {
  let item = local && local[key];
  if (!item && local) item = key.split('.').reduce((value, part) => value && value[part], local);
  if (!item || typeof item !== 'object') return '';
  const language = String(lang || 'english').toLowerCase();
  return stripIniValue(item[language] || item.english || Object.values(item).find((v) => v != null) || '');
}

// Locating a local schema means walking an entire game install (depth 6, synchronous) - 0.3-2.1s on
// a large install, blocking the renderer's event loop. Two guards keep that off the per-scan path:
// probe the handful of places emulators actually drop these files, and memoize the outcome.
//
// The memo is written to disk and read back on the next launch, since "no schema here" never expires
// on its own. A hit is revalidated by a single stat; a miss expires on the TTL, and every schema
// write calls forgetLocalSchemaLocations() so a file just created is never hidden behind one.
const LOCATE_MISS_TTL_MS = 24 * 60 * 60 * 1000;
// A walk cut short by the budget below proved nothing, so it keeps the old short-lived memo.
const LOCATE_PARTIAL_TTL_MS = 10 * 60 * 1000;
const SCHEMA_WALK_MAX_DEPTH = 6;
// A depth-6 walk of a large install visits tens of thousands of entries. The probe above already
// covers the places an emulator actually writes to, so cap the long shot rather than let one
// oversized install hold the scan.
const SCHEMA_WALK_MAX_DIRS = 4000;
const _locateCache = new Map();
let _locateCacheLoaded = false;
let _locateFlushPending = false;

function locateCacheFile() {
  return cacheRoot ? path.join(cacheRoot, 'steam_cache', 'schemaLocations.json') : '';
}

function loadLocateCache() {
  if (_locateCacheLoaded) return;
  _locateCacheLoaded = true;
  try {
    const file = locateCacheFile();
    if (!file || !fs.existsSync(file)) return;
    for (const [key, entry] of Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')) || {})) {
      if (entry && Number.isFinite(Number(entry.at))) _locateCache.set(key, { path: entry.path || null, at: Number(entry.at), partial: false });
    }
  } catch {
    /* A corrupt cache is equivalent to an empty cache. */
  }
}

// Coalesced: a cold scan fills this map a few hundred times in a burst, and the walks it saves are
// worth far more than writing the file each time. Losing the last entries to an abrupt exit only
// costs one more walk on the next launch.
function scheduleLocateFlush() {
  if (_locateFlushPending) return;
  _locateFlushPending = true;
  setTimeout(() => {
    _locateFlushPending = false;
    try {
      const file = locateCacheFile();
      if (!file) return;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const durable = [..._locateCache].filter(([, entry]) => entry && !entry.partial).map(([key, entry]) => [key, { path: entry.path, at: entry.at }]);
      fs.writeFileSync(file, JSON.stringify(Object.fromEntries(durable)));
    } catch {
      /* The in-memory copy remains usable. */
    }
  }, 1000);
}

// The directories an emulator actually drops a schema in, nearest first.
function schemaCandidateDirs(dir) {
  const dirs = [dir, path.join(dir, 'steam_settings'), path.join(dir, 'SteamData')];
  let top;
  try {
    top = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return dirs;
  }
  for (const entry of top) {
    // Unity keeps the emulator dll - and whatever it dumped beside it - under <Game>_Data/Plugins.
    if (!entry.isDirectory() || !/_Data$/i.test(entry.name)) continue;
    const plugins = path.join(dir, entry.name, 'Plugins');
    dirs.push(plugins);
    for (const arch of ['x86_64', 'x86', 'x64']) {
      dirs.push(path.join(plugins, arch));
      dirs.push(path.join(plugins, arch, 'steam_settings'));
    }
  }
  return dirs;
}

// `candidates` lets a caller probing several filenames list the install root once instead of per file.
function probeFileByName(dir, filename, candidates) {
  if (!dir) return null;
  for (const candidate of candidates || schemaCandidateDirs(dir)) {
    const full = path.join(candidate, filename);
    try {
      if (fs.statSync(full).isFile()) return full;
    } catch {
      /* Not in this spot - try the next one. */
    }
  }
  return null;
}

// Drop remembered locations (misses included) so a schema the app just wrote, or a manual refresh,
// is picked up at once instead of waiting out LOCATE_MISS_TTL_MS.
module.exports.forgetLocalSchemaLocations = (dir) => {
  loadLocateCache();
  if (dir == null) {
    _locateCache.clear();
    scheduleLocateFlush();
    return;
  }
  const prefix = `${dir}\u0000`;
  for (const key of _locateCache.keys()) if (key.startsWith(prefix)) _locateCache.delete(key);
  scheduleLocateFlush();
};

// `probed` is the caller's own probeFileByName result, so the probe is not repeated here; pass
// `undefined` when the caller has not probed at all.
function findFileByName(dir, filename, probed) {
  if (!dir || !fs.existsSync(dir)) return null;
  loadLocateCache();
  const key = `${dir}\u0000${filename}`;
  const memo = _locateCache.get(key);
  if (memo) {
    // A remembered hit is revalidated with a single stat; a remembered miss expires, so a file that
    // appears later is still found - just not at the price of a walk on every scan in between.
    if (memo.path) {
      if (fs.existsSync(memo.path)) return memo.path;
    } else if (Date.now() - memo.at < (memo.partial ? LOCATE_PARTIAL_TTL_MS : LOCATE_MISS_TTL_MS)) {
      return null;
    }
    _locateCache.delete(key);
  }
  const wanted = filename.toLowerCase();
  let budget = SCHEMA_WALK_MAX_DIRS;
  const walk = (current, depth) => {
    if (depth > SCHEMA_WALK_MAX_DEPTH || budget-- <= 0) return null;
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return null;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isFile() && entry.name.toLowerCase() === wanted) return full;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const hit = walk(path.join(current, entry.name), depth + 1);
      if (hit) return hit;
    }
    return null;
  };

  const found = (probed === undefined ? probeFileByName(dir, filename) : probed) || walk(dir, 0);
  // A walk that ran out of budget did not prove anything: the file may still be deeper in. Remember
  // it only long enough to keep this scan cheap, and never persist it as a definitive answer.
  const partial = !found && budget <= 0;
  _locateCache.set(key, { path: found, at: Date.now(), partial });
  if (!partial) scheduleLocateFlush();
  return found;
}

module.exports._internal = Object.assign({}, module.exports._internal, { findFileByName });

function getTenokeSchemaFromFile(file, appid, lang = 'english') {
  let local;
  try {
    local = ini.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return [];
  }
  const tenokeAppid = stripIniValue(local.TENOKE && local.TENOKE.id).match(/^[0-9]+/)?.[0];
  if (appid != null && tenokeAppid && String(tenokeAppid) !== String(appid)) return [];

  const prefix = 'ACHIEVEMENTS.';
  const nestedAchievements = local.ACHIEVEMENTS && typeof local.ACHIEVEMENTS === 'object' ? local.ACHIEVEMENTS : null;
  const names = nestedAchievements
    ? Object.keys(nestedAchievements).filter((name) => nestedAchievements[name] && typeof nestedAchievements[name] === 'object')
    : Object.keys(local)
        .filter((key) => key.startsWith(prefix) && !key.slice(prefix.length).includes('.'))
        .map((key) => key.slice(prefix.length));

  return names.map((name) => {
    const base = `${prefix}${name}`;
    const entry = (nestedAchievements && nestedAchievements[name]) || local[base] || {};
    const icon = stripIniValue(entry.icon);
    const icongray = stripIniValue(entry.icon_gray || entry.icongray);
    const hidden = stripIniValue(entry.hidden) === '1' ? 1 : 0;
    const maxProgress = Number(stripIniValue(entry.progress_max || entry.max_progress || '0'));
    const achievement = {
      name,
      default_value: 0,
      displayName: localizedTenokeValue(local, `${base}.name`, lang) || name,
      hidden,
      description: localizedTenokeValue(local, `${base}.desc`, lang) || '',
      icon: icon && tenokeAppid ? `https://steamcdn-a.akamaihd.net/steamcommunity/public/images/apps/${tenokeAppid}/${icon}` : '',
      icongray: icongray && tenokeAppid ? `https://steamcdn-a.akamaihd.net/steamcommunity/public/images/apps/${tenokeAppid}/${icongray}` : '',
    };
    if (Number.isFinite(maxProgress) && maxProgress > 0) achievement.max_progress = maxProgress;
    return achievement;
  });
}

// A Goldberg/GBE-Fork achievements.json field can be a plain string or a localized object
// ({english, french, …}); resolve to the requested language, then English, then any value.
function pickLocalized(value, lang) {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') return value[lang] || value.english || Object.values(value).find((v) => typeof v === 'string') || '';
  return String(value);
}

// Read a Goldberg / GBE-Fork steam_settings/achievements.json (the emulator's own SCHEMA) into AW's
// schema shape - the offline schema a cracked game already ships, so brand-new titles not yet on
// SteamHunters still show real names/descriptions/icons instead of an empty list.
function getGoldbergSchemaFromFile(file, appid, lang = 'english') {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const cdn = (icon) => {
    const base = icon ? path.basename(String(icon).split('?')[0]) : '';
    return base && appid ? `https://steamcdn-a.akamaihd.net/steamcommunity/public/images/apps/${appid}/${base}` : '';
  };
  return parsed
    .filter((entry) => entry && entry.name != null)
    .map((entry) => {
      const achievement = {
        name: String(entry.name),
        default_value: 0,
        displayName: pickLocalized(entry.displayName, lang) || String(entry.name),
        hidden: String(entry.hidden) === '1' || entry.hidden === 1 ? 1 : 0,
        description: pickLocalized(entry.description, lang) || '',
        icon: cdn(entry.icon),
        icongray: cdn(entry.icongray || entry.icon_gray),
      };
      // GBE writes max_val; operand1 is the stat's name, never the max.
      const maxProgress = Number(entry?.progress?.max_val || entry?.progress?.max_progress || 0);
      if (Number.isFinite(maxProgress) && maxProgress > 0) achievement.max_progress = maxProgress;
      return achievement;
    });
}

/*
  Bully: Scholarship Edition has no Steam achievements; xowny's Achievements mod (Nexus 346) keeps its
  whole list in Runtime/state.ini, one [itemN] section per achievement, and its icons in
  Graphics/Achievements/<icon>.png. Read line by line: a description may hold ';' or '#'.
*/
const BULLY_MOD_DIR = ['_derpy_script_loader', 'scripts', 'AchievementsMod'];
const MAX_MOD_STATE_BYTES = 2 * 1024 * 1024;

function getBullyModSchema(gameDir) {
  if (!gameDir) return [];
  const modDir = path.join(gameDir, ...BULLY_MOD_DIR);
  let text;
  try {
    const file = path.join(modDir, 'Runtime', 'state.ini');
    if (fs.statSync(file).size > MAX_MOD_STATE_BYTES) return [];
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return [];
  }
  const items = [];
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const section = /^\[(\w+)\]\s*$/.exec(line);
    if (section) {
      current = /^item\d+$/.test(section[1]) ? {} : null;
      if (current) items.push(current);
      continue;
    }
    const eq = line.indexOf('=');
    if (current && eq > 0) current[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  const iconFile = (name) => {
    // A name only, never a path: the file must stay in the icon folder.
    if (!name || name.length > 120 || /[\\/:*?"<>|]/.test(name)) return '';
    const file = path.join(modDir, 'Graphics', 'Achievements', `${name}.png`);
    return fs.existsSync(file) ? file.replace(/\\/g, '/') : '';
  };
  return items
    .filter((item) => item.id)
    .map((item) => {
      const icon = iconFile(item.icon);
      return {
        name: item.id,
        default_value: 0,
        displayName: item.title || item.id,
        hidden: item.hidden === '1' || item.secret === '1' ? 1 : 0,
        description: item.description || '',
        icon,
        icongray: icon,
      };
    });
}

module.exports.getLocalAchievementSchema = (gameDir, appid, lang = 'english') => {
  // The Bully mod's list comes first: a steam_settings schema beside it was made from it (AW's own
  // repair writes one), and only the mod's copy points at icons that exist.
  const bullyMod = getBullyModSchema(gameDir);
  if (bullyMod.length > 0) return bullyMod;
  // Probe the known emulator locations for BOTH layouts before walking anything: tenoke.ini is rare,
  // and looking for it first without probing would force a full walk of every non-TENOKE install.
  const candidates = gameDir ? schemaCandidateDirs(gameDir) : [];
  const probedTenoke = probeFileByName(gameDir, TENOKE_SCHEMA_FILE, candidates);
  if (probedTenoke) {
    const schema = getTenokeSchemaFromFile(probedTenoke, appid, lang);
    if (schema.length > 0) return schema;
  }
  const probedGoldberg = probeFileByName(gameDir, 'achievements.json', candidates);
  if (probedGoldberg) {
    const schema = getGoldbergSchemaFromFile(probedGoldberg, appid, lang);
    if (schema.length > 0) return schema;
  }

  // Unusual layout: fall back to the walk, whose result - hit or miss - is memoized. The probes
  // above are handed down so neither is repeated.
  const tenoke = findFileByName(gameDir, TENOKE_SCHEMA_FILE, probedTenoke);
  if (tenoke) {
    const schema = getTenokeSchemaFromFile(tenoke, appid, lang);
    if (schema.length > 0) return schema;
  }
  // Fall back to the emulator's own schema dump (Goldberg / GBE Fork) - present on cracked installs.
  const goldberg = findFileByName(gameDir, 'achievements.json', probedGoldberg);
  if (goldberg) {
    const schema = getGoldbergSchemaFromFile(goldberg, appid, lang);
    if (schema.length > 0) return schema;
  }
  return [];
};

// Ranked AppID candidates for a name, best first: [{ appid, name, score, tier }]. Includes fuzzy
// (typo-tolerant) matches - meant for a confirm/pick dialog, not silent auto-application.
module.exports.findAppidCandidatesByName = async (name, limit = 6) => {
  if (!name) return [];
  await loadAppListBestEffort();

  const apps = appidListMap.size > 0 ? Array.from(appidListMap.values()) : [];
  for (const app of await searchAppsByName(name)) {
    if (!apps.some((candidate) => String(candidate.appid) === String(app.appid))) apps.push(app);
  }
  if (apps.length === 0) return [];
  return fuzzyAppid.rankAppidCandidates(name, apps, { limit });
};

// Whether a HEAD answers 200 with a content type; null when nothing answered (offline, timed out).
// Injectable so the CDN walk can be unit-tested.
async function probeUrl(url) {
  try {
    const res = await request(url, { method: 'HEAD' });
    return res.code === 200 && !!res.headers['content-type'];
  } catch {
    return null;
  }
}

// The first of `urls` that works, remembered for the session. "None" is only remembered when a server
// said so: asked before the network is up, the picture would stay missing until the next start.
async function firstWorkingUrl(key, urls, probe) {
  if (workingLinkCache.has(key)) return workingLinkCache.get(key);
  let answered = false;
  for (const url of urls) {
    const works = await probe(url);
    if (works) {
      workingLinkCache.set(key, url);
      return url;
    }
    if (works === false) answered = true;
  }
  if (answered) workingLinkCache.set(key, null);
  return null;
}

function findWorkingLink(appid, basename, probe = probeUrl) {
  return firstWorkingUrl(`${appid}:${basename}`, flatArtUrls(appid, basename), probe);
}

// Steam's library artwork moved to hashed store_item_assets directories, so product info hands out
// a token carrying one ("<hash>/library_capsule.jpg"); keeping that directory is not optional, since
// a newer appid has no flat /steam/apps/<id>/library_600x900.jpg to fall back on.
function findWorkingAssetPath(appid, relativePath, probe = probeUrl) {
  return firstWorkingUrl(`${appid}:/${relativePath}`, steamAssets.buildSteamAssetUrls(appid, [relativePath]), probe);
}

// `showHidden` is accepted for call-site compatibility but no longer gates hidden-description
// backfill: the detail view reveals hidden descriptions on click regardless of the setting, so the
// real text must always be fetched.
async function GetMissingData(data, showHidden, lang, steamSettings, { forceRecheck = false, disableAutoRefresh = false } = {}) {
  let updated = false;
  try {
    let updatedImgs;
    if (Object.values(data.img).some((im) => !im)) {
      updated = true;
      // Local-first: a GBE/Goldberg install often ships the store's own library-asset metadata in
      // app_product_info.json. Resolve cover/header from that dump first - it still works for
      // delisted games whose store page is gone.
      if (steamSettings) {
        try {
          for (const [purpose, key] of [
            ['portrait', 'portrait'],
            ['header', 'header'],
          ]) {
            if (data.img[key]) continue;
            const local = steamAssets.resolveSteamProductAssetUrls({ appid: data.appid, configPath: steamSettings, purpose, language: lang });
            if (local.ok) data.img[key] = local.urls[0];
          }
        } catch (err) {
          debug.log(`[${data.appid}] local product-info asset lookup failed: ${err.message || err}`);
        }
      }
      if (Object.values(data.img).some((im) => !im)) {
        // Optional enrichment: an unreachable channel leaves every field on the value it already had.
        updatedImgs = (await ipcInvoke('get-steam-data', { appid: data.appid, type: 'common' })) || {};
        data.img.header = data.img.header || updatedImgs.header || 'header';
        data.img.background = data.img.background || updatedImgs.background || 'page_bg_generated_v6b';
        data.img.portrait = data.img.portrait || updatedImgs.portrait || null;
        data.img.icon = data.img.icon || updatedImgs.icon;
      }

      // Still no portrait: run the same SteamDB -> SteamGridDB chain the first fetch uses, stamped on
      // the same three-day cadence so a game with genuinely no cover costs one lookup, not one per scan.
      const PORTRAIT_RECHECK_MS = 3 * 24 * 60 * 60 * 1000;
      const portraitTriedRecently = !forceRecheck && (disableAutoRefresh || (data.portraitCheckedAt && cacheFreshness.youngerThan(Date.now() - data.portraitCheckedAt, PORTRAIT_RECHECK_MS)));
      if (!data.img.portrait && data.name && !portraitTriedRecently) {
        data.img.portrait = await resolvePortrait({ appid: data.appid, name: data.name, portrait: null });
        data.portraitCheckedAt = Date.now(); // remember the attempt even when nothing was found
        if (data.img.portrait) debug.log(`[${data.appid}] recovered a library cover for "${data.name}"`);
      }
    }
  } catch (e) {
    debug.log(e);
  }
  return updated;
}

const isBlank = (text) => !text || String(text).trim() === '';

// Blank descriptions are looked up every 3 days; key-based schemas already include hidden text.
function wantsDescriptions(data, { forceRecheck = false, disableAutoRefresh = false } = {}) {
  const triedRecently = !forceRecheck && (disableAutoRefresh || (data.descBackfilledAt && cacheFreshness.youngerThan(Date.now() - data.descBackfilledAt, DESC_RECHECK_MS)));
  return !triedRecently && Array.isArray(data.achievement?.list) && data.achievement.list.some((ac) => isBlank(ac.description));
}

// Answers false when no source could be reached: that is no verdict, and the next scan asks again.
async function fillBlankDescriptions(data, lang) {
  try {
    const updatedDesc = await ipcInvoke('get-steam-data', { appid: data.appid, type: 'steamhunters', lang });
    let answered = Boolean(updatedDesc) && updatedDesc.networkError !== true;
    // For obscure titles the supplemental lookup can return nothing, leaving `achievements`
    // undefined. Guard against it so a missing response never throws and drops the game.
    const supplemental = updatedDesc && Array.isArray(updatedDesc.achievements) ? updatedDesc.achievements : [];
    if (supplemental.length) {
      // The scraper falls back to a single space for achievements it doesn't know; drop those here
      // or a truthy-but-blank value would survive the UI fallback and block future retries.
      const map = new Map(
        supplemental.filter((item) => item.description && String(item.description).trim() !== '').map((item) => [item.name, item.description])
      );
      for (let ach of data.achievement.list) {
        // Treat a whitespace-only description (e.g. the scraper's single-space fallback baked into an
        // older cache) as blank too - otherwise `!ach.description` is false for " " and the real text
        // never replaces it, leaving the achievement stuck on the UI's "..." fallback forever.
        if ((!ach.description || String(ach.description).trim() === '') && (map.has(ach.displayName) || map.has(ach.name))) {
          ach.description = map.get(ach.displayName) || map.get(ach.name);
        }
      }
    }
    // Exophase fallback for whatever SteamHunters still left blank; unlike SteamHunters it also
    // serves the schema's own language. Matching is by displayName only, never by list position,
    // so a miss can't attach another achievement's description.
    const stillBlank = data.achievement.list.some((ac) => !ac.description || String(ac.description).trim() === '');
    if (stillBlank && data.name) {
      try {
        const exophase = require('./exophase.js');
        const langKey = lang && exophase.EXOPHASE_LANG_MAP[lang] ? lang : 'english';
        const res = await exophase.fetchExophaseAchievementsMultiLang({
          platform: 'steam',
          title: data.name,
          langKeys: [langKey],
        });
        answered = true;
        const norm = (s) => String(s || '').trim().toLowerCase();
        const byTitle = new Map();
        // A page found by title alone can be a namesake; its descriptions would land on shared titles.
        const items = exophase.exophasePageAgrees(data.achievement.list, res.items) ? res.items : [];
        if (items.length === 0 && res.items.length > 0) debug.log(`[${data.appid}] exophase description fallback: the page found is another game's`);
        for (const item of items) {
          const desc = item.descriptions[langKey] || item.descriptions.english;
          if (!desc || String(desc).trim() === '') continue;
          for (const title of [item.titles[langKey], item.titles.english]) {
            if (title) byTitle.set(norm(title), desc);
          }
        }
        for (const ach of data.achievement.list) {
          if (ach.description && String(ach.description).trim() !== '') continue;
          const desc = byTitle.get(norm(ach.displayName));
          if (desc) ach.description = desc;
        }
      } catch (err) {
        debug.log(`[${data.appid}] exophase description fallback failed: ${err.code || err.message || err}`);
      }
    }
    if (!answered) return false;
    data.descBackfilledAt = Date.now(); // remember the attempt (even when nothing improved) and persist it
    return true;
  } catch (e) {
    debug.log(e);
    return false;
  }
}

/*
  One game with a blank description waits for Exophase, twenty seconds when it is busy, and held the
  whole scan. Its texts are looked up beside the scan, a few games at a time, and saved for the next one.
*/
const DESCRIPTION_LANES = 3;
const descriptionLanes = Array(DESCRIPTION_LANES).fill(Promise.resolve());
let nextDescriptionLane = 0;

function fillDescriptionsInBackground(data, lang, filePath) {
  const key = `descriptions\0${filePath}`;
  if (emptyRechecksInFlight.has(key)) return;
  const copy = structuredClone(data);
  const lane = nextDescriptionLane++ % DESCRIPTION_LANES;
  const job = descriptionLanes[lane]
    .then(() => fillBlankDescriptions(copy, lang))
    .then((asked) => {
      if (!asked) return;
      // Read again: the scan may have rewritten the record meanwhile.
      const record = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const found = new Map(copy.achievement.list.map((ach) => [ach.name, ach.description]));
      for (const ach of record.achievement.list) if (isBlank(ach.description) && !isBlank(found.get(ach.name))) ach.description = found.get(ach.name);
      record.descBackfilledAt = copy.descBackfilledAt;
      writeFileAtomicSync(filePath, JSON.stringify(record, null, 2));
    })
    .catch((err) => debug.log(`[${data.appid}] the descriptions found could not be saved: ${err.code || err}`))
    .finally(() => emptyRechecksInFlight.delete(key));
  descriptionLanes[lane] = job;
  emptyRechecksInFlight.set(key, job);
}

// A schema `icon`/`icongray` URL, checked and swapped for a mirror that actually answers - new
// appids routinely have the schema URL 404 for days before the CDN catches up.
async function resolveWorkingIconUrl(appID, url, { probe = probeUrl } = {}) {
  if (!url || typeof url !== 'string') return url;
  const basenameOf = (value) => value.split('/').pop().split('?')[0].replace(/\.[^.]+$/, '');
  // Schemas do not always store a URL: `img.header` is often bare "header.jpg", `img.portrait` a
  // hashed path, `img.icon` a naked hash. These tokens must route through the CDN walk too, or a
  // relative-path download fails and reads back as "no artwork" when the CDN has it live.
  if (!url.startsWith('http')) {
    if (path.isAbsolute(url) || fs.existsSync(url)) return url;
    const relative = url.split('?')[0];
    if (relative.includes('/')) {
      const hashed = await findWorkingAssetPath(appID, relative, probe);
      if (hashed) return hashed;
    }
  } else if (await probe(url)) {
    return url;
  }
  // The store's own background path misses the older appids, whose picture is the flat file on the CDN.
  const basename = /\/storepagebackground\/app\/\d+/.test(url) ? 'page_bg_generated_v6b' : basenameOf(url);
  const working = (await findWorkingLink(appID, basename, probe)) || (await findStorePageBackground(appID, basename, probe));
  return working || url;
}

/*
  An appid onboarded since Steam's hashed-asset migration has no flat page_bg_generated file on any
  CDN, so the walk above found nothing and a quarter of a real library opened on a blank page. The
  store's own background endpoint answers for every appid from the id alone.
*/
async function findStorePageBackground(appid, basename, probe) {
  if (!/^page_bg_generated/i.test(basename) || !/^[0-9]+$/.test(String(appid))) return null;
  const url = `https://store.akamai.steamstatic.com/images/storepagebackground/app/${appid}`;
  return (await probe(url)) ? url : null;
}
module.exports.resolveWorkingIconUrl = resolveWorkingIconUrl;

module.exports.iconCacheFilename = iconCacheFilename;

module.exports.fetchIcon = async (url, appID) => {
  // Some games have no icon/background/portrait URL (null in the schema). Bail out instead of letting
  // `url.startsWith`/`path.parse(null)` throw - that surfaced as a noisy "Error occurred in handler
  // for 'fetch-icon': Cannot read property 'startsWith' of null" on every scan with such a game.
  if (!url || typeof url !== 'string') return null;
  // Local file paths (e.g. Uplay schemas' absolute Windows paths): new URL('C:/...') parses without
  // throwing (protocol: 'c:'), so the network branch below would stall forever on a bogus HTTP HEAD.
  if (!url.startsWith('http') && fs.existsSync(url)) return url;
  // A file URL (the console emulators hand their artwork over as one) is a local file too. Sent on
  // to the network branch, it never resolved, and the game page painted no background at all.
  if (/^file:/i.test(url)) {
    try {
      const local = require('url').fileURLToPath(url);
      return fs.existsSync(local) ? local : null;
    } catch {
      return null;
    }
  }
  const inFlightKey = `${appID}:${url}`;
  if (iconFetchInFlight.has(inFlightKey)) return iconFetchInFlight.get(inFlightKey);
  const pending = (async () => {
  let validUrl;
  let filePath;
  try {
    const cache = iconCacheDir(userDataDir(), appID);
    let filename = iconCacheFilename(url, appID);
    filePath = path.join(cache, filename);
    if (await usableCachedImageAsync(filePath)) return filePath;
    let exts = ['.jpg', '.png'];
    if (!url.endsWith('.jpg') && !url.endsWith('.png'))
      for (let ext of exts) {
        filePath = path.join(cache, filename + ext);
        if (await usableCachedImageAsync(filePath)) return filePath;
      }
    //legacy url are full urls, check if they are still valid
    validUrl = await resolveWorkingIconUrl(appID, url);

    filename = iconCacheFilename(validUrl, appID);

    filePath = path.join(cache, filename);

    if (await usableCachedImageAsync(filePath)) {
      return filePath;
    } else {
      if (await downloadPicture(request.download, validUrl, filePath)) return filePath;
      debug.log(`[${appID}] ${validUrl} did not download as a picture - not cached`);
      return validUrl;
    }
  } catch (err) {
    if (err.code === 'ESIZEMISMATCH') {
      try {
        const res = await fetch(validUrl, { signal: AbortSignal.timeout(ICON_FETCH_TIMEOUT_MS) });
        if (!res.ok) return validUrl;
        const buffer = Buffer.from(await res.arrayBuffer());
        if (!isImageBuffer(buffer)) return validUrl;
        fs.writeFileSync(filePath, buffer);
        return filePath;
      } catch (e) {
        return validUrl;
      }
    }
    return url;
  }
  })();
  iconFetchInFlight.set(inFlightKey, pending);
  try {
    return await pending;
  } finally {
    iconFetchInFlight.delete(inFlightKey);
  }
};

// Exposed for unit tests: the widened legit-Steam discovery is easier to describe directly than
// through a scanLegit run that depends on the machine's registry and Steam install.
module.exports._internal = Object.assign({}, module.exports._internal, { addLocallyKnownSteamApps });
