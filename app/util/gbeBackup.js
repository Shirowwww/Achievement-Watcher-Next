'use strict';

/*
  The restore point taken before AW Next writes into a game folder, manual fix or automatic scan
  alike, and the index the Settings restore list reads.

  goldberg.backupSetup() does the copying; this is the bookkeeping around it. Dependencies are
  arguments so the scan path (own user-data path and logger) and the tests can use it unchanged.
*/

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { EMULATOR_DLL_MARKER } = require('./crackLoaderDetect.js');
const { dedupeTree } = require('./dedupeStore.js');
const { pathKey } = require('./winHosts.js');
const { writeFileAtomicSync, readFileRetrySync, quarantineCorruptFile } = require('./replaceFile.js');

// Oldest entries fall off: this is a restore list, not an archive index.
const MAX_INDEX_ENTRIES = 80;
// Kept for each game, beside its first restore point.
const KEEP_LATEST = 5;
const FOLDER_NAME = / - GBE backup - /;
const STEAM_DLL = /^(?:steam_api(?:64)?\.dll|libsteam_api\.so)$/i;
// A batch fix takes one restore point per game; a single pass after the last one covers them all.
const DEDUPE_DELAY_MS = 15000;

let dedupeTimer = null;

function normalizePathKey(value) {
  return path.resolve(String(value || '')).toLowerCase();
}

function isPathInsideDir(value, root) {
  if (!value || !root) return false;
  const childKey = normalizePathKey(value);
  const rootKey = normalizePathKey(root);
  return childKey === rootKey || childKey.startsWith(rootKey + path.sep);
}

function indexFile(userDataPath) {
  return path.join(userDataPath, 'cfg/gbe-backups.db');
}

function backupRoot(userDataPath) {
  return path.join(userDataPath, 'backups', 'gbe');
}

function readIndex(userDataPath) {
  try {
    const data = JSON.parse(fs.readFileSync(indexFile(userDataPath), 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

// The index about to be rewritten: a file that is there and cannot be read throws, so it is never
// saved back empty, and a damaged one is set aside.
function readIndexToChange(userDataPath) {
  const file = indexFile(userDataPath);
  let raw;
  try {
    raw = readFileRetrySync(file, 'utf8');
  } catch (err) {
    if (err && err.code === 'ENOENT') return [];
    throw err;
  }
  try {
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (err) {
    if (!quarantineCorruptFile(file)) throw err;
    return [];
  }
}

function writeIndex(userDataPath, entries) {
  writeFileAtomicSync(indexFile(userDataPath), JSON.stringify(entries, null, 2));
}

function rememberBackup({ userDataPath, appid, gameDir, backupDir, manifest, log = null } = {}) {
  try {
    const resolvedBackup = path.resolve(backupDir);
    const entries = readIndexToChange(userDataPath).filter(
      (entry) => entry && normalizePathKey(entry.backupDir) !== normalizePathKey(resolvedBackup)
    );
    entries.push({
      appid: String(appid || ''),
      gameDir: path.resolve(gameDir),
      backupDir: resolvedBackup,
      createdAt: (manifest && manifest.createdAt) || new Date().toISOString(),
    });
    writeIndex(userDataPath, entries.slice(-MAX_INDEX_ENTRIES));
  } catch (err) {
    if (log) log.log(`[gbe-backup] could not remember backup => ${(err && err.message) || err}`);
  }
}

async function readManifest(backupDir) {
  try {
    const manifest = JSON.parse(await fs.promises.readFile(path.join(backupDir, 'backup.json'), 'utf8'));
    const at = Date.parse(manifest.createdAt);
    return manifest.gameDir && Number.isFinite(at) ? { gameDir: manifest.gameDir, at } : null;
  } catch {
    return null;
  }
}

// What only this restore point may hold: null when it has more than an emulator setup (the crack's
// files a switch moved in, a copy of the game's saves), else the hash of each dll that is no emulator.
async function originalsIn(backupDir) {
  const originals = [];
  const pending = [backupDir];
  while (pending.length > 0) {
    const dir = pending.pop();
    for (const entry of await fs.promises.readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name.toLowerCase() !== 'steam_settings') pending.push(full);
      } else if (STEAM_DLL.test(entry.name)) {
        const bytes = await fs.promises.readFile(full);
        if (!bytes.includes(EMULATOR_DLL_MARKER)) originals.push(crypto.createHash('sha256').update(bytes).digest('hex'));
      } else if (dir !== backupDir || entry.name !== 'backup.json') return null;
    }
  }
  return originals;
}

// Clears one game's restore points, oldest first in `points`, and returns the folders removed.
async function pruneGame(points) {
  const removed = [];
  const kept = new Set();
  for (const { dir } of [points[0], ...points.slice(-KEEP_LATEST)]) for (const hash of (await originalsIn(dir)) || []) kept.add(hash);
  for (const { dir } of points.slice(1, -KEEP_LATEST)) {
    const originals = await originalsIn(dir);
    if (originals && originals.every((hash) => kept.has(hash))) {
      await fs.promises.rm(dir, { recursive: true, force: true });
      removed.push(normalizePathKey(dir));
    }
    for (const hash of originals || []) kept.add(hash);
  }
  return removed;
}

/*
  Automatic fixes leave a restore point each time and nothing removed the old ones: 3 GB on one PC
  (#295). Each game keeps its first, its latest five, and any that holds something no other kept one
  has. Only folders AW Next made under its own backup root are looked at.
*/
async function pruneBackups(userDataPath, { log = null } = {}) {
  const root = backupRoot(userDataPath);
  const entries = await fs.promises.readdir(root, { withFileTypes: true }).catch(() => []);
  const games = new Map();
  for (const entry of entries) {
    if (!entry.isDirectory() || !FOLDER_NAME.test(entry.name)) continue;
    const dir = path.join(root, entry.name);
    const manifest = await readManifest(dir);
    if (!manifest) continue;
    const key = pathKey(path.resolve(manifest.gameDir));
    if (!games.has(key)) games.set(key, []);
    games.get(key).push({ dir, at: manifest.at });
  }
  const removed = new Set();
  for (const points of games.values()) {
    if (points.length <= KEEP_LATEST + 1) continue;
    try {
      for (const key of await pruneGame(points.sort((a, b) => a.at - b.at))) removed.add(key);
    } catch (err) {
      if (log) log.log(`[gbe-backup] could not clear old restore points => ${(err && err.message) || err}`);
    }
  }
  if (removed.size > 0) {
    try {
      const index = readIndexToChange(userDataPath);
      const left = index.filter((entry) => !entry || !removed.has(normalizePathKey(entry.backupDir)));
      if (left.length < index.length) writeIndex(userDataPath, left);
    } catch (err) {
      if (log) log.log(`[gbe-backup] could not update the restore list => ${(err && err.message) || err}`);
    }
    if (log) log.log(`[gbe-backup] ${removed.size} old restore point(s) cleared`);
  }
  return removed.size;
}

// Each restore point copies the emulator DLLs again; once written they share one copy on disk.
function scheduleDedupe(userDataPath, log) {
  clearTimeout(dedupeTimer);
  dedupeTimer = setTimeout(() => {
    dedupeTimer = null;
    pruneBackups(userDataPath, { log })
      .then(() => dedupeTree(backupRoot(userDataPath), { log }))
      .then(({ linked, savedBytes }) => {
        if (log && linked > 0) log.log(`[gbe-backup] ${linked} identical file(s) now share one copy, ${Math.round(savedBytes / 1048576)} MB freed`);
      })
      .catch((err) => {
        if (log) log.log(`[gbe-backup] dedupe failed => ${(err && err.message) || err}`);
      });
  }, DEDUPE_DELAY_MS);
  if (typeof dedupeTimer.unref === 'function') dedupeTimer.unref();
}

/*
  Copy a game's current emulator setup aside and record it for the restore list. A folder with
  nothing to save is reported as skipped rather than as a failure; any other error is the caller's
  to handle, because writing into the game folder without a restore point is its decision to make.
*/
function createBackup({ goldberg, userDataPath, appid, gameDir, steamSettings, log = null } = {}) {
  if (!goldberg || !userDataPath || !gameDir) throw new Error('createBackup: goldberg, userDataPath and gameDir are required');
  try {
    const localSteamSettings = isPathInsideDir(steamSettings, gameDir) ? steamSettings : null;
    const result = goldberg.backupSetup({
      gameDir,
      steamSettings: localSteamSettings,
      destinationRoot: backupRoot(userDataPath),
    });
    rememberBackup({ userDataPath, appid, gameDir, backupDir: result.backupDir, manifest: result.manifest, log });
    scheduleDedupe(userDataPath, log);
    if (log) log.log(`[${appid || '?'}] GBE/Goldberg pre-fix backup created => ${result.backupDir}`);
    return { ...result, skipped: false };
  } catch (err) {
    const message = (err && err.message) || String(err);
    if (/no steam_settings or Steam API DLL was found/i.test(message)) {
      if (log) log.log(`[${appid || '?'}] GBE/Goldberg pre-fix backup skipped (${message})`);
      return { skipped: true, reason: message };
    }
    throw new Error(`backup before emulator fix failed: ${message}`, { cause: err });
  }
}

module.exports = { createBackup, pruneBackups, rememberBackup, readIndex, indexFile, backupRoot, MAX_INDEX_ENTRIES };
