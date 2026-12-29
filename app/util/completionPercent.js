'use strict';

// The one rounding every completion figure uses (library, game page, stats, overlay): the nearest
// whole percent, with 100 kept for what is really complete and 0 for what has not begun.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CompletionPercent = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function completionPercent(done, total) {
    const max = Number(total);
    const value = Number(done);
    if (!(max > 0) || !(value > 0)) return 0;
    if (value >= max) return 100;
    return Math.min(99, Math.max(1, Math.round((value / max) * 100)));
  }

  return { completionPercent };
});
