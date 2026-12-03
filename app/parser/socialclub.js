'use strict';

// Read Goldberg SocialClub saves under <GameName>/<profile-id>.
// The parser uses stable socialclub-* ids and maps known titles to Steam metadata.

const path = require('path');
const fs = require('fs');
const { lazyRequire } = require('../util/lazyRequire.js');
const { hostPaths } = require('../util/winHosts.js');
const glob = lazyRequire('fast-glob');
const {
  ROOT_NAME_RE,
  ACHIEVEMENT_FILE_GLOB,
  isProfileFolderName,
  isUnderSocialClubRoot,
  normalizeNameKey,
  socialClubAppId,
} = require('./socialclubNames.js');

const appPath = __dirname;
const steam = require(path.join(appPath, 'steam.js'));

let debug = { log() {}, warn() {}, error() {} };

module.exports.initDebug = ({ isDev, userDataPath }) => {
  debug = new (require('../util/logger'))({
    console: isDev || false,
    file: path.join(userDataPath, 'logs/parser.log'),
  });
};

// Files the Goldberg SocialClub Emulator writes into each profile folder: the settings blob and the
// game's Rockstar save files. Their presence identifies the folder before any achievement file exists.
const ROCKSTAR_PROFILE_MARKERS = new Set(['cfg.dat', 'local_save.txt', 'pc_settings.bin', 'settings.xml', 'profile.dat', 'players.dat']);
const STRICT_PROFILE_MARKERS = new Set(['pc_settings.bin']);
const ROCKSTAR_SAVE_FILE_RE = /^(SGTA|SRDR|CGTA|GTAV|RDR|GTASA|GTAVC|GTA3|PGTA)[0-9A-Za-z_]*$/i;

// Offline name → Steam appid for the Rockstar titles, keyed by normalizeNameKey(): the emulator's
// folder names and the Rockstar Games Launcher's registry keys ("GTAV Enhanced") both land here.
// The fuzzy Steam app-list lookup is the fallback for anything not listed here.
const ROCKSTAR_STEAM_APPIDS = new Map([
  ['gta v', 271590],
  ['gtav', 271590],
  ['grand theft auto v', 271590],
  ['gtav enhanced', 3240220],
  ['gta v enhanced', 3240220],
  ['grand theft auto v enhanced', 3240220],
  ['gtaiv', 12210],
  ['red dead redemption', 2668510],
  ['gta iv', 12210],
  ['gta 4', 12210],
  ['grand theft auto iv', 12210],
  ['gta iii', 12100],
  ['grand theft auto iii', 12100],
  ['gta san andreas', 12120],
  ['grand theft auto san andreas', 12120],
  ['gta vice city', 12110],
  ['grand theft auto vice city', 12110],
  ['gta vice city definitive edition', 1546990],
  ['grand theft auto vice city definitive edition', 1546990],
  ['gta san andreas definitive edition', 1546980],
  ['grand theft auto san andreas definitive edition', 1546980],
  ['gta iii definitive edition', 1547000],
  ['grand theft auto iii definitive edition', 1547000],
  ['grand theft auto the trilogy definitive edition', 1546970],
  ['red dead redemption 2', 1174180],
  ['rdr2', 1174180],
  ['max payne 3', 204100],
  ['la noire', 110800],
  // "L.A. Noire" once normalised: the dots become spaces.
  ['l a noire', 110800],
  ['bully', 12200],
  ['bully scholarship edition', 12200],
]);

// The emulator's save root on every host (see util/winHosts.js).
function defaultRoots() {
  return hostPaths('APPDATA', 'Goldberg SocialClub Emu Saves');
}

/*
  Razor1911's Rockstar releases (GTA IV Complete Edition, v1.2.0.59) fake the Social Club inside the
  game itself and keep its profile in %APPDATA%\.1911\<Game>\profile: saves and settings, and no
  record of any achievement (checked on a real one, 21/11/2026). Listed so the game is not missing
  and Game Health can say why nothing comes in. The numeric folders beside it are Razor1911's Steam
  releases, which steam.js reads.
*/
const RAZOR_SOURCE = 'Razor1911 (Rockstar)';

function razorRoots() {
  return hostPaths('APPDATA', '.1911');
}

function scanRazor(root) {
  const result = [];
  for (const ent of safeReaddir(root)) {
    if (!ent.isDirectory() || /^\d+$/.test(ent.name)) continue;
    const steamappid = ROCKSTAR_STEAM_APPIDS.get(normalizeNameKey(ent.name));
    const gameDir = path.join(root, ent.name);
    if (!steamappid || !folderHasRockstarProfileData(path.join(gameDir, 'profile'))) continue;
    result.push({
      appid: socialClubAppId(ent.name),
      name: ent.name,
      source: RAZOR_SOURCE,
      data: { type: 'socialclub', path: gameDir, gameName: ent.name, razor: true, steamappid },
    });
    debug.log(`[socialclub] ${ent.name}: Razor1911 Rockstar profile, which keeps no achievement record`);
  }
  return result;
}

// A Razor1911 profile stands in for its game only while no other entry reads it: once the emulator
// Game Health switched it to keeps a save, that entry is the game.
function dropRazorStandIns(games) {
  const others = new Set(games.filter((game) => !game?.data?.razor).map((game) => String(game.appid)));
  return games.filter((game) => !game?.data?.razor || !others.has(String(game.data.steamappid)));
}

function isSocialClubRootName(dir) {
  return ROOT_NAME_RE.test(path.basename(String(dir || '')));
}

function safeReaddir(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

function cleanGameName(name) {
  const value = String(name || '').trim();
  if (!value || value.startsWith('.')) return '';
  return value;
}

async function resolveSteamAppId(gameName) {
  const key = normalizeNameKey(gameName);
  if (ROCKSTAR_STEAM_APPIDS.has(key)) return ROCKSTAR_STEAM_APPIDS.get(key);
  if (steam && typeof steam.findAppidByName === 'function') {
    try {
      const sid = await steam.findAppidByName(gameName);
      if (sid) return Number(sid);
    } catch {
      /* fuzzy lookup is best-effort */
    }
  }
  return null;
}

async function folderHasAchievementData(gameDir) {
  if (!gameDir || !fs.existsSync(gameDir)) return false;
  try {
    const found = await glob(ACHIEVEMENT_FILE_GLOB.map((f) => `**/${f}`), {
      cwd: gameDir,
      onlyFiles: true,
      deep: 4,
      suppressErrors: true,
    });
    return found.length > 0;
  } catch {
    return false;
  }
}

function hasRockstarSaveFile(dir) {
  return safeReaddir(dir).some((e) => e.isFile() && ROCKSTAR_SAVE_FILE_RE.test(e.name));
}

/*
  `strict` is for a folder outside the emulator's root, often a game install: there "save",
  "local_save.txt" (Goldberg's portable-save switch) or "settings.xml" belong to any engine (#250,
  an RPG Maker game read as Rockstar), so only Rockstar's own files count.
*/
function folderHasRockstarProfileData(gameDir, { strict = false } = {}) {
  if (!gameDir || !fs.existsSync(gameDir)) return false;
  let entries = [];
  try {
    entries = fs.readdirSync(gameDir, { withFileTypes: true });
  } catch {
    return false;
  }
  const markers = strict ? STRICT_PROFILE_MARKERS : ROCKSTAR_PROFILE_MARKERS;
  if (entries.some((e) => e.isFile() && markers.has(String(e.name).toLowerCase()))) return true;
  if (entries.some((e) => e.isFile() && ROCKSTAR_SAVE_FILE_RE.test(e.name))) return true;
  const settingsDir = entries.find((e) => e.isDirectory() && String(e.name).toLowerCase() === 'settings');
  if (settingsDir) {
    try {
      const settingsEntries = fs.readdirSync(path.join(gameDir, settingsDir.name), { withFileTypes: true });
      if (settingsEntries.some((f) => f.isFile() && String(f.name).toLowerCase() === 'cfg.dat')) return true;
    } catch {
      /* unreadable settings folder is not a hard proof */
    }
  }
  const saveDir = entries.find((e) => e.isDirectory() && /^SAVE$/i.test(e.name));
  return Boolean(saveDir) && (!strict || hasRockstarSaveFile(path.join(gameDir, saveDir.name)));
}

function looksLikeProfileDir(dir) {
  return isProfileFolderName(path.basename(String(dir || '')));
}

// A hex-named profile folder that holds nothing at all is not evidence of a real SocialClub game -
// the emulator only creates that shape once it has actually written something into it. Bounded depth
// keeps this cheap for a deep, populated tree.
function isDirEmptyDeep(dir, depth = 3) {
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return true;
  }
  if (entries.length === 0) return true;
  if (depth <= 0) return false;
  return entries.every((e) => (e.isFile() ? false : e.isDirectory() ? isDirEmptyDeep(path.join(dir, e.name), depth - 1) : true));
}

function looksLikeGameFolder(dir) {
  const entries = safeReaddir(dir);
  return entries.some((e) => e.isDirectory() && looksLikeProfileDir(e.name) && !isDirEmptyDeep(path.join(dir, e.name)));
}

function looksLikeSocialClubGameFolder(dir) {
  if (!dir || !fs.existsSync(dir)) return false;
  if (looksLikeGameFolder(dir)) return true;
  if (folderHasRockstarProfileData(dir)) return true;
  return hasAchievementFileDirect(dir);
}

function hasAchievementFileDirect(dir) {
  const names = new Set(safeReaddir(dir).filter((e) => e.isFile()).map((e) => e.name.toLowerCase()));
  return ACHIEVEMENT_FILE_GLOB.some((f) => names.has(String(f).toLowerCase()));
}

// Accept the SocialClub root, a game folder, or a profile folder - conservatively OUTSIDE the root:
// hex-looking subfolders alone are not proof (Steam emu roots are full of numeric AppIDs that also
// match), so hard Rockstar profile evidence is required.
function isSocialClubPath(dir) {
  if (!dir) return false;
  const resolved = path.resolve(String(dir));
  if (isUnderSocialClubRoot(resolved)) {
    try {
      return fs.statSync(resolved).isDirectory();
    } catch {
      // The root itself or a future game folder directly under it is still a valid target before
      // it exists; deeper non-existent paths (e.g. a file under a game folder) are not.
      return isSocialClubRootName(resolved) || isSocialClubRootName(path.dirname(resolved));
    }
  }
  try {
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) return false;
  } catch {
    return false;
  }
  return folderHasRockstarProfileData(resolved, { strict: true });
}

async function scan(dir) {
  const result = [];
  if (!dir || !fs.existsSync(dir)) return result;
  // Never scan an unrelated save root as if it were Goldberg SocialClub - e.g. SmartSteamEmu,
  // CODEX or OnlineFix would otherwise surface the folder itself as a fake game entry.
  if (!isSocialClubPath(dir)) return result;

  const gameRoots = [];
  if (isSocialClubRootName(dir)) {
    for (const ent of safeReaddir(dir)) {
      if (!ent.isDirectory()) continue;
      // The emulator keeps its own global settings next to the game folders ("settings/"), which
      // is not a game - never surface it as an entry.
      if (String(ent.name).toLowerCase() === 'settings') continue;
      const gameDir = path.join(dir, ent.name);
      if (looksLikeSocialClubGameFolder(gameDir)) gameRoots.push(gameDir);
    }
  } else if (looksLikeProfileDir(dir)) {
    const parent = path.dirname(dir);
    if (parent && parent !== dir) gameRoots.push(parent);
  } else if (looksLikeSocialClubGameFolder(dir)) {
    gameRoots.push(dir);
  } else if ((await folderHasAchievementData(dir)) || folderHasRockstarProfileData(dir)) {
    gameRoots.push(dir);
  }

  for (const gameDir of gameRoots) {
    const gameName = cleanGameName(path.basename(gameDir));
    if (!gameName || isSocialClubRootName(gameDir) || looksLikeProfileDir(gameDir)) continue;
    const hasAchievements = await folderHasAchievementData(gameDir);
    if (!hasAchievements && !folderHasRockstarProfileData(gameDir) && !looksLikeGameFolder(gameDir)) continue;
    result.push({
      appid: socialClubAppId(gameName),
      name: gameName,
      source: 'Goldberg SocialClub',
      data: {
        type: 'socialclub',
        path: gameDir,
        gameName,
      },
    });
    if (!hasAchievements) {
      debug.log(
        `[socialclub] ${gameName}: valid SocialClub profile folder but no readable achievement file - ` +
          'achievements for this Rockstar title may be embedded in its proprietary save files, which no local tracker can decode yet'
      );
    }
    debug.log(`[socialclub] ${gameName} -> ${result[result.length - 1].appid}`);
  }
  return result;
}

// Merge unlock state from every profile folder under the game. A profile only lists the entries it
// has, so union by achievement key: unlocked if any profile unlocked it, earliest unlock time wins.
function mergeAchievementMaps(maps) {
  const merged = new Map();
  for (const map of maps || []) {
    for (const [key, entry] of Object.entries(map || {})) {
      const value = entry && typeof entry === 'object' ? entry : {};
      const norm = String(key).toUpperCase();
      const prev = merged.get(norm);
      const entryUnlocked =
        !!value.Achieved ||
        !!value.achieved ||
        value.State == 1 ||
        !!value.HaveAchieved ||
        !!value.Unlocked ||
        !!value.unlocked ||
        !!value.earned ||
        // A producer that writes a bare "1" instead of an object: `value` is coerced above, so the
        // raw entry is what has to be compared.
        entry === '1';
      const entryTime = value.UnlockTime || value.unlocktime || value.unlock_time || value.earned_time || value.HaveAchievedTime || value.Time || 0;
      if (!prev) {
        merged.set(norm, { ...value, Achieved: entryUnlocked ? 1 : 0, UnlockTime: entryTime });
        continue;
      }
      const achieved = entryUnlocked || !!prev.Achieved;
      const unlockTime =
        entryTime && prev.UnlockTime ? Math.min(Number(entryTime) || 0, Number(prev.UnlockTime) || 0) : entryTime || prev.UnlockTime || 0;
      merged.set(norm, {
        ...prev,
        ...value,
        Achieved: achieved ? 1 : 0,
        UnlockTime: unlockTime,
      });
    }
  }
  return Object.fromEntries(merged);
}

async function getAchievements(appid) {
  const gameDir = appid && appid.data && appid.data.path;
  if (!gameDir || !fs.existsSync(gameDir)) return {};

  const maps = [];
  try {
    const folders = await glob('**/', { cwd: gameDir, onlyDirectories: true, deep: 4, suppressErrors: true });
    const candidates = [gameDir, ...folders.map((f) => path.join(gameDir, f))];
    for (const folder of candidates) {
      try {
        const parsed = await steam.getAchievementsFromFile(folder);
        if (parsed && Object.keys(parsed).length > 0) maps.push(parsed);
      } catch {
        /* folder without a supported achievement file */
      }
    }
  } catch (err) {
    debug.warn(`[socialclub] ${appid && appid.appid} achievement scan failed => ${err}`);
  }
  return mergeAchievementMaps(maps);
}

async function getGameData(appid, lang) {
  const gameName =
    (appid && appid.data && appid.data.gameName) ||
    (appid && appid.name) ||
    (appid && appid.data && appid.data.path ? path.basename(appid.data.path) : '') ||
    'Unknown';
  const steamAppId = await resolveSteamAppId(gameName);
  const razor = !!(appid && appid.data && appid.data.razor);
  const source = razor ? RAZOR_SOURCE : 'Goldberg SocialClub';

  let game = null;
  if (steamAppId) {
    try {
      game = await steam.getGameData({
        appID: steamAppId,
        lang,
      });
    } catch (err) {
      debug.log(`[socialclub] could not load Steam schema for ${gameName} (${steamAppId}) => ${err}`);
    }
  }

  if (!game || !game.name) {
    return {
      appid: appid.appid,
      name: gameName,
      steamappid: steamAppId || undefined,
      source,
      img: {},
      achievement: { total: 0, unlocked: 0, list: [] },
      installed: true,
      socialClub: true,
      ...(razor ? { noAchievementRecord: RAZOR_SOURCE } : {}),
    };
  }

  game.appid = appid.appid;
  game.name = game.name || gameName;
  game.steamappid = steamAppId;
  game.source = source;
  game.socialClub = true;
  game.installed = true;
  if (razor) game.noAchievementRecord = RAZOR_SOURCE;
  return game;
}

module.exports = {
  initDebug: module.exports.initDebug,
  defaultRoots,
  razorRoots,
  scanRazor,
  dropRazorStandIns,
  RAZOR_SOURCE,
  isSocialClubPath,
  scan,
  getAchievements,
  getGameData,
  resolveSteamAppId,
  _internal: {
    isSocialClubRootName,
    looksLikeGameFolder,
    looksLikeProfileDir,
    socialClubAppId,
    resolveSteamAppId,
    mergeAchievementMaps,
    normalizeNameKey,
  },
};
