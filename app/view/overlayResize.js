/*
  Edge and corner handles of the in-game overlay. The window is frameless and transparent, which
  leaves it no resize border on Windows, so a press on a handle asks the main process to resize it
  (app/electron/overlayResize.js). The main process reads the cursor itself; the page only says when.
*/
(function () {
  'use strict';

  const DIRECTIONS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];

  function attach({ container, api, getScale = () => 1, win = window, doc = document }) {
    if (!container || !api || typeof api.startOverlayResize !== 'function') return null;
    let active = null;
    let frame = null;

    const handles = DIRECTIONS.map((direction) => {
      const handle = doc.createElement('div');
      handle.className = `overlay-resize overlay-resize-${direction}`;
      handle.dataset.resizeDirection = direction;
      handle.setAttribute('aria-hidden', 'true');
      container.appendChild(handle);
      return handle;
    });

    function stop(flush) {
      const state = active;
      active = null;
      if (frame !== null) win.cancelAnimationFrame(frame);
      frame = null;
      if (!state) return;
      try {
        state.handle.releasePointerCapture(state.pointer);
      } catch {}
      doc.documentElement.classList.remove('is-resizing');
      if (state.token) {
        if (flush) api.moveOverlayResize(state.token);
        api.endOverlayResize(state.token);
      }
    }

    // The main process ended the gesture itself (the button came up outside the window).
    if (typeof api.onOverlayResizeEnded === 'function') {
      api.onOverlayResizeEnded((payload) => {
        if (active && payload && active.token === payload.token) {
          active.token = null;
          stop(false);
        }
      });
    }

    for (const handle of handles) {
      handle.addEventListener('pointerdown', (event) => {
        if (active || event.button !== 0 || event.isPrimary === false) return;
        event.preventDefault();
        event.stopPropagation();
        const state = { pointer: event.pointerId, handle, token: null, released: false };
        active = state;
        try {
          handle.setPointerCapture(event.pointerId);
        } catch {}
        doc.documentElement.classList.add('is-resizing');
        Promise.resolve(api.startOverlayResize(handle.dataset.resizeDirection, getScale()))
          .then((result) => {
            const token = result && Number.isSafeInteger(result.token) ? result.token : null;
            if (active !== state) {
              if (token) api.endOverlayResize(token);
              return;
            }
            if (!token) return stop(false);
            state.token = token;
            state.native = result.nativePointer === true;
            // Released before the main process answered: one move to where it ended, then done.
            if (state.released) stop(true);
          })
          .catch(() => {
            if (active === state) stop(false);
          });
      });
      handle.addEventListener('pointermove', (event) => {
        if (!active || active.handle !== handle || active.pointer !== event.pointerId || !active.token) return;
        if (!(event.buttons & 1)) return stop(true);
        if (frame !== null) return;
        frame = win.requestAnimationFrame(() => {
          frame = null;
          if (active && active.token) api.moveOverlayResize(active.token);
        });
      });
      for (const name of ['pointerup', 'pointercancel']) {
        handle.addEventListener(name, (event) => {
          if (!active || active.handle !== handle || active.pointer !== event.pointerId) return;
          if (!active.token) {
            active.released = true;
            return;
          }
          stop(name === 'pointerup');
        });
      }
    }

    win.addEventListener('blur', () => {
      // A native gesture outlives the page losing focus; only a page-driven one stops here.
      if (active && !active.native) stop(false);
    });
    doc.addEventListener('visibilitychange', () => {
      if (doc.hidden) stop(false);
    });
    return { handles, stop, isActive: () => active !== null };
  }

  const exported = { attach, DIRECTIONS };
  if (typeof module === 'object' && module.exports) module.exports = exported;
  else window.OverlayResize = exported;
})();
