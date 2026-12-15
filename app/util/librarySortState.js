'use strict';

// The library sort menu's state: one criterion and its direction, or no sort. Loaded with require in
// the app and as a plain script (window.LibrarySortState) by the sort test page, which has no require.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LibrarySortState = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const NONE = 'none';
  const MODES = Object.freeze(['alpha', 'percent', 'time', 'played']);

  function defaultDirection(mode) {
    return mode === 'alpha' ? 'asc' : 'desc';
  }

  function opposite(direction) {
    return direction === 'asc' ? 'desc' : 'asc';
  }

  // Anything unreadable falls back to names A to Z, the order a new profile starts with.
  function normalize(state) {
    const mode = state && (MODES.includes(state.mode) || state.mode === NONE) ? state.mode : 'alpha';
    if (mode === NONE) return { mode, direction: null };
    const direction = state && (state.direction === 'asc' || state.direction === 'desc') ? state.direction : defaultDirection(mode);
    return { mode, direction };
  }

  // A row of the menu: the active criterion flips, another starts in its own direction, NONE clears.
  function choose(state, mode) {
    const current = normalize(state);
    if (mode === NONE) return { mode: NONE, direction: null };
    if (!MODES.includes(mode)) return current;
    if (current.mode === mode) return { mode, direction: opposite(current.direction) };
    return { mode, direction: defaultDirection(mode) };
  }

  // The reverse button of the checked row; nothing to flip without a criterion.
  function flip(state) {
    const current = normalize(state);
    return current.mode === NONE ? current : { mode: current.mode, direction: opposite(current.direction) };
  }

  // The arrow shows default against reversed order, not asc against desc, as the old buttons did.
  function isReversed(state) {
    const current = normalize(state);
    return current.mode !== NONE && current.direction !== defaultDirection(current.mode);
  }

  // What sort() in ui/sort.js takes.
  function sortOptions(state) {
    const current = normalize(state);
    return {
      alpha: current.mode === 'alpha',
      percent: current.mode === 'percent',
      time: current.mode === 'time',
      played: current.mode === 'played',
      direction: current.direction || 'desc',
    };
  }

  return { NONE, MODES, defaultDirection, opposite, normalize, choose, flip, isReversed, sortOptions };
});
