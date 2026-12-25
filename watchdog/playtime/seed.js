'use strict';

const fs = require('fs');
const path = require('path');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const { isAntiCheatBootstrapper } = require(sharedAppModulePath('util/launchBootstrappers.js'));
const { foldAccents, normAlnum: normalizeForSimilarity } = require(sharedAppModulePath('util/fuzzyAppid.js'));

// Seed already-running games so their playtime is recorded on exit.

function normalizeBinary(binary) {
  return typeof binary === 'string' ? binary.trim().toLowerCase() : '';
}

// Case-insensitive match of a running process name against a game's stored binary, tolerating the
// Unreal Engine "<name>-Win64-Shipping.exe" variant.
function binaryMatchesProcess(binary, process) {
  const b = normalizeBinary(binary);
  if (!b) return false;
  const p = String(process || '').toLowerCase();
  if (!p) return false;
  return b === p || b.replace('.exe', '-win64-shipping.exe') === p;
}

function buildBinaryIndex(gameIndex) {
  const byProcessName = new Map();
  if (!gameIndex || typeof gameIndex[Symbol.iterator] !== 'function') return byProcessName;

  const add = (processName, game) => {
    const matches = byProcessName.get(processName);
    // A literal holds one slot; pushing to an empty array reserves 17, for 200,000 names in a large catalogue.
    if (matches) matches.push(game);
    else byProcessName.set(processName, [game]);
  };

  for (const game of gameIndex) {
    if (!game) continue;
    const binary = normalizeBinary(game.binary);
    if (!binary) continue;
    add(binary, game);

    const shippingVariant = binary.replace('.exe', '-win64-shipping.exe');
    // Only .exe names get an Unreal shipping alias.
    if (shippingVariant !== binary) add(shippingVariant, game);
  }

  return byProcessName;
}

// Preserve game-index order; live filters are applied later.
function getBinaryMatches(binaryIndex, process) {
  if (!(binaryIndex instanceof Map)) return [];
  return binaryIndex.get(String(process || '').toLowerCase()) || [];
}

// Paths as the process monitor, the index and cfg/exeList.db spell them, made comparable.
function normalizePath(value) {
  return String(value || '')
    .replace(/[\\/]+/g, '/')
    .replace(/\/+$/, '')
    .toLowerCase();
}

function parentDir(normalized) {
  const cut = normalized.lastIndexOf('/');
  return cut < 0 ? '' : normalized.slice(0, cut);
}

const STEAM_INSTALL_ROOT = /^(.*\/steamapps\/common\/[^/]+)\//;

// An Unreal game runs from <root>\<Project>\Binaries\Win64 while its launcher sits at <root>.
const UNREAL_BINARIES = /\/[^/]+\/binaries\/(?:win64|win32|wingdk)$/;

// The process runs from the install of this known exe: its folder or below, or the same Steam game folder.
function sameInstall(knownExe, file) {
  let folder = parentDir(normalizePath(knownExe));
  if (UNREAL_BINARIES.test(folder)) folder = folder.replace(UNREAL_BINARIES, '');
  if (folder && file.startsWith(folder + '/')) return true;
  const root = STEAM_INSTALL_ROOT.exec(normalizePath(knownExe));
  return Boolean(root) && file.startsWith(root[1] + '/');
}

/*
  Executable names many unrelated games run: RPG Maker and NW.js games, emulator loaders, runtimes.
  Measured on users' playtime logs: "Game.exe" and "steamclient_loader_x64.exe" opened sessions for
  the wrong game (#250).
*/
const SHARED_BINARIES = new Set([
  'game.exe', 'nw.exe', 'launcher.exe', 'start.exe', 'play.exe', 'run.exe', 'main.exe', 'app.exe',
  'client.exe', 'dosbox.exe', 'scummvm.exe', 'java.exe', 'javaw.exe', 'python.exe', 'pythonw.exe',
  'steamclient_loader.exe', 'steamclient_loader_x64.exe', 'steamclient_loader_x86.exe', 'ue4game-win64-shipping.exe',
  'setup.exe', 'install.exe', 'launch.exe',
]);

// Every Easy Anti-Cheat game starts through the same start_protected_game.exe, so those are shared too.
function isSharedBinary(file) {
  const name = file.slice(file.lastIndexOf('/') + 1);
  return SHARED_BINARIES.has(name) || isAntiCheatBootstrapper(name);
}

// Loose local echo of exeDetect.js's nameSimilarity(), kept separate rather than pulling the
// app-side exe-detection module into this long-running daemon for one heuristic.
function tokenizeForSimilarity(value) {
  return foldAccents(value)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);
}

// Does the running process's own folder look like it belongs to this game?
function relatedToFolder(name, filepath) {
  return relatedNames(name, path.basename(path.dirname(String(filepath || ''))));
}

// The same check up a few levels: a loader or launcher often sits in _ColdClient or Binaries\Win64.
const ANCESTOR_LEVELS = 4;
function relatedToAncestors(name, filepath) {
  let dir = path.dirname(String(filepath || '').replace(/\\/g, '/'));
  for (let level = 0; level < ANCESTOR_LEVELS; level++) {
    const parent = path.dirname(dir);
    if (relatedNames(name, path.basename(dir))) return true;
    if (!parent || parent === dir) break;
    dir = parent;
  }
  return false;
}

function relatedNames(name, folder) {
  const a = normalizeForSimilarity(name);
  const b = normalizeForSimilarity(folder);
  if (!a || !b) return false;
  if (a === b) return true;
  const ratio = Math.min(a.length, b.length) / Math.max(a.length, b.length);
  if ((a.includes(b) || b.includes(a)) && ratio >= 0.55) return true;
  // A short, generic install folder ("Khazan") is fair evidence for a longer subtitled title ("The
  // First Berserker: Khazan") even though the substring-ratio check above is too strict for it - a
  // whole distinctive word shared between the name and the folder is real corroboration either way.
  const nameTokens = tokenizeForSimilarity(name);
  return nameTokens.includes(b) || tokenizeForSimilarity(folder).some((t) => nameTokens.includes(t));
}

/*
  A row that knows where its game is installed claims a process of a shared name (above, or one
  several rows answer to) only when it starts from that install (#250). A distinctive name is the
  game's wherever it runs: a second copy of the game, another Steam library. A recorded exe that is
  gone says nothing, and neither does a process whose path is unreadable or only a bare name.
*/
function claimsProcess(game, filepath, { exePathFor = null, exists = fs.existsSync, shared = false } = {}) {
  const file = normalizePath(filepath);
  if (!game || !file.includes('/')) return true;
  if (!shared && !isSharedBinary(file)) return true;
  const known = [game.exePath, typeof exePathFor === 'function' ? exePathFor(game.appid) : ''].filter((exe) => exe && exists(exe));
  return known.length === 0 || known.some((exe) => sameInstall(exe, file));
}

/*
  A row with no known install cannot vouch for a shared executable name (#262: Rocket League's
  Launcher.exe is not an uninstalled METAL GEAR SOLID 2). It needs the process under Steam's
  install folder for that appid, or under a folder named like the game.
*/
function hasLocalEvidence(game, filepath, { exePathFor = null, installDirFor = null, shared = false } = {}) {
  const file = normalizePath(filepath);
  if (!game || !file.includes('/')) return true;
  if (!shared && !isSharedBinary(file)) return true;
  // A recorded exe, even one that is gone, keeps the name match: a hand-added game may have moved.
  if (game.exePath || (typeof exePathFor === 'function' && exePathFor(game.appid))) return true;
  const installDir = typeof installDirFor === 'function' ? normalizePath(installDirFor(game)) : '';
  if (installDir && file.startsWith(installDir + '/')) return true;
  return relatedToAncestors(game.name, filepath);
}

const rowForAppid = (gameIndex, appid) => gameIndex.filter((game) => game && String(game.appid) === appid).slice(0, 1);

// Several rows answering to one name make it a shared name for all of them.
function dropForeignInstalls(matches, filepath, options = {}) {
  const list = Array.isArray(matches) ? matches : [];
  const shared = options.shared || list.length > 1;
  const needsEvidence = options.requireEvidence !== false;
  return list.filter((game) => claimsProcess(game, filepath, { ...options, shared }) && (!needsEvidence || hasLocalEvidence(game, filepath, { ...options, shared })));
}

// Whether a running process is this game's: its name, and its folder when the row knows its install.
function runsGame(game, processes, { resolvePath = null, ...options } = {}) {
  if (!game || !game.binary || !Array.isArray(processes)) return false;
  return processes.some((proc) => {
    if (!proc || !binaryMatchesProcess(game.binary, proc.process || proc.name)) return false;
    let filepath = proc.filepath || '';
    if (!filepath && typeof resolvePath === 'function') {
      try {
        filepath = resolvePath(Number(proc.pid)) || '';
      } catch {
        filepath = '';
      }
    }
    return claimsProcess(game, filepath, options);
  });
}

/*
  Several index rows answer to one executable name: two games named after the same thing, or an old
  catalogue row beside the library's own. The install folder is what tells them apart. The row whose
  executable is the file that just started wins; failing that, the one whose install folder holds
  it. Null when the paths settle nothing, so the caller can keep looking.
*/
function pickGameForProcess(matches, filepath, exePathFor) {
  const list = Array.isArray(matches) ? matches : [];
  if (list.length === 1) return list[0];
  const file = normalizePath(filepath);
  if (list.length === 0 || !file) return null;

  const exact = [];
  const sameFolder = [];
  for (const game of list) {
    if (!game) continue;
    const known = game.exePath || (typeof exePathFor === 'function' ? exePathFor(game.appid) : '');
    const exe = normalizePath(known);
    if (!exe) continue;
    if (exe === file) exact.push(game);
    else {
      const folder = parentDir(exe);
      if (folder && file.startsWith(folder + '/')) sameFolder.push(game);
    }
  }
  if (exact.length === 1) return exact[0];
  if (exact.length === 0 && sameFolder.length === 1) return sameFolder[0];
  return null;
}

/*
  A card added by hand carries an id of its own and may name the launcher, so the game's program only
  answers to the row of its Steam appid. The hand-added row installed in that folder is the one played.
*/
function libraryCopyOf(game, rows, filepath, exePathFor) {
  const file = normalizePath(filepath);
  if (!game || !file) return game;
  const exeOf = (row) => row.exePath || (typeof exePathFor === 'function' ? exePathFor(row.appid) : '');
  if (exeOf(game) && sameInstall(exeOf(game), file)) return game;
  const copies = (rows || []).filter((row) => row && row !== game && row.steamappid && String(row.steamappid) === String(game.appid) && exeOf(row) && sameInstall(exeOf(row), file));
  return copies.length === 1 ? copies[0] : game;
}

/*
  The Watchdog reads two indexes: cfg/gameIndex.json, which the app seeds from the installs it
  found on this disk, and the catalogue a pre-3.x install downloaded into steam_cache/schema and
  nothing has refreshed since. A catalogue row is a guess about every copy of an executable name;
  the app's row is about one folder on this machine, so where both name the same executable the
  catalogue's claim goes. One file stores appids as strings and the other as numbers, so every
  row leaves here with a string appid.
*/
function mergeGameIndexes(catalogue, userRows) {
  const rows = (list) =>
    (Array.isArray(list) ? list : []).filter((game) => game && game.appid != null).map((game) => ({ ...game, appid: String(game.appid) }));
  const user = rows(userRows);
  const known = new Set(user.map((game) => game.appid));
  const claimed = new Set(user.map((game) => normalizeBinary(game.binary)).filter(Boolean));
  const yielded = [];
  const list = [];
  for (const game of rows(catalogue)) {
    if (known.has(game.appid)) continue;
    if (claimed.has(normalizeBinary(game.binary))) {
      yielded.push({ appid: game.appid, name: game.name, binary: game.binary });
      game.binary = '';
    }
    list.push(game);
  }
  return { list: list.concat(user), yielded };
}

// Return metadata snapshots without exposing timer or PID state.
function snapshotActiveGames(sessions) {
  if (!Array.isArray(sessions)) return [];
  return sessions
    .filter((session) => session && session.appid != null)
    .map(({ pids, timer, ...game }) => ({ ...game }));
}

// Select the overlay target from active sessions.
function describeActiveGames(sessions) {
  const games = snapshotActiveGames(sessions);
  return {
    games,
    overlayGame: games.length > 0 ? games[games.length - 1] : null,
  };
}

// Build sessions from task-list snapshots; tests inject the timer. The snapshot carries no image
// paths, so `resolvePath` is asked for one only for a process some game answers to.
// `launchAppidFor(pid)` names the appid a process was launched for (Steam's SteamAppId on Linux):
// it seeds a game whose running binary the index does not know by name.
function buildSeededSessions({ gameIndex, processes, now = Date.now(), createTimer = () => ({}), resolvePath = null, exePathFor = null, launchAppidFor = null, installDirFor = null }) {
  if (!Array.isArray(gameIndex) || !Array.isArray(processes)) return [];
  const gamesByProcessName = buildBinaryIndex(gameIndex);
  const sessionsByAppid = new Map();

  for (const proc of processes) {
    if (!proc || !Number.isFinite(Number(proc.pid))) continue;
    const pid = Number(proc.pid);
    let matches = getBinaryMatches(gamesByProcessName, proc.process || proc.name);
    let filepath = proc.filepath || '';
    let launchAppid = '';
    let byLaunch = false;
    const byName = matches.length > 0;
    if (!byName && typeof launchAppidFor === 'function') {
      launchAppid = launchAppidFor(pid);
      if (launchAppid) matches = rowForAppid(gameIndex, launchAppid);
      byLaunch = matches.length > 0;
    }
    if (matches.length === 0) continue;
    if (!filepath && typeof resolvePath === 'function') {
      try {
        filepath = resolvePath(pid) || '';
      } catch {
        filepath = '';
      }
    }
    // A launch appid is evidence of its own; a bare name needs the row to know its install or the path to fit.
    matches = dropForeignInstalls(matches, filepath, { exePathFor, installDirFor, requireEvidence: !byLaunch });
    if (matches.length === 0 && byName && typeof launchAppidFor === 'function') {
      launchAppid = launchAppidFor(pid);
      if (launchAppid) matches = dropForeignInstalls(rowForAppid(gameIndex, launchAppid), filepath, { exePathFor, requireEvidence: false });
      if (matches.length === 0) launchAppid = '';
    }
    if (matches.length === 0) continue;
    let game = matches[0];
    if (matches.length > 1) {
      game = pickGameForProcess(matches, filepath, exePathFor);
      if (!game) continue; // still ambiguous - the normal creation watcher handles launches from now on
    }
    game = libraryCopyOf(game, gameIndex, filepath, exePathFor);
    const existing = sessionsByAppid.get(game.appid);
    if (existing) {
      existing.pids.add(pid);
      if (launchAppid) existing.launchAppid = launchAppid;
      continue;
    }
    sessionsByAppid.set(game.appid, {
      appid: game.appid,
      name: game.name,
      binary: game.binary,
      icon: game.icon,
      source: game.source || '',
      steamappid: game.steamappid,
      iconUrl: game.iconUrl,
      headerUrl: game.headerUrl,
      portraitUrl: game.portraitUrl,
      pids: new Set([pid]),
      timer: createTimer(now),
      exePath: filepath,
      gameDir: filepath ? path.dirname(filepath) : '',
      launchAppid,
      seeded: true,
      startedAt: now,
    });
  }
  return [...sessionsByAppid.values()];
}

module.exports = {
  binaryMatchesProcess,
  claimsProcess,
  dropForeignInstalls,
  runsGame,
  buildBinaryIndex,
  buildSeededSessions,
  getBinaryMatches,
  hasLocalEvidence,
  libraryCopyOf,
  pickGameForProcess,
  relatedNames,
  relatedToFolder,
  mergeGameIndexes,
  snapshotActiveGames,
  describeActiveGames,
};
