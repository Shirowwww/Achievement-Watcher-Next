'use strict';

// Read Ubisoft Connect's local spool, achievement archive and title cache.
// The parser is offline; entries without a cached schema are skipped.

const fs = require('fs');
const path = require('path');
const {
  readVarint,
  normalizeEpochSeconds,
  readUbisoftSpoolFile,
  normalizeQuotedText,
  normalizeAchievementsSpec,
  isLauncherTitle,
  isPlaceholderTitle,
  cleanTitle,
  mergeConfigBlocks,
  readConfigurationBlocks,
  collectSchemaData,
  pickLocalizedText,
  defaultSpoolRoot,
  defaultConfigurationsPath,
  achievementsRoots,
  resetAchievementsRoots,
  findAchievementsArchive,
} = require('./ubisoftFiles.js');
const { officialAppId } = require('../util/platformId.js');
const uplayCatalogue = require('./uplayCatalogue.js');
const ubisoftAccount = require('./ubisoftAccount.js');
const { createNetworkCircuit, isSteamTransportFailure } = require('../util/networkCircuit.js');
const ubisoftRegistry = require('../util/ubisoftRegistry.js');
const { ubisoftIconDir } = require('../util/dataLayout.js');
const { ipcInvoke } = require('../util/ipcInvoke.js');
const cacheFreshness = require('../util/cacheFreshness.js');

// The self-heal loop awaits one 30s download per broken game. Offline that is 30s each, in a row,
// so an unreachable CDN is proved once and the rest of the pass skips it.
const cdnCircuit = createNetworkCircuit({ failureLimit: 2, cooldownMs: 10 * 60 * 1000, shouldCount: isSteamTransportFailure });

let cacheRoot;
let debug = { log() {}, warn() {}, error() {} };

module.exports.initDebug = ({ isDev, userDataPath }) => {
  module.exports.setUserDataPath(userDataPath);
  debug = new (require('../util/logger'))({
    console: isDev || false,
    file: path.join(userDataPath, 'logs/parser.log'),
  });
};

module.exports.setUserDataPath = (p) => {
  cacheRoot = p;
  resetAchievementsRoots();
};

const DEFAULT_ACHIEVEMENTS_ROOTS = () => achievementsRoots(cacheRoot);
const uplaySteamTable = require(path.join(__dirname, 'uplaySteamTable.js'));

const readConfigurationsIndex = (configurationsPath = defaultConfigurationsPath()) => readConfigurationBlocks(configurationsPath);

// Shared with uplayR2.js, and re-read whenever the asset changes: a product added to the table is
// resolvable straight away instead of only after the next start.
function getUplaySteamMapping() {
  return uplaySteamTable.byId();
}

// {achievementId: {earned, earned_time(s)}} - first (earliest) unlock wins on duplicates.
function buildUbisoftOfficialSnapshot(records) {
  const snapshot = {};
  for (const record of Array.isArray(records) ? records : []) {
    const key = String(record?.achievementId || '').trim();
    const earnedTime = normalizeEpochSeconds(record?.earned_time || 0);
    if (!key || !earnedTime) continue;
    if (!snapshot[key] || earnedTime < snapshot[key].earned_time) {
      snapshot[key] = { earned: true, earned_time: earnedTime };
    }
  }
  return snapshot;
}

function listSpoolEntries(spoolRoot = defaultSpoolRoot()) {
  const out = [];
  if (!spoolRoot || !fs.existsSync(spoolRoot)) return out;
  let userEntries = [];
  try {
    userEntries = fs.readdirSync(spoolRoot, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const userEntry of userEntries) {
    if (!userEntry.isDirectory()) continue;
    const userDir = path.join(spoolRoot, userEntry.name);
    let files = [];
    try {
      files = fs.readdirSync(userDir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const fileEntry of files) {
      if (!fileEntry.isFile()) continue;
      const match = fileEntry.name.match(/^(\d+)\.spool$/i);
      if (!match) continue;
      out.push({
        appid: match[1],
        userId: userEntry.name,
        spoolFilePath: path.join(userDir, fileEntry.name),
      });
    }
  }
  return out;
}


// Turn an Ubisoft achievements spec (e.g. "971_spec", "FarCry4", "ACShadows_fr") into readable words
// that can be matched against the Steam catalog. Short spec ids ("fc4", "uplay") and pure numbers are
// too ambiguous to use as name candidates; longer camelCase specs ("FarCry4") become "far cry 4" and
// still go through the same high-confidence Steam matcher as every other name lookup.
function specToWords(value) {
  const raw = String(value || '').trim().replace(/^['"]+|['"]+$/g, '').trim();
  if (!raw) return [];
  // Most specs are just a content hash ("e58f2672942d2a930e591c55f54f75c6"). Splitting one into
  // "words" yields digit soup that a fuzzy catalog lookup can still match - to the WRONG game. Only
  // specs that actually spell something out ("FarCry4") are usable as a name candidate.
  const body = raw.replace(/\.(zip|bin)$/i, '').replace(/^\d+_/, '');
  if (/^[0-9a-f]{16,}$/i.test(body)) return [];
  const withoutPrefix = raw
    .replace(/^\d+_/, '')
    .replace(/_(?:spec|loc|pc|uplay|steam)$/i, '')
    .replace(/^\d+$/, '');
  const words = String(withoutPrefix)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([a-z])([0-9])/gi, '$1 $2')
    .replace(/([0-9])([a-z])/gi, '$1 $2')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w && (w.length > 1 || /^\d+$/.test(w)) && !/^(uplay|ubisoft|connect|spec|steam)$/.test(w));
  return words;
}

// Candidate game titles for a configurations block, best first. Launcher names ("Steam", …) are
// filtered out; the achievements spec is a last resort because it is often a short internal id.
function buildNameCandidates(block, archiveSpec = '') {
  const candidates = [];
  const push = (value) => {
    const title = cleanTitle(value);
    if (title && !candidates.includes(title)) candidates.push(title);
  };
  if (block) {
    push(block.gameIdentifier);
    push(block.displayName);
    push(block.rootName);
    // `sort_string` is deliberately NOT a candidate. It is a shelf-ordering key whose stem is the
    // FRANCHISE, not the title ("Assassin's Creed 05.1" → "Assassin's Creed", "watch_dogs03" →
    // "watch_dogs"), and a confident match on a franchise name resolves to the wrong game.
    const specWords = specToWords(block.achievementsSpec);
    if (specWords.length >= 2) push(specWords.join(' '));
  }
  // The achievements archive filename is the last offline signal that survives a missing
  // configurations index: Ubisoft names those caches "<productId>_<spec>" and the spec often
  // spells the title ("971_FarCry4" → "far cry 4"). It is a search candidate only - the resolved
  // Steam release's own name wins for display (see resolveIdentity).
  const archiveWords = specToWords(archiveSpec);
  if (archiveWords.length >= 2) {
    const name = archiveWords.join(' ');
    if (!candidates.includes(name)) candidates.push(name);
  }
  return candidates;
}



/*
  Ubisoft product id -> the md5 naming its achievement archive. readConfigurationsIndex() above reads
  the file as text (for the title/image fields), which destroys the binary framing the product id
  lives in; this reads the same file the other way, as a length-prefixed protobuf (field 1 = product
  id, field 3 = the YAML the text pass reads). Pairing the two lets an archive be fetched for a
  product whose achievements page has never been opened.
*/
let productSpecCache = { path: '', mtimeMs: 0, specs: new Map() };

function readProductAchievementSpecs(configurationsPath = defaultConfigurationsPath()) {
  const filePath = String(configurationsPath || '').trim();
  if (!filePath || !fs.existsSync(filePath)) return new Map();
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return new Map();
  }
  if (productSpecCache.path === filePath && productSpecCache.mtimeMs === Number(stat.mtimeMs || 0)) return productSpecCache.specs;

  const specs = new Map();
  try {
    const buffer = fs.readFileSync(filePath);
    let offset = 0;
    while (offset < buffer.length) {
      let header;
      try {
        header = readVarint(buffer, offset);
      } catch {
        break;
      }
      const end = header.nextOffset + header.value;
      // A record starts with field 1 as a varint (tag 0x08). Anything else is framing this pass does
      // not understand, so step one byte and resynchronise rather than give up on the whole file.
      if (header.value <= 0 || end > buffer.length || buffer[header.nextOffset] !== 0x08) {
        offset += 1;
        continue;
      }
      let record;
      try {
        record = readVarint(buffer, header.nextOffset + 1, end);
      } catch {
        offset += 1;
        continue;
      }
      const productId = String(record.value);
      const yaml = buffer.toString('utf8', record.nextOffset, end);
      const spec = normalizeAchievementsSpec(normalizeQuotedText(yaml.match(/^\s*achievements:\s*([^\r\n]+)/m)?.[1] || ''));
      if (/^[0-9]+$/.test(productId) && /^[0-9a-f]{32}$/.test(spec) && !specs.has(productId)) specs.set(productId, spec);
      offset = end;
    }
  } catch (err) {
    debug.log(`[ubisoft] could not read the product/achievements index => ${err}`);
    return new Map();
  }

  productSpecCache = { path: filePath, mtimeMs: Number(stat.mtimeMs || 0), specs };
  return specs;
}

/*
  Ubisoft serves archives from its own CDN, content-addressed by the md5 above, with no auth and no
  headers; the launcher only downloads one once its achievements page has been displayed, which is
  why a product the user owns but never browsed had no achievement data - fetching it directly
  removes that step. Written into AW Next's own cache, never the launcher's folders, and only when
  the payload hashes to the requested md5 (a content-addressed URL returning something else is not this game's archive).
*/
const UBISOFT_ASSET_CDN = 'https://static3.cdn.ubi.com/orbit/uplay_launcher_3_0/assets/';
const MAX_ARCHIVE_BYTES = 32 * 1024 * 1024;

function downloadedArchivesRoot() {
  return cacheRoot ? path.join(cacheRoot, 'cache', 'ubisoftAchievements') : '';
}

async function ensureAchievementsArchive(uplayId, options = {}) {
  const id = String(uplayId || '').trim();
  if (!/^[0-9]+$/.test(id)) return '';
  try {
    return resolveAchievementsArchive(id, options).archivePath; // already on disk
  } catch {
    /* nothing cached for this product yet - that is what the rest of this is for */
  }

  const root = downloadedArchivesRoot();
  const spec = readProductAchievementSpecs(options.configurationsPath).get(id);
  if (!root || !spec) return '';

  const target = path.join(root, `${id}_${spec}`);
  if (fs.existsSync(target)) return target;
  if (cdnCircuit.unavailable()) return '';

  // Downloaded to a scratch name first: the file is only this game's archive once it hashes to the
  // md5 that was asked for, and a half-written or wrong payload must never be left where the
  // synchronous resolver would find it.
  const pending = `${target}.part`;
  try {
    fs.mkdirSync(root, { recursive: true });
    const request = require('request-zero');
    // request.download streams to disk. Reading the body as a string instead corrupts it: the
    // archive is a zip, and request-zero decodes a response body as UTF-8.
    await request.download(`${UBISOFT_ASSET_CDN}${spec}`, root, { filename: path.basename(pending), timeout: 30000 });

    const size = fs.statSync(pending).size;
    if (size === 0 || size > MAX_ARCHIVE_BYTES) throw new Error(`archive is ${size} byte(s)`);
    const digest = require('crypto').createHash('md5').update(fs.readFileSync(pending)).digest('hex');
    if (digest !== spec) throw new Error(`hashes to ${digest}, expected ${spec}`);

    fs.renameSync(pending, target);
    cdnCircuit.recordSuccess();
    debug.log(`[ubisoft] ${id}: fetched its achievement archive from Ubisoft (${size} bytes)`);
    return target;
  } catch (err) {
    try {
      fs.rmSync(pending, { force: true });
    } catch {
      /* nothing to clean up */
    }
    debug.log(`[ubisoft] ${id}: achievement archive download failed => ${err && (err.code || err.message) ? err.code || err.message : err}`);
    if (cdnCircuit.recordFailure(err)) debug.log('[ubisoft] the achievement CDN is unreachable; not asked again this cooldown');
    return '';
  }
}

// Installed products the last scan skipped for want of an archive, fetched by fetchMissingArchives.
let missingArchiveIds = new Set();
const ARCHIVE_RETRY_COOLDOWN_MS = 6 * 60 * 60 * 1000;
const MAX_ARCHIVE_FETCHES_PER_PASS = 3;
const archiveFetchFailures = new Map();
let archiveFetchInFlight = false;

function archiveFetchDue(id, now) {
  const failedAt = archiveFetchFailures.get(id);
  return failedAt === undefined || now - failedAt >= ARCHIVE_RETRY_COOLDOWN_MS;
}

// Never part of a scan: a few products in a row, each one that yields nothing left alone for the cooldown.
async function fetchMissingArchives(options = {}) {
  if (!options.enabled || archiveFetchInFlight || missingArchiveIds.size === 0) return 0;
  const ids = [...missingArchiveIds];
  missingArchiveIds = new Set();
  const now = Number(options.now) || Date.now();
  const specs = readProductAchievementSpecs(options.configurationsPath);
  const wanted = [];
  for (const id of ids.filter((candidate) => archiveFetchDue(candidate, now))) {
    if (specs.has(id)) wanted.push(id);
    else archiveFetchFailures.set(id, now);
  }
  const archiveOptions = { configurationsPath: options.configurationsPath, achievementsRoot: options.achievementsRoot };
  let landed = 0;
  archiveFetchInFlight = true;
  try {
    for (const id of wanted.slice(0, MAX_ARCHIVE_FETCHES_PER_PASS)) {
      if (cdnCircuit.unavailable()) break;
      if (await ensureAchievementsArchive(id, archiveOptions)) landed += 1;
      else archiveFetchFailures.set(id, now);
    }
  } finally {
    archiveFetchInFlight = false;
  }
  // Past the per-pass cap: kept for the next pass, which may come without a new scan.
  for (const id of wanted.slice(MAX_ARCHIVE_FETCHES_PER_PASS)) missingArchiveIds.add(id);
  return landed;
}

function resolveAchievementsArchive(appid, options = {}) {
  const roots = options.achievementsRoot ? [String(options.achievementsRoot).trim()] : DEFAULT_ACHIEVEMENTS_ROOTS();
  return findAchievementsArchive(appid, { roots, configurationsPath: options.configurationsPath });
}


// Steam apinames for Ubisoft ports are usually "Ach_<id>"/"ACH_<id>" or "<something>_<id>"; strip
// down to the trailing number so they can be matched to the archive's numeric ids. Single
// implementation lives in util/rarity.js so the parser seed and the renderer bridge stay in sync.
function normalizeSteamAchName(name) {
  return require('../util/rarity.js').normalizeSteamBridgeName(name);
}

// cacheId = the (namespaced) appid the UI reads rarity by; steamAppId = the Steam release the
// Ubisoft product resolved to (asset, configurations name lookup or installed-library match).
async function seedRarityFromSteam(cacheId, steamAppId, ids) {
  steamAppId = String(steamAppId || '').trim();
  if (!/^\d+$/.test(steamAppId)) return;
  try {
    const rarity = require('../util/rarity.js');
    await rarity.getSteamBridgeRarity(String(cacheId), steamAppId, ids);
  } catch (err) {
    debug.log(`[${cacheId}] ubisoft rarity bridge failed => ${err}`);
  }
}

// Local Steam library scan (appmanifest_*.acf): a Steam purchase that launches Ubisoft Connect is
// installed in the Steam library, so its ACF carries the REAL Steam appid and store name. Matching
// the configurations candidates against those offline manifests resolves ANY future title with no
// asset edit and no network.
const { readRegistryString } = require('../util/reg.js');

function unescapeVdf(value) {
  return String(value || '').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
}

function parseSteamVdfLibraryFolders(text) {
  const roots = [];
  const re = /^\s*"path"\s+"([^"]+)"/gm;
  let m = null;
  while ((m = re.exec(String(text || '')))) roots.push(unescapeVdf(m[1]));
  return roots;
}

function parseSteamAppManifest(text) {
  const out = { appid: '', name: '', installDir: '' };
  const re = /^\s*"(appid|name|installdir)"\s+"([^"]*)"/gm;
  let m = null;
  while ((m = re.exec(String(text || '')))) {
    if (m[1] === 'appid') out.appid = unescapeVdf(m[2]);
    else if (m[1] === 'name') out.name = unescapeVdf(m[2]);
    else if (m[1] === 'installdir') out.installDir = unescapeVdf(m[2]);
  }
  return out;
}

let localSteamLibraryCache = { steamPath: '', mtimeMs: 0, scan: null };

function normalizePathKey(value) {
  return String(value || '')
    .replace(/[\\/]+/g, '\\')
    .replace(/\\+$/, '')
    .toLowerCase();
}

// Where Ubisoft Connect installed a product. For a Steam purchase that launches Ubisoft Connect,
// this points straight inside the Steam library (…\steamapps\common\Far Cry 4), which identifies
// the Steam release WITHOUT going through any name at all - no asset row, no fuzzy match, no
// network. This is the resolution path that survives titles nobody has mapped yet.
function ubisoftInstallDir(productId) {
  const id = String(productId || '').trim();
  if (!/^\d+$/.test(id)) return '';
  return ubisoftRegistry.installDir(id);
}

// The Steam appid whose install folder contains (or equals) `installDir`.
function matchSteamInstall(installDir, installs) {
  const target = normalizePathKey(installDir);
  if (!target) return '';
  let best = '';
  let bestLength = 0;
  for (const entry of installs || []) {
    const dir = normalizePathKey(entry.dir);
    if (!dir) continue;
    // Longest match wins so a nested library folder beats its parent.
    if ((target === dir || target.startsWith(`${dir}\\`)) && dir.length > bestLength) {
      best = entry.appid;
      bestLength = dir.length;
    }
  }
  return best;
}

async function loadLocalSteamInstalls(options = {}) {
  const scan = await scanLocalSteamLibrary(options);
  return scan.installs;
}

async function loadLocalSteamLibrary(options = {}) {
  const scan = await scanLocalSteamLibrary(options);
  return scan.names;
}

async function scanLocalSteamLibrary(options = {}) {
  const explicitPath = String(options.steamPath || '').trim();
  let steamPath = explicitPath;
  const steamLibrary = require('./steamLibrary.js');
  if (!steamPath && process.platform !== 'win32') steamPath = steamLibrary.steamClientDir();
  if (!steamPath) {
    try {
      steamPath = readRegistryString('HKCU', 'Software/Valve/Steam', 'SteamPath');
      if (!steamPath || !fs.existsSync(path.join(steamPath, 'steam.exe'))) {
        steamPath = readRegistryString('HKLM', 'Software/WOW6432Node/Valve/Steam', 'InstallPath');
      }
    } catch {
      steamPath = '';
    }
  }
  const empty = { names: [], installs: [] };
  if (!steamLibrary.isSteamClientDir(steamPath)) return empty;

  const libraryFile = path.join(steamPath, 'steamapps', 'libraryfolders.vdf');
  let mtimeMs = 0;
  try {
    mtimeMs = fs.statSync(libraryFile).mtimeMs;
  } catch {
    /* a Steam install without libraryfolders.vdf still has its own steamapps root */
  }
  if (localSteamLibraryCache.steamPath === steamPath && localSteamLibraryCache.mtimeMs === mtimeMs && localSteamLibraryCache.scan) {
    return localSteamLibraryCache.scan;
  }

  const roots = [path.join(steamPath, 'steamapps')];
  try {
    if (fs.existsSync(libraryFile)) {
      roots.push(...parseSteamVdfLibraryFolders(fs.readFileSync(libraryFile, 'utf8')).map((r) => path.join(r, 'steamapps')));
    }
  } catch {
    /* unreadable library file - the main steamapps root still works */
  }

  const names = [];
  const installs = [];
  const seen = new Set();
  for (const root of roots) {
    let files = [];
    try {
      files = fs.readdirSync(root).filter((f) => /^appmanifest_\d+\.acf$/i.test(f));
    } catch {
      continue;
    }
    for (const file of files) {
      try {
        const manifest = parseSteamAppManifest(fs.readFileSync(path.join(root, file), 'utf8'));
        const appid = String(manifest.appid || '').trim();
        if (!/^\d+$/.test(appid) || seen.has(appid)) continue;
        seen.add(appid);
        const name = String(manifest.name || '').trim();
        const installDir = String(manifest.installDir || '').trim();
        if (name) names.push({ appid, name });
        if (installDir && installDir !== name) names.push({ appid, name: installDir });
        if (installDir) installs.push({ appid, name: name || installDir, dir: path.join(root, 'common', installDir) });
      } catch {
        /* skip one corrupt manifest */
      }
    }
  }

  const scan = { names, installs };
  localSteamLibraryCache = { steamPath, mtimeMs, scan };
  return scan;
}

// Resolve and cache one Steam identity per Ubisoft product.
let identityCache = new Map();

// Whether a Ubisoft product id is really on disk. Ubisoft Connect registers every product under
// HKLM/HKCU Installs (32/64-bit views), but leaves stale subkeys behind after uninstalls, so a bare
// registry key is not install proof - only a subkey whose InstallDir still exists on disk counts.
// Memoized for one scan: a game installed while AW is open has to count at the next.
let _installedUbisoftProducts = null;
function isUbisoftProductInstalled(productId) {
  const id = String(productId || '').trim();
  if (!/^\d+$/.test(id)) return false;
  if (!_installedUbisoftProducts) _installedUbisoftProducts = new Set(installedUbisoftProducts().map((install) => install.id));
  return _installedUbisoftProducts.has(id);
}

// Registry installs whose folder still exists, one per product id. Not memoized: a game installed
// since the last scan has to show up on the next one.
function installedUbisoftProducts(installs = ubisoftRegistry.installs()) {
  const seen = new Set();
  const found = [];
  for (const install of installs) {
    const id = String(install.id || '').trim();
    if (!/^\d+$/.test(id) || seen.has(id) || !install.dir || !fs.existsSync(install.dir)) continue;
    seen.add(id);
    found.push({ id, dir: install.dir });
  }
  return found;
}

async function resolveIdentity(entry, options = {}) {
  const uplayId = String((entry && (entry.data && entry.data.uplayId)) || (entry && entry.appid) || '').trim();
  const key = `uplay-${uplayId}`;
  if (identityCache.has(key)) return identityCache.get(key);

  const findAppidByName =
    options.findAppidByName || ((name) => require('./steam.js').findAppidByName(name));
  const findAppNameByAppid =
    options.findAppNameByAppid || ((appid) => require('./steam.js').getAppNameByAppid(appid));
  const localSteamLibrary =
    typeof options.localSteamLibrary === 'function'
      ? await options.localSteamLibrary()
      : Array.isArray(options.localSteamLibrary)
      ? options.localSteamLibrary
      : await loadLocalSteamLibrary(options);
  const localSteamInstalls =
    typeof options.localSteamInstalls === 'function'
      ? await options.localSteamInstalls()
      : Array.isArray(options.localSteamInstalls)
      ? options.localSteamInstalls
      : await loadLocalSteamInstalls(options);
  const readUbisoftInstallDir = options.ubisoftInstallDir || ubisoftInstallDir;
  const block = (entry && entry.data && entry.data.configBlock) || {};
  // scan() stores the spec explicitly; entries built elsewhere (tests, cached records) can still
  // carry it inside archivePath (".../971_FarCry4" → "FarCry4").
  const archiveSpec =
    String((entry && entry.data && entry.data.spec) || '').trim() ||
    (entry && entry.data && entry.data.archivePath
      ? path.basename(String(entry.data.archivePath)).replace(/^\d+_/, '')
      : '');
  const candidates = buildNameCandidates(block, archiveSpec);
  // Names derived from the archive spec are searchable but not display-ready ("far cry 4"): a
  // canonical Steam name (asset row, appmanifest, app-list lookup) wins for the title instead.
  const specFallbacks = buildNameCandidates(null, archiveSpec);
  const isSpecCandidate = (candidate) => specFallbacks.includes(candidate);
  const useCandidateTitle = (candidate, canonical = '') => {
    if (title) return;
    title = !isSpecCandidate(candidate) || !canonical ? candidate : canonical;
  };
  const mapping = getUplaySteamMapping().get(uplayId);

  let title = cleanTitle((entry && entry.data && entry.data.title) || '');
  let steamAppId = '';
  let steamName = '';
  let method = '';

  // 1) Path identity. Ubisoft Connect records where it installed the product; when that folder is
  //    inside a Steam library, the owning appmanifest IS the answer. No name, no catalog, no guess.
  let installDir = '';
  try {
    installDir = readUbisoftInstallDir(uplayId);
    const hit = installDir ? matchSteamInstall(installDir, localSteamInstalls) : '';
    if (/^\d+$/.test(hit)) {
      steamAppId = hit;
      method = 'installdir';
      const owner = localSteamInstalls.find((i) => i.appid === hit);
      if (!title && owner && owner.name) title = owner.name;
    }
  } catch (err) {
    debug.log(`[uplay-${uplayId}] install-dir lookup failed => ${err}`);
  }

  if (!/^\d+$/.test(steamAppId) && mapping?.steam_appid != null && /^\d+$/.test(String(mapping.steam_appid).trim())) {
    steamAppId = String(mapping.steam_appid).trim();
    steamName = mapping.steam_name ? String(mapping.steam_name).trim() : '';
    method = 'asset';
  }

  // 2b) The installed product's own files: uplay_install.state embeds the canonical title, and the
  // folder/install-state matching in uplayR2 resolves it against the mapping asset even when this
  // product id has no direct row (storefront variants share one game but carry different ids, e.g.
  // Assassin's Creed Black Flag Resynced = 65043 native + 66088 Steam).
  if (!/^\d+$/.test(steamAppId) && installDir) {
    try {
      const uplayR2 = require('./uplayR2.js');
      const mapped = uplayR2.resolveSteamMapping({ appid: `UPLAY${uplayId}`, gameDir: installDir });
      if (mapped && /^\d+$/.test(String(mapped.steam_appid).trim())) {
        steamAppId = String(mapped.steam_appid).trim();
        steamName = mapped.steam_name ? String(mapped.steam_name).trim() : '';
        method = 'uplay-install-state';
        if (!title) title = steamName;
      }
    } catch (err) {
      debug.log(`[uplay-${uplayId}] install-state mapping failed => ${err}`);
    }
  }

  if (!/^\d+$/.test(steamAppId)) {
    // 2c) The mapping asset is also searchable by title: a configurations name that matches a known
    // Ubisoft release resolves to that release's Steam appid without touching the full catalog.
    try {
      const uplayR2 = require('./uplayR2.js');
      for (const candidate of candidates) {
        const mapped = uplayR2.resolveSteamMapping({ name: candidate });
        if (mapped && /^\d+$/.test(String(mapped.steam_appid).trim())) {
          steamAppId = String(mapped.steam_appid).trim();
          steamName = mapped.steam_name ? String(mapped.steam_name).trim() : '';
          method = 'uplay-name';
          useCandidateTitle(candidate, steamName);
          break;
        }
      }
    } catch (err) {
      debug.log(`[uplay-${uplayId}] mapping-by-name failed => ${err}`);
    }
  }

  if (!/^\d+$/.test(steamAppId)) {
    // 3) The game is installed in the local Steam library: match the configurations candidates
    //    against the appmanifest names/install dirs with the same high-confidence matcher the rest
    //    of the app uses.
    for (const candidate of candidates) {
      const hit = localSteamLibrary.length
        ? require('../util/fuzzyAppid.js').bestConfidentAppid(candidate, localSteamLibrary)
        : null;
      if (hit && /^\d+$/.test(String(hit))) {
        steamAppId = String(hit).trim();
        steamName = '';
        method = 'library';
        const owner = localSteamLibrary.find((i) => String(i.appid) === String(hit));
        useCandidateTitle(candidate, owner && owner.name ? String(owner.name).trim() : '');
        break;
      }
    }
  }

  if (!/^\d+$/.test(steamAppId)) {
    // 4) Last resort: the full Steam catalog, by name.
    for (const candidate of candidates) {
      let sid = null;
      try {
        sid = await findAppidByName(candidate);
      } catch {
        /* name lookup is best-effort; the next candidate may still match */
      }
      const resolved = String(sid || '').trim();
      if (/^\d+$/.test(resolved)) {
        steamAppId = resolved;
        steamName = '';
        method = 'name';
        let appName = '';
        try {
          appName = String((await findAppNameByAppid(resolved)) || '').trim();
        } catch {
          /* name lookup is best-effort; the candidate remains the fallback */
        }
        useCandidateTitle(candidate, appName);
        break;
      }
    }
  }

  const result = {
    // A resolved Steam release always outranks the mapping asset's own uplay label, which is often
    // a regional variant ("Far Cry 4 RU"). `title` stays first: it is the game's own configurations
    // entry, already stripped of storefront names.
    title: title || steamName || mapping?.steam_name || mapping?.uplay_name || '',
    steamAppId,
    steamName,
    method,
  };
  identityCache.set(key, result);
  return result;
}

function resetIdentityCache() {
  identityCache = new Map();
}

function buildScanEntry(uplayId, archive, spool, install) {
  const mapping = getUplaySteamMapping().get(uplayId);
  const gameDir = install ? install.dir : ubisoftInstallDir(uplayId);
  // Ubisoft product ids are small integers (1843, 6100, …) that overlap Steam's appid space, so
  // the shared rarity/cover/gameIndex caches would collide with a same-numbered Steam game. Use a
  // namespaced identity ("uplay-<id>") as the appid and keep the raw id in data for the mapping.
  return {
    appid: officialAppId('ubisoftOfficial', uplayId),
    source: 'Ubisoft Connect',
    data: {
      type: 'ubisoftOfficial',
      uplayId,
      // Registered install dir (registry InstallDir, verified on disk) - lets the launch panel
      // auto-detect the executable instead of asking for one by hand.
      gameDir: gameDir && fs.existsSync(gameDir) ? gameDir : null,
      // A registered install dir proves the product is really on disk, so "show installed only"
      // keeps it even when the folder scan couldn't resolve a gameDir/exe (e.g. a launcher-managed
      // install outside the configured library roots).
      trustedInstalled: install ? true : isUbisoftProductInstalled(uplayId),
      // No spool yet: nothing unlocked, so the game's folder stands in for the save folder.
      path: spool ? path.dirname(spool.spoolFilePath) : install.dir,
      spoolFilePath: spool ? spool.spoolFilePath : null,
      userId: spool ? spool.userId : null,
      archivePath: archive.archivePath,
      spec: archive.spec || '',
      configBlock: archive.metadata || null,
      // Storefronts the product's configuration blocks name (its own `third_party_platform` and
      // any storefront-only sibling block). Lets the library tell a Ubisoft-store copy from a
      // Steam purchase that happens to launch Ubisoft Connect.
      storefronts: archive.metadata?.storefronts || [],
      title: archive.title || mapping?.uplay_name || mapping?.steam_name || '',
    },
  };
}

// One entry per product that has a cached achievements archive (schema) and either a spool (unlock
// state) or an install on disk: Ubisoft Connect writes the spool at the first unlock only, and lists
// an installed game at 0/N before that. Multiple Ubisoft users: latest-written spool wins.
module.exports.scan = (options = {}) => {
  _installedUbisoftProducts = null;
  const entries = listSpoolEntries(options.spoolRoot);
  const archiveOptions = options.achievementsRoot ? { achievementsRoot: options.achievementsRoot } : {};
  const byProduct = new Map();
  for (const entry of entries) {
    let archive;
    try {
      archive = resolveAchievementsArchive(entry.appid, archiveOptions);
    } catch (err) {
      debug.log(
        `[${entry.appid}] Ubisoft spool found but no cached achievements archive (${err}) - open the game's achievements page in Ubisoft Connect once to populate it`
      );
      continue;
    }
    const mtimeOf = (p) => {
      try {
        return fs.statSync(p).mtimeMs;
      } catch {
        return 0;
      }
    };
    const prev = byProduct.get(entry.appid);
    if (prev && mtimeOf(prev.data.spoolFilePath) >= mtimeOf(entry.spoolFilePath)) continue;
    byProduct.set(entry.appid, buildScanEntry(entry.appid, archive, entry, null));
  }

  // The registry also lists launcher add-ons and DLC: only a product with an archive is a game here.
  missingArchiveIds = new Set();
  for (const install of installedUbisoftProducts(options.installs)) {
    if (byProduct.has(install.id)) continue;
    let archive;
    try {
      archive = resolveAchievementsArchive(install.id, archiveOptions);
    } catch {
      missingArchiveIds.add(install.id);
      continue;
    }
    byProduct.set(install.id, buildScanEntry(install.id, archive, null, install));
  }
  addAccountGames(byProduct, options);
  return Array.from(byProduct.values());
};

// The "Installed" level: only the products the Ubisoft app's registry lists as installed here.
const keepInstalled = (entries) => entries.filter((entry) => entry && entry.data && entry.data.trustedInstalled === true);

/*
  The Sources level (util/sourceLevels.js): 1 the installed games, 2 every game this PC holds
  achievement data for, 3 that plus the connected account's games. The account is only asked at 3.
*/
module.exports.scanLevel = (level, options = {}) => {
  const wanted = Number(level);
  if (!(wanted > 0)) return [];
  const entries = module.exports.scan({ ...options, account: wanted === 3 });
  return wanted === 1 ? keepInstalled(entries) : entries;
};

/*
  The signed-in Ubisoft account's games (parser/ubisoftAccount.js), read from the cache the main
  process keeps: a product already found here stays one tile and only gains the account's unlocks
  (getAchievements), the others are added with the account's list. The scan never waits on the network.
*/
function addAccountGames(byProduct, options = {}) {
  if (options.account === false || !cacheRoot) return;
  ipcInvoke('ubisoft:account-refresh', { keepExpired: cacheFreshness.keepsExpired() });
  const library = ubisoftAccount.readLibrary(cacheRoot);
  if (!library) return;
  const archiveOptions = options.achievementsRoot ? { achievementsRoot: options.achievementsRoot } : {};
  let added = 0;
  for (const game of library.games) {
    if (byProduct.has(game.productId)) continue;
    let archive = null;
    try {
      archive = resolveAchievementsArchive(game.productId, archiveOptions);
    } catch {
      archive = null;
    }
    missingArchiveIds.delete(game.productId);
    byProduct.set(game.productId, buildAccountEntry(game, archive));
    added += 1;
  }
  if (added) debug.log(`[ubisoft] ${added} game(s) added from the Ubisoft account`);
}

function buildAccountEntry(game, archive) {
  const id = game.productId;
  const gameDir = ubisoftInstallDir(id);
  return {
    appid: officialAppId('ubisoftOfficial', id),
    source: 'Ubisoft Connect',
    data: {
      type: 'ubisoftOfficial',
      uplayId: id,
      gameDir: gameDir && fs.existsSync(gameDir) ? gameDir : null,
      trustedInstalled: isUbisoftProductInstalled(id),
      // The account cache stands in for the save folder: its file moves when the import changes it.
      path: ubisoftAccount.libraryDir(cacheRoot),
      spoolFilePath: null,
      userId: null,
      archivePath: archive ? archive.archivePath : null,
      spec: (archive && archive.spec) || '',
      configBlock: (archive && archive.metadata) || null,
      storefronts: (archive && archive.metadata?.storefronts) || [],
      title: (archive && archive.title) || game.name || '',
      account: true,
    },
  };
}

// The achievement list from the cached archive, its icons extracted once (the renderer shows local paths).
function archiveSchema(appid, lang) {
  const schema = collectSchemaData(appid.data.archivePath);
  const imgDir = ubisoftIconDir(cacheRoot || '', appid.appid);
  fs.mkdirSync(imgDir, { recursive: true });
  const iconPathFor = (id) => {
    if (!schema.imageBuffers.has(id)) return '';
    const iconPath = path.join(imgDir, `${id}.png`);
    if (!fs.existsSync(iconPath)) {
      try {
        fs.writeFileSync(iconPath, schema.imageBuffers.get(id));
      } catch {
        return '';
      }
    }
    return iconPath;
  };
  const language = String(lang || 'english').toLowerCase();
  return schema.ids.map((id) => {
    const iconPath = iconPathFor(id);
    return {
      name: id,
      hidden: 0, // the archive carries no hidden flag; Ubisoft Connect shows all achievements
      displayName: pickLocalizedText(schema, language, id, 'displayName') || `Achievement ${id}`,
      description: pickLocalizedText(schema, language, id, 'description'),
      icon: iconPath,
      icongray: iconPath,
    };
  });
}

// The achievement list from the account when this PC holds no archive for the product.
function accountSchema(uplayId) {
  const game = ubisoftAccount.gameOf(ubisoftAccount.readLibrary(cacheRoot || ''), uplayId);
  if (!game) return [];
  return game.achievements.map((a) => ({
    name: a.id,
    hidden: 0,
    displayName: a.title || `Achievement ${a.id}`,
    description: a.description,
    icon: a.icon,
    icongray: a.icon,
  }));
}

module.exports.getGameData = async (appid, lang) => {
  const data = appid.data || {};
  const list = data.archivePath || !data.account ? archiveSchema(appid, lang) : accountSchema(data.uplayId);
  if (!list.length) throw `Empty Ubisoft achievements list for ${appid.appid}`;

  // Resolve the real identity generically (configurations name → Steam catalog → name lookup) so a
  // Steam-launched Ubisoft title never shows up as "Steam"/"Ubisoft <id>" and future titles get
  // cover art without a per-game asset patch.
  const identity = await resolveIdentity(appid);
  const uplayId = data.uplayId || appid.appid;
  const steamAppId = identity.steamAppId;
  if (identity.method) debug.log(`[${appid.appid}] identity resolved via ${identity.method}${identity.steamAppId ? ` -> Steam ${identity.steamAppId}` : ''}`);
  const displayTitle = cleanTitle(data.title) || identity.title || '';
  // Whatever fills `background` here is raw art (the launcher's own, Ubisoft's catalogue or a
  // community hero), never a pre-darkened Steam page background: the game screen veils it.
  let img = { header: null, background: null, portrait: null, icon: null, overlay: true };
  if (/^\d+$/.test(steamAppId)) {
    let portrait = `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${steamAppId}/library_600x900.jpg`;
    // Modern Steam covers live under a hashed store_item_assets path that cannot be derived from the
    // appid; the guessable URL 404s and the tile stays blank. Recover the real capsule from SteamDB
    // (main-process stealth browser + 30-day disk cache), same as the Steam parser does.
    const steamdbPortrait = await ipcInvoke('get-steamdb-cover', steamAppId);
    if (steamdbPortrait) portrait = steamdbPortrait;
    else if (displayTitle) {
      const sgdbPortrait = await ipcInvoke('get-steamgriddb-cover', displayTitle);
      if (sgdbPortrait) portrait = sgdbPortrait;
    }
    img = {
      header: `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${steamAppId}/header.jpg`,
      background: null,
      portrait,
      icon: null,
      overlay: true,
    };
  } else {
    // No Steam release to borrow art from: use the launcher's own cached images (header/background/
    // icon) when the configurations index names them, then SteamGridDB by title as a last resort.
    try {
      const uplayPath = ubisoftRegistry.launcherDirs()[0];
      const assetsRoot = uplayPath ? path.join(uplayPath, 'cache/assets') : '';
      const gamesRoot = uplayPath ? path.join(uplayPath, 'data/games') : '';
      const meta = data.configBlock || {};
      if (assetsRoot) {
        const imgDir = ubisoftIconDir(cacheRoot || '', appid.appid);
        fs.mkdirSync(imgDir, { recursive: true });
        const copyAsset = (name, sourceRoot, key) => {
          if (!name) return '';
          const src = path.join(sourceRoot, name);
          if (!fs.existsSync(src)) return '';
          const dest = path.join(imgDir, `${key}${path.extname(name) || '.jpg'}`);
          try {
            fs.copyFileSync(src, dest);
            return dest.replace(/\\/g, '/');
          } catch {
            return '';
          }
        };
        img.background = copyAsset(meta.backgroundImage, assetsRoot, 'background');
        img.header = copyAsset(meta.logoImage, assetsRoot, 'header');
        img.icon = copyAsset(meta.iconImage, gamesRoot, 'icon') || copyAsset(meta.iconImage, assetsRoot, 'icon');
      }
    } catch (err) {
      debug.log(`[${appid.appid}] local Ubisoft cover extraction failed => ${err}`);
    }
    /*
      Ubisoft's own catalogue publishes boxart per product id, on its public CDN and under the same
      id the save folder is named with. For a Ubisoft game with no Steam release it is the only
      artwork that is actually OF this game - SteamGridDB below has to be asked by title, which is
      what it falls back to when Ubisoft lists no image.
    */
    if (!img.portrait) {
      const official = uplayCatalogue.artworkFor(uplayId);
      if (official && official.cover) {
        img.portrait = official.cover;
        if (!img.background && official.background) img.background = official.background;
        debug.log(`[${appid.appid}] cover from Ubisoft's own catalogue`);
      }
    }
    if (!img.portrait && displayTitle) {
      const sgdbPortrait = await ipcInvoke('get-steamgriddb-cover', displayTitle);
      if (sgdbPortrait) img.portrait = sgdbPortrait;
    }
  }

  // rarity: Steam global % bridged onto the numeric ids, cached under the (namespaced) appid so the
  // detail view reads it back by game.appid without colliding with a same-numbered Steam game.
  await seedRarityFromSteam(
    appid.appid,
    steamAppId,
    list.map((a) => a.name)
  );

  // A configurations entry can still resolve to a launcher name even after the scan-side filter
  // (e.g. a stale user-data copy of the index). Never surface "Steam"/"Ubisoft Connect" as a title.
  return {
    name: displayTitle || `Ubisoft ${uplayId}`,
    appid: appid.appid,
    steamappid: steamAppId || undefined,
    ubisoftProductId: String(uplayId),
    system: 'uplay',
    img,
    achievement: {
      total: list.length,
      list,
    },
  };
};

// The local spool wins for every achievement it holds (it is written the moment one unlocks); the
// account adds the ones earned on another PC or before this install.
module.exports.getAchievements = (appid) => {
  const local = appid.data.spoolFilePath ? buildUbisoftOfficialSnapshot(readUbisoftSpoolFile(appid.data.spoolFilePath).records) : {};
  const fromAccount = appid.data.uplayId && cacheRoot ? ubisoftAccount.unlocksFor(ubisoftAccount.readLibrary(cacheRoot), appid.data.uplayId) : {};
  return { ...fromAccount, ...local };
};

// True when the copy Ubisoft Connect launches was bought on Steam: the "official Steam games" filter
// must govern it even though the data comes from Ubisoft. Signals: configuration blocks naming Steam,
// or an install registered inside a Steam library (steamapps\common).
const STEAM_LIBRARY_DIR = /[\\/]steamapps[\\/]common[\\/]/i;
module.exports.isSteamPurchase = (data) =>
  (Array.isArray(data?.storefronts) && data.storefronts.includes('steam')) || STEAM_LIBRARY_DIR.test(String(data?.gameDir || ''));

// Split scanned entries into the ones the library shows and the Steam purchases that the "display
// official Steam games" setting governs. Kept here, next to the rule it applies, so the decision is
// testable on its own: discover() only concatenates the result and logs the count.
module.exports.partitionBySteamFilter = (entries, showOfficialSteam) => {
  const list = Array.isArray(entries) ? entries : [];
  if (showOfficialSteam) return { kept: list, hidden: [] };

  const kept = [];
  const hidden = [];
  for (const entry of list) (module.exports.isSteamPurchase(entry?.data) ? hidden : kept).push(entry);
  return { kept, hidden };
};

// Exposed for unit tests (and a future watchdog live watcher).
module.exports.ensureAchievementsArchive = ensureAchievementsArchive;
module.exports.fetchMissingArchives = fetchMissingArchives;
module.exports.archiveFetchPending = () => archiveFetchInFlight;

module.exports._internal = {
  readUbisoftSpoolFile,
  readProductAchievementSpecs,
  ensureAchievementsArchive,
  downloadedArchivesRoot,
  buildUbisoftOfficialSnapshot,
  listSpoolEntries,
  readConfigurationsIndex,
  resolveAchievementsArchive,
  collectSchemaData,
  normalizeSteamAchName,
  isLauncherTitle,
  isPlaceholderTitle,
  cleanTitle,
  specToWords,
  buildNameCandidates,
  resolveIdentity,
  resetIdentityCache,
  parseSteamVdfLibraryFolders,
  parseSteamAppManifest,
  loadLocalSteamLibrary,
  loadLocalSteamInstalls,
  mergeConfigBlocks,
  ubisoftInstallDir,
  matchSteamInstall,
};
