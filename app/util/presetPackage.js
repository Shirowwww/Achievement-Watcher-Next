'use strict';

/*
  Portable notification presets: read and write the `.awpreset` package, a zip holding:
    manifest.json      format metadata + the builder options that produced the preset
    preset/index.html  required entry point
    preset/**          style.css, images, fonts (relative paths only)
    sounds/**          optional audio, installed into <userData>/sounds

  Nothing inside is ever executed or evaluated during import - the HTML only runs later, in the
  same sandboxed notification window as a bundled preset. Unknown manifest fields are ignored, so
  a future preset gallery can serve the same files with added listing metadata.
*/

const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const semver = require('semver');
const { customPresetNumbers, sanitizePresetName, numberedPresetName, PRESET_OPTIONS_FILE, PRESET_PACKAGE_FILE } = require('./customPreset.js');
const { SOUND_EXT_RE } = require('./notificationSounds.js');
const presetAssets = require('./presetSchema.js');

const FONT_FILE_RE = /\.(?:ttf|otf|woff2?)$/i;

const PRESET_PACKAGE_EXTENSION = '.awpreset';
const PRESET_PACKAGE_FORMAT = 'aw-preset';

// Bumped only when a package written today would be misread by this code. A reader refuses a
// higher number outright rather than guessing at a layout it does not know.
const PRESET_PACKAGE_FORMAT_VERSION = 1;

const MANIFEST_NAME = 'manifest.json';
const PRESET_DIR = 'preset';
const SOUNDS_DIR = 'sounds';
const PRESET_ENTRY = 'index.html';

/*
  The installed manifest (PRESET_PACKAGE_FILE, from util/customPreset.js) marks a preset as one
  the app installed - and may therefore delete - which a hand-written preset's own options file
  cannot do. It also carries the metadata through a re-export.
*/

// What a preset is allowed to consist of. No .js: a preset's behaviour belongs in the inline script
// of its index.html, which is all a bundled preset has ever used, and this keeps a package from
// carrying loose code.
const PRESET_ASSET_RE = /\.(?:html|css|png|jpe?g|gif|webp|bmp|svg|ttf|otf|woff2?)$/i;

// Windows refuses these as filenames whatever the extension, so a package containing one could only
// ever fail halfway through an extraction.
const RESERVED_BASENAME_RE = /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\..*)?$/i;

// Junk Windows and macOS leave in folders; never worth shipping to someone else.
const JUNK_FILE_RE = /^(?:desktop\.ini|thumbs\.db|\.ds_store)$/i;

const LIMITS = {
  packageBytes: 128 * 1024 * 1024,
  fileBytes: 32 * 1024 * 1024,
  totalBytes: 96 * 1024 * 1024,
  entries: 300,
  depth: 8,
  pathLength: 180,
  textLength: 400,
  tags: 12,
};

/*
  The only place a path from a package is trusted. Returns a clean forward-slash relative path, or
  '' for anything that could escape the destination: absolute paths, drive letters, `..`, NUL bytes,
  reserved device names, or names Windows silently rewrites (trailing space or dot).
*/
function safePackagePath(raw) {
  const value = String(raw == null ? '' : raw);
  if (!value || value.includes('\0')) return '';
  if (value.length > LIMITS.pathLength) return '';

  const normalized = value.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[a-z]:/i.test(normalized)) return '';

  const segments = normalized.split('/');
  if (segments.length > LIMITS.depth) return '';
  for (const segment of segments) {
    if (!segment || segment === '.' || segment === '..') return '';
    if (/[<>:"|?*\x00-\x1f]/.test(segment)) return '';
    if (/[ .]$/.test(segment)) return '';
    if (RESERVED_BASENAME_RE.test(segment)) return '';
  }
  return segments.join('/');
}

/*
  True when `target` resolves strictly below `root`, checked on every write destination so a
  preset name can never escape preset storage even if it survived sanitizing. The `..` test is on
  whole segments: a folder legitimately named "..neon" starts with two dots without escaping.
*/
function isInside(root, target) {
  const rel = path.relative(path.resolve(root), path.resolve(target));
  if (!rel || path.isAbsolute(rel)) return false;
  return !rel.split(/[\\/]/).includes('..');
}

function cleanText(value, max = LIMITS.textLength) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, max);
}

/*
  Where a preset came from, when it didn't start life here. Optional and purely descriptive -
  nothing reads it to decide behaviour - so a preset converted from another app can say so once
  and keep saying it through an export and a re-import, instead of losing its origin when shared.
*/
function cleanOrigin(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const app = cleanText(value.app, 60);
  if (!app) return null;
  const origin = { app };
  const format = cleanText(value.format, 40);
  const version = cleanText(value.version, 32);
  const name = cleanText(value.name, 80);
  if (format) origin.format = format;
  if (version) origin.version = version;
  if (name) origin.name = name;
  return origin;
}

/*
  What each state of an imported Steam Achievement Notifier theme plays (util/sanImport.js): per
  state, one file or a folder's worth to pick from. Optional; bare sound names only, like `sound`.
*/
// SAN's four states, then AW Next's own, which a preset may give the look (and sound) of another theme.
const SAN_STATES = ['main', 'semi', 'rare', 'plat', 'normal', 'bronze', 'silver', 'gold', 'platinum'];
function cleanSanSounds(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const out = {};
  for (const state of SAN_STATES) {
    const entry = value[state];
    if (!entry || typeof entry !== 'object') continue;
    const files = (Array.isArray(entry.files) ? entry.files : [])
      .map((name) => cleanText(name, 120))
      .filter((name) => name && safePackagePath(name) === name && !name.includes('/') && SOUND_EXT_RE.test(name))
      .slice(0, 24);
    out[state] = { mode: entry.mode === 'folder' ? 'folder' : 'file', files };
  }
  return Object.keys(out).length ? out : undefined;
}

function cleanSanThresholds(value) {
  if (!value || typeof value !== 'object') return undefined;
  const rarity = Number(value.rarity);
  const semirarity = Number(value.semirarity);
  if (!Number.isFinite(rarity) || !Number.isFinite(semirarity)) return undefined;
  return { rarity: Math.min(100, Math.max(0, rarity)), semirarity: Math.min(100, Math.max(0, semirarity)) };
}

function cleanTags(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const tag of value) {
    const clean = cleanText(tag, 24).toLowerCase();
    if (clean && !out.includes(clean)) out.push(clean);
    if (out.length >= LIMITS.tags) break;
  }
  return out;
}

function fail(error, extra = {}) {
  return { ok: false, error, ...extra };
}

/*
  A file that lands whole or not at all, on a full disk too. Plain fs and not replaceFile.js, which
  the gallery service does not carry.
*/
function writeWholeFile(file, data) {
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporary, data);
    try {
      fs.renameSync(temporary, file);
    } catch (err) {
      if (!fs.existsSync(file)) throw err;
      // Windows does not rename over a read-only file.
      fs.chmodSync(file, 0o666);
      fs.renameSync(temporary, file);
    }
  } catch (err) {
    fs.rmSync(temporary, { force: true });
    throw err;
  }
}

/*
  The designer options a manifest carries, re-clamped. The one subtlety is the sound: a package
  from before presets could name their own sound recorded it only in the options, so that becomes
  the preset's sound. A package that DOES carry the top-level field is respected exactly, even
  empty - which means "use the Notifications tab setting" and must not be overridden.
*/
function manifestOptions(raw, manifestSound) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const options = customPresetNumbers(raw);
  if (!Object.prototype.hasOwnProperty.call(raw, 'sound') && manifestSound) options.sound = manifestSound;
  return options;
}

/*
  Validate the manifest on its own, before a single byte is written. `appVersion` is the running
  app's version; an omitted or unparsable one skips only the compatibility floor, never the
  structural checks.
*/
function validateManifest(raw, { appVersion = '' } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail('invalid-manifest');
  if (raw.format !== PRESET_PACKAGE_FORMAT) return fail('not-a-preset-package');

  const formatVersion = Number(raw.formatVersion);
  if (!Number.isInteger(formatVersion) || formatVersion < 1) return fail('invalid-manifest');
  if (formatVersion > PRESET_PACKAGE_FORMAT_VERSION) {
    return fail('format-too-new', { formatVersion, supported: PRESET_PACKAGE_FORMAT_VERSION });
  }

  const name = sanitizePresetName(raw.name);
  if (!name) return fail('invalid-name');

  const minVersion = cleanText(raw.app && raw.app.minVersion, 32);
  if (minVersion) {
    if (!semver.valid(minVersion)) return fail('invalid-manifest');
    const current = semver.valid(semver.coerce(appVersion));
    if (current && semver.lt(current, minVersion)) return fail('app-too-old', { requires: minVersion });
  }

  const sound = cleanText(raw.sound, 120);
  if (sound && (safePackagePath(sound) !== sound || sound.includes('/') || !SOUND_EXT_RE.test(sound))) {
    return fail('invalid-manifest');
  }

  return {
    ok: true,
    manifest: withSanFields(raw, {
      format: PRESET_PACKAGE_FORMAT,
      formatVersion,
      name,
      description: cleanText(raw.description),
      author: cleanText(raw.author, 80),
      version: cleanText(raw.version, 32),
      tags: cleanTags(raw.tags),
      createdAt: cleanText(raw.createdAt, 40),
      app: {
        createdWith: cleanText(raw.app && raw.app.createdWith, 32),
        minVersion,
      },
      // Re-clamped through the builder's own ranges, so a hand-edited manifest cannot widen them.
      options: manifestOptions(raw.options, sound),
      sound,
      origin: cleanOrigin(raw.origin),
    }),
  };
}

// The SAN fields, added only when a manifest carries them so every other manifest keeps its shape.
function withSanFields(source, manifest) {
  const sanSounds = cleanSanSounds(source && source.sanSounds);
  const sanThresholds = cleanSanThresholds(source && source.sanThresholds);
  if (sanSounds) manifest.sanSounds = sanSounds;
  if (sanThresholds) manifest.sanThresholds = sanThresholds;
  return manifest;
}

// Every shippable file in a preset folder, as relative forward-slash paths. Throws on an asset the
// format does not carry, rather than dropping it and exporting a preset that renders wrong.
function collectPresetFiles(presetDir) {
  const files = [];
  let total = 0;

  const walk = (dir, prefix) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name.startsWith('.') || JUNK_FILE_RE.test(entry.name)) continue;
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (safePackagePath(relative) !== relative) throw new Error(`unsupported-path: ${relative}`);
      if (entry.isDirectory()) {
        walk(path.join(dir, entry.name), relative);
        continue;
      }
      if (!entry.isFile()) continue;
      // Both bookkeeping files travel in the manifest instead, so they are validated on import.
      if (relative === PRESET_OPTIONS_FILE || relative === PRESET_PACKAGE_FILE) continue;
      if (!PRESET_ASSET_RE.test(entry.name)) throw new Error(`unsupported-asset: ${relative}`);
      const size = fs.statSync(path.join(dir, entry.name)).size;
      if (size > LIMITS.fileBytes) throw new Error(`asset-too-large: ${relative}`);
      total += size;
      if (total > LIMITS.totalBytes) throw new Error('package-too-large');
      files.push(relative);
    }
  };

  walk(presetDir, '');
  if (!files.includes(PRESET_ENTRY)) throw new Error('missing-entry');
  if (files.length + 1 > LIMITS.entries) throw new Error('too-many-files');
  return files;
}

/*
  Write `presetDir` out as a package. `sound` is optional and only carries a file when the sound
  travels with the preset; naming a sound without a file records what it was designed with, which is
  what a bundled sound needs (the recipient already has it).
*/
function exportPreset({ presetDir, name, destination, options = null, meta = {}, sound = null, extraSounds = [], appVersion = '' }) {
  const presetName = sanitizePresetName(name);
  if (!presetName) return fail('invalid-name');
  if (!presetDir || !fs.existsSync(path.join(presetDir, PRESET_ENTRY))) return fail('preset-not-found');

  let files;
  try {
    files = collectPresetFiles(presetDir);
  } catch (err) {
    return fail(String(err.message || err));
  }

  const soundName = sound && sound.name ? cleanText(sound.name, 120) : '';
  if (soundName && (soundName.includes('/') || soundName.includes('\\') || !SOUND_EXT_RE.test(soundName))) {
    return fail('invalid-sound');
  }

  const manifest = withSanFields(meta, {
    format: PRESET_PACKAGE_FORMAT,
    formatVersion: PRESET_PACKAGE_FORMAT_VERSION,
    name: presetName,
    description: cleanText(meta.description),
    author: cleanText(meta.author, 80),
    version: cleanText(meta.version, 32) || '1.0.0',
    tags: cleanTags(meta.tags),
    createdAt: new Date().toISOString(),
    app: {
      createdWith: cleanText(appVersion, 32),
      // Only stated when a package actually needs a newer app; an absent floor means "any build
      // that understands this format version".
      minVersion: cleanText(meta.minAppVersion, 32),
    },
    options: options ? customPresetNumbers(options) : null,
    sound: soundName,
    origin: cleanOrigin(meta.origin),
  });

  const check = validateManifest(manifest, { appVersion });
  if (!check.ok) return check;

  try {
    const zip = new AdmZip();
    zip.addFile(MANIFEST_NAME, Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'));
    for (const relative of files) {
      zip.addFile(`${PRESET_DIR}/${relative}`, fs.readFileSync(path.join(presetDir, relative)));
    }
    if (sound && sound.file && soundName) {
      const size = fs.statSync(sound.file).size;
      if (size > LIMITS.fileBytes) return fail('asset-too-large');
      zip.addFile(`${SOUNDS_DIR}/${soundName}`, fs.readFileSync(sound.file));
    }
    // The other sounds a preset plays (an imported SAN theme's per-state files), each once.
    const packed = new Set(soundName ? [soundName.toLowerCase()] : []);
    for (const extra of Array.isArray(extraSounds) ? extraSounds : []) {
      const extraName = extra && extra.name ? cleanText(extra.name, 120) : '';
      if (!extraName || !extra.file || packed.has(extraName.toLowerCase())) continue;
      if (extraName.includes('/') || extraName.includes('\\') || !SOUND_EXT_RE.test(extraName)) return fail('invalid-sound');
      if (fs.statSync(extra.file).size > LIMITS.fileBytes) return fail('asset-too-large');
      zip.addFile(`${SOUNDS_DIR}/${extraName}`, fs.readFileSync(extra.file));
      packed.add(extraName.toLowerCase());
    }
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    writeWholeFile(destination, zip.toBuffer());
  } catch (err) {
    return fail(String(err.message || err));
  }

  return { ok: true, name: presetName, file: destination, files: files.length, sound: soundName };
}

/*
  Parse and fully validate a package without touching the preset storage. Returns the manifest plus
  the entries that would be installed, so the caller can decide about duplicates before any write.
*/
function readPackage(file, { appVersion = '' } = {}) {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return fail('unreadable-package');
  }
  if (!stat.isFile()) return fail('unreadable-package');
  if (stat.size > LIMITS.packageBytes) return fail('package-too-large');

  let entries;
  try {
    entries = new AdmZip(file).getEntries();
  } catch (err) {
    // adm-zip itself now refuses a duplicate entry name rather than returning both - keep the
    // specific reason instead of downgrading it to a generic unreadable file.
    if (/duplicate entry/i.test(err.message || '')) return fail('duplicate-entry');
    return fail('unreadable-package');
  }
  if (entries.length > LIMITS.entries) return fail('too-many-files');

  const seen = new Set();
  const presetFiles = [];
  const soundFiles = [];
  let manifestEntry = null;
  let total = 0;

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const raw = String(entry.entryName || '').replace(/\\/g, '/');
    // NTFS is case-insensitive, so "index.html" and "INDEX.HTML" are two entries that validate
    // separately and then write to one file - whichever the archive lists last silently wins.
    const key = raw.toLowerCase();
    if (seen.has(key)) return fail('duplicate-entry');
    seen.add(key);

    if (entry.header.size > LIMITS.fileBytes) return fail('asset-too-large');
    total += entry.header.size;
    if (total > LIMITS.totalBytes) return fail('package-too-large');

    if (raw === MANIFEST_NAME) {
      manifestEntry = entry;
      continue;
    }

    const slash = raw.indexOf('/');
    if (slash === -1) return fail('unexpected-file', { path: raw });
    const root = raw.slice(0, slash);
    const rest = raw.slice(slash + 1);
    const relative = safePackagePath(rest);
    // A path that does not clean up to exactly what the package claimed is a traversal attempt.
    if (!relative || relative !== rest) return fail('unsafe-path', { path: raw });

    if (root === PRESET_DIR) {
      if (!PRESET_ASSET_RE.test(relative)) return fail('unsupported-asset', { path: raw });
      presetFiles.push({ path: relative, entry });
    } else if (root === SOUNDS_DIR) {
      if (relative.includes('/') || !SOUND_EXT_RE.test(relative)) return fail('unsupported-asset', { path: raw });
      soundFiles.push({ path: relative, entry });
    } else {
      return fail('unexpected-file', { path: raw });
    }
  }

  if (!manifestEntry) return fail('missing-manifest');

  let parsed;
  try {
    parsed = JSON.parse(manifestEntry.getData().toString('utf8'));
  } catch {
    return fail('invalid-manifest');
  }

  const check = validateManifest(parsed, { appVersion });
  if (!check.ok) return check;

  if (!presetFiles.some((f) => f.path === PRESET_ENTRY)) return fail('missing-entry');

  // `manifest.sound` may name a sound the package does not carry: that is how a bundled sound the
  // recipient already has is recorded, so it is not an error.
  return { ok: true, manifest: check.manifest, presetFiles, soundFiles };
}

// "Name", then "Name (2)", "Name (3)"… - the same shape the sound and theme-image importers use.
function nextFreeName(presetsDir, name, taken) {
  for (let i = 2; i < 100; i += 1) {
    const candidate = numberedPresetName(name, i);
    if (candidate && !taken.has(candidate.toLowerCase()) && !fs.existsSync(path.join(presetsDir, candidate))) return candidate;
  }
  return '';
}

/*
  Copies a file into a shared folder without ever clobbering what's there: an identical file is
  reused under its own name, a different one of the same name lands beside it as "name (2)". The
  caller must follow the name returned, or it ends up pointing at somebody else's file.
*/
function installSideFile(dir, name, data) {
  fs.mkdirSync(dir, { recursive: true });
  const ext = path.extname(name);
  const stem = path.basename(name, ext);
  let base = name;
  for (let i = 2; i < 100; i += 1) {
    const dest = path.join(dir, base);
    if (!fs.existsSync(dest)) {
      writeWholeFile(dest, data);
      return { name: base, created: true };
    }
    try {
      if (fs.readFileSync(dest).equals(data)) return { name: base, created: false };
    } catch {}
    base = `${stem} (${i})${ext}`;
  }
  throw new Error('file-name-taken');
}

/*
  The name an import lands under in `dir`, or the refusal to hand back. `takenNames` live outside that
  folder (bundled presets, built-in themes): installing under one is a clash too.
*/
function importName(dir, wanted, takenNames, duplicate) {
  const taken = new Set(takenNames.map((n) => String(n).toLowerCase()));
  const installedHere = fs.existsSync(path.join(dir, wanted));
  const existed = installedHere || taken.has(wanted.toLowerCase());
  if (!existed || duplicate === 'replace') return { name: wanted, existed };
  if (duplicate === 'fail') return { refusal: fail('duplicate', { name: wanted, bundled: !installedHere }) };
  if (duplicate !== 'rename') return { refusal: fail('invalid-duplicate-policy') };
  const name = nextFreeName(dir, wanted, taken);
  return name ? { name, existed } : { refusal: fail('duplicate', { name: wanted }) };
}

// Moves the folder set aside back; true when it stays in `backup`, out of its place.
function putBackFails(backup, destination, renameRetry) {
  try {
    fs.rmSync(destination, { recursive: true, force: true });
    renameRetry(backup, destination);
    return false;
  } catch {
    return true;
  }
}

/*
  Fills a folder inside `staging` (a sibling of `destination`) with `build(folder)`, then moves it to
  `destination` in one rename. A failure anywhere throws and leaves the folder that was there as it was.
*/
function installFolder({ staging, destination, build }) {
  // Required here: the gallery service copies this file without replaceFile.js and never installs.
  const { renameRetry } = require('./replaceFile.js');
  const staged = path.join(staging, 'staged');
  const backup = path.join(staging, 'previous');
  let stranded = false;
  try {
    build(staged);
    const replacing = fs.existsSync(destination);
    if (replacing) renameRetry(destination, backup);
    try {
      renameRetry(staged, destination);
    } catch (err) {
      if (replacing) {
        try {
          renameRetry(backup, destination);
        } catch (rollbackErr) {
          stranded = putBackFails(backup, destination, renameRetry);
          throw rollbackErr;
        }
      }
      throw err;
    }
  } finally {
    // The replaced folder goes with it, unless it could not be put back. One holding a read-only file may stay.
    try {
      if (!stranded) fs.rmSync(staging, { recursive: true, force: true });
    } catch {}
  }
}

/*
  Installs a package into the user's preset storage. `duplicate` decides what an existing preset
  of the same name means: 'fail' (report it, change nothing), 'rename' (install beside it) or
  'replace'. `takenNames` are bundled-preset names outside this folder - without them, an import
  would silently shadow a bundled preset instead of asking about the conflict.

  Built in a staging folder and moved in one rename at the end, so a failure anywhere leaves
  storage exactly as it was - a replaced preset is only deleted once its replacement is in place.
*/
function installPackage({ file, presetsDir, soundsDir, appVersion = '', duplicate = 'fail', reservedNames = [], takenNames = [] }) {
  const read = readPackage(file, { appVersion });
  if (!read.ok) return read;

  const { manifest, presetFiles, soundFiles } = read;
  if (reservedNames.includes(manifest.name)) return fail('reserved-name', { name: manifest.name });

  fs.mkdirSync(presetsDir, { recursive: true });

  const { name, existed, refusal } = importName(presetsDir, manifest.name, takenNames, duplicate);
  if (refusal) return refusal;

  const destination = path.join(presetsDir, name);
  if (!isInside(presetsDir, destination)) return fail('outside-preset-storage');

  const staging = fs.mkdtempSync(path.join(presetsDir, '.awimport-'));
  const createdSounds = [];
  const sounds = [];

  try {
    installFolder({
      staging,
      destination,
      build(stagedPreset) {
        fs.mkdirSync(stagedPreset, { recursive: true });
        for (const { path: relative, entry } of presetFiles) {
          const target = path.join(stagedPreset, relative);
          if (!isInside(stagedPreset, target)) throw new Error('unsafe-path');
          const data = entry.getData();
          // The header can lie about the size; the data itself cannot.
          if (data.length > LIMITS.fileBytes) throw new Error('asset-too-large');
          // A file named like a font has to start like one: the extension is all a package can claim.
          if (FONT_FILE_RE.test(relative) && !presetAssets.fontKind(data)) throw new Error('not-a-font');
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, data);
        }
        /*
          Sounds first: they're separate files in a shared folder, so a failure here must still leave
          the preset uninstalled rather than half-installed. A name collision installs beside the
          existing file, so remember what each sound ended up being called.
        */
        const installedAs = new Map();
        for (const { path: relative, entry } of soundFiles) {
          const installed = installSideFile(soundsDir, relative, entry.getData());
          if (installed.created) createdSounds.push(path.join(soundsDir, installed.name));
          installedAs.set(relative, installed.name);
          sounds.push(installed.name);
        }

        // A sound must follow the name it was actually installed under, or importing beside an
        // existing sound of the same name leaves the preset silently playing someone else's file.
        const installedSound = (name) => (name && installedAs.has(name) ? installedAs.get(name) : name);

        // The marker that makes this preset manageable, and what a re-export reads its metadata from.
        const stamped = { ...manifest, name, sound: installedSound(manifest.sound) };
        if (manifest.sanSounds) {
          stamped.sanSounds = {};
          for (const [state, entry] of Object.entries(manifest.sanSounds)) stamped.sanSounds[state] = { ...entry, files: entry.files.map(installedSound) };
        }
        fs.writeFileSync(path.join(stagedPreset, PRESET_PACKAGE_FILE), JSON.stringify(stamped, null, 2), 'utf8');

        if (manifest.options) {
          // Credit survives an import, so re-exporting a preset someone shared keeps their name on it.
          const stored = { name, ...manifest.options };
          if (manifest.author) stored.author = manifest.author;
          // Whatever the manifest resolved to (see manifestOptions), under the name it was installed as.
          stored.sound = installedSound(stored.sound);
          fs.writeFileSync(path.join(stagedPreset, PRESET_OPTIONS_FILE), JSON.stringify(stored, null, 2), 'utf8');
        }
      },
    });
    return { ok: true, name, replaced: existed && duplicate === 'replace', manifest, sounds };
  } catch (err) {
    for (const created of createdSounds) fs.rmSync(created, { force: true });
    return fail(String(err.message || err));
  }
}

module.exports = {
  PRESET_PACKAGE_EXTENSION,
  // Shared with util/sanImport.js: one spelling of "this path is safe to write to" and one of the
  // rule that an imported file never overwrites a different file the user already has.
  isInside,
  installSideFile,
  importName,
  installFolder,
  writeWholeFile,
  PRESET_PACKAGE_FILE,
  PRESET_PACKAGE_FORMAT,
  PRESET_PACKAGE_FORMAT_VERSION,
  LIMITS,
  safePackagePath,
  exportPreset,
  readPackage,
  installPackage,
};
