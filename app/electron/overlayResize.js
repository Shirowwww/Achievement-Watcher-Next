'use strict';

const Layout = require('../util/overlayLayout.js');

/*
  Resizes the in-game overlay from the page's edge and corner handles. A gesture starts where the
  cursor is, and every move sets the bounds from that start, so a missed move costs nothing. The
  page sends the moves while the pointer is over it; on Windows a tracker (util/overlayResizePointer.js)
  follows it past the window edge too. onEnd persists the size once the button is released.
*/
function createOverlayResizer({ getWindow, screen, onEnd = () => {}, tracker = null } = {}) {
  let drag = null;
  let lastToken = 0;

  const usable = (win) => Boolean(win) && !win.isDestroyed() && win.isVisible();

  function begin(direction, scale) {
    const win = getWindow();
    if (!usable(win) || !Layout.normalizeResizeDirection(direction)) return null;
    const point = screen.getCursorScreenPoint();
    if (!Number.isFinite(point && point.x) || !Number.isFinite(point && point.y)) return null;
    end(drag && drag.token);
    lastToken += 1;
    drag = { token: lastToken, direction, scale: Layout.normalizeScale(scale), point, bounds: win.getBounds() };
    const nativePointer = tracker ? tracker.start(win, drag.token) === true : false;
    return { token: drag.token, nativePointer };
  }

  function move(token) {
    const win = getWindow();
    if (!drag || drag.token !== token || !usable(win)) return;
    const point = screen.getCursorScreenPoint();
    const work = screen.getDisplayMatching(drag.bounds).workArea;
    const next = Layout.resizeBounds(drag.bounds, drag.direction, point.x - drag.point.x, point.y - drag.point.y, work, drag.scale);
    if (next) win.setBounds(next);
  }

  function end(token) {
    if (!drag || drag.token !== token) return false;
    drag = null;
    if (tracker) tracker.stop(token);
    onEnd(token);
    return true;
  }

  return { begin, move, end, active: () => (drag ? drag.token : null) };
}

module.exports = { createOverlayResizer };
