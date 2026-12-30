'use strict';

/*
  What the overlay's achievement menu may change, checked against the game the overlay shows rather
  than the page's word: manual unlocks (with a picked date) and their removal go to the sidecar
  (parser/manualUnlock.js); a real re-lock edits saves, so it is refused while any game runs and is
  otherwise handed to the main window, which plans it against the whole library and asks first.
*/
const MAX_NAMES = 1000;
const MANUAL_ACTIONS = new Set(['mark-unlocked', 'clear-manual']);

function listOf(game) {
  return game && game.achievement && Array.isArray(game.achievement.list) ? game.achievement.list : [];
}

// The names asked for that the game has, once each; null when the request is malformed.
function knownNames(game, names) {
  if (!Array.isArray(names) || names.length === 0 || names.length > MAX_NAMES) return null;
  const known = new Set(listOf(game).map((achievement) => achievement && String(achievement.name)));
  const picked = [...new Set(names.filter((name) => typeof name === 'string' && known.has(name)))];
  return picked.length ? picked : null;
}

function sameGame(game, appid) {
  return Boolean(game) && typeof appid === 'string' && appid !== '' && String(game.appid) === appid;
}

// The fields of each achievement a manual change can move, for the overlay to redraw.
function stateOf(game) {
  return listOf(game)
    .filter(Boolean)
    .map((achievement) => ({
      name: String(achievement.name),
      Achieved: Boolean(achievement.Achieved),
      UnlockTime: Number(achievement.UnlockTime) || 0,
      manual: Boolean(achievement.manual),
      manualForced: Boolean(achievement.manualForced),
    }));
}

function createOverlayAchievementActions({ manualUnlock, getGame, refreshPoints = () => {}, isGameRunning, notifyMainWindow, forwardRelock, log = () => {} }) {
  function setManualState(request = {}) {
    const game = getGame();
    const { appid, action, at } = request;
    if (!sameGame(game, appid) || !MANUAL_ACTIONS.has(action)) return { changed: false };
    const names = knownNames(game, request.names);
    if (!names) return { changed: false };
    const chosen = at !== undefined && at !== null;
    if (chosen && (action !== 'mark-unlocked' || !manualUnlock.validUnlockTime(at))) return { changed: false };
    const file = manualUnlock.sidecarFile();
    if (!file) return { changed: false };
    let map = manualUnlock.readMap(file, { strict: true });
    let changed = false;
    for (const name of names) {
      const result = manualUnlock.update(map, game.appid, game.source, name, action, chosen ? at : undefined);
      map = result.map;
      changed = changed || result.changed;
    }
    if (!changed) return { changed: false, achievements: stateOf(game) };
    manualUnlock.writeMap(file, map);
    manualUnlock.applyToGame(game, map, game.appid, game.source);
    refreshPoints(game);
    log(`[overlay] ${action} for ${names.length} achievement(s) of ${game.appid}`);
    notifyMainWindow(String(game.appid));
    return { changed: true, achievements: stateOf(game), levelTotal: game.levelTotal };
  }

  function relock(request = {}) {
    const game = getGame();
    if (!sameGame(game, request.appid)) return { refusal: 'invalid' };
    const names = knownNames(game, request.names);
    if (!names) return { refusal: 'invalid' };
    // The same gate as the main window's plan: an emulator rewrites its unlocks when the game closes.
    const running = isGameRunning();
    if (running !== false) return { refusal: running ? 'running' : 'running-unknown' };
    // Without a window yet, it opens on the game and the re-lock is asked again there.
    return forwardRelock(String(game.appid), names) ? { forwarded: true } : { opened: true };
  }

  return { setManualState, relock };
}

module.exports = { createOverlayAchievementActions, knownNames, stateOf, MAX_NAMES };
