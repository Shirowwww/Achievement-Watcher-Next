'use strict';

/*
  A stored library the reuse check refuses (util/libraryReuse.js) is still shown and usable at once;
  the scan runs behind it and its result is merged into the tiles on screen (#269). Only a window's
  first scan does this: later scans (F5, Settings) start from what is already in memory.
*/
function revalidates({ fastStart, scoped, shown }) {
  return fastStart === true && !scoped && Number(shown) > 0;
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

module.exports = { revalidates, pruneToScan };
