'use strict';

/*
  Seeds RUNE's achievements.ini from the schema (#246). RUNE starts every game at [SteamAchievements]
  Count=0 and adds a section only on an unlock. Some games (Unreal's Steam subsystem) read the list
  back first: RUNE answers false for every name, the game's cache stays empty and SetAchievement is
  never called. One locked section per API name, plus the index, is all RUNE needs to record them.
*/

const fs = require('fs');
const path = require('path');
const { editTextBuffer } = require(path.join(__dirname, '..', 'util', 'achievementRelockText.js'));
const { writeFileAtomicSync } = require(path.join(__dirname, '..', 'util', 'replaceFile.js'));
const emuSave = require(path.join(__dirname, 'emuSave.js'));
const { entryState } = require(path.join(__dirname, 'saveState.js'));

const RUNE_SAVE_DIR = /[\\/]steam[\\/]rune[\\/]\d+[\\/]?$/i;
const INDEX_SECTION = 'steamachievements';
const SECTION_RE = /^\s*\[([^\]]+)\]\s*$/;
const INDEX_ENTRY_RE = /^\s*\d+\s*=\s*(.*?)\s*$/;
const FILE_NAME = 'achievements.ini';

const isRuneSaveDir = (dir) => RUNE_SAVE_DIR.test(String(dir || ''));

// RUNE's own spelling of the file when one is there (a Linux filesystem keeps the case).
function listFile(dir) {
  try {
    const found = fs.readdirSync(dir).find((name) => name.toLowerCase() === FILE_NAME);
    if (found) return path.join(dir, found);
  } catch {
    /* no folder yet: the default name below */
  }
  return path.join(dir, FILE_NAME);
}

// The file cut at its section headers; the first block holds what comes before any header.
function blocksOf(lines) {
  const blocks = [{ name: null, lines: [] }];
  for (const line of lines) {
    const header = SECTION_RE.exec(line);
    if (header) blocks.push({ name: header[1].trim(), lines: [line] });
    else blocks[blocks.length - 1].lines.push(line);
  }
  return blocks;
}

const isIndex = (block) => !!block.name && block.name.toLowerCase() === INDEX_SECTION;

/*
  Adds a locked section for each name the file lacks and rebuilds the index. Existing sections are
  kept byte for byte, an unlock included; a file that already lists every name comes back unchanged.
*/
function seedText(text, names) {
  const source = String(text == null ? '' : text);
  const eol = source.includes('\r\n') || !source.includes('\n') ? '\r\n' : '\n';
  const blocks = blocksOf(source.split(/\r?\n/));
  const kept = blocks.filter((block) => !isIndex(block));
  const present = new Set(kept.filter((block) => block.name).map((block) => block.name.toUpperCase()));
  const added = [];
  for (const name of Array.isArray(names) ? names : []) {
    const value = String(name == null ? '' : name).trim();
    // A line break or a bracket would cut the ini into other sections.
    if (!value || /[\r\n[\]]/.test(value) || present.has(value.toUpperCase())) continue;
    present.add(value.toUpperCase());
    added.push(value);
  }
  if (added.length === 0) return { text: source, added };

  const sectionNames = kept.filter((block) => block.name).map((block) => block.name);
  const indexed = blocks
    .filter(isIndex)
    .flatMap((block) => block.lines.slice(1).map((line) => INDEX_ENTRY_RE.exec(line)))
    .filter(Boolean)
    .map((match) => match[1]);
  const order = [];
  const seen = new Set();
  const hasSection = (entry) => sectionNames.some((other) => other.toUpperCase() === entry.toUpperCase());
  for (const entry of [...indexed.filter(hasSection), ...sectionNames, ...added]) {
    if (seen.has(entry.toUpperCase())) continue;
    seen.add(entry.toUpperCase());
    order.push(entry);
  }

  const lines = kept.flatMap((block) => block.lines);
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop();
  if (lines.length > 0) lines.push('');
  for (const name of added) lines.push(`[${name}]`, 'Achieved=0', 'CurProgress=0', 'MaxProgress=0', 'UnlockTime=0', '');
  lines.push('[SteamAchievements]', ...order.map((name, index) => `${String(index).padStart(5, '0')}=${name}`), `Count=${order.length}`, '');
  return { text: lines.join(eol), added };
}

// The list decoded as seed() decodes it (a BOM or UTF-16 reads the same), or null with no file.
function readListText(dir) {
  let buffer;
  try {
    buffer = fs.readFileSync(listFile(dir));
  } catch {
    return null;
  }
  let text = '';
  editTextBuffer(buffer, (decoded) => {
    text = decoded;
    return { text: decoded, changed: false };
  });
  return text;
}

// How many achievements the list names: 0 for RUNE's empty start, or a folder with no file yet.
function listedCount(dir) {
  const text = readListText(dir);
  if (text == null) return fs.existsSync(dir) ? 0 : null;
  return blocksOf(text.split(/\r?\n/)).filter((block) => block.name && !isIndex(block)).length;
}

/*
  Names the list holds that the schema spells only in another case. RUNE matches names exactly, so a
  game asking for "Lumiere" where Steam says LUMIERE gets a stray section and the real one stays locked.
*/
function caseMismatchesInText(text, names) {
  const schema = (Array.isArray(names) ? names : []).map((name) => String(name == null ? '' : name).trim()).filter(Boolean);
  const exact = new Set(schema);
  const folded = new Set(schema.map((name) => name.toUpperCase()));
  const blocks = blocksOf(String(text == null ? '' : text).split(/\r?\n/));
  const sections = blocks.filter((block) => block.name && !isIndex(block)).map((block) => block.name);
  const indexed = blocks
    .filter(isIndex)
    .flatMap((block) => block.lines.slice(1).map((line) => INDEX_ENTRY_RE.exec(line)))
    .filter(Boolean)
    .map((match) => match[1]);
  return [...new Set([...sections, ...indexed])].filter((name) => !exact.has(name) && folded.has(name.toUpperCase()));
}

// The same read from a RUNE save folder, any host's: an absent or unreadable list has none.
function caseMismatches(dir, names) {
  const text = readListText(dir);
  return text == null ? [] : caseMismatchesInText(text, names);
}

// The unlocks RUNE recorded, read as the library reads them: [{ name, unlockTime }], time in seconds.
function unlocksIn(dir) {
  const file = listFile(dir);
  let entries;
  try {
    entries = emuSave.decodeSaveEntries(emuSave.parseSaveFile(file, fs.readFileSync(file)));
  } catch {
    return [];
  }
  return Object.entries(entries || {})
    .map(([key, entry]) => entryState(key, entry, 'Rune'))
    .filter((item) => item.state.Achieved)
    .map((item) => ({ name: String(item.name), unlockTime: Number(item.state.UnlockTime) || 0 }));
}

/*
  Writes the seeded list into a Steam\RUNE\<appid> folder. The caller makes sure the game is closed
  (RUNE rewrites the file on exit) and backs the file up first. The file keeps its encoding.
*/
function seed({ dir, names } = {}) {
  if (!isRuneSaveDir(dir)) throw new Error(`'${dir}' is not a RUNE save folder`);
  const file = listFile(dir);
  let buffer = Buffer.alloc(0);
  try {
    buffer = fs.readFileSync(file);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  let added = [];
  const edited = editTextBuffer(buffer, (text) => {
    const result = seedText(text, names);
    added = result.added;
    return { text: result.text, changed: result.added.length > 0 };
  });
  if (edited.changed) writeFileAtomicSync(file, edited.buffer);
  return { file, added };
}

module.exports = { isRuneSaveDir, listFile, seedText, listedCount, caseMismatchesInText, caseMismatches, unlocksIn, seed };
