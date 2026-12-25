'use strict';

/*
  Settings > Advanced > Repair game data: what may be repaired on many games in one go. Only the
  repairs that write in steam_settings, never one that installs, moves or swaps an emulator or crack
  file: those stay a choice made game by game in Game Health. Pure.
*/

const gameHealth = require('./gameHealth.js');
const { FOREIGN_RUNTIME_CODES, BLOCKING_CODES } = require('./autoFixPlan.js');

const { ACTION } = gameHealth;
const SAFE_ACTIONS = [ACTION.REPAIR_DATA, ACTION.WRITE_CONFIG, ACTION.SET_ONLINE];
// Writing data would change nothing without the right dll, and could write another game's list while the id is in doubt.
const NEEDS_USER = [ACTION.INSTALL_RUNTIME, ACTION.SWITCH_RUNTIME, ACTION.FIX_APPID];

// The next repair to run on this report, or '' when nothing safe is left. `done` keeps each to one try.
function nextRepair(report, done = []) {
  const actions = (report && report.actions) || [];
  if (actions.some((action) => NEEDS_USER.includes(action))) return '';
  const goldberg = report && report.technical && report.technical.goldberg;
  const next = SAFE_ACTIONS.find((action) => actions.includes(action) && !done.includes(action)) || '';
  // A ColdClient loader has no emulator section, and its offline line is the one thing written there.
  if (!goldberg) return next === ACTION.SET_ONLINE ? next : '';
  const blocked = (goldberg.issues || []).some((issue) => issue && (FOREIGN_RUNTIME_CODES.has(issue.code) || BLOCKING_CODES.has(issue.code)));
  return blocked ? '' : next;
}

/*
  One game at a time, each on a fresh report: a schema repair can create the folder whose settings
  are then missing. A game that fails is logged and counted as left, and the others still go through.
  -> { fixed, left }: games that no longer need attention, games that still do.
*/
async function run({ games, inspect, repair, needsAttention, onProgress = () => {}, log = () => {} }) {
  let fixed = 0;
  for (const [index, game] of games.entries()) {
    onProgress({ game, done: index + 1, total: games.length });
    const done = [];
    try {
      let report = await inspect(game);
      for (let action = nextRepair(report, done); action; action = nextRepair(report, done)) {
        done.push(action);
        await repair(game, action, report);
        report = await inspect(game);
      }
      if (!needsAttention(report)) fixed++;
      log(`[repair-all] ${game.appid} ${done.join(', ') || 'nothing safe to repair'} -> ${report.state}`);
    } catch (err) {
      log(`[repair-all] ${game.appid} failed after ${done.join(', ') || 'no repair'} => ${err}`);
    }
  }
  return { fixed, left: games.length - fixed };
}

module.exports = { nextRepair, run, SAFE_ACTIONS };
