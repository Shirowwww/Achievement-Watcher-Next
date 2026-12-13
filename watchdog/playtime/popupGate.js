'use strict';

/*
  Playtime popups wait until the Watchdog's startup is done (options loaded, watchers up); the
  session itself is tracked from the first process event, so no played time is lost. A "started"
  popup still queued when its game exits is dropped: the "played for" popup says it all.
*/
function createPlaytimePopupGate({ settleMs = 500, setTimer = setTimeout, log = () => {} } = {}) {
  let open = false;
  let queue = [];

  function offer({ appid, exit, show }) {
    if (open) return show();
    const key = String(appid);
    if (exit) queue = queue.filter((item) => item.exit || item.key !== key);
    queue.push({ key, exit: Boolean(exit), show });
    log(`[Playtime] popup for ${key} (${exit ? 'exit' : 'start'}) held until startup completes`);
    return undefined;
  }

  // Shown one after another, after a short settle, so a burst of popups does not land at once.
  function release() {
    if (open) return;
    open = true;
    const held = queue;
    queue = [];
    if (held.length === 0) return;
    const showNext = (index) => {
      if (index >= held.length) return;
      try {
        held[index].show();
      } catch (err) {
        log(`[Playtime] held popup failed: ${err && err.message ? err.message : err}`);
      }
      const next = setTimer(() => showNext(index + 1), settleMs);
      if (next && typeof next.unref === 'function') next.unref();
    };
    const first = setTimer(() => showNext(0), settleMs);
    if (first && typeof first.unref === 'function') first.unref();
  }

  return { offer, release, isOpen: () => open, held: () => queue.length };
}

module.exports = { createPlaytimePopupGate };
