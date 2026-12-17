'use strict';

/*
  What the library panel says when its filters leave nothing on screen. While the first load (or a
  full rescan) has not delivered, nothing is known yet: "No game matches these filters" then would
  read as a lost library, so the loading state stays. Plain values only, so tests need no DOM.
  Loaded with require in the app and as a plain script (window.LibraryEmptyState) by the sort test page.
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LibraryEmptyState = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // `pending`: the library has not delivered yet; `placeholders`: loading tiles on screen; `tiles`:
  // real game tiles; `visible`: those the filters leave shown.
  // Returns 'loading', 'none' (no tiles: the scan owns the "no games" state), 'filtered' or 'shown'.
  function filteredEmptyState({ pending = false, placeholders = 0, tiles = 0, visible = 0 } = {}) {
    if (pending || placeholders > 0) return 'loading';
    if (tiles === 0) return 'none';
    return visible === 0 ? 'filtered' : 'shown';
  }

  return { filteredEmptyState };
});
