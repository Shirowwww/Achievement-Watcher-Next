'use strict';

/*
  The order an overlay opening reads its game in (#245): the copy on disk, for a moment only, then the
  full answer behind the window already on screen. A game newly run can need the network or a whole
  library walk, which held the overlay back for 11 to 25 seconds.
*/

// Long enough for a normal read from disk (20 to 40 ms), too short to be felt as a wait.
const SHOW_WAIT_MS = 250;

/*
  loadSaved(appid) reads what is on disk, loadFresh(appid) may take as long as it needs; either gives
  a game or nothing. A newer opening, or cancel() once the overlay closes, silences an older one.
*/
function createOverlayLoad({ loadSaved, loadFresh, waitMs = SHOW_WAIT_MS, log = () => {} }) {
  let turn = 0;

  const settled = (load, appid) =>
    Promise.resolve()
      .then(() => load(appid))
      .then((game) => game || null)
      .catch((err) => {
        log(`[overlay] ${appid} could not be read: ${(err && err.message) || err}`);
        return null;
      });

  async function finish(appid, saved, answered, isCurrent, update) {
    const kept = await saved;
    if (!isCurrent()) return;
    // Taken before the caller dresses the game it was given.
    const before = answered ? answered.text : JSON.stringify(kept);
    if (!answered && kept) update(kept, { done: false });
    const fresh = await settled(loadFresh, appid);
    if (!isCurrent()) return;
    if (!kept || (fresh && JSON.stringify(fresh) !== before)) update(fresh, { done: true });
  }

  /*
    Resolves to { game } once there is something to show, game null while it is still being read, or
    to null when another opening took over. `update(game, { done })` brings what comes later; a null
    game then means there is none.
  */
  async function open(appid, update) {
    const mine = ++turn;
    const isCurrent = () => mine === turn;
    const saved = settled(loadSaved, appid);
    let timer;
    const late = new Promise((resolve) => {
      timer = setTimeout(resolve, waitMs, null);
    });
    const answered = await Promise.race([saved.then((game) => ({ game, text: JSON.stringify(game) })), late]);
    clearTimeout(timer);
    if (!isCurrent()) return null;
    finish(appid, saved, answered, isCurrent, update).catch((err) => log(`[overlay] ${appid} could not be refreshed: ${err.message || err}`));
    return { game: answered ? answered.game : null };
  }

  return {
    open,
    cancel: () => {
      turn += 1;
    },
  };
}

module.exports = { createOverlayLoad, SHOW_WAIT_MS };
