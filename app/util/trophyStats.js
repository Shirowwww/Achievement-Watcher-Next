'use strict';

/*
  The profile's trophy showcase.

  Platinum is a game whose base game is at 100%, or the earned platinum trophy of a game that has one (platinumEarnedAt),
  not an achievement. Every unlocked achievement is graded by its
  global unlock rate with the tiers the rarity badges and notifications use (rarityTiers.js). By
  default that is gold up to 5%, silver up to 10%, bronze up to 15%, and anything more common, or
  with no known rate, is common. In trophy mode every unlock is graded.

  Only games the player has started count: launched at least once, or with an unlock. A library
  full of never-launched games would otherwise sink every average without saying anything about
  the player.
*/

const rarityTiers = require('./rarityTiers.js');
const { normalizeScope, platinumFilter } = require('./platinumScope.js');
const { POINTS, pointsForUnlock } = require('./profileLevel.js');
const { leavesSome } = require('./soloCounts.js');

// How many of the rarest unlocks the stats panel lists.
const RAREST_COUNT = 10;

// PlayStation trophies carry their own grade. The platinum trophy itself is a single achievement, so
// it ranks with the gold ones; the game it completes is what the platinum counter counts.
const NATIVE_GRADES = { P: 'gold', G: 'gold', S: 'silver', B: 'bronze' };

function isInstalled(game) {
  return Boolean(game && (game.installed === true || game.installed === 1 || game.installed === '1'));
}

function isAchieved(achievement) {
  return Boolean(achievement && (achievement.Achieved === true || achievement.Achieved == 1));
}

function unlockedCount(game) {
  const total = Number(game.achievement.total) || 0;
  return Math.min(total, Number.parseInt(game.achievement.unlocked, 10) || 0);
}

function defaultIsStarted(game) {
  return unlockedCount(game) > 0 || Number(game.playtime) > 0 || Number(game.lastplayed) > 0;
}

// Games with an achievement set that the player has launched or unlocked something in.
function startedGames(games, { installedOnly = false, isStarted = defaultIsStarted } = {}) {
  return (Array.isArray(games) ? games : []).filter((game) => {
    if (!game || !game.achievement || Number(game.achievement.total) <= 0) return false;
    if (installedOnly && !isInstalled(game)) return false;
    return unlockedCount(game) > 0 || Boolean(isStarted(game));
  });
}

// A PlayStation trophy's own letter, or the one of the PlayStation release a game is tied to.
function nativeTypeOf(game, achievement, trophyTypeOf) {
  const own = achievement && achievement.type;
  return String(own || (typeof trophyTypeOf === 'function' ? trophyTypeOf(game, achievement) : '') || '').toUpperCase();
}

/*
  When a game earned its platinum, or null. A game with a platinum trophy of its own has it once that
  trophy is earned, DLC trophies left or not, as on the console; any other game once its base game is
  at 100%, its DLC sets (`categoryOf(game, achievement)`, as the achievement page groups them) aside.
  With a solo platinum (`aside`), once all the rest is, whatever its own platinum still asks for.
  In the 'all' scope the DLC count too, and only a console's own trophy gives it before the list is done.
*/
const ownCategory = (game, achievement) => achievement.category;
const latestUnlock = (list) => list.reduce((latest, a) => (isAchieved(a) ? Math.max(latest, Number(a.UnlockTime) || 0) : latest), 0);

function platinumEarnedAt(game, trophyTypeOf = null, categoryOf = ownCategory, aside = null, scope = undefined) {
  const wholeList = normalizeScope(scope) === 'all';
  const list = Array.isArray(game?.achievement?.list) ? game.achievement.list : [];
  const trophy = list.find((achievement) => nativeTypeOf(game, achievement, wholeList ? null : trophyTypeOf) === 'P');
  if (trophy && (isAchieved(trophy) || !aside)) return isAchieved(trophy) ? Number(trophy.UnlockTime) || 0 : null;
  if (aside) {
    const inScope = platinumFilter(list, { scope, categoryOf: (achievement) => categoryOf(game, achievement), aside });
    const solo = list.filter((achievement) => achievement && !achievement.removed && (!inScope || inScope(achievement)));
    return solo.length > 0 && solo.every(isAchieved) ? latestUnlock(solo) : null;
  }
  const real = list.filter(Boolean);
  const base = real.filter((achievement) => wholeList || !String(categoryOf(game, achievement) || '').trim());
  // A list made only of sets has no base game to tell apart: the whole list counts, as before.
  if (base.length && base.length < real.length) return base.every(isAchieved) ? latestUnlock(base) : null;
  if (unlockedCount(game) < (Number(game.achievement.total) || 0)) return null;
  return latestUnlock(list);
}

function tierFor(type, percent, grading) {
  const native = NATIVE_GRADES[type];
  if (native) return native;
  return rarityTiers.tierFor(percent, grading.mode, grading.thresholds) || 'common';
}

// The global unlock % of an achievement in its game's rates, or null.
function rateIn(rates, achievement) {
  const raw = rates ? rates.get(String(achievement.name)) : undefined;
  return raw === undefined || raw === null || !Number.isFinite(Number(raw)) ? null : Number(raw);
}

// What one achievement brings to the level; a platinum trophy counts with its game, not here.
const pointsOf = (type, percent) => (type === 'P' ? 0 : pointsForUnlock(NATIVE_GRADES[type], percent));

// What one row of a list says it brings: its platinum shows what the whole game's is worth.
function pointsOfRow(game, achievement, percent, trophyTypeOf = null) {
  const type = nativeTypeOf(game, achievement, trophyTypeOf);
  return type === 'P' ? POINTS.platinum : pointsOf(type, percent);
}

/*
  What one game brings to the profile's points, and all it can: { earned, total }. Takes the options of
  calculateTrophyStats. What a solo platinum leaves out is only in the total once earned, so a finished one is full.
*/
function gamePoints(game, { rarityOf = null, trophyTypeOf = null, categoryOf = ownCategory, asideOf = () => null, scope } = {}) {
  const list = (Array.isArray(game?.achievement?.list) ? game.achievement.list : []).filter(Boolean);
  if (list.length === 0) return { earned: 0, total: 0 };
  const aside = asideOf(game);
  const skips = leavesSome(list, aside);
  const rates = typeof rarityOf === 'function' ? rarityOf(game) : null;
  let earned = platinumEarnedAt(game, trophyTypeOf, categoryOf, aside, scope) === null ? 0 : POINTS.platinum;
  let total = POINTS.platinum;
  for (const achievement of list) {
    const points = pointsOf(nativeTypeOf(game, achievement, trophyTypeOf), rateIn(rates, achievement));
    if (isAchieved(achievement)) earned += points;
    else if (skips && aside.has(achievement.name)) continue;
    total += points;
  }
  return { earned, total };
}

/*
  `rarityOf(game)` returns a Map of achievement name to global unlock %, or null when the game has
  no known rates. It is injected because the rates live in the renderer's on-disk cache, as is `trophyTypeOf(game,
  achievement)`, the P/G/S/B letter of the PlayStation trophy an achievement is tied to.
*/
function calculateTrophyStats(games, { installedOnly = false, isStarted = defaultIsStarted, rarityOf = null, trophyTypeOf = null, categoryOf = ownCategory, asideOf = () => null, scope, mode, thresholds } = {}) {
  const grading = { mode, thresholds };
  const counted = startedGames(games, { installedOnly, isStarted });
  const stats = {
    games: counted.length,
    platinum: 0,
    gold: 0,
    silver: 0,
    bronze: 0,
    common: 0,
    unranked: 0,
    points: 0,
    platinumGames: [],
    rarest: [],
  };

  for (const game of counted) {
    const list = Array.isArray(game.achievement.list) ? game.achievement.list : [];
    const completedAt = platinumEarnedAt(game, trophyTypeOf, categoryOf, asideOf(game), scope);
    if (completedAt !== null) {
      stats.platinum += 1;
      stats.points += POINTS.platinum;
      stats.platinumGames.push({ game, completedAt });
    }

    const rates = typeof rarityOf === 'function' ? rarityOf(game) : null;
    for (const achievement of list) {
      if (!isAchieved(achievement)) continue;
      const percent = rateIn(rates, achievement);
      const type = nativeTypeOf(game, achievement, trophyTypeOf);
      const tier = tierFor(type, percent, grading);
      stats[tier] += 1;
      stats.points += pointsOf(type, percent);
      if (percent === null && !NATIVE_GRADES[type]) stats.unranked += 1;
      // Kept sorted and capped as it goes: a large library has tens of thousands of unlocks.
      if (percent !== null && (stats.rarest.length < RAREST_COUNT || percent < stats.rarest[stats.rarest.length - 1].percent)) {
        const entry = { game, achievement, percent, tier };
        const at = stats.rarest.findIndex((other) => percent < other.percent);
        if (at === -1) stats.rarest.push(entry);
        else stats.rarest.splice(at, 0, entry);
        if (stats.rarest.length > RAREST_COUNT) stats.rarest.pop();
      }
    }
  }

  stats.platinumGames.sort((a, b) => b.completedAt - a.completedAt);
  return stats;
}

/*
  Every unlocked achievement of the started games, rarest first, for the stats panel's full list.
  Built only when that list opens: sorting every unlock has no place in the header refresh.
  Achievements with no known rate go last, most recent unlock first.
*/
function listUnlockedByRarity(games, { installedOnly = false, isStarted = defaultIsStarted, rarityOf = null, trophyTypeOf = null, mode, thresholds } = {}) {
  const grading = { mode, thresholds };
  const out = [];
  for (const game of startedGames(games, { installedOnly, isStarted })) {
    const list = Array.isArray(game.achievement.list) ? game.achievement.list : [];
    const rates = typeof rarityOf === 'function' ? rarityOf(game) : null;
    for (const achievement of list) {
      if (!isAchieved(achievement)) continue;
      const percent = rateIn(rates, achievement);
      out.push({ game, achievement, percent, tier: tierFor(nativeTypeOf(game, achievement, trophyTypeOf), percent, grading), unlockedAt: Number(achievement.UnlockTime) || 0 });
    }
  }
  return out.sort((a, b) => {
    if (a.percent === null || b.percent === null) {
      if (a.percent !== b.percent) return a.percent === null ? 1 : -1;
      return b.unlockedAt - a.unlockedAt;
    }
    return a.percent - b.percent || b.unlockedAt - a.unlockedAt;
  });
}

const GRADE_TIERS = { P: 'platinum', G: 'gold', S: 'silver', B: 'bronze' };
const emptyBreakdown = () => ({ platinum: { earned: 0, total: 0 }, gold: { earned: 0, total: 0 }, silver: { earned: 0, total: 0 }, bronze: { earned: 0, total: 0 } });

// A game's trophies by PlayStation grade (earned of total), or null when none carries a grade.
function gradeBreakdown(game, trophyTypeOf = null) {
  const list = Array.isArray(game?.achievement?.list) ? game.achievement.list : [];
  const out = emptyBreakdown();
  let graded = false;
  for (const achievement of list) {
    const tier = GRADE_TIERS[nativeTypeOf(game, achievement, trophyTypeOf)];
    if (!tier) continue;
    graded = true;
    out[tier].total += 1;
    if (isAchieved(achievement)) out[tier].earned += 1;
  }
  return graded ? out : null;
}

// The same, added up over the games that have grades; null when no game has any.
function sumGradeBreakdowns(games, { installedOnly = false, trophyTypeOf = null } = {}) {
  const out = { games: 0, ...emptyBreakdown() };
  for (const game of Array.isArray(games) ? games : []) {
    if (!game || (installedOnly && !isInstalled(game))) continue;
    const one = gradeBreakdown(game, trophyTypeOf);
    if (!one) continue;
    out.games += 1;
    for (const tier of Object.values(GRADE_TIERS)) {
      out[tier].earned += one[tier].earned;
      out[tier].total += one[tier].total;
    }
  }
  return out.games ? out : null;
}

module.exports = { gamePoints, pointsOfRow, rateIn, gradeBreakdown, sumGradeBreakdowns, calculateTrophyStats, listUnlockedByRarity, platinumEarnedAt, startedGames, defaultIsStarted, RAREST_COUNT };
