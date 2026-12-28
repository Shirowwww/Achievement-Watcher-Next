'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const linuxLaunchers = require(path.join(__dirname, 'linuxLaunchers.js'));
const { steamAppidForPath } = require(path.join(__dirname, 'winePrefixes.js'));

/*
  How a game is started on Linux. AW never runs Wine itself: a Windows game goes back to the
  launcher that owns it (Steam, Lutris, Heroic) through that launcher's URI, which the desktop
  hands over with xdg-open. A native program is spawned directly. A Windows program no launcher
  claims is opened through the desktop's own file association, so whatever the user set up for
  .exe files (Wine, Bottles, nothing) decides.
*/

function realOrSelf(p) {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

// True when `file` is `dir` itself or sits below it.
function isInside(file, dir) {
  if (!file || !dir) return false;
  const relative = path.relative(realOrSelf(dir), realOrSelf(file));
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function numericAppid(appid) {
  const id = String(appid == null ? '' : appid).trim();
  return /^[0-9]+$/.test(id) ? id : '';
}

/*
  `lutris:rungame/<slug>` starts a Lutris game. A game is ours when its config names this
  executable, or when the executable lives inside the prefix the config sets up.
*/
function lutrisSlugForPath(exe, ctx) {
  const games = linuxLaunchers.lutrisGames(ctx);
  const game = games.find((entry) => entry.executable && realOrSelf(entry.executable) === realOrSelf(exe)) || games.find((entry) => isInside(exe, entry.prefix));
  return game ? game.id : '';
}

const HEROIC_RUNNERS = { epic: 'legendary', gog: 'gog', amazon: 'nile', sideload: 'sideload' };

function heroicUrlForPath(exe, ctx) {
  const installs = [...linuxLaunchers.epicInstalls(ctx), ...linuxLaunchers.gogInstalls(ctx), ...linuxLaunchers.amazonInstalls(ctx), ...linuxLaunchers.heroicSideloads(ctx)];
  const install = installs.find((entry) => entry.launcher === 'heroic' && isInside(exe, entry.installPath));
  // The path form is the one every Heroic release reads; the query form only exists in newer ones.
  if (install) return `heroic://launch/${HEROIC_RUNNERS[install.store]}/${encodeURIComponent(install.id)}`;
  // A game whose files are inside its own Heroic prefix is still named by its settings.
  const prefixed = linuxLaunchers.heroicPrefixes(ctx).find((entry) => isInside(exe, entry.winePrefix));
  return prefixed ? `heroic://launch/${encodeURIComponent(prefixed.id)}` : '';
}

// The prefix of a non-Steam game is named by its shortcut's id, which this link does not start.
const FIRST_SHORTCUT_ID = 0x80000000;

function isWindowsProgram(exe) {
  return /\.(exe|bat|cmd|com|msi|lnk)$/i.test(String(exe || ''));
}

/*
  The launch plan for one game: { kind: 'uri', url, launcher } to hand to the desktop,
  { kind: 'spawn' } for a native program, or { kind: 'open' } for the desktop's file association.
  `game` is the library record (Steam-owned games carry `steamOfficial` and a numeric appid).
*/
function planLaunch({ exe, game } = {}, { env = process.env, home = os.homedir() } = {}) {
  const ctx = { env, home };
  const steamOwned = game && game.steamOfficial && numericAppid(game.appid);
  if (steamOwned) return { kind: 'uri', launcher: 'steam', url: `steam://rungameid/${steamOwned}` };
  if (!exe) return null;
  const steamAppid = steamAppidForPath(exe);
  if (steamAppid && Number(steamAppid) < FIRST_SHORTCUT_ID) return { kind: 'uri', launcher: 'steam', url: `steam://rungameid/${steamAppid}` };
  const slug = lutrisSlugForPath(exe, ctx);
  if (slug) return { kind: 'uri', launcher: 'lutris', url: `lutris:rungame/${encodeURIComponent(slug)}` };
  const heroic = heroicUrlForPath(exe, ctx);
  if (heroic) return { kind: 'uri', launcher: 'heroic', url: heroic };
  return { kind: isWindowsProgram(exe) ? 'open' : 'spawn' };
}

function decodedClean(segment) {
  try {
    return !/[\0\r\n]/.test(decodeURIComponent(segment));
  } catch {
    return false;
  }
}

/*
  Only the launch links planLaunch() builds reach xdg-open: a Steam appid, a Lutris slug, a Heroic
  game by runner (or by prefix, the older form), or Heroic's query form with a known runner. A path,
  a file:// link or a second argument hidden in the text is refused before anything starts.
*/
function isLaunchUri(url) {
  const uri = String(url == null ? '' : url);
  if (!uri || uri.length > 2048 || /[\s\0]/.test(uri)) return false;
  if (/^steam:\/\/rungameid\/[0-9]+$/.test(uri)) return true;
  const segment = /^(?:lutris:rungame\/|heroic:\/\/launch\/(?:(?:legendary|gog|nile|sideload)\/)?)([^/?#]+)$/.exec(uri);
  if (segment) return decodedClean(segment[1]);
  try {
    const parsed = new URL(uri);
    const keys = [...parsed.searchParams.keys()];
    return (
      parsed.protocol === 'heroic:' &&
      parsed.hostname === 'launch' &&
      ['', '/'].includes(parsed.pathname) &&
      !parsed.username && !parsed.password && !parsed.port && !parsed.hash &&
      ['legendary', 'gog'].includes(parsed.searchParams.get('runner')) &&
      parsed.searchParams.getAll('runner').length === 1 &&
      parsed.searchParams.getAll('appName').length === 1 &&
      Boolean(parsed.searchParams.get('appName')) &&
      keys.every((key) => key === 'appName' || key === 'runner') &&
      !/[\0\r\n]/.test(parsed.searchParams.get('appName'))
    );
  } catch {
    return false;
  }
}

/*
  Hands a launcher URI to the desktop through xdg-open. Electron's shell.openExternal goes through the
  OpenURI portal first and reports success even where no portal answers, so a click could do nothing
  and say nothing; xdg-open's exit code says whether a handler took the link. Outside a full desktop
  xdg-open runs the launcher in the foreground, so a launch still running after `settleMs` counts as
  taken rather than being waited for.
*/
function openUri(url, { start = spawn, settleMs = 5000 } = {}) {
  if (!isLaunchUri(url)) return Promise.reject(new Error(`not a game launch link: ${JSON.stringify(String(url).slice(0, 200))}`));
  return new Promise((resolve, reject) => {
    const child = start('xdg-open', [url], { detached: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (chunk) => (stderr = (stderr + chunk).slice(-2048)));
    const settled = setTimeout(() => {
      child.unref();
      resolve();
    }, settleMs);
    child.on('error', (err) => {
      clearTimeout(settled);
      reject(err);
    });
    child.on('exit', (code) => {
      clearTimeout(settled);
      if (code === 0) return resolve();
      const detail = stderr.trim();
      reject(new Error(code === 3 || code === 4 ? `no application handles ${url.split(':')[0]}: links${detail ? ` (${detail})` : ''}` : detail || `xdg-open exited with ${code}`));
    });
  });
}

module.exports = { planLaunch, isWindowsProgram, openUri, isLaunchUri };
