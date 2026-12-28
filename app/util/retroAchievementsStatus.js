'use strict';

/*
  What the game page says about a RetroAchievements set, worked out from its achievement list:
  the points earned out of the total, the type each achievement carries, and the status of the
  game (Mastered, Completed, Beaten), one at a time, the highest reached. No Electron, no I/O.
*/

const TYPES = new Set(['progression', 'win_condition', 'missable']);

// The API spells the type "win_condition", RecompLauncher "win"; a cached or hand-written one may differ in case or separator.
function achievementType(value) {
  const type = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (type === 'win') return 'win_condition';
  return TYPES.has(type) ? type : '';
}

// The role an achievement's own list gives it, whatever the source: a source whose `type` holds a trophy grade puts it in `role`.
const roleOf = (achievement) => achievementType(achievement && (achievement.role || achievement.type));

function pointsSummary(list) {
  let earned = 0;
  let total = 0;
  for (const achievement of Array.isArray(list) ? list : []) {
    const points = Number(achievement && achievement.points) || 0;
    total += points;
    if (achievement && achievement.Achieved) earned += points;
  }
  return { earned, total };
}

/*
  Mastered: every achievement earned in hardcore. Completed: every one earned, some in softcore.
  Beaten, RetroAchievements' rule: every progression achievement and one of the win conditions, or
  every progression one alone when the set has no win condition. A set with neither type is never
  beaten, and an empty set has no status.
*/
function gameStatus(list) {
  const rows = (Array.isArray(list) ? list : []).filter(Boolean);
  if (rows.length === 0) return '';
  if (rows.every((row) => row.Achieved && row.Hardcore === true)) return 'mastered';
  if (rows.every((row) => row.Achieved)) return 'completed';
  const ofType = (type) => rows.filter((row) => achievementType(row.type) === type);
  const progression = ofType('progression');
  const winConditions = ofType('win_condition');
  if (progression.length === 0 && winConditions.length === 0) return '';
  const wonOnce = winConditions.length === 0 || winConditions.some((row) => row.Achieved);
  return wonOnce && progression.every((row) => row.Achieved) ? 'beaten' : '';
}

module.exports = { achievementType, roleOf, pointsSummary, gameStatus };
