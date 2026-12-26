'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { listHosts, hostPath } = require(path.join(__dirname, 'winHosts.js'));
const { steamAppidForPath } = require(path.join(__dirname, 'winePrefixes.js'));
const linuxLaunchers = require(path.join(__dirname, 'linuxLaunchers.js'));

/*
  The one Wine or Proton prefix a game runs in, for a file its emulator reads there (Linux only).
  hostsFor() lists every prefix a game may have written to, which is right for reading; writing needs
  the prefix itself, so a game no launcher ties to an existing one gets null, never a guess.
*/

function realPath(p) {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

function within(dir, target) {
  if (!dir || !target) return false;
  const relative = path.relative(realPath(dir), realPath(target));
  return relative === '' || (relative.split(path.sep)[0] !== '..' && !path.isAbsolute(relative));
}

function modifiedAt(p) {
  try {
    return fs.statSync(p).mtimeMs;
  } catch {
    return 0;
  }
}

// Wine writes user.reg back when a prefix is closed, so the newest one is where the game ran last.
function lastUsed(hosts) {
  const stamped = hosts.map((host) => ({ host, prefix: modifiedAt(path.join(host.root, 'user.reg')), profile: modifiedAt(hostPath(host, 'LOCALAPPDATA')) }));
  stamped.sort((a, b) => b.prefix - a.prefix || b.profile - a.profile);
  return stamped.length > 0 ? stamped[0].host : null;
}

// What each launcher says about the game in `gameDir`: a test its prefix passes, one per launcher entry.
function launcherClaims(gameDir, ctx, shortcuts) {
  const starts = (entry) => (entry.executable ? within(gameDir, entry.executable) : realPath(entry.installPath) === realPath(gameDir));
  const proton = (appid) => (host) => host.kind === 'proton' && host.appid === appid;
  // Proton keeps the Windows folders of a prefix in its pfx folder.
  const at = (dir) => (host) => [dir, path.join(dir, 'pfx')].some((root) => realPath(root) === realPath(host.root));

  const steam = [steamAppidForPath(gameDir), ...shortcuts.filter((entry) => within(gameDir, entry.exe) || within(gameDir, entry.startDir)).map((entry) => entry.id)];
  const lutris = linuxLaunchers.lutrisGames(ctx).filter((entry) => entry.prefix && starts(entry));
  const heroicIds = [...linuxLaunchers.epicInstalls(ctx), ...linuxLaunchers.gogInstalls(ctx), ...linuxLaunchers.amazonInstalls(ctx), ...linuxLaunchers.heroicSideloads(ctx)]
    .filter((entry) => entry.launcher === 'heroic' && starts(entry))
    .map((entry) => entry.id);
  const heroic = linuxLaunchers.heroicPrefixes(ctx).filter((entry) => heroicIds.includes(entry.id));
  const bottles = linuxLaunchers.bottlesPrograms(ctx).filter((entry) => entry.prefix && starts(entry));
  return [...steam.filter(Boolean).map(proton), ...[...lutris, ...bottles].map((entry) => at(entry.prefix)), ...heroic.map((entry) => at(entry.winePrefix))];
}

const OWN_KINDS = ['wine', 'manual'];

/*
  The host of that prefix, or null when none is known yet: a shortcut or launcher entry has no prefix
  before its first launch. With no launcher naming the game, the only prefix left is taken when it is
  Wine's own or one the user added: a launcher's belongs to another game.
*/
function prefixHostFor(gameDir, { env = process.env, home = os.homedir(), hosts = listHosts(), shortcuts = require(path.join(__dirname, '..', 'parser', 'steamLibrary.js')).shortcutEntries() } = {}) {
  const prefixes = hosts.filter((host) => host.root);
  const holding = prefixes.filter((host) => within(host.root, gameDir));
  if (holding.length > 0) return lastUsed(holding);
  const claims = launcherClaims(gameDir, { env, home }, shortcuts);
  if (claims.length > 0) return lastUsed(prefixes.filter((host) => claims.some((claim) => claim(host))));
  const plain = prefixes.filter((host) => host.kind !== 'proton');
  return new Set(plain.map((host) => host.root)).size === 1 && OWN_KINDS.includes(plain[0].kind) ? lastUsed(plain) : null;
}

module.exports = { prefixHostFor };
