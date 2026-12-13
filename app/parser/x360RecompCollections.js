'use strict';

/*
  Two launchers that hold several recompiled Xbox 360 games and start one by argument:

    EVAC ("EVAC PC LABEL.exe"): its catalogue (ps4RecompEvac.js) lists each game's backend; an
      xbox360 game's dump is game-data/<id> (or config.ini's data_dir), and every player profile
      keeps user-data/<id>/<profile>/achievements/<TITLEID>.toml. Started with --game <id>.
    COGBox (CogBox.exe): Gears of War 1, 2, 3 and Judgment, each in its own folder with port
      executables, profiles user and user-p<N> holding achievements/<TITLEID>.toml, and an exported
      catalogue at achievements/<TITLEID>/catalog.txt with icons/<id>.png. Started with --play <key>.

  A collection owns its folder: the generic walk does not go inside it, so one profile's list is
  never taken for another game's, and an EVAC folder's PS4 games stay with the PS4 reader.
*/

const fs = require('fs');
const path = require('path');
const evac = require(path.join(__dirname, 'ps4RecompEvac.js'));
const { allowedFromConfig } = require(path.join(__dirname, '..', 'util', 'winHosts.js'));

const COGBOX_EXE = 'cogbox.exe';
const COGBOX_GAMES = [
  { id: '4D5307D5', folder: 'Gears1', key: 'gears1', title: 'Gears of War', exe: 'gow1.exe', ports: ['port'] },
  { id: '4D53082D', folder: 'Gears2', key: 'gears2', title: 'Gears of War 2', exe: 'gow2.exe', ports: ['port-tu6', 'port-disc'] },
  { id: '4D5308AB', folder: 'Gears3', key: 'gears3', title: 'Gears of War 3', exe: 'gow3.exe', ports: ['port-tu6', 'port-disc'] },
  { id: '4D530A26', folder: 'Judgment', key: 'judgment', title: 'Gears of War: Judgment', exe: 'gowj.exe', ports: ['port'] },
];
const COGBOX_PROFILE = /^user(?:-p(?:[2-9]|[1-9]\d+))?$/i;
const CATALOG_HEADER = '# COGBox achievement catalog 1';
const MAX_PROFILES = 128;
const MAX_CATALOG_BYTES = 1024 * 1024;
const MAX_ICON_BYTES = 8 * 1024 * 1024;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function listing(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

// A child named in any case, as a Windows program finds it; links are not followed.
function child(dir, name) {
  const entry = listing(dir).find((item) => item.name.toLowerCase() === name.toLowerCase() && !item.isSymbolicLink());
  return path.join(dir, entry ? entry.name : name);
}

function isFile(file) {
  try {
    const stat = fs.lstatSync(file);
    return stat.isFile() && !stat.isSymbolicLink();
  } catch {
    return false;
  }
}

function isProgram(file) {
  let fd;
  try {
    if (!isFile(file)) return false;
    fd = fs.openSync(file, 'r');
    const head = Buffer.alloc(2);
    return fs.readSync(fd, head, 0, 2, 0) === 2 && head.toString('latin1') === 'MZ';
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

// A folder a collection's settings name, as the launcher would open it from `root`; '' when not allowed.
function settingPath(root, value) {
  const text = String(value || '').trim();
  if (!text || /[\0\r\n]/.test(text)) return '';
  let dir = '';
  if (process.platform === 'win32') dir = path.resolve(root, text);
  else if (path.isAbsolute(text)) dir = path.normalize(text);
  else if (/^[a-z]:[\\/]/i.test(text)) dir = /^z:/i.test(text) ? path.resolve('/', text.slice(3).replace(/\\/g, '/')) : '';
  else dir = path.resolve(root, text.replace(/\\/g, '/'));
  return dir && allowedFromConfig(dir, root) ? dir : '';
}

const tomlOf = (profileDir, titleId) => path.join(child(profileDir, 'achievements'), `${titleId}.toml`);

// EVAC: every profile folder of one game, "default" first even before it exists.
function evacProfileFiles(userBase, titleId) {
  const names = listing(userBase)
    .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() && evac.token(entry.name))
    .map((entry) => entry.name)
    .slice(0, MAX_PROFILES);
  const ordered = ['default', ...names.filter((name) => name.toLowerCase() !== 'default').sort()];
  return ordered.map((name) => tomlOf(path.join(userBase, name), titleId));
}

/*
  The Xbox 360 games of an EVAC folder as unlock-list targets. `readTitleId` reads a default.xex: the
  title comes from the game's own dump, so a catalogue entry without one is not installed. Two entries
  of one title are both refused: their lists could not be told apart.
*/
function evacTargets(root, readTitleId) {
  const games = evac.backendGames(root, 'xbox360', (value) => settingPath(root, value)).flatMap((game) => {
    const xexFile = child(game.gameDir, 'default.xex');
    const titleId = isFile(xexFile) ? readTitleId(xexFile) : '';
    if (!titleId) return [];
    const profileFiles = evacProfileFiles(game.userBase, titleId);
    return [{
      format: 'toml',
      collection: 'evac',
      evacId: game.id,
      titleId,
      file: profileFiles[0],
      profileFiles,
      pendingRoot: game.userBase,
      gameDir: game.gameDir,
      exe: game.launcher,
      exeAuthoritative: true,
      launchArgs: `--game ${game.id}`,
      xex: xexFile,
      folder: game.name,
    }];
  });
  const shared = new Set(games.filter((game) => games.some((other) => other !== game && other.titleId === game.titleId)).map((game) => game.titleId));
  return games.filter((game) => !shared.has(game.titleId));
}

// COGBox's own ini as "section.key" -> value.
function readCogboxIni(file) {
  const values = {};
  let section = '';
  let text = '';
  try {
    if (isFile(file)) text = fs.readFileSync(file, 'utf8');
  } catch {
    return values;
  }
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || /^[;#]/.test(trimmed)) continue;
    const heading = /^\[([^\]]+)\]$/.exec(trimmed);
    if (heading) {
      section = heading[1].trim().toLowerCase();
      continue;
    }
    const at = trimmed.indexOf('=');
    if (at > 0) values[`${section}.${trimmed.slice(0, at).trim().toLowerCase()}`] = trimmed.slice(at + 1).trim();
  }
  return values;
}

/*
  COGBox's exported catalogue: a header line, then title=, game=, language= and one [achievement]
  block per entry (id, label, description, unachieved, gamerscore, flags, image). Throws on anything
  else: a half-written export is read again later, never half-trusted.
*/
function parseCatalog(text, expectedId) {
  const lines = String(text || '').split(/\r?\n/);
  if ((lines.shift() || '').replace(/^\uFEFF/, '') !== CATALOG_HEADER) throw new Error('not a COGBox achievement catalog');
  const header = Object.create(null);
  const rows = [];
  let current = header;
  const decode = (value) => value.replace(/\\(\\|n)/g, (match, char) => (char === 'n' ? '\n' : '\\'));
  for (const line of lines) {
    if (!line.trim() || line.startsWith('#')) continue;
    if (line === '[achievement]') {
      current = Object.create(null);
      rows.push(current);
      continue;
    }
    const at = line.indexOf('=');
    if (at < 1 || Object.hasOwn(current, line.slice(0, at))) throw new Error('incomplete or duplicate COGBox catalog field');
    current[line.slice(0, at)] = decode(line.slice(at + 1));
  }
  const titleId = String(header.title || '').replace(/^0x/i, '').toUpperCase();
  if (titleId !== expectedId || !String(header.game || '').trim() || !/^\d+$/.test(header.language || '') || rows.length === 0) {
    throw new Error('COGBox catalog of another title or without entries');
  }
  const uint = (value) => {
    if (!/^\d+$/.test(value || '') || Number(value) > 0xffffffff) throw new Error('invalid COGBox catalog number');
    return Number(value);
  };
  const seen = new Set();
  const achievements = rows.map((row) => {
    const id = uint(row.id);
    if (id === 0 || seen.has(id) || !String(row.label || '').trim() || row.description === undefined || row.unachieved === undefined) {
      throw new Error('duplicate or incomplete COGBox achievement');
    }
    seen.add(id);
    return { id, label: row.label, description: row.description, unachieved: row.unachieved, gamerscore: uint(row.gamerscore), flags: uint(row.flags), imageId: uint(row.image) };
  });
  return { title: header.game.trim(), language: Number(header.language), achievements };
}

function readCatalog(file, titleId) {
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_CATALOG_BYTES) return null;
    return parseCatalog(fs.readFileSync(file, 'utf8'), titleId);
  } catch {
    return null;
  }
}

// An exported icon, only when it is a whole PNG (signature and IEND chunk).
function catalogIcon(catalogFile, id) {
  const file = child(child(path.dirname(catalogFile), 'icons'), `${id}.png`);
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 33 || stat.size > MAX_ICON_BYTES) return '';
    const bytes = fs.readFileSync(file);
    return bytes.subarray(0, 8).equals(PNG_SIGNATURE) && bytes.subarray(-8, -4).toString('latin1') === 'IEND' ? file : '';
  } catch {
    return '';
  }
}

// COGBox profiles: user is the default one, user-p<N> the others.
function cogboxProfileFiles(installRoot, titleId) {
  const names = listing(installRoot)
    .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() && COGBOX_PROFILE.test(entry.name))
    .map((entry) => entry.name)
    .slice(0, MAX_PROFILES);
  const others = names.filter((name) => name.toLowerCase() !== 'user').sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return [path.join(installRoot, names.find((name) => name.toLowerCase() === 'user') || 'user'), ...others.map((name) => path.join(installRoot, name))].map((dir) => tomlOf(dir, titleId));
}

// The collection folder and launcher of `dir`, which is either COGBox's folder or one of its game folders.
function cogboxLocation(dir) {
  const own = child(dir, 'CogBox.exe');
  if (path.basename(own).toLowerCase() === COGBOX_EXE && isProgram(own)) return { collection: dir, launcher: own, only: '' };
  const game = COGBOX_GAMES.find((entry) => entry.folder.toLowerCase() === path.basename(dir).toLowerCase());
  if (!game) return null;
  const launcher = child(path.dirname(dir), 'CogBox.exe');
  return isProgram(launcher) ? { collection: path.dirname(dir), launcher, only: game.id } : null;
}

/*
  The installed games of a COGBox folder. Releases ship every slot, so a game counts only with a
  port executable AND one of: its catalogue export, its own default.xex, a saved list.
*/
function cogboxTargets(location, readTitleId) {
  const settings = readCogboxIni(child(location.collection, 'CogBox.ini'));
  return COGBOX_GAMES.filter((game) => !location.only || game.id === location.only).flatMap((game) => {
    const installRoot = child(location.collection, game.folder);
    const ports = game.ports.map((folder) => child(child(installRoot, folder), game.exe));
    for (const key of ['porttu', 'portdisc']) {
      const custom = settingPath(location.collection, settings[`${game.key}.${key}`]);
      if (custom) ports.push(custom);
    }
    const programs = [...new Set(ports)].filter(isProgram);
    if (!programs.length) return [];
    const catalogFile = child(child(child(location.collection, 'achievements'), game.id), 'catalog.txt');
    const catalog = readCatalog(catalogFile, game.id) ? catalogFile : '';
    const configured = settingPath(location.collection, settings[`${game.key}.gamefolder`]);
    const xexFile = [configured && child(configured, 'default.xex'), child(child(child(installRoot, 'game'), 'extracted'), 'default.xex')]
      .filter(Boolean)
      .find((file) => isFile(file) && readTitleId(file) === game.id);
    const profileFiles = cogboxProfileFiles(installRoot, game.id);
    if (!catalog && !xexFile && !profileFiles.some(isFile)) return [];
    return [{
      format: 'toml',
      collection: 'cogbox',
      titleId: game.id,
      file: profileFiles[0],
      profileFiles,
      pendingRoot: installRoot,
      gameDir: installRoot,
      exe: location.launcher,
      exeAuthoritative: true,
      launchArgs: `--play ${game.key}`,
      ...(xexFile ? { xex: xexFile } : {}),
      ...(catalog ? { catalog } : {}),
      folder: game.title,
    }];
  });
}

/*
  The games of the collection `dir` is, or null when it is none. `atRoot`: `dir` is the folder the
  user pointed at, where a single COGBox game folder stands for its collection.
*/
function targetsAt(dir, entries, atRoot, readTitleId) {
  const names = new Set(entries.filter((entry) => entry.isFile()).map((entry) => entry.name.toLowerCase()));
  if (names.has('evac pc label.exe') && evac.context(dir)) return evacTargets(dir, readTitleId);
  if (names.has(COGBOX_EXE) || atRoot) {
    const location = cogboxLocation(dir);
    if (location && (names.has(COGBOX_EXE) || location.only)) return cogboxTargets(location, readTitleId);
  }
  return null;
}

module.exports = { COGBOX_GAMES, targetsAt, parseCatalog, readCatalog, catalogIcon, evacTargets, cogboxTargets, cogboxLocation };
