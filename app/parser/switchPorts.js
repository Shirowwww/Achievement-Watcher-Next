'use strict';

/*
  TrophyNX's achievement lists for Switch games recompiled for PC: a port writes the console's own
  save, so the list that scores an emulator's save (switchEmu.js) scores the port's too. The port
  keeps its card, under RecompLauncher or PC Port; `attach` adds to its record which list is its
  game's and where its saves can sit. A port with achievements of its own shows those unless the
  player picks TrophyNX's (achievementListChoice.js). The library and the Watchdog both read this.
*/

const fs = require('fs');
const path = require('path');
const { normalizeTitle } = require('../util/crossSchemaUnlocks.js');
const { pathKey } = require('../util/winHosts.js');
const recompLauncher = require('../util/recompLauncher.js');
const switchEmu = require('./switchEmu.js');
const lists = require('./switchEmuLists.js');
const rules = require('./switchEmuRules.js');
const playlog = require('./switchEmuPlaylog.js');
const recompPorts = require('./recompPorts.js');
const recompAchievements = require('./recompAchievements.js');
const { saveRoots, findSaves } = require('./switchPortSaves.js');
const listChoice = require('./achievementListChoice.js');

const CONSOLE = 'Nintendo Switch';
const TITLE_ID = /^[0-9A-F]{16}$/i;
const LIST_NAME = 'TrophyNX';
// A port has no profiles: its unlocks are kept under this one key.
const PROFILE_KEYS = ['port'];

const dataOf = (record) => (record && record.data) || {};
const isPort = (record) => dataOf(record).type === recompPorts.TYPE && Boolean(dataOf(record).port);
const isLaunched = (record) => dataOf(record).type === recompAchievements.TYPE && Boolean(dataOf(record).installRoot) && !recompAchievements.isPartOfInstall(record.data);
const rootOf = (record) => (isPort(record) ? record.data.root : record.data.installRoot) || '';
const manifestAt = (root) => (root && recompLauncher.manifestOf(root)) || {};
const asList = (value) => (Array.isArray(value) ? value : []);

// Whether the port shows achievements without TrophyNX: built into it, or in RecompLauncher's own lists.
function hasOwnList(record) {
  if (isPort(record)) return recompPorts.hasOwnList(record.data);
  return recompAchievements.listsAchievements(dataOf(record));
}

// Only lists read from a save: play time alone would make a list of locked rows.
const usable = (def) => Boolean(def) && asList(def.save_files).length > 0;

// normalized game name -> its list; a name two lists share is left out.
function listsByName(all) {
  const byName = new Map();
  for (const def of Object.values(all).filter(usable)) {
    const name = normalizeTitle(def.name);
    byName.set(name, byName.has(name) ? null : def);
  }
  return byName;
}

// The one list the title ids of the port's manifest name: the game it asks a dump of, its update sharing the list.
function listByManifest(manifest) {
  const ids = asList(manifest.inputs)
    .flatMap((input) => asList(input && input.check && input.check.ids))
    .filter((id) => TITLE_ID.test(id));
  const found = new Set(ids.map((id) => switchEmu.listOf(id)).filter(usable));
  return found.size === 1 ? [...found][0] : null;
}

function isSwitchGame(record, root) {
  const data = dataOf(record);
  return data.console === CONSOLE || recompLauncher.manifestConsole(root) === CONSOLE || recompLauncher.portedOrigin(data.dataDir, data.game) === 'switch';
}

function listByName(record, root, names, byName) {
  if (!isSwitchGame(record, root)) return null;
  const data = dataOf(record);
  const candidates = [...names, data.dataDir ? recompLauncher.portedGame(data.dataDir, data.game) : '', data.name];
  for (const name of candidates) {
    const def = name && byName.get(normalizeTitle(name));
    if (def) return def;
  }
  return null;
}

// The entries of recompPortTable.js this install is: the record's own, else what its program says.
function tableEntries(record, root) {
  if (isPort(record)) return [recompPorts.portById(record.data.port)].filter(Boolean);
  return recompPorts.detectAll(root).map((found) => recompPorts.portById(found.port));
}

function listAndSaves(record, byName) {
  const root = rootOf(record);
  const known = tableEntries(record, root).filter((port) => port.switchTitle);
  const manifest = manifestAt(root);
  const def =
    listByManifest(manifest) ||
    known.map((port) => switchEmu.listOf(port.switchTitle)).find(usable) ||
    listByName(record, root, known.map((port) => port.detailsTitle), byName);
  if (!def) return null;
  const named = [...asList(manifest.saves).filter((value) => typeof value === 'string'), ...known.flatMap((port) => port.gameSaves || [])];
  return { titleId: def.title_id.toUpperCase(), ...saveRoots(root, named) };
}

/**
 * The records with TrophyNX's list named on every Switch port that has one, and without the ports
 * that then have nothing to show. A record that cannot be examined stays as it is.
 * @param {object[]} records the library's, any source
 * @param {{ enabled?: boolean, log?: (line: string) => void }} [options] enabled: the Switch emulator source is on
 */
function attach(records, { enabled = true, log = () => {} } = {}) {
  let byName = null;
  const named = records.map((record) => {
    if (!enabled || !(isPort(record) || isLaunched(record))) return record;
    try {
      if (!byName) byName = listsByName(lists.allLists());
      const trophynx = byName.size > 0 ? listAndSaves(record, byName) : null;
      return trophynx ? { ...record, data: { ...record.data, trophynx } } : record;
    } catch (err) {
      log(`[switchports] ${record.appid} could not be matched with a TrophyNX list: ${err.message || err}`);
      return record;
    }
  });
  return named.filter((record) => !isPort(record) || record.data.trophynx || hasOwnList(record));
}

const contains = (folder, dir) => dir === folder || dir.startsWith(folder + path.sep);

// The ports without achievements of their own that RecompLauncher installed: its card, with the settings made on it, stands for them.
function withoutLaunchedPorts(records, launched) {
  const installs = launched.map((record) => dataOf(record).installRoot).filter(Boolean).map((root) => pathKey(root));
  return records.filter((record) => !isPort(record) || !record.data.root || hasOwnList(record) || !installs.some((root) => contains(root, pathKey(record.data.root))));
}

const storeId = rules.portId;

/**
 * Whether the card shows TrophyNX's list now. With no choice made, a port's own achievements come
 * first, unless the card already kept some of TrophyNX's: an update adding a list takes none away.
 */
function isActive(record) {
  if (!dataOf(record).trophynx || !switchEmu.listOf(record.data.trophynx.titleId)) return false;
  if (!hasOwnList(record)) return true;
  const chosen = listChoice.get(record.appid);
  return chosen ? chosen === listChoice.TROPHYNX : keptUnlocks(record.appid).size > 0;
}

/**
 * The port's TrophyNX state on its saves as they are now, as switchEmu.currentState answers.
 * @param {object} record a record `attach` named a list on
 * @param {{ playtime: number, lastplayed: number }} played what AW counted for the card, in seconds
 * @param {{ keep?: boolean }} [options] false only looks: nothing met now is kept
 */
function currentState(record, played, { keep = true } = {}) {
  const { titleId, roots } = record.data.trophynx;
  const def = switchEmu.listOf(titleId);
  if (!def) return null;
  const id = storeId(record.appid);
  const playtime = Math.max(0, Number(played && played.playtime) || 0);
  const at = (Number(played && played.lastplayed) || 0) * 1000;
  const counted = { family: 'aw', key: playlog.ownRoot(id), table: { seconds: new Map([[id, playtime]]), at } };
  return switchEmu.scoreState(def, { id, saves: findSaves(def, roots), playtime, emulators: [counted], keys: PROFILE_KEYS, keep });
}

// What the card kept of TrophyNX's list so far, without reading its saves: id -> unix seconds.
const keptUnlocks = (appid) => rules.keptUnlocks(storeId(appid), PROFILE_KEYS);

// A card another one replaces (a port that gained achievements of its own) hands its choice, unlocks and launches over, once.
function carryOver(fromAppid, toAppid) {
  playlog.copyGame(storeId(fromAppid), storeId(toAppid));
  if (!rules.copyUnlocks(storeId(fromAppid), storeId(toAppid))) return;
  if (!listChoice.get(toAppid)) listChoice.set(toAppid, listChoice.get(fromAppid));
}

// The card its own reader made, with TrophyNX's list in place when that one shows (`listName` names it). `listChoice` is there when both can be picked.
function withList(game, record) {
  if (!isActive(record)) return dataOf(record).trophynx && hasOwnList(record) ? { ...game, listChoice: listChoice.OWN } : game;
  const def = switchEmu.listOf(record.data.trophynx.titleId);
  const list = def.achievements.map(switchEmu.listEntry);
  const card = { ...game, console: game.console || CONSOLE, detailsTitle: game.detailsTitle || def.name.trim(), listName: LIST_NAME, achievement: { total: list.length, list } };
  // Said of the port's own list: none to find, or pictures still owed.
  delete card.emptyCheckedAt;
  delete card.artPending;
  if (hasOwnList(record)) card.listChoice = listChoice.TROPHYNX;
  return card;
}

async function getAchievements(record) {
  const played = require('./playtime.js').readSync(record.appid);
  const state = currentState(record, played);
  return state ? switchEmu.unlocksOf(state) : [];
}

// The folders the card's unlocks are read from while TrophyNX's list shows: those holding a save,
// else the ones one would appear in. null when the port's own list shows.
function saveFolders(record) {
  if (!isActive(record)) return null;
  const { titleId, roots } = record.data.trophynx;
  const def = switchEmu.listOf(titleId);
  const holding = roots.filter((root) => findSaves(def, [root]).length > 0);
  return (holding.length > 0 ? holding : roots.filter((root) => fs.existsSync(root))).map((dir) => ({ source: LIST_NAME, path: dir }));
}

// What the reuse check watches: the saves, the folders one can appear in, and what decides the list shown.
function stateFiles(record) {
  const trophynx = dataOf(record).trophynx;
  if (!trophynx) return [];
  const def = switchEmu.listOf(trophynx.titleId);
  const saved = def ? findSaves(def, trophynx.roots).flat().map((file) => file.full) : [];
  return [...saved, ...trophynx.roots, lists.cacheFile(), rules.storeFile(), listChoice.file()].map((file) => path.resolve(file));
}

module.exports = { LIST_NAME, attach, withoutLaunchedPorts, hasOwnList, isActive, currentState, keptUnlocks, carryOver, withList, getAchievements, saveFolders, stateFiles };
