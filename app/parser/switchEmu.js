'use strict';

/*
  Switch games played on a PC emulator (Ryujinx, Eden and the rest of the yuzu family), scored with
  TrophyNX's achievement lists: switchEmuSaves.js finds the saves, switchEmuLists.js keeps the lists,
  switchEmuRules.js applies them. A game shows when the emulator has a save of it and TrophyNX a
  list, under the same switch-<TITLEID> id as the TrophyNX source, so a game also played on a
  console stays one entry. Nothing here writes to an emulator's folders.
*/

const path = require('path');
const saves = require('./switchEmuSaves.js');
const lists = require('./switchEmuLists.js');
const rules = require('./switchEmuRules.js');
const playlog = require('./switchEmuPlaylog.js');
const { APPID_PREFIX } = require('./trophynx.js');
const { medalType } = require('./trophyGrade.js');

const TYPE = 'switchEmu';
const SOURCE = 'Switch emulator';

// How the library names each emulator; a portable yuzu-family install does not say which one it is.
const EMULATOR_NAMES = { Ryujinx: 'Ryujinx', eden: 'Eden', citron: 'Citron', sudachi: 'Sudachi', suyu: 'Suyu', yuzu: 'yuzu' };

const appidOf = (titleId) => `${APPID_PREFIX}${String(titleId).toUpperCase()}`;
const nowSeconds = () => Math.floor(Date.now() / 1000);

// The list of a title, or of its base game for an update's or a DLC's own id.
function listOf(titleId, all = lists.allLists()) {
  const id = String(titleId || '').toUpperCase();
  if (all[id]) return all[id];
  const base = /^[0-9A-F]{16}$/.test(id) ? (BigInt(`0x${id}`) & ~0x1fffn).toString(16).padStart(16, '0').toUpperCase() : '';
  return (base && all[base]) || null;
}

function recordOf(titleId, found, emulators) {
  const dirs = found.map((save) => save.dir);
  return {
    appid: appidOf(titleId),
    source: SOURCE,
    data: {
      type: TYPE,
      titleId,
      path: dirs[0] || '',
      saveDirs: dirs,
      saves: found.map(({ dir, profile, emulator, root }) => ({ dir, profile, emulator, root })),
      emulators: emulators.map(({ family, name, dir }) => ({ family, name, dir })),
    },
  };
}

/**
 * One record per game that has a save on an emulator, or an unlock kept from one, and a list.
 * @param {{ extraDirs?: string[], readDirectory?: (dir: string) => void }} [options] extraDirs: Settings > Folders, for portable installs
 */
function scan({ extraDirs = [], readDirectory = () => {} } = {}) {
  const all = lists.allLists();
  const emulators = saves.findEmulators(extraDirs);
  // Listed through the scan's directory memo, so a game's first save moves the scan fingerprint.
  for (const dir of saves.listingDirs(emulators)) readDirectory(dir);
  const byTitle = new Map();
  for (const [titleId, found] of saves.findSaves(extraDirs, emulators)) {
    const def = listOf(titleId, all);
    if (!def) continue;
    const id = def.title_id.toUpperCase();
    byTitle.set(id, [...(byTitle.get(id) || []), ...found]);
  }
  for (const titleId of rules.keptTitles()) if (!byTitle.has(titleId) && all[titleId]) byTitle.set(titleId, []);
  return [...byTitle].map(([titleId, found]) => recordOf(titleId, found, emulators));
}

function listEntry(achievement) {
  return { name: achievement.id, displayName: achievement.name, description: achievement.desc || '', hidden: achievement.hidden ? 1 : 0, icon: '', icongray: '', type: medalType(rules.tierOf(achievement)) };
}

const emulatorsOf = (data) => (Array.isArray(data && data.emulators) ? data.emulators : []);
const saveDirsOf = (data) => (Array.isArray(data && data.saveDirs) ? data.saveDirs : []);
// A record written before saves carried their profile reads as one profile.
const savesOf = (data) => (Array.isArray(data && data.saves) ? data.saves : saveDirsOf(data).map((dir) => ({ dir, profile: '', emulator: '', root: '' })));

// The emulators holding a save of this game, by the names the library shows.
function emulatorNamesOf(data) {
  const names = savesOf(data).map((save) => EMULATOR_NAMES[save.emulator]).filter(Boolean);
  return [...new Set(names)];
}

// No emulator keeps the game's icon in a plain file: covers and icons come from SteamGridDB.
async function getGameData(data) {
  const def = listOf(data && data.titleId);
  if (!def) throw new Error(`no TrophyNX list for ${data && data.titleId}`);
  const list = def.achievements.map(listEntry);
  return {
    name: def.name.trim(),
    appid: appidOf(def.title_id),
    system: 'switch',
    img: {},
    emulatorNames: emulatorNamesOf(data),
    achievement: { total: list.length, list },
  };
}

const familyOf = (save) => (save.emulator === 'Ryujinx' ? 'ryujinx' : 'yuzu');

/*
  Two people on one PC each play on their own emulator profile. Per emulator, AW follows the profile
  whose save of this game was written last (whoever plays it now), with the device saves all
  profiles share; emulators add up, so one person on Ryujinx and Eden stays one game. Unlocks are
  kept per profile (switchEmuRules.js), so another profile's never join this one's.
*/
function followedOf(data) {
  const byRoot = new Map();
  for (const save of savesOf(data)) byRoot.set(save.root, [...(byRoot.get(save.root) || []), save]);
  const dirs = [];
  const keys = new Set();
  for (const group of byRoot.values()) {
    const device = group.filter((save) => save.profile === 'device');
    const users = group.filter((save) => save.profile !== 'device').map((save) => ({ save, newest: rules.newestWrite(save.dir) }));
    const latest = users.reduce((best, entry) => (!best || entry.newest > best.newest ? entry : best), null);
    const own = latest ? users.filter((entry) => entry.save.profile === latest.save.profile).map((entry) => entry.save) : [];
    dirs.push(...own.map((save) => save.dir), ...device.map((save) => save.dir));
    keys.add(latest ? (latest.save.profile ? `${familyOf(latest.save)}:${latest.save.profile}` : '') : 'device');
  }
  return { dirs, keys: [...keys].sort() };
}

/**
 * A list scored now on the saves given, what is met kept for good under `id` and `keys`.
 * @param {object} def a checked list
 * @param {{ id: string, saves: any[], playtime: number, emulators: object[], keys: string[], keep: boolean }} from
 *   saves as switchEmuRules.scoreTitle takes them, playtime in seconds, emulators as switchEmuPlaylog.observe does
 */
function scoreState(def, { id, saves: found, playtime, emulators, keys, keep }) {
  playlog.observe(id, emulators);
  const { scores, newest } = rules.scoreTitle(def, found, playtime, playlog.statsOf(id));
  const met = [...scores].filter(([, result]) => result.met).map(([name]) => name);
  // A save keeps no unlock time: dated by the newest save file read when first seen.
  const when = Math.min(nowSeconds(), Math.floor(newest / 1000) || nowSeconds());
  const kept = keep ? rules.keepUnlocks(id, met, when, keys) : rules.keptUnlocks(id, keys);
  return { def, scores, kept, keys };
}

/**
 * The game's state now for the profiles followed, every unlock kept for good with the time it was
 * first seen. Reading it also adds the launches and days the emulators recorded since the last look.
 * @param {object} data a record's data
 * @param {{ dirs: string[], keys: string[] }} [followed] followedOf(data), when the caller has it
 * @param {{ keep?: boolean }} [options] false only looks: nothing met now is kept
 * @returns {{ def: object, scores: Map, kept: Map<string, number>, keys: string[] } | null}
 */
function currentState(data, followed = followedOf(data), { keep = true } = {}) {
  const def = listOf(data && data.titleId);
  if (!def) return null;
  const titleId = def.title_id.toUpperCase();
  const emulators = emulatorsOf(data);
  return scoreState(def, { id: titleId, saves: followed.dirs, playtime: saves.playtimeSeconds(titleId, emulators), emulators, keys: followed.keys, keep });
}

// A counter's progress; a flag's value says nothing of how far it is (a 6-mask rule starts at 5).
const PROGRESS_TYPES = new Set(['count', 'sum', 'playtime_hours', ...Object.keys(rules.PLAYLOG_VALUES)]);

function progressOf(achievement, result) {
  if (!result || result.met || !(result.target > 1) || !PROGRESS_TYPES.has(achievement.rule && achievement.rule.type)) return {};
  return { CurProgress: Math.max(0, Math.min(result.target, Math.floor(result.value))), MaxProgress: Math.floor(result.target) };
}

// The counters of what is still locked in a currentState, { id, current, max }.
function countersOf(state) {
  return state.def.achievements.flatMap((achievement) => {
    const { CurProgress, MaxProgress } = state.kept.has(achievement.id) ? {} : progressOf(achievement, state.scores.get(achievement.id));
    return MaxProgress ? [{ id: achievement.id, current: CurProgress, max: MaxProgress }] : [];
  });
}

// A state as the library reads unlocks: what is kept, then the counters of what is locked.
function unlocksOf(state) {
  const out = [];
  for (const achievement of state.def.achievements) {
    const time = state.kept.get(achievement.id);
    if (time !== undefined) out.push({ id: achievement.id, achieved: true, earned_time: time });
    else {
      const progress = progressOf(achievement, state.scores.get(achievement.id));
      if (progress.MaxProgress) out.push({ id: achievement.id, achieved: false, earned_time: 0, ...progress });
    }
  }
  return out;
}

async function getAchievements(data) {
  const state = currentState(data);
  return state ? unlocksOf(state) : [];
}

// What the reuse check watches: every save file, the play time files and the lists copy.
function stateFiles(data) {
  if (!data || !data.titleId) return [];
  const files = saveDirsOf(data).flatMap((dir) => rules.listSaveFiles(dir).map((file) => file.full));
  return [...files, ...saves.playtimeSources(String(data.titleId).toUpperCase(), emulatorsOf(data)), lists.cacheFile(), rules.storeFile()].map((file) => path.resolve(file));
}

module.exports = { TYPE, SOURCE, appidOf, listOf, scan, getGameData, getAchievements, currentState, scoreState, countersOf, unlocksOf, listEntry, followedOf, emulatorNamesOf, stateFiles };
