'use strict';

/*
  The Ubisoft achievement proxy (Mofi's Ubisoft_Ach_Hub, built from tools/uplay-proxy): it takes the
  name of a game's Uplay loader, keeps the original beside it under uplay_r<n>_orig<bits>.dll, forwards
  every call to it and writes each accepted unlock to GSE Saves\<SteamAppId>. Unlike the Uplay fix,
  the crack's own loader keeps running. This module plans, installs and removes it, writes its ini and
  fetches its DLLs; the renderer side is app/ui/uplayProxy.js.
*/

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const pe = require('../util/pe.js');
const { lazyRequire } = require('../util/lazyRequire.js');
const { replaceFileSync, removeTreeForce, writeFileAtomicSync, unlinkForce } = require('../util/replaceFile.js');
const { writeArchiveEntry } = require('../util/archiveEntry.js');
const uplayR2 = require('./uplayR2.js');
const uplayR2Installer = require('./uplayR2Installer.js');

const request = lazyRequire('request-zero');

// The zip attached to the app release that first shipped these builds: a fixed tag, never
// releases/latest, so an installed copy always finds the bytes it pins (tools/uplay-proxy/SOURCES.md).
// The pins are per DLL, from the zip's SHA256SUMS: the zip itself is only a carrier.
const PROXY_ZIP_URL = 'https://github.com/Shirowwww/Achievement-Watcher-Next/releases/download/v3.13.2/aw-uplay-proxy.zip';
const PROXY_SHA256 = Object.freeze({
  'uplay_r1_proxy32.dll': '9950c0d2eb795ae7dbc25a6a6b19d8fc987172e39d5fdecb92737af379d0c91b',
  'uplay_r1_proxy64.dll': 'c0e593140dcf4b53df5e6fc805541197385461da3ffbd6162e1998cf3375d35e',
  'uplay_r2_proxy32.dll': 'd143e0fd568c0257a571bfb2714088f895369e4cd812c0710dea98e1d0b5575b',
  'uplay_r2_proxy64.dll': 'ac95a1465bed19396fb2e03a861122da2ac71064fb1f6851a0a02290f98f5861',
});

const INI_NAME = 'uplay_ach_map.ini';
const LOG_NAME = 'uplay_ach_debug.log';
const BACKUP_DIR_NAME = '.aw-uplay-proxy-backups';
const LOADER_RE = /^(?:uplay|upc)_r([12])_loader(?:64)?\.dll$/i;
const SHA256_RE = /^[0-9a-f]{64}$/;
// The proxy writes an api-name into JSON without escaping it, so only plain names go into [Map].
const SAFE_API_NAME = /^[^"\\\u0000-\u001f=;[\]]+$/;

const noopLog = { log() {}, error() {} };

function proxyError(code, message, extra = {}) {
  const error = new Error(message);
  error.code = code;
  return Object.assign(error, extra);
}

function originalName(flavour, bits) {
  return `uplay_${flavour}_orig${bits}.dll`;
}

function proxyFileName(flavour, bits) {
  return `uplay_${flavour}_proxy${bits}.dll`;
}

function isProxy(file) {
  return uplayR2.isAchievementProxy(file);
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

// What the folder's own loader files say: generation from the name, cross-checked with the exports,
// architecture from the PE header. Nothing is assumed from the game's title or the other loaders.
function describeLoader(file) {
  const match = path.basename(file).match(LOADER_RE);
  if (!match) return { issue: 'NOT_A_LOADER' };
  const flavour = `r${match[1]}`;
  const arch = pe.exeArch(file);
  if (!arch) return { issue: 'LOADER_NOT_PE' };
  const exports = pe.readExportNames(file);
  const family = flavour === 'r1' ? 'UPLAY_' : 'UPC_';
  if (!exports.some((name) => name.startsWith(family))) return { issue: 'LOADER_GENERATION_MISMATCH' };
  return { flavour, arch, bits: arch === 'x64' ? 64 : 32, exports };
}

// AW Next's own emulator, current or earlier: the crack's original is in the backup, not here.
function isOwnEmulator(file, flavour) {
  const shipped = Object.values(uplayR2Installer.packageFor(flavour).sha256);
  return shipped.includes(sha256(file)) || uplayR2Installer.isSupersededBundledLoader(file, flavour);
}

// ALI213's loader exits when its file name changes, and the proxy has to rename it. Marks: Mofi's Hub.
function refusesRename(file, exports) {
  return exports.includes('THEGFW') || pe.readSectionNames(file).some((name) => /^\.ali213/i.test(name));
}

// Each loader the proxy stands in front of: [{ loader, original }], read from the files on disk.
function installedProxies(gameDir, loaderPaths = null) {
  if (!gameDir || !fs.existsSync(gameDir)) return [];
  const loaders = loaderPaths || uplayR2.detectEmulator(gameDir).dll;
  const found = [];
  for (const loader of loaders) {
    if (!fs.existsSync(loader) || !isProxy(loader)) continue;
    const info = describeLoader(loader);
    const original = info.issue ? '' : path.join(path.dirname(loader), originalName(info.flavour, info.bits));
    found.push({ loader, original: original && fs.existsSync(original) ? original : '' });
  }
  return found;
}

function iniSteamAppid(iniFile) {
  try {
    const match = fs.readFileSync(iniFile, 'utf8').match(/^[ \t]*SteamAppId[ \t]*=[ \t]*(\d+)[ \t]*$/m);
    return match ? match[1] : '';
  } catch {
    return ''; // no ini: reported as such
  }
}

/*
  What a diagnosis says about a folder the proxy serves, or null when it serves none: the loaders it
  stands in for, its ini and Steam AppID, and an error when the original or the AppID is missing.
*/
function proxyReport(gameDir, loaderPaths = null) {
  const installed = installedProxies(gameDir, loaderPaths);
  if (installed.length === 0) return null;
  const iniFile = path.join(path.dirname(installed[0].loader), INI_NAME);
  const steamAppid = iniSteamAppid(iniFile);
  const issues = [];
  for (const entry of installed.filter((item) => !item.original)) {
    issues.push({ level: 'error', code: 'PROXY_ORIGINAL_MISSING', message: `${path.basename(entry.loader)} is the achievement proxy, but the original loader it forwards to is gone: the game cannot start. Remove the proxy.` });
  }
  if (!steamAppid) issues.push({ level: 'error', code: 'PROXY_NO_STEAM_APPID', message: `${INI_NAME} names no Steam AppID, so the proxy records nothing. Set the proxy up again.` });
  return { loaders: installed.map((entry) => entry.loader), originals: installed.map((entry) => entry.original).filter(Boolean), iniFile, steamAppid, issues };
}

/*
  Where the proxy goes: in front of every Uplay loader the folder holds, under that loader's own name.
  Refused for a folder with no loader, one the proxy already serves, an official Ubisoft install,
  AW Next's own emulator, a loader that refuses a new name, or two that would need the same one.
*/
function planProxy({ gameDir, loaderPaths = null, trustedInstall = false } = {}) {
  if (!gameDir || !fs.existsSync(gameDir)) throw proxyError('NO_GAME_DIR', `Game folder not found: ${gameDir}`);
  const loaders = (loaderPaths || uplayR2.detectEmulator(gameDir).dll).filter((file) => fs.existsSync(file));
  const targets = [];
  const issues = [];
  if (loaders.length === 0) issues.push({ code: 'NO_LOADER' });
  if (!trustedInstall && loaders.length > 0 && !uplayR2Installer.canAdoptInstall({ gameDir, loaderPaths: loaders })) issues.push({ code: 'NOT_AN_EMULATED_INSTALL' });
  for (const loader of loaders) {
    if (isProxy(loader)) {
      issues.push({ code: 'PROXY_INSTALLED', file: loader });
      continue;
    }
    const info = describeLoader(loader);
    if (info.issue) {
      issues.push({ code: info.issue, file: loader });
      continue;
    }
    if (isOwnEmulator(loader, info.flavour)) {
      issues.push({ code: 'LOADER_IS_AW_EMULATOR', file: loader });
      continue;
    }
    if (refusesRename(loader, info.exports)) {
      issues.push({ code: 'LOADER_REFUSES_RENAME', file: loader });
      continue;
    }
    const original = path.join(path.dirname(loader), originalName(info.flavour, info.bits));
    if (targets.some((target) => target.original.toLowerCase() === original.toLowerCase())) {
      issues.push({ code: 'AMBIGUOUS_LOADERS', file: loader });
      continue;
    }
    // The same bytes are the copy a step stopped half way left behind: install() takes it away.
    if (fs.existsSync(original) && sha256(original) !== sha256(loader)) {
      issues.push({ code: 'ORIGINAL_NAME_TAKEN', file: original });
      continue;
    }
    targets.push({ loader, original, flavour: info.flavour, arch: info.arch, bits: info.bits, proxyFile: proxyFileName(info.flavour, info.bits), exports: info.exports });
  }
  return { gameDir: path.resolve(gameDir), targets, issues, safe: targets.length > 0 && issues.length === 0 };
}

/*
  Objective id -> Steam api-name for [Map], from the same keying the Uplay fix uses
  (uplayR2.resolveObjectiveKeying). An id two names share, or a name the proxy could not write
  safely, is left out: the proxy then writes the bare id, which the readers can still map.
*/
function objectiveMap(keying) {
  const byId = new Map();
  if (!keying || !keying.objectiveIds) return byId;
  for (const [name, id] of keying.objectiveIds) {
    const key = String(Number(id));
    if (!/^\d+$/.test(key) || !SAFE_API_NAME.test(String(name))) continue;
    byId.set(key, byId.has(key) ? null : String(name));
  }
  for (const [key, name] of byId) if (name === null) byId.delete(key);
  return byId;
}

/*
  uplay_ach_map.ini for a game whose Steam release `mapping` names (uplayR2.resolveGameIdentity, the
  Uplay fix's own resolution). No mapping is refused, never guessed: the caller offers the picker.
*/
function buildIni({ mapping, keying = null } = {}) {
  const appid = String((mapping && mapping.steam_appid) == null ? '' : mapping.steam_appid).trim();
  if (!/^\d+$/.test(appid)) throw proxyError('UNRESOLVED_PRODUCT', 'This Ubisoft game has no known Steam release: identify the game first');
  const map = [...objectiveMap(keying)].sort((a, b) => Number(a[0]) - Number(b[0]));
  const lines = [
    '; Written by Achievement Watcher Next for the Ubisoft achievement proxy.',
    '[Settings]',
    `SteamAppId=${appid}`,
    'WriteGSE=1',
    'WriteGoldberg=0',
    'WriteCodex=0',
    'RawUnmappedIds=1',
    'DebugLog=0',
    '',
    '[Map]',
    ...map.map(([id, name]) => `${id}=${name}`),
    '',
  ];
  return { text: lines.join('\r\n'), steamAppid: appid, mapped: map.length };
}

function backupRoot(gameDir) {
  return path.join(path.resolve(gameDir), BACKUP_DIR_NAME);
}

function newBackupDir(gameDir) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  let dir = path.join(backupRoot(gameDir), stamp);
  for (let n = 2; fs.existsSync(dir); n++) dir = path.join(backupRoot(gameDir), `${stamp}-${n}`);
  return dir;
}

// The proxy may only stand in for what the original exports, or the game would fail to start.
function missingExports(target, proxyFile) {
  const served = new Set(pe.readExportNames(proxyFile));
  return target.exports.filter((name) => !served.has(name));
}

function verifiedDll(dlls, name, pins) {
  const file = dlls && dlls.files && dlls.files[name];
  if (!file || !fs.existsSync(file)) throw proxyError('PROXY_DLL_MISSING', `${name} is not available`);
  if (!SHA256_RE.test(String(pins[name] || ''))) throw proxyError('PROXY_NOT_PUBLISHED', `${name} has no pinned hash yet`);
  if (sha256(file) !== pins[name]) throw proxyError('PROXY_HASH_MISMATCH', `${name} does not match its pinned hash`);
  return file;
}

/*
  One reversible transaction: the loaders, their original names, the ini and the log are snapshot
  first (absent files included), then each loader is copied to its original name and replaced by the
  proxy. Any failure puts the snapshot back. Returns { backupDir, targets }.
*/
function install({ plan, dlls, iniText, pins = PROXY_SHA256, log = noopLog } = {}) {
  if (!plan || !plan.safe) throw proxyError('UNSAFE_PLAN', `No safe proxy target: ${((plan && plan.issues) || []).map((issue) => issue.code).join(', ')}`);
  const sources = plan.targets.map((target) => verifiedDll(dlls, target.proxyFile, pins));
  plan.targets.forEach((target, index) => {
    const missing = missingExports(target, sources[index]);
    if (missing.length > 0) throw proxyError('PROXY_MISSING_EXPORTS', `${path.basename(target.loader)} exports ${missing.join(', ')}, which the proxy does not`, { missing });
  });
  const dirs = [...new Set(plan.targets.map((target) => path.dirname(target.loader)))];
  const files = [
    ...plan.targets.flatMap((target) => [target.loader, target.original]),
    ...dirs.flatMap((dir) => [path.join(dir, INI_NAME), path.join(dir, LOG_NAME)]),
  ];
  for (const target of plan.targets) unlinkForce(target.original);
  const backup = uplayR2.createSetupBackup({ gameDir: plan.gameDir, files, backupDir: newBackupDir(plan.gameDir) });
  const stagedFor = (target) => `${target.loader}.aw-proxy.tmp`;
  try {
    plan.targets.forEach((target, index) => {
      fs.copyFileSync(target.loader, target.original);
      fs.copyFileSync(sources[index], stagedFor(target));
      replaceFileSync(stagedFor(target), target.loader);
      log.log(`[uplay-proxy] ${path.basename(target.loader)} -> proxy (${target.flavour} ${target.arch}), original kept as ${path.basename(target.original)}`);
    });
    for (const dir of dirs) writeFileAtomicSync(path.join(dir, INI_NAME), iniText);
  } catch (err) {
    for (const target of plan.targets) unlinkForce(stagedFor(target));
    restoreSnapshot(plan.gameDir, backup.backupDir);
    throw err;
  }
  return { backupDir: backup.backupDir, targets: plan.targets };
}

function restoreSnapshot(gameDir, dir) {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, uplayR2.BACKUP_MANIFEST), 'utf8'));
  return uplayR2.restoreConfigBackup({ dir: gameDir, backup: { name: path.basename(dir), dir, files: manifest.files.map((entry) => entry.path), manifest } });
}

// The newest snapshot an install took, or null.
function latestBackup(gameDir) {
  let names = [];
  try {
    names = fs.readdirSync(backupRoot(gameDir), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  } catch {
    return null;
  }
  const dirs = names.toSorted((a, b) => b.localeCompare(a)).map((name) => path.join(backupRoot(gameDir), name));
  return dirs.find((dir) => fs.existsSync(path.join(dir, uplayR2.BACKUP_MANIFEST))) || null;
}

/*
  Puts back exactly what the install found: each original loader byte for byte, and no original
  name, ini or log left behind. Only while the proxy is still in place, so a game an update gave a
  new loader since is not handed the old one. Returns the restore summary, or null.
*/
function remove({ gameDir, log = noopLog } = {}) {
  if (installedProxies(gameDir).length === 0) return null;
  const dir = latestBackup(gameDir);
  if (!dir) throw proxyError('NO_PROXY_BACKUP', 'The snapshot taken before the proxy was installed is missing');
  const summary = restoreSnapshot(gameDir, dir);
  removeTreeForce(dir);
  try {
    if (fs.readdirSync(backupRoot(gameDir)).length === 0) fs.rmdirSync(backupRoot(gameDir));
  } catch {
    /* the folder is only tidied, never needed */
  }
  log.log(`[uplay-proxy] removed from ${gameDir}: ${summary.restored.join(', ')}`);
  return summary;
}

function publishedPins(names, url, pins) {
  if (!url) throw proxyError('PROXY_NOT_PUBLISHED', 'The achievement proxy has not been published yet');
  for (const name of names) {
    if (!SHA256_RE.test(String(pins[name] || ''))) throw proxyError('PROXY_NOT_PUBLISHED', `${name} has no pinned hash yet`);
  }
}

function cachedFiles(cacheDir, names, pins) {
  const files = {};
  for (const name of names) {
    const cached = path.join(cacheDir, name);
    if (!fs.existsSync(cached) || sha256(cached) !== pins[name]) return null;
    files[name] = cached;
  }
  return files;
}

// The release zip only ever carries flat files: any entry with a path refuses the whole archive.
const FLAT_ENTRY = /^[^\\/:\u0000]+$/;

// The wanted DLLs out of the release zip, each checked against its pin before anything is written.
function verifiedZipEntries(zipFile, names, pins) {
  let entries;
  try {
    const AdmZip = require('adm-zip'); // loaded only when a zip arrives
    entries = new AdmZip(zipFile).getEntries();
  } catch (err) {
    throw proxyError('PROXY_ARCHIVE_INVALID', `The downloaded proxy archive cannot be read: ${err.message}`);
  }
  const byName = new Map();
  for (const entry of entries) {
    const name = String(entry.entryName || '');
    if (!FLAT_ENTRY.test(name) || name === '..' || name === '.' || entry.isDirectory) {
      throw proxyError('PROXY_ARCHIVE_UNSAFE', `The proxy archive holds an entry outside its root (${name}); it was deleted`);
    }
    byName.set(name.toLowerCase(), entry);
  }
  return names.map((name) => {
    const entry = byName.get(name.toLowerCase());
    if (!entry) throw proxyError('PROXY_DLL_MISSING', `The proxy archive has no ${name}; it was deleted`);
    const data = entry.getData();
    if (crypto.createHash('sha256').update(data).digest('hex') !== pins[name]) {
      throw proxyError('PROXY_HASH_MISMATCH', `${name} in the proxy archive does not match its pinned hash; it was deleted`);
    }
    return { name, data };
  });
}

/*
  The DLLs a plan needs, from the cache or from the release zip downloaded once. Every DLL is checked
  against its pinned SHA-256; on any mismatch, missing file or unsafe entry nothing is kept.
*/
async function ensureProxyDlls({ cacheDir, names, url = PROXY_ZIP_URL, pins = PROXY_SHA256, download = (from, dir) => request.download(from, dir), log = noopLog } = {}) {
  const wanted = [...new Set(names || [])];
  publishedPins(wanted, url, pins);
  fs.mkdirSync(cacheDir, { recursive: true });
  const cached = cachedFiles(cacheDir, wanted, pins);
  if (cached) return { files: cached };
  const tmpDir = fs.mkdtempSync(path.join(cacheDir, '.download-'));
  try {
    log.log(`[uplay-proxy] downloading ${url}`);
    // A nightly runs ahead of the release that will carry the zip: until then it is a 404.
    const result = await download(url, tmpDir).catch((err) => {
      throw err && err.code === 404 ? proxyError('PROXY_NOT_PUBLISHED', 'The achievement proxy has not been published yet') : err;
    });
    if (!result || !result.path || !fs.existsSync(result.path)) throw proxyError('PROXY_DOWNLOAD_FAILED', 'The proxy download produced no file');
    const files = {};
    for (const { name, data } of verifiedZipEntries(result.path, wanted, pins)) {
      const written = writeArchiveEntry(fs, path, { name, data, root: cacheDir });
      if (!written) throw proxyError('PROXY_ARCHIVE_UNSAFE', `${name} could not be written to the cache`);
      files[name] = written;
    }
    return { files };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

module.exports = {
  PROXY_ZIP_URL,
  PROXY_SHA256,
  INI_NAME,
  LOG_NAME,
  BACKUP_DIR_NAME,
  originalName,
  proxyFileName,
  isProxy,
  describeLoader,
  installedProxies,
  proxyReport,
  planProxy,
  objectiveMap,
  buildIni,
  install,
  remove,
  latestBackup,
  ensureProxyDlls,
};
