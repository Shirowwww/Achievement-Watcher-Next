'use strict';

const { sharedAppModulePath } = require('./sharedAppModule.js');
const rarity = require(sharedAppModulePath('util/rarity.js'));

/*
  The unlock rates of a game, asked for once per session. Started when the game launches; an unlock
  that comes first waits a little for them, then pops with the rates already on this PC.
*/

const FIRST_WAIT_MS = 1500;
const online = { ask: (appID, source) => rarity.getRarityMap(appID, { source }), kept: rarity.keptRarityMap };

// One entry per game object: `rates` once they are here, `late` once an unlock gave up waiting.
const loads = new WeakMap();

function start(game, appID, { ask } = online) {
  if (!loads.has(game)) {
    const load = { rates: null, late: false };
    load.done = Promise.resolve(ask(appID, game.source))
      .catch(() => new Map())
      .then((rates) => (load.rates = rates));
    loads.set(game, load);
  }
  return loads.get(game);
}

/** @returns {Promise<{ rates: Map<string, number>, complete: boolean }>} `complete` is false while the site has not answered. */
async function forPopup(game, appID, source = online) {
  const load = start(game, appID, source);
  if (!load.rates && !load.late) {
    let timer;
    await Promise.race([load.done, new Promise((resolve) => (timer = setTimeout(resolve, FIRST_WAIT_MS)))]);
    clearTimeout(timer);
    load.late = !load.rates;
  }
  return load.rates ? { rates: load.rates, complete: true } : { rates: source.kept(appID), complete: false };
}

module.exports = { FIRST_WAIT_MS, start, forPopup };
