'use strict';

/*
  Library cover timings for one window opening or one scan, kept as counters in memory and written
  as a single line once the batch is closed and its last cover has settled. Never a line per cover.
  "cache" is the game's own art (served from steam_cache, downloaded only when missing there),
  "network" a cover that needed a provider lookup (Steam CDN, SteamDB, SteamGridDB).
*/

const OUTCOMES = ['cache', 'network', 'failed'];
const SLOWEST_KEPT = 3;
const NOOP = () => {};

// Appids only: anything that is not a short id-shaped token (a name, a path) is not printed.
function appidToken(appid) {
  const text = String(appid === undefined || appid === null ? '' : appid);
  return /^[\w.-]{1,40}$/.test(text) ? text : '?';
}

function formatCoverLine(title, { total, ms, counts, slowest }) {
  const origins = OUTCOMES.map((outcome) => `${outcome} ${counts[outcome]}`).join(', ');
  const slow = slowest.length > 0 ? `; slowest ${slowest.map(({ appid, ms: each }) => `${appid} ${Math.round(each)}ms`).join(', ')}` : '';
  return `[perf][covers] ${title}: ${total} in ${Math.round(ms)}ms - ${origins}${slow}`;
}

function createCoverTally({ title, now, log, onDone } = {}) {
  const startedAt = now();
  const counts = { cache: 0, network: 0, failed: 0 };
  let slowest = [];
  let inFlight = 0;
  let lastSettledAt = null;
  let closed = false;
  let written = false;

  const finish = () => {
    if (!closed || written || inFlight > 0) return;
    written = true;
    const total = OUTCOMES.reduce((sum, outcome) => sum + counts[outcome], 0);
    const ms = (lastSettledAt === null ? now() : lastSettledAt) - startedAt;
    log(formatCoverLine(title, { total, ms, counts, slowest }));
    if (typeof onDone === 'function') onDone();
  };

  return {
    // Returns the settle function for one cover; the first outcome given wins.
    begin(appid) {
      if (written) return NOOP;
      inFlight += 1;
      const coverStartedAt = now();
      let settled = false;
      return (outcome) => {
        if (settled) return;
        settled = true;
        inFlight -= 1;
        if (written) return;
        if (OUTCOMES.includes(outcome)) {
          lastSettledAt = now();
          counts[outcome] += 1;
          const ms = lastSettledAt - coverStartedAt;
          if (slowest.length < SLOWEST_KEPT || ms > slowest[slowest.length - 1].ms) {
            slowest = [...slowest, { appid: appidToken(appid), ms }].sort((a, b) => b.ms - a.ms).slice(0, SLOWEST_KEPT);
          }
        }
        finish();
      };
    },
    close() {
      closed = true;
      finish();
    },
  };
}

module.exports = { createCoverTally, formatCoverLine };
