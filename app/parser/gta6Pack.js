'use strict';

/*
  A content pack of the SumoNoir achievements mod (github.com/Sumo1433/SumoNoir-Achievements,
  src/pack.rs): the player's own names, hidden flags and pictures for GTA VI's achievements. A pack is
  mods\achievements beside the mod's DLL, else <progress folder>\pack: list.tsv (id, 1 when hidden),
  names.<tag>.tsv (id, name, description) and icons\<id>.<ext>. Pictures in <progress folder>\icons win
  over any pack's. Read only.
  Synchronous and dependency-free: the Watchdog loads this file through meritline.js.
*/

const fs = require('fs');
const path = require('path');
const fsProbe = require(path.join(__dirname, '..', 'util', 'fsProbe.js'));

const LIST = 'list.tsv';
const ICONS = 'icons';
const ICON_TYPES = ['png', 'jpg', 'jpeg', 'webp', 'bmp'];
const MAX_TSV_BYTES = 1024 * 1024;
const MAX_ICON_BYTES = 8 * 1024 * 1024;
const HIDDEN = new Set(['1', 'yes', 'hidden', 'true']);
// Steam's language names as the mod's file tags; it falls back to English, then Russian, then any other.
const TAGS = {
  english: 'en', russian: 'ru', ukrainian: 'uk', german: 'de', french: 'fr', spanish: 'es', latam: 'es',
  italian: 'it', polish: 'pl', brazilian: 'pt-BR', portuguese: 'pt-BR', turkish: 'tr', schinese: 'zh-CN', tchinese: 'zh-TW',
};
const FALLBACKS = [...new Set(['en', 'ru', ...Object.values(TAGS)])];

// A tab-separated file's rows, comments left out; UTF-8, or the UTF-16 Notepad calls "Unicode".
function rowsOf(file) {
  let text = fsProbe.readStrictText(file, MAX_TSV_BYTES);
  if (text === null && fsProbe.isRegularFile(file)) {
    const bytes = fs.statSync(file).size <= MAX_TSV_BYTES ? fs.readFileSync(file) : Buffer.alloc(0);
    if (bytes[0] === 0xff && bytes[1] === 0xfe) text = bytes.toString('utf16le', 2);
  }
  return String(text || '')
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.startsWith('#'))
    .map((line) => line.split('\t').map((cell) => cell.trim()));
}

const isId = (cell) => /^[1-9]\d{0,5}$/.test(cell);

const packIn = (dirs) => dirs.find((dir) => fsProbe.isRegularFile(path.join(dir, LIST))) || '';

// Map(id -> [name, description]) in the pack's best language for each id.
function namesIn(pack, lang) {
  const names = new Map();
  for (const tag of new Set([TAGS[lang] || 'en', ...FALLBACKS])) {
    for (const [id, name, description = ''] of rowsOf(path.join(pack, `names.${tag}.tsv`))) if (isId(id) && name && !names.has(id)) names.set(id, [name, description]);
  }
  return names;
}

function hiddenIn(pack) {
  const flags = new Map();
  for (const [id, flag = ''] of rowsOf(path.join(pack, LIST))) if (isId(id) && !flags.has(id)) flags.set(id, HIDDEN.has(flag));
  return new Set([...flags].filter(([, hidden]) => hidden).map(([id]) => id));
}

function pictureIn(folders, id) {
  for (const folder of folders) {
    const file = ICON_TYPES.map((type) => path.join(folder, `${id}.${type}`)).find((name) => fsProbe.isRegularFile(name));
    if (file && fs.statSync(file).size <= MAX_ICON_BYTES) return file;
  }
  return '';
}

/*
  What the player customised, or null: { names, hidden, pictureOf(id) }. `modDirs`: the folders the
  mod's DLL may sit in, `progressDirs`: those it may keep its progress in.
*/
function read({ modDirs = [], progressDirs = [] }, lang = 'english') {
  const pack = packIn([...modDirs.map((dir) => path.join(dir, 'achievements')), ...progressDirs.map((dir) => path.join(dir, 'pack'))]);
  const folders = [...progressDirs, ...(pack ? [pack] : [])].map((dir) => path.join(dir, ICONS)).filter(fsProbe.isDirectory);
  if (!pack && folders.length === 0) return null;
  return { names: pack ? namesIn(pack, lang) : new Map(), hidden: pack ? hiddenIn(pack) : new Set(), pictureOf: (id) => pictureIn(folders, id) };
}

// The files and folders whose change makes a list built from them stale.
function watchedPaths({ modDirs = [], progressDirs = [] }) {
  const packs = [...modDirs.map((dir) => path.join(dir, 'achievements')), ...progressDirs.map((dir) => path.join(dir, 'pack'))].filter(fsProbe.isDirectory);
  const files = packs.flatMap((dir) => fsProbe.readDirectory(dir).filter((entry) => entry.isFile() && /\.tsv$/i.test(entry.name)).map((entry) => path.join(dir, entry.name)));
  return [...files, ...[...packs, ...progressDirs].map((dir) => path.join(dir, ICONS)).filter(fsProbe.isDirectory)];
}

module.exports = { read, watchedPaths };
