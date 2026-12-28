'use strict';

// Sorts and filters kept in localStorage. When it is full or refused, a choice lasts until the app closes.
const unsavedChoices = new Map();

function readChoice(key) {
  if (unsavedChoices.has(key)) return unsavedChoices.get(key);
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function saveChoice(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    unsavedChoices.delete(key);
  } catch {
    unsavedChoices.set(key, value);
  }
}

// Single-select, three-state sort: first click selects the intuitive direction, second click
// reverses it, third click clears the sort. Both the criterion and its direction survive restarts.
//   time   = most recent achievement unlock
//   played = most recently played (watchdog last-played timestamp)
function activeSortMode() {
  let mode = readChoice('sortBy');
  if (!['none', 'alpha', 'percent', 'time', 'played'].includes(mode)) {
    // Migrate from the old per-criterion flags (prefer time > percent > alpha), else default alpha.
    if (readChoice('sortByTime') === 'true') mode = 'time';
    else if (readChoice('sortByPercent') === 'false' && readChoice('sortByAlpha') === 'false') mode = 'alpha';
    else mode = 'alpha';
    saveChoice('sortBy', mode);
  }
  return mode;
}

function defaultSortDirection(mode) {
  return mode === 'alpha' ? 'asc' : 'desc';
}

function activeSortDirection(mode) {
  const direction = readChoice('sortDirection');
  return direction === 'asc' || direction === 'desc' ? direction : defaultSortDirection(mode);
}

function oppositeDirection(direction) {
  return direction === 'asc' ? 'desc' : 'asc';
}

function modeForButton(button) {
  if (button.hasClass('alpha')) return 'alpha';
  if (button.hasClass('percentage')) return 'percent';
  if (button.hasClass('played')) return 'played';
  return 'time';
}

// i18n strings come from the active locale (set on window.sortLabelStrings by locale/loader.js); the
// French defaults below are the fallback if a locale loads without a `sort` block.
const SORT_LABEL_FALLBACK = {
  tooltip: { alpha: 'Nom : A → Z', percent: 'Progression', time: 'Date du succès', played: 'Dernière partie' },
  label: {
    alpha: { asc: 'Nom : A → Z', desc: 'Nom : Z → A' },
    percent: { asc: 'Progression : faible → élevée', desc: 'Progression : élevée → faible' },
    time: { asc: 'Succès : ancien → récent', desc: 'Succès : récent → ancien' },
    played: { asc: 'Partie : ancienne → récente', desc: 'Partie : récente → ancienne' },
    rarity: { asc: 'Rareté : plus rare → plus commun', desc: 'Rareté : plus commun → plus rare' },
  },
  action: { reverse: 'cliquer pour inverser', clear: 'cliquer pour enlever le tri' },
  menu: 'Trier',
  none: 'Sans tri',
  reverse: 'Inverser le sens',
};

function sortLabels() {
  return window.sortLabelStrings || SORT_LABEL_FALLBACK;
}

function nextActionLabel(mode, direction) {
  const action = sortLabels().action || SORT_LABEL_FALLBACK.action;
  return direction === defaultSortDirection(mode) ? action.reverse : action.clear;
}

function sortTitle(mode, direction) {
  const labels = sortLabels().label || SORT_LABEL_FALLBACK.label;
  const label = (labels[mode] || {})[direction];
  return label + ' - ' + nextActionLabel(mode, direction);
}

function achievementSortTitle(mode, direction) {
  if (mode === 'percent') {
    const labels = sortLabels().label || SORT_LABEL_FALLBACK.label;
    const rarity = labels.rarity || SORT_LABEL_FALLBACK.label.rarity;
    const action = sortLabels().action || SORT_LABEL_FALLBACK.action;
    return rarity[direction] + ' - ' + (direction === 'asc' ? action.reverse : action.clear);
  }
  return sortTitle(mode, direction);
}

function initialAchievementDirection(mode) {
  return mode === 'percent' ? 'asc' : defaultSortDirection(mode);
}

// The buttons are icon-only, so an idle one is named by the order a click applies; the active one
// carries its full title from applyAchievementSort.
function nameIdleAchievementSorts(root) {
  const labels = sortLabels().label || SORT_LABEL_FALLBACK.label;
  root.find('.header .sort-ach .sort:not(.active)').each(function () {
    const mode = modeForButton($(this));
    const byDirection = (mode === 'percent' ? labels.rarity : labels[mode]) || SORT_LABEL_FALLBACK.label[mode === 'percent' ? 'rarity' : mode];
    const label = byDirection[initialAchievementDirection(mode)];
    $(this).attr('title', label).attr('aria-label', label);
  });
}

// The arrow indicator reflects *default vs reversed* order, not asc/desc - so the first click shows
// the same arrow (default order) on every criterion instead of ▲ for names and ▼ for the rest.
// `defaultDir` lets the achievement panel pass its own initial direction (percent starts ascending).
function paintSortButton(button, mode, direction, defaultDir = defaultSortDirection(mode)) {
  const state = direction === defaultDir ? 'default' : 'reversed';
  button
    .addClass('active direction-' + state)
    .removeClass('direction-' + (state === 'default' ? 'reversed' : 'default'))
    .attr('title', sortTitle(mode, direction))
    .attr('aria-label', sortTitle(mode, direction))
    .attr('aria-pressed', 'true');
}

// Without require (the sort test page has none) the state comes from the script tag of the same file.
const librarySort = (() => {
  try {
    return require('../util/librarySortState.js');
  } catch {
    return window.LibrarySortState;
  }
})();

const SORT_ICONS = { alpha: 'fas fa-font', percent: 'fas fa-percent', time: 'far fa-clock', played: 'fas fa-gamepad', none: 'fas fa-sort' };

function librarySortState() {
  const mode = activeSortMode();
  return librarySort.normalize({ mode, direction: mode === 'none' ? null : activeSortDirection(mode) });
}

function sortMenuText(key) {
  return sortLabels()[key] || SORT_LABEL_FALLBACK[key];
}

// The checked row and the button say the direction; the other rows name their criterion only.
function sortStateLabel(state) {
  if (state.mode === 'none') return sortMenuText('none');
  const labels = sortLabels().label || SORT_LABEL_FALLBACK.label;
  return (labels[state.mode] || SORT_LABEL_FALLBACK.label[state.mode])[state.direction];
}

function paintLibrarySortButton(state = librarySortState()) {
  const button = $('#sort-menu-button');
  if (!button.length) return;
  button.find('.sort-menu-icon').attr('class', 'sort-menu-icon ' + SORT_ICONS[state.mode]);
  button.toggleClass('is-unsorted', state.mode === 'none').toggleClass('direction-reversed', librarySort.isReversed(state));
  const name = sortMenuText('menu') + ': ' + sortStateLabel(state);
  button.attr({ title: name, 'aria-label': name });
}

function sortOptions() {
  const state = librarySortState();
  paintLibrarySortButton(state);
  return librarySort.sortOptions(state);
}

function snapshotGameSortValues(li, options) {
  const values = new Map();
  li.each(function () {
    const row = $(this);
    const value = {};
    let gameBox;
    if (options.played || options.time || !options.alpha) {
      gameBox = row.find('.game-box');
      // A game AW never saw running (played before install, #275) falls back to its last unlock.
      if (options.played) value.played = Number(gameBox.data('lastplayed')) || Number(gameBox.data('time')) || 0;
      if (options.time) value.time = gameBox.data('time');
      if (!options.alpha) value.appid = gameBox.data('appid');
    }
    if (options.percent) value.percent = Number(row.find('.progressBar').attr('data-percent')) || 0; // .data() would keep its first value
    const title = row.find('.info .title');
    value.title = title.attr('data-sort-title') || title.text();
    values.set(this, value);
  });
  return values;
}

function sort(elem, option = {}) {
  let options = {
    alpha: option.alpha,
    percent: option.percent || false,
    time: option.time || false,
    played: option.played || false,
    direction: option.direction === 'asc' ? 'asc' : 'desc',
  };

  const factor = options.direction === 'asc' ? 1 : -1;

  let li = elem.children('li');
  const values = snapshotGameSortValues(li, options);
  // Moving a tile drops the focus on it, and a scan sorts while the keyboard or the pad is in use.
  const focused = document.activeElement;

  li.detach().sort(function (a, b) {
    const aValue = values.get(a);
    const bValue = values.get(b);
    if (options.played) {
      let result = (aValue.played - bValue.played) * factor;
      if (result != 0) return result;
    }

    if (options.time) {
      let result = (aValue.time - bValue.time) * factor;
      if (result != 0) return result;
    }

    if (options.percent) {
      let result = (aValue.percent - bValue.percent) * factor;
      if (result != 0) return result;
    }

    // Names also break ties of the other criteria, always A to Z, so a series stays together (#158).
    const byName = aValue.title.localeCompare(bValue.title, undefined, { sensitivity: 'base' });
    if (options.alpha) return byName * factor;
    if (byName != 0 && (options.percent || options.time || options.played)) return byName;
    // A manually added game's id is "manual-<hash>", so subtracting reads NaN and leaves the tie in
    // an arbitrary order. Compare as text whenever either id is not a plain number.
    const left = Number(aValue.appid);
    const right = Number(bValue.appid);
    if (Number.isFinite(left) && Number.isFinite(right)) return left - right;
    return String(aValue.appid).localeCompare(String(bValue.appid));
  });

  elem.append(li);
  if (focused && elem[0]?.contains(focused)) focused.focus({ preventScroll: true });
}

// One-list mode (below) shows both sections in #unlock; that merged list keeps its own sort and folds.
function sectionId(root) {
  return root.hasClass('one-list') ? 'onelist' : root.attr('id');
}

function achievementStorageKey(root, part) {
  return 'sortAch_' + sectionId(root) + '_' + part;
}

// The folded sections stay in localStorage (util/foldState.js), so they are still folded after a restart.
// Without require (the sort test page has none) the folds last the session only.
const foldState = (() => {
  try {
    return require('../util/foldState.js');
  } catch {
    return { STORAGE_KEY: '', parse: () => new Set(), serialize: () => '[]', groupKey: (...parts) => parts.join('|') };
  }
})();
const foldedGroups = (() => {
  try {
    return foldState.parse(localStorage.getItem(foldState.STORAGE_KEY));
  } catch {
    return new Set();
  }
})();
const UNFOLD_MS = 240;

function setFolded(key, folded) {
  if (folded) foldedGroups.add(key);
  else foldedGroups.delete(key);
  try {
    localStorage.setItem(foldState.STORAGE_KEY, foldState.serialize(foldedGroups));
  } catch {
    /* a locked profile: the fold then lasts this session only */
  }
}
window.awFoldState = { has: (key) => foldedGroups.has(key), set: setFolded, listKey: (id) => (foldState.listKey ? foldState.listKey(id) : `list|${id}`) };

// The overlay folds the same groups in the same storage: its change repaints the open list here.
window.addEventListener('storage', (event) => {
  if (!foldState.STORAGE_KEY || event.key !== foldState.STORAGE_KEY) return;
  const next = foldState.parse(event.newValue);
  foldedGroups.clear();
  for (const key of next) foldedGroups.add(key);
  $('#achievement .achievement-list').each(function () {
    const root = $(this);
    root.children('ul').children('li.ach-group-head').each(function () {
      const head = $(this);
      paintFold(root, head, foldedGroups.has(foldKey(root, head.attr('data-group'))));
    });
  });
});

// A group is named by its DLC name, not its position, so a list that reorders keeps its folds.
function foldKey(root, at) {
  const head = (window.achievementGroupHeads || [])[Number(at)];
  const group = head && typeof head.key === 'string' ? head.key : at;
  return foldState.groupKey($('#achievement .wrapper > .header').attr('data-appid'), sectionId(root), group);
}

// The rows a section holds; pinned rows sit above every section and never fold.
function groupRows(root, at) {
  return root
    .children('ul')
    .children('li')
    .filter(function () {
      const row = $(this).children('.achievement');
      return row.attr('data-group') === at && row.attr('data-pinned') !== '1';
    });
}

function paintFold(root, head, folded) {
  head.toggleClass('is-folded', folded).children('.ach-group-toggle').attr('aria-expanded', String(!folded));
  groupRows(root, head.attr('data-group')).toggleClass('is-folded', folded);
}

// Unfolding fades the rows in (opacity and transform only, so it stays on the compositor); folding is instant.
function toggleAchievementGroup(head) {
  const root = head.closest('.achievement-list');
  const key = foldKey(root, head.attr('data-group'));
  const folded = !foldedGroups.has(key);
  setFolded(key, folded);
  paintFold(root, head, folded);
  if (folded) return;
  const rows = groupRows(root, head.attr('data-group')).addClass('is-unfolding');
  setTimeout(() => rows.removeClass('is-unfolding'), UNFOLD_MS);
}

// A heading before the first row of each group (base game, then each DLC) with the game's count for it.
// The groups come from app.js (window.achievementGroupHeads); pinned rows stay above them all.
function paintAchievementGroupHeads(root) {
  const elem = root.children('ul');
  elem.children('li.ach-group-head').remove();
  const groups = window.achievementGroupHeads || [];
  if (!groups.length) return;
  let last = null;
  elem.children('li').each(function () {
    const row = $(this).children('.achievement');
    const at = row.attr('data-group');
    if (row.attr('data-pinned') === '1' || at === undefined || at === last) return;
    last = at;
    const group = groups[Number(at)];
    if (!group) return;
    const head = $('<li class="ach-group-head"></li>').attr('data-group', at);
    const toggle = $('<button type="button" class="ach-group-toggle" aria-expanded="true"><i class="fas fa-chevron-down" aria-hidden="true"></i></button>');
    toggle.append($('<span class="ach-group-name"></span>').text(group.label), $('<span class="ach-group-count"></span>').text(`${group.unlocked} / ${group.total}`));
    $(this).before(head.append(toggle));
    if (foldedGroups.has(foldKey(root, at))) paintFold(root, head, true);
  });
}

const hasAchievement = (row) => $(row).children('.achievement[data-index]').length > 0;

const groupOfRow = (row) => {
  const at = Number($(row).find('.achievement').attr('data-group'));
  return Number.isFinite(at) ? at : -1;
};

// The overlay's helpers (util/overlayUi.js): a module in the app, a page global in the sort test page.
function achievementOrder() {
  try {
    return require('../util/overlayUi.js');
  } catch {
    return window.OverlayUi;
  }
}

const ACHIEVEMENT_SORT_MODES = ['alpha', 'percent', 'time'];

// The page's sort modes in the overlay's terms: one key, 1 ascending, -1 descending.
function achievementSortState(mode, direction) {
  const key = { alpha: 'achievement', percent: 'rarity', time: 'time' }[mode];
  return key ? { [key]: direction === 'asc' ? 1 : -1 } : {};
}

// A row as the overlay sees an achievement. The rarity is read from the attribute because the shown
// text is localized ("84,5 %"); a row without data-achieved (the sort test page) counts as unlocked.
function achievementFromRow(row) {
  const achievement = $(row).children('.achievement');
  const rarity = achievement.find('.stats .community .data').attr('data-percent');
  const bar = achievement.find('.content .progressBar').first();
  return {
    Achieved: achievement.attr('data-achieved') !== '0',
    UnlockTime: achievement.find('.stats .time').attr('data-time'),
    rarityPercent: rarity === undefined ? null : rarity,
    displayName: achievement.find('.content .title').text().trim(),
    MaxProgress: bar.attr('data-max'),
    CurProgress: bar.attr('data-current'),
  };
}

// A row with what comparePageRows reads. A PlayStation platinum (data-index -1) sorts like any row and
// only leads an unsorted list; with DLC groups it takes the base game's group (app.js).
function pageRowFromRow(row) {
  const achievement = $(row).children('.achievement');
  return {
    ...achievementFromRow(row),
    pinned: achievement.attr('data-pinned') === '1',
    removed: achievement.hasClass('removed'),
    group: groupOfRow(row),
    index: Number(achievement.attr('data-index')),
  };
}

function applyAchievementSort(root, mode, direction) {
  const elem = root.children('ul');
  elem.children('li.ach-group-head').remove();
  const li = elem.children("li:not('#hidden-disclaimer')");
  // A notice row (no achievement) stays above the rows, in its place.
  const notices = li.filter((_, row) => !hasAchievement(row));
  const sortState = achievementSortState(mode, direction);
  const order = achievementOrder();
  const rows = new Map();
  const sorted = li.not(notices).get();
  sorted.forEach((row) => rows.set(row, pageRowFromRow(row)));
  // Same rule as the overlay: a row without rarity or date (a locked platinum) goes last.
  sorted.sort((a, b) => order.comparePageRows(rows.get(a), rows.get(b), sortState, (row) => row.displayName));

  li.detach();
  elem.prepend(notices, sorted);
  paintAchievementGroupHeads(root);
  paintAchievementFilter(root);
  // Rows moved, so the rare halos that were running are no longer the ones on screen.
  if (typeof window.scheduleRareGlowRefresh === 'function') window.scheduleRareGlowRefresh(0);
  root.find('.header .sort-ach .sort').removeClass('active direction-default direction-reversed').attr('aria-pressed', 'false');
  const button = root.find('.header .sort-ach .sort.' + (mode === 'percent' ? 'percentage' : mode));
  if (button.length) {
    paintSortButton(button, mode, direction, initialAchievementDirection(mode));
    button.attr('title', achievementSortTitle(mode, direction)).attr('aria-label', achievementSortTitle(mode, direction));
  }
  nameIdleAchievementSorts(root);
}

// `reorder` puts an unsorted list back in its own order after rows moved between the sections.
function restoreAchievementSort(root, reorder = false) {
  const modeKey = achievementStorageKey(root, 'mode');
  const directionKey = achievementStorageKey(root, 'direction');
  let mode = readChoice(modeKey);
  let direction = readChoice(directionKey);
  // Preserve the previous version's sole achievement preference on first run after the update.
  if (!mode && sectionId(root) === 'unlock' && readChoice('sortAchByTime') === 'true') {
    mode = 'time';
    direction = 'desc';
    saveChoice(modeKey, mode);
    saveChoice(directionKey, direction);
  }
  if (ACHIEVEMENT_SORT_MODES.includes(mode) && ['asc', 'desc'].includes(direction)) applyAchievementSort(root, mode, direction);
  else if (reorder || (window.achievementGroupHeads || []).length) applyAchievementSort(root, null, 'asc');
  else {
    nameIdleAchievementSorts(root);
    paintAchievementFilter(root);
  }
}

/*
  One list: the locked rows move into #unlock and sort with the unlocked ones under the merged list's
  own key, so locked rows keep their markup and the page's handlers see the same rows. Off, they move
  back. Kept across games and restarts, like the sorts.
*/
const ONE_LIST_KEY = 'achievementOneList';

function oneListEnabled() {
  return readChoice(ONE_LIST_KEY) === 'true';
}

// Returns true when rows moved or the layout changed, so both lists are put back in order.
function layOutAchievementSections() {
  const on = oneListEnabled();
  const unlocked = $('#unlock');
  const locked = $('#lock');
  const wasOn = unlocked.hasClass('one-list');
  let moved = $();
  if (on) {
    locked.children('ul').children('li.ach-group-head').remove();
    moved = locked.children('ul').children('li').filter((_, row) => hasAchievement(row));
    moved.appendTo(unlocked.children('ul'));
  } else if (wasOn) {
    moved = unlocked.children('ul').children('li').filter((_, row) => $(row).children('.achievement[data-achieved="0"]').length > 0);
    moved.appendTo(locked.children('ul'));
  }
  unlocked.toggleClass('one-list', on);
  unlocked.find('.header .title > i').first().toggleClass('fa-unlock', !on).toggleClass('fa-list', on);
  const label = unlocked.data(on ? 'lang-all' : 'lang-unlocked');
  if (label) unlocked.find('.header .title > span').first().text(label);
  // A game without achievements keeps its notice in #lock.
  locked.toggleClass('merged-away', on && locked.children('ul').children('li').length === 0);
  $('#unlock .one-list-toggle').toggleClass('active', on).attr('aria-pressed', String(on));
  return moved.length > 0 || wasOn !== on;
}

function setOneList(on) {
  saveChoice(ONE_LIST_KEY, String(Boolean(on)));
  window.restoreAchievementSorts();
}

window.restoreAchievementSorts = function () {
  const reorder = layOutAchievementSections();
  $('.achievement-list').each(function () {
    restoreAchievementSort($(this), reorder);
  });
};

// After a pin changed: the chosen sort again, or the list's own order, with pinned rows on top.
window.reorderAchievementRows = function () {
  $('.achievement-list').each(function () {
    const root = $(this);
    const mode = readChoice(achievementStorageKey(root, 'mode'));
    const direction = readChoice(achievementStorageKey(root, 'direction'));
    if (ACHIEVEMENT_SORT_MODES.includes(mode) && ['asc', 'desc'].includes(direction)) applyAchievementSort(root, mode, direction);
    else applyAchievementSort(root, null, 'asc');
  });
};

/*
  The overlay's filter pills on the game page. Unlocked and Locked hide the other section; In progress
  hides the Unlocked one and keeps the locked rows with a counter. Not kept across games, like the
  search box and the overlay's own filter.
*/
let achievementFilter = 'all';

// A section the filter rules out is hidden whole; a notice row (no achievement) is never filtered.
function paintAchievementFilter(root) {
  const order = achievementOrder();
  const unlockedSection = root.attr('id') === 'unlock';
  let excluded = achievementFilter !== 'all' && (unlockedSection ? achievementFilter !== 'unlocked' : achievementFilter === 'unlocked');
  // The merged list holds both states, so only its rows are filtered.
  if (root.hasClass('one-list')) excluded = false;
  root.toggleClass('filter-excluded', excluded);
  const rows = root.children('ul').children('li').filter((_, row) => hasAchievement(row));
  rows.each((_, row) => {
    const hidden = Boolean(order) && !excluded && !order.matchesFilter(achievementFromRow(row), achievementFilter);
    $(row).toggleClass('filter-hidden', hidden);
  });
  // A DLC heading with nothing left under it goes too, so the list does not read as empty groups.
  root.children('ul').children('li.ach-group-head').each(function () {
    const kept = groupRows(root, $(this).attr('data-group')).not('.filter-hidden').length;
    $(this).toggleClass('filter-hidden', kept === 0);
  });
}

function setAchievementFilter(filter) {
  const order = achievementOrder();
  const known = order && Array.isArray(order.ACHIEVEMENT_FILTERS) ? order.ACHIEVEMENT_FILTERS : ['all'];
  achievementFilter = known.includes(filter) ? filter : 'all';
  $('#achievement-filters .filter-pill').each(function () {
    const on = this.dataset.filter === achievementFilter;
    $(this).toggleClass('active', on).attr('aria-pressed', String(on));
  });
  $('.achievement-list').each(function () {
    paintAchievementFilter($(this));
  });
  if (typeof window.scheduleRareGlowRefresh === 'function') window.scheduleRareGlowRefresh();
}

window.setAchievementFilter = setAchievementFilter;
window.resetAchievementFilter = () => setAchievementFilter('all');
window.applyAchievementFilter = () => setAchievementFilter(achievementFilter);

// Persist the installed-only filter and keep it CSS-driven for streamed tiles. Off until chosen:
// finished games whose folder is gone still have their achievements in the emulator's saves.
function installedOnlyEnabled() {
  return readChoice('showInstalledOnly') === 'true';
}

// Same two ways in as librarySort above.
const libraryEmptyState = (() => {
  try {
    return require('../util/libraryEmptyState.js');
  } catch {
    return window.LibraryEmptyState;
  }
})();

// Games exist but a filter hides them all: say so, rather than offering to look for games. Never
// while the library is still loading (util/libraryEmptyState.js).
function updateInstalledEmptyState() {
  const ul = $('#game-list ul');
  const box = $('#game-list .isEmpty');
  const items = ul.children('li');
  const placeholders = items.filter(':has(> .game-box.skeleton)');
  const tiles = items.not(placeholders);
  const state = libraryEmptyState.filteredEmptyState({
    pending: $('#home').hasClass('library-pending'),
    placeholders: placeholders.length,
    tiles: tiles.length,
    visible: tiles.filter(function () {
      return $(this).css('display') !== 'none';
    }).length,
  });
  if (state === 'loading') {
    box.removeClass('is-filtered').hide();
    return;
  }
  if (state === 'none') {
    box.removeClass('is-filtered'); // nothing loaded - the scan owns the "no games" state
    return;
  }
  const filtered = state === 'filtered';
  box.toggle(filtered).toggleClass('is-filtered', filtered);
  if (filtered && !box.children('.empty-filtered').length) {
    const { t } = require('../locale/t.js');
    box.append($('<p class="empty-filtered" role="status"></p>').text(t('library-filter-none', 'No game matches these filters.', 'Aucun jeu ne correspond à ces filtres.')));
  }
}

function applyInstalledFilter({ animateStats = false } = {}) {
  const on = installedOnlyEnabled();
  $('#game-list ul').toggleClass('installed-only', on);
  $('#sort-box .installed-filter').toggleClass('active', on).attr('aria-pressed', String(on));
  updateInstalledEmptyState();
  window.refreshProfileStats?.({ animate: animateStats });
  window.refreshProfileStatsPanel?.();
}

// Shared by the library toolbar and the stats panel, so the two can never disagree.
function toggleInstalledOnly() {
  saveChoice('showInstalledOnly', installedOnlyEnabled() ? 'false' : 'true');
  applyInstalledFilter({ animateStats: true });
}
// Ghost entries are hidden by default: an entry the Steam account no longer knows about shouldn't
// occupy the grid until the user asks to see it.
function hideStaleEnabled() {
  return readChoice('showStaleSteamGames') !== 'true';
}
function setHideStale(hidden) {
  saveChoice('showStaleSteamGames', hidden ? 'false' : 'true');
  applyStaleFilter();
}

// This toggle lives in Settings > Advanced, not the sort bar: it only makes sense with a connected
// Steam account, and the sort bar has no way to display that condition.
function applyStaleFilter() {
  $('#game-list ul').toggleClass('hide-stale', hideStaleEnabled());
  updateInstalledEmptyState();
}

// Exposed so app.js can re-apply after it flips data-installed (exeList signal, post-reconcile).
window.applyInstalledFilter = applyInstalledFilter;
window.installedOnlyEnabled = installedOnlyEnabled;
window.toggleInstalledOnly = toggleInstalledOnly;
window.applyStaleFilter = applyStaleFilter;
window.hideStaleEnabled = hideStaleEnabled;
window.setHideStale = setHideStale;

function applyLibrarySort(state) {
  saveChoice('sortBy', state.mode);
  if (state.mode === 'none') saveChoice('sortDirection', null);
  else saveChoice('sortDirection', state.direction);
  paintLibrarySortButton(state);
  const gamelist = $('#game-list ul');
  gamelist.fadeOut(() => {
    sort(gamelist, librarySort.sortOptions(state));
    gamelist.fadeIn();
  });
}

// A tile's date moved ('played' or 'time', the last unlock): the sort on that date takes the new
// order, any other stays put.
window.resortLibraryFor = (mode) => {
  const state = librarySortState();
  if (state.mode === mode) sort($('#game-list ul'), librarySort.sortOptions(state));
};

/*
  The sort menu, drawn like the collections menu (ui/collections.js). A row picks its criterion, the
  checked row flips it, "No sort" clears it. A timer ends the closing animation: a hidden window
  fires no transitionend.
*/
const SORT_MENU_CLOSE_MS = 110;
let sortMenu = null;

function closeSortMenu({ focus = false } = {}) {
  if (!sortMenu) return;
  const { panel, button } = sortMenu;
  sortMenu = null;
  button.attr('aria-expanded', 'false');
  panel.removeClass('is-open').addClass('is-closing');
  setTimeout(() => panel.remove(), SORT_MENU_CLOSE_MS);
  $(document).off('.sortMenu');
  $(window).off('.sortMenu');
  if (focus) button.trigger('focus');
}

function sortMenuRow(mode, state) {
  const checked = state.mode === mode;
  const label = checked ? sortStateLabel(state) : mode === 'none' ? sortMenuText('none') : (sortLabels().tooltip || SORT_LABEL_FALLBACK.tooltip)[mode];
  const row = $('<div class="select-menu-option sort-menu-row" role="menuitemradio" tabindex="-1"></div>')
    .attr({ 'aria-checked': String(checked), 'data-mode': mode })
    .toggleClass('is-selected', checked);
  const marker = $('<span class="collection-menu-marker is-all" aria-hidden="true"></span>').append($('<i></i>').addClass(SORT_ICONS[mode]));
  row.append(marker, $('<span class="select-menu-label"></span>').text(label).attr('title', label));
  // A pointer shortcut for what Enter on the checked row does, so it stays out of the arrow-key order.
  if (checked && mode !== 'none') {
    const reverse = sortMenuText('reverse');
    row.append(
      $('<button type="button" class="sort-menu-reverse" tabindex="-1"><i class="fas fa-exchange-alt fa-rotate-90" aria-hidden="true"></i></button>').attr({ title: reverse, 'aria-label': reverse })
    );
  }
  return row.append('<i class="fas fa-check select-menu-tick" aria-hidden="true"></i>');
}

function fillSortMenu(panel, state) {
  const focused = $(document.activeElement).closest('.sort-menu-row').attr('data-mode');
  panel.empty();
  for (const mode of librarySort.MODES) panel.append(sortMenuRow(mode, state));
  panel.append('<div class="collection-menu-separator" role="separator"></div>', sortMenuRow('none', state));
  if (focused) panel.find(`.sort-menu-row[data-mode="${focused}"]`).addClass('is-active').trigger('focus');
}

function moveSortMenuFocus(step, to) {
  const rows = sortMenu.panel.find('.sort-menu-row').toArray();
  const at = rows.indexOf(document.activeElement);
  let next = to === 'first' ? 0 : to === 'last' ? rows.length - 1 : (at + step + rows.length) % rows.length;
  if (at < 0 && !to) next = Math.max(0, rows.findIndex((row) => row.getAttribute('aria-checked') === 'true'));
  rows.forEach((row, index) => row.classList.toggle('is-active', index === next));
  rows[next].focus();
}

function sortMenuKeydown(event) {
  const keys = { ArrowDown: [1], ArrowUp: [-1], Home: [0, 'first'], End: [0, 'last'] };
  if (event.key === 'Escape' || event.key === 'Tab') {
    // Tab goes on from the button, as it would from any closed menu button.
    if (event.key === 'Escape') event.preventDefault();
    closeSortMenu({ focus: true });
  } else if (keys[event.key]) {
    event.preventDefault();
    moveSortMenuFocus(...keys[event.key]);
  } else if ((event.key === 'Enter' || event.key === ' ') && $(document.activeElement).is('.sort-menu-row')) {
    event.preventDefault();
    $(document.activeElement).trigger('click');
  }
}

function openSortMenu({ keyboard = false } = {}) {
  if (sortMenu) return closeSortMenu({ focus: true });
  const button = $('#sort-menu-button').attr('aria-expanded', 'true');
  const panel = $('<div class="select-menu sort-menu toolbar-menu" role="menu"></div>').attr('aria-label', sortMenuText('menu'));
  fillSortMenu(panel, librarySortState());
  panel.on('click', '.sort-menu-reverse', (event) => {
    event.stopPropagation();
    const state = librarySort.flip(librarySortState());
    applyLibrarySort(state);
    fillSortMenu(panel, state);
  });
  panel.on('click', '.sort-menu-row', function () {
    closeSortMenu({ focus: true });
    applyLibrarySort(librarySort.choose(librarySortState(), this.getAttribute('data-mode')));
  });
  // Right-aligned under the button, which closes the toolbar's row.
  $(document.body).append(panel);
  const rect = button[0].getBoundingClientRect();
  panel.css({ top: Math.round(rect.bottom + 6), left: Math.max(8, Math.round(rect.right - panel.outerWidth())) });
  // A layout before is-open, so the opening transition starts from the closed state.
  void panel[0].offsetWidth;
  panel.addClass('is-open');
  sortMenu = { panel, button };
  if (keyboard) moveSortMenuFocus(0);

  $(document).on('mousedown.sortMenu', (event) => {
    if (!$(event.target).closest('.sort-menu, #sort-menu-button').length) closeSortMenu();
  });
  $(document).on('keydown.sortMenu', sortMenuKeydown);
  $(window).on('resize.sortMenu', () => closeSortMenu());
}

(function ($) {
  $(function () {
    applyInstalledFilter();
    applyStaleFilter();

    $('#sort-box .installed-filter').click(function () {
      const button = $(this);
      const gamelist = $('#game-list ul');
      button.css('pointer-events', 'none');

      gamelist.fadeOut('fast', () => {
        toggleInstalledOnly();
        gamelist.fadeIn('fast', () => button.css('pointer-events', 'initial'));
      });
    });

    $('#sort-menu-button')
      .on('click', (event) => openSortMenu({ keyboard: event.detail === 0 }))
      .on('keydown', (event) => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        event.preventDefault();
        if (sortMenu) return;
        // The document listener the menu adds would take this same key and step past the checked row.
        event.stopPropagation();
        openSortMenu({ keyboard: true });
      });

    $('#achievement-filters .filter-pill').on('click', function () {
      setAchievementFilter(this.dataset.filter);
    });

    layOutAchievementSections();
    $('#unlock .one-list-toggle').on('click', () => setOneList(!oneListEnabled()));

    $(document).on('click', '.achievement-list .ach-group-toggle', function () {
      toggleAchievementGroup($(this).closest('li.ach-group-head'));
    });

    $('.achievement-list > .header .sort-ach .sort').click(function () {
      let self = $(this);
      self.css('pointer-events', 'none');

      let root = self.closest('.achievement-list');
      const mode = modeForButton(self);
      const modeKey = achievementStorageKey(root, 'mode');
      const directionKey = achievementStorageKey(root, 'direction');
      const currentMode = readChoice(modeKey);
      const currentDirection = readChoice(directionKey);
      const initialDirection = initialAchievementDirection(mode);
      if (currentMode === mode && currentDirection === oppositeDirection(initialDirection)) {
        saveChoice(modeKey, null);
        saveChoice(directionKey, null);
        saveChoice('sortAchByTime', 'false');
        applyAchievementSort(root, null, 'asc');
      } else {
        const direction = currentMode === mode ? oppositeDirection(currentDirection) : initialDirection;
        saveChoice(modeKey, mode);
        saveChoice(directionKey, direction);
        saveChoice('sortAchByTime', mode === 'time' ? 'true' : 'false'); // legacy preference migration
        applyAchievementSort(root, mode, direction);
      }
      self.css('pointer-events', 'initial');
    });
  });
})(window.jQuery);
