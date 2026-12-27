'use strict';

/*
  Which achievements the platinum waits for. By default ('base') the base game's, its DLC sets and
  extra trophy groups aside, as on PlayStation: Spider-Man Remastered's platinum needs 50 of 78.
  'all' waits for the whole list. A game set to a solo platinum also leaves out what needs other people
  (parser/soloPlatinum.js). The notifier, the achievement page and the trophy stats share it.
*/

const SCOPES = ['base', 'all'];
const DEFAULT_SCOPE = 'base';

const normalizeScope = (value) => (SCOPES.includes(value) ? value : DEFAULT_SCOPE);

/**
 * @param {object[]} list the game's achievements
 * @param {{ scope?: string, categoryOf?: (achievement: object) => string, aside?: { has: (name: string) => boolean }|null }} [options]
 *   `categoryOf` gives the DLC set or trophy group an achievement belongs to, '' for the base game.
 *   `aside` holds the names a solo platinum leaves out.
 * @returns {((achievement: object) => boolean)|null} whether an achievement counts for the platinum,
 *   or null when the whole list counts (scope 'all', no DLC, or a list made only of sets).
 */
function platinumFilter(list, { scope = DEFAULT_SCOPE, categoryOf = (achievement) => achievement.category, aside = null } = {}) {
  if (!Array.isArray(list)) return null;
  const isBase = (achievement) => Boolean(achievement) && !String(categoryOf(achievement) || '').trim();
  const real = list.filter((achievement) => achievement && !achievement.removed);
  const base = normalizeScope(scope) === 'all' ? 0 : real.filter(isBase).length;
  const inScope = base === 0 || base === real.length ? null : isBase;
  if (!aside) return inScope;
  const isSolo = (achievement) => Boolean(achievement) && !aside.has(achievement.name) && (!inScope || inScope(achievement));
  const solo = real.filter(isSolo).length;
  // A game played only with others has no solo platinum to give.
  return solo === 0 || solo === real.length ? inScope : isSolo;
}

// Whether every achievement of the list is earned, those Steam removed aside.
function wholeListEarned(list, isEarned = (achievement) => Boolean(achievement.Achieved)) {
  const real = (Array.isArray(list) ? list : []).filter((achievement) => achievement && !achievement.removed);
  return real.length > 0 && real.every(isEarned);
}

/**
 * Whether an earned achievement standing for the platinum (the game's own "earn them all" one, the twin
 * of a PlayStation platinum) is one yet: 'all' makes it wait for the rest of the list.
 */
const standsForPlatinum = (scope, listDone) => normalizeScope(scope) !== 'all' || Boolean(listDone);

// The trophy letter to show for such an achievement: none while it waits, so it keeps its rarity grade.
function trophyTypeInScope(type, achievement, list, scope) {
  const waits = type === 'P' && Boolean(achievement && achievement.Achieved) && !standsForPlatinum(scope, wholeListEarned(list));
  return waits ? undefined : type;
}

module.exports = { SCOPES, DEFAULT_SCOPE, normalizeScope, platinumFilter, wholeListEarned, standsForPlatinum, trophyTypeInScope };
