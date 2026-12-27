'use strict';

const { matchEntries } = require('./steamCategoryBorrow.js');

/*
  What an achievement asks of the player (can be missed, needs other people...), from the tags
  Steam Hunters' members give to Steam achievements. Only the ones worth knowing before playing are
  kept, in the order they are shown; the full list is at steamhunters.com/api/achievement-tags.
*/
const TAG_IDS = {
  missable: [1],
  story: [3, 28],
  choice: [13],
  difficulty: [4, 5],
  multiplayer: [2],
  online: [10],
  collectible: [9],
};

const TAGS = Object.keys(TAG_IDS);

function tagsOf(tagIds) {
  const ids = new Set(Array.isArray(tagIds) ? tagIds : []);
  const found = TAGS.filter((tag) => TAG_IDS[tag].some((id) => ids.has(id)));
  // Playing with others already says it is online.
  return found.includes('multiplayer') ? found.filter((tag) => tag !== 'online') : found;
}

// Steam Hunters' list with the tags kept above, or null when no achievement has one. The texts stay:
// a copy from another store is matched on them.
function taggedList(list) {
  const entries = (Array.isArray(list) ? list : [])
    .filter((entry) => entry && typeof entry.apiName === 'string' && entry.apiName)
    .map((entry) => ({ name: entry.apiName, displayName: String(entry.name || ''), description: String(entry.description || ''), tags: tagsOf(entry.tagIds) }));
  return entries.some((entry) => entry.tags.length) ? entries : null;
}

/**
 * The tags of a game's own list, whatever store or console it comes from.
 * @param {object[]} list the game's achievements, in its own texts
 * @param {object[]|null} tagged what taggedList gave for the same game on Steam
 * @param {{ sameNames?: boolean, localizedList?: object[]|null }} [options] `sameNames`: the list is named
 *   as Steam names it. `localizedList`: Steam's list in the language of `list`, when that is not English.
 * @returns {Map<string, string[]>} achievement name to tags
 */
function tagsForList(list, tagged, { sameNames = false, localizedList = null } = {}) {
  const own = (Array.isArray(list) ? list : []).filter((entry) => entry && entry.name != null);
  const found = new Map();
  if (own.length === 0 || !Array.isArray(tagged)) return found;
  const byName = new Map(tagged.map((entry) => [entry.name, entry.tags]));
  const localized = Array.isArray(localizedList) && localizedList.length > 0 ? localizedList : null;
  const twins = sameNames ? own : matchEntries(own, localized || tagged, { englishSteamList: localized ? tagged : null });
  (twins || []).forEach((twin, at) => {
    const tags = twin && byName.get(String(twin.name));
    if (tags && tags.length) found.set(String(own[at].name), tags);
  });
  return found;
}

// When the game page shows the tags: always, once the achievement is unlocked, or never.
const SHOW_ALL = 'all';
const SHOW_UNLOCKED = 'unlocked';
const SHOW_NEVER = 'off';

const normalizeShow = (value) => (value === SHOW_UNLOCKED || value === SHOW_NEVER ? value : SHOW_ALL);

function tagsShown(show, achieved) {
  const choice = normalizeShow(show);
  return choice === SHOW_ALL || (choice === SHOW_UNLOCKED && Boolean(achieved));
}

const needsOthers = (tags) => tags.includes('multiplayer') || tags.includes('online');

module.exports = { TAGS, taggedList, tagsForList, needsOthers, normalizeShow, tagsShown };
