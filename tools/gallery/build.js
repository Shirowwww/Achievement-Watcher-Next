'use strict';

/*
  The preset gallery: two files per preset, and a listing built from them.

    docs/gallery/community/<name>.awpreset    the file the app exports
    docs/gallery/community/<name>.png         a picture of the popup (webp and jpg work too)
    docs/gallery/community/<name>.<state>.png optional: the same popup in another state
    docs/gallery/community/<name>.json        optional: { "by", "summary", "link" }

  The states are bronze, silver, gold, platinum (the 100% popup) and progress; the plain picture is
  the normal one, and `node tools/gallery/render-preview.js <preset> <name>.png --all` writes all of
  them. A listing entry carries `preview` (the normal picture, as before) and, when there are more,
  `previews`: { <state>: { file, width, height } } with normal first, so a card can page through
  them. Every picture is held to the same checks.

  Everything else - the preset's name, its description, its version, its tags, the AW Next version
  it needs, the date - is read from the package itself, because the app already wrote it there.
  There is nothing to fill in and nothing to keep in step.

  The package is validated by app/util/presetPackage.js, the same reader that runs on Import, so a
  file listed here cannot be refused by the app. What this adds is what a public listing needs: a
  name that can be a URL, a size a page can serve, and a preview that is really an image.

    node tools/gallery/build.js            write docs/gallery/index.json
    node tools/gallery/build.js --check    validate without writing (what a pull request runs)
    node tools/gallery/build.js --report   print what is inside each package, for review

  Nothing here unpacks, renders or runs a preset.
*/

const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const COMMUNITY = path.join(root, 'docs', 'gallery', 'community');
const INDEX = path.join(root, 'docs', 'gallery', 'index.json');

const { readPackage } = require(path.join(root, 'app', 'util', 'presetPackage.js'));
const { imageInfo } = require(path.join(root, 'app', 'util', 'imageSize.js'));
const { STATE_NAMES } = require(path.join(__dirname, 'render-preview.js'));
const appVersion = require(path.join(root, 'app', 'package.json')).version;

// 2 to 48 characters, and it may not end on a dash: this is a file name and a URL.
const NAME_RE = /^[a-z0-9][a-z0-9-]{0,46}[a-z0-9]$/;
const PREVIEW_EXT = ['.png', '.webp', '.jpg', '.jpeg'];
// The plain <name>.png is the normal state; these are the ones that take a <name>.<state>.png.
const EXTRA_STATES = STATE_NAMES.filter((state) => state !== 'normal');

// Gallery limits, well under what the app accepts on a manual import: a file somebody chose to open
// is not the same as one served to everybody from a page.
const LIMITS = {
  packageBytes: 4 * 1024 * 1024,
  previewBytes: 500 * 1024,
  notesBytes: 4 * 1024,
  previewMin: { width: 320, height: 90 },
  previewMax: { width: 2400, height: 1600 },
  previewShows: 'the popup',
  summary: 200,
  by: 60,
};

// Bumped only if the shape of index.json changes in a way the page has to know about.
const INDEX_FORMAT = 2;

// Helpers

function clean(value, max) {
  return String(value == null ? '' : value)
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/*
  Who to credit when nobody said. The app's export writes no author - it never asks for one - so the
  name on the card is the person who committed the file, which is exactly who submitted it. An
  optional <name>.json overrides it for anyone who wants to be credited differently.
*/
function committer(file) {
  try {
    const log = execFileSync('git', ['log', '--diff-filter=A', '--follow', '--format=%an', '--', file], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return clean(log.trim().split('\n').findLast(Boolean), LIMITS.by);
  } catch {
    return '';
  }
}

// The checks both galleries make; build-themes.js uses them too.

// What a public listing asks of one picture: really an image, of the type it claims, of a size a
// page can serve and a reader can read.
function inspectPicture(folder, file, limits) {
  const problems = [];
  const buffer = fs.readFileSync(path.join(folder, file));
  const image = imageInfo(buffer);
  if (!image) return { problems: [`${file} is not a PNG, WebP or JPEG image`] };

  const claimed = path.extname(file).slice(1).toLowerCase().replace('jpg', 'jpeg');
  if (claimed !== image.type) problems.push(`${file} is really a ${image.type} file`);
  if (buffer.length > limits.previewBytes) {
    problems.push(`${file} is ${Math.round(buffer.length / 1024)} KB; the limit is ${limits.previewBytes / 1024} KB`);
  }
  if (image.width < limits.previewMin.width || image.height < limits.previewMin.height) {
    problems.push(`${file} is ${image.width}x${image.height}; at least ${limits.previewMin.width}x${limits.previewMin.height} is needed to read ${limits.previewShows}`);
  }
  if (image.width > limits.previewMax.width || image.height > limits.previewMax.height) {
    problems.push(`${file} is ${image.width}x${image.height}; the limit is ${limits.previewMax.width}x${limits.previewMax.height}`);
  }
  return { image, problems };
}

// <name>.json: optional, and every field in it is optional too.
function readNotes(folder, name, files, limits) {
  const problems = [];
  if (!files.has(`${name}.json`)) return { notes: {}, problems };
  const file = path.join(folder, `${name}.json`);
  if (fs.statSync(file).size > limits.notesBytes) problems.push(`${name}.json is larger than a few lines of text`);
  try {
    const notes = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!notes || typeof notes !== 'object' || Array.isArray(notes)) throw new Error('not an object');
    for (const key of Object.keys(notes)) {
      if (!['by', 'summary', 'link'].includes(key)) problems.push(`${name}.json: "${key}" is not one of by, summary, link`);
    }
    if (notes.link && !/^https:\/\/\S+$/.test(notes.link)) problems.push(`${name}.json: link must be an https address`);
    return { notes, problems };
  } catch (err) {
    problems.push(`${name}.json is not valid JSON: ${err.message}`);
    return { notes: {}, problems };
  }
}

// Newest first, then by name, so the order is stable between builds. Two entries may not install under one name.
function orderListing(records) {
  records.sort((a, b) => (a.added === b.added ? a.name.localeCompare(b.name, 'en') : b.added.localeCompare(a.added)));
  const problems = [];
  const names = new Map();
  for (const record of records) {
    const key = record.name.toLowerCase();
    if (names.has(key)) problems.push(`${record.slug} and ${names.get(key)} both install as "${record.name}"; one has to be renamed`);
    names.set(key, record.slug);
  }
  return problems;
}

// One preset

// <name>.<state> is one more picture of <name>; names have no dot, so the last one is the split.
function splitPicture(stem) {
  const dot = stem.lastIndexOf('.');
  return dot < 0 ? { name: stem, state: '' } : { name: stem.slice(0, dot), state: stem.slice(dot + 1) };
}

function validate(name, files) {
  const problems = [];
  const packageFile = path.join(COMMUNITY, `${name}.awpreset`);

  if (!NAME_RE.test(name)) {
    problems.push(`"${name}": a preset file is named in lower case letters, digits and dashes, 2 to 48 characters`);
    return { problems };
  }

  const withExtension = (stem) => PREVIEW_EXT.map((extension) => `${stem}${extension}`).find((candidate) => files.has(candidate));
  const preview = withExtension(name);
  if (!preview) {
    problems.push(`${name}.awpreset has no picture beside it: add ${name}.png (or .webp, .jpg)`);
    return { problems };
  }

  const packageBytes = fs.statSync(packageFile).size;
  if (packageBytes > LIMITS.packageBytes) {
    problems.push(`${name}.awpreset is ${Math.round(packageBytes / 1024)} KB; the gallery limit is ${LIMITS.packageBytes / 1024 / 1024} MB`);
  }

  const plain = inspectPicture(COMMUNITY, preview, LIMITS);
  const image = plain.image;
  problems.push(...plain.problems);

  // The other states, in the order a card pages through them. normal is the picture above.
  const previews = { normal: image && { file: `community/${preview}`, width: image.width, height: image.height } };
  for (const state of EXTRA_STATES) {
    const extra = withExtension(`${name}.${state}`);
    if (!extra) continue;
    const found = inspectPicture(COMMUNITY, extra, LIMITS);
    problems.push(...found.problems);
    if (found.image) previews[state] = { file: `community/${extra}`, width: found.image.width, height: found.image.height };
  }

  const { notes, problems: inNotes } = readNotes(COMMUNITY, name, files, LIMITS);
  problems.push(...inNotes);

  const read = readPackage(packageFile, { appVersion });
  if (!read.ok) {
    const detail = read.requires ? ` (it needs AW Next ${read.requires})` : '';
    problems.push(`${name}.awpreset was refused by the app's own reader: ${read.error}${detail}`);
    return { problems };
  }
  if (problems.length) return { problems };

  const manifest = read.manifest;
  return {
    problems: [],
    record: {
      slug: name,
      name: manifest.name,
      summary: clean(notes.summary || manifest.description, LIMITS.summary),
      by: clean(notes.by || manifest.author, LIMITS.by) || committer(`docs/gallery/community/${name}.awpreset`),
      link: notes.link || '',
      version: manifest.version,
      tags: manifest.tags,
      added: (manifest.createdAt || '').slice(0, 10),
      minAppVersion: (manifest.app && manifest.app.minVersion) || '',
      editable: Boolean(manifest.options),
      sound: manifest.sound || '',
      preview: previews.normal,
      // Only when there is something to page through; a listing with one picture reads as before.
      ...(Object.keys(previews).length > 1 ? { previews } : {}),
      file: {
        path: `community/${name}.awpreset`,
        bytes: packageBytes,
        sha256: crypto.createHash('sha256').update(fs.readFileSync(packageFile)).digest('hex'),
      },
    },
  };
}

// The whole folder

function collect() {
  const problems = [];
  const records = [];
  if (!fs.existsSync(COMMUNITY)) return { records, problems };

  const entries = fs.readdirSync(COMMUNITY, { withFileTypes: true });
  const files = new Set(entries.filter((entry) => entry.isFile()).map((entry) => entry.name));

  for (const entry of entries) {
    if (!entry.isFile()) problems.push(`docs/gallery/community/${entry.name} is a folder; the gallery is a flat list of files`);
  }

  // Anything that is not a package, its picture or its notes has no business being served.
  for (const file of files) {
    const extension = path.extname(file).toLowerCase();
    const stem = path.basename(file, path.extname(file));
    const known = extension === '.awpreset' || PREVIEW_EXT.includes(extension) || extension === '.json';
    if (!known) {
      problems.push(`docs/gallery/community/${file} is not part of the gallery (a preset is <name>.awpreset plus a picture)`);
      continue;
    }
    // A picture is named after its preset, with the state between the name and the extension.
    const owner = PREVIEW_EXT.includes(extension) ? splitPicture(stem) : { name: stem, state: '' };
    if (owner.state && !EXTRA_STATES.includes(owner.state)) {
      problems.push(`docs/gallery/community/${file}: "${owner.state}" is not a state; use <name>.<state>${extension} with ${EXTRA_STATES.join(', ')}`);
      continue;
    }
    if (extension !== '.awpreset' && !files.has(`${owner.name}.awpreset`)) {
      problems.push(`docs/gallery/community/${file} has no ${owner.name}.awpreset beside it`);
    }
  }

  for (const file of [...files].sort()) {
    if (path.extname(file) !== '.awpreset') continue;
    const result = validate(path.basename(file, '.awpreset'), files);
    if (result.record) records.push(result.record);
    problems.push(...result.problems);
  }

  problems.push(...orderListing(records));

  return { records, problems };
}

function serialize(records) {
  return `${JSON.stringify(
    {
      note: 'Generated by tools/gallery/build.js from docs/gallery/community/. Do not edit by hand.',
      format: INDEX_FORMAT,
      count: records.length,
      presets: records,
    },
    null,
    2
  )}\n`;
}

// Review sheet

// A package is a zip, so a diff shows it as a binary blob. This prints what is inside one.
function report(records) {
  const AdmZip = require(path.join(root, 'app', 'node_modules', 'adm-zip'));
  const only = (process.argv.find((arg) => arg.startsWith('--only=')) || '').slice('--only='.length).split(',').filter(Boolean);
  const wanted = records.filter((record) => !only.length || only.includes(record.slug));

  const lines = ['## Preset gallery review', ''];
  if (!wanted.length) {
    console.log(`${lines.join('\n')}\nNo preset submission in this change.`);
    return;
  }

  lines.push('| Preset | By | Version | Package | Preview |', '| --- | --- | --- | ---: | --- |');
  for (const record of wanted) {
    lines.push(
      `| ${record.name} | ${record.by || 'not stated'} | ${record.version} | ${Math.round(record.file.bytes / 1024)} KB | ${record.preview.width}x${record.preview.height} |`
    );
  }
  lines.push('', 'The markup below is what the app would render, in its sandboxed notification window.', '');

  for (const record of wanted) {
    lines.push(`### ${record.slug}`, '');
    for (const entry of new AdmZip(path.join(COMMUNITY, `${record.slug}.awpreset`)).getEntries()) {
      if (entry.isDirectory) continue;
      const text = /\.(?:html|css|json)$/i.test(entry.entryName) ? entry.getData().toString('utf8') : null;
      if (!text) {
        lines.push(`- \`${entry.entryName}\` (${entry.header.size} bytes)`);
        continue;
      }
      lines.push(`<details><summary><code>${entry.entryName}</code></summary>`, '', '```' + (entry.entryName.endsWith('.css') ? 'css' : 'html'));
      lines.push(text.length > 16000 ? `${text.slice(0, 16000)}\n... truncated` : text);
      lines.push('```', '', '</details>', '');
    }
    lines.push(`Checksum: \`${record.file.sha256}\``, '');
  }

  console.log(lines.join('\n'));
}

// Entry point

function main() {
  const { records, problems } = collect();

  if (problems.length) {
    console.error('The preset gallery has submissions that cannot be listed:\n');
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error('\nWhat a submission is: docs/community-galleries.md');
    process.exitCode = 1;
    return;
  }

  if (process.argv.includes('--report')) {
    report(records);
    return;
  }

  const document = serialize(records);
  const plural = records.length === 1 ? '' : 's';

  if (process.argv.includes('--check')) {
    console.log(`preset gallery: ${records.length} preset${plural} validate`);
    return;
  }

  fs.mkdirSync(path.dirname(INDEX), { recursive: true });
  const current = fs.existsSync(INDEX) ? fs.readFileSync(INDEX, 'utf8') : '';
  if (current !== document) fs.writeFileSync(INDEX, document, 'utf8');
  console.log(`preset gallery: ${records.length} preset${plural} indexed${current === document ? ' (unchanged)' : ''}`);
}

if (require.main === module) main();

module.exports = { LIMITS, NAME_RE, INDEX_FORMAT, clean, collect, imageInfo, inspectPicture, orderListing, readNotes, serialize, validate };
