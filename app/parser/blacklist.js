'use strict';

const path = require('path');
const fs = require('fs');
const { crc32 } = require('../util/crc32.js');
const { gameIndexFile } = require('../util/dataLayout.js');
const { writeFileAtomicSync, readStoreSync, readJsonStoreSync, quarantineCorruptFile } = require('../util/replaceFile.js');

let debug;
let exclusionFile;
const builtinExclude = [
  480, //Space War
  753, //Steam Config
  250820, //SteamVR
  228980, //Steamworks Common Redistributables
  431960, //Wallpaper Engine (background utility; subprocesses should never count as game time)
];
// The ids the user hid, a plain JSON array; the Watchdog's playtime monitor reads it too.
const exclusionFileIn = (userDataPath) => path.join(userDataPath, 'cfg', 'exclusion.db');

module.exports.initDebug = ({ isDev, userDataPath }) => {
  exclusionFile = exclusionFileIn(userDataPath);
  debug = new (require('../util/logger'))({
    console: isDev || false,
    file: path.join(userDataPath, 'logs/blacklist.log'),
  });
};

/*
  DLC, demos and tools are filtered at discovery from Steam's own local catalogue
  (parser/steamAppInfo.js reads appcache/appinfo.vdf or its v42 shards), which is offline, keyless
  and complete. This list is now only the handful of Steam utility appids plus whatever the user
  hid by hand; the remote bogus list it used to merge lived on a host that no longer resolves, and
  asking for it cost a failed lookup on every discovery.
*/
function excludedIds() {
  let exclude = [
    ...builtinExclude,
  ];

  try {
    let userExclusion = JSON.parse(readStoreSync(exclusionFile, 'utf8'));
    const aliases = readAliasesQuietly();
    const aliasIds = userExclusion.flatMap((id) => aliases[String(id)] || []);
    exclude = [...new Set([...exclude, ...userExclusion, ...aliasIds])];
  } catch {}

  return exclude;
}

module.exports.get = async () => excludedIds();
// For the window's first paint, which draws the stored library before anything is awaited.
module.exports.getSync = excludedIds;

/*
  The other ids a removed tile was built from (a merged Xbox or Ubisoft listing, the local id of its
  install folder), kept apart from exclusion.db so the Settings manager still shows one row per game
  and restoring it brings all of them back.
*/
const aliasesFile = () => path.join(path.dirname(exclusionFile), 'exclusion-aliases.json');

// Absent or corrupt (moved aside) reads as empty; any other error throws, so a locked file is never
// rewritten from nothing.
function readStore(file, empty) {
  try {
    return JSON.parse(readStoreSync(file, 'utf8'));
  } catch (err) {
    if (err instanceof SyntaxError) quarantineCorruptFile(file);
    else if (!err || err.code !== 'ENOENT') throw err;
    return empty;
  }
}

function readAliases() {
  const parsed = readStore(aliasesFile(), {});
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
}

// For readers that only filter: a locked file must not hide the whole exclusion list.
function readAliasesQuietly() {
  try {
    return readAliases();
  } catch {
    return {};
  }
}

const readExclusion = () => readStore(exclusionFile, []);

function writeAliases(aliases) {
  writeFileAtomicSync(aliasesFile(), JSON.stringify(aliases, null, 2));
}

function writeExclusion(list) {
  writeFileAtomicSync(exclusionFile, JSON.stringify(list, null, 2));
}

// An install folder is named `local-<crc32>` while no appid is known for it, from either spelling
// of the path the scanners use.
function localIdsOf(dir) {
  const value = typeof dir === 'string' ? dir.trim() : '';
  if (!value) return [];
  return [...new Set([localIdFor(value), localIdFor(path.resolve(value))])];
}

// Every id a discovery record or a library game can be known by. `claimsFolder` tells the records that
// name their game themselves: the bare entry removed for their folder was another tile, not them.
function idsOf(entry, claimsFolder = () => false) {
  if (!entry || entry.appid == null) return [];
  const ids = [String(entry.appid)];
  if (Array.isArray(entry.otherIds)) ids.push(...entry.otherIds.map(String));
  if (entry.data && typeof entry.data === 'object' && !claimsFolder(entry)) ids.push(...localIdsOf(entry.data.gameDir));
  return ids;
}

// The ids of the records a tile was built from, other than its own: stored with its removal.
module.exports.otherIdsOf = (ownId, records, claimsFolder) => {
  const own = String(ownId);
  const ids = new Set();
  for (const record of Array.isArray(records) ? records : []) {
    for (const id of idsOf(record, claimsFolder)) if (id !== own) ids.add(id);
  }
  return [...ids];
};

// The one test every way into the library applies: true when any id of the entry was removed.
module.exports.excludes = (excludeList, claimsFolder) => {
  const excluded = new Set((Array.isArray(excludeList) ? excludeList : []).map(String));
  return (entry) => idsOf(entry, claimsFolder).some((id) => excluded.has(id));
};

// Human-readable names for user-blacklisted appids, kept in a sidecar so exclusion.db stays a plain
// id array (back-compat with every existing install). Best-effort only - a missing name renders as
// the bare appid in the Settings manager.
const namesFile = () => path.join(path.dirname(exclusionFile), 'exclusion-names.json');

// Marks names that stand in for a file another program holds: never saved over it.
const UNREAD = Symbol('unread');

function readNames() {
  try {
    const parsed = readJsonStoreSync(namesFile());
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (e) {
    return { [UNREAD]: true };
  }
}

function writeNames(names) {
  if (names[UNREAD]) return;
  try {
    writeFileAtomicSync(namesFile(), JSON.stringify(names, null, 2));
  } catch (e) {
    /* names are cosmetic - never fail the caller */
  }
}

module.exports.reset = async () => {
  writeExclusion([]);
  writeNames({});
  writeAliases({});
};

// The app's own index of every game it has seen (cfg/gameIndex.json). This is the only local source
// that covers non-Steam ids - `local-…`, Uplay, Xbox - which is exactly what the blacklist is full
// of, and it already carries the display name the library showed.
function lookupGameIndexName(userDataRoot, id) {
  try {
    const rows = JSON.parse(fs.readFileSync(gameIndexFile(userDataRoot), 'utf8'));
    if (!Array.isArray(rows)) return '';
    const hit = rows.find((row) => row && String(row.appid ?? '').trim() === id && String(row.name ?? '').trim());
    return hit ? String(hit.name).trim() : '';
  } catch {
    return '';
  }
}

// Unconfigured installs get a synthetic `local-<crc32 of the install folder>` id, so a hidden entry
// can be found again by recomputing the hash over the scanned roots.
const LOCAL_ID_MAX_DEPTH = 4; // matches the scanner's own walk limit
const LOCAL_ID_MAX_DIRS = 6000; // safety valve for a pathological root (a huge Desktop tree)

function localInstallRoots(cfgDir) {
  const roots = [];
  const add = (dir) => {
    const value = String(dir || '').trim();
    if (value && !roots.some((r) => r.toLowerCase() === value.toLowerCase())) roots.push(value);
  };
  try {
    const configured = JSON.parse(fs.readFileSync(path.join(cfgDir, 'librarydirs.db'), 'utf8'));
    if (Array.isArray(configured)) {
      configured.forEach((entry) => {
        if (typeof entry === 'string') add(entry);
        else if (entry && entry.enabled !== false) add(entry.path);
      });
    }
  } catch {
    /* no library folders configured yet */
  }
  return roots;
}

function localIdFor(dir) {
  return 'local-' + (crc32(String(dir).toLowerCase()) >>> 0).toString(16);
}

// id -> folder name for every folder under the scan roots, built at most once per process (keyed by
// cfg dir). Answers every id, including unmatched ones, so an entry with no folder isn't re-walked forever.
const localInstallIndexCache = new Map();

function localInstallIndex(cfgDir) {
  const cacheKey = path.resolve(cfgDir);
  const cached = localInstallIndexCache.get(cacheKey);
  if (cached) return cached;

  const index = new Map();
  let budget = LOCAL_ID_MAX_DIRS;

  const walk = (dir, depth) => {
    if (depth > LOCAL_ID_MAX_DEPTH || budget <= 0) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // unreadable/missing root - just skip it
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (--budget <= 0) return;
      const full = path.join(dir, entry.name);
      if (!index.has(localIdFor(full))) index.set(localIdFor(full), entry.name);
      walk(full, depth + 1);
    }
  };

  for (const root of localInstallRoots(cfgDir)) {
    if (!index.has(localIdFor(root))) index.set(localIdFor(root), path.basename(root));
    walk(root, 1);
  }
  localInstallIndexCache.set(cacheKey, index);
  return index;
}

function resolveLocalInstallName(cfgDir, id) {
  if (!/^local-[0-9a-f]{1,8}$/i.test(id)) return '';
  return localInstallIndex(cfgDir).get(String(id).toLowerCase()) || '';
}

// Forget the cached folder map - the scan roots changed (a library folder was added or removed), so
// an id that could not be resolved before may be resolvable now.
module.exports.forgetLocalInstallIndex = () => localInstallIndexCache.clear();

// Per-game Steam schema caches the app writes for every game it displays; a blacklisted game was
// already listed, so its schema is almost always here, unlike the appList dump which needs GetAppList.
function lookupSchemaCacheName(userDataDir, id) {
  return require(path.join(__dirname, '../util/gameNameCache.js')).lookupSchemaCacheName(userDataDir, id);
}

// Best-effort offline name resolution for entries whose name was never stored. Resolved relative to
// THIS install's userData (dirname(exclusionFile) === cfg/), not the hardcoded APPDATA default.
function resolveNameOffline(appid) {
  const id = String(appid ?? '').trim();
  if (!id) return '';
  const cfgDir = path.dirname(exclusionFile);
  const userDataDir = path.join(cfgDir, '..');
  try {
    const indexed = lookupGameIndexName(userDataDir, id);
    if (indexed) return indexed;
    const cached = lookupSchemaCacheName(userDataDir, id);
    if (cached) return cached;
    const local = resolveLocalInstallName(cfgDir, id);
    if (local) return local;
    if (!/^\d+$/.test(id)) return ''; // only Steam appids appear in the dumps below
    const gameNameCache = require(path.join(__dirname, '../util/gameNameCache.js'));
    return (
      gameNameCache.lookupSteamDbName(id, {
        runtimePath: path.join(cfgDir, 'steamdb.json'),
        fallbackPath: path.join(userDataDir, 'steam_cache', 'schema', 'appList.json'),
      }) || ''
    );
  } catch {
    return '';
  }
}

// Record a name resolved outside this module (the Settings manager falls back to an online Steam
// lookup for ids no local source knows), so the next render is instant and works offline.
module.exports.setName = async (appid, name) => {
  const id = String(appid ?? '').trim();
  const label = String(name || '').trim();
  if (!id || !label) return false;
  const names = readNames();
  if (names[id] === label) return false;
  names[id] = label;
  writeNames(names);
  return true;
};

// User exclusions only (what the Settings blacklist manager shows) - the builtin/server lists are
// not the user's to edit. Missing names are backfilled offline and, once resolved, written back to
// the sidecar so the next render is instant.
module.exports.getUserDetailed = async () => {
  let userExclusion;
  try {
    userExclusion = JSON.parse(readStoreSync(exclusionFile, 'utf8'));
  } catch (e) {
    userExclusion = [];
  }
  const names = readNames();
  let backfilled = false;
  const detailed = (Array.isArray(userExclusion) ? userExclusion : []).map((appid) => {
    let name = names[String(appid)] || '';
    if (!name) {
      name = resolveNameOffline(appid);
      if (name) {
        names[String(appid)] = name;
        backfilled = true;
      }
    }
    return { appid, name };
  });
  if (backfilled) writeNames(names);
  return detailed;
};

module.exports.remove = async (appid) => {
  const userExclusion = readExclusion();
  const next = (Array.isArray(userExclusion) ? userExclusion : []).filter((id) => String(id) !== String(appid));
  writeExclusion(next);
  const names = readNames();
  if (names[String(appid)] != null) {
    delete names[String(appid)];
    writeNames(names);
  }
  const aliases = readAliases();
  if (aliases[String(appid)] != null) {
    delete aliases[String(appid)];
    writeAliases(aliases);
  }
  debug.log(`Un-blacklisted ${appid}.`);
};

/*
  A game the user adds by hand wins over an earlier removal: lifts exactly the given ids, whether a
  removed row's own id or one of its other ids, and nothing else. A row whose own id is lifted hands
  its remaining ids to the next one, so the listing the user removed stays removed.
*/
module.exports.lift = async (ids) => {
  const lifting = new Set((Array.isArray(ids) ? ids : []).map(String).filter(Boolean));
  let userExclusion;
  try {
    userExclusion = JSON.parse(readStoreSync(exclusionFile, 'utf8'));
  } catch {
    return [];
  }
  if (!Array.isArray(userExclusion) || lifting.size === 0) return [];
  const aliases = readAliases();
  const names = readNames();
  const lifted = new Set();
  const next = [];
  for (const row of userExclusion) {
    const key = String(row);
    const own = aliases[key] || [];
    const kept = own.filter((id) => !lifting.has(id));
    own.forEach((id) => lifting.has(id) && lifted.add(id));
    delete aliases[key];
    if (!lifting.has(key)) {
      if (kept.length > 0) aliases[key] = kept;
      next.push(row);
      continue;
    }
    lifted.add(key);
    const heir = kept[0];
    if (heir !== undefined) {
      next.push(heir);
      if (kept.length > 1) aliases[heir] = kept.slice(1);
      if (names[key] != null) names[heir] = names[key];
    }
    delete names[key];
  }
  if (lifted.size === 0) return [];
  writeExclusion(next);
  writeAliases(aliases);
  writeNames(names);
  debug.log(`Lifted ${[...lifted].join(', ')} for a game added by hand.`);
  return [...lifted];
};

module.exports.add = async (appid, name, otherIds = []) => {
  debug.log(`Blacklisting ${appid} ...`);

  const userExclusion = readExclusion();

  if (!userExclusion.some((id) => String(id) === String(appid))) {
    userExclusion.push(appid);
    writeExclusion(userExclusion);
    debug.log('Done.');
  } else {
    debug.log('Already blacklisted.');
  }
  const others = [...new Set((Array.isArray(otherIds) ? otherIds : []).map(String).filter((id) => id && id !== String(appid)))];
  if (others.length > 0) {
    const aliases = readAliases();
    aliases[String(appid)] = [...new Set([...(aliases[String(appid)] || []), ...others])];
    writeAliases(aliases);
  }
  // Capture the title BEFORE dropping the game from gameIndex below - that index is the only
  // local record of a non-Steam id's name, so resolving afterwards would always come up empty and
  // the entry would be stuck rendering as a bare id in the Settings manager forever.
  const resolved = String(name || '').trim() || resolveNameOffline(appid);
  if (resolved) {
    const names = readNames();
    names[String(appid)] = resolved;
    writeNames(names);
  }
  try {
    const gameIndex = require(path.join(__dirname, 'gameIndex.js'));
    const removed = [appid, ...others].reduce((count, id) => count + gameIndex.remove(id), 0);
    if (removed > 0) debug.log(`Removed ${removed} tracking entr${removed === 1 ? 'y' : 'ies'} from gameIndex.`);
  } catch (err) {
    debug.log(err);
  }
};

module.exports.idsOf = idsOf;
module.exports.builtin = builtinExclude.slice();
module.exports.exclusionFileIn = exclusionFileIn;
