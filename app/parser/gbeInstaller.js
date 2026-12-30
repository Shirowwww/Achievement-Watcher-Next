'use strict';

// Emulator-DLL installer: downloads the maintained Detanup01/gbe_fork release once, caches
// steam_api(64).dll + generate_interfaces, and drops them into game folders (one-time .bak of the
// original). Config tooling lives in genEmuConfig.js; network failures degrade to the cached build.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { lazyRequire } = require('../util/lazyRequire.js');
const { readText } = require('../util/fsProbe.js');
const request = lazyRequire('request-zero');
const pe = require('../util/pe.js');
const { sevenZipBin, ensureExecutable } = require('../util/unpacked.js');
const { elfArch } = require('../util/elf.js');
const { unwrapTarball } = require('../util/tarball.js');
const { safeArchiveEntry } = require('../util/archiveEntry.js');
const unrealLayout = require('../util/unrealLayout.js');
const unityLayout = require('../util/unityLayout.js');
const crackLoaderDetect = require('../util/crackLoaderDetect.js');
const steamSdkInterfaces = require('./steamSdkInterfaces.js');
const { INTERFACE_VERSION_LINE, usableInterfacesFile } = require('../util/steamInterfacesFile.js');
const { replaceFileSync, clearReadOnly } = require('../util/replaceFile.js');
const { youngerThan } = require('../util/cacheFreshness.js');

const RELEASE_API = 'https://api.github.com/repos/Detanup01/gbe_fork/releases/latest';
const RELEASES_PAGE = 'https://github.com/Detanup01/gbe_fork/releases';
const RECHECK_TTL_MS = 24 * 60 * 60 * 1000; // only re-ask GitHub for a newer build once per day
const USER_AGENT = 'Achievement-Watcher'; // GitHub's API 403s requests without a User-Agent

// steam_api.dll = 32-bit, steam_api64.dll = 64-bit. The release archive keeps them under
// release/regular/<arch>/ - "x32" historically, with "x86" tolerated since gbe uses that spelling.
const ARCH = {
  x64: { file: 'steam_api64.dll', dirs: ['x64'] },
  x86: { file: 'steam_api.dll', dirs: ['x86', 'x32'] },
};


// A native Linux game loads libsteam_api.so, one name for both builds; its ELF header says which.
// The Linux builds come from the release's emu-linux-release archive, cached under <tag>/linux/<arch>/.
const NATIVE_LIB = 'libsteam_api.so';
const NATIVE_ASSET = 'emu-linux-release.tar.bz2';

// GSE/GBE require steam_interfaces.txt to be generated from the game's ORIGINAL Steam API DLL. Both
// generators are bundled in the same official release archive as the emulator binaries, so cache
// them with the matching build instead of downloading an unrelated helper or guessing interfaces.
// The generator only scans the dll's bytes, so off Windows the Linux build reads a Windows dll too.
const TOOL_SUFFIX = process.platform === 'win32' ? '.exe' : '';
const INTERFACE_TOOLS = {
  x86: `generate_interfaces_x86${TOOL_SUFFIX}`,
  x64: `generate_interfaces_x64${TOOL_SUFFIX}`,
};
const INTERFACE_SOURCE = {
  x86: [`generate_interfaces_x86${TOOL_SUFFIX}`, `generate_interfaces_x32${TOOL_SUFFIX}`],
};

const noopLog = { log() {}, error() {} };

// A dll the user imported by hand lives outside the tagged release folders, in cacheDir/custom/, so
// no download ever discards it; the daily GitHub check still supplies whatever the import doesn't cover.
const CUSTOM_DIR = 'custom';
const CUSTOM_MANIFEST = 'import.json';
// A steam_api dll that carries no emulator marker is Valve's own, so an import of one is refused
// rather than breaking every repaired game at once (see crackLoaderDetect.isEmulatorDll).
const MAX_IMPORT_ENTRIES = 4096;


// A cached build is "usable" once at least one of the two arch DLLs is present for that tag.
function cachedDlls(cacheDir, tag) {
  if (!tag) return null;
  const dir = path.join(cacheDir, tag);
  const out = { tag, dir, x64: null, x86: null, native: { x64: null, x86: null }, interfaces: null };
  for (const key of Object.keys(ARCH)) {
    const p = path.join(dir, ARCH[key].file);
    if (fs.existsSync(p)) out[key] = p;
    const lib = nativeCachePath(cacheDir, tag, key);
    if (fs.existsSync(lib)) out.native[key] = lib;
  }
  out.interfaces = cachedInterfaceTools(cacheDir, tag);
  return out.x64 || out.x86 ? out : null;
}

function nativeCachePath(cacheDir, tag, archKey) {
  return path.join(cacheDir, tag, 'linux', archKey, NATIVE_LIB);
}

function cachedInterfaceTools(cacheDir, tag) {
  const dir = path.join(cacheDir, tag, 'tools');
  const out = { dir, x86: null, x64: null };
  for (const [arch, name] of Object.entries(INTERFACE_TOOLS)) {
    const file = path.join(dir, name);
    if (fs.existsSync(file)) out[arch] = file;
  }
  return out.x86 || out.x64 ? out : null;
}

function sameFileBytes(left, right) {
  try {
    if (fs.statSync(left).size !== fs.statSync(right).size) return false;
    return fs.readFileSync(left).equals(fs.readFileSync(right));
  } catch {
    return false;
  }
}

// The arch a file will be installed as, taken from the name it already carries.
function archOfDllName(file) {
  const name = path.basename(String(file || '')).toLowerCase();
  return Object.keys(ARCH).find((key) => ARCH[key].file === name) || '';
}

// One marker, one definition: the same test decides an import, and whether interfaces may be read.
const emulatorDll = crackLoaderDetect.isEmulatorDll;

// `archKey` is the arch the file would be installed as, not a guess: an x86 dll accepted under the
// steam_api64.dll name only fails later, when the game refuses to start.
function inspectCustomDll(file, archKey) {
  const arch = pe.exeArch(file);
  let error = '';
  if (!ARCH[archKey]) error = 'UNKNOWN_ARCH';
  else if (!arch) error = 'NOT_PE';
  else if (arch !== archKey) error = 'ARCH_MISMATCH';
  else if (!emulatorDll(file)) error = 'NOT_AN_EMULATOR_DLL';
  return { name: ARCH[archKey] ? ARCH[archKey].file : path.basename(String(file || '')), file, arch, valid: !error, error };
}

// The imported dlls, re-validated on every read: a file copied into the folder by hand never becomes
// eligible just by carrying the right name.
function customDlls(cacheDir) {
  const dir = path.join(cacheDir, CUSTOM_DIR);
  const out = { dir, x64: null, x86: null, names: [], invalid: [] };
  for (const key of Object.keys(ARCH)) {
    const file = path.join(dir, ARCH[key].file);
    if (!fs.existsSync(file)) continue;
    const inspected = inspectCustomDll(file, key);
    if (inspected.valid) {
      out[key] = file;
      out.names.push(inspected.name);
    } else {
      out.invalid.push(inspected);
    }
  }
  return out;
}

// The imported dll wins per architecture; everything it does not provide still comes from the
// release build, including the generate_interfaces tools it has no reason to ship.
function mergeCustomDlls(release, custom) {
  if (!custom || custom.names.length === 0) return release;
  const merged = { ...(release || { tag: null, dir: custom.dir, x64: null, x86: null, interfaces: null }) };
  for (const key of Object.keys(ARCH)) {
    if (custom[key]) merged[key] = custom[key];
  }
  merged.custom = [...custom.names];
  merged.tag = merged.tag ? `${merged.tag}+custom` : 'custom';
  return merged;
}

// What a repair would install right now, without touching GitHub: the Settings card needs an answer
// on every tab open, and that answer must not cost a release download.
function describeCache(cacheDir) {
  if (!cacheDir) throw new Error('describeCache: cacheDir is required');
  const tag = readText(path.join(cacheDir, 'latest.txt'));
  const release = cachedDlls(cacheDir, tag);
  const custom = customDlls(cacheDir);
  return { tag: release ? tag : '', custom: custom.names, invalid: custom.invalid };
}

// Only the two steam_api names are pulled out of a selected archive. Whatever else it carries never
// reaches even the temporary tree.
async function extractCustomArchive(archivePath, destDir, log) {
  const Seven = require('node-7z');
  const sevenBin = sevenZipBin();
  const entries = await new Promise((resolve, reject) => {
    const found = [];
    const stream = Seven.list(archivePath, { $bin: sevenBin });
    stream.on('data', (entry) => found.push(entry));
    stream.on('end', () => resolve(found));
    stream.on('error', reject);
  });
  if (entries.length === 0 || entries.length > MAX_IMPORT_ENTRIES) throw new Error('the selected archive has an invalid file count');
  const wanted = [];
  for (const entry of entries) {
    if (!safeArchiveEntry(entry)) throw new Error(`unsafe path in the selected archive: ${(entry && entry.file) || '(unnamed)'}`);
    if (archOfDllName(entry.file)) wanted.push(entry.file);
  }
  if (wanted.length === 0) throw new Error('no steam_api.dll or steam_api64.dll in the selected archive');
  fs.mkdirSync(destDir, { recursive: true });
  await new Promise((resolve, reject) => {
    const stream = Seven.extractFull(archivePath, destDir, { $bin: sevenBin, $cherryPick: wanted });
    stream.on('end', resolve);
    stream.on('error', reject);
  });
  log.log(`[gbe] extracted ${wanted.length} dll(s) from ${path.basename(archivePath)}`);
}

// Import a user-selected archive, folder or single dll into cacheDir/custom/. Every accepted file is
// a real PE of the architecture its installed name promises, and an emulator rather than Valve's own steam_api.
async function importCustomDlls({ packagePath, cacheDir, log = noopLog } = {}) {
  if (!cacheDir) throw new Error('importCustomDlls: cacheDir is required');
  if (!packagePath || !fs.existsSync(packagePath)) throw new Error(`selected package not found: ${packagePath}`);

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gbe-import-'));
  try {
    let sourceRoot;
    if (fs.statSync(packagePath).isDirectory()) {
      sourceRoot = packagePath;
    } else if (path.extname(packagePath).toLowerCase() === '.dll') {
      // A renamed copy still says which arch it is; the header decides when the name does not.
      const archKey = archOfDllName(packagePath) || pe.exeArch(packagePath);
      if (!ARCH[archKey]) throw new Error('the selected file is not a 32-bit or 64-bit steam_api dll');
      sourceRoot = path.join(tempDir, 'single');
      fs.mkdirSync(sourceRoot, { recursive: true });
      fs.copyFileSync(packagePath, path.join(sourceRoot, ARCH[archKey].file));
    } else {
      sourceRoot = path.join(tempDir, 'extracted');
      await extractCustomArchive(packagePath, sourceRoot, log);
    }

    const result = { dir: path.join(cacheDir, CUSTOM_DIR), imported: [], unchanged: [], rejected: [] };
    const accepted = [];
    for (const key of Object.keys(ARCH)) {
      const found = findDllInTree(sourceRoot, key);
      if (!found) continue;
      const inspected = inspectCustomDll(found, key);
      if (inspected.valid) accepted.push({ ...inspected, key });
      else result.rejected.push(inspected);
    }
    if (accepted.length === 0) {
      const reasons = [...new Set(result.rejected.map((entry) => `${entry.name}: ${entry.error}`))];
      throw new Error(`no usable steam_api dll in the selection${reasons.length ? ` (${reasons.join(', ')})` : ''}`);
    }

    fs.mkdirSync(result.dir, { recursive: true });
    for (const entry of accepted) {
      const destination = path.join(result.dir, entry.name);
      if (sameFileBytes(entry.file, destination)) {
        result.unchanged.push(entry.name);
        continue;
      }
      // Copied under a temporary name and re-validated before it takes the place a repair reads, so
      // a half-written dll is never the one installed into a game.
      const temporary = `${destination}.${process.pid}.tmp`;
      try {
        fs.copyFileSync(entry.file, temporary);
        const copied = inspectCustomDll(temporary, entry.key);
        if (!copied.valid) throw new Error(`${entry.name}: the imported copy failed validation (${copied.error})`);
        replaceFileSync(temporary, destination);
      } finally {
        try {
          if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
        } catch {
          /* ignore cleanup failure */
        }
      }
      result.imported.push(entry.name);
    }

    const custom = customDlls(cacheDir);
    fs.writeFileSync(
      path.join(result.dir, CUSTOM_MANIFEST),
      JSON.stringify({ format: 1, importedAt: new Date().toISOString(), source: path.basename(packagePath), files: custom.names }, null, 2)
    );
    log.log(`[gbe] imported custom dll(s): ${custom.names.join(', ')}`);
    return { ...result, custom };
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      /* temp cleanup is best-effort */
    }
  }
}

// Drop the imported dlls; the next repair falls back to the downloaded release build.
function clearCustomDlls({ cacheDir } = {}) {
  if (!cacheDir) throw new Error('clearCustomDlls: cacheDir is required');
  const removed = customDlls(cacheDir).names;
  fs.rmSync(path.join(cacheDir, CUSTOM_DIR), { recursive: true, force: true });
  return removed;
}

// Locate a given arch's DLL inside an extracted release tree. Tries the canonical
// release/regular/<arch>/<file> path first, then a scored recursive search so a future archive
// reshuffle still resolves (preferring a "regular" non-debug build for the right arch).
function findDllInTree(extractDir, archKey) {
  const { file, dirs } = ARCH[archKey];
  for (const d of dirs) {
    const direct = path.join(extractDir, 'release', 'regular', d, file);
    if (fs.existsSync(direct)) return direct;
  }
  let all;
  try {
    all = fs.readdirSync(extractDir, { recursive: true });
  } catch {
    return null;
  }
  const target = file.toLowerCase();
  let best = null;
  let bestScore = -1;
  for (const rel of all) {
    const lower = String(rel).toLowerCase();
    if (path.basename(lower) !== target) continue;
    let score = 0;
    if (lower.includes('regular')) score += 2;
    if (dirs.some((d) => lower.includes(`\\${d}\\`) || lower.includes(`/${d}/`))) score += 1;
    if (lower.includes('debug')) score -= 3;
    if (lower.includes('experimental')) score -= 1;
    if (score > bestScore) {
      bestScore = score;
      best = rel;
    }
  }
  return best ? path.join(extractDir, best) : null;
}

// Case-insensitive recursive lookup of a file by basename inside an extracted tree. `basename` may be
// a single name or an array of candidate names (first match wins) to tolerate fork spelling drift.
// `preferDir`, when given, ranks matches whose path contains that substring first.
function findByBasename(extractDir, basename, preferDir) {
  const targets = new Set((Array.isArray(basename) ? basename : [basename]).map((b) => String(b).toLowerCase()));
  if (!Array.isArray(basename) && !preferDir) {
    const direct = path.join(extractDir, basename);
    if (fs.existsSync(direct)) return direct;
  }
  let all;
  try {
    all = fs.readdirSync(extractDir, { recursive: true });
  } catch {
    return null;
  }
  const matches = all.filter((rel) => targets.has(path.basename(String(rel)).toLowerCase()));
  if (matches.length === 0) return null;
  if (preferDir) {
    const pref = matches.find((rel) => String(rel).toLowerCase().includes(preferDir.toLowerCase()));
    if (pref) return path.join(extractDir, pref);
  }
  return path.join(extractDir, matches[0]);
}

// node-7z's error message is just the archive path; 7za's own words in stderr carry the real cause,
// most often antivirus quarantining the download between write and read.
function extractRelease(archive, destDir, cacheDir) {
  const Seven = require('node-7z');
  return new Promise((resolve, reject) => {
    const stream = Seven.extractFull(archive, destDir, { $bin: sevenZipBin() });
    stream.on('end', resolve);
    stream.on('error', (err) => {
      const stderr = String((err && err.stderr) || '');
      if (/virus|malware|potentially unwanted|indésirable|unerwünschte|Operation did not complete/i.test(stderr)) {
        const blocked = new Error(
          'the emulator package was quarantined by security software before it could be read. ' +
            'Steam emulators are flagged by most antivirus engines; allow this download, or install the DLLs by hand.'
        );
        blocked.code = 'GBE_DOWNLOAD_BLOCKED';
        blocked.stderr = stderr;
        blocked.folder = cacheDir;
        return reject(blocked);
      }
      reject(err);
    });
  });
}

async function downloadLinuxBuild(assetUrl, tmpDir, cacheDir) {
  const dl = await request.download(assetUrl, tmpDir);
  if (!dl || !dl.path) throw new Error('download produced no file');
  const tar = await unwrapTarball(dl.path, path.join(tmpDir, 'linux-tar'));
  const extractDir = path.join(tmpDir, 'linux');
  await extractRelease(tar, extractDir, cacheDir);
  return extractDir;
}

function cacheNativeLibs(extractDir, cacheDir, tag, log) {
  for (const key of Object.keys(ARCH)) {
    const src = ARCH[key].dirs.map((dir) => path.join(extractDir, 'release', 'regular', dir, NATIVE_LIB)).find((file) => fs.existsSync(file));
    if (!src) {
      log.log(`[gbe] ${key} ${NATIVE_LIB} not found in ${tag} archive`);
      continue;
    }
    const dest = nativeCachePath(cacheDir, tag, key);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

// Download the latest release and extract both arch DLLs into cacheDir/<tag>/, plus the native
// libraries and this system's interface generators when `linuxUrl` is given. Returns the same shape
// as cachedDlls(). Throws only on a genuine failure with no cached fallback available.
async function downloadAndCache(cacheDir, tag, assetUrl, log, linuxUrl = null) {
  // Downloaded INSIDE the cache folder, not a random temp directory: antivirus flags Steam emulators
  // often, and the user needs one folder to allow that is also where the DLLs end up living.
  fs.mkdirSync(cacheDir, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(cacheDir, '.download-'));
  try {
    const dl = await request.download(assetUrl, tmpDir);
    if (!dl || !dl.path) throw new Error('download produced no file');
    const extractDir = path.join(tmpDir, 'extracted');
    await extractRelease(dl.path, extractDir, cacheDir);

    const destDir = path.join(cacheDir, tag);
    fs.mkdirSync(destDir, { recursive: true });
    let found = 0;
    for (const key of Object.keys(ARCH)) {
      const src = findDllInTree(extractDir, key);
      if (src) {
        const buf = fs.readFileSync(src);
        if (buf && buf.length > 0) {
          fs.writeFileSync(path.join(destDir, ARCH[key].file), buf);
          found++;
        }
      } else {
        log.log(`[gbe] ${ARCH[key].file} not found in ${tag} archive`);
      }
    }
    if (found === 0) throw new Error('no steam_api DLL found in the downloaded archive');

    let toolsSource = extractDir;
    if (linuxUrl) {
      toolsSource = await downloadLinuxBuild(linuxUrl, tmpDir, cacheDir);
      cacheNativeLibs(toolsSource, cacheDir, tag, log);
    }

    // Cache the exact generate_interfaces tools shipped with this emulator build. They must stay
    // version-coupled to the DLLs because interface support changes along with the fork.
    const toolsDir = path.join(destDir, 'tools');
    fs.mkdirSync(toolsDir, { recursive: true });
    for (const [arch, name] of Object.entries(INTERFACE_TOOLS)) {
      const src = findByBasename(toolsSource, INTERFACE_SOURCE[arch] || name);
      if (!src) {
        log.log(`[gbe] ${name} not found in ${tag} archive`);
        continue;
      }
      const dest = path.join(toolsDir, name);
      fs.copyFileSync(src, dest);
      ensureExecutable(dest);
    }

    fs.writeFileSync(path.join(cacheDir, 'latest.txt'), tag);
    fs.writeFileSync(path.join(cacheDir, '.last-check'), String(Date.now()));
    return cachedDlls(cacheDir, tag);
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* temp cleanup is best-effort */
    }
  }
}

/*
  The dll steam_interfaces.txt may be generated from, in order of preference: AW's own one-time .bak
  is the authoritative original, then the file in place, then any caller-supplied candidate. A dll
  that is itself a Goldberg/GSE build is skipped: a repack ships an emulator where the original used
  to be, and interfaces read out of one describe the emulator, not the game. GSE falls back to its
  own default interface versions when the file is absent, which is the safer of the two answers.
*/
/*
  Where a scene release keeps the Valve dll it replaced. RUNE renames the original to
  steam_api64.rne beside its own runtime (1.1 MB emulator, 295 KB original on The Blood of
  Dawnwalker), and a loader swap that sets the crack aside renames that one to .rne.bak in turn.
  CODEX does the same with steam_api64.cdx (Dark Souls III). The name alone proves nothing, so every
  candidate still goes through isValveOriginal.
*/
const PRESERVED_ORIGINAL_SUFFIXES = ['.rne', '.rne.bak', '.cdx', '.cdx.bak'];

function preservedOriginalsFor(dllFile) {
  const stem = String(dllFile).replace(/\.dll$/i, '');
  return stem === String(dllFile) ? [] : PRESERVED_ORIGINAL_SUFFIXES.map((suffix) => `${stem}${suffix}`);
}

// libsteam_api.so, or a backup of it.
function isNativeLib(file) {
  return path.basename(String(file || '')).startsWith(NATIVE_LIB);
}

// x64 or x86 from a steam_api file name, whatever suffix a crack or a backup gave it.
function archOfSteamApiFile(file) {
  if (isNativeLib(file)) return elfArch(file) || 'x64';
  return /^steam_api64\./i.test(path.basename(String(file || ''))) ? 'x64' : 'x86';
}

function interfaceSourceFor(dllPath, candidates = []) {
  const existing = existingInterfaceCandidates(dllPath, candidates);
  if (existing.length === 0) return { file: '', reason: 'missing-dll' };
  const original = existing.find(isValveOriginal);
  if (original) return { file: original, reason: '' };
  return { file: '', reason: existing.every(emulatorDll) ? 'emulator-dll' : 'unsigned-dll' };
}

// The files a steam_api dll's original may be, best first, that exist on disk.
function existingInterfaceCandidates(dllPath, candidates = []) {
  const ordered = [];
  const add = (file) => {
    if (!file) return;
    const key = path.resolve(file).toLowerCase();
    if (!ordered.some((entry) => path.resolve(entry).toLowerCase() === key)) ordered.push(file);
  };
  for (const file of [dllPath, ...(candidates || [])]) {
    if (!file) continue;
    if (/\.bak$/i.test(file)) add(file);
    else {
      /*
        A scene release's preserved original outranks AW Next's own backup. Once the swap has run,
        that .bak holds the crack's runtime, which carries no GBE marker and so passes the emulator
        test - the generator then read the crack instead of Valve's dll.
      */
      for (const preserved of preservedOriginalsFor(file)) add(preserved);
      add(`${file}.bak`);
      add(file);
    }
  }
  return ordered.filter((file) => fs.existsSync(file));
}

/*
  Only Valve's own dll describes the game. A scene crack's runtime carries no GBE marker either
  (RELOADED's on D4: Dark Dreams Don't Die), and the interfaces read out of it made the game close
  three seconds after launch. So a Windows dll counts when it is the very file Valve signed, which
  20 of the 21 Valve copies on the test PC are. The other one (SteamVR's tutorial, 2015) is not, so
  an unsigned dll still counts when it has only a compiler's own sections (RELOADED adds .RLD0-2)
  and no crack's file sits beside it. libsteam_api.so has no signature: there only the marker test.
*/
const COMPILER_SECTIONS = new Set(['.text', '.rdata', '.data', '.pdata', '.idata', '.edata', '.rsrc', '.reloc', '.tls', '_RDATA', '.fptable', '.gfids', '.00cfg', '.didat', '.CRT', '.bss']);

function isValveOriginal(file) {
  if (emulatorDll(file)) return false;
  if (isNativeLib(file) || pe.isValveSignedImage(file)) return true;
  const sections = pe.readSectionNames(file);
  return sections.length > 0 && sections.every((name) => COMPILER_SECTIONS.has(name)) && !crackLoaderDetect.holdsLoaderFiles(path.dirname(file));
}

const SCENE_INTERFACE_LINE = /^\s*Steam\w*\s*=\s*([A-Za-z_]+\d{3})\s*$/;

/*
  CODEX and RUNE list the interface versions the game was built against in steam_emu.ini
  [Interfaces], which is what steam_interfaces.txt holds. It stands in when no Valve dll survived the
  crack: without either, an old game such as Dark Souls III closes three seconds after launch.
*/
function sceneIniInterfaces(dirs) {
  for (const dir of dirs) {
    const file = path.join(dir, 'steam_emu.ini');
    let text = '';
    try {
      text = fs.readFileSync(file, 'latin1');
    } catch {
      continue;
    }
    const found = [];
    let inSection = false;
    for (const line of text.split(/\r?\n/)) {
      const header = /^\s*\[([^\]]+)\]/.exec(line);
      if (header) inSection = header[1].trim().toLowerCase() === 'interfaces';
      else if (inSection) {
        const match = SCENE_INTERFACE_LINE.exec(line);
        if (match) found.push(match[1]);
      }
    }
    if (found.length > 0) return { file, interfaces: found };
  }
  return null;
}

/*
  With no Valve dll left, the SDK the game was built with, named by the flat API its crack's dll
  exports (parser/steamSdkInterfaces.js). A GBE build is skipped: it exports every release at once.
*/
function writeSdkInterfaces({ dllPath, candidates, steamSettings, log }) {
  for (const file of existingInterfaceCandidates(dllPath, candidates)) {
    if (isNativeLib(file) || emulatorDll(file)) continue;
    const found = steamSdkInterfaces.identify(file);
    if (!found) continue;
    fs.mkdirSync(steamSettings, { recursive: true });
    const dest = path.join(steamSettings, 'steam_interfaces.txt');
    fs.writeFileSync(dest, `${found.interfaces.join('\n')}\n`);
    log.log(`[gbe] generated ${dest} from the Steamworks SDK ${found.sdk} that ${path.basename(file)} exports (${found.interfaces.length} interfaces)`);
    return { generated: true, file: dest, original: file, arch: archOfSteamApiFile(file), sdk: found.sdk };
  }
  return null;
}

function writeSceneInterfaces({ dllPath, candidates, steamSettings, log }) {
  const dirs = [...new Set([dllPath, ...(candidates || [])].filter(Boolean).map((file) => path.dirname(file)))];
  const scene = sceneIniInterfaces(dirs);
  if (!scene) return null;
  fs.mkdirSync(steamSettings, { recursive: true });
  const dest = path.join(steamSettings, 'steam_interfaces.txt');
  fs.writeFileSync(dest, `${scene.interfaces.join('\n')}\n`);
  log.log(`[gbe] generated ${dest} from ${scene.file} (${scene.interfaces.length} interfaces)`);
  return { generated: true, file: dest, original: scene.file, arch: archOfSteamApiFile(dllPath) };
}

/*
  What a release with no Steam layer of its own cannot tell the emulator, by Steam appid. Razor1911's
  GTA IV Complete Edition ships no steam_api.dll: built against SteamClient018-020, it crashed on
  gbe_fork's newer default (its controller call landed on GetISteamMusic). 020 only appends to 018
  and 019. The game loads Steam only with -useSteam in its commandline.txt. Checked on a player's
  install, 22/11/2026.
*/
const TITLE_SETUPS = {
  12210: { interfaces: ['SteamClient020'], exe: 'gtaiv.exe', launchArg: '-useSteam' },
};

function writeTitleInterfaces({ appid, dllPath, steamSettings, log }) {
  const setup = TITLE_SETUPS[String(appid || '')];
  if (!setup) return null;
  fs.mkdirSync(steamSettings, { recursive: true });
  const dest = path.join(steamSettings, 'steam_interfaces.txt');
  fs.writeFileSync(dest, `${setup.interfaces.join('\n')}\n`);
  log.log(`[gbe] generated ${dest} from the known setup of appid ${appid}`);
  return { generated: true, file: dest, original: '', arch: archOfSteamApiFile(dllPath) };
}

function holdsFile(dir, lowerName) {
  try {
    return fs.readdirSync(dir).some((name) => name.toLowerCase() === lowerName);
  } catch {
    return false;
  }
}

/*
  The rest of a TITLE_SETUPS entry, in each runtime folder that holds the title's exe: its interface
  list when none was made, and its launch switch in commandline.txt. Returns the files it wrote.
*/
function ensureTitleSetup({ appid, dirs = [], log = noopLog } = {}) {
  const setup = TITLE_SETUPS[String(appid || '')];
  if (!setup) return [];
  const changed = [];
  for (const dir of new Set(dirs.filter(Boolean))) {
    if (!holdsFile(dir, setup.exe)) continue;
    const steamSettings = path.join(dir, 'steam_settings');
    if (!usableInterfacesFile(steamSettings)) {
      changed.push(writeTitleInterfaces({ appid, dllPath: path.join(dir, ARCH.x86.file), steamSettings, log }).file);
    }
    const file = path.join(dir, 'commandline.txt');
    let text = '';
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
    if (text.split(/\s+/).some((arg) => arg.toLowerCase() === setup.launchArg.toLowerCase())) continue;
    const separator = text && !/\s$/.test(text) ? '\n' : '';
    fs.writeFileSync(file, `${text}${separator}${setup.launchArg}\n`);
    log.log(`[gbe] added ${setup.launchArg} to ${file}`);
    changed.push(file);
  }
  return changed;
}

// Generate steam_settings/steam_interfaces.txt from the original game DLL, picked by
// interfaceSourceFor above, then from a scene crack's steam_emu.ini, then from the SDK its dll's
// exports name, then from TITLE_SETUPS.
async function generateInterfaces({ dllPath, steamSettings, dlls, candidates = [], appid = '', log = noopLog } = {}) {
  if (!dllPath) return { generated: false, reason: 'missing-dll' };
  if (!steamSettings) throw new Error('generateInterfaces: steamSettings path is required');
  const fallback = () =>
    writeSceneInterfaces({ dllPath, candidates, steamSettings, log }) ||
    writeSdkInterfaces({ dllPath, candidates, steamSettings, log }) ||
    writeTitleInterfaces({ appid, dllPath, steamSettings, log });
  let result;
  try {
    result = await generateFromDll({ dllPath, steamSettings, dlls, candidates, log });
  } catch (err) {
    const known = fallback();
    if (known) return known;
    throw err;
  }
  if (result.generated) return result;
  return fallback() || dropUnusableInterfaces(steamSettings, result, log);
}

// A list with no version in it is worse than none: without one GBE answers from its own versions.
function dropUnusableInterfaces(steamSettings, result, log) {
  const file = path.join(steamSettings, 'steam_interfaces.txt');
  if (fs.existsSync(file) && !usableInterfacesFile(steamSettings)) {
    clearReadOnly(file);
    fs.rmSync(file, { force: true });
    log.log(`[gbe] removed ${file}: it names no interface version`);
  }
  return result;
}

// The tool works in a private temp directory so it never drops files beside the game unexpectedly.
async function generateFromDll({ dllPath, steamSettings, dlls, candidates, log }) {
  const source = interfaceSourceFor(dllPath, candidates);
  if (!source.file) {
    if (source.reason === 'emulator-dll') {
      log.log(`[gbe] steam_interfaces.txt skipped: every candidate for ${path.basename(dllPath)} is itself an emulator dll`);
    } else if (source.reason === 'unsigned-dll') {
      log.log(`[gbe] steam_interfaces.txt skipped: no candidate for ${path.basename(dllPath)} is Valve's signed dll`);
    }
    return { generated: false, reason: source.reason };
  }
  const original = source.file;
  // Read from the name's stem: a preserved original is steam_api64.rne, not steam_api64.dll, and
  // comparing against the full name sent it to the x86 generator.
  const arch = archOfSteamApiFile(original);
  const tool = dlls && dlls.interfaces && dlls.interfaces[arch];
  const toolExe = tool && typeof tool === 'object' ? tool.exe : tool;
  const toolArgs = tool && typeof tool === 'object' && Array.isArray(tool.args) ? tool.args : [];
  if (!toolExe || !fs.existsSync(toolExe)) return { generated: false, reason: `missing-${arch}-tool` };

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gse-interfaces-'));
  try {
    const localDll = path.join(workDir, isNativeLib(original) ? NATIVE_LIB : ARCH[arch].file);
    fs.copyFileSync(original, localDll);
    const run = await new Promise((resolve, reject) => {
      const child = spawn(toolExe, [...toolArgs, localDll], { cwd: workDir, windowsHide: true });
      let output = '';
      child.stdout.on('data', (d) => { output += d.toString(); });
      child.stderr.on('data', (d) => { output += d.toString(); });
      child.on('error', reject);
      child.on('close', (code) => {
        resolve({ code, output });
      });
    });
    if (run.code !== 0) {
      const output = String(run.output || '').trim();
      if (/no interfaces were found/i.test(output)) {
        log.log(`[gbe] steam_interfaces.txt skipped: no interfaces found in ${path.basename(original)} (${arch})`);
        return { generated: false, reason: 'no-interfaces', original, arch };
      }
      throw new Error(`generate_interfaces exited with code ${run.code}${output ? `: ${output}` : ''}`);
    }
    const generated = path.join(workDir, 'steam_interfaces.txt');
    if (!fs.existsSync(generated) || fs.statSync(generated).size === 0) {
      log.log(`[gbe] steam_interfaces.txt skipped: generator produced no output for ${path.basename(original)} (${arch})`);
      return { generated: false, reason: 'no-output', original, arch };
    }
    // A dll whose version strings are encrypted (RELOADED's wrapped one on D4) yields only a macro
    // name; GBE then runs its own newer versions and the game closes at launch.
    if (!INTERFACE_VERSION_LINE.test(fs.readFileSync(generated, 'latin1'))) {
      log.log(`[gbe] steam_interfaces.txt skipped: no interface version found in ${path.basename(original)} (${arch})`);
      return { generated: false, reason: 'no-interfaces', original, arch };
    }
    fs.mkdirSync(steamSettings, { recursive: true });
    const dest = path.join(steamSettings, 'steam_interfaces.txt');
    fs.copyFileSync(generated, dest);
    log.log(`[gbe] generated ${dest} from original ${path.basename(original)} (${arch}, ${dlls.tag || 'cached'})`);
    return { generated: true, file: dest, original, arch };
  } finally {
    try { fs.rmSync(workDir, { recursive: true, force: true }); } catch {}
  }
}

// generateInterfaces into a throwaway steam_settings, to learn whether it can work before anything
// in the game folder changes. Same result shape; the file it made is removed with the folder.
async function tryGenerateInterfaces({ dllPath, dlls, candidates = [], appid = '', log = noopLog } = {}) {
  const trialDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gse-interfaces-trial-'));
  try {
    return await generateInterfaces({ dllPath, steamSettings: path.join(trialDir, 'steam_settings'), dlls, candidates, appid, log });
  } finally {
    try { fs.rmSync(trialDir, { recursive: true, force: true }); } catch {}
  }
}

function matchesCachedDll(file, cacheDir, archKey) {
  if (!file || !cacheDir || !archKey || !ARCH[archKey] || !fs.existsSync(file)) return false;
  // The imported dll counts as ours too: without it a game repaired with a custom build reads as
  // untouched and gets repaired again on every scan.
  const tag = readText(path.join(cacheDir, 'latest.txt'));
  if (isNativeLib(file)) return !!tag && sameFileBytes(file, nativeCachePath(cacheDir, tag, archKey));
  const candidates = [path.join(cacheDir, CUSTOM_DIR, ARCH[archKey].file)];
  if (tag) candidates.push(path.join(cacheDir, tag, ARCH[archKey].file));
  return candidates.some((cached) => fs.existsSync(cached) && sameFileBytes(file, cached));
}

/*
  Is the supported build installed in every folder the fix targets? Answering on the first folder
  that matched was wrong for a packaged Unreal build: the game root's copy is replaced while the one
  the engine actually loads, under Engine/Binaries/ThirdParty/Steamworks, stays Valve's own, and the
  game then reads as already fixed. `targets` are the dlls of `arch` that exist in `dllDirs`;
  `stale` is the first that is not AW's cached build (an original, or an older/foreign emulator).
*/
function runtimeDllState({ dllDirs = [], arch = 'x64', cacheDir = null } = {}) {
  const file = ARCH[arch] && ARCH[arch].file;
  if (!file) return { file: '', targets: [], stale: null, ready: false };
  const targets = (dllDirs || [])
    .filter(Boolean)
    .map((dir) => path.join(dir, file))
    .filter((candidate) => fs.existsSync(candidate));
  const stale = targets.find((candidate) => !matchesCachedDll(candidate, cacheDir, arch)) || null;
  return { file, targets, stale, ready: targets.length > 0 && !stale };
}

/*
  What is actually sitting in each folder the emulator can be loaded from. The health report used to
  carry a count and a list of folders, which cannot answer the only question that matters when a
  fixed game still records nothing: is the dll in that folder the supported GBE build AW Next
  installed, or the one the release shipped? Everything here is a disk fact - no download, no hash
  of anything but the cached build already on this machine - so it is cheap enough for a per-game
  report, and it is what a bug report has to carry for the answer to be readable from the outside.
*/
function describeRuntimeDlls({ dllDirs = [], cacheDir = null } = {}) {
  const out = [];
  const seen = new Set();
  for (const dir of dllDirs || []) {
    if (!dir) continue;
    const dirKey = path.resolve(dir).toLowerCase();
    if (seen.has(dirKey)) continue;
    seen.add(dirKey);
    const runtimes = Object.keys(ARCH).map((archKey) => ({ name: ARCH[archKey].file, archKey }));
    if (process.platform !== 'win32') runtimes.push({ name: NATIVE_LIB, archKey: null });
    for (const { name, archKey: knownArch } of runtimes) {
      const file = path.join(dir, name);
      if (!fs.existsSync(file)) continue;
      const archKey = knownArch || elfArch(file);
      let size = 0;
      let modified = 0;
      try {
        const stats = fs.statSync(file);
        size = stats.size;
        modified = Math.round(stats.mtimeMs);
      } catch {
        /* the file vanished between the check and the stat - report what is known */
      }
      const backup = `${file}.bak`;
      const hasBackup = fs.existsSync(backup);
      const preserved = preservedOriginalsFor(file).find((candidate) => fs.existsSync(candidate) && isValveOriginal(candidate)) || '';
      out.push({
        dir,
        file: name,
        arch: archKey,
        size,
        modified,
        // Is this file an emulator at all, and is it OUR emulator? A release's own build answers
        // yes then no, which is the difference between "the fix landed" and "the fix went elsewhere".
        emulator: emulatorDll(file),
        awBuild: matchesCachedDll(file, cacheDir, archKey),
        backup: hasBackup,
        // A backup that is itself an emulator is the release's dll, not Valve's: steam_interfaces.txt
        // can never be generated from it (see interfaceSourceFor). Beside a scene release's preserved
        // original, the backup is the crack's runtime unless it is that very file.
        backupOriginal: hasBackup ? isValveOriginal(backup) && (!preserved || sameFileBytes(backup, preserved)) : false,
        preservedOriginal: preserved ? path.basename(preserved) : '',
        settings: fs.existsSync(path.join(dir, 'steam_settings')),
        interfaces: usableInterfacesFile(path.join(dir, 'steam_settings')),
      });
    }
  }
  return out;
}

const AUXILIARY_DLL_DIRS = new Set([
  '__overlay',
  'overlay',
  '__installer',
  '_commonredist',
  'commonredist',
  'redist',
  'directx',
  'dotnet',
  'vc',
  'vcredist',
  'prerequisites',
  'prereq',
  'support',
  'tools',
]);

function sameDir(a, b) {
  if (!a || !b) return false;
  try {
    return path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
  } catch {
    return false;
  }
}

function isAuxiliaryDllDir(dir, gameDir) {
  if (!dir) return false;
  let relative;
  try {
    relative = gameDir ? path.relative(gameDir, dir) : dir;
  } catch {
    relative = dir;
  }
  const parts = String(relative || dir)
    .split(/[\\/]+/)
    .map((p) => p.toLowerCase())
    .filter(Boolean);
  return parts.some((p) => AUXILIARY_DLL_DIRS.has(p));
}

function runtimeDllDirs({ gameDir, dllPaths = [], exePath = null, steamSettings = null, fallbackDir = null } = {}) {
  const exeDir = exePath ? path.dirname(exePath) : null;
  const settingsDir = steamSettings && path.basename(steamSettings).toLowerCase() === 'steam_settings' ? path.dirname(steamSettings) : null;
  /*
    A packaged Unreal build loads steam_api by explicit path from Engine/Binaries/ThirdParty/
    Steamworks, so those folders lead the list and are never treated as auxiliary - they are the
    only ones that decide, whatever sits beside the executable. Listed even when no dll has been
    detected in them, so an install reaches them on the first pass. Unity Plugins folders with a
    steam_api dll lead the same way.
  */
  const engineDirs = crackLoaderDetect.engineDllDirs(gameDir || exeDir || fallbackDir);
  const preferred = [...engineDirs, exeDir, settingsDir].filter(Boolean);
  const out = [];
  const add = (dir) => {
    if (!dir) return;
    const key = path.resolve(dir).toLowerCase();
    if (!out.some((d) => path.resolve(d).toLowerCase() === key)) out.push(dir);
  };
  for (const dir of engineDirs) add(dir);
  // Dlls dropped in a Unity game's <Game>_Data itself are never loaded: Plugins is.
  for (const stray of unityLayout.strayDllDirs(gameDir)) add(stray.target);

  for (const dllPath of dllPaths || []) {
    if (!dllPath || !(/^steam_api(64)?\.dll$/i.test(path.basename(dllPath)) || path.basename(dllPath) === NATIVE_LIB)) continue;
    const dir = path.dirname(dllPath);
    if (unityLayout.isDataDir(dir)) continue;
    const preferredDir = preferred.some((p) => sameDir(p, dir));
    if (!preferredDir && isAuxiliaryDllDir(dir, gameDir)) continue;
    add(dir);
  }

  if (out.length === 0) {
    add(exeDir);
    add(settingsDir);
    add(fallbackDir || gameDir);
  }
  return out;
}

// Ensure the DLLs a repair installs are available locally ({ tag, dir, x64, x86, interfaces }), with
// any imported dll taking the place of the released one for its architecture.
async function ensureEmulatorDlls({ cacheDir, force = false, log = noopLog } = {}) {
  if (!cacheDir) throw new Error('ensureEmulatorDlls: cacheDir is required');
  fs.mkdirSync(cacheDir, { recursive: true });

  const custom = customDlls(cacheDir);
  let release = null;
  try {
    release = await ensureReleaseDlls({ cacheDir, force, log });
  } catch (e) {
    // An import is already a complete answer for the arch it covers, so a release the network or an
    // antivirus made unreachable only ends the repair when there is nothing imported to install.
    if (custom.names.length === 0) throw e;
    log.log(`[gbe] release build unavailable (${e.message || e}); installing the imported dll(s) only`);
  }
  return mergeCustomDlls(release, custom);
}

// The released build, cached under cacheDir/<tag>/; re-checks GitHub at most once a day unless force is set.
async function ensureReleaseDlls({ cacheDir, force = false, log = noopLog } = {}) {
  const cachedTag = readText(path.join(cacheDir, 'latest.txt'));
  const lastCheck = parseInt(readText(path.join(cacheDir, '.last-check')), 10) || 0;
  const fresh = youngerThan(Date.now() - lastCheck, RECHECK_TTL_MS);
  const cached = cachedDlls(cacheDir, cachedTag);

  if (cached && cached.interfaces && fresh && !force) return cached;

  let release;
  try {
    release = await request.getJson(RELEASE_API, { headers: { 'User-Agent': USER_AGENT }, timeout: 30000 });
  } catch (e) {
    if (cached) {
      log.log(`[gbe] GitHub unreachable (${e.message || e}); using cached build ${cachedTag}`);
      return cached;
    }
    throw new Error(`Could not reach GitHub to fetch GBE Fork: ${e.message || e}`, { cause: e });
  }

  const tag = release && release.tag_name ? release.tag_name : null;
  if (!tag) {
    if (cached) return cached;
    throw new Error('GitHub returned no release tag for GBE Fork');
  }

  // Already have this exact build cached - just refresh the throttle marker.
  const haveThis = cachedDlls(cacheDir, tag);
  if (haveThis && haveThis.interfaces) {
    try {
      fs.writeFileSync(path.join(cacheDir, 'latest.txt'), tag);
      fs.writeFileSync(path.join(cacheDir, '.last-check'), String(Date.now()));
    } catch {
      /* marker is an optimization only */
    }
    return haveThis;
  }

  // GBE Fork ships .7z assets (debug/release, vs22, migrate_gse variants); prefer the plain Windows
  // release build, loosening the match in case asset names drift between releases.
  const assets = (release && Array.isArray(release.assets) ? release.assets : []).filter(
    (a) => a && typeof a.browser_download_url === 'string' && typeof a.name === 'string' && a.name.toLowerCase().endsWith('.7z')
  );
  const asset =
    assets.find((a) => a.name.toLowerCase() === 'emu-win-release.7z') ||
    assets.find((a) => {
      const n = a.name.toLowerCase();
      return n.includes('win') && n.includes('release') && !n.includes('debug') && !n.includes('vs22') && !n.includes('migrate');
    }) ||
    assets.find((a) => a.name.toLowerCase().includes('win') && !a.name.toLowerCase().includes('debug'));
  if (!asset) {
    if (cached) {
      log.log(`[gbe] no suitable asset in ${tag}; using cached build ${cachedTag}`);
      return cached;
    }
    throw new Error(`No suitable .7z asset in the latest GBE Fork release. Check ${RELEASES_PAGE}`);
  }

  // Off Windows the native libraries and the interface generators come from the Linux build.
  let linuxUrl = null;
  if (process.platform !== 'win32') {
    const linux = (release.assets || []).find((a) => a && a.name === NATIVE_ASSET && typeof a.browser_download_url === 'string');
    if (!linux) {
      if (cached) return cached;
      throw new Error(`No ${NATIVE_ASSET} in the latest GBE Fork release. Check ${RELEASES_PAGE}`);
    }
    linuxUrl = linux.browser_download_url;
  }

  log.log(`[gbe] downloading GBE Fork ${tag} (${asset.name}${linuxUrl ? ` + ${NATIVE_ASSET}` : ''})`);
  return downloadAndCache(cacheDir, tag, asset.browser_download_url, log, linuxUrl);
}

// Background update of the official build: only when one is already cached, no imported dll is in
// use and the user left the check on. Goes through ensureReleaseDlls, so the 24 h gate, the timeout,
// the download and its checks are the fix-time ones; offline or any failure leaves the cache as it is.
async function refreshOfficialBuild({ cacheDir, enabled = true, log = noopLog } = {}) {
  const idle = { checked: false, updated: false };
  if (!cacheDir || !enabled || customDlls(cacheDir).names.length > 0) return idle;
  const before = readText(path.join(cacheDir, 'latest.txt'));
  if (!cachedDlls(cacheDir, before)) return idle;
  try {
    const release = await ensureReleaseDlls({ cacheDir, force: false, log });
    const tag = (release && release.tag) || before;
    return { checked: true, updated: tag !== before, tag };
  } catch (e) {
    log.log(`[gbe] background update check skipped (${e.message || e})`);
    return idle;
  }
}

/*
  The native library a dir needs, if any: the one already there is replaced by the build of its own
  architecture, and `seedArch` puts one into a dir that has no Steam API runtime at all.
*/
function nativeTarget(dir, dlls, seedArch) {
  const file = path.join(dir, NATIVE_LIB);
  const arch = fs.existsSync(file) ? elfArch(file) : seedArch;
  const source = arch && dlls.native && dlls.native[arch];
  return source ? { name: NATIVE_LIB, buf: fs.readFileSync(source) } : null;
}

function holdsValveDll(dir) {
  return crackLoaderDetect.STEAM_API_DLLS.some((name) => fs.existsSync(path.join(dir, name)) && !emulatorDll(path.join(dir, name)));
}

const UNITY_PLUGIN_DIR = /^(?:plugins|x86|x86_64)$/i;
const UNITY_DATA_DIR = /_data$/i;

/*
  Where else the same game can run GBE while `dir` keeps Valve's dll (#167): a Unity build's exe
  folder above <Game>_Data/Plugins, or an Unreal build's root and <Project>/Binaries/Win64 above
  the engine's Steamworks folder. Structural only, so the climb never leaves the game.
*/
function runtimeDirsOfSameGame(dir) {
  if (unrealLayout.isSteamworksDllDir(dir)) {
    const root = path.resolve(dir, '..', '..', '..', '..', '..', '..');
    let projects = [];
    try {
      projects = fs.readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory());
    } catch {
      /* unreadable root: only the root itself is checked */
    }
    return [root, ...projects.map((entry) => path.join(root, entry.name, 'Binaries', 'Win64'))];
  }
  let current = path.resolve(dir);
  while (UNITY_PLUGIN_DIR.test(path.basename(current))) current = path.dirname(current);
  return UNITY_DATA_DIR.test(path.basename(current)) && current !== path.resolve(dir) ? [path.dirname(current)] : [];
}

// The GBE a game already runs from another file beside a Valve dll it keeps on purpose (Denuvo
// checks it), or from another folder of the same game, or null. Replacing any of that game's
// Valve dlls stopped Phantom Blade Zero (#153).
function sideLoadedRuntime(dirs) {
  for (const dir of dirs) {
    if (!holdsValveDll(dir)) continue;
    for (const candidate of [dir, ...runtimeDirsOfSameGame(dir)]) {
      const runtime = crackLoaderDetect.proxyLoadedRuntime(candidate);
      if (runtime) return runtime;
    }
  }
  return null;
}

// Install the cached GBE DLLs into one or more dirs, backing up replaced originals as <name>.bak once.
// writeIfMissing drops an arch into DLL-less dirs; ensureArch seeds an arch even when only the other one is present.
// nativeArch does the same for a native Linux game's libsteam_api.so, which is replaced wherever it is found.
// `only` (paths) limits the swap to those files: a switch replaces what the release ships, nothing more.
function installDlls({ dllDirs, dlls, writeIfMissing = null, ensureArch = null, nativeArch = null, only = null, log = noopLog } = {}) {
  if (!dlls || (!dlls.x64 && !dlls.x86)) throw new Error('installDlls: no cached GBE Fork DLLs available');
  const dirs = (Array.isArray(dllDirs) ? dllDirs : [dllDirs]).filter(Boolean);
  if (dirs.length === 0) throw new Error('installDlls: no target directories');

  const buffers = {
    x64: dlls.x64 ? fs.readFileSync(dlls.x64) : null,
    x86: dlls.x86 ? fs.readFileSync(dlls.x86) : null,
  };
  const summary = { installed: 0, backedUp: 0, tag: dlls.tag || null, perDir: [] };
  // Every fix ends here, so this is where the Valve dlls such a release keeps are protected.
  const sideLoaded = sideLoadedRuntime(dirs);

  for (const dir of dirs) {
    const entry = { dir, wrote: [], backedUp: [] };
    if (sideLoaded && holdsValveDll(dir)) {
      log.log(`[gbe] ${dir}: steam_api left as it is, the game already runs GBE through ${path.basename(sideLoaded.runtime)}`);
      summary.perDir.push({ ...entry, sideLoaded: sideLoaded.runtime });
      continue;
    }
    const keptBy = crackLoaderDetect.steamApiKeptBy(dir);
    if (keptBy) {
      log.log(`[gbe] ${dir}: steam_api left as it is, ${keptBy} needs the one it ships`);
      summary.perDir.push({ ...entry, keptBy });
      continue;
    }
    fs.mkdirSync(dir, { recursive: true });

    const present = Object.keys(ARCH).filter((key) => fs.existsSync(path.join(dir, ARCH[key].file)));
    // Unreal's Steamworks folders are per-architecture (Win64/Win32). Seeding the other arch there
    // writes a dll the engine never loads, so only an arch already on disk is replaced.
    const engineArch = unrealLayout.archOfSteamworksDir(dir);
    const seedable = (key) => !!key && (!engineArch || engineArch === key);
    // A native game's folder never gets a Windows dll seeded beside its libsteam_api.so.
    const hasNative = process.platform !== 'win32' && fs.existsSync(path.join(dir, NATIVE_LIB));
    const targets = present.length > 0 || hasNative ? [...present] : seedable(writeIfMissing) ? [writeIfMissing] : [];
    if (!hasNative && seedable(ensureArch) && !targets.includes(ensureArch)) targets.push(ensureArch);

    // An arch that wasn't in the release has no buffer and is skipped.
    const allFiles = targets.filter((key) => buffers[key]).map((key) => ({ name: ARCH[key].file, buf: buffers[key] }));
    const native = nativeTarget(dir, dlls, present.length === 0 ? nativeArch : null);
    if (native) allFiles.push(native);
    const kept = only ? new Set(only.map((file) => path.resolve(file).toLowerCase())) : null;
    const files = kept ? allFiles.filter(({ name }) => kept.has(path.resolve(dir, name).toLowerCase()) && fs.existsSync(path.join(dir, name))) : allFiles;

    for (const { name, buf } of files) {
      const dest = path.join(dir, name);
      if (fs.existsSync(dest)) {
        const bak = `${dest}.bak`;
        // A game update put a newer dll of Valve's back: the one kept before belongs to the older game.
        const updated = fs.existsSync(bak) && !sameFileBytes(dest, bak) && pe.isValveSignedImage(dest) && pe.isValveSignedImage(bak);
        if (updated) clearReadOnly(bak);
        if (updated || !fs.existsSync(bak)) {
          // A copy that fails stops the install here: the original has no other copy.
          fs.copyFileSync(dest, bak);
          entry.backedUp.push(name);
          summary.backedUp++;
        }
      }
      // A repack often ships steam_api64.dll read-only, and an open truncate is refused on it.
      clearReadOnly(dest);
      fs.writeFileSync(dest, buf);
      entry.wrote.push(name);
      summary.installed++;
    }
    summary.perDir.push(entry);
  }
  return summary;
}

module.exports = {
  ensureEmulatorDlls,
  refreshOfficialBuild,
  installDlls,
  generateInterfaces,
  tryGenerateInterfaces,
  ensureTitleSetup,
  matchesCachedDll,
  runtimeDllDirs,
  runtimeDllState,
  describeRuntimeDlls,
  interfaceSourceFor,
  preservedOriginalsFor,
  archOfSteamApiFile,
  customDlls,
  importCustomDlls,
  clearCustomDlls,
  describeCache,
  ARCH,
  INTERFACE_TOOLS,
  NATIVE_LIB,
  CUSTOM_DIR,
};
