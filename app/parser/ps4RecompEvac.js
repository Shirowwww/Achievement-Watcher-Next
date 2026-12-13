'use strict';

/*
  EVAC, a collection launcher ("EVAC PC LABEL.exe") holding several recompiled console games, each
  under its own backend. games/catalogue.json (or release.json once packaged) lists them, the original
  dump is game-data/<id> unless config.ini moves it; its Xbox 360 games are read by
  x360RecompCollections.js. For a PS4 game the
  runtime keeps each profile's unlocks in user-data/<id>/<profile>/profiles/1000/<CUSA>/trophy/
  service-<set>/unlocks.bin, 64-byte records sealed by a CRC32. Read as data only, never run.
  Synchronous and dependency-free: the Watchdog loads this file through sharedAppModule.
*/

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const LAUNCHER = 'evac pc label.exe';
const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
const MAX_GAMES = 128;
const MAX_PROFILES = 128;
const RECORD_BYTES = 64;
const MAX_RECORDS = 128;
const RECORD_MAGIC = 'KTTRP001';
const MAX_MICROS = 8640000000000000000n;
const UNLOCK_FILE = 'unlocks.bin';
const TOKEN = /^[a-z0-9_-]{1,64}$/i;
const token = (value) => typeof value === 'string' && TOKEN.test(value);

function isFile(file) {
  try {
    const stat = fs.lstatSync(file);
    return stat.isFile() && !stat.isSymbolicLink();
  } catch {
    return false;
  }
}

function listing(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

function readText(file) {
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_DOCUMENT_BYTES) return '';
    return fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  } catch {
    return '';
  }
}

function readJson(file) {
  try {
    const value = JSON.parse(readText(file));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

// A relative catalogue path kept inside `root`: no drive, no leading slash, no "..".
function local(root, relative) {
  if (typeof relative !== 'string' || !relative || /[\0\r\n:]/.test(relative) || /^[\\/]/.test(relative)) return '';
  const parts = relative.split(/[\\/]/);
  return parts.some((part) => !part || part === '..' || part === '.') ? '' : path.join(root, ...parts);
}

// The launcher and the catalogue that describes the package, or null for any other folder.
function context(root) {
  const launcher = listing(root).find((entry) => entry.isFile() && entry.name.toLowerCase() === LAUNCHER);
  if (!launcher) return null;
  const release = path.join(root, 'release.json');
  const source = path.join(root, 'games', 'catalogue.json');
  if (!isFile(release) && !isFile(source)) return null;
  return { root, launcher: path.join(root, launcher.name), catalogue: isFile(release) ? release : source, release: isFile(release) };
}

// A packaged release lists runtime/<backend>/<id>.exe files: the backend is the folder.
function releaseGames(data) {
  if (!Array.isArray(data.games) || !Array.isArray(data.files)) return [];
  return data.games.filter(token).flatMap((id) => {
    const runtimes = data.files.filter((file) => file && typeof file.path === 'string' && file.role === 'runtime' && ['xbox360', 'ps4', 'ps2'].some((backend) => file.path === `runtime/${backend}/${id}.exe`));
    if (runtimes.length !== 1) return [];
    return [{ id, name: id, backend: runtimes[0].path.split('/')[1], integrated: true, dataDirectory: `game-data/${id}` }];
  });
}

// config.ini as "section.key" -> value, lower-case keys; {} when unreadable.
function readIni(file) {
  const values = {};
  let section = '';
  for (const line of readText(file).split(/\r?\n/)) {
    const text = line.trim();
    if (!text || text.startsWith(';')) continue;
    const heading = /^\[([^[\]=]+)\]$/.exec(text);
    if (heading) {
      section = heading[1].trim().toLowerCase();
      continue;
    }
    const at = text.indexOf('=');
    if (section && at > 0) values[`${section}.${text.slice(0, at).trim().toLowerCase()}`] = text.slice(at + 1).trim();
  }
  return values;
}

/*
  The games of one backend ('ps4', 'xbox360') in an EVAC folder: [{ id, name, gameDir, userBase,
  launcher }], `gameDir` the original dump. `resolve` turns a config.ini data_dir into a local folder
  ('' when not allowed). Each backend has its own reader: a save is never read for another backend.
*/
function backendGames(root, backend, resolve) {
  const found = context(root);
  if (!found) return [];
  const data = readJson(found.catalogue);
  if (!data) return [];
  const entries = (found.release ? releaseGames(data) : Array.isArray(data.games) ? data.games : []).slice(0, MAX_GAMES);
  const settings = readIni(isFile(path.join(root, 'user-data', 'config.ini')) ? path.join(root, 'user-data', 'config.ini') : path.join(root, 'config.ini'));
  const seen = new Set();
  return entries.flatMap((entry) => {
    if (!entry || entry.backend !== backend || entry.integrated !== true || entry.comingSoon || !token(entry.id) || seen.has(entry.id)) return [];
    seen.add(entry.id);
    const configured = settings[`game.${entry.id.toLowerCase()}.data_dir`];
    const gameDir = configured ? resolve(configured) : local(root, entry.dataDirectory);
    if (!gameDir) return [];
    const name = typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : entry.id;
    return [{ id: entry.id, name, gameDir, userBase: path.join(root, 'user-data', entry.id), launcher: found.launcher }];
  });
}

// The PS4 games of an EVAC folder whose dump can be read.
function ps4Games(root, resolve) {
  return backendGames(root, 'ps4', resolve).filter((game) => isFile(path.join(game.gameDir, 'sce_sys', 'param.sfo')));
}

/*
  Every profile's unlocks.bin of one game's trophy set: the committed file, and the one a write in
  progress keeps under .kt-transactions until it is committed.
*/
function unlockFiles(userBase, titleId, slot) {
  if (!/^[A-Z]{4}\d{5}$/.test(String(titleId || '')) || !Number.isInteger(slot) || slot < 0 || slot > 99) return [];
  const service = `service-${slot}`;
  const profiles = listing(userBase).filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() && token(entry.name)).slice(0, MAX_PROFILES);
  return profiles.flatMap((entry) => {
    const trophy = path.join(userBase, entry.name, 'profiles', '1000', titleId, 'trophy');
    return [path.join(trophy, service, UNLOCK_FILE), path.join(trophy, '.kt-transactions', service, 'work', UNLOCK_FILE)];
  });
}

/*
  Map(id -> unix seconds) of one unlocks.bin, or null when a whole record does not check out (its
  magic, its sequence number, its CRC32): a file being written is read again, never half-trusted.
  A last record still being appended (fewer than 64 bytes) is left for the next read.
*/
function decode(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length > RECORD_BYTES * MAX_RECORDS) return null;
  const unlocked = new Map();
  for (let at = 0; at + RECORD_BYTES <= buffer.length; at += RECORD_BYTES) {
    const record = buffer.subarray(at, at + RECORD_BYTES);
    const id = record.readUInt32LE(40);
    const micros = record.readBigUInt64LE(48);
    const valid =
      record.toString('ascii', 0, 8) === RECORD_MAGIC &&
      id < MAX_RECORDS &&
      record.readUInt32LE(44) === 0 &&
      micros > 0n &&
      micros <= MAX_MICROS &&
      record.readUInt32LE(56) === at / RECORD_BYTES + 1 &&
      record.readUInt32LE(60) === zlib.crc32(record.subarray(0, 60)) >>> 0;
    if (!valid) return null;
    if (!unlocked.has(String(id))) unlocked.set(String(id), Number(micros / 1000000n));
  }
  return unlocked;
}

module.exports = { context, backendGames, ps4Games, unlockFiles, decode, readIni, token, UNLOCK_FILE };
