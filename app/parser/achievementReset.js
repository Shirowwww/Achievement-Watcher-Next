'use strict';

/*
  Per-game achievement reset: backs up every touched file (emulator save, AW Next's baseline, manual
  overrides) under backups/achievements/<appid>/<timestamp>/ before clearing it, so restore() can put
  it back exactly. All three must clear together - a leftover baseline or override just re-marks the
  same achievements unlocked on the next render. Uses `game.dataPaths`, not the source label.
*/

const fs = require('fs');
const path = require('path');
const targets = require(path.join(__dirname, '..', 'util', 'achievementResetTargets.js'));
const manualUnlock = require(path.join(__dirname, 'manualUnlock.js'));
const watchdogBaseline = require(path.join(__dirname, 'watchdog.js'));
const shadps4 = require(path.join(__dirname, 'shadps4.js'));
const xenia = require(path.join(__dirname, 'xenia.js'));
const x360Recomp = require(path.join(__dirname, 'x360Recomp.js'));
const extras = require(path.join(__dirname, 'achievementSaveExtras.js'));
const switchKept = require(path.join(__dirname, 'switchKeptRecord.js'));
const relockText = require(path.join(__dirname, '..', 'util', 'achievementRelockText.js'));
const { writeFileAtomicSync } = require(path.join(__dirname, '..', 'util', 'replaceFile.js'));
const { SAVE_ROOTS, RAZOR1911_FILE, rowDir } = require(path.join(__dirname, 'emuSaveRoots.js'));
const { hasOwnRuntime } = require(path.join(__dirname, '..', 'util', 'sourceIdentity.js'));
const { appHosts } = require(path.join(__dirname, '..', 'util', 'appHosts.js'));

// A save folder is a save folder, not a game install: a handful of levels and files is all it holds.
// The bounds stop a mis-resolved path (a whole library root) from walking a disk.
const MAX_DEPTH = 4;
const MAX_FILES = 500;
// Named to the user when its copy of the unlocks stays (recompAchievements.js, not loaded for one name).
const LAUNCHER_SOURCE = 'RecompLauncher';

let userDataPath = null;

function setUserDataPath(p) {
  if (p) userDataPath = p;
}

const userDataDir = () => userDataPath || '';

function backupRoot() {
  return path.join(userDataPath || '', 'backups', 'achievements');
}

function gameBackupRoot(appid) {
  // Appids can be namespaced ("socialclub-<slug>"), so keep the folder name filesystem-safe.
  return path.join(backupRoot(), String(appid).replace(/[^A-Za-z0-9._-]+/g, '_'));
}

function baselineFile(appid) {
  return watchdogBaseline.baselineFile(userDataPath, appid);
}

// What the library itself saw unlocked, kept beside the baseline (watchdog.js seenFile).
function seenFile(appid) {
  return watchdogBaseline.seenFile(userDataPath, appid);
}

// The ids AW Next may keep this game's baseline under: the Watchdog files a GOG or hand-added game's
// unlocks under its Steam release.
function baselineAppids(game) {
  return [...new Set([game && game.appid, game && game.steamappid].filter((id) => id != null && id !== '').map(String))];
}

function statSafe(target) {
  try {
    return fs.statSync(target);
  } catch {
    return null;
  }
}

// Every file below `root` that a reset would act on. `root` may be a file (Xenia records the .gpd
// itself) or a folder (every other source records the folder its save lives in).
function collectTargets(root, source, out, depth = 0, classify = targets.resetActionFor) {
  if (out.length >= MAX_FILES) return out;
  const stats = statSafe(root);
  if (!stats) return out;

  if (stats.isFile()) {
    const action = classify(path.basename(root), source, path.dirname(root));
    if (action) out.push({ path: root, action, source, size: stats.size });
    return out;
  }
  if (!stats.isDirectory() || depth >= MAX_DEPTH) return out;

  let entries = [];
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (out.length >= MAX_FILES) break;
    const full = path.join(root, entry.name);
    if (entry.isDirectory()) collectTargets(full, source, out, depth + 1, classify);
    else if (entry.isFile()) {
      const action = classify(entry.name, source, root);
      if (action) out.push({ path: full, action, source, size: statSafe(full)?.size || 0 });
    }
  }
  return out;
}

// How each file a reader finds on its own is reset (achievementSaveExtras.js).
const EXTRA_ACTIONS = {
  xlln: targets.ACTION.DELETE,
  ff7: targets.ACTION.DELETE,
  'rune-uplay': targets.ACTION.CLEAR_RUNE_CFG,
  madnesspatch: targets.ACTION.CLEAR_UNLOCK_FLAG,
  markerpatch: targets.ACTION.CLEAR_ACL,
};

// gbe_fork unlocks a progressive achievement again from its counter, so `stats/` goes with the save.
// Only beside the save at the record's own folder: a nested achievements.json is not gbe_fork's.
function gseStatFiles(target, root) {
  if (target.action !== targets.ACTION.DELETE || path.basename(target.path).toLowerCase() !== 'achievements.json') return [];
  if (path.resolve(path.dirname(target.path)) !== path.resolve(root)) return [];
  const dir = path.join(path.dirname(target.path), 'stats');
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries
    .filter((entry) => entry.isFile())
    .slice(0, MAX_FILES)
    .map((entry) => ({ path: path.join(dir, entry.name), action: targets.ACTION.DELETE, source: target.source, size: statSafe(path.join(dir, entry.name))?.size || 0 }));
}

// Registry unlocks are reset on this machine only; a Wine prefix's user.reg is not edited from here.
function registryPlan(game, { registry, platform = process.platform } = {}) {
  if (!registry && !extras.hasRegistrySource(game)) return { keys: [], blocked: [] };
  if (platform !== 'win32') return { keys: [], blocked: [{ source: String((game && game.source) || ''), path: '', reason: 'registry-prefix' }] };
  return { keys: extras.registryKeys(game, registry || extras.windowsRegistry()).map((entry) => entry.key), blocked: [] };
}

function collectAll(resettable, readerFiles) {
  const files = [];
  const seen = new Set();
  const add = (target) => {
    const key = target.path.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    files.push(target);
  };
  for (const entry of resettable) {
    for (const target of collectTargets(entry.path, entry.source, [])) {
      add(target);
      gseStatFiles(target, entry.path).forEach(add);
    }
  }
  for (const extra of readerFiles) add({ path: extra.path, action: EXTRA_ACTIONS[extra.kind], source: extra.source, size: statSafe(extra.path)?.size || 0 });
  return files;
}

// Every emulator save root on every host, from the table the library and the Watchdog read.
function knownSaveRoots(accepts = () => true) {
  const roots = [];
  try {
    for (const host of appHosts()) {
      let docs = null;
      try {
        docs = host.documents();
      } catch {
        docs = null;
      }
      for (const row of SAVE_ROOTS.filter(accepts)) {
        const dir = rowDir(row, host, docs);
        if (dir) roots.push(dir);
      }
    }
  } catch {
    /* no host list: the library check still applies */
  }
  return roots;
}

const isRazorRow = (row) => !!row.watch && row.watch.file.includes(RAZOR1911_FILE);
// The rows whose folders are Steam appids; Ubisoft's and Rockstar's are numbered or named otherwise.
const isSteamIdRow = (row) => !!row.watch && row.library !== false && !row.watch.uplayR2 && !row.watch.socialClub;

/*
  A card loaded before its game first saved knows no folder, while live unlocks already show on it:
  the folder made since is looked up by Steam appid. A card whose own folder exists is left as it is.
*/
function withLateSaves(game) {
  const id = [game && game.steamappid, game && game.appid].map((value) => String(value ?? '')).find((value) => /^\d+$/.test(value));
  if (!id || targets.isOfficialPlatformSource(game.source) || extras.dataPathsOf(game).some((entry) => entry && statSafe(entry.path))) return game;
  const found = (accepts, source) => knownSaveRoots(accepts).map((root) => ({ source, path: path.join(root, id) }));
  const late = [
    ...found((row) => isSteamIdRow(row) && !isRazorRow(row), 'Steam-emulator'),
    ...found((row) => isSteamIdRow(row) && isRazorRow(row), 'Razor1911'),
  ].filter((entry) => statSafe(entry.path)?.isDirectory());
  return late.length > 0 ? { ...game, dataPaths: late } : game;
}

/*
  What one game's reset may not reach (targets.foreignScope): every save root, and where each other
  game of `library` reads its unlocks. A save root taken for one game's folder once cleared them all.
*/
function resetScope(game, library = []) {
  const own = String((game && game.appid) ?? '');
  const otherPaths = (Array.isArray(library) ? library : [])
    .filter((other) => other && String(other.appid ?? '') !== own)
    .flatMap((other) => extras.dataPathsOf(other).map((entry) => entry && entry.path))
    .filter(Boolean);
  return { saveRoots: knownSaveRoots(), otherPaths };
}

/*
  Where a game's unlocks can be cleared. TrophyNX's list on a recompiled port (switchPorts.js) is
  scored on the game's save: no file holds its unlocks alone, and the port's own is not what shows.
*/
function clearableSources(game, scope) {
  if (game && game.listName) return { resettable: [], blocked: [{ source: String(game.listName), path: '', reason: targets.REASON.READ_ONLY }] };
  return targets.classifySources(extras.dataPathsOf(game || {}), scope);
}

function hasUnlocks(game) {
  const list = game && game.achievement && game.achievement.list;
  return Array.isArray(list) && list.some((entry) => entry && entry.Achieved);
}

/*
  What a reset of this game would do, without doing any of it. The renderer shows this before asking
  for confirmation, so the user approves the actual file list rather than a promise.
*/
function plan(record, options = {}) {
  const game = withLateSaves(record);
  const appid = game && game.appid != null ? String(game.appid) : '';
  const scope = resetScope(game, options.library);
  const { resettable, blocked } = clearableSources(game, scope);
  // An account library (Xbox, RetroAchievements) has no save folder at all, so nothing above
  // could say its unlocks belong to the platform; "nothing to reset yet" was the wrong answer.
  if (resettable.length === 0 && blocked.length === 0 && targets.isOfficialPlatformSource(game && game.source)) {
    blocked.push({ source: String(game.source), path: '', reason: targets.heldElsewhereReason(game.source) });
  }

  // RecompLauncher's own copy (achievements.js addLauncherUnlocks) is never edited: it comes back at the next read.
  if (game && Array.isArray(game.launcherHeld) && game.launcherHeld.length > 0) blocked.push({ source: LAUNCHER_SOURCE, path: '', reason: targets.REASON.READ_ONLY });

  const readerFiles = [];
  for (const extra of game && game.listName ? [] : extras.extraSaveFiles(game || {})) {
    const refused = targets.foreignScope(extra.path, scope);
    if (refused) blocked.push({ source: String(extra.source || ''), path: extra.path, reason: refused });
    else readerFiles.push(extra);
  }
  const files = collectAll(resettable, readerFiles);
  const registry = registryPlan(game, options);
  blocked.push(...registry.blocked);
  const consoleBaselines = extras.consoleBaselines(game || {}, userDataPath, readerFiles);
  const unlockJournals = extras.unlockJournals(game || {}, userDataPath);
  const switchRecord = switchKept.find(game, userDataPath);

  const baseline = statSafe(baselineFile(appid)) ? baselineFile(appid) : null;
  const linkedBaselines = [...baselineAppids(game).filter((id) => id !== appid).map(baselineFile), ...baselineAppids(game).map(seenFile)].filter(statSafe);
  const manualEntries = (() => {
    const file = manualUnlock.sidecarFile();
    if (!file) return 0;
    const map = manualUnlock.readMap(file);
    return Object.keys(manualUnlock.getEntriesForGame(map, appid, game && game.source)).length;
  })();

  /*
    AW Next's baselines only mirror the unlocks: cleared alone, the next scan reads every unlock back
    from where it really is. They count when nothing else holds them (a save deleted since).
  */
  const clearsUnlocks = files.length > 0 || manualEntries > 0 || registry.keys.length > 0 || unlockJournals.length > 0 || Boolean(switchRecord && switchRecord.holdsUnlocks);
  const unreachableSave = files.length === 0 && (hasOwnRuntime(game && game.source) || resettable.some((entry) => statSafe(entry.path)?.isFile()));
  if (unreachableSave && hasUnlocks(game) && !blocked.some((entry) => entry.reason === targets.REASON.READ_ONLY)) blocked.push({ source: String((game && game.source) || ''), path: '', reason: targets.REASON.READ_ONLY });
  const onlyRecord = (!!baseline || linkedBaselines.length > 0 || consoleBaselines.length > 0) && blocked.length === 0;

  return {
    appid,
    name: (game && game.name) || '',
    source: (game && game.source) || '',
    files,
    blocked: switchKept.stillBlocked(game, switchRecord, blocked),
    baseline,
    linkedBaselines,
    consoleBaselines,
    unlockJournals,
    switchRecord,
    registry: registry.keys,
    manualEntries,
    // Nothing to act on is not a failure - it is a game that has never recorded an unlock here.
    supported: clearsUnlocks || onlyRecord,
  };
}

function backupIdFor(now = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return (
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  );
}

// Two runs within one second (a relock right after another) must not share a folder.
function freshBackupDir(appid, now = new Date()) {
  const base = backupIdFor(now);
  let backupId = base;
  for (let n = 2; fs.existsSync(path.join(gameBackupRoot(appid), backupId)); n += 1) backupId = `${base}-${n}`;
  return { backupId, dir: path.join(gameBackupRoot(appid), backupId) };
}

// Backup names stay readable and collision-free: 0001_achievements.json, 0002_achievements.json.
function backupNameFor(index, original) {
  return `${String(index + 1).padStart(4, '0')}_${path.basename(original)}`;
}

const TEXT_CLEARS = {
  [targets.ACTION.CLEAR_RUNE_CFG]: (text) => relockText.relockKeyValues(text, null),
  [targets.ACTION.CLEAR_UNLOCK_FLAG]: (text) => relockText.relockUnlockFlag(text, null),
  [targets.ACTION.CLEAR_ACL]: (text) => relockText.relockAcl(text, null),
  [targets.ACTION.RELOCK_INI]: (text) => relockText.relockIniSections(text),
  // Emptied rather than deleted: a missing baseline reads as a first sight, which never notifies.
  [targets.ACTION.CLEAR_CONSOLE_BASELINE]: () => ({ text: JSON.stringify({ unlocked: [] }), changed: true }),
  [targets.ACTION.RESTART_BASELINE]: () => ({ text: JSON.stringify({ unlocked: [], reset: true }), changed: true }),
};

function applyClear(target) {
  if (TEXT_CLEARS[target.action]) {
    const { buffer, changed } = relockText.editTextBuffer(fs.readFileSync(target.path), TEXT_CLEARS[target.action]);
    // Atomic: MarkerPatch's settings.txt holds the game's settings too, and a torn write loses them.
    if (changed) writeFileAtomicSync(target.path, buffer);
    return changed ? 1 : 0;
  }
  if (target.action === targets.ACTION.CLEAR_SHADPS4_XML) {
    const { text, cleared } = shadps4.clearTrophyXml(fs.readFileSync(target.path, 'utf8'));
    fs.writeFileSync(target.path, text, 'utf8');
    return cleared;
  }
  if (target.action === targets.ACTION.CLEAR_X360_JSON) {
    const { buffer, cleared } = x360Recomp.clearJsonBuffer(fs.readFileSync(target.path));
    fs.writeFileSync(target.path, buffer);
    return cleared;
  }
  if (target.action === targets.ACTION.CLEAR_XENIA_GPD) {
    const { buffer, cleared } = xenia.clearGpdBuffer(fs.readFileSync(target.path));
    fs.writeFileSync(target.path, buffer);
    return cleared;
  }
  fs.unlinkSync(target.path);
  return 0;
}

// Rewritten after every change, so a crash midway still leaves a manifest restore() can use.
function writeManifest(dir, manifest) {
  writeFileAtomicSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
}

// Copies one file into the backup and lists it before it is cleared: a cleared file is always restorable.
function clearOne(target, index, dir, manifest, errors) {
  const stored = backupNameFor(index, target.path);
  try {
    fs.copyFileSync(target.path, path.join(dir, 'files', stored));
    manifest.files.push({ original: target.path, stored, action: target.action, source: target.source || '' });
    writeManifest(dir, manifest);
  } catch (err) {
    errors.push({ path: target.path, stage: 'backup', message: err.message || String(err) });
    return null;
  }
  try {
    return applyClear(target);
  } catch (err) {
    errors.push({ path: target.path, stage: 'reset', message: err.message || String(err) });
    return null;
  }
}

/*
  Manual overrides share one sidecar, so only this game's entries are removed. They go in the manifest,
  since restoring a whole-file backup would also undo other games' later overrides.
*/
function clearManualEntries(resetPlan, dir, manifest, errors) {
  const sidecar = manualUnlock.sidecarFile();
  if (!sidecar || !(resetPlan.manualEntries > 0)) return true;
  try {
    const { map: updated, removed } = manualUnlock.clearGame(manualUnlock.readMap(sidecar, { strict: true }), resetPlan.appid, resetPlan.source);
    if (!removed) return true;
    manifest.manualUnlocks = { source: resetPlan.source || '', entries: removed };
    writeManifest(dir, manifest);
    manualUnlock.writeMap(sidecar, updated);
    return true;
  } catch (err) {
    errors.push({ path: sidecar, stage: 'manual-unlocks', message: err.message || String(err) });
    return false;
  }
}

// Like the manual overrides: only this game leaves the files every Switch game shares.
function clearSwitchRecord({ switchRecord }, dir, manifest, errors) {
  if (!switchRecord || switchRecord.ids.length === 0) return true;
  try {
    manifest.switchRecord = switchKept.read(switchRecord.ids);
    writeManifest(dir, manifest);
    switchKept.clear(switchRecord);
    return true;
  } catch (err) {
    errors.push({ path: '', stage: 'switch-unlocks', message: err.message || String(err) });
    return false;
  }
}

const storedCount = (manifest) => (Array.isArray(manifest.files) ? manifest.files.length : 0) + (manifest.switchRecord ? 1 : 0);

// A run that failed midway puts back what it had changed; the backup stays on disk, marked rolled back.
function rollBack(appid, backupId, dir, manifest, errors, registry) {
  // Best effort here: every file that can come back should, even if one cannot.
  const restored = restore(appid, backupId, { registry, atomic: false });
  writeManifest(dir, { ...manifest, rolledBack: true });
  const rollbackErrors = restored.errors.map((entry) => ({ ...entry, stage: 'rollback' }));
  return { ok: false, rolledBack: true, backupId, backupDir: dir, files: 0, cleared: 0, registry: 0, errors: [...errors, ...rollbackErrors] };
}

/*
  Runs a plan all or nothing: saves and registry first, AW Next's own records only once those are
  cleared. A failure rolls back, so the app never reports a reset the saves do not hold.
*/
function run(resetPlan, { now = new Date(), registry } = {}) {
  const { backupId, dir } = freshBackupDir(resetPlan.appid, now);
  fs.mkdirSync(path.join(dir, 'files'), { recursive: true });
  const manifest = { appid: resetPlan.appid, name: resetPlan.name, source: resetPlan.source, at: now.toISOString(), files: [], manualUnlocks: null, registry: [] };
  writeManifest(dir, manifest);
  const errors = [];
  // AW Next's own baselines go through the same backup/restore path as a game save, with no source label.
  const own = [resetPlan.baseline, ...(resetPlan.linkedBaselines || [])].filter(Boolean).map((file) => ({ path: file, action: targets.ACTION.DELETE, kind: 'baseline' }));
  for (const file of resetPlan.consoleBaselines || []) own.push({ path: file, action: targets.ACTION.CLEAR_CONSOLE_BASELINE, kind: 'baseline' });
  for (const file of resetPlan.unlockJournals || []) own.push({ path: file, action: targets.ACTION.DELETE, kind: 'journal' });
  for (const file of (resetPlan.switchRecord || { baselines: [] }).baselines) own.push({ path: file, action: targets.ACTION.RESTART_BASELINE, kind: 'baseline' });
  const access = resetPlan.registry && resetPlan.registry.length ? registry || extras.windowsRegistry() : null;
  let cleared = 0;
  let index = 0;
  const clearAll = (list) =>
    list.every((target) => {
      const count = clearOne(target, index++, dir, manifest, errors);
      cleared += count || 0;
      return count != null;
    });
  const done =
    clearAll(resetPlan.files) &&
    (!access || zeroRegistry(resetPlan.registry, access, dir, manifest, errors)) &&
    clearAll(own) &&
    clearManualEntries(resetPlan, dir, manifest, errors) &&
    clearSwitchRecord(resetPlan, dir, manifest, errors);
  if (!done) return rollBack(resetPlan.appid, backupId, dir, manifest, errors, access);
  return { ok: true, backupId, backupDir: dir, files: storedCount(manifest), cleared, errors };
}

// One value to 0 in the type it was read in (GreenLuma may keep REG_SZ), listed in the manifest first.
function zeroRegistryValue(registry, key, name, dir, manifest) {
  const raw = registry.read(key, name);
  if (!(Number(raw) > 0)) return;
  const type = typeof raw === 'string' ? 'REG_SZ' : 'REG_DWORD';
  manifest.registry.push({ hive: 'HKCU', key, name, data: raw, type });
  writeManifest(dir, manifest);
  registry.write(key, name, type === 'REG_SZ' ? '0' : 0, type);
}

// Every non-zero value under the keys goes to 0, its old value kept in the manifest for restore().
function zeroRegistry(keys, registry, dir, manifest, errors) {
  for (const key of keys) {
    for (const name of registry.names(key)) {
      try {
        zeroRegistryValue(registry, key, name, dir, manifest);
      } catch (err) {
        errors.push({ path: `HKCU/${key}/${name}`, stage: 'registry', message: err.message || String(err) });
        return false;
      }
    }
  }
  return true;
}

function subfolders(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  } catch {
    return [];
  }
}

// The restorable backups in one game's folder, unsorted; `appid` is what restore() is called with.
function backupsIn(root, appid) {
  const backups = [];
  for (const entry of subfolders(root)) {
    try {
      const manifest = JSON.parse(fs.readFileSync(path.join(root, entry.name, 'manifest.json'), 'utf8'));
      // A rolled-back run changed nothing: restoring it could only take newer progress away.
      if (manifest.rolledBack) continue;
      backups.push({
        id: entry.name,
        appid: manifest.appid != null && manifest.appid !== '' ? String(manifest.appid) : String(appid),
        at: manifest.at || '',
        name: manifest.name || '',
        files: storedCount(manifest),
        manualUnlocks: manifest.manualUnlocks ? Object.keys(manifest.manualUnlocks.entries || {}).length : 0,
        path: path.join(root, entry.name),
      });
    } catch {
      /* a directory without a readable manifest is not a restorable backup */
    }
  }
  return backups;
}

const newestFirst = (left, right) => String(right.id).localeCompare(String(left.id));

// Newest first: the restore a user wants is almost always the reset they just did.
function listBackups(appid) {
  return backupsIn(gameBackupRoot(appid), appid).sort(newestFirst);
}

/*
  Backups of games the library does not list (removed, uninstalled, or found only through the save a
  reset cleared): their game menu is gone, so Settings offers them. Newest first.
*/
function listBackupsOutside(libraryAppids = []) {
  const listed = new Set(libraryAppids.map(String));
  return subfolders(backupRoot())
    .flatMap((folder) => backupsIn(path.join(backupRoot(), folder.name), folder.name))
    // The folder name is a filesystem-safe copy of the appid, so restore() must land on this folder.
    .filter((backup) => !listed.has(backup.appid) && path.resolve(gameBackupRoot(backup.appid)) === path.dirname(path.resolve(backup.path)))
    .sort(newestFirst);
}

/*
  Put a backup back. Files return to the exact paths they were taken from - including AW Next's
  baseline, so restoring does not turn the restored unlocks into a burst of new notifications.
*/
/*
  `atomic` (the user's Restore): the saves as they are now are kept in memory first, and a file that
  cannot be put back returns every other one to that state, so a restore never stops half way.
  The reset's own rollback passes false and puts back all it can.
*/
function restore(appid, backupId, { registry, atomic = true } = {}) {
  const dir = path.join(gameBackupRoot(appid), String(backupId));
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  const errors = [];
  let restored = 0;
  const entries = Array.isArray(manifest.files) ? manifest.files : [];
  const current = atomic ? entries.map((entry) => ({ file: entry.original, data: fs.existsSync(entry.original) ? fs.readFileSync(entry.original) : null })) : [];

  for (const entry of entries) {
    try {
      fs.mkdirSync(path.dirname(entry.original), { recursive: true });
      fs.copyFileSync(path.join(dir, 'files', entry.stored), entry.original);
      restored += 1;
    } catch (err) {
      errors.push({ path: entry.original, message: err.message || String(err) });
      if (atomic) break;
    }
  }
  if (atomic && errors.length > 0) {
    for (const { file, data } of current) {
      try {
        if (data) writeFileAtomicSync(file, data);
        else fs.rmSync(file, { force: true });
      } catch (err) {
        errors.push({ path: file, stage: 'rollback', message: err.message || String(err) });
      }
    }
    return { restored: 0, errors, manifest, rolledBack: true };
  }

  if (manifest.manualUnlocks && manifest.manualUnlocks.entries) {
    const sidecar = manualUnlock.sidecarFile();
    if (sidecar) {
      try {
        const map = manualUnlock.readMap(sidecar, { strict: true });
        map[manualUnlock.gameKey(appid, manifest.manualUnlocks.source)] = manifest.manualUnlocks.entries;
        manualUnlock.writeMap(sidecar, map);
      } catch (err) {
        errors.push({ path: sidecar, message: err.message || String(err) });
      }
    }
  }

  if (manifest.switchRecord) {
    try {
      switchKept.putBack(manifest.switchRecord);
      restored += 1;
    } catch (err) {
      errors.push({ path: '', stage: 'switch-unlocks', message: err.message || String(err) });
    }
  }

  const values = Array.isArray(manifest.registry) ? manifest.registry : [];
  const access = values.length ? registry || extras.windowsRegistry() : null;
  for (const entry of values) {
    try {
      // A manifest from before types were kept only ever held DWORDs.
      access.write(entry.key, entry.name, entry.data, entry.type || 'REG_DWORD');
      restored += 1;
    } catch (err) {
      errors.push({ path: `HKCU/${entry.key}/${entry.name}`, message: err.message || String(err) });
    }
  }

  return { restored, errors, manifest };
}

module.exports = {
  LAUNCHER_SOURCE,
  withLateSaves,
  setUserDataPath,
  plan,
  run,
  listBackups,
  listBackupsOutside,
  restore,
  resetScope,
  clearableSources,
  backupRoot,
  gameBackupRoot,
  baselineFile,
  seenFile,
  baselineAppids,
  userDataDir,
  freshBackupDir,
  backupNameFor,
  writeManifest,
  rollBack,
  zeroRegistryValue,
  // The reset's own walk of a save folder, which a relock reuses with its own classifier.
  collectTargets,
  _internal: { backupIdFor, backupNameFor },
};
