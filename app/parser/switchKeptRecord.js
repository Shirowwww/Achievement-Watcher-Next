'use strict';

/*
  What AW Next keeps of a Switch game scored with TrophyNX's lists: its unlocks (switchEmuRules.js)
  and the launches and days it counted (switchEmuPlaylog.js). Every such game shares those two files,
  so a reset takes one game out of them and a restore puts it back. The game's save is never
  touched: what it still proves is kept again at the next read.
*/

const fs = require('fs');
const path = require('path');
const { consoleBaselineDir, baselineFileName } = require('../util/dataLayout.js');
const { REASON } = require('../util/achievementResetTargets.js');
const rules = require('./switchEmuRules.js');
const playlog = require('./switchEmuPlaylog.js');
const listChoice = require('./achievementListChoice.js');

// The prefixes of switchPortsWatch.js and switchEmuWatch.js.
const SWITCH_BASELINES = Object.freeze({ PORT: 'switchports', EMULATOR: 'switchemu' });
const isEmulatorSource = (source) => String(source || '').trim().toLowerCase() === 'switch emulator';
const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const titleIdOf = (appid) => (/^switch-([0-9a-f]{16})$/i.exec(appid) || [])[1] || '';
// A card can stand for both: a port, and the title its emulator save is filed under.
const idsOf = (appid) => [rules.portId(appid), titleIdOf(appid).toUpperCase()].filter(Boolean);

// An unreadable file holds nothing to plan for; a run must not save over it.
function readWhole(file) {
  const store = rules.readJsonStore(file);
  if (!store) throw new Error(`${file} cannot be read`);
  return store;
}

const pick = (map, ids) => Object.fromEntries(ids.filter((id) => isPlainObject(map) && isPlainObject(map[id])).map((id) => [id, map[id]]));

// { unlocks, plays }, each id -> what its file holds of it.
function read(ids, readStore = readWhole) {
  return { unlocks: pick(readStore(rules.storeFile()), ids), plays: pick(readStore(playlog.storeFile()).games, ids) };
}

// The Watchdog's baselines of the game: one for a port, one per set of emulator profiles.
function baselinesOf(appid, userDataPath) {
  const dir = consoleBaselineDir(userDataPath || '');
  const port = baselineFileName(SWITCH_BASELINES.PORT, appid).toLowerCase();
  const title = titleIdOf(appid) ? `${SWITCH_BASELINES.EMULATOR}-title_${titleIdOf(appid)}`.toLowerCase() : '';
  let names = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const isOwn = (name) => name === port || (title && name.startsWith(title) && /^(?:_[0-9a-f]+)?\.json$/.test(name.slice(title.length)));
  return names.filter((name) => isOwn(name.toLowerCase())).map((name) => path.join(dir, name));
}

/**
 * What is kept of this card's game, or null when nothing is.
 * @param {object} game a library game
 * @param {string} userDataPath
 * @returns {{ appid: string, ids: string[], baselines: string[], holdsUnlocks: boolean, pinList: boolean } | null}
 *   holdsUnlocks: unlocks are kept and the card shows them, so clearing them resets it
 */
function find(game, userDataPath) {
  const appid = String((game && game.appid) ?? '');
  if (!appid) return null;
  const { unlocks, plays } = read(idsOf(appid), (file) => rules.readJsonStore(file) || {});
  const baselines = baselinesOf(appid, userDataPath);
  // What an earlier reset emptied is nothing kept.
  const counted = (play) => Boolean(play) && (play.launches > 0 || (Array.isArray(play.days) && play.days.length > 0));
  const ids = idsOf(appid).filter((id) => Object.keys(unlocks[id] || {}).length > 0 || counted(plays[id]));
  if (ids.length === 0 && baselines.length === 0) return null;
  const sources = [game.source, ...(Array.isArray(game.dataPaths) ? game.dataPaths : []).map((entry) => entry && entry.source)];
  const shown = Boolean(game.listName) || sources.some(isEmulatorSource);
  return { appid, ids, baselines, holdsUnlocks: shown && ids.some((id) => rules.keptUnlocks(id).size > 0), pinList: game.listChoice === listChoice.TROPHYNX };
}

/**
 * The sources a reset still cannot clear, once what AW keeps of this game goes: not the save a
 * TrophyNX list is scored on. The console's own TrophyNX record stays blocked.
 */
function stillBlocked(game, record, blocked) {
  if (!record || !record.holdsUnlocks) return blocked;
  return blocked.filter((entry) => entry.reason !== REASON.READ_ONLY || !(game.listName || isEmulatorSource(entry.source)));
}

function write(file, value) {
  if (!rules.writeJsonStore(file, value)) throw new Error(`${file} cannot be written`);
}

// An emptied entry stays behind: without it, the card a port replaced would hand its unlocks over again.
function clear({ appid, ids, pinList }) {
  const unlocks = readWhole(rules.storeFile());
  const held = ids.filter((id) => isPlainObject(unlocks[id]));
  if (held.length > 0) write(rules.storeFile(), { ...unlocks, ...Object.fromEntries(held.map((id) => [id, {}])) });
  playlog.clearGames(ids);
  // The list was shown for the unlocks just cleared: it stays the one shown.
  if (pinList && !listChoice.get(appid)) listChoice.set(appid, listChoice.TROPHYNX);
}

// What read() answered goes back in place of what is kept now.
function putBack({ unlocks, plays }) {
  if (isPlainObject(unlocks)) write(rules.storeFile(), { ...readWhole(rules.storeFile()), ...unlocks });
  if (isPlainObject(plays)) {
    const store = readWhole(playlog.storeFile());
    write(playlog.storeFile(), { ...store, games: { ...(isPlainObject(store.games) ? store.games : {}), ...plays } });
  }
}

module.exports = { SWITCH_BASELINES, find, stillBlocked, read, clear, putBack };
