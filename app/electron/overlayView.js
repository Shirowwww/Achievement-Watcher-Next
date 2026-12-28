'use strict';

/*
  How the player left the overlay's list (filter, sort, scroll), kept while their game runs: the
  overlay closed and opened again comes back to the same place. A new session starts afresh.
*/
const FILTERS = new Set(['all', 'unlocked', 'locked', 'progress']);
const SORTS = ['status', 'achievement', 'rarity', 'time'];

function cleanView(raw) {
  const view = raw && typeof raw === 'object' ? raw : {};
  const sort = view.sort && typeof view.sort === 'object' ? view.sort : {};
  const scroll = Number(view.scroll);
  return {
    filter: FILTERS.has(view.filter) ? view.filter : 'all',
    sort: Object.fromEntries(SORTS.map((column) => [column, sort[column] === 1 || sort[column] === -1 ? sort[column] : null])),
    scroll: Number.isFinite(scroll) && scroll > 0 ? scroll : 0,
  };
}

function createOverlayView({ isGameRunning }) {
  let kept = null;
  return {
    remember(raw) {
      const appid = String((raw && raw.appid) || '');
      if (appid && isGameRunning()) kept = { appid, view: cleanView(raw) };
    },
    recall: (appid) => (kept && kept.appid === String(appid) ? kept.view : null),
    forget() {
      kept = null;
    },
  };
}

module.exports = { createOverlayView };
