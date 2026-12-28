'use strict';

/*
  GOG UniverseLAN (grasmanek94/UniverseLAN) emulator fix: a GOG Galaxy SDK-compatible LAN shim for a
  GOG-published game whose achievements/multiplayer need a Galaxy client the install does not have.
  Release download/cache lives in gogUniverseLanInstaller.js, mirroring the gbeInstaller.js /
  uplayR2Installer.js split already used for the other emulator fixes.
*/

const fs = require('fs');
const path = require('path');
const emuIni = require('../util/emuIni.js');
const winHosts = require('../util/winHosts.js');
const { replaceFileSync, writeFileAtomicSync, readStoreSync, unlinkForce, clearReadOnly } = require('../util/replaceFile.js');
const { editTextBuffer } = require('../util/achievementRelockText.js');
const { isTruthyFlag } = require('./emuSave.js');

const noopLog = { log() {}, error() {} };

const SERVER_NAMES = Object.freeze({ x86: 'UniverseLANServer.exe', x64: 'UniverseLANServer64.exe' });
// As a UniverseLAN build spells them; a game may not (galaxy64.dll), which matters on Linux.
const BUILD_DLL_NAMES = Object.freeze({ x86: 'Galaxy.dll', x64: 'Galaxy64.dll' });
const DATA_FOLDER_NAMES = Object.freeze(['UniverseLANData', 'UniverseLANServerData']);
const BACKUP_DIR_NAME = '.aw-universelan-backups';
const BACKUP_MANIFEST = 'gog-universelan-backup.json';

// ---------------------------------------------------------------------------
// Detection
// ---------------------------------------------------------------------------

function pathInside(root, target) {
  const relative = path.relative(path.resolve(root), path.resolve(target));
  return relative && !relative.startsWith('..') && !path.isAbsolute(relative) ? relative : '';
}

// Every file under gameDir whose lower-case name is one of `names`, AW's own backups left out.
function findFiles(gameDir, names, maxFiles = 4096) {
  const found = [];
  const backupRoot = path.resolve(gameDir, BACKUP_DIR_NAME);
  const visit = (dir, depth) => {
    if (depth > 8 || found.length >= maxFiles) return;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (found.length >= maxFiles) break;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (path.resolve(full).toLowerCase() === backupRoot.toLowerCase()) continue;
        visit(full, depth + 1);
      } else if (entry.isFile()) {
        if (names.includes(entry.name.toLowerCase())) found.push(full);
      }
    }
  };
  visit(gameDir, 0);
  return found;
}

// Galaxy.dll / Galaxy64.dll anywhere under gameDir. REDGalaxy(64).dll is CD Projekt's own GOG
// Galaxy launcher shim, not the SDK client library, and is never matched or touched.
function findGalaxyDlls(gameDir, { maxFiles } = {}) {
  return findFiles(gameDir, ['galaxy.dll', 'galaxy64.dll'], maxFiles).map((file) => ({ file, arch: path.basename(file).toLowerCase() === 'galaxy.dll' ? 'x86' : 'x64' }));
}

// Cheap yes/no for the context menu, which is built on the renderer thread on every right-click: stops
// at the first dll, caps the walk, and remembers the answer per folder for a while.
const GALAXY_PROBE_TTL_MS = 10 * 60 * 1000;
const GALAXY_PROBE_MAX_ENTRIES = 20000;
const galaxyProbeCache = new Map();
function hasGalaxyDll(gameDir, now = Date.now()) {
  const key = winHosts.pathKey(gameDir);
  const hit = galaxyProbeCache.get(key);
  if (hit && now - hit.at < GALAXY_PROBE_TTL_MS) return hit.value;
  const backupRoot = path.resolve(gameDir, BACKUP_DIR_NAME).toLowerCase();
  let seen = 0;
  const visit = (dir, depth) => {
    if (depth > 8 || seen > GALAXY_PROBE_MAX_ENTRIES) return false;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return false;
    }
    seen += entries.length;
    if (entries.some((entry) => entry.isFile() && /^galaxy(64)?\.dll$/i.test(entry.name))) return true;
    return entries.some((entry) => {
      if (!entry.isDirectory()) return false;
      const full = path.join(dir, entry.name);
      return path.resolve(full).toLowerCase() !== backupRoot && visit(full, depth + 1);
    });
  };
  const value = visit(gameDir, 0);
  galaxyProbeCache.set(key, { at: now, value });
  return value;
}

const INFO_FILE = /^goggame-(\d+)\.info$/i;
const MAX_INFO_BYTES = 1024 * 1024;

// rootGameId, else gameId, of one goggame-<id>.info: a DLC's file names its base game there.
function infoGameId(file) {
  try {
    if (fs.statSync(file).size > MAX_INFO_BYTES) return null;
    const info = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const key of ['rootGameId', 'gameId']) {
      const id = String(info?.[key] ?? '').trim();
      if (/^\d+$/.test(id)) return id;
    }
  } catch {
    /* not JSON: the next file, or the file name, answers */
  }
  return null;
}

/*
  The GOG App ID of an install, from its goggame-<id>.info markers (their presence is what proves a
  GOG-published install). UniverseLAN's own rule, since its data folder is named after it: the first
  file in name order that holds an id, its rootGameId first (MachineInfo.cxx). Cyberpunk 2077 lists
  Phantom Liberty's file before its own.
*/
function infoFileNames(gameDir) {
  try {
    return fs
      .readdirSync(gameDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && INFO_FILE.test(entry.name))
      .map((entry) => entry.name)
      .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  } catch {
    return [];
  }
}

function findGogAppId(gameDir) {
  const names = infoFileNames(gameDir);
  for (const name of names) {
    const id = infoGameId(path.join(gameDir, name));
    if (id) return id;
  }
  return names.length > 0 ? names[0].match(INFO_FILE)[1] : null;
}

const markerFile = (gameDir, gogAppId) => path.join(gameDir, `goggame-${gogAppId}.info`);

const GOG_ROOT_MAX_CLIMB = 3;

// The folder holding the goggame-<id>.info marker, starting at `dir` and climbing at most three
// parents: a game added by hand points at its exe folder (Cyberpunk 2077: bin/x64), not the root.
function findGogInstallRoot(dir) {
  if (!dir) return null;
  let current = path.resolve(dir);
  for (let climb = 0; climb <= GOG_ROOT_MAX_CLIMB; climb++) {
    if (findGogAppId(current)) return current;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

const STEAM_API_DLL = /^steam_api(64)?\.dll$/i;
const GALAXY_DLL = /^galaxy(64)?\.dll$/i;

/*
  Whether a copy with no GOG marker is, or may be, a Steam edition: those can ship a Galaxy dll too.
  A program or dll beside the exe or the Galaxy dll that loads steam_api says so. A steam_api merely
  present (Unity loads it by name) says so as well, unless Galaxy is what the game's own files load.
*/
function mayRunOnSteam(gameDir, exe, galaxyDlls) {
  const dirs = new Set([exe, ...galaxyDlls.map((dll) => dll.file)].filter(Boolean).map((file) => path.dirname(path.resolve(file))));
  const { readImportNames } = require('../util/pe.js');
  let loadsGalaxy = false;
  for (const dir of dirs) {
    let names = [];
    try {
      names = fs.readdirSync(dir);
    } catch {
      return true;
    }
    for (const name of names.filter((entry) => /\.(exe|dll)$/i.test(entry))) {
      const imports = readImportNames(path.join(dir, name));
      if (imports.some((entry) => STEAM_API_DLL.test(entry))) return true;
      if (imports.some((entry) => GALAXY_DLL.test(entry))) loadsGalaxy = true;
    }
  }
  return !loadsGalaxy && findFiles(gameDir, ['steam_api.dll', 'steam_api64.dll'], 1).length > 0;
}

/*
  The install the fix applies to, or null: { root, gogAppId }. GOG's marker is proof enough. A repack
  may have dropped it: then a known Steam game with a Galaxy dll counts, unless it may run on Steam,
  and `gogAppId` stays '' until the fix is applied, since only GOG's database has it.
*/
function findFixTarget({ gameDir, exe = '', steamAppid = '' }) {
  const marked = findGogInstallRoot(gameDir);
  if (marked) return hasGalaxyDll(marked) ? { root: marked, gogAppId: findGogAppId(marked) } : null;
  if (!gameDir || !/^\d+$/.test(String(steamAppid || '')) || !hasGalaxyDll(gameDir)) return null;
  const dlls = findGalaxyDlls(gameDir);
  // A release folder wrapping the install: the marker UniverseLAN reads is then below gameDir.
  const nested = dlls.map((dll) => findGogInstallRoot(path.dirname(dll.file))).find(Boolean);
  if (nested) return { root: nested, gogAppId: findGogAppId(nested) };
  return mayRunOnSteam(gameDir, exe, dlls) ? null : { root: path.resolve(gameDir), gogAppId: '' };
}

/*
  What Game Health needs about a GOG copy: null unless findFixTarget() accepts the folder and its
  Galaxy dll is still GOG's own. UniverseLAN's server, or Nemirtingas' settings file, beside that dll
  means another Galaxy emulator already answers the game.
*/
function plainGogCopy(dir, { exe = '', steamAppid = '' } = {}) {
  const target = findFixTarget({ gameDir: dir, exe, steamAppid });
  if (!target) return null;
  const { root } = target;
  const answered = findGalaxyDlls(root).some((dll) => {
    try {
      return fs.readdirSync(path.dirname(dll.file)).some((name) => /^(universelanserver(64)?\.exe|nemirtingasgalaxyemu.*)$/i.test(name));
    } catch {
      return false;
    }
  });
  return answered ? null : target;
}

// Whether the fix is on the disk now: undoing it removes the server but not the record of the install.
function isInPlace(gameDir) {
  return findGalaxyDlls(gameDir).some((dll) => fs.existsSync(path.join(path.dirname(dll.file), SERVER_NAMES[dll.arch])));
}

const RECORDED_INSTALLS_TTL_MS = 60 * 1000;
let recordedInstalls = { at: 0, dirs: [] };

// The folders GOG's installers wrote in the registry, asked once per scan rather than per game.
function recordedGogDirs(now = Date.now()) {
  if (now - recordedInstalls.at >= RECORDED_INSTALLS_TTL_MS) recordedInstalls = { at: now, dirs: require('./launcherLibraries.js').gogInstallLocations() };
  return recordedInstalls.dirs;
}

// Whether the copy in `dir` came from GOG: its marker, else the registry when a repack dropped it.
function isGogCopy(dir, recorded = null) {
  if (!dir) return false;
  return Boolean(findGogInstallRoot(dir)) || require('./portFinder.js').isUnder(dir, recorded || recordedGogDirs());
}

// ---------------------------------------------------------------------------
// SDK-version matching
// ---------------------------------------------------------------------------

function versionParts(value) {
  const found = String(value || '').match(/\d+/g);
  if (!found) return null;
  const parts = found.map(Number);
  while (parts.length < 4) parts.push(0);
  return parts;
}

// The numbers that name a Galaxy SDK: UniverseLAN's table and hashes use three, and a dll's fourth
// FileVersion number is GOG's build of that SDK (Cyberpunk 2077's GOG Galaxy64.dll: 1.152.2.1).
const SDK_VERSION_PARTS = 3;

// Tolerant of "1.152.6.0" as well as "1, 152, 6, 0" (how UniverseLAN's own dlls report FileVersion).
function versionsMatch(a, b) {
  if (!a || !b) return false;
  if (String(a).trim() === String(b).trim()) return true;
  const pa = versionParts(a);
  const pb = versionParts(b);
  if (!pa || !pb) return false;
  for (let i = 0; i < SDK_VERSION_PARTS; i++) {
    if (pa[i] !== pb[i]) return false;
  }
  return true;
}

// Which UniverseLAN release covers a given Galaxy SDK version, per the cached compatibility table.
function releaseForSdkVersion(table, sdkVersion) {
  for (const row of Array.isArray(table) ? table : []) {
    if (!row || !row.release || row.release === '-') continue;
    for (const raw of row.sdkVersions || []) {
      const clean = String(raw || '').replace(/\?+$/, '').trim();
      if (versionsMatch(clean, sdkVersion)) return row.release;
    }
  }
  return null;
}

// "UniverseLAN-1.152.6-Build-626-x64_x86" -> "1.152.6"
function buildVersionFromFolderName(name) {
  const m = String(name || '').match(/^UniverseLAN-([\d.]+)-Build-/);
  return m ? m[1] : null;
}

/*
  Pick the UniverseLAN build to deploy for one detected Galaxy dll: the compat table's release for
  this exact SDK version, else a cached build folder whose own name carries that SDK version. Those
  two cover the documented and the undocumented-but-labeled builds. Returns null when nothing
  matches - the caller must then leave the original dll untouched.
*/
function matchBuild({ builds, compatTable, sdkVersion }) {
  const candidates = (Array.isArray(builds) ? builds : []).filter((build) => build && build.dir);
  if (candidates.length === 0) return null;

  const release = releaseForSdkVersion(compatTable, sdkVersion);
  if (release) {
    const byTable = candidates.find((build) => versionsMatch(buildVersionFromFolderName(build.name), release));
    if (byTable) return { build: byTable, tier: 'compat-table', release };
  }

  const byFolder = candidates.find((build) => versionsMatch(buildVersionFromFolderName(build.name), sdkVersion));
  if (byFolder) return { build: byFolder, tier: 'folder-name' };

  return null;
}

// ---------------------------------------------------------------------------
// Compatibility table parsing (the UniverseLAN README's markdown table)
// ---------------------------------------------------------------------------

// Parses the "| UniverseLAN Release | ... |" markdown table into [{ release, sdkVersions: [...] }].
function parseCompatTable(readmeText) {
  const lines = String(readmeText || '').split(/\r?\n/);
  const rows = [];
  let inTable = false;
  for (const line of lines) {
    if (!inTable) {
      if (/^\s*\|\s*UniverseLAN Release\s*\|/.test(line)) inTable = true;
      continue;
    }
    if (/^\s*\|\s*:?-{2,}:?\s*\|/.test(line)) continue; // header separator row, not a "-" (no release yet) data cell
    if (!/^\s*\|/.test(line)) break;
    const cells = line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|');
    if (cells.length < 2) continue;
    const release = cells[0].trim();
    const sdkVersions = String(cells[1] || '')
      .split(/<br\s*\/?>/i)
      .map((s) => s.trim())
      .filter(Boolean);
    rows.push({ release, sdkVersions });
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Backup / restore (own manifest, same shape as uplayR2's .aw-backups)
// ---------------------------------------------------------------------------

function backupTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function uniqueBackupDir(root) {
  let candidate = path.join(root, backupTimestamp());
  let suffix = 2;
  while (fs.existsSync(candidate)) candidate = path.join(root, `${backupTimestamp()}-${suffix++}`);
  return candidate;
}

// Snapshots every file a repair may change, including files that do not exist yet - recording
// absence is what makes a first-time install reversible.
function createSetupBackup({ gameDir, files }) {
  const root = path.resolve(gameDir);
  const uniqueFiles = [];
  for (const file of files || []) {
    const relative = pathInside(root, file);
    if (!relative) throw new Error(`backup: path is outside the game folder: ${file}`);
    if (!uniqueFiles.some((entry) => entry.relative.toLowerCase() === relative.toLowerCase())) {
      uniqueFiles.push({ file: path.resolve(file), relative });
    }
  }
  if (uniqueFiles.length === 0) return null;

  const target = uniqueBackupDir(path.join(root, BACKUP_DIR_NAME));
  fs.mkdirSync(target, { recursive: true });
  const manifest = { format: 1, type: 'gog-universelan', gameDir: root, createdAt: new Date().toISOString(), files: [] };
  for (const entry of uniqueFiles) {
    const portable = entry.relative.split(path.sep).join('/');
    const existed = fs.existsSync(entry.file) && fs.statSync(entry.file).isFile();
    manifest.files.push({ path: portable, existed });
    if (existed) {
      const destination = path.join(target, 'files', entry.relative);
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.copyFileSync(entry.file, destination);
    }
  }
  const manifestFile = path.join(target, BACKUP_MANIFEST);
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
  return { backupDir: target, manifest };
}

function restoreSetupBackup({ backupDir }) {
  const manifestFile = path.join(backupDir, BACKUP_MANIFEST);
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  if (manifest.type !== 'gog-universelan') throw new Error('restore: not a GOG UniverseLAN backup');
  const targetRoot = path.resolve(manifest.gameDir);
  const restored = [];
  const removed = [];
  for (const entry of manifest.files) {
    const relative = String(entry.path || '').split('/').join(path.sep);
    const destination = path.resolve(targetRoot, relative);
    if (!pathInside(targetRoot, destination)) throw new Error(`restore: manifest path is outside the game folder: ${entry.path}`);
    if (entry.existed) {
      const source = path.join(backupDir, 'files', relative);
      if (!fs.existsSync(source)) throw new Error(`restore: backup file is missing: ${entry.path}`);
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.copyFileSync(source, destination);
      restored.push(entry.path);
    } else if (fs.existsSync(destination)) {
      if (!unlinkForce(destination)) throw new Error(`restore: ${entry.path} could not be removed`);
      removed.push(entry.path);
    }
  }
  return { restored, removed };
}

// ---------------------------------------------------------------------------
// Install: dlls beside the original, ini under %LocalAppData%, data merge-only
// ---------------------------------------------------------------------------

// UniverseLAN.ini goes to %LocalAppData%\UniverseLAN\ - created only when missing, never overwritten
// (it holds the local player's own identity/server settings once configured).
function writeUniverseLanIniIfMissing({ buildDir, localAppData }) {
  const src = path.join(buildDir, 'UniverseLAN.ini');
  if (!fs.existsSync(src)) return { wrote: false, reason: 'template-missing' };
  const destDir = path.join(localAppData, 'UniverseLAN');
  const dest = path.join(destDir, 'UniverseLAN.ini');
  if (fs.existsSync(dest)) return { wrote: false, reason: 'already-exists', dest };
  fs.mkdirSync(destDir, { recursive: true });
  fs.copyFileSync(src, dest);
  return { wrote: true, dest };
}

// UniverseLANData / UniverseLANServerData go to %LocalAppData%\UniverseLAN\<gogAppId>\ - merge-only:
// a file already at the destination (an Achievements.ini holding real unlock progress, a save, a
// generated Config.ini) is left exactly as it is; only files missing there are copied in.
function mergeDataFolders({ buildDir, localAppData, gogAppId }) {
  const appRoot = path.join(localAppData, 'UniverseLAN', gogAppId);
  const copied = [];
  const skipped = [];
  for (const folderName of DATA_FOLDER_NAMES) {
    const src = path.join(buildDir, folderName);
    if (!fs.existsSync(src)) continue;
    const walk = (relDir) => {
      const from = path.join(src, relDir);
      let entries = [];
      try {
        entries = fs.readdirSync(from, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const rel = path.join(folderName, relDir, entry.name);
        if (entry.isDirectory()) {
          walk(path.join(relDir, entry.name));
        } else {
          const destPath = path.join(appRoot, folderName, path.relative(src, path.join(from, entry.name)));
          if (fs.existsSync(destPath)) {
            skipped.push(rel);
            continue;
          }
          fs.mkdirSync(path.dirname(destPath), { recursive: true });
          fs.copyFileSync(path.join(from, entry.name), destPath);
          copied.push(rel);
        }
      }
    };
    walk('.');
  }
  return { copied, skipped, appRoot };
}

// The DLC of this game installed in its folder: each has its own goggame-<id>.info naming the game.
function installedDlcIds(gameDir, gogAppId) {
  const base = String(gogAppId);
  return infoFileNames(gameDir)
    .map((name) => ({ name, id: name.match(INFO_FILE)[1] }))
    .filter(({ name, id }) => id !== base && infoGameId(path.join(gameDir, name)) === base)
    .map(({ id }) => id);
}

/*
  UniverseLAN answers a DLC that DLC.ini does not switch on as not owned, and writes each id a game
  asks for there as false (IniData.cxx): Cyberpunk 2077 then called every Phantom Liberty save
  damaged. The DLC installed in the folder are switched on; any other id keeps what the file says.
*/
function enableInstalledDlc({ gameDir, gogAppId, appRoot, unmarkedDlcIds = [] }) {
  const enabled = [...new Set([...installedDlcIds(gameDir, gogAppId), ...unmarkedDlcIds])];
  if (enabled.length === 0) return { enabled };
  const file = path.join(appRoot, 'UniverseLANData', 'DLC.ini');
  let text = '';
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const doc = emuIni.parseIni(text);
  const body = (emuIni.getIniSection(doc, 'DLC') || { body: [] }).body;
  emuIni.upsertIniSection(doc, 'DLC', emuIni.upsertIniKeys(body, Object.fromEntries(enabled.map((id) => [id, 'true']))));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, emuIni.stringifyIni(doc));
  return { enabled };
}

const CONSOLE_NOTE = '; Turned off once by Achievement Watcher Next: 1 brings the console window back';

// EnableConsole = 0 under [Settings], with a note that keeps AW from ever changing that line again.
function consoleOff(text) {
  if (text.includes(CONSOLE_NOTE)) return { text, changed: false };
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => /^\s*\[settings\]\s*$/i.test(line));
  if (start < 0) return { text: ['[Settings]', CONSOLE_NOTE, 'EnableConsole = 0', '', text].join(eol), changed: true };
  const next = lines.findIndex((line, index) => index > start && /^\s*\[/.test(line));
  const at = lines.findIndex((line, index) => index > start && (next < 0 || index < next) && /^\s*EnableConsole\s*=/i.test(line));
  // SimpleIni goes by the first letters: 0, false, no and off.
  if (at >= 0 && /=\s*(0|f|n|of)/i.test(lines[at])) return { text, changed: false };
  if (at >= 0) lines.splice(at, 1, CONSOLE_NOTE, 'EnableConsole = 0');
  else lines.splice(start + 1, 0, CONSOLE_NOTE, 'EnableConsole = 0');
  return { text: lines.join(eol), changed: true };
}

/*
  UniverseLAN's client opens a console window inside the game unless its Config.ini says not to
  (GalaxyDLL.cxx). True when the file was changed.
*/
function hideConsole({ localAppData, gogAppId }) {
  const file = path.join(path.dirname(achievementsIniPath({ localAppData, gogAppId })), 'Config.ini');
  if (!fs.existsSync(file)) return false;
  const { buffer, changed } = editTextBuffer(fs.readFileSync(file), consoleOff);
  if (changed) writeFileAtomicSync(file, buffer);
  return changed;
}

// The same for every recorded install, which covers the games fixed before AW did this. Returns how many changed.
function hideConsoles({ userDataPath, localAppData = null, log = noopLog }) {
  let hidden = 0;
  for (const entry of readInstalls(userDataPath)) {
    for (const root of saveRootsOf(entry, localAppData)) {
      for (const gogAppId of gogIdsOf(entry)) {
        try {
          if (!hideConsole({ localAppData: root, gogAppId })) continue;
          hidden += 1;
          log.log(`[gog-universelan] console window turned off for ${gogAppId}`);
        } catch (err) {
          log.log(`[gog-universelan] could not turn the console window off for ${gogAppId}: ${err.message || err}`);
        }
      }
    }
  }
  return hidden;
}

function sameContent(a, b) {
  try {
    return fs.statSync(a).size === fs.statSync(b).size && fs.readFileSync(a).equals(fs.readFileSync(b));
  } catch {
    return false;
  }
}

/*
  The dll that is GOG's own: the .BAK once the fix was applied, unless a game update has put a new one
  in its place since. Every UniverseLAN dll carries that name in its bytes.
*/
function originalDll(dll) {
  const bak = `${dll.file}.BAK`;
  if (!fs.existsSync(bak)) return dll.file;
  const fixed = fs.existsSync(path.join(path.dirname(dll.file), SERVER_NAMES[dll.arch]));
  return fixed && !/universelan/i.test(fs.readFileSync(dll.file, 'latin1')) ? dll.file : bak;
}

/*
  Backs up the original dll to <name>.BAK (a pre-existing .BAK is assumed to already hold the
  real original) then copies the matched build's dll + server exe beside it. A file already identical
  is left alone: applied again, UniverseLANServer64.exe may still be running and cannot be overwritten.
*/
function installBuildFiles({ galaxyDll, buildDir }) {
  const dir = path.dirname(galaxyDll.file);
  const name = path.basename(galaxyDll.file);
  const bak = `${galaxyDll.file}.BAK`;
  if (originalDll(galaxyDll) === galaxyDll.file) {
    clearReadOnly(bak);
    fs.copyFileSync(galaxyDll.file, bak);
  }

  const dllSrc = path.join(buildDir, BUILD_DLL_NAMES[galaxyDll.arch]);
  const wrote = [];
  if (fs.existsSync(dllSrc)) {
    if (!sameContent(dllSrc, galaxyDll.file)) {
      const temp = `${galaxyDll.file}.${process.pid}.tmp`;
      fs.copyFileSync(dllSrc, temp);
      replaceFileSync(temp, galaxyDll.file);
    }
    wrote.push(name);
  }
  const serverName = SERVER_NAMES[galaxyDll.arch];
  const serverSrc = path.join(buildDir, serverName);
  const serverDest = path.join(dir, serverName);
  if (fs.existsSync(serverSrc)) {
    if (!sameContent(serverSrc, serverDest)) fs.copyFileSync(serverSrc, serverDest);
    wrote.push(serverName);
  }
  return { dir, wrote, backup: bak };
}

/*
  Full transaction for one game folder: find every Galaxy dll, match a build for each, back up what
  is about to change, install, write the ini and merge the data folders. Any failure restores the
  snapshot. Builds with no SDK-version match are reported and left untouched, never blocking the
  builds that did match.

  `release` ({ gogAppId, dlcIds, name }) stands in for a missing goggame-<id>.info. The marker is then
  written: without one UniverseLAN keeps every game's data in one shared folder (MachineInfo.cxx).
  Nothing tells which DLC such a copy holds, so all of the game's are switched on.
*/
function repairInstallation({ gameDir, builds, compatTable, localAppData, release = null, log = noopLog }) {
  if (!gameDir || !fs.existsSync(gameDir)) throw new Error(`repairInstallation: game folder not found: ${gameDir}`);
  const markedId = findGogAppId(gameDir);
  const gogAppId = markedId || (release && release.gogAppId) || '';
  const marker = markedId ? null : markerFile(gameDir, gogAppId);
  if (!gogAppId) throw new Error('repairInstallation: no goggame-<id>.info found - this does not look like a GOG-published install');
  const dlls = findGalaxyDlls(gameDir);
  if (dlls.length === 0) throw new Error('repairInstallation: no Galaxy.dll / Galaxy64.dll found under the game folder');

  const plans = [];
  const unmatched = [];
  for (const dll of dlls) {
    const sdkVersion = String((builds && builds.sdkVersionOf && builds.sdkVersionOf(originalDll(dll))) || '').trim();
    const picked = sdkVersion ? matchBuild({ builds: builds.list, compatTable, sdkVersion }) : null;
    if (!picked) {
      unmatched.push({ dll: dll.file, sdkVersion });
      continue;
    }
    plans.push({ dll, build: picked.build, tier: picked.tier });
  }
  // Nothing to install is a failure the user must see, never an "applied" fix (Cyberpunk 2077: 1.149.x).
  if (plans.length === 0) {
    const versions = [...new Set(unmatched.map((entry) => entry.sdkVersion || 'unreadable'))].join(', ');
    const error = new Error(`no UniverseLAN build supports this game's Galaxy SDK version (${versions}); the game was left as it was`);
    error.unmatched = unmatched;
    throw error;
  }

  const touched = marker ? [marker] : [];
  for (const plan of plans) {
    touched.push(plan.dll.file);
    const serverName = SERVER_NAMES[plan.dll.arch];
    touched.push(path.join(path.dirname(plan.dll.file), serverName));
  }
  const snapshot = createSetupBackup({ gameDir, files: touched });

  try {
    if (marker) fs.writeFileSync(marker, JSON.stringify({ gameId: gogAppId, rootGameId: gogAppId, name: release.name || '' }, null, 2));
    const installed = [];
    for (const plan of plans) {
      installed.push({ ...installBuildFiles({ galaxyDll: plan.dll, buildDir: plan.build.dir }), tier: plan.tier });
      log.log(`[gog-universelan] installed ${plan.build.name} for ${path.basename(plan.dll.file)} (${plan.tier})`);
    }
    const ini = writeUniverseLanIniIfMissing({ buildDir: plans[0].build.dir, localAppData });
    const data = mergeDataFolders({ buildDir: plans[0].build.dir, localAppData, gogAppId });
    hideConsole({ localAppData, gogAppId });
    const dlc = enableInstalledDlc({ gameDir, gogAppId, appRoot: data.appRoot, unmarkedDlcIds: marker ? release.dlcIds : [] });
    if (dlc.enabled.length) log.log(`[gog-universelan] DLC switched on for ${gogAppId}: ${dlc.enabled.join(', ')}`);
    return { gameDir, gogAppId, installed, ini, data, dlc, unmatched, backupDir: snapshot && snapshot.backupDir };
  } catch (error) {
    if (snapshot) {
      try {
        restoreSetupBackup({ backupDir: snapshot.backupDir });
        error.rolledBack = true;
      } catch (rollbackError) {
        error.rollbackError = rollbackError;
      }
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Read side: the save data UniverseLAN writes back into Achievements.ini
// ---------------------------------------------------------------------------

function achievementsIniPath({ localAppData, gogAppId }) {
  return path.join(localAppData, 'UniverseLAN', String(gogAppId), 'UniverseLANData', 'Achievements.ini');
}

// { [key]: { earned, earned_time } }, matching gogOfficial.getAchievements's contract. A section is
// an achievement's own [ApiName] block; Unlocked/UnlockTime are what UniverseLAN writes at runtime.
function readAchievementsIni(text) {
  const doc = emuIni.parseIni(text);
  const out = {};
  for (const section of doc.sections) {
    const values = emuIni.readIniSectionValues(doc, section.header.replace(/^\[|\]$/g, ''));
    const earnedTime = parseInt(values.unlocktime, 10) || 0;
    // UniverseLAN writes true/false (SimpleIni SetBoolValue); hand-made files may hold 1/0.
    const unlockedFlag = isTruthyFlag(values.unlocked);
    out[section.header.replace(/^\[|\]$/g, '')] = { earned: unlockedFlag || earnedTime > 0, earned_time: earnedTime };
  }
  return out;
}

function readAchievements({ localAppData, gogAppId }) {
  const file = achievementsIniPath({ localAppData, gogAppId });
  if (!fs.existsSync(file)) return null;
  try {
    return readAchievementsIni(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

const hasEarned = (save) => Object.values(readAchievements(save) || {}).some((entry) => entry.earned);

// ---------------------------------------------------------------------------
// Persisted install registry: which game folders were repaired with UniverseLAN, so scan() can find
// them again without re-walking the library - a cracked install has no launcher registry of its own
// to enumerate, unlike gogOfficial.js's Galaxy Applications folder. Mirrors uplayR2's mapping-override
// cache under cfg/.
// ---------------------------------------------------------------------------

const INSTALLS_FILE = 'gog-universelan-installs.json';

function installsFilePath(userDataPath) {
  return userDataPath ? path.join(userDataPath, 'cfg', INSTALLS_FILE) : '';
}

// `strict` is for a read followed by a write: a locked file must not be saved back without its other entries.
function readInstalls(userDataPath, { strict = false } = {}) {
  try {
    const parsed = JSON.parse(readStoreSync(installsFilePath(userDataPath), 'utf8'));
    return parsed && Array.isArray(parsed.installs) ? parsed.installs.filter((entry) => entry && entry.gameDir && entry.gogAppId) : [];
  } catch (err) {
    if (strict && !(err instanceof SyntaxError) && err.code !== 'ENOENT') throw err;
    return [];
  }
}

function writeInstallsFile(file, installs) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(temporary, JSON.stringify({ format: 1, installs }, null, 2));
  try {
    replaceFileSync(temporary, file);
  } finally {
    try {
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    } catch {
      /* ignore cleanup failure */
    }
  }
}

// Records that a repair ran for this game folder - called once the context-menu action succeeds.
function recordInstall({ userDataPath, gameDir, gogAppId }) {
  const file = installsFilePath(userDataPath);
  if (!file || !gameDir || !gogAppId) return false;
  const resolved = path.resolve(gameDir);
  try {
    const installs = readInstalls(userDataPath, { strict: true }).filter((entry) => path.resolve(entry.gameDir) !== resolved);
    installs.push({ gameDir: resolved, gogAppId: String(gogAppId), updatedAt: new Date().toISOString() });
    writeInstallsFile(file, installs);
    return true;
  } catch {
    return false;
  }
}

function removeInstall({ userDataPath, gameDir }) {
  const file = installsFilePath(userDataPath);
  if (!file || !gameDir) return false;
  const resolved = path.resolve(gameDir);
  try {
    const installs = readInstalls(userDataPath, { strict: true }).filter((entry) => path.resolve(entry.gameDir) !== resolved);
    writeInstallsFile(file, installs);
    return true;
  } catch {
    return false;
  }
}

// Best-effort human title from the install's own goggame-<id>.info (GOG's local product manifest) -
// never required, `getGameData` falls back to "GOG <id>" the same way gogOfficial.js does.
function readGogGameTitle(gameDir, gogAppId) {
  try {
    const file = markerFile(gameDir, gogAppId);
    if (!fs.existsSync(file)) return '';
    const info = JSON.parse(fs.readFileSync(file, 'utf8'));
    return String(info?.name || info?.gameName || '').trim();
  } catch {
    return '';
  }
}

// %LOCALAPPDATA% of each host an install may run in, and the GOG ids its data may be under: read again
// from the folder, since an older version may have recorded a DLC's id (Cyberpunk 2077).
const saveRootsOf = (entry, localAppData) => (localAppData ? [localAppData] : winHosts.hostsFor(entry.gameDir).map((host) => winHosts.hostPath(host, 'LOCALAPPDATA'))).filter(Boolean);
const gogIdsOf = (entry) => [...new Set([findGogAppId(entry.gameDir), entry.gogAppId].filter(Boolean))];

/*
  Library scan: every recorded install whose game folder and UniverseLAN save both still exist. Uses
  the GOG product id as appid, same namespace as gogOfficial.js, so consolidateDiscoveryList's plain
  same-appid merge already collapses the two into one tile when a real Galaxy client also has data
  for this game - no separate dedupe pass needed here. Call this AFTER gogOfficial.scan() in the
  discovery sequence so gogOfficial's record (richer: native schema + real unlock history) is always
  the one consolidateDiscoveryList keeps as the merge target, regardless of which repair state each
  scan happens to observe.
*/
// `localAppData` defaults to %LOCALAPPDATA% of the host each game runs in (its Wine prefix on Linux).
function scan({ userDataPath, localAppData = null }) {
  const out = [];
  for (const entry of readInstalls(userDataPath)) {
    if (!fs.existsSync(entry.gameDir)) continue;
    const candidates = saveRootsOf(entry, localAppData);
    let found = null;
    for (const gogAppId of gogIdsOf(entry)) {
      const dir = candidates.find((root) => fs.existsSync(achievementsIniPath({ localAppData: root, gogAppId })));
      if (dir) {
        found = { gogAppId, dir };
        break;
      }
    }
    if (!found) continue;
    const title = readGogGameTitle(entry.gameDir, found.gogAppId);
    out.push({
      appid: found.gogAppId,
      // gog.js's label for every other UniverseLAN save: a GOG game, but not a Galaxy-owned copy,
      // so no purchase badge and the local save can be reset.
      source: 'gog',
      name: title,
      data: {
        type: 'gogUniverseLan',
        title,
        gogAppId: found.gogAppId,
        ...(found.gogAppId !== entry.gogAppId ? { recordedGogAppId: entry.gogAppId } : {}),
        gameDir: entry.gameDir,
        inPlace: isInPlace(entry.gameDir),
        // Where the unlocks are, as every other source says: relock, reset and "open data folder" go by it.
        path: path.dirname(achievementsIniPath({ localAppData: found.dir, gogAppId: found.gogAppId })),
        localAppData: found.dir,
      },
    });
  }
  return out;
}

// The entry UniverseLAN's template ships in Achievements.ini, copied in by mergeDataFolders: not the game's.
const TEMPLATE_ACHIEVEMENT = /^ExampleAchievement\d+Name$/i;

// Schema for one game: achievement names/descriptions come from UniverseLAN's own Achievements.ini
// (Description only - no separate display name or icon in that format), unlock state layered on top
// so a fresh scan does not show every achievement as locked before getAchievements runs.
function getGameData(appid) {
  const data = appid.data || {};
  const iniFile = achievementsIniPath({ localAppData: data.localAppData, gogAppId: data.gogAppId });
  if (!fs.existsSync(iniFile)) throw `No UniverseLAN achievement data yet for ${appid.appid}`;
  const doc = emuIni.parseIni(fs.readFileSync(iniFile, 'utf8'));

  const sections = doc.sections.filter((section) => !TEMPLATE_ACHIEVEMENT.test(section.header.replace(/^\[|\]$/g, '')));
  const list = sections.map((section) => {
    const key = section.header.replace(/^\[|\]$/g, '');
    const values = emuIni.readIniSectionValues(doc, key);
    return {
      name: key,
      hidden: String(values.visiblewhilelocked || '1').trim() === '0' ? 1 : 0,
      displayName: key,
      description: String(values.description || '').trim(),
      icon: '',
      icongray: '',
    };
  });

  return {
    name: data.title || readGogGameTitle(data.gameDir, data.gogAppId) || `GOG ${appid.appid}`,
    appid: appid.appid,
    img: { header: null, background: null, portrait: null, icon: null },
    achievement: { total: list.length, list },
  };
}

/*
  The schema the library shows. Achievements.ini only holds what the game has written so far, with no
  names or icons, so a game also sold on Steam takes that release's schema, the one its notifications
  already use. A GOG-only game, or one whose Steam schema cannot be read now, keeps the ini's list.
  `readSteamSchema` reads a Steam record; `steamIdForGogId` is gog.js's mapping.
*/
async function getSchema(appid, { steamIdForGogId, readSteamSchema, log = noopLog }) {
  const data = appid.data || {};
  const gogAppId = String(data.gogAppId || appid.appid);
  let steamid;
  try {
    steamid = await steamIdForGogId(gogAppId);
  } catch (err) {
    log.log(`[gog-universelan] no Steam release looked up for GOG id ${gogAppId}: ${err.message || err}`);
  }
  if (steamid) {
    try {
      const game = await readSteamSchema({ ...appid, appid: String(steamid) });
      if (game && game.achievement && game.achievement.total > 0) {
        return { ...game, appid: appid.appid, name: data.title || game.name, steamappid: String(steamid) };
      }
    } catch (err) {
      log.log(`[gog-universelan] the Steam schema of ${steamid} could not be read for GOG id ${gogAppId}: ${err.message || err}`);
    }
  }
  return getGameData(appid);
}

module.exports = {
  plainGogCopy,
  findFixTarget,
  markerFile,
  SERVER_NAMES,
  DATA_FOLDER_NAMES,
  BACKUP_DIR_NAME,
  BACKUP_MANIFEST,
  findGalaxyDlls,
  hasGalaxyDll,
  findGogAppId,
  findGogInstallRoot,
  isGogCopy,
  isInPlace,
  hasEarned,
  versionParts,
  versionsMatch,
  releaseForSdkVersion,
  buildVersionFromFolderName,
  matchBuild,
  parseCompatTable,
  createSetupBackup,
  restoreSetupBackup,
  writeUniverseLanIniIfMissing,
  mergeDataFolders,
  installBuildFiles,
  hideConsoles,
  repairInstallation,
  achievementsIniPath,
  readAchievementsIni,
  readAchievements,
  recordInstall,
  removeInstall,
  readInstalls,
  scan,
  getGameData,
  getSchema,
};
