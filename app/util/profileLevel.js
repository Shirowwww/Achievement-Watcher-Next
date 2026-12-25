'use strict';

/*
  The profile level, on PlayStation's scale: a trophy is worth points by its grade, and each hundred
  levels asks for more points per level. An achievement with no grade of its own takes one from its
  unlock rate. The bounds are fixed, not the display settings: moving a slider must not change a level.
*/
const POINTS = Object.freeze({ platinum: 300, gold: 90, silver: 30, bronze: 15 });
const GOLD_MAX_PERCENT = 5;
const SILVER_MAX_PERCENT = 20;

// Points per level, for each hundred levels: 1 to 99, 100 to 199, and so on.
const LEVEL_COSTS = Object.freeze([60, 90, 450, 900, 1350, 1800, 2250, 2700, 3150, 3600]);
const MAX_LEVEL = 999;

function pointsForUnlock(grade, percent) {
  if (POINTS[grade]) return POINTS[grade];
  if (percent === null || percent === undefined || percent === '' || !Number.isFinite(Number(percent))) return POINTS.bronze;
  if (percent <= GOLD_MAX_PERCENT) return POINTS.gold;
  return percent <= SILVER_MAX_PERCENT ? POINTS.silver : POINTS.bronze;
}

// The points one popup brings; 0 for the kinds that unlock nothing.
function pointsForPopup({ notificationType, trophyGrade, unlockRate, rarityPercent } = {}) {
  const kind = String(notificationType || '').toLowerCase();
  if (kind === 'progress' || kind === 'playtime') return 0;
  return pointsForUnlock(kind === 'platinum' ? 'platinum' : trophyGrade, unlockRate ?? rarityPercent);
}

// { level, progress (0 to 1 inside the level), missing (points to the next level, 0 at the top) }
function levelFor(points) {
  let left = Math.max(0, Math.floor(Number(points) || 0));
  let level = 1;
  for (const [band, cost] of LEVEL_COSTS.entries()) {
    const bandEnd = Math.min((band + 1) * 100, MAX_LEVEL);
    const gained = Math.min(Math.floor(left / cost), bandEnd - level);
    level += gained;
    left -= gained * cost;
    if (level < bandEnd) return { level, progress: left / cost, missing: cost - left };
  }
  return { level: MAX_LEVEL, progress: 1, missing: 0 };
}

module.exports = { POINTS, MAX_LEVEL, pointsForUnlock, pointsForPopup, levelFor };
