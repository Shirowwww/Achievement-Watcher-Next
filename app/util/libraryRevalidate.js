'use strict';

/*
  A stored library the reuse check refuses (util/libraryReuse.js) is still shown and usable at once;
  the scan runs behind it and its result is merged into the tiles on screen (#269). Only a window's
  first scan does this; later ones go through keepsShownLibrary.
*/
function revalidates({ fastStart, scoped, shown }) {
  return fastStart === true && !scoped && Number(shown) > 0;
}

/*
  Whether a rescan keeps the library on screen and merges into it: any full scan after the window's
  first (F5, Settings, an account import, the refresh pass), including one after Settings changed
  sources or folders (the scan then removes and adds what changed). A scoped scan and the recheck
  that falls back to the previous list on failure keep their own path.
*/
function keepsShownLibrary({ fastStart, scoped, preserveOnFailure, shown }) {
  return fastStart !== true && !scoped && !preserveOnFailure && Number(shown) > 0;
}

/*
  After the background scan: the games it did not list leave the screen and the list, and every
  remaining game gets its new position. `kept` holds the appids the scan painted, `elements` maps an
  appid to its tile, and `removeElement` takes a tile off the page.
*/
function pruneToScan({ games, elements, kept, removeElement }) {
  let removed = 0;
  for (const [appid, element] of elements) {
    if (kept.has(appid)) continue;
    removeElement(element);
    elements.delete(appid);
    removed += 1;
  }
  const list = games.filter((game) => game && kept.has(String(game.appid)));
  const index = new Map(list.map((game, position) => [String(game.appid), position]));
  return { games: list, index, removed };
}

module.exports = { revalidates, keepsShownLibrary, pruneToScan };
