'use strict';

/*
  Geometry of the in-game overlay window when it is resized from an edge or a corner: the window is
  frameless and transparent, so Windows gives it no resize border and the page drives it instead.
  Pure functions, loaded by the main process and, as window.OverlayLayout, by the overlay page.
*/
(function (root, factory) {
  const exported = factory();
  if (typeof module === 'object' && module.exports) module.exports = exported;
  else root.OverlayLayout = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  // The smallest panel the header and one row still fit in, at 100%.
  const MIN_WIDTH = 260;
  const MIN_HEIGHT = 200;
  const DIRECTIONS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];

  const finite = (value) => (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) && Number.isFinite(Number(value));

  // The overlay's own zoom (its options panel), kept apart from the main window's.
  function normalizeScale(value) {
    return finite(value) ? Math.max(0.5, Math.min(2, Number(value))) : 1;
  }

  function normalizeResizeDirection(value) {
    return DIRECTIONS.includes(value) ? value : null;
  }

  function limits(work, scale) {
    const factor = normalizeScale(scale);
    return {
      minWidth: Math.min(work.width, Math.ceil(MIN_WIDTH * factor)),
      minHeight: Math.min(work.height, Math.ceil(MIN_HEIGHT * factor)),
      maxWidth: work.width,
      maxHeight: work.height,
    };
  }

  // Bounds kept whole inside the work area and between the limits.
  function fit(bounds, work, scale) {
    const { minWidth, minHeight, maxWidth, maxHeight } = limits(work, scale);
    const clamp = (value, min, max) => Math.round(Math.max(min, Math.min(max, finite(value) ? Number(value) : min)));
    const width = clamp(bounds.width, minWidth, maxWidth);
    const height = clamp(bounds.height, minHeight, maxHeight);
    return {
      x: clamp(bounds.x, work.x, work.x + work.width - width),
      y: clamp(bounds.y, work.y, work.y + work.height - height),
      width,
      height,
    };
  }

  // The window after the pointer moved by (dx, dy) from where the gesture started: only the edges
  // the direction names move, and the opposite edges stay where they were.
  function resizeBounds(bounds, direction, dx, dy, work, scale) {
    if (!normalizeResizeDirection(direction) || !Number.isFinite(dx) || !Number.isFinite(dy)) return null;
    const origin = fit(bounds, work, scale);
    const minimum = limits(work, scale);
    let left = origin.x;
    let right = left + origin.width;
    let top = origin.y;
    let bottom = top + origin.height;
    const clamp = (value, min, max) => Math.round(Math.max(min, Math.min(max, value)));
    if (direction.includes('w')) left = clamp(left + dx, work.x, right - minimum.minWidth);
    if (direction.includes('e')) right = clamp(right + dx, left + minimum.minWidth, work.x + work.width);
    if (direction.includes('n')) top = clamp(top + dy, work.y, bottom - minimum.minHeight);
    if (direction.includes('s')) bottom = clamp(bottom + dy, top + minimum.minHeight, work.y + work.height);
    return { x: left, y: top, width: right - left, height: bottom - top };
  }

  return { MIN_WIDTH, MIN_HEIGHT, DIRECTIONS, normalizeScale, normalizeResizeDirection, limits, fit, resizeBounds };
});
