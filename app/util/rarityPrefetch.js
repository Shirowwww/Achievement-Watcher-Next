'use strict';

/*
  Background fetch of the global unlock rates the trophy summary, the Library stats and the tile
  badges rank by, for games with an unlock and no rates on disk. Exophase (the console sources) is
  asked gently: a longer pace, a stop for the run once it pauses or proves unreachable, and a list
  it does not have is remembered for a week instead of being asked at every launch.
*/

const path = require('path');
const sourceIdentity = require('./sourceIdentity.js');
const { createCoverMissStore } = require('./coverRecovery.js');
const { userDataDir } = require('./userDataPath.js');

const PREFETCH_GAP_MS = 750;
const EXOPHASE_PREFETCH_GAP_MS = 5000;
const EXOPHASE_MISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function hasUnlock(game) {
  const list = game && game.achievement && game.achievement.list;
  return Array.isArray(list) && list.some((a) => a && (a.Achieved === true || a.Achieved == 1));
}

// 'exophase' or 'direct' for a game the run asks rates for, '' for one it leaves alone.
function prefetchRouteOf(game, context) {
  if (!hasUnlock(game) || !context || !context.cacheId) return '';
  // Xbox PC keeps its rates on the schema entries, so there is nothing to fetch.
  if (context.kind === 'xbox') return '';
  if (context.kind === 'emulator') return sourceIdentity.emulatorPlatformOf(context.source) ? 'exophase' : '';
  return 'direct';
}

function createExophaseMissStore({ file = path.join(userDataDir(), 'steam_cache', 'rarity_exophase_misses.json'), now } = {}) {
  return createCoverMissStore({ file, ttlMs: EXOPHASE_MISS_TTL_MS, now });
}

// How util/rarity.js words an answer that is not the list.
const HTTP_REFUSAL = /^HTTP \d{3}/;

function emptySummary() {
  return { fetchedIds: [], exophase: { fetched: 0, noList: 0, failed: 0, knownMiss: 0, stopped: '' } };
}

/*
  `fetchRates(game, context)` resolves { entries, error }; `exophaseUnavailable()` says 'paused',
  'unreachable' or ''. A game cut short by a pause, or a Steam one no server answered for, is not
  marked tried, so the next run asks it.
*/
async function prefetchRarity(games, deps) {
  const { contextOf, hasSidecar, tried, misses, fetchRates, exophaseUnavailable, wait } = deps;
  const summary = emptySummary();
  const exo = summary.exophase;
  for (const game of games) {
    const context = contextOf(game);
    const route = prefetchRouteOf(game, context);
    if (!route) continue;
    const viaExophase = route === 'exophase';
    const id = context.cacheId;
    if ((viaExophase && exo.stopped) || tried.has(id)) continue;
    if (hasSidecar(id)) {
      tried.add(id);
      continue;
    }
    if (viaExophase && misses.has(id)) {
      tried.add(id);
      exo.knownMiss += 1;
      continue;
    }
    if (viaExophase) {
      exo.stopped = exophaseUnavailable() || '';
      if (exo.stopped) continue;
    }
    tried.add(id);

    let result;
    try {
      result = await fetchRates(game, context);
    } catch (error) {
      result = { entries: [], error };
    }
    const entries = Array.isArray(result && result.entries) ? result.entries : [];
    if (entries.length > 0) {
      summary.fetchedIds.push(id);
      if (viaExophase) exo.fetched += 1;
    } else if (viaExophase) {
      exo.stopped = exophaseUnavailable() || '';
      if (exo.stopped) tried.delete(id);
      else if (result && result.error) exo.failed += 1;
      else {
        misses.add(id);
        exo.noList += 1;
      }
    } else if (result && result.error && !HTTP_REFUSAL.test(result.error.message)) {
      tried.delete(id);
    }
    if (!exo.stopped || !viaExophase) await wait(viaExophase ? EXOPHASE_PREFETCH_GAP_MS : PREFETCH_GAP_MS);
  }
  return summary;
}

// One debug.log line per run that touched Exophase, or '' when it did not.
function exophaseSummaryLine({ exophase: exo }) {
  if (!exo.fetched && !exo.noList && !exo.failed && !exo.knownMiss && !exo.stopped) return '';
  const stop = exo.stopped ? `; stopped, Exophase ${exo.stopped}` : '';
  return `[trophies] Exophase prefetch: ${exo.fetched} fetched, ${exo.noList} no list, ${exo.failed} failed, ${exo.knownMiss} known no-list skipped${stop}`;
}

module.exports = {
  PREFETCH_GAP_MS,
  EXOPHASE_PREFETCH_GAP_MS,
  EXOPHASE_MISS_TTL_MS,
  prefetchRouteOf,
  createExophaseMissStore,
  prefetchRarity,
  exophaseSummaryLine,
};
