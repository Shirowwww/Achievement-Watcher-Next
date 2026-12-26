'use strict';

/*
  What a game with a solo platinum counts: its total, unlocked count and percentage leave out the
  achievements the platinum leaves out (parser/soloPlatinum.js), so a finished solo game reads 100%.
  They stay in the list. The library, the stats, the overlay and the Decky panel share it.
*/

const real = (list) => (Array.isArray(list) ? list.filter(Boolean) : []);

// Whether `aside` leaves out some of the list but not all of it: a game played only with others keeps its count.
function leavesSome(list, aside) {
  if (!aside) return false;
  const out = real(list).filter((achievement) => aside.has(achievement.name)).length;
  return out > 0 && out < real(list).length;
}

/**
 * The game as its solo platinum counts it, or the game itself when nothing is left out.
 * @param {object} game
 * @param {{ has: (name: string) => boolean }|null} aside
 * @returns {object} never a changed `game`: a copy with its own `achievement` counts and list
 */
function countedGame(game, aside) {
  const list = game?.achievement?.list;
  if (!leavesSome(list, aside)) return game;
  const out = real(list).filter((achievement) => aside.has(achievement.name));
  const earned = out.filter((achievement) => Number(achievement.Achieved) === 1).length;
  const { total, unlocked } = game.achievement;
  return {
    ...game,
    achievement: {
      ...game.achievement,
      total: Math.max(Number(total) || 0, real(list).length) - out.length,
      unlocked: Math.max(0, (Number(unlocked) || 0) - earned),
      list: real(list).filter((achievement) => !aside.has(achievement.name)),
    },
  };
}

module.exports = { leavesSome, countedGame };
