'use strict';

/*
  Heroic Games Launcher's GOG side, read and never written: its sign-in (gog_store/auth.json, written
  by gogdl), the account's name (gog_store/config.json), its library cache
  (store_cache/gog_library.json) and its installs (gog_store/installed.json). Heroic keeps them in
  %APPDATA%\heroic on Windows and in the XDG config folder on Linux, Flatpak's included.

  Heroic's own GOG session is never renewed from here: gogdl writes back the refresh token GOG
  returns, so a renewal made by AW could leave Heroic holding a dead one. Only game tokens are minted
  from it, without a new session, as comet does when Heroic starts a game.
*/

const fs = require('fs');
const path = require('path');
const gogAuth = require('./gogAuth.js');

const MAX_FILE_BYTES = 32 * 1024 * 1024;
const MAX_GAMES = 5000;
const MAX_TITLE = 256;
const PRODUCT_ID_RE = /^\d{1,20}$/;

function readJson(file) {
  try {
    if (fs.statSync(file).size > MAX_FILE_BYTES) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

// Heroic's config folders on this system: Windows through the hosts, Linux native then Flatpak.
function heroicDirs(options = {}) {
  const platform = options.platform || process.platform;
  if (platform === 'win32') {
    const { hostPath } = require('./winHosts.js');
    const hosts = options.hosts || require('./appHosts.js').appHosts();
    return hosts.filter((host) => host.kind === 'native').map((host) => hostPath(host, 'APPDATA', 'heroic')).filter(Boolean);
  }
  if (platform !== 'linux') return [];
  return require('./linuxLaunchers.js').heroicConfigDirs(options);
}

/*
  Heroic's GOG Galaxy session from its auth.json, as { userId, accessToken, refreshToken, expiresAt },
  or null. gogdl stamps `loginTime` in seconds when it writes a token.
*/
function readGalaxyAuth(dir) {
  const entry = readJson(path.join(dir, 'gog_store', 'auth.json'))?.[gogAuth.GALAXY_CLIENT_ID];
  if (!entry || typeof entry !== 'object') return null;
  const loginTime = Number(entry.loginTime);
  return gogAuth.parseToken(entry, Number.isFinite(loginTime) && loginTime > 0 ? loginTime * 1000 : 0);
}

function readUsername(dir) {
  const userData = readJson(path.join(dir, 'gog_store', 'config.json'))?.userData;
  return gogAuth.cleanName(userData && userData.username);
}

// Every Heroic install signed in to GOG: { dir, userId, displayName }.
function detect(options = {}) {
  const found = [];
  for (const dir of heroicDirs(options)) {
    const auth = readGalaxyAuth(dir);
    if (auth) found.push({ dir, userId: auth.userId, displayName: readUsername(dir) });
  }
  return found;
}

const cleanTitle = (value) => String(value == null ? '' : value).trim().slice(0, MAX_TITLE);

// The games of Heroic's GOG library cache, DLC and its redistributables entry left out: [{ productId, title }].
function ownedGames(dir) {
  const games = readJson(path.join(dir, 'store_cache', 'gog_library.json'))?.games;
  const out = [];
  const seen = new Set();
  for (const game of Array.isArray(games) ? games.slice(0, MAX_GAMES) : []) {
    const productId = String(game && game.app_name != null ? game.app_name : '');
    if (!PRODUCT_ID_RE.test(productId) || seen.has(productId) || (game.install && game.install.is_dlc)) continue;
    seen.add(productId);
    out.push({ productId, title: cleanTitle(game.title) });
  }
  return out;
}

// The executable Heroic recorded, kept only when it stays inside the game's folder.
function insideInstall(installPath, relative) {
  if (typeof relative !== 'string' || !relative || path.isAbsolute(relative)) return '';
  const full = path.resolve(installPath, ...relative.split(/[\\/]+/).filter(Boolean));
  return full.startsWith(path.resolve(installPath) + path.sep) ? full : '';
}

// The GOG games Heroic installed, by product id: { installPath, executable }. Read for discovery
// whether or not an account is connected.
function installedGames(dirs = heroicDirs()) {
  const out = new Map();
  for (const dir of dirs) {
    const installed = readJson(path.join(dir, 'gog_store', 'installed.json'))?.installed;
    for (const game of Array.isArray(installed) ? installed.slice(0, MAX_GAMES) : []) {
      const productId = String(game && game.appName != null ? game.appName : '');
      if (!PRODUCT_ID_RE.test(productId) || game.is_dlc || typeof game.install_path !== 'string' || !path.isAbsolute(game.install_path)) continue;
      const executable = insideInstall(game.install_path, game.executable);
      if (!out.has(productId)) out.set(productId, { installPath: game.install_path, executable });
    }
  }
  return out;
}

module.exports = { detect, heroicDirs, installedGames, ownedGames, readGalaxyAuth, readUsername };
