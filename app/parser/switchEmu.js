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
const { APPID_PREFIX } = require('./trophynx.js');

const TYPE = 'switchEmu';
const SOURCE = 'Switch emulator';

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
  return { name: achievement.id, displayName: achievement.name, description: achievement.desc || '', hidden: achievement.hidden ? 1 : 0, icon: '', icongray: '' };
}

// No emulator keeps the game's icon in a plain file: covers and icons come from SteamGridDB.
async function getGameData(data) {
  const def = listOf(data && data.titleId);
  if (!def) throw new Error(`no TrophyNX list for ${data && data.titleId}`);
  const list = def.achievements.map(listEntry);
  return { name: def.name.trim(), appid: appidOf(def.title_id), system: 'switch', img: {}, achievement: { total: list.length, list } };
}

const emulatorsOf = (data) => (Array.isArray(data && data.emulators) ? data.emulators : []);
const saveDirsOf = (data) => (Array.isArray(data && data.saveDirs) ? data.saveDirs : []);

/**
 * The game's state now, every unlock kept for good with the time it was first seen.
 * @param {object} data a record's data
 * @returns {{ def: object, scores: Map, kept: Map<string, number> } | null}
 */
function currentState(data) {
  const def = listOf(data && data.titleId);
  if (!def) return null;
  const titleId = def.title_id.toUpperCase();
  const playtime = saves.playtimeSeconds(titleId, emulatorsOf(data));
  const { scores, newest } = rules.scoreTitle(def, saveDirsOf(data), playtime);
  const met = [...scores].filter(([, result]) => result.met).map(([id]) => id);
  // The emulator keeps no unlock time: dated by the newest save file read when first seen.
  const when = Math.min(nowSeconds(), Math.floor(newest / 1000) || nowSeconds());
  const kept = rules.keepUnlocks(titleId, met, when);
  return { def, scores, kept };
}

// A counter's progress; a flag's value says nothing of how far it is (a 6-mask rule starts at 5).
const PROGRESS_TYPES = new Set(['count', 'sum', 'playtime_hours']);

function progressOf(achievement, result) {
  if (!result || result.met || !(result.target > 1) || !PROGRESS_TYPES.has(achievement.rule && achievement.rule.type)) return {};
  return { CurProgress: Math.max(0, Math.min(result.target, Math.floor(result.value))), MaxProgress: Math.floor(result.target) };
}

async function getAchievements(data) {
  const state = currentState(data);
  if (!state) return [];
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

// What the reuse check watches: every save file, the play time files and the lists copy.
function stateFiles(data) {
  if (!data || !data.titleId) return [];
  const files = saveDirsOf(data).flatMap((dir) => rules.listSaveFiles(dir).map((file) => file.full));
  return [...files, ...saves.playtimeSources(String(data.titleId).toUpperCase(), emulatorsOf(data)), lists.cacheFile(), rules.storeFile()].map((file) => path.resolve(file));
}

module.exports = { TYPE, SOURCE, appidOf, listOf, scan, getGameData, getAchievements, currentState, stateFiles };
