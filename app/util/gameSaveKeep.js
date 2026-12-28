'use strict';

/*
  What keeps a game's own progress when its crack is replaced by GBE Fork: the Steam ID its saves
  are filed under, the Steam Cloud files the crack held, and a copy of the saves in the restore
  point. Nothing here removes or overwrites a save.
*/

const fs = require('fs');
const path = require('path');
const { SAVE_ROOTS, CODEX_WATCH, rowDir } = require('../parser/emuSaveRoots.js');
const gameSaveLocations = require('./gameSaveLocations.js');
const { isSteamId64, fromAccountNumber } = require('./steamId64.js');
const { pathKey } = require('./winHosts.js');
const { removeTreeForce } = require('./replaceFile.js');

const COPY_DIR = 'game-saves';
const COPY_LIST = 'game-saves.json';
const MAX_COPY_BYTES = 1024 * 1024 * 1024;
const MAX_FILES = 20000;
const TENOKE_UNLOCKS = 'user_stats.ini';
const CRACK_INIS = ['steam_emu.ini', 'steam_api.ini'];

// Every file under a file or folder: [{ file, size, mtimeMs }]. Links below it are not followed.
async function filesUnder(target, out = [], stats = fs.promises.stat) {
  if (out.length > MAX_FILES) return out;
  let stat;
  try {
    stat = await stats(target);
  } catch {
    return out;
  }
  if (stat.isFile()) out.push({ file: target, size: stat.size, mtimeMs: stat.mtimeMs });
  if (!stat.isDirectory()) return out;
  const names = await fs.promises.readdir(target).catch(() => []);
  for (const name of names) await filesUnder(path.join(target, name), out, fs.promises.lstat);
  return out;
}

const newest = (files) => files.reduce((latest, entry) => Math.max(latest, entry.mtimeMs), 0);
const toSteamId64 = (value) => (isSteamId64(value) ? String(value) : fromAccountNumber(value));

// The Steam ID of the save played last. A folder with no file in it says nothing.
async function steamIdOfSaves(locations) {
  let best = { id: '', at: 0 };
  for (const location of locations) {
    const id = toSteamId64(location.userId);
    const at = id ? newest(await filesUnder(location.path)) : 0;
    if (at > best.at) best = { id, at };
  }
  return best.id;
}

// CODEX and RUNE take an AccountId in their ini; 0 or a commented line means none was chosen.
function steamIdOfCrack(dirs) {
  for (const dir of dirs) {
    for (const name of CRACK_INIS) {
      let text = '';
      try {
        text = fs.readFileSync(path.join(dir, name), 'latin1');
      } catch {
        continue;
      }
      const match = /^[ \t]*AccountId[ \t]*=[ \t]*(\d+)/im.exec(text);
      const id = match ? toSteamId64(match[1]) : '';
      if (id) return id;
    }
  }
  return '';
}

// RUNE and CODEX lowercase the names of cloud files, and write accents byte by byte; their
// filemappings.ini holds the names the game asks for.
function originalNames(folder) {
  const names = new Map();
  let text = '';
  try {
    text = fs.readFileSync(path.join(folder, 'filemappings.ini'), 'utf8');
  } catch {
    return names;
  }
  for (const line of text.split(/\r?\n/)) {
    const cut = line.indexOf('=');
    if (cut <= 0) continue;
    const key = path.win32.normalize(line.slice(0, cut));
    const original = line.slice(cut + 1);
    names.set(key.toLowerCase(), original);
    names.set(new TextDecoder('windows-1252').decode(Buffer.from(key, 'utf8')).toLowerCase(), original);
  }
  return names;
}

/*
  The Steam Cloud files the crack last wrote for this appid: { root, files, names }, or null. CODEX
  and RUNE keep them in <appid>/remote; TENOKE in SteamData beside its dll, with its own unlocks.
*/
async function crackCloud({ appid, hosts, crackDirs }) {
  // OnlineFix shares the CODEX files, but it is never replaced and keeps no remote folder.
  const rows = SAVE_ROOTS.filter((row) => row.watch === CODEX_WATCH && row.dir.includes('Steam'));
  const folders = hosts.flatMap((host) => rows.map((row) => rowDir(row, host))).filter(Boolean).map((root) => path.join(root, String(appid)));
  const sources = [...folders.map((folder) => ({ root: path.join(folder, 'remote'), names: folder })), ...crackDirs.map((dir) => ({ root: path.join(dir, 'SteamData'), own: path.join(dir, 'SteamData', TENOKE_UNLOCKS) }))];
  let best = null;
  for (const { root, names, own } of sources) {
    const files = (await filesUnder(root)).filter(({ file }) => !own || pathKey(file) !== pathKey(own));
    if (files.length > 0 && (!best || newest(files) > newest(best.files))) best = { root, files, names: names ? originalNames(names) : new Map() };
  }
  return best;
}

/*
  Copies the crack's Steam Cloud files where GBE Fork reads its own. A game that already has cloud
  files there keeps them. Returns how many files were copied.
*/
async function carryCloudSaves({ appid, hosts = [], crackDirs = [], toFolder } = {}) {
  const target = path.join(toFolder, 'remote');
  if ((await filesUnder(target)).length > 0) return 0;
  const cloud = await crackCloud({ appid, hosts, crackDirs });
  if (!cloud || cloud.files.length > MAX_FILES) return 0;
  // Whole or not at all: half a save would read as the game's own, and stop the next try.
  const partial = `${target}.aw-partial`;
  let copied = 0;
  try {
    if (fs.existsSync(partial)) removeTreeForce(partial); // left by a copy that was cut short
    for (const { file } of cloud.files) {
      const relative = path.relative(cloud.root, file);
      const wanted = cloud.names.get(relative.split(path.sep).join('\\').toLowerCase()) || relative;
      const to = path.join(partial, ...wanted.split(/[\\/]+/));
      if (!pathKey(to).startsWith(pathKey(partial) + path.sep)) continue;
      await fs.promises.mkdir(path.dirname(to), { recursive: true });
      await fs.promises.copyFile(file, to);
      copied += 1;
    }
    if (copied === 0) return 0;
    if (fs.existsSync(target)) removeTreeForce(target); // holds no file, checked above
    await fs.promises.rename(partial, target);
  } finally {
    if (fs.existsSync(partial)) removeTreeForce(partial);
  }
  return copied;
}

/*
  A copy of the saves inside the restore point, with a list of where each came from. Kept out of the
  restore point's own list: restoring the crack must not put an older game back over a newer one.
  `missed` says there were saves and no copy could be made.
*/
async function copySaves({ locations = [], backupDir } = {}) {
  // The list files some games' saves under "config" only: better a few settings too many than none.
  const saves = locations.filter((entry) => entry.save);
  const sources = (saves.length > 0 ? saves : locations).map((entry) => path.resolve(entry.path));
  const keys = new Set(sources.map(pathKey));
  const inAnother = (dir) => path.dirname(dir) !== dir && (keys.has(pathKey(path.dirname(dir))) || inAnother(path.dirname(dir)));
  const tops = sources.filter((source) => !inAnother(source));
  const files = [];
  for (const top of tops) for (const entry of await filesUnder(top)) files.push({ ...entry, top });
  const bytes = files.reduce((sum, entry) => sum + entry.size, 0);
  if (files.length === 0) return { dir: '', files: 0 };
  if (!backupDir || files.length > MAX_FILES || bytes > MAX_COPY_BYTES) return { dir: '', files: 0, missed: true };
  const dir = path.join(backupDir, COPY_DIR);
  const folders = new Map(tops.map((top, index) => [top, path.join(dir, String(index + 1), path.basename(top))]));
  for (const { file, top } of files) {
    const to = path.join(folders.get(top), path.relative(top, file));
    await fs.promises.mkdir(path.dirname(to), { recursive: true });
    await fs.promises.copyFile(file, to);
  }
  await fs.promises.writeFile(path.join(dir, COPY_LIST), JSON.stringify(tops.map((top) => ({ from: top, copy: path.relative(dir, folders.get(top)) })), null, 2));
  return { dir, files: files.length };
}

/*
  Read before anything changes, while the crack's ini is still there: where the saves are and the
  Steam ID to keep. Never throws, since not finding them must not stop the replacement.
*/
async function findSaves({ appid, crackDirs = [], cacheDir, hosts = [], documents = [], gameDir = '', get, log = () => {} } = {}) {
  let locations = [];
  let steamId = '';
  try {
    const manifest = await gameSaveLocations.loadManifest({ cacheDir, log, ...(get ? { get } : {}) });
    locations = gameSaveLocations.locate(manifest, { appid, hosts, documents, gameDir });
    steamId = await steamIdOfSaves(locations);
  } catch (err) {
    log(`game saves not found => ${err}`);
  }
  return { appid, hosts, crackDirs, locations, steamId: steamId || steamIdOfCrack(crackDirs) };
}

// The copy, then the cloud files. Each may fail on its own: { copy, cloudFiles }.
async function secureSaves({ appid, hosts, crackDirs, locations }, { backupDir, toFolder, log = () => {} } = {}) {
  const quietly = (step, fallback) =>
    step().catch((err) => {
      log(`game saves => ${err}`);
      return fallback;
    });
  const copy = await quietly(() => copySaves({ locations, backupDir }), { dir: '', files: 0, missed: true });
  const cloudFiles = await quietly(() => carryCloudSaves({ appid, hosts, crackDirs, toFolder }), 0);
  return { copy, cloudFiles };
}

module.exports = {
  filesUnder,
  crackCloud,
  findSaves,
  secureSaves,
  steamIdOfSaves,
  steamIdOfCrack,
  carryCloudSaves,
  copySaves,
};
