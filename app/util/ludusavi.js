'use strict';

/*
  Backs up a game's own saves with the Ludusavi the user installed. AW Next only says which game: where
  the backups go, how many are kept and how one is restored all stay in Ludusavi.
*/

const fs = require('fs');
const os = require('os');
const path = require('path');
const { canonicalSteamAppid } = require('./steamAppid.js');
const { emulatorPlatformOf, idSpaceOf, isLaunchable } = require('./sourceIdentity.js');

const LAST_BACKUP_FILE = 'cfg/ludusaviLast.json';
const FLATPAK_ID = 'com.github.mtkennerly.ludusavi';
const WINGET_PACKAGE = /^mtkennerly\.ludusavi/i;
const RESULT = Object.freeze({ SAVED: 'saved', NONE: 'none', UNKNOWN: 'unknown', FAILED: 'failed' });

function isFile(file) {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

function wingetCopies(localAppData) {
  const packages = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
  try {
    return fs.readdirSync(packages).filter((name) => WINGET_PACKAGE.test(name)).map((name) => path.join(packages, name, 'ludusavi.exe'));
  } catch {
    return [];
  }
}

// Where the installers of Ludusavi's own guide put it: WinGet, Scoop, Cargo or a folder of PATH.
function installedCopies({ platform, env, home }) {
  const name = platform === 'win32' ? 'ludusavi.exe' : 'ludusavi';
  const onPath = String(env.PATH || env.Path || '').split(path.delimiter).filter((dir) => path.isAbsolute(dir)).map((dir) => path.join(dir, name));
  const cargo = path.join(home, '.cargo', 'bin', name);
  if (platform !== 'win32') return [...onPath, path.join(home, '.local', 'bin', name), cargo];
  const winget = env.LOCALAPPDATA ? [path.join(env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links', name), ...wingetCopies(env.LOCALAPPDATA)] : [];
  return [...onPath, ...winget, path.join(env.SCOOP || path.join(home, 'scoop'), 'apps', 'ludusavi', 'current', name), cargo];
}

// How to start Ludusavi: { file, args, shown }, or null when it is nowhere. `chosen` is the user's pick.
function findLudusavi(chosen = '', { platform = process.platform, env = process.env, home = os.homedir(), flatpakRoots = ['/var/lib/flatpak', path.join(home, '.local', 'share', 'flatpak')] } = {}) {
  const file = [chosen, ...installedCopies({ platform, env, home })].find((candidate) => candidate && isFile(candidate));
  if (file) return { file, args: [], shown: file };
  if (platform === 'win32' || !flatpakRoots.some((root) => fs.existsSync(path.join(root, 'app', FLATPAK_ID)))) return null;
  return { file: 'flatpak', args: ['run', FLATPAK_ID], shown: `Flatpak (${FLATPAK_ID})` };
}

// A console game's saves are its emulator's, while Ludusavi would look for the PC game of that name.
const canBackUp = (game) => !!(game && game.name) && isLaunchable(game.source) && !emulatorPlatformOf(game.source);

const steamIdOf = (game) => canonicalSteamAppid(game.steamappid) || (idSpaceOf(game.source) ? '' : canonicalSteamAppid(game.appid));

// The Steam id wins over the name; `--normalized` forgives case, symbols and edition names.
function findArgs(game) {
  const steamId = steamIdOf(game);
  return ['find', '--api', '--backup', '--normalized', ...(steamId ? ['--steam-id', steamId] : []), '--', String(game.name)];
}

// `--force` answers the confirmation a hidden window could not.
const backupArgs = (title, winePrefix = '') => ['backup', '--force', '--api', ...(winePrefix ? ['--wine-prefix', winePrefix] : []), '--', title];

function parse(stdout) {
  try {
    return JSON.parse(stdout);
  } catch {
    return null;
  }
}

function bestTitle(reply) {
  const found = Object.entries((reply && reply.games) || {});
  return found.sort(([, a], [, b]) => (b.score || 0) - (a.score || 0)).map(([title]) => title)[0] || '';
}

/*
  Backs up one game: RESULT.SAVED, NONE (Ludusavi knows it, no save on this PC), UNKNOWN or FAILED.
  `run(file, args)` resolves { code, stdout, stderr } and never rejects.
*/
async function backUpGame({ command, game, winePrefix = '', run, log = () => {} }) {
  const ask = async (args) => {
    const answer = await run(command.file, [...command.args, ...args]);
    return { ...answer, reply: parse(answer.stdout) };
  };
  const failed = (step, { code, stderr }) => {
    log(`${step} failed for ${game.name} (${code}): ${String(stderr || '').trim().slice(0, 500)}`);
    return RESULT.FAILED;
  };
  const search = await ask(findArgs(game));
  if (!search.reply) return failed('search', search);
  const title = bestTitle(search.reply);
  if (!title) return RESULT.UNKNOWN;
  const backup = await ask(backupArgs(title, winePrefix));
  if (backup.code !== 0 || !backup.reply) return failed('backup', backup);
  return backup.reply.overall && backup.reply.overall.processedGames > 0 ? RESULT.SAVED : RESULT.NONE;
}

// The last backup, for Settings: { game, at, result }, or null.
function readLastBackup(userData) {
  try {
    const last = JSON.parse(fs.readFileSync(path.join(userData, LAST_BACKUP_FILE), 'utf8'));
    return last && typeof last.game === 'string' && Number.isFinite(last.at) && Object.values(RESULT).includes(last.result) ? last : null;
  } catch {
    return null;
  }
}

module.exports = { LAST_BACKUP_FILE, RESULT, backUpGame, backupArgs, canBackUp, findArgs, findLudusavi, readLastBackup };
