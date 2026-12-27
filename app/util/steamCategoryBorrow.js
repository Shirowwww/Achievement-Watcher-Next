'use strict';

/*
  GOG, Ubisoft and Epic publish no DLC grouping for their achievements; Steam does (its achievement
  sets, or SteamHunters groups, already in the Steam schema as `category`). This borrows those labels
  for the same game sold elsewhere. An achievement is matched by api name, then by title, and the
  labels are only taken when most of the store's list is found on Steam: two games sharing one
  achievement title must not hand each other a DLC label.
*/

const MIN_SHARED = 0.8;

function titleKey(value) {
  return String(value || '')
    .replace(/[™℠]/g, '') // NFKD would spell them out as letters
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function apiKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase();
}

// Entries by a key; a key two entries share points at neither.
function uniqueBy(entries, key) {
  const index = new Map();
  entries.forEach((entry, at) => {
    const value = entry ? key(entry, at) : '';
    if (value) index.set(value, index.has(value) ? -1 : at);
  });
  return index;
}

/*
  Rounds from the strongest evidence down (api name, title with its text, title alone, then the
  English title when Steam's list is in another language), each pairing an entry once on both sides.
*/
function pairEntries(list, steamList, englishSteamList) {
  const english = new Map((englishSteamList || []).filter(Boolean).map((entry) => [apiKey(entry.name), entry]));
  const englishOf = (entry) => english.get(apiKey(entry.name)) || {};
  const rounds = [
    [(entry) => apiKey(entry.name), (entry) => apiKey(entry.name)],
    [(entry) => titleKey(entry.displayName) && `${titleKey(entry.displayName)}|${titleKey(entry.description)}`, (entry) => titleKey(entry.displayName) && `${titleKey(entry.displayName)}|${titleKey(entry.description)}`],
    [(entry) => titleKey(entry.displayName), (entry) => titleKey(entry.displayName)],
    [(entry) => titleKey(entry.displayName), (entry) => titleKey(englishOf(entry).displayName)],
  ];
  const matches = list.map(() => null);
  const used = new Set();
  for (const [localKey, steamKey] of rounds) {
    const theirs = uniqueBy(steamList, steamKey);
    uniqueBy(list, localKey).forEach((at, value) => {
      const other = theirs.get(value);
      if (at < 0 || other === undefined || other < 0 || matches[at] || used.has(other)) return;
      matches[at] = steamList[other];
      used.add(other);
    });
  }
  return matches;
}

// Each entry's twin in the Steam list (null for one without), or null when too few are found to be the same game.
function matchEntries(list, steamList, { englishSteamList = null } = {}) {
  const matches = pairEntries(list, steamList, englishSteamList);
  return matches.filter(Boolean).length < list.length * MIN_SHARED ? null : matches;
}

/**
 * @param {Array<{name?: string, displayName?: string, description?: string, category?: string}>} list the store's achievements
 * @param {Array<{name?: string, displayName?: string, description?: string, category?: string}>} steamList the same game's Steam schema
 * @param {{ englishSteamList?: object[] }} [options] Steam's English list, when `steamList` is in another language
 * @returns {Array<object>|null} a new list with the borrowed labels, or null when nothing can be borrowed safely
 */
function borrowCategories(list, steamList, { englishSteamList = null } = {}) {
  if (!Array.isArray(list) || list.length === 0 || !Array.isArray(steamList) || steamList.length === 0) return null;
  if (!steamList.some((entry) => entry && entry.category)) return null;

  const matches = matchEntries(list, steamList, { englishSteamList });
  if (!matches) return null;
  if (!matches.some((match, index) => match && match.category && !(list[index] && list[index].category))) return null;

  return list.map((entry, index) => {
    const label = matches[index] && matches[index].category;
    return entry && label && !entry.category ? { ...entry, category: label } : entry;
  });
}

module.exports = { borrowCategories, matchEntries, MIN_SHARED };
