'use strict';

/*
  Turns the per-game signals AW Next already collects into one overall state, a plain-language
  explanation, check rows and repair actions. Deliberately pure (no fs/Electron/i18n): every
  user-visible string comes out as an ID the renderer resolves through t(), so every branch is
  testable without a window, install or locale bundle.
*/

const { baseName, startsGame } = require('./launchBootstrappers.js');
const { bootLogOf } = require('./sourceIdentity.js');

// PLAYTIME_ONLY is neutral, not a fault: the game is watched for play time, and nothing on this PC
// records its unlocks (no emulator, no save, no store account) (#197).
const STATE = { READY: 'ready', ATTENTION: 'attention', NOT_TRACKING: 'not-tracking', PLAYTIME_ONLY: 'playtime-only' };
const LEVEL = { OK: 'ok', WARN: 'warn', FAIL: 'fail', INFO: 'info' };

// Repair actions. Each one maps to a capability AW Next already has - nothing here is aspirational.
const ACTION = {
  CHOOSE_EXE: 'choose-exe', //    the panel's own executable picker
  OPEN_FOLDER: 'open-folder', //  shell.openPath(gameDir)
  REPAIR_DATA: 'repair-data', //  gbeSchema.rewrite() - achievements.json, stats.json, icons; backs up first
  WRITE_CONFIG: 'write-config', // the emulator's settings files only, what is missing; backs up first
  REPAIR_UPLAY: 'repair-uplay', // shared Uplay R2 transaction - loader/schema/config + rollback
  REPAIR_UPLAY_TICKET: 'repair-uplay-ticket', // uplayR2.setSessionTicket({enabled:true}) - one ini key
  REMOVE_UPLAY_TICKET: 'remove-uplay-ticket', // uplayR2.setSessionTicket({enabled:false}) - takes it back
  // uplayR2.restoreConfigBackup() of the snapshot holding the release's forwarding loader (RELOADED).
  RESTORE_UPLAY_LOADER: 'restore-uplay-loader',
  // uplayProxy.install(): the achievement proxy in front of the release's own loader, which keeps
  // running. Offered only while Settings turns the proxy on. REMOVE puts the original back.
  INSTALL_UPLAY_PROXY: 'install-uplay-proxy',
  REMOVE_UPLAY_PROXY: 'remove-uplay-proxy',
  INSTALL_RUNTIME: 'install-runtime', // gbeInstaller.installDlls() - backs up replaced dlls as .bak
  // Same install, offered over a folder a scene crack already serves: the runtime is there, it just
  // is not one that reads a steam_settings folder. Its own action so the button can say that.
  SWITCH_RUNTIME: 'switch-runtime',
  // crackLoaderDetect.restoreSwitchedLoader() - puts the crack back. Never in a report's actions: the
  // panel offers it as a quiet footer link wherever a switch left its .bak files.
  UNDO_SWITCH_RUNTIME: 'undo-switch-runtime',
  START_TRACKING: 'start-tracking', //  gameIndex.upsert() - the same seed the scan writes
  UNMUTE_PROGRESS: 'unmute-progress', // progressMute.toggle()
  FETCH_PROGRESS: 'fetch-progress', // anonymous generate_emu_config, kept in AW's cache only
  TEST_NOTIFICATION: 'test-notification', // the watchdog websocket test the Settings panel uses
  FIX_APPID: 'fix-appid', //          goldberg.writeSteamAppId() - one file, previous value kept
  // goldberg.turnOfflineModeOff() - the one offline= line, file kept, for a setup no repair rewrites
  // (ColdClient). A GBE setup gets the same change through REPAIR_DATA.
  SET_ONLINE: 'set-online',
  // goldberg.restoreOfflineMode() - puts back an offline=1 AW Next turned off. Never in a report's
  // actions: the panel offers it as a footer link wherever AW's mark is in configs.main.ini.
  UNDO_ONLINE: 'undo-online',
  // repairJournal.undo() - the newest repair AW Next made to this game's files, whichever path made
  // it. A footer link like the two above, shown while an undo record exists.
  UNDO_REPAIR: 'undo-repair',
  // gogUniverseLan's transaction, the same one the game's right-click menu runs; keeps the original dll.
  APPLY_GOG_FIX: 'apply-gog-fix',
  OPEN_MOD_PAGE: 'open-mod-page', //  the page of the mod UNLOCK_MODS names for this game
  SET_EPIC_ARGS: 'set-epic-args', //  exeList launch arguments built from the Nemirtingas config
  // exeList.setLoader(): Play starts the ColdClient loader, which starts the configured exe.
  LAUNCH_VIA_LOADER: 'launch-via-loader',
  LAUNCH_DIRECT: 'launch-direct', //  exeList.setLoader(appid, '') - Play starts the exe again
  SEED_RUNE_LIST: 'seed-rune-list', // runeSeed.seed() - RUNE's achievements.ini, journaled first
  // reframeworkStorage.copySettings() - steam_settings copied into REFramework's _storage_, journaled
  COPY_REFRAMEWORK_SETTINGS: 'copy-reframework-settings',
};

// goldberg.diagnose() issue codes that goldberg.repair() actually rewrites. Mirrors the list the
// right-click diagnosis uses to decide whether to offer its repair button.
const REPAIRABLE_GOLDBERG_CODES = new Set([
  'NO_ACHIEVEMENTS_JSON',
  'BAD_ACHIEVEMENTS_JSON',
  'ACHIEVEMENTS_JSON_NOT_ARRAY',
  'MISSING_ACHIEVEMENTS',
  'NO_STEAM_SETTINGS',
  // Repaired by writing a complete steam_settings beside the dll instead of the one the emulator
  // never opens; planAchievementDataRepair() picks that folder from the diagnosis.
  'SETTINGS_NOT_BESIDE_DLL',
  // Same repair, one folder further: planAchievementDataRepair() targets the engine's own
  // Steamworks folder, which is the only one a packaged Unreal build ever reads.
  'UNREAL_ENGINE_DLL_UNCONFIGURED',
  'NO_APPID_TXT',
  // repair() removes the steam_appid.txt files an older AW Next wrote for a Steam shortcut.
  'AW_LAUNCH_APPID',
  'MISSING_ICONS',
  'NO_DLC_CONFIG',
  'NO_MAIN_CONFIG',
  'NO_NEW_APP_TICKET',
  'NO_GC_TOKEN',
  // writeMainConfig() sets [main::stats] allow_unknown_stats=1.
  'UNKNOWN_STATS_REJECTED',
  // writeMainConfig({ online: true }) sets [main::connectivity] offline=0; only these repairs pass it.
  'EMULATOR_OFFLINE',
  // repair() ties a counter achievement to the stat the game wrote for it (statProgress.inferStatLinks).
  'STAT_LINK_MISSING',
  'NO_USER_CONFIG',
  // writeUserConfig() blanks GBE's example value whenever it rewrites configs.user.ini.
  'PLACEHOLDER_SAVE_PATH',
  'BAD_DLC_CONFIG',
  'BAD_USER_CONFIG',
  // Both are properties of achievements.json, which the repair rewrites from the fetched schema.
  'BLANK_NAMES',
  'BLANK_DESCRIPTIONS',
]);

/*
  Game Health splits that repair in two (#194, #196). REPAIR_DATA rewrites the schema only
  (gbeSchema.rewrite: achievements.json, stats.json, icons); WRITE_CONFIG completes the emulator's
  settings files, a separate step the user asks for. PROGRESS_OUTDATED is the schema button's alone:
  the automatic repair cannot fetch the generator's definitions, so it would retry on every scan.
*/
const SCHEMA_CODES = new Set([
  'NO_ACHIEVEMENTS_JSON',
  'BAD_ACHIEVEMENTS_JSON',
  'ACHIEVEMENTS_JSON_NOT_ARRAY',
  'MISSING_ACHIEVEMENTS',
  'NO_STEAM_SETTINGS',
  'SETTINGS_NOT_BESIDE_DLL',
  'UNREAL_ENGINE_DLL_UNCONFIGURED',
  'MISSING_ICONS',
  'STAT_LINK_MISSING',
  'PROGRESS_OUTDATED',
  'BLANK_NAMES',
  'BLANK_DESCRIPTIONS',
]);
const CONFIG_CODES = new Set([
  'NO_APPID_TXT',
  'AW_LAUNCH_APPID',
  'NO_DLC_CONFIG',
  'BAD_DLC_CONFIG',
  'NO_MAIN_CONFIG',
  'NO_NEW_APP_TICKET',
  'NO_GC_TOKEN',
  'UNKNOWN_STATS_REJECTED',
  'NO_USER_CONFIG',
  'BAD_USER_CONFIG',
  'PLACEHOLDER_SAVE_PATH',
]);
/*
  Settings the emulator runs fine without: a configuration note, not a defect. A game with a
  complete schema and only these stays green (#194: NO_MAIN_CONFIG alone turned the data row orange).
*/
const CONFIG_NOTE_CODES = new Set(['NO_DLC_CONFIG', 'BAD_DLC_CONFIG', 'NO_MAIN_CONFIG', 'NO_NEW_APP_TICKET', 'NO_GC_TOKEN', 'NO_USER_CONFIG', 'BAD_USER_CONFIG']);

// DLC access too: the button asks first and lists configs.app.ini, so nothing is enabled quietly.
function configFixable(issue) {
  return !!issue && CONFIG_CODES.has(issue.code);
}

const REPAIRABLE_UPLAY_CODES = new Set([
  'NO_UPLAY_R2_DLL',
  'NOT_UPLAY_R2_LOADER',
  'LOADER_ARCH_MISMATCH',
  'LOADER_ARCH_UNKNOWN',
  'NO_SCHEMA_JSON',
  'BAD_SCHEMA_JSON',
  'SCHEMA_KEYS_NOT_CANONICAL',
  'NO_INI',
  'ACHIEVEMENTS_DISABLED',
  'BAD_SAVE_REDIRECT',
  'NO_STEAM_MAPPING',
]);

// Which part of the setup each diagnosis code is about, so the row can name actual subjects
// instead of a bare issue count; the codes and messages still show under Technical details.
const ISSUE_TOPIC = {
  NO_ACHIEVEMENTS_JSON: 'schema',
  BAD_ACHIEVEMENTS_JSON: 'schema',
  ACHIEVEMENTS_JSON_NOT_ARRAY: 'schema',
  MISSING_ACHIEVEMENTS: 'schema',
  BLANK_NAMES: 'schema',
  BLANK_DESCRIPTIONS: 'schema',
  NO_SCHEMA_JSON: 'schema',
  BAD_SCHEMA_JSON: 'schema',
  SCHEMA_KEYS_NOT_CANONICAL: 'schema',
  LOADER_LOG_UNKNOWN_OBJECTIVE: 'schema',
  LOADER_LOG_NO_ACH_CALL: 'schema',
  NO_LOADER_LOG: 'schema',
  MISSING_ICONS: 'icons',
  NO_APPID_TXT: 'appid',
  AW_LAUNCH_APPID: 'appid',
  APPID_MISMATCH: 'appid',
  NO_DLC_CONFIG: 'dlc',
  BAD_DLC_CONFIG: 'dlc',
  NO_MAIN_CONFIG: 'compat',
  NO_NEW_APP_TICKET: 'compat',
  NO_GC_TOKEN: 'compat',
  UNKNOWN_STATS_REJECTED: 'compat',
  EMULATOR_OFFLINE: 'offline',
  STAT_LINK_MISSING: 'compat',
  PROGRESS_OUTDATED: 'schema',
  NO_INI: 'compat',
  NO_USER_CONFIG: 'account',
  BAD_USER_CONFIG: 'account',
  CUSTOM_SAVE_PATH: 'savepath',
  PLACEHOLDER_SAVE_PATH: 'savepath',
  SETTINGS_NOT_BESIDE_DLL: 'location',
  UNREAL_ENGINE_DLL_UNCONFIGURED: 'location',
  UNITY_DLL_NOT_LOADED: 'location',
  RUNTIME_DLL_NOT_EMULATOR: 'runtime',
  SWITCHED_LOADER_STILL_SAVING: 'runtime',
  REFRAMEWORK_HIDES_SETTINGS: 'reframework',
  LOADER_NO_ACH_REDIRECT: 'loader',
  NO_SESSION_TICKET: 'session',
  SESSION_TICKET_NO_EFFECT: 'session',
  SESSION_TICKET_PENDING: 'session',
  SESSION_TICKET_UNSUPPORTED: 'session',
  NO_UPLAY_R2_DLL: 'loader',
  NOT_UPLAY_R2_LOADER: 'loader',
  LOADER_ARCH_MISMATCH: 'loader',
  LOADER_ARCH_UNKNOWN: 'loader',
  NO_STEAM_MAPPING: 'mapping',
};

// Distinct topics raised by these issues, in a stable order so the row text doesn't reshuffle.
function issueTopics(issues) {
  const topics = [];
  for (const issue of issues || []) {
    const topic = ISSUE_TOPIC[issue && issue.code];
    if (topic && !topics.includes(topic)) topics.push(topic);
  }
  return topics;
}

function num(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function issuesAtLevel(report, level) {
  if (!report || !Array.isArray(report.issues)) return [];
  return report.issues.filter((issue) => issue && issue.level === level);
}

// Own action rather than folding into "rewrite achievement data", since that repair deliberately
// never overwrites an existing steam_appid.txt and would leave this exact warning standing.
function appidMismatch(report) {
  const issue = (report && Array.isArray(report.issues) ? report.issues : []).find(
    (entry) => entry && entry.code === 'APPID_MISMATCH' && entry.data && entry.data.expected
  );
  return issue ? issue.data : null;
}

// One check row. `blocking` marks failures that mean AW Next cannot observe this game at all -
// that's what separates "Not tracking" from "Needs attention", so an incomplete setup isn't
// reported as untracked.
function check(id, level, { params = {}, blocking = false, actions = [] } = {}) {
  return { id, level, params, blocking, actions };
}

// An unknown install folder limits repairs and playtime but doesn't by itself stop tracking: most
// cracked games are known to AW Next only through their emulator's save folder, re-read every scan.
function readableWithoutInstall(signals) {
  if (Array.isArray(signals.saveSources) && signals.saveSources.length > 0) return true;
  return num(signals.achievements && signals.achievements.unlocked) > 0;
}

// A console emulator's watcher reads the emulator's own trophy folder: the game has no Windows
// executable, and where its image sits says nothing about whether unlocks are seen.
function followedByEmulatorWatcher(signals) {
  return signals.processTracking === false && !signals.officialPlatform;
}

function installCheck(signals) {
  const { gameDir, gameDirExists, installed } = signals;
  const readable = readableWithoutInstall(signals);
  if (gameDir && gameDirExists) return check('install', LEVEL.OK, { params: { path: gameDir } });
  if (gameDir && !gameDirExists) {
    // The folder was resolved once and is gone now: moved, uninstalled or an unmounted drive.
    return check('install', LEVEL.FAIL, { params: { path: gameDir }, blocking: !readable, actions: [ACTION.CHOOSE_EXE] });
  }
  // An official library reads unlocks from the account, so an uninstalled game there loses
  // nothing but play time: a fact to show, not a fault to fix.
  if (signals.officialPlatform) return check('install', LEVEL.INFO, { params: { notInstalled: true }, actions: [ACTION.CHOOSE_EXE] });
  if (followedByEmulatorWatcher(signals)) return null;
  if (installed || readable) return check('install', LEVEL.WARN, { actions: [ACTION.CHOOSE_EXE] });
  return check('install', LEVEL.FAIL, { blocking: true, actions: [ACTION.CHOOSE_EXE] });
}

function executableCheck(signals) {
  const { exe, exeExists, gameDir } = signals;
  if (exe && exeExists) return check('executable', LEVEL.OK, { params: { path: exe } });
  if (exe && !exeExists) return check('executable', LEVEL.FAIL, { params: { path: exe }, actions: [ACTION.CHOOSE_EXE] });
  // No executable is only worth reporting once AW Next knows where to look for one. An official
  // library launches its own games, and a RetroAchievements one is a ROM with no executable at all.
  if (!gameDir || signals.officialPlatform || followedByEmulatorWatcher(signals)) return null;
  return check('executable', LEVEL.WARN, { actions: [ACTION.CHOOSE_EXE] });
}

function identityCheck(signals) {
  const { appid, steamappid, source, unconfigured, system } = signals;
  // An Xbox 360 game (Xenia, a recompilation) is identified by its 8-digit hex title id, not a Steam appid.
  const titleId = system === 'xbox' ? (/^(?:x360-)?([0-9a-f]{8})$/i.exec(String(appid || '')) || [])[1] : '';
  const resolved = steamappid || (/^\d+$/.test(String(appid || '')) ? String(appid) : '') || (titleId ? titleId.toUpperCase() : '');
  if (resolved && !unconfigured) return check('identity', LEVEL.OK, { params: { appid: resolved, source: source || '' } });
  if (resolved) return check('identity', LEVEL.WARN, { params: { appid: resolved, source: source || '' } });
  // Epic, GOG and their emulators name a game by their own id. With its achievements read under
  // that id, nothing is missing; a Steam appid would only add rarity and artwork (#114).
  const ownId = String(appid || '').trim();
  if (ownId && !unconfigured && num(signals.achievements && signals.achievements.total) > 0) {
    return check('identity', LEVEL.OK, { params: { appid: ownId, source: source || '' } });
  }
  return check('identity', LEVEL.WARN, { params: { source: source || '' } });
}

/*
  Steam settled that this appid publishes no achievements (achievements.js sets the flag from the
  verdict steam.js stamps, never from a count). A game like The Sims 4 has nothing to track, so
  nothing here can be broken: every check that would otherwise read the empty list as a failure
  has to step aside instead.
*/
function hasNoAchievements(signals) {
  return !!(signals.achievements && signals.achievements.none);
}

function achievementDataCheck(signals) {
  const total = num(signals.achievements && signals.achievements.total);
  const goldberg = signals.goldberg;

  // Not a missing schema: there is no schema to have. Informational, never blocking.
  if (hasNoAchievements(signals)) return check('achievement-data', LEVEL.INFO, { params: { none: true } });

  if (total === 0) {
    // An emulated game with a readable on-disk schema still has data even when the app's own
    // list came back empty, so only call it missing when neither source produced anything.
    const onDisk = goldberg ? num(goldberg.achievements && goldberg.achievements.found) : 0;
    if (onDisk > 0) return check('achievement-data', LEVEL.WARN, { params: { found: onDisk } });
    return check('achievement-data', LEVEL.FAIL, { blocking: true });
  }

  if (goldberg && goldberg.steamSettings) {
    const missing = (goldberg.achievements && goldberg.achievements.missing) || [];
    const missingIcons = (goldberg.achievements && goldberg.achievements.missingIcons) || [];
    // Only what the schema rewrite changes: a missing configs.main.ini, the ticket or the account
    // options are not list problems, and marking this row for them said unlocks would be missed (#167).
    const schemaIssues = issuesAtLevel(goldberg, 'error')
      .concat(issuesAtLevel(goldberg, 'warning'))
      .filter((issue) => SCHEMA_CODES.has(issue.code));
    const repairable = schemaIssues.length > 0;
    const outdated = schemaIssues.find((issue) => issue.code === 'PROGRESS_OUTDATED');
    if (missing.length > 0) {
      return check('achievement-data', LEVEL.FAIL, {
        params: { total, missing: missing.length },
        actions: [ACTION.REPAIR_DATA],
      });
    }
    if (missingIcons.length > 0) {
      // Steam has no achievement artwork for this appid yet: the list is complete and REPAIR_DATA
      // has nothing left to fetch, so this is something to know, not something to fix.
      if (goldberg.achievements && goldberg.achievements.iconsUnavailable) {
        return check('achievement-data', LEVEL.INFO, { params: { total, missingIcons: missingIcons.length, iconsUnavailable: true } });
      }
      return check('achievement-data', LEVEL.WARN, {
        params: { total, missingIcons: missingIcons.length },
        actions: [ACTION.REPAIR_DATA],
      });
    }
    if (outdated) {
      const count = num(outdated.data && outdated.data.count);
      return check('achievement-data', LEVEL.WARN, { params: { total, progressOutdated: count }, actions: [ACTION.REPAIR_DATA] });
    }
    if (repairable) return check('achievement-data', LEVEL.WARN, { params: { total }, actions: [ACTION.REPAIR_DATA] });
  }

  return check('achievement-data', LEVEL.OK, { params: { total } });
}

/*
  Goldberg/GBE setup, split from the achievement-data check since "schema is fine but nothing
  writes to it" is a different problem. `emulated` means Goldberg/GBE proven on disk, never
  inferred from the source label: other loaders (CODEX, OnlineFix, TENOKE...) keep unlocks
  elsewhere entirely, and demanding steam_settings from them reported working games as broken.
*/
// Playtime is counted in seconds.
const STALLED_CRACK_SECONDS = 60 * 60;
// ColdClient is Goldberg underneath and does write GSE Saves.
const LOADERS_WRITING_GOLDBERG_SAVES = new Set(['ColdClient']);
const GOLDBERG_SAVE_PATH = /[\\/](gse saves|goldberg steamemu saves)[\\/]/i;

function readsOnlyForeignGoldbergSaves(signals) {
  const saves = Array.isArray(signals.saveSources) ? signals.saveSources : [];
  if (saves.length === 0 || LOADERS_WRITING_GOLDBERG_SAVES.has(signals.crackLoader.name)) return false;
  return saves.every((entry) => entry && GOLDBERG_SAVE_PATH.test(String(entry.path || '')));
}

// A Ubisoft game, or a Uplay layer beside the Steam one: its unlocks go to Ubisoft Connect, so no
// Steam-side runtime, the crack's or GBE Fork, ever records one.
function hasUbisoftLayer(signals) {
  return signals.isUbisoft === true || signals.ubisoftSteam === true;
}

// A save on disk that is not a Goldberg one: the loader serving the game writes its own record.
function writesOwnSave(signals) {
  const saves = Array.isArray(signals.saveSources) ? signals.saveSources : [];
  return saves.some((entry) => entry && entry.exists === true && !GOLDBERG_SAVE_PATH.test(String(entry.path || '')));
}

/*
  Games whose unlocks are granted by the publisher's servers and never through the Steam API, so no
  offline emulator can record one. Verified appids only: a forced unlock through the crack has to
  work while a real one in game reaches nothing. Halo: Campaign Evolved goes through PlayFab and Xbox
  Live (verified 2026-10-16 under RUNE). The Crew Motorfest is awarded by Ubisoft's servers; online-fix
  routes it to its own server, which records none (verified 2026-10-20, issue #136).
  Each appid lists the loaders that do sign into the publisher, so the unlocks reach it.
*/
const SERVER_AWARDED_APPIDS = new Map([
  ['2806050', new Set(['OnlineFix'])],
  ['2698940', new Set()],
]);

function serverAwardedOffline(signals) {
  const reachesPublisher = SERVER_AWARDED_APPIDS.get(String(signals.appid));
  if (!reachesPublisher) return null;
  const loader = signals.crackLoader && signals.crackLoader.name;
  if (loader && !reachesPublisher.has(loader)) return loader;
  return !loader && signals.emulated ? 'Goldberg' : null;
}

/*
  Rockstar games that hand their unlocks to Rockstar's own service, which an offline copy never
  reaches: no Steam emulator records them, and a mod writes them in GBE's save folder instead.
*/
const UNLOCK_MODS = new Map([
  ['1174180', { name: 'Red Dead Redemption 2', url: 'https://www.nexusmods.com/reddeadredemption2/mods/6054' }],
  ['2668510', { name: 'Red Dead Redemption', url: 'https://www.nexusmods.com/reddeadredemption/mods/555' }],
]);

// Said only after an hour with nothing recorded: a mod already in place leaves no other trace.
function unlockModFor(signals) {
  const mod = UNLOCK_MODS.get(String(signals.steamappid || signals.appid));
  if (!mod || signals.officialPlatform || signals.steamClientServed) return null;
  if (num(signals.achievements && signals.achievements.unlocked) > 0) return null;
  return num(signals.playtime && signals.playtime.total) >= STALLED_CRACK_SECONDS ? mod : null;
}

// A GOG copy (its marker and Galaxy dll, nothing answering for Galaxy) set up with a Steam emulator only.
function gogCopyOnSteamEmulator(signals) {
  if (!signals.gogCopy || !signals.emulated || !signals.goldberg || hasNoAchievements(signals)) return false;
  if (signals.officialPlatform || signals.steamClientServed || num(signals.achievements && signals.achievements.unlocked) > 0) return false;
  return !!signals.goldberg.steamSettings || hasGoldbergRuntime(signals.goldberg);
}

/*
  A scene emulator's own save folder (Steam/RUNE/<appid>) only exists once its loader ran, so it
  names the loader when the game folder shows none: RUNE puts its files beside the Unreal shipping
  exe, where the folder scan does not look (Borderlands 4). Without this, a save being read and
  notified was reported as "emulator missing" beside AW's own empty GSE Saves folder.
*/
const SCENE_SAVE_LOADERS = [
  [/[\\/]steam[\\/]rune[\\/]\d+[\\/]?$/i, 'RUNE'],
  [/[\\/]steam[\\/]codex[\\/]\d+[\\/]?$/i, 'CODEX'],
];

function loaderFromSceneSaves(signals) {
  for (const entry of Array.isArray(signals.saveSources) ? signals.saveSources : []) {
    const found = SCENE_SAVE_LOADERS.find(([pattern]) => pattern.test(String((entry && entry.path) || '')));
    if (found) return { name: found[1], replaceable: false, fromSave: true };
  }
  return null;
}

/*
  A ColdClient loader is checked like the GBE setup it is: its own ini (coldClient.diagnose: the exe it
  starts, the id it announces, a loader of the exe's architecture) and the steam_settings beside it.
  Launching through the loader is offered, never applied alone: it is the only way ColdClient
  serves the game, and the play time still follows the game's own process.
*/
function coldClientFindings(signals, goldberg) {
  const none = { warn: false, params: {}, actions: [] };
  const coldClient = signals.crackLoader && signals.crackLoader.name === 'ColdClient' ? signals.crackLoader.coldClient : null;
  if (!coldClient) return none;
  const settings = goldberg && goldberg.loader === 'ColdClient' ? goldberg : null;
  // Offline mode has its own one-line fix above, so it is not repeated as a settings topic.
  const issues = settings ? [...issuesAtLevel(settings, 'error'), ...issuesAtLevel(settings, 'warning')].filter((issue) => issue.code !== 'EMULATOR_OFFLINE') : [];
  const mismatch = settings ? appidMismatch(settings) : null;
  const topics = issueTopics(issues);
  const actions = [];
  if (issues.some((issue) => SCHEMA_CODES.has(issue.code))) actions.push(ACTION.REPAIR_DATA);
  if (issues.some((issue) => configFixable(issue))) actions.push(ACTION.WRITE_CONFIG);
  if (mismatch) actions.push(ACTION.FIX_APPID);
  if (coldClient.viaLoader) actions.push(ACTION.LAUNCH_DIRECT);
  else if (coldClient.launchable) actions.push(ACTION.LAUNCH_VIA_LOADER);
  return {
    warn: !!coldClient.problem || issues.some((issue) => !CONFIG_NOTE_CODES.has(issue.code)),
    params: {
      ...(coldClient.problem ? { coldClient: coldClient.problem } : {}),
      ...(topics.length > 0 ? { topics } : {}),
      ...(mismatch ? { appidOnDisk: mismatch.onDisk, appidExpected: mismatch.expected } : {}),
      // Said only while it still holds: Play falls back to the exe once the loader no longer starts it.
      ...(coldClient.viaLoader && coldClient.launchable ? { viaLoader: true } : {}),
    },
    actions,
  };
}

/*
  Three separate facts (#197): the achievement list is known, the game is watched for play time, and
  something on this PC records its unlocks. A game added by hand with a Steam appid has the first two
  and none of the third: no emulator or crack in its folder, no save being read, no store account
  behind it. That is a playtime-only game, not a ready one. Any unlock already seen proves a source,
  and so does any other card, unless its reader found nothing recording (noUnlockSource: GTA VI with no mod).
*/
function noUnlockSource(signals) {
  const achievements = signals.achievements || {};
  if (!signals.noUnlockSource && !signals.manual && String(signals.source || '').toLowerCase() !== 'manual') return false;
  if (hasNoAchievements(signals) || num(achievements.total) <= 0 || num(achievements.unlocked) > 0) return false;
  if (signals.processTracking === false || signals.officialPlatform || signals.steamClientServed || signals.spacewar) return false;
  if (signals.emulated || signals.goldberg || signals.uplay || signals.nemirtingasEpic) return false;
  if ((signals.crackLoader && signals.crackLoader.name) || loaderFromSceneSaves(signals)) return false;
  return !(Array.isArray(signals.saveSources) && signals.saveSources.length > 0);
}

// A GBE runtime in the game folder is what the game loads now; an old scene save beside it is history (#219).
function hasGoldbergRuntime(goldberg) {
  if (!goldberg) return false;
  if (Array.isArray(goldberg.runtimeDlls) && goldberg.runtimeDlls.some((dll) => dll && dll.emulator)) return true;
  return !!goldberg.emulator && goldberg.emulator !== 'none' && num(goldberg.dllCount) > 0;
}

/*
  Whether a folder holds an emulator setup worth diagnosing. A game the Steam client runs (bought, or
  added through GreenLuma) ships Valve's own steam_api dll, which detectEmulator lists like any other:
  there, only a steam_settings folder or a real emulator dll is a setup.
*/
function hasEmulatorSetup(emu, { runsOnSteam, isEmulatorDll }) {
  if (emu.steamSettings) return true;
  if (runsOnSteam) return emu.dll.some((dll) => isEmulatorDll(dll));
  return emu.type !== 'none' || emu.dll.length > 0;
}

function emulatorCheck(rawSignals) {
  const fromSave = rawSignals.crackLoader && rawSignals.crackLoader.name ? null : loaderFromSceneSaves(rawSignals);
  const signals =
    rawSignals.crackLoader && rawSignals.crackLoader.name ? rawSignals : { ...rawSignals, crackLoader: fromSave && !hasGoldbergRuntime(rawSignals.goldberg) ? fromSave : null };
  // An emulator setup over a game with no achievements has nothing to read and nothing to repair.
  // Diagnosing it anyway turned an inert folder into a list of faults on a game that is fine.
  if (hasNoAchievements(signals)) return null;
  // Before every setup finding: no emulator change makes these games record.
  const mod = unlockModFor(signals);
  if (mod) return check('emulator', LEVEL.WARN, { params: { unlockMod: mod.name, modUrl: mod.url }, actions: [ACTION.OPEN_MOD_PAGE] });
  if (gogCopyOnSteamEmulator(signals)) {
    const fixable = signals.gogCopy.fixable === true;
    return check('emulator', LEVEL.WARN, { params: { gogCopy: true, fixable }, actions: fixable ? [ACTION.APPLY_GOG_FIX] : [] });
  }
  // Said as a fact, not a fault. The emulator fix is in the right-click menu, which Simple hides; a GOG
  // copy gets its fix here too, since no Steam emulator can replace it.
  if (noUnlockSource(signals)) return check('emulator', LEVEL.INFO, { params: { noSource: true }, actions: signals.gogCopy && signals.gogCopy.fixable ? [ACTION.APPLY_GOG_FIX] : [] });
  /*
    The crack runs the game but keeps no record of an unlock: nothing on disk will ever say one
    happened, so the row names it. Once the install row has located the game, GBE Fork goes in over
    it; gbeInstaller's TITLE_SETUPS supplies what such a release lacks. A GBE setup there reads as one.
  */
  if (signals.noAchievementRecord && !signals.emulated && !signals.goldberg) {
    const located = !!(signals.gameDir && signals.gameDirExists);
    const ubisoft = hasUbisoftLayer(signals);
    return check('emulator', LEVEL.FAIL, {
      blocking: true,
      params: { servedBy: String(signals.noAchievementRecord), noRecord: true, ...(ubisoft ? { ubisoftRuntime: true } : {}) },
      actions: located && !ubisoft ? [ACTION.SWITCH_RUNTIME] : [],
    });
  }
  const offlineServedBy = serverAwardedOffline(signals);
  if (offlineServedBy) {
    return check('emulator', LEVEL.FAIL, { blocking: true, params: { servedBy: offlineServedBy, serverAwarded: true } });
  }
  // Steam has recorded this game's stats on this PC, so the Steam client runs it and keeps its
  // unlocks: an emulator file left in the folder is not what serves it.
  if (signals.steamClientServed) return check('emulator', LEVEL.OK, { params: { servedBy: 'Steam' } });
  // Run as Spacewar on real Steam, which rejects the real game's unlocks. OnlineFix does the same
  // but keeps them on disk, and an emulator writes its own saves.
  const keepsOwnRecord = signals.emulated || (signals.crackLoader && signals.crackLoader.name === 'OnlineFix');
  if (signals.spacewar && !keepsOwnRecord) {
    return check('emulator', LEVEL.FAIL, { blocking: true, params: { servedBy: 'Spacewar (480)', spacewar: true } });
  }
  const goldberg = signals.goldberg;
  /*
    A folder a crack loader already serves (RUNE, CODEX, OnlineFix, ...) is deliberately never
    diagnosed as a Goldberg setup - measuring it against steam_settings reports working games as
    broken. Saying nothing at all then left no row at all on exactly the games whose unlocks come
    from somewhere unexpected, so name the loader instead. Informational: AW cannot inspect that
    runtime, and a crack that works is not a fault.
  */
  if ((!signals.emulated || !goldberg || signals.crackLoader?.fromSave) && signals.crackLoader && signals.crackLoader.name) {
    // Launched at least once and still nothing recorded: some scene builds simply never call the
    // achievement API. Swapping their runtime for GBE Fork is the only thing that changes that, so
    // offer it here - never automatically, and never over a crack that is demonstrably working.
    const playedSeconds = num(signals.playtime && signals.playtime.total);
    const idle = playedSeconds > 0 && num(signals.achievements && signals.achievements.unlocked) === 0;
    // An hour in with nothing recorded is no longer "early": the crack most likely never reports.
    const stalled = idle && playedSeconds >= STALLED_CRACK_SECONDS && !signals.crackLoader.fromSave;
    // ...and only where that runtime IS the steam_api dll: see crackLoaderDetect's `replaceable`.
    // A crack whose own save folder exists does report: a short session with no unlock is not a
    // reason to replace it (RELOADED on D4, 18 seconds in). Only the hour above still is.
    // Never on a Ubisoft game: GBE in the crack's place would record nothing either (FC4 RELOADED).
    const ubisoft = hasUbisoftLayer(signals);
    const canSwitch = idle && !ubisoft && signals.crackLoader.replaceable === true && (stalled || !writesOwnSave(signals));
    // Every save read is a Goldberg one, which this loader never writes: left by another copy of
    // the game, so the card shows that copy's unlocks and none of this one's.
    const oldSave = readsOnlyForeignGoldbergSaves(signals);
    // The crack's ini is still there, its steam_api dll is not: another program answers in its place.
    const replacedBy = signals.crackLoader.replacedBy ? String(signals.crackLoader.replacedBy) : '';
    // A loader that is GBE underneath (ColdClient) with offline=1, and nothing recorded: the same
    // cause as EMULATOR_OFFLINE, fixed by changing that one line rather than by any repair.
    const offline = signals.crackLoader.offline === true && num(signals.achievements && signals.achievements.unlocked) === 0;
    const loader = coldClientFindings(signals, goldberg);
    // RUNE records only what its list names: empty after play (#246), or holding only the stat ones (#278).
    const runeSave = signals.runeSave;
    const hasSchema = num(signals.achievements && signals.achievements.total) > 0;
    const partialList = !!runeSave && hasSchema && num(runeSave.listed) > 0 && num(runeSave.missing) > 0;
    const emptyList = partialList || (idle && !!runeSave && runeSave.listed === 0 && hasSchema);
    return check('emulator', oldSave || stalled || replacedBy || offline || emptyList || loader.warn ? LEVEL.WARN : LEVEL.INFO, {
      params: {
        servedBy: signals.crackLoader.name,
        ...(replacedBy ? { replacedBy } : {}),
        ...(idle ? { idle: true } : {}),
        ...(stalled ? { stalled: true, canSwitch } : {}),
        ...(stalled && ubisoft ? { ubisoftRuntime: true } : {}),
        ...(emptyList ? { emptyList: true } : {}),
        ...(partialList ? { partialList: true, missing: num(runeSave.missing) } : {}),
        ...(oldSave ? { oldSave: true } : {}),
        ...(offline ? { offline: true } : {}),
        ...loader.params,
      },
      actions: [
        ...(offline ? [ACTION.SET_ONLINE] : []),
        ...(emptyList ? [ACTION.SEED_RUNE_LIST] : []),
        ...(canSwitch ? [ACTION.SWITCH_RUNTIME] : []),
        ...loader.actions,
      ],
    });
  }
  if (!signals.emulated || !goldberg) return null;

  // A GBE runtime a proxy dll loads beside steam_settings (version.dll -> steamclient64.dll) is a
  // runtime too, even when Valve's untouched steam_api sits elsewhere and counts as none (#167).
  const proxiedRuntimes = Array.isArray(goldberg.proxiedRuntimes) ? goldberg.proxiedRuntimes : [];
  const dllCount = num(goldberg.dllCount) + proxiedRuntimes.length;
  // Unlocks a mod writes with no emulator in the folder (goldberg.diagnose): nothing to set up.
  if ((goldberg.issues || []).some((issue) => issue && issue.code === 'SAVE_WITHOUT_EMULATOR')) {
    return check('emulator', LEVEL.OK, { params: { emulator: 'none' } });
  }
  if (!goldberg.steamSettings && dllCount === 0) {
    // Nothing is set up at all. The full setup chain lives in the right-click menu; offering a
    // partial copy of it here would fork that flow, so this check explains and stops.
    return check('emulator', LEVEL.FAIL, { blocking: true });
  }
  if (goldberg.steamSettings && dllCount === 0) {
    // The schema is present but no steam_api dll will ever read it. installDlls() repairs exactly
    // this, backing the replaced file up as .bak - except on a Ubisoft game, whose unlocks never
    // reach a Steam dll (a steam_settings folder there is often one an earlier switch left).
    const ubisoft = hasUbisoftLayer(signals);
    return check('emulator', LEVEL.FAIL, { blocking: true, params: ubisoft ? { ubisoftRuntime: true } : {}, actions: ubisoft ? [] : [ACTION.INSTALL_RUNTIME] });
  }
  if (!goldberg.steamSettings) return check('emulator', LEVEL.FAIL, { params: { emulator: goldberg.emulator || 'none' }, blocking: true });

  // Offered alongside whatever else the report raises: a mismatched appid is its own one-file fix.
  const mismatch = appidMismatch(goldberg);
  /*
    A packaged Unreal build reads settings only from the engine's Steamworks folder, and rewriting
    the schema there is half the job: without the emulator dll beside it nothing loads the folder at
    all. dllCount is about the rest of the game, so the runtime action has to be offered on this
    code specifically rather than on "no dll anywhere".
  */
  const codes = new Set((goldberg.issues || []).map((issue) => issue && issue.code));
  const engineUnconfigured = codes.has('UNREAL_ENGINE_DLL_UNCONFIGURED');
  /*
    The dll that will be loaded is somebody else's runtime, so the settings beside it are inert and
    every other row of this report describes a folder the game never opens. Installing the supported
    build over it is the fix, and the same one-file install as above.
  */
  const foreignRuntime = codes.has('RUNTIME_DLL_NOT_EMULATOR');
  // A family that needs the Valve dll it ships (VOICES38): swapping it crashes the game.
  const keptBy = (goldberg.issues || []).map((issue) => issue && issue.code === 'RUNTIME_DLL_NOT_EMULATOR' && issue.data && issue.data.keptBy).find(Boolean) || '';
  // A Ubisoft title on Steam hands its unlocks to Ubisoft Connect: a GBE dll over the crack's records nothing.
  const ubisoftRuntime = foreignRuntime && !keptBy && signals.ubisoftSteam === true;
  // The emulator sits where the game never looks: the same install puts it where it does.
  const notLoaded = codes.has('UNITY_DLL_NOT_LOADED');
  const needsRuntime = (engineUnconfigured || foreignRuntime || notLoaded) && !keptBy && !hasUbisoftLayer(signals);
  // REFramework hides steam_settings from the emulator: 'missing' or 'stale' loses unlocks now,
  // 'no-storage' is said before its first launch, as a note.
  const reframework = (goldberg.issues || []).find((issue) => issue && issue.code === 'REFRAMEWORK_HIDES_SETTINGS' && issue.data);
  const reframeworkState = reframework ? String(reframework.data.state || '') : '';
  const withAppidFix = (actions) => {
    const withCopy = reframeworkState ? [ACTION.COPY_REFRAMEWORK_SETTINGS, ...actions] : actions;
    const withRuntime = needsRuntime && !withCopy.includes(ACTION.INSTALL_RUNTIME) ? [...withCopy, ACTION.INSTALL_RUNTIME] : withCopy;
    return mismatch ? [...withRuntime, ACTION.FIX_APPID] : withRuntime;
  };
  // The switch to GBE did not take: the crack it replaced still wrote its saves afterwards.
  const stillServed = (goldberg.issues || []).find((issue) => issue && issue.code === 'SWITCHED_LOADER_STILL_SAVING' && issue.data);
  const appidParams = {
    ...(stillServed ? { stillServedBy: String(stillServed.data.loader || ''), stillSavingIn: String(stillServed.data.folder || '') } : {}),
    ...(mismatch ? { appidOnDisk: mismatch.onDisk, appidExpected: mismatch.expected } : {}),
    ...(foreignRuntime ? { foreignRuntime: true } : {}),
    ...(keptBy ? { keptBy } : {}),
    ...(ubisoftRuntime ? { ubisoftRuntime: true } : {}),
    ...(reframeworkState ? { reframework: reframeworkState } : {}),
  };

  const errors = issuesAtLevel(goldberg, 'error');
  // The readiness row owns a missing account name in a setup AW Next wrote: not said twice.
  const warnings = issuesAtLevel(goldberg, 'warning').filter((issue) => !(ownsAccountFinding(goldberg) && ACCOUNT_CODES.has(issue.code)));
  // Each finding gets the button that changes exactly its file: the schema rewrite, the settings
  // step, or the one offline= line.
  const actionsFor = (issues) => [
    ...(issues.some((issue) => SCHEMA_CODES.has(issue.code)) ? [ACTION.REPAIR_DATA] : []),
    ...(issues.some((issue) => configFixable(issue)) ? [ACTION.WRITE_CONFIG] : []),
    ...(issues.some((issue) => issue.code === 'EMULATOR_OFFLINE') ? [ACTION.SET_ONLINE] : []),
  ];
  if (errors.length > 0) {
    // The offline mode is named beside the errors, since it also stops unlocks being recorded.
    const offlineWarnings = warnings.filter((issue) => issue.code === 'EMULATOR_OFFLINE');
    return check('emulator', LEVEL.FAIL, {
      params: { emulator: goldberg.emulator || 'none', topics: issueTopics([...errors, ...offlineWarnings]), ...appidParams },
      // Nothing this setup holds will ever be read while a foreign runtime serves the folder.
      blocking: foreignRuntime || notLoaded || !!stillServed,
      actions: withAppidFix(actionsFor([...errors, ...offlineWarnings])),
    });
  }

  if (warnings.length > 0) {
    const offlineParams = codes.has('EMULATOR_OFFLINE') ? { offline: true } : {};
    // Only optional settings missing: said as a note, and the game stays ready.
    const notesOnly = warnings.every((issue) => CONFIG_NOTE_CODES.has(issue.code)) && !mismatch && !needsRuntime;
    return check('emulator', notesOnly ? LEVEL.INFO : LEVEL.WARN, {
      params: { emulator: goldberg.emulator || 'none', topics: issueTopics(warnings), ...(notesOnly ? { settingsNotes: true } : {}), ...appidParams, ...offlineParams },
      actions: withAppidFix(actionsFor(warnings)),
    });
  }

  if (reframeworkState) {
    return check('emulator', LEVEL.INFO, { params: { emulator: goldberg.emulator || 'none', ...appidParams }, actions: withAppidFix([]) });
  }
  return check('emulator', LEVEL.OK, { params: { emulator: goldberg.emulator || 'none' } });
}

/*
  Readiness of a Steam emulator setup AW Next manages (checks taken from Achievement Enabler): the game
  program inside the checked folder, the steam_api dll it loads present, whole and of its bitness
  (util/emulatorReadiness.js), and the account name AW Next's own setup wrote. Absent for any game
  without an emulator on disk, for a loader or the Steam client serving the game, and for a clean setup.
*/
const READINESS_ACTIONS = {
  'exe-outside': [ACTION.CHOOSE_EXE],
  'dll-damaged': [ACTION.INSTALL_RUNTIME],
  'dll-bitness': [ACTION.INSTALL_RUNTIME],
  'account-missing': [ACTION.WRITE_CONFIG],
};
const READINESS_WARN_ONLY = new Set(['exe-outside', 'account-missing']);
const ACCOUNT_CODES = new Set(['NO_USER_CONFIG', 'BAD_USER_CONFIG']);

// AW Next wrote this setup, so its missing account name is a defect and not an optional note.
function ownsAccountFinding(goldberg) {
  return !!(goldberg && goldberg.awManaged === true);
}

function readinessCheck(signals) {
  const goldberg = signals.goldberg;
  if (!signals.emulated || !goldberg || hasNoAchievements(signals) || signals.steamClientServed || signals.officialPlatform) return null;
  // Its Steam emulator is not what this game reads, so its files are not worth repairing.
  if (unlockModFor(signals) || gogCopyOnSteamEmulator(signals)) return null;
  if ((goldberg.issues || []).some((issue) => issue && issue.code === 'SAVE_WITHOUT_EMULATOR')) return null;
  if (!goldberg.steamSettings && !hasGoldbergRuntime(goldberg)) return null;
  const findings = Array.isArray(signals.readiness) ? signals.readiness.filter((entry) => entry && entry.code) : [];
  if (ownsAccountFinding(goldberg) && (goldberg.issues || []).some((issue) => issue && ACCOUNT_CODES.has(issue.code))) findings.push({ code: 'account-missing' });
  if (findings.length === 0) return null;
  const actions = [];
  // A Ubisoft game is never offered the GBE install, whatever the Steam dll beside it looks like.
  const ubisoft = hasUbisoftLayer(signals);
  for (const finding of findings) {
    for (const action of READINESS_ACTIONS[finding.code] || []) {
      if (!actions.includes(action) && !(ubisoft && action === ACTION.INSTALL_RUNTIME)) actions.push(action);
    }
  }
  const level = findings.every((finding) => READINESS_WARN_ONLY.has(finding.code)) ? LEVEL.WARN : LEVEL.FAIL;
  return check('readiness', level, { params: { findings }, actions });
}

function forwardingShimParams(uplay) {
  const shim = uplay && uplay.forwardingShim;
  if (!shim || !shim.loader || !shim.target) return null;
  return { forwardingShim: true, shimReplaced: shim.replaced === true, loader: baseName(shim.loader), target: baseName(shim.target) };
}

// The achievement proxy serving this folder (uplayR2.diagnose sets uplay.proxy): its own row, removable.
function proxyCheck(uplay) {
  const proxy = uplay.proxy;
  const errors = issuesAtLevel(uplay, 'error');
  const params = { proxy: true, loader: baseName((proxy.loaders || [])[0] || ''), steamAppid: String(proxy.steamAppid || '') };
  return check('uplay', errors.length > 0 ? LEVEL.FAIL : LEVEL.OK, { params, blocking: errors.length > 0, actions: [ACTION.REMOVE_UPLAY_PROXY] });
}

function uplayCheck(signals) {
  const uplay = signals.uplay;
  if (!uplay) return null;
  if (uplay.proxy) return proxyCheck(uplay);
  // Settings turned the proxy on and the folder's loaders can take it (uplayProxy.planProxy).
  const offerProxy = !!(signals.uplayProxy && signals.uplayProxy.offer);
  // The release's loader forwards to its own crack (RELOADED): no fix fits, only its restore if
  // swapped, or the proxy, which keeps that loader running.
  const shim = forwardingShimParams(uplay);
  if (shim) {
    const proxyOffered = offerProxy && !shim.shimReplaced;
    const actions = shim.shimReplaced ? [ACTION.RESTORE_UPLAY_LOADER] : proxyOffered ? [ACTION.INSTALL_UPLAY_PROXY] : [];
    return check('uplay', LEVEL.FAIL, { params: { ...shim, ...(proxyOffered ? { proxyOffered: true } : {}) }, blocking: true, actions });
  }
  // A Uplay loader in the folder doesn't mean the Uplay layer serves achievements: a crack loader
  // (ALI213, OnlineFix, TENOKE...) may already be doing that, making Uplay unused rather than broken.
  const servedBy = signals.crackLoader && signals.crackLoader.name;
  if (servedBy) {
    return check('uplay', LEVEL.INFO, { params: { servedBy, ...(uplay.mapping ? { steamAppid: String(uplay.mapping.steam_appid || ''), steamName: String(uplay.mapping.steam_name || '') } : {}) } });
  }
  const mappingParams = uplay.mapping
    ? {
        steamAppid: String(uplay.mapping.steam_appid || ''),
        steamName: String(uplay.mapping.steam_name || ''),
        mappingMode: uplay.mapping.manual ? 'manual' : uplay.mapping.automatic ? 'automatic' : 'built-in',
      }
    : {};
  /*
    Kept outside REPAIRABLE_UPLAY_CODES since a game that never asked the loader for anything isn't
    broken; this writes one reversible ini key instead of being offered unconditionally.

    Which of the two actions is offered follows the key that is actually on disk, so the button says
    what pressing it does. One action that flipped meaning silently read as if the last press had not
    registered: it still said "Enable" over a game whose ticket was already written.
  */
  const ticketCodes = new Set((uplay.issues || []).map((issue) => issue && issue.code));
  // What the row has to SAY about the setting, so a green row that suddenly grew a "turn it off"
  // button explains itself instead of looking like a leftover.
  const ticketState = ticketCodes.has('SESSION_TICKET_PENDING')
    ? 'pending'
    : ticketCodes.has('SESSION_TICKET_NO_EFFECT')
      ? 'no-effect'
      : ticketCodes.has('SESSION_TICKET_UNSUPPORTED')
        ? 'unsupported'
        : '';
  const ticketAction = ticketCodes.has('NO_SESSION_TICKET') ? ACTION.REPAIR_UPLAY_TICKET : ticketState ? ACTION.REMOVE_UPLAY_TICKET : null;
  const withTicketFix = (actions) => (ticketAction ? [...actions, ticketAction] : actions);
  const ticketParams = ticketState ? { ticket: ticketState } : {};

  const errors = issuesAtLevel(uplay, 'error');
  if (errors.length > 0) {
    // NO_STEAM_MAPPING is repairable interactively: the shared transaction tries the automatic
    // resolver first, then the validated manual picker, same recovery path as the context menu.
    const repairs = errors.some((issue) => REPAIRABLE_UPLAY_CODES.has(issue.code)) ? [ACTION.REPAIR_UPLAY] : [];
    // A broken setup the fix cannot or did not mend: the proxy is the other way, beside the repair.
    const actions = withTicketFix(offerProxy ? [...repairs, ACTION.INSTALL_UPLAY_PROXY] : repairs);
    return check('uplay', LEVEL.FAIL, {
      params: { topics: issueTopics(errors), ...mappingParams, ...ticketParams },
      blocking: !uplay.mapping,
      actions,
    });
  }
  const warnings = issuesAtLevel(uplay, 'warning');
  if (warnings.length > 0) {
    const actions = withTicketFix(warnings.some((issue) => REPAIRABLE_UPLAY_CODES.has(issue.code)) ? [ACTION.REPAIR_UPLAY] : []);
    return check('uplay', LEVEL.WARN, { params: { topics: issueTopics(warnings), ...mappingParams, ...ticketParams }, actions });
  }
  return check('uplay', LEVEL.OK, { params: { ...mappingParams, ...ticketParams }, actions: withTicketFix([]) });
}

// Has anything actually been unlocked or recorded yet: "has progress data" vs "has nowhere to
// read progress from" is the distinction that matters - a genuine 0% game is not a fault.
function progressCheck(signals) {
  // Nothing to unlock, so "nothing unlocked yet" is not a sentence worth printing. Nor with nothing
  // that could record an unlock: the emulator row already says so.
  if (hasNoAchievements(signals) || noUnlockSource(signals)) return null;
  const unlocked = num(signals.achievements && signals.achievements.unlocked);
  const save = signals.goldberg && signals.goldberg.save;
  const uplaySave = signals.uplay && signals.uplay.save;

  /*
    A save AW Next seeded itself and nothing has written to since is not a save: it is the locked
    placeholder the fix leaves behind. Counting it as one turned "nothing is recording unlocks" into
    a calm "nothing unlocked yet", which is exactly the wrong sentence for a setup the game never
    loads (goldberg.inspectSaveState sets the flag).
  */
  const written = !!(save && save.exists && !save.seeded);

  if (unlocked > 0) return check('progress', LEVEL.OK, { params: { unlocked } });
  if (written && num(save.earned) > 0) return check('progress', LEVEL.OK, { params: { unlocked: num(save.earned) } });
  if (uplaySave && uplaySave.exists && num(uplaySave.earned) > 0) return check('progress', LEVEL.OK, { params: { unlocked: num(uplaySave.earned) } });
  if (written) return check('progress', LEVEL.INFO, { params: { type: save.type || '' } });
  /*
    The placeholder only means something once the game has run on it. Right after a setup or a
    repair nothing could have been written yet, and a warning there reads as a fault in the fix
    that was just applied. lastPlayed is in seconds, seededAt in milliseconds.
  */
  const lastPlayedMs = num(signals.playtime && signals.playtime.lastPlayed) * 1000;
  if (save && save.exists && save.seeded && num(save.seededAt) > 0) {
    if (lastPlayedMs <= num(save.seededAt)) return check('progress', LEVEL.INFO, {});
  }
  // Same with no save at all: a game last run before its emulator was put in place could not have
  // written one through it (setupAt is the newest emulator dll's timestamp, in ms).
  const setupAt = num(signals.goldberg && signals.goldberg.setupAt);
  if (!(save && save.exists) && setupAt > 0 && lastPlayedMs <= setupAt) return check('progress', LEVEL.INFO, {});
  // Only warn when the save location is actually known and empty. Without a diagnosed setup there
  // is nowhere to have looked, so "no progress" is just a game with no progress.
  // A crack that serves the game keeps its own saves, so an empty GBE save says nothing about it.
  // ColdClient is GBE underneath and does write one.
  const servedByCrack =
    signals.goldberg && signals.goldberg.loader !== 'ColdClient' && (signals.goldberg.issues || []).some((issue) => issue && issue.code === 'SERVED_BY_LOADER');
  if (signals.emulated && signals.goldberg && signals.goldberg.steamSettings && !servedByCrack) return check('progress', LEVEL.WARN, {});
  return check('progress', LEVEL.INFO, {});
}

/*
  Progress counters ("37/50") for a save that keeps its stats apart from its unlocks (CODEX, RUNE,
  OnlineFix, GBE's stats folder). Shown only when that save has stats: every other game either
  stores progress itself or has none. A missing table is not a fault, so it is INFO with the fetch
  offered.
*/
function countersCheck(signals) {
  if (hasNoAchievements(signals)) return null;
  const counters = signals.counters;
  if (!counters || num(counters.stats) <= 0) return null;
  const params = { stats: num(counters.stats), count: num(counters.count), source: counters.source || '' };
  if (counters.source && params.count > 0) return check('counters', LEVEL.OK, { params });
  // Steam itself says no achievement has a counter: nothing is missing, and nothing to fetch.
  if (counters.official === 0) return check('counters', LEVEL.OK, { params: { ...params, none: true } });
  if (num(counters.official) > 0) params.official = num(counters.official);
  return check('counters', LEVEL.INFO, { params, actions: counters.canFetch ? [ACTION.FETCH_PROGRESS] : [] });
}

// The Watchdog also matches "<name>-Win64-Shipping.exe" on a "<name>.exe" row (seed.binaryMatchesProcess).
function sameBinary(file, binary) {
  const a = String(file).toLowerCase();
  const b = String(binary).toLowerCase();
  return a === b || a === b.replace(/\.exe$/, '-win64-shipping.exe');
}

// Live tracking means the watchdog's process monitor matched a running binary; console emulators
// and official platform libraries use their own watchers, so a missing entry there is normal.
function trackingCheck(signals) {
  // The process monitor exists to catch unlocks. With no achievement to catch, a game missing from
  // the index is not a gap, and playtime alone has never been worth a warning row.
  if (hasNoAchievements(signals)) return null;
  const launchLog = bootLogOf(signals.source);
  if (launchLog) return { ...check('tracking', LEVEL.OK, { params: { binary: launchLog } }), trailing: true };
  if (signals.processTracking === false) return null;
  const tracking = signals.tracking || {};
  // AW Next picks the executable by itself and cannot always tell which is right, so a game that is
  // watched can still be watched on the wrong file: the manual picker stays reachable, but last.
  if (tracking.indexed && tracking.binary) {
    // The executable set for this game and the one watched differ (#193). On purpose for a launcher
    // that hands over to the game; otherwise the index is stale and "Watch this game" re-seeds it.
    const configured = signals.exe && signals.exeExists ? baseName(signals.exe) : '';
    if (configured && !sameBinary(configured, tracking.binary)) {
      const params = { binary: tracking.binary, configured };
      if (startsGame(configured, tracking.binary)) return { ...check('tracking', LEVEL.INFO, { params: { ...params, launcher: true }, actions: [ACTION.CHOOSE_EXE] }), trailing: true };
      return check('tracking', LEVEL.WARN, { params, actions: [ACTION.START_TRACKING, ACTION.CHOOSE_EXE] });
    }
    return { ...check('tracking', LEVEL.OK, { params: { binary: tracking.binary }, actions: [ACTION.CHOOSE_EXE] }), trailing: true };
  }
  if (signals.exe && signals.exeExists) return check('tracking', LEVEL.WARN, { actions: [ACTION.START_TRACKING] });
  return check('tracking', LEVEL.WARN, { actions: [ACTION.CHOOSE_EXE] });
}

// `effective` records what actually carried a delivered notification (transport/reason/outcome),
// distinct from the configured `transport`, so the row can say "via the Windows fallback".
function notificationCheck(signals) {
  // Nothing can ever be announced for a game that publishes no achievements.
  if (hasNoAchievements(signals)) return null;
  const notifications = signals.notifications || {};
  const effective = notifications.effective || null;
  const params = { transport: notifications.transport || '' };
  if (effective) {
    params.effective = effective.transport || '';
    params.effectiveReason = effective.reason || '';
    params.outcome = effective.outcome || 'delivered';
    // "It worked, but not through the transport you picked" is a decision, not a wording choice, so
    // it belongs here: the renderer must not have to compare transport ids to phrase a sentence.
    params.fallbackActive = params.outcome === 'fallback' || (!!params.effective && params.effective !== params.transport);
  }

  if (notifications.progressMuted) {
    return check('notifications', LEVEL.INFO, { params, actions: [ACTION.UNMUTE_PROGRESS, ACTION.TEST_NOTIFICATION] });
  }
  // The send failed, or Windows kept the toast in the notification centre while the game was on
  // screen (#126): either way the player saw nothing, which is a fault rather than a routing detail.
  if (effective && (effective.outcome === 'failed' || effective.outcome === 'suppressed')) {
    return check('notifications', LEVEL.WARN, { params, actions: [ACTION.TEST_NOTIFICATION] });
  }
  // Steam shows its own popup; AW Next adds one only with "Steam client games" on.
  if (signals.steamClientServed && notifications.steamClient === false) {
    return check('notifications', LEVEL.INFO, { params: { ...params, steamClientOff: true }, actions: [ACTION.TEST_NOTIFICATION] });
  }
  return check('notifications', LEVEL.OK, { params, actions: [ACTION.TEST_NOTIFICATION] });
}

/*
  The Nemirtingas Epic emulator (#112). Only a SavePath other than "appdata" is a fault: the saves
  then never reach the folder AW Next reads. The Epic launch arguments are an informational offer
  while the emulator has saved nothing for the game, since only some EOS games need them, and the
  overlay plugin is a reminder.
*/
function nemirtingasCheck(signals) {
  const report = signals.nemirtingasEpic;
  if (!report) return null;
  const params = { problem: report.problem || '', hint: report.hint || '', overlay: !!report.overlay };
  if (report.problem) return check('nemirtingas', LEVEL.WARN, { params });
  if (report.hint === 'launch-args') return check('nemirtingas', LEVEL.INFO, { params, actions: [ACTION.SET_EPIC_ARGS] });
  return check('nemirtingas', report.overlay ? LEVEL.INFO : LEVEL.OK, { params });
}

// The Uplay row that only names the loader serving the game repeats the emulator row naming the same
// one: both are titled "Emulator setup", so the panel showed two identical cards.
function repeatsEmulatorRow(uplay, emulator) {
  const servedBy = uplay && uplay.params && uplay.params.servedBy;
  return !!servedBy && !!emulator && !!emulator.params && emulator.params.servedBy === servedBy;
}

function buildChecks(signals) {
  const emulator = emulatorCheck(signals);
  const uplay = uplayCheck(signals);
  return [
    installCheck(signals),
    executableCheck(signals),
    identityCheck(signals),
    achievementDataCheck(signals),
    nemirtingasCheck(signals),
    emulator,
    readinessCheck(signals),
    repeatsEmulatorRow(uplay, emulator) ? null : uplay,
    progressCheck(signals),
    countersCheck(signals),
    trackingCheck(signals),
    notificationCheck(signals),
  ].filter(Boolean);
}

function byId(checks, id) {
  return checks.find((entry) => entry.id === id) || null;
}

// The one sentence a user reads first, ordered by what blocks unlocks earliest so the explanation
// names the root cause rather than a downstream symptom.
function explain(state, checks, signals) {
  const install = byId(checks, 'install');
  const data = byId(checks, 'achievement-data');
  const emulator = byId(checks, 'emulator');
  const uplay = byId(checks, 'uplay');
  const progress = byId(checks, 'progress');
  const tracking = byId(checks, 'tracking');
  const notifications = byId(checks, 'notifications');

  if (install && install.level === LEVEL.FAIL) {
    return { reason: signals.gameDir ? 'install-gone' : 'not-installed', params: install.params };
  }
  // Outranks every setup sentence below: there is no achievement to track, so nothing downstream
  // can be a fault. Only the install rows above still matter, since a missing folder is one.
  if (hasNoAchievements(signals)) return { reason: 'no-achievements', params: {} };
  // Before any sentence pointing at a fix: on this release every fix would stop the game starting.
  if (uplay && uplay.params && uplay.params.forwardingShim) {
    const reason = uplay.params.shimReplaced ? 'uplay-forwarding-shim-replaced' : uplay.params.proxyOffered ? 'uplay-forwarding-shim-proxy' : 'uplay-forwarding-shim';
    return { reason, params: uplay.params };
  }
  // Nothing below can change it: the game never hands its unlocks to the emulator at all.
  if (emulator && emulator.params && emulator.params.serverAwarded) return { reason: 'server-awarded', params: emulator.params };
  if (emulator && emulator.params && emulator.params.spacewar) return { reason: 'spacewar', params: emulator.params };
  if (emulator && emulator.params && emulator.params.unlockMod) return { reason: 'needs-unlock-mod', params: emulator.params };
  if (emulator && emulator.params && emulator.params.gogCopy) return { reason: 'gog-copy-steam-emulator', params: emulator.params };
  // A Ubisoft game is pointed at the Ubisoft fix, never at the Steam emulator those sentences name.
  if (emulator && emulator.params && emulator.params.noRecord) {
    return { reason: emulator.params.ubisoftRuntime ? 'emulator-runtime-ubisoft' : 'crack-keeps-no-record', params: emulator.params };
  }
  if (data && data.level === LEVEL.FAIL && data.blocking) return { reason: 'no-achievement-data', params: data.params };
  // Before "the emulator is missing": it is there, the game just never loads it.
  if (emulator && emulator.params && emulator.params.stillServedBy) return { reason: 'switch-not-loaded', params: emulator.params };
  // Only a blocking emulator failure means "there is no emulator here"; a report that merely
  // carries schema or config errors is explained by the check that owns those instead.
  if (emulator && emulator.level === LEVEL.FAIL && emulator.blocking) {
    // The runtime is present, it just belongs to another crack - a different sentence from "the
    // emulator file is missing", and a different thing for the user to decide.
    if (emulator.params && emulator.params.ubisoftRuntime) return { reason: 'emulator-runtime-ubisoft', params: emulator.params };
    if (emulator.params && emulator.params.foreignRuntime) return { reason: 'emulator-runtime-foreign', params: emulator.params };
    const canInstall = emulator.actions.includes(ACTION.INSTALL_RUNTIME);
    return { reason: canInstall ? 'emulator-runtime-missing' : 'emulator-missing', params: emulator.params };
  }
  // The emulator is there but its files cannot work: before any sentence about data or progress.
  const readiness = byId(checks, 'readiness');
  if (readiness && (readiness.level === LEVEL.FAIL || readiness.level === LEVEL.WARN)) return { reason: 'emulator-files', params: readiness.params };
  if (uplay && uplay.level === LEVEL.FAIL && uplay.params.proxy) return { reason: 'uplay-proxy-broken', params: uplay.params };
  if (uplay && uplay.level === LEVEL.FAIL) return { reason: 'uplay-broken', params: uplay.params };
  if (data && data.level === LEVEL.FAIL) return { reason: 'achievement-data-incomplete', params: data.params };
  const nemirtingas = byId(checks, 'nemirtingas');
  if (nemirtingas && nemirtingas.level === LEVEL.WARN) return { reason: 'nemirtingas-setup', params: nemirtingas.params };
  // The loader would start nothing, the wrong program, or announce another game: before any file topic.
  if (emulator && emulator.params && emulator.params.coldClient) return { reason: 'coldclient-setup', params: emulator.params };
  // A wrong appid outranks "nothing unlocked yet" below, since it's the actual reason: the
  // emulator announces one game and AW Next watches another.
  if (emulator && emulator.params && emulator.params.appidExpected) return { reason: 'appid-mismatch', params: emulator.params };
  // Before "records nothing": the crack is not the one running, so blaming it sends the user wrong.
  if (emulator && emulator.params && emulator.params.replacedBy) return { reason: 'crack-runtime-replaced', params: emulator.params };
  // A named cause for "nothing recorded", so it outranks the vaguer sentences below.
  if (emulator && emulator.params && emulator.params.offline) return { reason: 'emulator-offline', params: emulator.params };
  // A named cause for "nothing recorded" with its own one-click fix; before REFramework ran it is only a note.
  const reframework = emulator && emulator.params && emulator.params.reframework;
  if (reframework === 'missing' || reframework === 'stale') return { reason: 'reframework-hides-settings', params: emulator.params };
  // Before "records nothing": a named cause with a fix that keeps the crack.
  if (emulator && emulator.params && emulator.params.emptyList) return { reason: 'rune-empty-list', params: emulator.params };
  if (emulator && emulator.params && emulator.params.stalled) {
    return { reason: emulator.params.ubisoftRuntime ? 'emulator-runtime-ubisoft' : 'crack-records-nothing', params: emulator.params };
  }
  // The signature case: everything needed is present, nothing has been recorded yet. Say where the
  // fault is likely to be, because "no notifications appeared" is the usual misread.
  if (progress && progress.level === LEVEL.WARN) return { reason: 'no-progress-yet', params: progress.params };
  // Only icons missing: every unlock is still seen, so the "unlocks would be missed" sentence is wrong.
  if (data && data.level === LEVEL.WARN && data.params && data.params.missingIcons) return { reason: 'achievement-icons-missing', params: data.params };
  if (data && data.level === LEVEL.WARN) return { reason: 'achievement-data-incomplete', params: data.params };
  if (emulator && (emulator.level === LEVEL.WARN || emulator.level === LEVEL.FAIL)) return { reason: 'emulator-partial', params: emulator.params };
  // Reading unlocks out of a save folder without knowing where the game lives is a real state, and
  // a common one for cracked games. Saying "nothing unlocked yet" here would contradict the chip.
  if (install && install.level === LEVEL.WARN) return { reason: 'install-unknown', params: install.params };
  if (tracking && tracking.level === LEVEL.WARN) return { reason: tracking.params.configured ? 'tracking-mismatch' : 'not-watched', params: tracking.params };
  if (state === STATE.PLAYTIME_ONLY) return { reason: 'playtime-only', params: {} };
  // Everything is set up and unlocks are being seen - the last one just could not be announced.
  if (notifications && notifications.level === LEVEL.WARN) {
    return { reason: notifications.params.outcome === 'suppressed' ? 'notification-suppressed' : 'notification-failed', params: notifications.params };
  }
  if (notifications && notifications.level === LEVEL.INFO) return { reason: 'progress-muted', params: notifications.params };
  if (progress && progress.level === LEVEL.INFO) return { reason: 'nothing-unlocked-yet', params: progress.params };
  if (state === STATE.READY) return { reason: 'ready', params: {} };
  return { reason: 'attention', params: {} };
}

function deriveState(checks, signals = {}) {
  if (checks.some((entry) => entry.blocking && entry.level === LEVEL.FAIL)) return STATE.NOT_TRACKING;
  /*
    The state answers "are this game's achievements being tracked". A game that publishes none is
    never at fault, whatever the rows above say about an executable AW could not place or a folder
    somebody set up for nothing: play time is all there is to follow, which is not "Ready" either.
  */
  if (hasNoAchievements(signals)) return STATE.PLAYTIME_ONLY;
  if (checks.some((entry) => entry.level === LEVEL.FAIL || entry.level === LEVEL.WARN)) return STATE.ATTENTION;
  if (noUnlockSource(signals)) return STATE.PLAYTIME_ONLY;
  return STATE.READY;
}

// Everything the Technical details block shows, kept as raw values (paths, counts, issue codes
// and messages) so a bug report can be assembled from this alone.
function buildTechnical(signals) {
  const goldberg = signals.goldberg;
  const uplay = signals.uplay;
  return {
    appid: signals.appid != null ? String(signals.appid) : '',
    steamAppid: signals.steamappid ? String(signals.steamappid) : '',
    name: signals.name || '',
    source: signals.source || '',
    system: signals.system || '',
    installed: !!signals.installed,
    gameDir: signals.gameDir || '',
    gameDirExists: !!signals.gameDirExists,
    exe: signals.exe || '',
    exeExists: !!signals.exeExists,
    achievements: {
      total: num(signals.achievements && signals.achievements.total),
      unlocked: num(signals.achievements && signals.achievements.unlocked),
    },
    emulated: !!signals.emulated,
    // When the achievement list was last re-read from Steam (steam.js descBackfilledAt, every 3
    // days). 0 means never checked, which is a different answer from "checked and unchanged".
    achievementsCheckedAt: num(signals.achievementsCheckedAt),
    processTracking: signals.processTracking !== false,
    saveSources: Array.isArray(signals.saveSources) ? signals.saveSources : [],
    goldberg: goldberg
      ? {
          emulator: goldberg.emulator || 'none',
          steamSettings: goldberg.steamSettings || '',
          dllCount: num(goldberg.dllCount),
          // The folders behind that count, and whether steam_settings is in one of them: a report
          // that only said "2 dlls" could not distinguish a working layout from an unread one.
          dllDirs: Array.isArray(goldberg.dllDirs) ? goldberg.dllDirs : [],
          // Packaged Unreal builds only: the folder the engine loads steam_api from, which is not
          // under the game folder at all when the library anchored the game on its project folder.
          engineDllDirs: Array.isArray(goldberg.engineDllDirs) ? goldberg.engineDllDirs : [],
          // The renamed GBE build a proxy dll loads while Valve's steam_api stays untouched.
          proxiedRuntimes: Array.isArray(goldberg.proxiedRuntimes) ? goldberg.proxiedRuntimes : [],
          // One entry per steam_api dll on disk, saying which build it is (gbeInstaller
          // .describeRuntimeDlls). "awBuild: false" on the engine's own copy is the whole answer
          // when a repaired game still records nothing, and no other field can carry it.
          runtimeDlls: Array.isArray(goldberg.runtimeDlls) ? goldberg.runtimeDlls : [],
          settingsBesideDll: goldberg.settingsBesideDll === undefined ? null : goldberg.settingsBesideDll,
          localSaveDir: goldberg.localSaveDir || '',
          expected: goldberg.achievements ? goldberg.achievements.expected : null,
          found: num(goldberg.achievements && goldberg.achievements.found),
          missing: ((goldberg.achievements && goldberg.achievements.missing) || []).length,
          missingIcons: ((goldberg.achievements && goldberg.achievements.missingIcons) || []).length,
          save: goldberg.save || null,
          issues: (goldberg.issues || []).map((issue) => ({ level: issue.level, code: issue.code, message: issue.message })),
        }
      : null,
    uplay: uplay
      ? {
          dll: uplay.dll || null,
          loader: uplay.loader || null,
          forwardingShim: uplay.forwardingShim || null,
          proxy: uplay.proxy || null,
          iniFile: uplay.iniFile || '',
          mapping: uplay.mapping || null,
          saveDirs: uplay.saveDirs || [],
          save: uplay.save || null,
          issues: (uplay.issues || []).map((issue) => ({ level: issue.level, code: issue.code, message: issue.message })),
        }
      : null,
    readiness: Array.isArray(signals.readiness) ? signals.readiness : [],
    coldClient: signals.crackLoader && signals.crackLoader.coldClient ? { ...signals.crackLoader.coldClient } : null,
    tracking: signals.tracking || { indexed: false, binary: '' },
    counters: signals.counters || null,
    notifications: signals.notifications || {},
    playtime: signals.playtime || { total: 0, lastPlayed: 0 },
  };
}

/*
  What one row says, as a key the player can ignore (#160). It holds the level and the params, so
  ignoring "these icons are missing" never also hides a different fault the same row raises later.
*/
function checkSignature(entry) {
  return `${entry.id}:${entry.level}:${JSON.stringify(entry.params || {})}`;
}

// A row the player ignored reads as fine and offers nothing, and keeps what it said for the panel.
function applyIgnored(checks, ignored) {
  const keys = new Set(Array.isArray(ignored) ? ignored : []);
  if (keys.size === 0) return checks;
  return checks.map((entry) => {
    if ((entry.level !== LEVEL.FAIL && entry.level !== LEVEL.WARN) || !keys.has(checkSignature(entry))) return entry;
    return { ...entry, level: LEVEL.OK, ignored: true, ignoredLevel: entry.level, blocking: false, actions: [], ignoredActions: entry.actions };
  });
}

// signals: see buildTechnical() for the full accepted shape. Every field is optional; a game the
// app knows almost nothing about still produces a usable report.
function deriveHealth(signals = {}) {
  const checks = applyIgnored(buildChecks(signals), signals.ignored);
  const state = deriveState(checks, signals);
  const { reason, params } = explain(state, checks, signals);

  // Offer each action once, in the order the checks raised it, so the primary fix for the reported
  // problem is always the first button.
  // A `trailing` row only offers an optional change, so what it offers never leads the buttons.
  const actions = [];
  for (const entry of checks.filter((row) => !row.trailing).concat(checks.filter((row) => row.trailing))) {
    // An ignored row stays silent unless the explanation still speaks of it: then its fix stays too.
    const offered = entry.ignored && entry.params === params ? entry.ignoredActions : entry.actions;
    for (const action of offered) if (!actions.includes(action)) actions.push(action);
  }

  return { state, reason, params, checks, actions, technical: buildTechnical(signals) };
}

/*
  The tile dot, from what a library scan already knows (the panel's full report replaces it once
  opened); lives here so both halves of "what colour is this game" are in one tested place. A
  Uplay R1/R2 game has no steam_api dll by design, so it needs its own marking or gets no dot.
*/
function hasDot(game) {
  const record = game && typeof game === 'object' ? game : {};
  // A game Steam says has no achievements gets no dot: there is no state to report and no repair
  // to offer, and any colour there reads as a verdict on a setup that was never needed.
  if (record.achievement && record.achievement.none) return false;
  return typeof record.hasSteamApiDll === 'boolean' || !!record.uplayR2 || record.system === 'uplay';
}

function scannedState(game) {
  const record = game && typeof game === 'object' ? game : {};
  if (record.achievement && record.achievement.none) return STATE.PLAYTIME_ONLY;
  const total = num(record.achievement && record.achievement.total);
  if (record.uplayR2 || record.system === 'uplay') {
    // uplayHealthy is set by the scan only after diagnosing the loader/config; absent means "not
    // looked at", a different answer from "broken".
    if (record.uplayHealthy === false) return STATE.NOT_TRACKING;
    if (record.uplayHealthy === true && total > 0) return STATE.READY;
    return STATE.ATTENTION;
  }
  // The scan's half of noUnlockSource(): it set noUnlockSource on a hand-added card whose folder
  // holds no emulator, crack or steam_settings. Without it the dot went green, then grey.
  const readsSave = !!record.dataPath || (Array.isArray(record.dataPaths) && record.dataPaths.length > 0);
  if (record.manual && record.noUnlockSource === true && total > 0 && !readsSave && num(record.achievement.unlocked) === 0) return STATE.PLAYTIME_ONLY;
  if (!record.hasSteamApiDll) return STATE.NOT_TRACKING;
  if (record.unconfigured || total <= 0) return STATE.ATTENTION;
  return STATE.READY;
}

// Console emulators keep their trophies with the emulator; 'uplay' is a PC launcher, not a console.
function isConsoleRecord(record) {
  const system = String(record.system || '');
  return !!system && system !== 'uplay';
}

/*
  The dot of a game that is not an official purchase, or null for none. `reported` is the full
  report's state once one exists. A game not installed, or with no achievements, has nothing on this
  PC to judge, so it gets no dot rather than the report's "install folder unknown" orange.
*/
function dotState(game, reported) {
  const record = game && typeof game === 'object' ? game : {};
  if ((record.achievement && record.achievement.none) || !record.installed) return null;
  const total = num(record.achievement && record.achievement.total);
  if (isConsoleRecord(record)) return total > 0 ? STATE.READY : STATE.ATTENTION;
  if (reported) return reported;
  if (hasDot(record)) return scannedState(record);
  return total > 0 ? STATE.READY : STATE.ATTENTION;
}

// Whether the full report can change the dot: dotState() ignores it everywhere else.
function needsFullReport(game) {
  const record = game && typeof game === 'object' ? game : {};
  return !(record.achievement && record.achievement.none) && !isConsoleRecord(record) && !!record.installed;
}

// Orange or red: the states the library's "Needs attention" view lists. Playtime only is a choice.
function isAttentionState(state) {
  return state === STATE.ATTENTION || state === STATE.NOT_TRACKING;
}

// Whether the game's dot asks for a look, by the same rule as the dot itself (dotState).
function needsAttention(game, reported) {
  return isAttentionState(dotState(game, reported));
}

// The files whose dates say when the emulator was put in place. A release that loads GBE's
// steamclient through version.dll leaves Valve's steam_api untouched, so that one alone dated
// every such setup to the game's release and flagged it before it was ever played (#167).
function setupFiles(steamApiDlls, proxiedRuntimes) {
  const files = [...(steamApiDlls || [])];
  for (const entry of proxiedRuntimes || []) {
    if (entry && entry.runtime) files.push(entry.runtime);
    if (entry && entry.loadedBy) files.push(entry.loadedBy);
  }
  return files;
}

// The page OPEN_MOD_PAGE opens, by the game's Steam appid.
function unlockModUrl(steamappid) {
  const mod = UNLOCK_MODS.get(String(steamappid));
  return mod ? mod.url : '';
}

module.exports = {
  unlockModUrl,
  deriveHealth,
  hasEmulatorSetup,
  setupFiles,
  checkSignature,
  issueTopics,
  hasDot,
  scannedState,
  dotState,
  needsFullReport,
  isAttentionState,
  needsAttention,
  STATE,
  LEVEL,
  ACTION,
  ISSUE_TOPIC,
  REPAIRABLE_GOLDBERG_CODES,
  SCHEMA_CODES,
  CONFIG_CODES,
  CONFIG_NOTE_CODES,
  REPAIRABLE_UPLAY_CODES,
};
