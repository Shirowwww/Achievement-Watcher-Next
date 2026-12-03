'use strict';

const fs = require('fs');
const path = require('path');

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
    let matches = byProcessName.get(processName);
    if (!matches) {
      matches = [];
      byProcessName.set(processName, matches);
    }
    matches.push(game);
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
]);

/*
  A row that knows where its game is installed claims a process of a shared name (above, or one
  several rows answer to) only when it starts from that install (#250). A distinctive name is the
  game's wherever it runs: a second copy of the game, another Steam library. A recorded exe that is
  gone says nothing, and neither does a process whose path is unreadable or only a bare name.
*/
function claimsProcess(game, filepath, { exePathFor = null, exists = fs.existsSync, shared = false } = {}) {
  const file = normalizePath(filepath);
  if (!game || !file.includes('/')) return true;
  if (!shared && !SHARED_BINARIES.has(file.slice(file.lastIndexOf('/') + 1))) return true;
  const known = [game.exePath, typeof exePathFor === 'function' ? exePathFor(game.appid) : ''].filter((exe) => exe && exists(exe));
  return known.length === 0 || known.some((exe) => sameInstall(exe, file));
}

// Several rows answering to one name make it a shared name for all of them.
function dropForeignInstalls(matches, filepath, options = {}) {
  const list = Array.isArray(matches) ? matches : [];
  const shared = options.shared || list.length > 1;
  return list.filter((game) => claimsProcess(game, filepath, { ...options, shared }));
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
function buildSeededSessions({ gameIndex, processes, now = Date.now(), createTimer = () => ({}), resolvePath = null, exePathFor = null, launchAppidFor = null }) {
  if (!Array.isArray(gameIndex) || !Array.isArray(processes)) return [];
  const gamesByProcessName = buildBinaryIndex(gameIndex);
  const sessionsByAppid = new Map();

  for (const proc of processes) {
    if (!proc || !Number.isFinite(Number(proc.pid))) continue;
    const pid = Number(proc.pid);
    let matches = getBinaryMatches(gamesByProcessName, proc.process || proc.name);
    let filepath = proc.filepath || '';
    let launchAppid = '';
    if (matches.length === 0 && typeof launchAppidFor === 'function') {
      launchAppid = launchAppidFor(pid);
      if (launchAppid) matches = gameIndex.filter((game) => game && String(game.appid) === launchAppid).slice(0, 1);
      if (matches.length > 0 && !filepath && typeof resolvePath === 'function') filepath = resolvePath(pid) || '';
    }
    if (matches.length === 0) continue;
    if (!filepath && typeof resolvePath === 'function') {
      try {
        filepath = resolvePath(pid) || '';
      } catch {
        filepath = '';
      }
    }
    matches = dropForeignInstalls(matches, filepath, { exePathFor });
    if (matches.length === 0) continue;
    let game = matches[0];
    if (matches.length > 1) {
      game = pickGameForProcess(matches, filepath, exePathFor);
      if (!game) continue; // still ambiguous - the normal creation watcher handles launches from now on
    }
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
  pickGameForProcess,
  mergeGameIndexes,
  snapshotActiveGames,
  describeActiveGames,
};
