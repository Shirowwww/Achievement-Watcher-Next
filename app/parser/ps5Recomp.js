'use strict';

/*
  PC ports of PS5 games built with AnyPS5 and its AnyKyty fork (Astro's Playroom, Astro Bot), and
  KytyPS5 builds shipped as a port (Demon's Souls PC). Formats and sources: docs/architecture.md.
  The trophy list and Kyty's own unlock files are read by kytyps5.js; synchronous and
  dependency-free past it, so the Watchdog loads it through sharedAppModule.
*/

const fs = require('fs');
const path = require('path');
const fsProbe = require(path.join(__dirname, '..', 'util', 'fsProbe.js'));
const { readSettledJson } = require(path.join(__dirname, '..', 'util', 'settledJson.js'));
const { hostsFor } = require(path.join(__dirname, '..', 'util', 'winHosts.js'));
const { relocated } = require(path.join(__dirname, '..', 'util', 'movedPath.js'));
const kyty = require(path.join(__dirname, 'kytyps5.js'));

const SOURCE = 'PS5 Recomp';
const TYPE = 'ps5recomp';
const STORE = Object.freeze({ ANYKYTY: 'anykyty', KYTY: 'kyty' });

// AnyPS5 maps /app0 and /_trophy to these folders of the directory the port runs in.
const APP_DIR = 'app0';
const APP_ARCHIVE = 'app0.zar';
const STORE_DIR = '_trophy';
const TROPHY_MODULE = path.join('libs', 'libSceNpTrophy2.prx');
// AstroHybrid's list of /app0 folders read from the dump when no link could be made to it.
const ALIASES_FILE = 'app0-aliases.txt';
// Demon's Souls PC names the dump its KytyPS5 build runs in dspc-game.json ("Dump").
const KYTY_GAME_FILE = 'dspc-game.json';
const MANIFEST = 'recomplauncher.json';
const DATA_DIR = 'recompdata';

const UNLOCK_FILE = /^(\d{1,10})_(\d{1,10})\.txt$/;
const UNLOCK_LINE = /^(\d{1,9}) (\d{1,20})$/;
const TITLE_ID = /^[A-Z]{4}\d{5}$/;
const PACKAGE_FILE = /^trophy\d+\.ucp$/i;
const WINDOWS_ABSOLUTE = /^[a-zA-Z]:[\\/]/;
const SKIP_DIRECTORIES = /^(?:app0|_trophy|_Trophies|_sd|_sd_mem|_PipelineCache|_SaveData|libs|logs|sce_sys|sce_module|anyps5-fonts|recompdata|\.git|node_modules|\$recycle\.bin|windows)$/i;

const BYTE_ORDER_MARK = 0xfeff;
const MAX_TEXT_BYTES = 256 * 1024;
const MAX_UNLOCK_BYTES = 1024 * 1024;
const MAX_DEPTH = 3;
const MAX_DIRECTORIES = 400;
// The unconfigured scan asks about every game folder: a short look below it is enough there.
const QUICK_DEPTH = 2;
const QUICK_DIRECTORIES = 32;

let debug = { log() {}, warn() {}, error() {} };
let readDirectory = fsProbe.readDirectory;

module.exports.initDebug = ({ isDev, userDataPath, listDirectory: reader }) => {
  debug = new (require(path.join(__dirname, '..', 'util', 'logger.js')))({
    console: isDev || false,
    file: path.join(userDataPath, 'logs/parser.log'),
  });
  readDirectory = fsProbe.directoryLister(reader);
};

function readText(file, maxBytes = MAX_TEXT_BYTES) {
  try {
    if (fs.statSync(file).size > maxBytes) return '';
    const text = fs.readFileSync(file, 'utf8');
    return text.charCodeAt(0) === BYTE_ORDER_MARK ? text.slice(1) : text;
  } catch {
    return '';
  }
}

function readJson(file) {
  try {
    const parsed = JSON.parse(readText(file));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

// A path as the port would open it: relative to `base`, a Windows path mapped into its Wine prefix.
function localPath(base, value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return '';
  const host = WINDOWS_ABSOLUTE.test(text) && process.platform !== 'win32' ? hostsFor(base)[0] : null;
  return relocated(path.resolve(base, (host && host.localPath(text)) || text), base);
}

function titleIdOf(gameDir) {
  const param = readJson(path.join(gameDir, 'sce_sys', 'param.json'));
  const id = param && typeof param.titleId === 'string' ? param.titleId.trim().toUpperCase() : '';
  return TITLE_ID.test(id) ? id : '';
}

const hasPackage = (gameDir) => readDirectory(path.join(gameDir, 'sce_sys', 'trophy2')).some((entry) => entry.isFile() && PACKAGE_FILE.test(entry.name));

// The first folder holding the game's param.json and trophy package, with its title id.
function gameOf(candidates) {
  for (const dir of candidates) {
    if (!dir) continue;
    const titleId = titleIdOf(dir);
    if (titleId && hasPackage(dir)) return { listDir: path.resolve(dir), titleId };
  }
  return null;
}

// The dump folder app0-aliases.txt sends /app0 or /app0/sce_sys to ("/app0/<name>=<folder>;...").
function aliasedApp(run) {
  for (const item of readText(path.join(run, ALIASES_FILE)).split(/[;\r\n]+/)) {
    const eq = item.indexOf('=');
    if (eq < 0) continue;
    const guest = item.slice(0, eq).trim().replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    const host = localPath(run, item.slice(eq + 1));
    if (guest === '/app0') return host;
    if (guest === '/app0/sce_sys') return path.dirname(host);
  }
  return '';
}

// A run folder of an AnyPS5 port with trophy support: before the first unlock only its module says so.
const isAnyPs5Run = (run) =>
  (fsProbe.isDirectory(path.join(run, APP_DIR)) || fsProbe.isFile(path.join(run, APP_ARCHIVE))) &&
  (fsProbe.isDirectory(path.join(run, STORE_DIR)) || fsProbe.isFile(path.join(run, TROPHY_MODULE)));

// A KytyPS5 build that keeps trophies (its _Trophies folder, or the name in its binary).
const isKytyRun = (run) => fsProbe.isFile(path.join(run, kyty.EMULATOR_BINARY)) && kyty.emulatorRoot(run) === path.resolve(run);

function kytyDump(run) {
  const game = readJson(path.join(run, KYTY_GAME_FILE));
  return game ? localPath(run, game.Dump) : '';
}

function recordOf(game, installRoot, store) {
  return { appid: `${TYPE}-${game.titleId}`, titleId: game.titleId, installRoot, root: store.root, listDir: game.listDir, stores: [store] };
}

// The game of one run folder, [] when it is not a port's or its list cannot be read.
function detectRun(run, installRoot, dumps = []) {
  if (isAnyPs5Run(run)) {
    const game = gameOf([path.join(run, APP_DIR), aliasedApp(run), ...dumps]);
    if (game) return [recordOf(game, installRoot, { kind: STORE.ANYKYTY, root: run, dir: path.join(run, STORE_DIR) })];
    debug.log(`[ps5recomp] '${run}': AnyPS5 port without a readable sce_sys/param.json and trophy2 package`);
    return [];
  }
  if (isKytyRun(run)) {
    const game = gameOf([kytyDump(run), ...dumps]);
    if (game) return [recordOf(game, installRoot, { kind: STORE.KYTY, root: run, dir: path.join(run, kyty.TROPHY_DIR, game.titleId) })];
    debug.log(`[ps5recomp] '${run}': KytyPS5 build without a known game dump`);
  }
  return [];
}

/*
  A RecompLauncher install: recomplauncher.json at its top names the folder the game runs in
  (folders.game) and the settings file holding the dump path (config[].game_path).
*/
function launcherOf(root) {
  const manifest = readJson(path.join(root, MANIFEST));
  if (!manifest) return null;
  const data = fsProbe.isDirectory(path.join(root, DATA_DIR)) ? path.join(root, DATA_DIR) : root;
  const expand = (value) => (typeof value === 'string' ? localPath(root, value.replace(/\{install\}/g, root).replace(/\{data\}/g, data)) : '');
  const places = (list) => (Array.isArray(list) ? list : [list]).map((place) => expand(place && typeof place === 'object' ? place.path : place)).filter(Boolean);
  const runs = places(manifest.folders && manifest.folders.game);
  const dumps = [];
  for (const config of Array.isArray(manifest.config) ? manifest.config : []) {
    if (!config || config.format !== 'json' || typeof config.game_path !== 'string') continue;
    for (const file of places(config.file)) {
      // The launcher rewrites its settings while running: a half-saved copy is read again.
      const settings = readSettledJson(file);
      if (settings && typeof settings[config.game_path] === 'string') dumps.push(localPath(root, settings[config.game_path]));
    }
  }
  return { runs, dumps };
}

function detect(root) {
  const launcher = launcherOf(root);
  const found = launcher ? launcher.runs.flatMap((run) => detectRun(run, root, launcher.dumps)) : [];
  return found.length > 0 ? found : detectRun(root, root);
}

// One record per game: a second run folder of it (Astro Bot's Run and RunHybrid) adds its store.
function merge(records) {
  const byAppid = new Map();
  for (const record of records) {
    const known = byAppid.get(record.appid);
    if (known) known.stores.push(...record.stores.filter((store) => !known.stores.some((other) => other.dir === store.dir)));
    else byAppid.set(record.appid, { ...record, stores: record.stores.slice() });
  }
  return [...byAppid.values()];
}

// Every port at or below `dir`, a bounded breadth-first walk that never enters a port nor follows a link.
function discover(dir, { maxDepth = MAX_DEPTH, maxDirectories = MAX_DIRECTORIES } = {}) {
  const found = [];
  const queue = [{ dir: path.resolve(String(dir || '')), depth: 0 }];
  let visited = 0;
  while (queue.length && visited++ < maxDirectories) {
    const current = queue.shift();
    try {
      const games = detect(current.dir);
      if (games.length > 0) {
        found.push(...games);
        continue;
      }
      if (current.depth >= maxDepth) continue;
      for (const entry of readDirectory(current.dir)) {
        if (entry.isDirectory() && !SKIP_DIRECTORIES.test(entry.name)) queue.push({ dir: path.join(current.dir, entry.name), depth: current.depth + 1 });
      }
    } catch (err) {
      debug.warn(`[ps5recomp] '${current.dir}' could not be read: ${err && err.message ? err.message : err}`);
    }
  }
  return merge(found);
}

function scan(dir) {
  return discover(dir).map((target) => ({
    appid: target.appid,
    source: SOURCE,
    data: { type: TYPE, ...target, gameDir: target.installRoot, path: target.stores[0].dir, trustedInstalled: true },
  }));
}

// { trophy key -> unix seconds } of AnyPS5's <user>_<label>.txt files, every user merged.
function anyPs5Unlocks(dir) {
  const unlocked = [];
  for (const entry of readDirectory(dir)) {
    const name = entry.isFile() ? entry.name.match(UNLOCK_FILE) : null;
    if (!name) continue;
    const label = parseInt(name[2], 10);
    for (const line of readText(path.join(dir, entry.name), MAX_UNLOCK_BYTES).split('\n')) {
      const row = line.match(UNLOCK_LINE);
      if (row) unlocked.push({ id: kyty.trophyKey(label, parseInt(row[1], 10)), earned_time: kyty.tickToUnixSeconds(row[2]) });
    }
  }
  return unlocked;
}

// { trophy key -> unix seconds } across the game's stores, the earliest known time kept.
function readUnlocks(data) {
  const info = data && typeof data === 'object' ? data : {};
  const merged = new Map();
  for (const store of Array.isArray(info.stores) ? info.stores : []) {
    const rows = store.kind === STORE.KYTY ? kyty.getAchievements({ path: store.dir, root: store.root, gameDir: info.listDir }) : anyPs5Unlocks(String(store.dir || ''));
    for (const { id, earned_time: time } of rows) {
      const previous = merged.get(id);
      if (previous === undefined || previous === 0 || (time > 0 && time < previous)) merged.set(id, time);
    }
  }
  return merged;
}

function getAchievements(data) {
  return [...readUnlocks(data)].map(([id, earned_time]) => ({ id, achieved: true, earned_time }));
}

async function getGameData(data, lang = 'english') {
  const info = data && typeof data === 'object' ? data : {};
  const game = await kyty.getGameData({ titleId: info.titleId, listDir: info.listDir }, lang);
  return { ...game, appid: String(info.appid || game.appid) };
}

module.exports.SOURCE = SOURCE;
module.exports.TYPE = TYPE;
module.exports.detect = detect;
module.exports.discover = discover;
module.exports.scan = scan;
module.exports.readUnlocks = readUnlocks;
module.exports.getAchievements = getAchievements;
module.exports.getGameData = getGameData;
module.exports.isProgressName = (name) => {
  const base = path.basename(String(name || ''));
  return UNLOCK_FILE.test(base) || kyty.UNLOCKS_FILE.test(base);
};
// A folder holding a port, itself or a little below: the unconfigured scan leaves it to this source.
module.exports.isPortFolder = (dir) => discover(dir, { maxDepth: QUICK_DEPTH, maxDirectories: QUICK_DIRECTORIES }).length > 0;
module.exports._internal = { aliasedApp, launcherOf, detectRun, anyPs5Unlocks };
