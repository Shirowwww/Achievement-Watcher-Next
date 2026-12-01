'use strict';

/*
  Which achievement sections the user folded, kept between sessions. A section is a DLC group of a
  game's list ("<appid>|<list id>|<group key>") or a whole list ("list|<list id>"). Pure data: the
  page reads and writes the string in localStorage.
*/

const STORAGE_KEY = 'foldedAchievementSections';
// Insertion order is age, so the oldest entries go first and the stored text cannot grow forever.
const MAX_ENTRIES = 500;

const groupKey = (appid, listId, group) => `${appid}|${listId}|${group}`;
const listKey = (listId) => `list|${listId}`;

function parse(raw) {
  try {
    const list = JSON.parse(raw);
    return new Set(Array.isArray(list) ? list.filter((entry) => typeof entry === 'string') : []);
  } catch {
    return new Set();
  }
}

function serialize(folded) {
  return JSON.stringify([...folded].slice(-MAX_ENTRIES));
}

module.exports = { STORAGE_KEY, MAX_ENTRIES, groupKey, listKey, parse, serialize };
