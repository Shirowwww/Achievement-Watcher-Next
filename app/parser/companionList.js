'use strict';

/*
  A companion program (a tracker for an emulated game, say) that writes its unlocks in the layout of
  a Steam emulator, under a number of its own, and drops its achievement list beside them as
  aw-achievements.json. That number is on no store, so the game gets an id of its own: nothing is
  asked of Steam for it, and the file is read again each time, in every language. Never written.
*/

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { SOURCE_LABEL } = require('../util/sourceIdentity.js');

const TYPE = 'companion';
const SOURCE = SOURCE_LABEL.COMPANION;
const APPID_PREFIX = 'companion-';
const LIST_FILE = 'aw-achievements.json';
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_ACHIEVEMENTS = 5000;
const MAX_ID_LENGTH = 256;
const MAX_TEXT_LENGTH = 1024;
const MAX_URL_LENGTH = 2048;
const NUMERIC_ID = /^[0-9]{1,20}$/;
const IMAGE_FILE = /\.(?:png|jpe?g|webp|gif|bmp|ico)$/i;
const TROPHY_TYPES = new Set(['P', 'G', 'S', 'B']);
// How far above a save file its numbered folder can be (OnlineFix writes in <id>/Stats).
const MAX_LEVELS_UP = 2;

const text = (value) => (typeof value === 'string' ? value.trim().slice(0, MAX_TEXT_LENGTH) : '');

// A picture inside the list's own folder, links followed, as a file URL; '' for anything else.
function localImage(value, dir) {
  if (!IMAGE_FILE.test(value) || path.isAbsolute(value) || path.win32.isAbsolute(value) || value.includes(':')) return '';
  try {
    const root = fs.realpathSync(dir);
    const file = fs.realpathSync(path.join(root, ...value.split(/[\\/]/)));
    return file.startsWith(root + path.sep) && fs.statSync(file).isFile() ? pathToFileURL(file).href : '';
  } catch {
    return '';
  }
}

function image(value, dir) {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw || raw.length > MAX_URL_LENGTH) return '';
  if (!/^https?:\/\//i.test(raw)) return localImage(raw, dir);
  try {
    const url = new URL(raw);
    return url.username || url.password ? '' : url.href;
  } catch {
    return '';
  }
}

function entryOf(raw, dir) {
  const name = raw && typeof raw === 'object' && typeof raw.name === 'string' ? raw.name : '';
  if (!name.trim() || name.length > MAX_ID_LENGTH) return null;
  const type = String(raw.type || '').toUpperCase();
  const category = text(raw.category);
  const icon = image(raw.icon, dir);
  return {
    name,
    displayName: text(raw.displayName) || name,
    description: text(raw.description),
    hidden: raw.hidden === true || String(raw.hidden) === '1' ? 1 : 0,
    icon,
    icongray: image(raw.icongray, dir) || icon,
    ...(TROPHY_TYPES.has(type) ? { type } : {}),
    ...(category ? { category } : {}),
  };
}

// The numbered folder a save folder belongs to, itself or just above; '' when there is none.
function numberedFolder(saveDir) {
  let dir = String(saveDir || '');
  for (let level = 0; dir && level <= MAX_LEVELS_UP; level++, dir = path.dirname(dir)) if (NUMERIC_ID.test(path.basename(dir))) return dir;
  return '';
}

/**
 * The list a companion program left in a numbered save folder, or null when it is not a valid one.
 * @param {string} dir
 * @returns {object | null} a game as the schema readers return it
 */
function readList(dir) {
  const listId = path.basename(dir);
  let raw;
  try {
    const file = path.join(dir, LIST_FILE);
    if (fs.statSync(file).size > MAX_FILE_BYTES) return null;
    raw = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  } catch {
    return null;
  }
  const items = raw && raw.achievement && raw.achievement.list;
  if (!Array.isArray(items) || !text(raw.name) || String(raw.appid) !== listId) return null;
  const byName = new Map();
  for (const item of items.slice(0, MAX_ACHIEVEMENTS)) {
    const entry = entryOf(item, dir);
    if (entry && !byName.has(entry.name)) byName.set(entry.name, entry);
  }
  if (byName.size === 0) return null;
  const img = raw.img && typeof raw.img === 'object' ? raw.img : {};
  return {
    name: text(raw.name),
    appid: `${APPID_PREFIX}${listId}`,
    img: Object.fromEntries(['header', 'background', 'portrait', 'icon'].map((slot) => [slot, image(img[slot], dir)])),
    achievement: { total: byName.size, list: [...byName.values()] },
  };
}

/**
 * The companion list a save folder comes with, or null without the file. `game` is null while the
 * file cannot be read: the id stays the companion's, so it is never looked up on Steam.
 * @param {string} saveDir
 * @returns {{ appid: string, listId: string, dir: string, game: object | null } | null}
 */
function forSave(saveDir) {
  const dir = numberedFolder(saveDir);
  if (!dir || !fs.existsSync(path.join(dir, LIST_FILE))) return null;
  const listId = path.basename(dir);
  return { appid: `${APPID_PREFIX}${listId}`, listId, dir, game: readList(dir) };
}

// The discovery records, those of a save folder with a companion list given its id and reader.
function claimRecords(records) {
  return records.map((record) => {
    const data = record && record.data;
    if (!data || data.type !== 'file' || typeof data.path !== 'string' || !NUMERIC_ID.test(String(record.appid))) return record;
    const found = forSave(data.path);
    return found ? { ...record, appid: found.appid, source: SOURCE, data: { ...data, type: TYPE, listDir: found.dir, listId: found.listId } } : record;
  });
}

const stateFiles = (data) => (data && data.listDir ? [path.join(data.listDir, LIST_FILE)] : []);

module.exports = { TYPE, SOURCE, LIST_FILE, MAX_FILE_BYTES, readList, forSave, claimRecords, stateFiles };
