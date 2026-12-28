'use strict';

/*
  The profile level, on PlayStation's scale: a trophy is worth points by its grade, and each hundred
  levels asks for more points per level. An achievement with no grade of its own takes one from its
  unlock rate. The bounds are fixed, not the display settings: moving a slider must not change a level.
*/
const POINTS = Object.freeze({ platinum: 300, gold: 90, silver: 30, bronze: 15 });
const GOLD_MAX_PERCENT = 5;
const SILVER_MAX_PERCENT = 20;
// Under the gold bound the points climb as the rate falls; the floor keeps them below a platinum.
const RAREST_PERCENT = 0.5;
const pointsForRare = (percent) => Math.round(POINTS.gold * Math.sqrt(GOLD_MAX_PERCENT / Math.max(percent, RAREST_PERCENT)));
const RAREST_POINTS = pointsForRare(RAREST_PERCENT);

// Points per level, for each hundred levels: 1 to 99, 100 to 199, and so on.
const LEVEL_COSTS = Object.freeze([60, 90, 450, 900, 1350, 1800, 2250, 2700, 3150, 3600]);
const MAX_LEVEL = 999;

function pointsForUnlock(grade, percent) {
  if (POINTS[grade]) return POINTS[grade];
  if (percent === null || percent === undefined || percent === '' || !Number.isFinite(Number(percent))) return POINTS.bronze;
  if (percent <= GOLD_MAX_PERCENT) return pointsForRare(percent);
  return percent <= SILVER_MAX_PERCENT ? POINTS.silver : POINTS.bronze;
}

// The points one popup brings; 0 for the kinds that unlock nothing.
function pointsForPopup({ notificationType, trophyGrade, unlockRate, rarityPercent } = {}) {
  const kind = String(notificationType || '').toLowerCase();
  if (kind === 'progress' || kind === 'playtime') return 0;
  return pointsForUnlock(kind === 'platinum' ? 'platinum' : trophyGrade, unlockRate ?? rarityPercent);
}

/*
  The rank climbs on the same points but far more slowly: each step costs more than the one before,
  so the first ones come early and Diamond stays rare. Division 4 is the first of a tier, 1 the last.
*/
const RANK_TIERS = Object.freeze(['bronze', 'silver', 'gold', 'platinum', 'diamond']);
const DIVISIONS = Object.freeze(['IV', 'III', 'II', 'I']);
const RANK_COST = 2500;
const LAST_RANK = RANK_TIERS.length * DIVISIONS.length - 1;
const rankStart = (index) => RANK_COST * index * index;
const rankAt = (index) => ({ tier: RANK_TIERS[Math.floor(index / DIVISIONS.length)], division: DIVISIONS[index % DIVISIONS.length] });

// { tier, division, progress (0 to 1 inside the rank), missing (points to `next`), next (null at the top) }
function rankFor(points) {
  const total = Math.max(0, Math.floor(Number(points) || 0));
  const index = Math.min(Math.floor(Math.sqrt(total / RANK_COST)), LAST_RANK);
  if (index === LAST_RANK) return { ...rankAt(index), progress: 1, missing: 0, next: null };
  const end = rankStart(index + 1);
  return { ...rankAt(index), progress: (total - rankStart(index)) / (end - rankStart(index)), missing: end - total, next: rankAt(index + 1) };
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

module.exports = { POINTS, RAREST_POINTS, GOLD_MAX_PERCENT, SILVER_MAX_PERCENT, MAX_LEVEL, pointsForUnlock, pointsForPopup, levelFor, rankFor };
