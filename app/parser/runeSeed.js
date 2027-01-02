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
  Adds a locked section for each name the file lacks and rebuilds the index in schema order: a game
  can ask RUNE for achievement N by position, and RUNE answers with entry N of this index (#278).
  Existing sections are kept byte for byte, an unlock included. Names the schema lacks follow it;
  an empty name is dropped from the index. A file already in that shape comes back unchanged.
*/
function seedText(text, names) {
  const source = String(text == null ? '' : text);
  const eol = source.includes('\r\n') || !source.includes('\n') ? '\r\n' : '\n';
  const blocks = blocksOf(source.split(/\r?\n/));
  const kept = blocks.filter((block) => !isIndex(block));
  const sectionNames = kept.filter((block) => block.name).map((block) => block.name);
  // RUNE matches names exactly: an existing section keeps its own spelling in the index.
  const spelling = new Map(sectionNames.map((name) => [name.toUpperCase(), name]));
  const indexed = blocks
    .filter(isIndex)
    .flatMap((block) => block.lines.slice(1).map((line) => INDEX_ENTRY_RE.exec(line)))
    .filter(Boolean)
    .map((match) => match[1]);
  const added = [];
  const order = [];
  const seen = new Set();
  const place = (entry) => {
    if (!entry || seen.has(entry.toUpperCase())) return;
    seen.add(entry.toUpperCase());
    order.push(entry);
  };
  for (const name of Array.isArray(names) ? names : []) {
    const value = String(name == null ? '' : name).trim();
    // A line break or a bracket would cut the ini into other sections.
    if (!value || /[\r\n[\]]/.test(value)) continue;
    const key = value.toUpperCase();
    if (!spelling.has(key) && !seen.has(key)) added.push(value);
    place(spelling.get(key) || value);
  }
  for (const entry of [...indexed.filter((listed) => spelling.has(listed.toUpperCase())), ...sectionNames]) place(entry);
  const reindexed = order.length !== indexed.length || order.some((entry, index) => entry !== indexed[index]);
  if (added.length === 0 && !reindexed) return { text: source, added, reindexed: false };

  const lines = kept.flatMap((block) => block.lines);
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop();
  if (lines.length > 0) lines.push('');
  for (const name of added) lines.push(`[${name}]`, 'Achieved=0', 'CurProgress=0', 'MaxProgress=0', 'UnlockTime=0', '');
  lines.push('[SteamAchievements]', ...order.map((name, index) => `${String(index).padStart(5, '0')}=${name}`), `Count=${order.length}`, '');
  return { text: lines.join(eol), added, reindexed };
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

const listedNames = (text) =>
  blocksOf(String(text || '').split(/\r?\n/))
    .filter((block) => block.name && !isIndex(block))
    .map((block) => block.name);

// How many achievements the list names: 0 for RUNE's empty start, or a folder with no file yet.
function listedCount(dir) {
  const text = readListText(dir);
  if (text == null) return fs.existsSync(dir) ? 0 : null;
  return listedNames(text).length;
}

// The schema names the list lacks, read without writing: [] once every name is there.
function missingNames(dir, names) {
  return seedText(readListText(dir) || '', names).added;
}

/*
  A list that names achievements, none of them in the schema, is spelled another way than this
  schema (a title-only fallback, another game's): seeding it would only add strangers.
*/
function schemaFits(dir, names) {
  const listed = listedNames(readListText(dir));
  if (listed.length === 0) return true;
  const known = new Set((Array.isArray(names) ? names : []).map((name) => String(name).toUpperCase()));
  return listed.some((name) => known.has(name.toUpperCase()));
}

/*
  The scan's own seed (#278): RUNE also lists only what it learnt through a stat, so a partial
  list loses every other unlock as surely as an empty one. Writes only while no game runs.
  `ahead` is the folder RUNE will create on the first launch: the one that may be missing here.
  `gameRunning` answers true, false or null (unknown); `record` journals the write.
*/
async function seedMissing({ dirs = [], ahead = null, names = [], gameRunning, record = (dir, file, work) => work(), log = () => {} } = {}) {
  const seeded = [];
  let running;
  for (const dir of new Set([...dirs, ahead].filter(Boolean))) {
    if (!isRuneSaveDir(dir) || (dir !== ahead && !fs.existsSync(dir))) continue;
    const planned = seedText(readListText(dir) || '', names);
    const missing = planned.added;
    if (missing.length === 0 && !planned.reindexed) continue;
    if (!schemaFits(dir, names)) {
      log(`RUNE list in ${dir} shares no name with the schema - left alone`);
      continue;
    }
    if (running === undefined) {
      try {
        running = typeof gameRunning === 'function' ? await gameRunning() : null;
      } catch {
        running = null;
      }
    }
    if (running !== false) {
      log(`RUNE list in ${dir} misses ${missing.length} achievement(s)${planned.reindexed ? ', index out of schema order' : ''} - left alone, ${running ? 'a game is running' : 'AW cannot tell whether a game is running'}`);
      continue;
    }
    const result = await record(dir, listFile(dir), () => seed({ dir, names }));
    log(`seeded RUNE list with ${result.added.length} locked achievement(s)${result.reindexed ? ', index put in schema order,' : ''} in ${result.file}`);
    seeded.push(result);
  }
  return seeded;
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
  let result = { added: [], reindexed: false };
  const edited = editTextBuffer(buffer, (text) => {
    result = seedText(text, names);
    return { text: result.text, changed: result.added.length > 0 || result.reindexed };
  });
  if (edited.changed) {
    fs.mkdirSync(dir, { recursive: true });
    writeFileAtomicSync(file, edited.buffer);
  }
  return { file, added: result.added, reindexed: result.reindexed };
}

module.exports = { isRuneSaveDir, listFile, seedText, listedCount, missingNames, unlocksIn, seed, seedMissing };
