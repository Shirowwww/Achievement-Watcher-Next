'use strict';

/*
  Where Switch emulators on this PC keep game saves, and which game each one is.

  Ryujinx (and Ryubing) numbers saves in creation order under bis/user/save/<16 hex>/, with folder 0
  the committed copy, and names the game in its save index bis/system/save/8000000000000000/0/
  imkvdb.arc ("IMKV", then "IMEN" entries of a 0x40-byte key and a 0x40-byte value); each save's
  ExtraData0 starts with the same key. The yuzu family (Eden, Citron, Sudachi, Suyu, yuzu) names the
  game in the path: nand/user/save/0000000000000000/<user>/<TITLEID>/, and Eden's newer
  user/save/account/<uuid>/<TITLEID>/0 and user/save/device/<TITLEID>/0. Every profile counts, and a
  save Eden linked to Ryujinx's is one save, told by its real path. Only ever read.
*/

const fs = require('fs');
const os = require('os');
const path = require('path');
const { listHosts, hostPath, pathKey } = require('../util/winHosts.js');
const { xdgAppDirs } = require('../util/xdgAppDirs.js');
const { isDirectory } = require('../util/fsProbe.js');

const RYUJINX_DIR = 'Ryujinx';
const YUZU_FAMILY = ['eden', 'citron', 'sudachi', 'suyu', 'yuzu'];
const INDEX_PATH = ['bis', 'system', 'save', '8000000000000000', '0', 'imkvdb.arc'];
const ENTRY_BYTES = 12 + 0x80;
const MAX_INDEX_BYTES = 4 * 1024 * 1024;
const SAVE_KINDS = new Set([1, 3]);
const DEVICE_KIND = 3;
const HEX16 = /^[0-9a-f]{16}$/i;
const HEX32 = /^[0-9a-f]{32}$/i;
// A watched folder's children looked at for a portable emulator: enough for a games folder.
const MAX_PORTABLE_CHILDREN = 500;
const MAX_PLAYTIME_FILES = 16;
const MAX_PLAYTIME_BYTES = 1024 * 1024;
const MAX_TITLES = 2000;

const hex16 = (value) => value.toString(16).padStart(16, '0');

// A game's title id: system titles sit below 0100000000010000.
const isAppTitle = (id) => id >> 56n === 1n && id >= 0x0100000000010000n;

function listNames(dir) {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}

// A link Eden made to a Ryujinx save resolves to that save: one key for both.
function realKey(dir) {
  try {
    return pathKey(fs.realpathSync.native(dir));
  } catch {
    return pathKey(dir);
  }
}

// ---------------------------------------------------------------- Ryujinx

// The save attribute at the start of an index key or of ExtraData0; null for anything but a game's save.
function attributeOf(key) {
  if (!Buffer.isBuffer(key) || key.length < 0x40) return null;
  const program = key.readBigUInt64LE(0);
  const plain = key.readBigUInt64LE(0x18) === 0n && key[0x21] === 0 && key[0x22] === 0 && key[0x23] === 0;
  if (!plain || !SAVE_KINDS.has(key[0x20]) || !isAppTitle(program)) return null;
  const user = hex16(key.readBigUInt64LE(8)) + hex16(key.readBigUInt64LE(0x10));
  return { titleId: hex16(program).toUpperCase(), kind: key[0x20], profile: key[0x20] === DEVICE_KIND ? 'device' : user };
}

/**
 * Ryujinx's save index: one { titleId, kind, profile, saveId } per game save in user storage, or null
 * when the file is not an index (a damaged count is refused, never trusted).
 * @param {Buffer} buf
 */
function parseImkvdb(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12 || buf.toString('latin1', 0, 4) !== 'IMKV') return null;
  const count = buf.readUInt32LE(8);
  if (count > (buf.length - 12) / ENTRY_BYTES) return null;
  const saves = [];
  for (let i = 0, at = 12; i < count; i++, at += ENTRY_BYTES) {
    if (buf.toString('latin1', at, at + 4) !== 'IMEN' || buf.readUInt32LE(at + 4) !== 0x40 || buf.readUInt32LE(at + 8) !== 0x40) return null;
    const attribute = attributeOf(buf.subarray(at + 12, at + 12 + 0x40));
    const value = buf.subarray(at + 12 + 0x40, at + ENTRY_BYTES);
    // Space 1 is user storage, where game saves live.
    if (attribute && value[0x18] === 1) saves.push({ ...attribute, saveId: hex16(value.readBigUInt64LE(0)) });
  }
  return saves;
}

function readHead(file, bytes) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(bytes);
    return buf.subarray(0, fs.readSync(fd, buf, 0, bytes, 0));
  } catch {
    return null;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function readIndex(root) {
  const file = path.join(root, ...INDEX_PATH);
  try {
    if (fs.statSync(file).size > MAX_INDEX_BYTES) return null;
    return parseImkvdb(fs.readFileSync(file));
  } catch {
    return null;
  }
}

// Without a readable index, each save folder's ExtraData0 still names its game.
function extraDataSaves(saveRoot) {
  const saves = [];
  for (const name of listNames(saveRoot).filter((entry) => HEX16.test(entry))) {
    const attribute = attributeOf(readHead(path.join(saveRoot, name, 'ExtraData0'), 0x40));
    if (attribute) saves.push({ ...attribute, saveId: name });
  }
  return saves;
}

function ryujinxSaves(root) {
  const saveRoot = path.join(root, 'bis', 'user', 'save');
  const entries = readIndex(root) || extraDataSaves(saveRoot);
  return entries.map((entry) => ({
    titleId: entry.titleId,
    dir: path.join(saveRoot, entry.saveId.toLowerCase(), '0'),
    profile: entry.profile,
    emulator: 'Ryujinx',
    root,
  }));
}

// ---------------------------------------------------------------- the yuzu family

// A value of a Qt .ini file, read line by line (a regex across lines would read the next one).
function iniValue(text, sections, key) {
  let inside = false;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    const section = /^\[(.*)\]$/.exec(line);
    if (section) inside = sections.some((name) => name.toLowerCase() === section[1].toLowerCase());
    else if (inside && line.includes('=')) {
      const at = line.indexOf('=');
      if (line.slice(0, at).trim().toLowerCase() === key.toLowerCase()) return line.slice(at + 1).trim();
    }
  }
  return null;
}

// The emulator's settings: <user>/config, or on Linux ~/.config/<name> beside ~/.local/share/<name>.
function settingsFiles(userDir, { env = process.env, home = os.homedir() } = {}) {
  const dirs = [path.join(userDir, 'config')];
  if (process.platform !== 'win32') dirs.push(path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), path.basename(userDir)));
  const dir = dirs.find((candidate) => isDirectory(candidate));
  if (!dir) return [];
  let names = [];
  try {
    names = fs.readdirSync(dir).filter((name) => /\.ini$/i.test(name));
  } catch {
    /* unreadable: no settings */
  }
  return names.sort((a, b) => (a === 'qt-config.ini' ? -1 : b === 'qt-config.ini' ? 1 : a.localeCompare(b))).map((name) => path.join(dir, name));
}

const STORAGE_SECTIONS = ['Data%20Storage', 'Data Storage'];

/*
  A folder moved in the emulator's settings ("nand_directory", Eden's "save_directory"), '' while it
  is the default. Qt writes '/'. shortcut: a Windows drive path read on Linux (an emulator in a Wine
  prefix with a moved folder) is not followed; follow it through the host layer if one turns up.
*/
function storageDir(userDir, key) {
  for (const file of settingsFiles(userDir)) {
    let text;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const value = iniValue(text, STORAGE_SECTIONS, key);
    if (value === null) continue;
    if (/^true$/i.test(iniValue(text, STORAGE_SECTIONS, `${key}\\default`) || '')) return '';
    const cleaned = value.replace(/^"|"$/g, '').trim().replace(/[\\/]+$/, '');
    if (!cleaned || (process.platform !== 'win32' && /^[a-z]:/i.test(cleaned))) return '';
    return path.resolve(userDir, cleaned.split(/[\\/]/).join(path.sep));
  }
  return '';
}

// The folder holding every user's game saves: user/save under the save or NAND folder.
function yuzuSaveBase(userDir) {
  const nand = storageDir(userDir, 'nand_directory') || path.join(userDir, 'nand');
  return path.join(storageDir(userDir, 'save_directory') || nand, 'user', 'save');
}

function titleDirs(dir) {
  return listNames(dir)
    .filter((name) => HEX16.test(name) && isAppTitle(BigInt(`0x${name}`)))
    .map((name) => ({ name, titleId: name.toUpperCase() }));
}

function yuzuSaves(userDir, emulator) {
  const base = yuzuSaveBase(userDir);
  const saves = [];
  const add = (title, dir, profile) => saves.push({ titleId: title.titleId, dir, profile, emulator, root: userDir });
  const legacy = path.join(base, '0000000000000000');
  for (const user of listNames(legacy).filter((name) => HEX32.test(name))) {
    for (const title of titleDirs(path.join(legacy, user))) add(title, path.join(legacy, user, title.name), /^0+$/.test(user) ? 'device' : user);
  }
  // Eden's newer layout, which it prefers once it exists.
  for (const uuid of listNames(path.join(base, 'account'))) {
    for (const title of titleDirs(path.join(base, 'account', uuid))) add(title, path.join(base, 'account', uuid, title.name, '0'), uuid);
  }
  for (const title of titleDirs(path.join(base, 'device'))) add(title, path.join(base, 'device', title.name, '0'), 'device');
  return saves;
}

// ---------------------------------------------------------------- finding the emulators

const isRyujinxRoot = (dir) => isDirectory(path.join(dir, 'bis', 'user', 'save'));
const isYuzuRoot = (dir) => isDirectory(path.join(dir, 'nand')) || isDirectory(yuzuSaveBase(dir));

// A portable install in a watched folder: Ryujinx's "portable" or the yuzu family's "user", there or one level down.
function portableCandidates(extraDirs) {
  const out = [];
  for (const dir of extraDirs.filter(Boolean)) {
    const children = listNames(dir).slice(0, MAX_PORTABLE_CHILDREN).map((name) => path.join(dir, name));
    for (const base of [dir, ...children]) out.push(base, path.join(base, 'portable'), path.join(base, 'user'));
  }
  return out;
}

/**
 * Every emulator data folder on this PC: { family: 'ryujinx' | 'yuzu', name, dir }, each once.
 * @param {string[]} [extraDirs] the folders of Settings > Folders, for portable installs
 */
// This machine's own hosts; an emulator in a Wine or Proton prefix is found once there, not awaited.
const NATIVE_HOST_KINDS = new Set(['native', 'linux', 'env']);

/**
 * Where each emulator keeps its data when installed the usual way, whether or not it is there yet.
 * @param {{ nativeOnly?: boolean }} [options] nativeOnly: leave out the Wine and Proton prefixes
 */
function standardRoots({ nativeOnly = false } = {}) {
  const hosts = listHosts().filter((host) => !nativeOnly || NATIVE_HOST_KINDS.has(host.kind));
  const appData = (name) => hosts.map((host) => hostPath(host, 'APPDATA', name)).filter(Boolean);
  return [
    ...[...appData(RYUJINX_DIR), ...xdgAppDirs('ryujinx'), ...xdgAppDirs('ryujinxLegacy')].map((dir) => ({ family: 'ryujinx', name: 'Ryujinx', dir })),
    ...YUZU_FAMILY.flatMap((name) => [...appData(name), ...xdgAppDirs(name)].map((dir) => ({ family: 'yuzu', name, dir }))),
  ];
}

function findEmulators(extraDirs = []) {
  const candidates = standardRoots();
  for (const dir of portableCandidates(extraDirs)) candidates.push({ family: 'ryujinx', name: 'Ryujinx', dir }, { family: 'yuzu', name: 'portable', dir });
  const seen = new Map();
  for (const candidate of candidates) {
    if (!isDirectory(candidate.dir)) continue;
    const key = `${candidate.family}\n${realKey(candidate.dir)}`;
    if (seen.has(key)) continue;
    if (candidate.family === 'ryujinx' ? isRyujinxRoot(candidate.dir) : isYuzuRoot(candidate.dir)) seen.set(key, candidate);
  }
  return [...seen.values()];
}

/**
 * Every game save of every emulator, grouped by title id; one save reached twice (an Eden link to
 * a Ryujinx save, two names of one folder) is listed once.
 * @param {string[]} [extraDirs]
 * @returns {Map<string, { titleId: string, dir: string, profile: string, emulator: string, root: string }[]>}
 */
function findSaves(extraDirs = [], emulators = findEmulators(extraDirs)) {
  const byTitle = new Map();
  const seen = new Set();
  for (const emulator of emulators) {
    const saves = emulator.family === 'ryujinx' ? ryujinxSaves(emulator.dir) : yuzuSaves(emulator.dir, emulator.name);
    for (const save of saves) {
      if (!isDirectory(save.dir)) continue;
      const key = realKey(save.dir);
      if (seen.has(key)) continue;
      seen.add(key);
      if (!byTitle.has(save.titleId)) byTitle.set(save.titleId, []);
      byTitle.get(save.titleId).push(save);
    }
  }
  return byTitle;
}

// The folders whose listing changes when an emulator makes a game's first save.
function listingDirs(emulators) {
  const dirs = [];
  for (const emulator of emulators) {
    if (emulator.family === 'ryujinx') {
      dirs.push(path.join(emulator.dir, 'bis', 'user', 'save'));
      continue;
    }
    const base = yuzuSaveBase(emulator.dir);
    const legacy = path.join(base, '0000000000000000');
    dirs.push(legacy, path.join(base, 'account'), path.join(base, 'device'));
    dirs.push(...listNames(legacy).map((user) => path.join(legacy, user)), ...listNames(path.join(base, 'account')).map((uuid) => path.join(base, 'account', uuid)));
  }
  return dirs.filter((dir) => isDirectory(dir));
}

// ---------------------------------------------------------------- play time

// Whole seconds of a .NET TimeSpan written by System.Text.Json: [-][d.]hh:mm:ss[.fffffff].
function timespanSeconds(text) {
  const match = /^(-)?(?:(\d+)\.)?(\d+):(\d+):(\d+)(?:\.\d+)?$/.exec(String(text || '').trim());
  if (!match || match[1]) return 0;
  const [days, hours, minutes, seconds] = match.slice(2).map((part) => Number(part || 0));
  return ((days * 24 + hours) * 60 + minutes) * 60 + seconds;
}

const ryujinxMetadataFile = (root, titleId) => path.join(root, 'games', String(titleId).toLowerCase(), 'gui', 'metadata.json');

/**
 * Ryujinx's games/<titleid>/gui/metadata.json: last_played_utc is written when a game starts and
 * again when it stops, timespan_played only when it stops (older builds: last_played, time_played).
 * @returns {{ lastPlayed: number, seconds: number } | null} lastPlayed in ms, NaN when unknown
 */
function ryujinxMetadata(root, titleId) {
  try {
    const raw = JSON.parse(fs.readFileSync(ryujinxMetadataFile(root, titleId), 'utf8'));
    if (!raw || typeof raw !== 'object') return null;
    const old = Number(raw.time_played);
    const when = Date.parse(String(raw.last_played_utc || raw.last_played || ''));
    return {
      lastPlayed: Number.isFinite(when) ? when : NaN,
      seconds: Math.max(timespanSeconds(raw.timespan_played), Number.isFinite(old) && old > 0 ? Math.floor(old) : 0),
    };
  } catch {
    return null;
  }
}

const ryujinxPlaytime = (root, titleId) => (ryujinxMetadata(root, titleId) || { seconds: 0 }).seconds;

// The games Ryujinx keeps a metadata.json for.
function ryujinxTitles(root) {
  return listNames(path.join(root, 'games'))
    .filter((name) => HEX16.test(name))
    .slice(0, MAX_TITLES)
    .map((name) => name.toUpperCase());
}

// 16-byte records of program id and seconds; the most a record of this game holds.
function playtimeRecords(buf, titleId) {
  const wanted = BigInt(`0x${titleId}`);
  let best = 0;
  for (let at = 0; at + 16 <= buf.length; at += 16) {
    if (buf.readBigUInt64LE(at) === wanted) best = Math.max(best, Number(buf.readBigUInt64LE(at + 8)));
  }
  return best;
}

// Eden keeps play_time/playtime.bin for every profile (rewritten every 30 s); yuzu kept one file per profile, added up.
function playtimeFiles(userDir) {
  const dir = path.join(userDir, 'play_time');
  const one = path.join(dir, 'playtime.bin');
  if (fs.existsSync(one)) return [one];
  try {
    return fs.readdirSync(dir).filter((name) => /\.bin$/i.test(name)).sort().slice(0, MAX_PLAYTIME_FILES).map((name) => path.join(dir, name));
  } catch {
    return [];
  }
}

/**
 * Every game's seconds in the yuzu family's play time files, added up over the files, and when
 * the newest of them was written (ms, 0 with none).
 * @returns {{ at: number, seconds: Map<string, number> }}
 */
function yuzuPlaytimeTable(userDir) {
  const seconds = new Map();
  let at = 0;
  for (const file of playtimeFiles(userDir)) {
    try {
      const stat = fs.statSync(file);
      if (stat.size > MAX_PLAYTIME_BYTES) continue;
      const buf = fs.readFileSync(file);
      at = Math.max(at, stat.mtimeMs);
      const own = new Map();
      for (let offset = 0; offset + 16 <= buf.length && own.size < MAX_TITLES; offset += 16) {
        const id = hex16(buf.readBigUInt64LE(offset)).toUpperCase();
        own.set(id, Math.max(own.get(id) || 0, Number(buf.readBigUInt64LE(offset + 8))));
      }
      for (const [id, value] of own) seconds.set(id, (seconds.get(id) || 0) + value);
    } catch {
      /* gone or locked: counts nothing */
    }
  }
  return { at, seconds };
}

function yuzuPlaytime(userDir, titleId) {
  let total = 0;
  for (const file of playtimeFiles(userDir)) {
    try {
      if (fs.statSync(file).size <= MAX_PLAYTIME_BYTES) total += playtimeRecords(fs.readFileSync(file), titleId);
    } catch {
      /* gone or locked: counts nothing */
    }
  }
  return total;
}

/**
 * Seconds a game was played, the most any emulator counted.
 * @param {string} titleId
 * @param {{ family: string, dir: string }[]} emulators
 */
function playtimeSeconds(titleId, emulators) {
  let best = 0;
  for (const emulator of emulators) {
    best = Math.max(best, emulator.family === 'ryujinx' ? ryujinxPlaytime(emulator.dir, titleId) : yuzuPlaytime(emulator.dir, titleId));
  }
  return best;
}

// The files a game's play time is read from, for the watcher and the reuse check.
function playtimeSources(titleId, emulators) {
  return emulators.flatMap((emulator) => (emulator.family === 'ryujinx' ? [ryujinxMetadataFile(emulator.dir, titleId)] : playtimeFiles(emulator.dir)));
}

module.exports = {
  parseImkvdb,
  attributeOf,
  iniValue,
  yuzuSaveBase,
  standardRoots,
  findEmulators,
  findSaves,
  listingDirs,
  timespanSeconds,
  playtimeRecords,
  playtimeSeconds,
  playtimeSources,
  ryujinxMetadata,
  ryujinxTitles,
  yuzuPlaytimeTable,
  realKey,
};
