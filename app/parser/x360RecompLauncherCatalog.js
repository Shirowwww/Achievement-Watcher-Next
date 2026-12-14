'use strict';

/*
  The achievement catalog a ReXGlue game writes for a launcher, at <game folder>\cache\achievements\catalog.tsv
  on its first launch, long before any unlock: `A` rows (id, category, gamerscore, image id, secret) and
  `T` rows (id, language, name, description, locked description). The 8-hex folder beside `cache` names the title.
*/

const fs = require('fs');
const path = require('path');
const ports = require(path.join(__dirname, 'x360Ports.js'));
const state = require(path.join(__dirname, 'x360RecompState.js'));

const MAX_CATALOG_BYTES = 2 * 1024 * 1024;
const MAX_ACHIEVEMENTS = 2000;
const TITLE_LINE_RE = /^#\s*(.+?)\s+achievements, written by the game for a launcher\s*$/i;
// The catalog's language codes onto AW's language names.
const LANG_BY_CODE = Object.freeze({
  en: 'english',
  fr: 'french',
  de: 'german',
  es: 'spanish',
  it: 'italian',
  ja: 'japanese',
  ko: 'koreana',
  ru: 'russian',
  pl: 'polish',
  nl: 'dutch',
  pt: 'portuguese',
  zh: 'schinese',
});

// The catalog file inside a game's Documents folder as the disk spells it, or ''.
function catalogFileIn(gameDir, read) {
  const cache = ports.childPath(gameDir, 'cache', true, read);
  const achievements = cache && ports.childPath(cache, 'achievements', true, read);
  return (achievements && ports.childPath(achievements, 'catalog.tsv', false, read)) || '';
}

// The one 8-hex folder of the game's folder, upper-cased; '' when there are none or several (never a guess).
function titleIdIn(gameDir, read) {
  const ids = [...new Set(read(gameDir).filter((entry) => entry.isDirectory() && state.TITLE_ID_RE.test(entry.name)).map((entry) => entry.name.toUpperCase()))];
  return ids.length === 1 ? ids[0] : '';
}

// { title, achievements: [{ id, gamerscore, secret, texts: Map(language -> { name, description, locked }) }] } or null.
function readLauncherCatalog(file) {
  let text;
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_CATALOG_BYTES) return null;
    text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  } catch {
    return null;
  }
  const byId = new Map();
  let title = '';
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split('\t');
    if (cells.length === 1) {
      title = title || (TITLE_LINE_RE.exec(line) || [])[1] || '';
      continue;
    }
    const id = /^\d+$/.test(cells[1] || '') ? Number(cells[1]) : 0;
    if (!id || (!byId.has(id) && byId.size >= MAX_ACHIEVEMENTS)) continue;
    const entry = byId.get(id) || { id, gamerscore: 0, secret: false, texts: new Map() };
    if (cells[0] === 'A' && cells.length >= 6) {
      entry.gamerscore = Number(cells[3]) || 0;
      entry.secret = cells[5].trim() === '1';
    } else if (cells[0] === 'T' && cells.length >= 5) {
      entry.texts.set(cells[2].trim().toLowerCase(), { name: cells[3].trim(), description: cells[4].trim(), locked: (cells[5] || '').trim() });
    } else {
      continue;
    }
    byId.set(id, entry);
  }
  const achievements = [...byId.values()].filter((entry) => entry.texts.size > 0);
  return achievements.length ? { title, achievements } : null;
}

// The text of an entry in AW's `lang`, English when that language is missing.
function textIn(entry, lang) {
  const code = Object.keys(LANG_BY_CODE).find((key) => LANG_BY_CODE[key] === lang);
  return entry.texts.get(code) || entry.texts.get('en') || [...entry.texts.values()][0];
}

module.exports = { catalogFileIn, titleIdIn, readLauncherCatalog, textIn };
