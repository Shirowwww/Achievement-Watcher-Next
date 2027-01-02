'use strict';

/*
  The platinum for the games a live watcher follows (Xenia, recompiled ports, GOG, Ubisoft...), by
  the rules a save-file game follows (watchdog.js). A watcher tells how far the game is with
  `completion: { unlocked, total, achievements }` on each unlock (completionOf below). From the list:
  the game's own "earn every achievement" one pops as the platinum (util/platinumLike.js), so does a
  "collect all" one whose unlock completes the game, and otherwise the platinum popup follows the unlock that completes what the platinum waits for, the
  base game by default (util/platinumScope.js). A game tied to its PlayStation list uses the real one.
  Each unlock also carries the game's progress for the enlarged popup's bar (`gameProgress`), counted
  over what the platinum waits for, as watchdog.js counts it for a save-file game, and the DLC it is of.
  With "DLC included", its own platinum achievement is an ordinary unlock until the whole list is done.
*/

const notifyStrings = require('./notifyStrings.js');
const { sharedAppModulePath } = require('./sharedAppModule.js');
const { dlcSetOf } = require('./dlcSet.js');
const psnTrophyLink = require(sharedAppModulePath('parser/psnTrophyLinkRead.js'));
const platinumLike = require(sharedAppModulePath('util/platinumLike.js'));
const platinumScope = require(sharedAppModulePath('util/platinumScope.js'));
const soloPlatinum = require(sharedAppModulePath('parser/soloPlatinum.js'));
const { derivedPlatinumRate } = require(sharedAppModulePath('util/platinumRate.js'));

const scopeOf = (options) => platinumScope.normalizeScope(options && options.notification && options.notification.platinumScope);
const platinumOn = (options) => !(options && options.notification && options.notification.platinum === false);

const isComplete = (completion) =>
  Boolean(completion) && Number(completion.total) > 0 && Number(completion.unlocked) >= Number(completion.total);

/**
 * The completion a watcher hands with an unlock.
 * @param {{ name: string, displayName?: string, description?: string, category?: string }[]} entries the game's list
 * @param {Iterable<string>} earned names of the achievements earned so far
 * @returns {{ unlocked: number, total: number, achievements: object[] }}
 */
function completionOf(entries, earned) {
  const earnedNames = new Set([...(earned || [])].map(String));
  const achievements = (Array.isArray(entries) ? entries : [])
    .filter((entry) => entry && entry.name != null)
    .map((entry) => ({ ...entry, name: String(entry.name), earned: earnedNames.has(String(entry.name)) }));
  return { unlocked: achievements.filter((entry) => entry.earned).length, total: achievements.length, achievements };
}

const listOf = (completion) => (completion && Array.isArray(completion.achievements) ? completion.achievements : null);

// The list's own platinum achievement, or null. A list without names and texts has none to find.
function ownPlatinumName(unlock, completion) {
  const list = listOf(completion);
  return list ? platinumLike.platinumNameOf({ appid: unlock.appid, achievement: { list } }) : null;
}

// Whether this unlock is the game's own platinum achievement, or the twin of its PlayStation one.
function isOwnPlatinum(unlock, completion) {
  const name = String(unlock.achievementName);
  return psnTrophyLink.platinumTwinName(psnTrophyLink.readLink(unlock.appid)) === name || ownPlatinumName(unlock, completion) === name;
}

const wholeListDone = (completion) =>
  listOf(completion) ? platinumScope.wholeListEarned(listOf(completion), (achievement) => achievement.earned) : isComplete(completion);

function asOrdinaryUnlock({ notificationType: _type, realPlatinum: _real, trophyGrade, ...unlock }) {
  return trophyGrade && trophyGrade !== 'platinum' ? { ...unlock, trophyGrade } : unlock;
}

// The achievements the platinum waits for, or null for a watcher that only counts.
function requiredOf(options, completion, link, aside) {
  const list = listOf(completion);
  if (!list) return null;
  const inScope = platinumScope.platinumFilter(list, {
    scope: scopeOf(options),
    categoryOf: (achievement) => achievement.category || psnTrophyLink.linkedGroup(options, link, achievement.name),
    aside,
  });
  return list.filter((achievement) => !achievement.removed && (!inScope || inScope(achievement)));
}

// The game's progress for the enlarged popup, or undefined when the watcher told none.
function gameProgressOf(options, completion, link, aside = null) {
  const required = requiredOf(options, completion, link, aside);
  const counts = required
    ? { unlocked: required.filter((achievement) => achievement.earned).length, total: required.length }
    : { unlocked: Number(completion && completion.unlocked), total: Number(completion && completion.total) };
  const valid = Number.isInteger(counts.unlocked) && Number.isInteger(counts.total) && counts.total > 0 && counts.unlocked >= 0;
  return valid ? { unlocked: Math.min(counts.unlocked, counts.total), total: counts.total } : undefined;
}

function unlockDlcSet(options, unlock, completion, link) {
  const list = listOf(completion);
  if (!list) return undefined;
  return dlcSetOf(list, list.find((entry) => entry.name === String(unlock.achievementName)), {
    categoryOf: (entry) => entry.category || psnTrophyLink.linkedGroup(options, link, entry.name),
    isEarned: (entry) => entry.earned,
  });
}

// Xbox PC lists carry the rate as `rarityPct`, Epic ones as `rarity`.
const listRateOf = (achievement) => achievement.rarityPct ?? achievement.rarity;

/**
 * The share of players the 100% popup tells: the real platinum's as the achievement page derives it,
 * else the rarest of the achievements it waited for. null when none has a known rate.
 * @param {{ name: string }[]} required
 * @param {(achievement: object) => unknown} rateOf
 * @param {{ link?: object|null, appid?: string }} [game] `link` only for a real PlayStation platinum
 */
function completionRate(required, rateOf, { link = null, appid = '' } = {}) {
  const rates = (required || []).map((achievement) => [String(achievement.name), rateOf(achievement)]).filter(([, rate]) => rate != null && rate !== '');
  const known = rates.map(([, rate]) => Number(rate)).filter((rate) => rate >= 0 && rate <= 100);
  const isDlc = (name) => Boolean(link && link.trophies[name] && link.trophies[name].group);
  const rate = link ? derivedPlatinumRate(rates, { isDlc, seed: appid }) : known.length ? Math.min(...known) : null;
  return rate === null ? null : Math.round(rate * 10) / 10;
}

// Whether this unlock completes what the platinum waits for. A watcher that only counts keeps the whole list.
function completesPlatinum(options, unlock, completion, link, aside) {
  const required = requiredOf(options, completion, link, aside);
  if (!required) return isComplete(completion);
  // A DLC unlock after the base game was done is no platinum: only one the platinum waited for is.
  const counts = required.some((achievement) => achievement.name === String(unlock.achievementName));
  return required.length > 0 && counts && required.every((achievement) => achievement.earned);
}

// The unlock's own "collect all" achievement, when it is the one that brings the game to 100%.
function finalCollectAll(options, unlock, completion) {
  const list = listOf(completion);
  if (!list || !platinumOn(options) || unlock.notificationType === 'platinum') return false;
  // The last achievement of a solo platinum is not the one for collecting them all.
  if (soloPlatinum.asideFor(unlock.appid)) return false;
  const link = psnTrophyLink.readLink(unlock.appid);
  if (psnTrophyLink.platinumTwinName(link) || psnTrophyLink.linkedPlatinum(link) || ownPlatinumName(unlock, completion)) return false;
  const achievement = list.find((entry) => entry.name === String(unlock.achievementName));
  return platinumLike.isFinalCollectAll(achievement, list, { completesGame: completesPlatinum(options, unlock, completion, link) });
}

function platinumPopup(options, unlock) {
  if (!unlock || unlock.notificationType === 'platinum' || !platinumOn(options)) return null;
  const { completion, ...rest } = unlock;
  const link = psnTrophyLink.readLink(rest.appid);
  const aside = soloPlatinum.asideFor(rest.appid);
  // A list whose own achievement is the platinum already popped it with that unlock. A solo platinum
  // comes without it, unless it is earned already. With "DLC included" it popped as an ordinary unlock.
  const own = scopeOf(options) === 'all' ? null : psnTrophyLink.platinumTwinName(link) || ownPlatinumName(rest, completion);
  if (own && (!aside || (listOf(completion) || []).some((entry) => entry.name === own && entry.earned))) return null;
  if (!completesPlatinum(options, rest, completion, link, aside)) return null;
  const real = aside ? null : psnTrophyLink.linkedPlatinum(link);
  const strings = notifyStrings.forLang(options && options.achievement && options.achievement.lang);
  return {
    source: rest.source,
    appid: rest.appid,
    notificationType: 'platinum',
    realPlatinum: Boolean(real),
    gameDisplayName: rest.gameDisplayName,
    achievementDisplayName: real ? real.name : rest.gameDisplayName,
    achievementDescription: real ? real.description : aside ? strings.platinumSoloDesc : strings.platinumDesc,
    // The game's icon as the preview shows it, before the icon of the unlock that completed it.
    icon: (real && real.icon) || rest.gameIcon || rest.icon,
    gameIcon: rest.gameIcon,
    image: rest.image,
    // No `rarityPercent`: the platinum has its own look and sound, never those of a rare unlock.
    unlockRate: completionRate(requiredOf(options, completion, link, aside), listRateOf, { link: real ? link : null, appid: rest.appid }),
    time: rest.time,
    gameProgress: rest.gameProgress && { unlocked: rest.gameProgress.total, total: rest.gameProgress.total },
  };
}

const withPlatinumAttribution = (opts, gameName, title) =>
  opts && opts.toast ? { ...opts, toast: { ...opts.toast, attribution: `${gameName} · ${title}` } } : opts;

// Wraps a watcher's notify: the unlock goes out first, then the platinum popup once per game and session.
function withCompletionPopup(notify, getOptions) {
  const completed = new Set();
  return async (payload, opts) => {
    const { completion, ...told } = payload || {};
    const options = getOptions();
    const link = completion ? psnTrophyLink.readLink(told.appid) : null;
    const dlcSet = unlockDlcSet(options, told, completion, link);
    const counted = {
      ...told,
      ...(told.gameProgress || !completion ? {} : { gameProgress: gameProgressOf(options, completion, link, soloPlatinum.asideFor(told.appid)) }),
      ...(dlcSet ? { dlcSet } : {}),
    };
    const title = notifyStrings.forLang(options && options.achievement && options.achievement.lang).platinumTitle;
    const key = `${told.source}:${told.appid}`;
    // A watcher that tells no completion (RecompLauncher, RetroAchievements) cannot say what is left: nothing waits.
    const ownInAll = Boolean(completion) && scopeOf(options) === 'all' && isOwnPlatinum(told, completion);
    // Told after the unlock that completed the list, it would be a second platinum.
    const held = ownInAll && (!wholeListDone(completion) || (completed.has(key) && !soloPlatinum.asideFor(told.appid)));
    const unlock = held ? asOrdinaryUnlock(counted) : counted;
    if (ownInAll && !held) completed.add(key);
    // The game's own platinum achievement pops as the platinum, in place of a normal popup.
    const own = !held && platinumOn(options) && unlock.notificationType !== 'platinum' ? ownPlatinumName(unlock, completion) : null;
    if (own && own === String(unlock.achievementName)) {
      return notify({ ...unlock, notificationType: 'platinum', realPlatinum: true }, withPlatinumAttribution(opts, unlock.gameDisplayName, title));
    }
    if (!completed.has(key) && finalCollectAll(options, unlock, completion)) {
      completed.add(key);
      return notify({ ...unlock, notificationType: 'platinum', realPlatinum: true }, withPlatinumAttribution(opts, unlock.gameDisplayName, title));
    }
    const result = await notify(unlock, opts);
    const popup = platinumPopup(options, { ...unlock, completion });
    if (!popup || completed.has(key)) return result;
    completed.add(key);
    await notify(popup, withPlatinumAttribution(opts, unlock.gameDisplayName, title));
    return result;
  };
}

module.exports = { completionOf, completionRate, gameProgressOf, platinumPopup, withCompletionPopup };
