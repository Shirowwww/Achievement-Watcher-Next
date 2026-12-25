'use strict';

const path = require('path');
const { isPlaceholderClaim, pickBestClaim } = require('../util/claimCollision.js');
const sourceIdentity = require('../util/sourceIdentity.js');
const { knownUserDataDir, userDataDir } = require('../util/userDataPath.js');
const { createIndexedGameLookup } = require('../util/indexedGameLookup.js');
const { writeFileAtomicSync, quarantineCorruptFile } = require('../util/replaceFile.js');
const { exeHintsFor } = require('./exeHints.js');
const fs = require('fs');

let debug = { log() {}, error() {}, warn() {} };

// The launch executable per appid; read by the library, the Watchdog and the main process.
const EXE_LIST_FILE = 'cfg/exeList.db';

function exeListFile(userDataPath) {
  return path.join(userDataPath, EXE_LIST_FILE);
}

module.exports.exeListFile = exeListFile;

// Resolved on each use (knownUserDataDir caches): a require before AW_USER_DATA is set still works.
function listFile() {
  const userDataRoot = knownUserDataDir();
  if (!userDataRoot) throw new Error('exeList: the app data folder is unknown in this process');
  return exeListFile(userDataRoot);
}

module.exports.list = getCurrentList;

/*
  Synchronous reads for the Watchdog and the main process, which hold an appid and want the path the
  library resolved. One parse per change of the file (stamped), never a write, and an unknown data
  folder falls back to the default one instead of throwing: a read here must never break a toast.
*/
const lookups = new Map();

function lookupFor(file) {
  let lookup = lookups.get(file);
  if (!lookup) {
    lookup = createIndexedGameLookup({ getFiles: () => [file] });
    lookups.set(file, lookup);
  }
  return lookup;
}

function configuredExecutable(appid, { file = exeListFile(userDataDir()) } = {}) {
  const id = String(appid == null ? '' : appid).trim();
  if (!id) return '';
  const entry = lookupFor(file)(id);
  return entry && entry.exe ? String(entry.exe) : '';
}

// The main process knows a game under several ids (Steam, library); the first with a path that still
// exists on disk wins, since it points a notification at the install folder.
function firstExistingExecutable(appids, options) {
  for (const appid of appids) {
    const exe = configuredExecutable(appid, options);
    if (exe && fs.existsSync(exe)) return exe;
  }
  return '';
}

/*
  Paths as a process path, a picked file and the list spell them, made comparable. Lower case on
  Linux too: Wine finds files case-insensitively, so argv[0] can be "C:\GAMES\GAME.EXE" for Game.exe.
  Off Windows the real path is taken first: a dialog that went through ~/.steam/steam names the folder
  Proton reports as ~/.local/share/Steam. A file that cannot be resolved keeps its spelling.
*/
function pathKey(value, platform = process.platform) {
  let text = String(value || '').trim();
  if (text && platform !== 'win32') {
    try {
      text = fs.realpathSync(text);
    } catch {
      /* not on this disk now, or spelled in another case: compared as written */
    }
  }
  return text
    .replace(/[\\/]+/g, '/')
    .toLowerCase();
}

// The reverse lookup, rebuilt only when the file changes: asked once per unmatched new process.
const reverseLookups = new Map();

// Every appid an exe path was set for, in list order: an account game shares its port's tile's exe.
function appidsForExecutable(filepath, { file = exeListFile(userDataDir()) } = {}) {
  const key = pathKey(filepath);
  if (!key) return [];
  let stamp;
  try {
    const stat = fs.statSync(file);
    stamp = `${stat.size}:${stat.mtimeMs}`;
  } catch {
    return [];
  }
  let cached = reverseLookups.get(file);
  if (!cached || cached.stamp !== stamp) {
    const byPath = new Map();
    try {
      const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const row of Array.isArray(rows) ? rows : []) {
        if (!row || !row.exe || row.appid == null) continue;
        const rowKey = pathKey(row.exe);
        byPath.set(rowKey, (byPath.get(rowKey) || []).concat(String(row.appid)));
      }
    } catch {
      return [];
    }
    cached = { stamp, byPath };
    reverseLookups.set(file, cached);
  }
  return cached.byPath.get(key) || [];
}

function appidForExecutable(filepath, options) {
  return appidsForExecutable(filepath, options)[0] || '';
}

module.exports.configuredExecutable = configuredExecutable;
module.exports.appidForExecutable = appidForExecutable;
module.exports.appidsForExecutable = appidsForExecutable;
module.exports.firstExistingExecutable = firstExistingExecutable;

// A damaged list is set aside and starts again: left in place, it made every later choice fail.
function parseList() {
  const text = fs.readFileSync(listFile(), 'utf8');
  try {
    return JSON.parse(text);
  } catch (err) {
    if (!quarantineCorruptFile(listFile())) throw err;
    return [];
  }
}

async function getCurrentList() {
  try {
    return parseList();
  } catch (err) {
    if (err.code === 'ENOENT') {
      await module.exports.save([]);
      return [];
    } else {
      throw err;
    }
  }
}

module.exports.get = async (appid) => {
  let defaultCfg = { appid, exe: '', args: '' };
  try {
    let currentList = await getCurrentList();
    let found = currentList.find((app) => String(app.appid) === String(appid));
    return found ? found : defaultCfg;
  } catch (err) {
    debug.log(err);
    return defaultCfg;
  }
};

// Atomic, so a reader (the Watchdog, a crash mid-write) never sees half a list.
function writeListSync(data) {
  writeFileAtomicSync(listFile(), JSON.stringify(data, null, 2));
}

module.exports.save = async (data) => {
  try {
    writeListSync(data);
  } catch (err) {
    debug.log(err);
  }
};

/*
  Read, change and write in one synchronous step: with an await in between, two changes started
  together each wrote back the list they had read and one of them was lost. A list that is locked,
  or damaged and cannot be set aside, throws before anything is written, so it is never replaced by a list missing its entries.
*/
function readListSync() {
  try {
    return parseList();
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

function updateEntry(appid, change) {
  const list = readListSync();
  let entry = list.find((ap) => String(ap.appid) === String(appid));
  if (!entry) {
    entry = { appid, exe: '', args: '' };
    list.push(entry);
  }
  if (change(entry) === false) return entry;
  writeListSync(list);
  return entry;
}

module.exports.add = async (app) => {
  try {
    debug.log(`Adding ${app.appid} to exeList ...`);
    // No collision guard here on purpose - `add` also serves the manual file-picker, and the
    // user is allowed to choose any exe. Auto-detection avoids duplicates by passing `taken` to
    // exeDetect, and reconcile() repairs duplicates left over from corrupt/old data at scan time.
    updateEntry(app.appid, (entry) => {
      // `picked` is the user's own choice: reconcile() and the scan leave it alone. An exe set any
      // other way, or cleared (Unlink), is automatic again.
      if (app.picked === true && app.exe) entry.picked = true;
      else if (entry.exe !== app.exe || !app.exe) delete entry.picked;
      entry.exe = app.exe;
      entry.args = app.args;
    });
    debug.log('Done.');
  } catch (err) {
    debug.log(err);
  }
};

/*
  Records a detected exe in place of `previous` (what the caller read: '' or a path that vanished),
  unless something else was recorded meanwhile. Answers the exe now on file.
*/
module.exports.fillIfUnchanged = async (app, previous = '') => {
  try {
    const entry = updateEntry(app.appid, (current) => {
      if (current.exe && current.exe !== previous) return false;
      if (current.exe !== app.exe && typeof app.args === 'string') current.args = app.args;
      if (current.exe !== app.exe) delete current.picked;
      current.exe = app.exe;
      if (current.args == null) current.args = '';
    });
    return entry.exe;
  } catch (err) {
    debug.log(err);
    return '';
  }
};

// The ColdClient loader Play starts instead of the exe ('' to start the exe again). False when the game has no entry.
module.exports.setLoader = async (appid, loader) => {
  try {
    const list = readListSync();
    const entry = list.find((app) => String(app.appid) === String(appid));
    if (!entry) return false;
    if (loader) entry.loader = String(loader);
    else delete entry.loader;
    writeListSync(list);
    return true;
  } catch (err) {
    debug.log(err);
    return false;
  }
};

module.exports.remove = async (appid) => {
  try {
    const currentList = readListSync();
    const next = currentList.filter((entry) => String(entry.appid) !== String(appid));
    if (next.length === currentList.length) return false;
    writeListSync(next);
    return true;
  } catch (err) {
    debug.log(err);
    return false;
  }
};

// Games the user set to a contested exe all keep it and automatic ones give way. False when none was set by hand.
function clearUnpickedAmong(entries) {
  if (!entries.some((e) => e.picked)) return false;
  for (const e of entries) if (!e.picked) e.exe = '';
  return true;
}

/*
  Reconcile the stored launch list against the installed games: drop dead exe paths, resolve one-exe-
  shared-by-many collisions by name match, and re-detect empty entries from a known gameDir (respecting
  anti-collision). Returns the number of entries changed.
*/
module.exports.reconcile = async (games) => {
  const goldberg = require(path.join(__dirname, 'goldberg.js'));
  const exeDetect = require(path.join(__dirname, 'exeDetect.js'));
  const gameIndex = require(path.join(__dirname, 'gameIndex.js'));
  let changed = 0;
  try {
    // Read here, with no await before the save below, for the same reason as updateEntry().
    const list = readListSync();

    const byAppid = new Map((games || []).map((g) => [String(g.appid), g]));
    // An account-only game (RetroAchievements, PSN, an Xbox profile) has no install to detect: its exe
    // is the port the user set, often another tile's own, so it never competes for that exe or folder.
    const accountOnly = (e) => {
      const g = byAppid.get(String(e.appid));
      return !!g && !sourceIdentity.isLaunchable(g.source);
    };

    // 0) Ensure every known install has a launch entry (the launch panel pre-fills these on every
    // scan). Only games with an install folder or an authoritative launcher exe participate, so the
    // db never grows with phantom/owned-only games.
    const known = new Set(list.map((e) => String(e.appid)));
    for (const g of games || []) {
      if (known.has(String(g.appid))) continue;
      if (!g.gameDir && !(g.exe && g.exeConfident)) continue;
      list.push({ appid: String(g.appid), exe: '', args: '' });
      known.add(String(g.appid));
      changed++;
    }

    // 1) Drop dead exe paths.
    for (const e of list) {
      if (e.exe && e.exe !== '' && !e.picked && !fs.existsSync(e.exe)) {
        e.exe = '';
        changed++;
      }
    }

    // 1b) Drop an exe that lives inside ANOTHER game's install folder. This clears stale wrong
    // auto-detects from older builds (e.g. "Forza Horizon 5" pointing at an exe inside the
    // "Forza Horizon 6" folder) that survive the dead-path and collision checks because the file
    // exists and is otherwise unique.
    // An unidentified "local-" folder never owns it: an account game (a RetroAchievements set played
    // through a port) given that folder's exe is the same game, and keeps it while the placeholder folds.
    const claimed = (games || [])
      .filter((g) => g.gameDir && !isPlaceholderClaim(g.appid, g.source))
      .map((g) => ({ dir: path.resolve(g.gameDir).toLowerCase(), appid: String(g.appid) }));
    // Games of one collection share a folder: the exe belongs to each of them, not to the first listed.
    for (const e of list) {
      if (!e.exe || e.picked || accountOnly(e)) continue;
      const exeLower = path.resolve(e.exe).toLowerCase();
      const owners = claimed.filter((c) => exeLower === c.dir || exeLower.startsWith(c.dir + path.sep));
      if (owners.length > 0 && !owners.some((c) => c.appid === String(e.appid))) {
        e.exe = '';
        changed++;
      }
    }

    // 1c) An unidentified folder tile hands an account game's exe over, so the next scan folds it in.
    const accountExes = new Set(list.filter((e) => e.exe && accountOnly(e)).map((e) => e.exe.toLowerCase()));
    for (const e of list) {
      if (!e.exe || e.picked || !accountExes.has(e.exe.toLowerCase()) || accountOnly(e)) continue;
      if (!isPlaceholderClaim(e.appid, (byAppid.get(String(e.appid)) || {}).source)) continue;
      e.exe = '';
      changed++;
    }

    // 2) Resolve collisions - group by lowercased exe path.
    const groups = new Map();
    for (const e of list) {
      if (!e.exe || accountOnly(e)) continue;
      const key = e.exe.toLowerCase();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
    }
    for (const [, entries] of groups) {
      if (entries.length < 2) continue;
      if (clearUnpickedAmong(entries)) {
        changed += entries.filter((e) => !e.picked).length;
        continue;
      }
      const base = path.basename(entries[0].exe).replace(/\.exe$/i, '');
      // Same rule as gameIndex.reconcile, including the penalty that stops an unidentified
      // "local-..." placeholder from winning a tie against the game that now has a real AppID.
      const best = pickBestClaim(entries, base, (e) => (byAppid.get(String(e.appid)) || {}).name || '', exeDetect.nameSimilarity);
      for (const e of entries) {
        if (e !== best) {
          e.exe = '';
          changed++;
        }
      }
    }

    // 2b) Resolve folder collisions too: one install folder must not keep several auto-assigned
    // executables across different appids. Keep the entry whose game name best matches its exe.
    const folderGroups = new Map();
    for (const e of list) {
      if (!e.exe || accountOnly(e)) continue;
      const g = byAppid.get(String(e.appid));
      if (!g || !g.gameDir) continue;
      const dirKey = path.resolve(g.gameDir).toLowerCase();
      const exeLower = path.resolve(e.exe).toLowerCase();
      if (exeLower !== dirKey && !exeLower.startsWith(dirKey + path.sep)) continue;
      if (!folderGroups.has(dirKey)) folderGroups.set(dirKey, []);
      folderGroups.get(dirKey).push(e);
    }
    for (const [, folderEntries] of folderGroups) {
      // The rule is about automatic assignments: a game the user set by hand neither competes nor loses.
      const entries = folderEntries.filter((e) => !e.picked);
      if (entries.length < 2) continue;
      let best = entries[0];
      let bestScore = -1;
      for (const e of entries) {
        const g = byAppid.get(String(e.appid));
        const base = path.basename(e.exe).replace(/\.exe$/i, '');
        const score = g ? exeDetect.nameSimilarity(g.name, base) : 0;
        if (score > bestScore) {
          bestScore = score;
          best = e;
        }
      }
      for (const e of entries) {
        if (e !== best) {
          e.exe = '';
          changed++;
        }
      }
    }

    // 3) Fill empty entries: launcher-provided exe first (Epic/GOG/EA/Xbox manifests are the exact
    // command the launcher runs - zero guesswork), then conservative on-disk detection for every
    // game whose install folder we know. Ambiguous folders stay empty for a manual pick.
    // A recorded exe that vanished while the game was found elsewhere means the folder was moved or
    // renamed: drop it so the fill below redetects. A missing exe with no live gameDir is kept, the
    // drive may just be unplugged.
    for (const e of list) {
      if (!e.exe || e.picked || fs.existsSync(e.exe)) continue;
      const g = byAppid.get(String(e.appid));
      if (!g || !g.gameDir || !fs.existsSync(g.gameDir)) continue;
      const dirKey = path.resolve(g.gameDir).toLowerCase();
      if (path.resolve(e.exe).toLowerCase().startsWith(dirKey + path.sep)) continue;
      e.exe = '';
      changed++;
    }

    const taken = new Set(list.filter((e) => e.exe && !accountOnly(e)).map((e) => e.exe.toLowerCase()));
    const takenGameDirs = new Set();
    for (const e of list) {
      if (!e.exe || accountOnly(e)) continue;
      const g = byAppid.get(String(e.appid));
      if (!g || !g.gameDir) continue;
      const dirKey = path.resolve(g.gameDir).toLowerCase();
      const exeLower = path.resolve(e.exe).toLowerCase();
      if (exeLower === dirKey || exeLower.startsWith(dirKey + path.sep)) takenGameDirs.add(dirKey);
    }
    for (const e of list) {
      if (e.exe) continue;
      const g = byAppid.get(String(e.appid));
      if (!g) continue;
      // A folder tile never takes back the exe an account game holds (step 1c).
      const blocked = isPlaceholderClaim(g.appid, g.source) ? new Set([...taken, ...accountExes]) : taken;
      if (
        g.exe &&
        g.exeConfident &&
        fs.existsSync(g.exe) &&
        !exeDetect.isKnownNonGameExe(path.basename(g.exe)) &&
        !blocked.has(g.exe.toLowerCase())
      ) {
        e.exe = g.exe;
        taken.add(g.exe.toLowerCase());
        if (g.gameDir) takenGameDirs.add(path.resolve(g.gameDir).toLowerCase());
        changed++;
        continue;
      }
      if (!g.gameDir) continue;
      const gameDirKey = path.resolve(g.gameDir).toLowerCase();
      if (takenGameDirs.has(gameDirKey)) continue;
      const emu = goldberg.detectEmulator(g.gameDir);
      const store = exeHintsFor(g);
      // The binary already watched for this game settles a folder whose names say nothing (DS2.exe).
      const watched = (gameIndex.get(g.appid) || {}).binary;
      const hints = watched ? [...store.hints, watched] : store.hints;
      const res = exeDetect.detectConfident(g.gameDir, g.name, { dllPaths: emu.dll, taken: blocked, takenGameDirs, ...store, hints });
      if (res && !blocked.has(res.full.toLowerCase())) {
        e.exe = res.full;
        taken.add(res.full.toLowerCase());
        takenGameDirs.add(gameDirKey);
        changed++;
      }
    }

    if (changed > 0) await this.save(list);
  } catch (err) {
    debug.log(err);
  }
  return changed;
};
