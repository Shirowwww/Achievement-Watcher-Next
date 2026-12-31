'use strict';

/*
  Recomp Achievements, RecompLauncher's own achievements for the recomps it installs, read offline
  and read only from the launcher's data folder (src-tauri/src/ach.rs in elripalda/RecompLauncher):

    achievements/store.json            every unlock, saved there first: { unlocks: [{ game, id, at, test, ... }],
                                       native: { <game>: [{ id, title, description, gamerscore }] }, alias, mine }
    achievements/lists/<game>.json     the website's list, kept for offline play (format 1, docs/SPEC.md
                                       of elripalda/RecompAchievements): { game, console, source, achievements:
                                       [{ id, title, description, points, type, icon }] }
    achievements/dev-lists/<game>.json a developer's list, which wins over the website's

  <game> is the launcher's id: an install's key in library.json, "<recomp>--<game>" for one game of a
  recomp holding several, or a listing's id that store.alias gives to a copy the player added. An
  achievement's `icon` is a built-in name the launcher draws or a picture uploaded to its website;
  the pictures AW shows come from recompAchievementArt.js's cache. Reading is synchronous and
  dependency-free past node, so the Watchdog loads it through sharedAppModule.
*/

const fs = require('fs');
const path = require('path');
const recompLauncher = require(path.join(__dirname, '..', 'util', 'recompLauncher.js'));
const { pathKey } = require(path.join(__dirname, '..', 'util', 'winHosts.js'));
const sourceIdentity = require(path.join(__dirname, '..', 'util', 'sourceIdentity.js'));
const art = require(path.join(__dirname, 'recompAchievementArt.js'));
const { achievementType } = require(path.join(__dirname, '..', 'util', 'retroAchievementsStatus.js'));
const { medalOf, medalType } = require(path.join(__dirname, 'trophyGrade.js'));
const { normalizeTitle, indexByTitle } = require(path.join(__dirname, '..', 'util', 'crossSchemaUnlocks.js'));

const SOURCE = 'RecompLauncher';
const TYPE = 'recomplauncher';
const ACH_DIR = 'achievements';
const STORE_FILE = 'store.json';
const LIST_DIRS = ['dev-lists', 'lists'];
// One game of a recomp holding several is "<recomp>--<game>" (games.rs SEP).
const GAME_SEP = '--';
// From here an id was added by a list's maker, not sent by the game (ach.rs X360_ADDED_FROM).
const ADDED_FROM = 100001;
const MAX_STORE_BYTES = 32 * 1024 * 1024;
const MAX_LIST_BYTES = 4 * 1024 * 1024;
const MAX_ACHIEVEMENTS = 2000;
const MAX_TEXT = 500;
const UNSAFE_ID = /[^A-Za-z0-9._-]/g;

// The console codes of the list format, named as the game page and the PC Port badge read them.
const CONSOLES = {
  n64: 'Nintendo 64',
  snes: 'SNES/Super Famicom',
  gb: 'Game Boy',
  gba: 'Game Boy Advance',
  psx: 'PlayStation',
  ps2: 'PlayStation 2',
  ps3: 'PlayStation 3',
  dc: 'Dreamcast',
  xbox: 'Xbox',
  x360: 'Xbox 360',
  // Codes ports already send in their hello and lists the spec has yet to add (xcx-recomp: switch).
  nes: 'NES',
  gc: 'GameCube',
  wii: 'Wii',
  wiiu: 'Wii U',
  switch: 'Nintendo Switch',
  nds: 'Nintendo DS',
  '3ds': 'Nintendo 3DS',
  ps4: 'PlayStation 4',
  ps5: 'PlayStation 5',
  psp: 'PSP',
};

// The ported console: the one the install's manifest asks a dump of, else the list's code, else the
// store's. A list can carry a copied code (xcx-recomp's native list says x360), the dump the player owns cannot.
const consoleNamed = (code) => (Object.hasOwn(CONSOLES, code) ? CONSOLES[code] : '');
const consoleOf = (list, root, { dataDir, game }) =>
  (root ? recompLauncher.manifestConsole(root) : '') || consoleNamed(text(list && list.console).toLowerCase()) || consoleNamed(recompLauncher.portedOrigin(dataDir, game));

let debug = { log() {}, warn() {}, error() {} };

function initDebug({ isDev, userDataPath }) {
  debug = new (require(path.join(__dirname, '..', 'util', 'logger.js')))({
    console: isDev || false,
    file: path.join(userDataPath, 'logs/parser.log'),
  });
  art.setLogger(debug);
}

function readJson(file, maxBytes) {
  try {
    if (fs.statSync(file).size > maxBytes) {
      debug.warn(`[recomplauncher] '${file}' is too large to read`);
      return null;
    }
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch (err) {
    if (err && err.code !== 'ENOENT') debug.warn(`[recomplauncher] '${file}' not read: ${err.message || err}`);
    return null;
  }
}

const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);
const text = (value) => (typeof value === 'string' ? value.trim().slice(0, MAX_TEXT) : '');

// The launcher's own number reading (ach.rs num): an integer, a float or a numeric string.
function numberOf(value) {
  const number = typeof value === 'string' && value.trim() ? Number(value.trim()) : value;
  return typeof number === 'number' && Number.isFinite(number) && number >= 0 ? Math.floor(number) : null;
}

// The file name the launcher gives a game's list (ach.rs list_for), '' for an id it would refuse.
const safeId = (game) => String(game || '').replace(UNSAFE_ID, '');

const storeFile = (dataDir) => path.join(dataDir, ACH_DIR, STORE_FILE);

function readStore(dataDir) {
  const store = readJson(storeFile(dataDir), MAX_STORE_BYTES);
  if (!store) return null;
  return {
    unlocks: Array.isArray(store.unlocks) ? store.unlocks.filter(isObject) : [],
    native: isObject(store.native) ? store.native : {},
    alias: isObject(store.alias) ? store.alias : {},
    mine: isObject(store.mine) ? store.mine : {},
  };
}

// The list the launcher would use (ach.rs list_for): a developer's first, then the website's copy.
function readList(dataDir, game) {
  const safe = safeId(game);
  if (!safe) return null;
  for (const dir of LIST_DIRS) {
    const list = readJson(path.join(dataDir, ACH_DIR, dir, `${safe}.json`), MAX_LIST_BYTES);
    if (list && (Array.isArray(list.achievements) || list.source === 'native')) return list;
  }
  return null;
}

/*
  The achievements as the launcher shows them (ach.rs effective): a native list's empty titles come
  from the names the game's runtime sent, and with no list at all those names are the list.
*/
function effectiveEntries(list, names) {
  const named = (Array.isArray(names) ? names : []).filter(isObject);
  const own = (list && Array.isArray(list.achievements) ? list.achievements : []).filter(isObject);
  const rows = own.length > 0 ? own : named;
  const entries = [];
  for (const row of rows.slice(0, MAX_ACHIEVEMENTS)) {
    const id = numberOf(row.id);
    if (id === null) continue;
    const nativeId = numberOf(row.native) ?? id;
    const name = own.length > 0 ? named.find((entry) => numberOf(entry.id) === nativeId) : null;
    const title = text(row.title) || (name ? text(name.title) : '');
    const description = text(row.description) || (name ? text(name.description) : '');
    const icon = own.length > 0 ? text(row.icon) : '';
    if (!entries.some((entry) => entry.id === id)) entries.push({ id, title: title || `Achievement ${id}`, description, icon, points: numberOf(row.points), role: achievementType(row.type), event: text(row.event), native: numberOf(row.native) });
  }
  return entries;
}

// achievement id -> unix seconds of one game's own unlocks, the earliest kept; a maker's test unlocks left out.
function localUnlocks(store, game, { live = false } = {}) {
  const found = new Map();
  for (const unlock of store ? store.unlocks : []) {
    if (unlock.game !== game || unlock.test === true || (live && unlock.earlier === true)) continue;
    const id = numberOf(unlock.id);
    if (id === null) continue;
    const at = numberOf(unlock.at) || 0;
    const known = found.get(id);
    if (known === undefined || known === 0 || (at > 0 && at < known)) found.set(id, at);
  }
  return found;
}

// The account's unlocks the launcher last fetched (store.mine), earned on another PC for example.
function accountUnlocks(store, game) {
  const mine = store && isObject(store.mine[game]) ? store.mine[game] : null;
  const rows = mine && Array.isArray(mine.unlocks) ? mine.unlocks : [];
  const found = new Map();
  for (const row of rows) {
    const id = isObject(row) ? numberOf(row.id) : numberOf(row);
    if (id !== null && !found.has(id)) found.set(id, isObject(row) ? numberOf(row.at) || 0 : 0);
  }
  return found;
}

function folderExists(dir) {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

/*
  The install a game id belongs to: its own record, its recomp's for one game of several, or the copy
  store.alias sends to this listing. { root, name } with root '' when none is installed here.
*/
function installOf(game, installed, alias) {
  const recordOf = (id) => (isObject(installed[id]) ? installed[id] : null);
  const at = (record) => (record && typeof record.path === 'string' && folderExists(record.path) ? path.resolve(record.path) : '');
  const own = recordOf(game);
  if (own) return { root: at(own), name: text(own.name) };
  const cut = game.lastIndexOf(GAME_SEP);
  const recomp = cut > 0 ? recordOf(game.slice(0, cut)) : null;
  if (recomp) {
    const root = at(recomp);
    const sub = game.slice(cut + GAME_SEP.length);
    const manifest = root ? recompLauncher.manifestOf(root) : null;
    const listed = manifest && Array.isArray(manifest.games) ? manifest.games.find((entry) => isObject(entry) && entry.id === sub) : null;
    return { root, name: text(listed && listed.name) || text(recomp.name) };
  }
  const copy = Object.keys(alias).find((custom) => alias[custom] === game && recordOf(custom));
  if (copy) return { root: at(recordOf(copy)), name: text(recordOf(copy).name) };
  return { root: '', name: '' };
}

// The game ids the data folder knows anything about.
function knownGames(dataDir, store) {
  const ids = new Set();
  for (const unlock of store.unlocks) if (typeof unlock.game === 'string' && unlock.game && unlock.test !== true) ids.add(unlock.game);
  for (const game of Object.keys(store.native)) ids.add(game);
  for (const dir of LIST_DIRS) {
    try {
      for (const entry of fs.readdirSync(path.join(dataDir, ACH_DIR, dir), { withFileTypes: true })) {
        if (entry.isFile() && /\.json$/i.test(entry.name)) ids.add(entry.name.slice(0, -'.json'.length));
      }
    } catch {
      /* no lists kept yet */
    }
  }
  return [...ids].filter((id) => safeId(id) === id);
}

const appidOf = (game) => `${TYPE}-${game.toLowerCase()}`;

function gameRecord(dataDir, game, install, consoleName) {
  return {
    appid: appidOf(game),
    source: SOURCE,
    data: {
      type: TYPE,
      dataDir,
      game,
      name: install.name || game,
      console: consoleName,
      installRoot: install.root,
      gameDir: install.root,
      ...(install.root ? { trustedInstalled: true } : {}),
    },
  };
}

const NO_STORE = { unlocks: [], native: {}, alias: {}, mine: {} };

/*
  One record per game with a list of titles, installed here or with an unlock saved, and one per
  install no list covers yet: a list the launcher cached for a game since removed, and never
  played, is no game of the library, an installed port is one even with no achievements.
*/
function gamesIn(dataDir) {
  // No store yet is no unlock; a store that cannot be read is not, or the Watchdog's baseline empties.
  const store = readStore(dataDir) || (fs.existsSync(storeFile(dataDir)) ? null : NO_STORE);
  if (!store) return [];
  const installed = recompLauncher.installedIn(dataDir);
  const records = [];
  for (const game of knownGames(dataDir, store)) {
    const list = readList(dataDir, game);
    if (effectiveEntries(list, store.native[game]).length === 0) continue;
    const install = installOf(game, installed, store.alias);
    if (!install.root && localUnlocks(store, game).size === 0) continue;
    records.push(gameRecord(dataDir, game, install, consoleOf(list, install.root, { dataDir, game })));
  }
  // An install a listed game already stands for (one game of several, a copy the player added) is not another.
  const listedRoots = new Set(records.filter((record) => record.data.installRoot).map((record) => pathKey(record.data.installRoot)));
  for (const game of Object.keys(installed)) {
    if (safeId(game) !== game || records.some((record) => record.data.game === game)) continue;
    const install = installOf(game, installed, store.alias);
    if (!install.root || listedRoots.has(pathKey(install.root))) continue;
    records.push(gameRecord(dataDir, game, install, consoleOf(null, install.root, { dataDir, game })));
    listedRoots.add(pathKey(install.root));
  }
  return records;
}

// Every game RecompLauncher installed or has achievements for, in its data folders, one record per appid.
function scan(where) {
  const seen = new Set();
  const records = [];
  for (const dataDir of recompLauncher.dataFolders(where)) {
    try {
      for (const record of gamesIn(dataDir)) {
        if (seen.has(record.appid)) continue;
        seen.add(record.appid);
        records.push(record);
      }
    } catch (err) {
      debug.warn(`[recomplauncher] '${dataDir}' could not be read: ${err.message || err}`);
    }
  }
  return records;
}

// The folders a record read from the game's own files stands for, none for any other record.
function nativeFolders(record) {
  const data = (record && record.data) || {};
  // A port read with an emulator's format (a shadPS4 fork) names its own install too.
  // The GTA VI card carries a RecompLauncher port's folder after the fold: it must not drop that port first.
  if (String(record && record.source).toLowerCase() === sourceIdentity.SOURCE_LABEL.MERITLINE) return [];
  if (data.type === TYPE || !(sourceIdentity.isRecompSource(record && record.source) || data.installRoot)) return [];
  return [data.gameDir, data.installRoot, data.root].filter((dir) => typeof dir === 'string' && dir).map((dir) => pathKey(dir));
}

const rootKeyOf = (record) => (record.data.installRoot ? pathKey(record.data.installRoot) : '');
const sitsIn = (folders, root) => folders.some((dir) => dir === root || dir.startsWith(root + path.sep));

/*
  The records no console reader already reads: a recomp whose own files AW reads (an Xbox 360 or
  PS3 recomp, a PC Port) keeps that source, which has the icons, every achievement and the real
  scores. `known` are the library's other records.
*/
function withoutNativeDuplicates(records, known) {
  const folders = (Array.isArray(known) ? known : []).flatMap(nativeFolders);
  return records.filter((record) => !rootKeyOf(record) || !sitsIn(folders, rootKeyOf(record)));
}

/*
  `known` with the launcher's own copy noted on each game read from its own files (data.launcherCopy):
  the launcher keeps the unlocks of a file since moved or started over. An install holding several
  games on either side is left alone, nothing says which copy is whose.
*/
function withLauncherCopies(known, records) {
  const roots = records.map(rootKeyOf);
  const folders = known.map(nativeFolders);
  return known.map((record, index) => {
    if (folders[index].length === 0) return record;
    const copies = records.filter((_, i) => roots[i] && sitsIn(folders[index], roots[i]));
    if (copies.length !== 1 || folders.filter((dirs) => sitsIn(dirs, rootKeyOf(copies[0]))).length !== 1) return record;
    const { dataDir, game } = copies[0].data;
    if (isPartOfInstall({ game })) return record;
    return { ...record, data: { ...record.data, launcherCopy: { dataDir, game } } };
  });
}

/*
  { id -> unix seconds } unlocked on this PC; with `account` also the ones the website gave back,
  with `live` only the ones earned while the launcher listened (not those the game already had).
*/
function readUnlocks(data, { account = false, live = false } = {}) {
  const info = isObject(data) ? data : {};
  const store = info.dataDir ? readStore(info.dataDir) : null;
  if (!store) return new Map();
  const found = localUnlocks(store, info.game, { live });
  if (account) for (const [id, at] of accountUnlocks(store, info.game)) if (!found.has(id)) found.set(id, at);
  return found;
}

/*
  The api-name in `list` of one of the launcher's achievements: the name the port sent it under, the
  console's own id, else the one achievement on each side carrying that title. '' when none is sure.
  `consoleIds`: the list is the console's own, numbered by it.
*/
function nameIn(list, { id, entry, titles, ownTitles, isNative, consoleIds }) {
  const has = (name) => name !== '' && list.some((achievement) => String(achievement.name) === name);
  if (entry && has(entry.event)) return entry.event;
  const native = entry && entry.native !== null ? entry.native : isNative && id < ADDED_FROM ? id : null;
  if (consoleIds && native !== null) return has(String(native)) ? String(native) : '';
  const title = entry ? normalizeTitle(entry.title) : '';
  return title && ownTitles.get(title) === id && titles.has(title) ? String(titles.get(title)) : '';
}

/*
  The unlocks the launcher holds for a game read from its own files, under that game's names:
  [{ name, at, sure }], `sure` when the launcher saw it earned, so `at` is its real time.
*/
function copiedUnlocks(copy, achievements, { consoleIds = true } = {}) {
  const info = isObject(copy) ? copy : {};
  const list = Array.isArray(achievements) ? achievements : [];
  const unlocks = readUnlocks(info, { account: true });
  if (unlocks.size === 0 || list.length === 0) return [];
  const seen = readUnlocks(info, { live: true });
  const own = entriesOf(info);
  const shared = {
    titles: indexByTitle(list),
    ownTitles: indexByTitle(own.entries.map((entry) => ({ name: entry.id, displayName: entry.title }))),
    isNative: !own.list || own.list.source === 'native',
    consoleIds,
  };
  return [...unlocks]
    .map(([id, at]) => ({ name: nameIn(list, { ...shared, id, entry: own.entries.find((entry) => entry.id === id) || null }), at: seen.get(id) || at, sure: seen.get(id) > 0 }))
    .filter(({ name }) => name !== '');
}

function getAchievements(data) {
  return [...readUnlocks(data, { account: true })].map(([id, earned_time]) => ({ id: String(id), achieved: true, earned_time }));
}

// The list a record reads and its entries: { list, entries }.
function entriesOf(info) {
  const store = info.dataDir ? readStore(info.dataDir) : null;
  const list = readList(info.dataDir || '', info.game);
  return { list, entries: effectiveEntries(list, store ? store.native[info.game] : null) };
}

// Whether a record has achievements of the launcher's own, a list or names its runtime sent.
const listsAchievements = (data) => entriesOf(isObject(data) ? data : {}).entries.length > 0;

// One game of an install that holds several: its save and list are not the whole install's.
const isPartOfInstall = (data) => String((data && data.game) || '').includes(GAME_SEP);

// The list's console code ('ps3'), else the code of the console name the record carries.
function consoleCodeOf(list, info) {
  const own = text(list && list.console).toLowerCase();
  if (Object.hasOwn(CONSOLES, own)) return own;
  return Object.keys(CONSOLES).find((code) => CONSOLES[code] === info.console) || '';
}

// The launcher's scale is 5, 10, 25 or 50 (docs/SPEC.md), TrophyNX's own cut-offs; without points an achievement keeps no grade.
const gradeOf = ({ points }) => (points > 0 ? { type: medalType(medalOf({ points })) } : {});

// Each achievement shows its cached picture, else the game's icon: the bridge and popups have no fallback of their own.
async function getGameData(data) {
  const info = isObject(data) ? data : {};
  const { entries } = entriesOf(info);
  const pictures = art.picturesFor(String(info.game || ''));
  const img = { header: '', icon: pictures.gameIcon };
  const ported = recompLauncher.portedGame(info.dataDir, info.game);
  const port = ported ? { detailsTitle: ported } : {};
  // An installed port without a list shows as a game with no achievements, not as a broken one.
  if (entries.length === 0 && info.installRoot) {
    return { name: info.name || info.game, ...port, appid: appidOf(String(info.game || '')), console: info.console || '', img, achievement: { total: 0, list: [] }, emptyCheckedAt: Date.now() };
  }
  if (entries.length === 0) throw new Error(`RecompLauncher: no achievement list for '${info.game}'`);
  const list = entries.map((entry) => {
    const icon = pictures.byId.get(String(entry.id)) || pictures.gameIcon;
    return { name: String(entry.id), displayName: entry.title, description: entry.description, hidden: 0, icon, icongray: icon, ...gradeOf(entry), ...(entry.role ? { role: entry.role } : {}) };
  });
  return {
    name: info.name || info.game,
    appid: appidOf(String(info.game || '')),
    console: info.console || '',
    ...port,
    img,
    achievement: { total: list.length, list },
  };
}

/*
  Starts fetching the pictures of a record's achievements into the cache, in the background: the
  next read of the game shows them. Resolves to whether the cache changed; never rejects.
*/
function refreshArt(data, options = {}) {
  const info = isObject(data) ? data : {};
  if (!info.game) return Promise.resolve(false);
  const { list, entries } = entriesOf(info);
  if (entries.length === 0 && !info.installRoot) return Promise.resolve(false);
  return art.refresh({ game: String(info.game), dataDir: info.dataDir, name: info.name, consoleCode: consoleCodeOf(list, info) }, entries, options);
}

// The file a record's pictures are listed in, '' when it has no game id.
const artFile = (data) => (isObject(data) && data.game ? art.artFile(String(data.game)) : '');

// A change in the folder that can hold new unlocks: store.json, or the temporary file renamed over it.
const isStoreName = (name) => /^store\.json(?:\.tmp)?$/i.test(path.basename(String(name || '')));

module.exports = {
  SOURCE,
  TYPE,
  ACH_DIR,
  initDebug,
  scan,
  gamesIn,
  readUnlocks,
  listsAchievements,
  isPartOfInstall,
  getAchievements,
  getGameData,
  withoutNativeDuplicates,
  withLauncherCopies,
  copiedUnlocks,
  isStoreName,
  storeFile,
  refreshArt,
  artFile,
  artPending: art.pending,
  setDataRoot: art.setDataRoot,
  _internal: { effectiveEntries, installOf, readList, readStore, safeId },
};
