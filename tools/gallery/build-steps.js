'use strict';

/*
  The steps gallery: one file per set of achievement steps, and a listing built from them.

    docs/gallery/steps/community/<name>.steps.json   the file the game's Steps menu exports
    docs/gallery/steps/community/<name>.json         optional: { "name", "by", "summary", "link", "added" }
    docs/gallery/steps/games/<game>.json             written: one game's page (steps-games.js gameDetail)

  The game, its id and the counts on a card are read out of the set itself, by
  app/util/stepsPackage.js, the same reader the gallery service runs on every submission. This is
  the copy published with the site: the page and the app fall back to it when the service is down.

    node tools/gallery/build-steps.js            write docs/gallery/steps/index.json and games/
    node tools/gallery/build-steps.js --check    validate without writing
*/

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const COMMUNITY = path.join(root, 'docs', 'gallery', 'steps', 'community');
const INDEX = path.join(root, 'docs', 'gallery', 'steps', 'index.json');
const GAMES = path.join(root, 'docs', 'gallery', 'steps', 'games');

const { readStepsPackage, GALLERY_LIMITS } = require(path.join(root, 'app', 'util', 'stepsPackage.js'));
const { clean, NAME_RE, INDEX_FORMAT } = require(path.join(__dirname, 'build.js'));
const { listGames, gameDetail, gameFileKey } = require(path.join(__dirname, 'steps-games.js'));

const EXTENSION = '.steps.json';
const LIMITS = { packageBytes: GALLERY_LIMITS.bytes, notesBytes: 4 * 1024, name: 80, summary: 200, by: 60 };
const NOTE_KEYS = ['name', 'by', 'summary', 'link', 'added'];

function readNotes(name, files, problems) {
  if (!files.has(`${name}.json`)) return {};
  const file = path.join(COMMUNITY, `${name}.json`);
  if (fs.statSync(file).size > LIMITS.notesBytes) problems.push(`${name}.json is larger than a few lines of text`);
  try {
    const notes = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!notes || typeof notes !== 'object' || Array.isArray(notes)) throw new Error('not an object');
    for (const key of Object.keys(notes)) {
      if (!NOTE_KEYS.includes(key)) problems.push(`${name}.json: "${key}" is not one of ${NOTE_KEYS.join(', ')}`);
    }
    if (notes.link && !/^https:\/\/\S+$/.test(notes.link)) problems.push(`${name}.json: link must be an https address`);
    if (notes.added && !/^\d{4}-\d{2}-\d{2}$/.test(notes.added)) problems.push(`${name}.json: added must be a YYYY-MM-DD date`);
    return notes;
  } catch (err) {
    problems.push(`${name}.json is not valid JSON: ${err.message}`);
    return {};
  }
}

function validate(name, files) {
  const problems = [];
  if (!NAME_RE.test(name)) {
    return { problems: [`"${name}": a steps file is named in lower case letters, digits and dashes, 2 to 48 characters`] };
  }
  const buffer = fs.readFileSync(path.join(COMMUNITY, `${name}${EXTENSION}`));
  const read = readStepsPackage(buffer);
  if (!read.ok) return { problems: [`${name}${EXTENSION} was refused by the app's own reader: ${read.error}`] };
  if (read.text !== buffer.toString('utf8')) problems.push(`${name}${EXTENSION} is not written the way the gallery stores it; run: node tools/gallery/build-steps.js --normalize`);
  const notes = readNotes(name, files, problems);
  if (problems.length) return { problems };

  return {
    problems: [],
    set: read.set,
    record: {
      slug: name,
      name: clean(notes.name, LIMITS.name) || read.game.name,
      summary: clean(notes.summary, LIMITS.summary),
      by: clean(notes.by, LIMITS.by),
      link: notes.link || '',
      added: notes.added || '',
      game: read.game,
      achievements: read.achievements,
      steps: read.steps,
      file: {
        path: `community/${name}${EXTENSION}`,
        bytes: buffer.length,
        sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
      },
    },
  };
}

function collect() {
  const problems = [];
  const records = [];
  const sets = new Map();
  if (!fs.existsSync(COMMUNITY)) return { records, sets, problems };

  const entries = fs.readdirSync(COMMUNITY, { withFileTypes: true });
  const files = new Set(entries.filter((entry) => entry.isFile()).map((entry) => entry.name));
  for (const entry of entries) {
    if (!entry.isFile()) problems.push(`docs/gallery/steps/community/${entry.name} is a folder; the gallery is a flat list of files`);
  }
  for (const file of files) {
    const set = file.endsWith(EXTENSION);
    const stem = set ? file.slice(0, -EXTENSION.length) : file.replace(/\.json$/, '');
    if (!set && !file.endsWith('.json')) problems.push(`docs/gallery/steps/community/${file} is not part of the gallery (a set is <name>${EXTENSION})`);
    else if (!set && !files.has(`${stem}${EXTENSION}`)) problems.push(`docs/gallery/steps/community/${file} has no ${stem}${EXTENSION} beside it`);
  }
  for (const file of [...files].sort()) {
    if (!file.endsWith(EXTENSION)) continue;
    const result = validate(file.slice(0, -EXTENSION.length), files);
    if (result.record) {
      records.push(result.record);
      sets.set(result.record.slug, result.set);
    }
    problems.push(...result.problems);
  }
  records.sort((a, b) => (a.added === b.added ? a.name.localeCompare(b.name, 'en') : b.added.localeCompare(a.added)));
  return { records, sets, problems };
}

const generated = (value) => `${JSON.stringify(value, null, 2)}\n`;

// The pages of each game, by file name under games/: the same answer as /api/steps/games/<id>.
function gameFiles(records, sets) {
  const items = records.map((entry) => ({ entry: { ...entry, downloads: 0 }, set: sets.get(entry.slug) }));
  const files = new Map();
  for (const game of listGames(items)) files.set(`${gameFileKey(game.appid)}.json`, generated(gameDetail(items, game.appid)));
  return { items, files };
}

function serialize(records, sets = new Map()) {
  return `${JSON.stringify(
    {
      note: 'Generated by tools/gallery/build-steps.js from docs/gallery/steps/community/. Do not edit by hand.',
      format: INDEX_FORMAT,
      count: records.length,
      sets: records,
      games: listGames(records.map((entry) => ({ entry: { ...entry, downloads: 0 }, set: sets.get(entry.slug) }))),
    },
    null,
    2
  )}\n`;
}

// Rewrites each set the way the gallery stores it, so a copied file validates.
function normalize() {
  if (!fs.existsSync(COMMUNITY)) return;
  for (const file of fs.readdirSync(COMMUNITY).filter((name) => name.endsWith(EXTENSION))) {
    const target = path.join(COMMUNITY, file);
    const read = readStepsPackage(fs.readFileSync(target));
    if (read.ok) fs.writeFileSync(target, read.text, 'utf8');
  }
}

function staleGameFiles(files) {
  if (!fs.existsSync(GAMES)) return [];
  return fs.readdirSync(GAMES).filter((name) => !files.has(name));
}

function main() {
  if (process.argv.includes('--normalize')) normalize();
  const { records, sets, problems } = collect();
  if (problems.length) {
    console.error('The steps gallery has files that cannot be listed:\n');
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exitCode = 1;
    return;
  }
  const document = serialize(records, sets);
  const { files } = gameFiles(records, sets);
  const current = fs.existsSync(INDEX) ? fs.readFileSync(INDEX, 'utf8') : '';
  const changedGames = [...files].filter(([name, text]) => {
    const target = path.join(GAMES, name);
    return !fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== text;
  });
  const stale = staleGameFiles(files);
  if (process.argv.includes('--check')) {
    if (current !== document || changedGames.length || stale.length) {
      console.error('docs/gallery/steps/index.json or games/ is stale; run: node tools/gallery/build-steps.js');
      process.exitCode = 1;
      return;
    }
    console.log(`steps gallery: ${records.length} set(s) validate`);
    return;
  }
  fs.mkdirSync(path.dirname(INDEX), { recursive: true });
  if (current !== document) fs.writeFileSync(INDEX, document, 'utf8');
  if (files.size) fs.mkdirSync(GAMES, { recursive: true });
  for (const [name, text] of changedGames) fs.writeFileSync(path.join(GAMES, name), text, 'utf8');
  for (const name of stale) fs.rmSync(path.join(GAMES, name), { force: true });
  const unchanged = current === document && !changedGames.length && !stale.length;
  console.log(`steps gallery: ${records.length} set(s) indexed${unchanged ? ' (unchanged)' : ''}`);
}

if (require.main === module) main();

module.exports = { COMMUNITY, INDEX, GAMES, EXTENSION, LIMITS, collect, serialize, gameFiles, validate };
