'use strict';

/*
  The per-game list behind the library stats' "Tracked playtime" tile. The tile's total is summed
  from these same entries, so the list and the total can never disagree.
*/

const PLAYTIME_SORT_KEYS = ['playtime', 'name', 'lastPlayed'];

// One row for a game with tracked time, or null: an unreadable counter counts as never played.
function playtimeEntryOf(game, { readPlaytime, titleOf }) {
  if (!game) return null;
  let counters = null;
  try {
    counters = readPlaytime(game.appid);
  } catch {
    counters = null;
  }
  const seconds = Number(counters && counters.playtime) || 0;
  if (seconds <= 0) return null;
  const lastPlayed = Number(counters.lastplayed) || 0;
  const name = String((typeof titleOf === 'function' && titleOf(game)) || game.appid || '');
  return { appid: String(game.appid), name, seconds, lastPlayed: lastPlayed > 0 ? lastPlayed : 0 };
}

function buildPlaytimeList(games, options) {
  return (Array.isArray(games) ? games : []).map((game) => playtimeEntryOf(game, options)).filter(Boolean);
}

function playtimeTotals(entries) {
  const list = Array.isArray(entries) ? entries : [];
  return { seconds: list.reduce((sum, entry) => sum + entry.seconds, 0), played: list.length };
}

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }) || a.appid.localeCompare(b.appid);

// A game with no known last session stays at the bottom in both directions.
function sortPlaytimeList(entries, key = 'playtime', ascending = false) {
  const column = PLAYTIME_SORT_KEYS.includes(key) ? key : 'playtime';
  return [...(Array.isArray(entries) ? entries : [])].sort((a, b) => {
    if (column === 'name') return ascending ? byName(a, b) : -byName(a, b);
    if (column === 'lastPlayed' && (a.lastPlayed > 0) !== (b.lastPlayed > 0)) return a.lastPlayed > 0 ? -1 : 1;
    const field = column === 'lastPlayed' ? 'lastPlayed' : 'seconds';
    const diff = a[field] - b[field];
    return (ascending ? diff : -diff) || byName(a, b);
  });
}

// Case and accents do not matter, so "pokemon" finds "Pokémon".
function foldText(text) {
  return String(text || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase();
}

function filterPlaytimeList(entries, query) {
  const list = Array.isArray(entries) ? entries : [];
  const needle = foldText(query).trim();
  return needle ? list.filter((entry) => foldText(entry.name).includes(needle)) : list.slice();
}

// The same column flips its order; another one starts with its natural order (names A to Z, the rest high to low).
function nextPlaytimeSort(current, key) {
  if (current && current.key === key) return { key, ascending: !current.ascending };
  return { key, ascending: key === 'name' };
}

module.exports = { PLAYTIME_SORT_KEYS, playtimeEntryOf, buildPlaytimeList, playtimeTotals, sortPlaytimeList, filterPlaytimeList, nextPlaytimeSort };
