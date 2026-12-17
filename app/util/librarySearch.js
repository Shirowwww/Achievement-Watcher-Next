'use strict';

/*
  Library search: decides whether one tile matches the typed text, and hides it with a class so it
  composes with the collection and installed-only filters. Plain DOM only and no requires: the
  browser test loads this file as text. `filter` is already stripped, trimmed and upper-cased.
*/

const HIDDEN_CLASS = 'search-hidden';

function matches(li, filter) {
  // A loading placeholder is not a game: it stays until the scan replaces it.
  if (!filter || li.querySelector('.game-box.skeleton')) return true;
  const box = li.querySelector('.game-box');
  const title = li.querySelector('.game-box .info .title');
  const name = title ? String(title.textContent || '').toUpperCase() : '';
  // A renamed or translated game is still found by the name it had before.
  const original = title ? String(title.getAttribute('data-original-title') || '').toUpperCase() : '';
  const appid = box ? String(box.getAttribute('data-appid') || '') : '';
  // Numbers also match in the title (e.g. "2" finds "Resident Evil 2"); an exact appid resolves one game.
  return name.includes(filter) || (original !== '' && original.includes(filter)) || appid === filter;
}

function applyToTile(li, filter) {
  const show = matches(li, filter);
  li.classList.toggle(HIDDEN_CLASS, !show);
  return show;
}

function applyToList(list, filter) {
  for (const li of list.children) {
    if (li.tagName === 'LI') applyToTile(li, filter);
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { HIDDEN_CLASS, matches, applyToTile, applyToList };
