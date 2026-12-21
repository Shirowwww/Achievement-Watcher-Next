'use strict';

/*
  A game's own platinum: an achievement for earning all the others ("Obtain every achievement",
  "Platinum Action Unleashed!"), or the one tied to its PlayStation platinum trophy. The notifier pops
  it as the platinum and the achievement page labels it so: both ask this file, so they cannot disagree.
  On 913 popular Steam games the rule found 66, none wrongly (two are an expansion's own, Iceborne's).
*/

const EVERY_ACHIEVEMENT =
  /(^|[^a-z])(all|every|each)( of)?( the)?( other| remaining| original| base[- ]game| non-dlc| regular| main)* ?(game )?(achievements?|trophies)([^a-z]|$)/i;
const EVERY_OTHER = /(other|remaining) (achievements?|trophies)/i;
// "Unlock all 6 pistol achievements", "Collect all trophies" (in-game ones), "Find all the trophies in...",
// "Earn all achievements for any gun", "Win all the trophies on grass".
const NOT_EVERYTHING = /(all|every) [0-9]|following|new map|trophy animal|weapon|find all|collect all (the )?trophies|win all (the )?trophies|(achievements?|trophies) for (any|each|every|a|an) /i;
// A name that says platinum over a text that says everything: "Platinum Action Unleashed!" / "You did
// everything you could do". Medal and league rows ("Kills Platinum", "World Cup (Platinum)") say neither.
const PLATINUM_NAME = /(^|[^a-z])platinum([^a-z]|$)/i;
const EVERYTHING = /(^|[^a-z])everything([^a-z]|$)/i;
const NOT_PLATINUM_NAME = /\(platinum\)|medal|league|rank|award|card/i;
// The platinum is among the rarest: within three times the rarest rate (plus half a point of noise).
const RARE_FACTOR = 3;
const RARE_SLACK = 0.5;

function looksLikePlatinum(description, displayName = '') {
  const text = String(description || '');
  const name = String(displayName || '');
  if ((EVERY_ACHIEVEMENT.test(text) || EVERY_OTHER.test(text)) && !NOT_EVERYTHING.test(text)) return true;
  return PLATINUM_NAME.test(name) && EVERYTHING.test(text) && !NOT_PLATINUM_NAME.test(`${name} ${text}`);
}

const rateOf = (achievement) => {
  const rate = Number(achievement && achievement.rarityPercent);
  return Number.isFinite(rate) && rate >= 0 && achievement.rarityPercent !== null && achievement.rarityPercent !== '' ? rate : null;
};

// The name of the list's platinum-like achievement, or null when it has none (or no clear one).
function platinumLikeName(list) {
  if (!Array.isArray(list)) return null;
  const achievements = list.filter((achievement) => achievement && typeof achievement === 'object' && achievement.name);
  const candidates = achievements.filter((achievement) => looksLikePlatinum(achievement.description, achievement.displayName));
  if (candidates.length === 0) return null;
  const rates = achievements.map(rateOf).filter((rate) => rate !== null);
  if (rates.length === 0) return candidates.length === 1 ? String(candidates[0].name) : null;
  const ceiling = Math.min(...rates) * RARE_FACTOR + RARE_SLACK;
  const rare = candidates.filter((achievement) => rateOf(achievement) !== null && rateOf(achievement) <= ceiling);
  if (rare.length === 0) return null;
  return String(rare.reduce((best, achievement) => (rateOf(achievement) < rateOf(best) ? achievement : best)).name);
}

/**
 * The game's own platinum achievement, by the one rule the notifier and the page share.
 * @param {object} game a library or Watchdog game ({ appid, achievement: { list } })
 * @param {{ lang?: string, rates?: Map<string, number>, englishList?: (appid: string) => object[]|null, twinName?: string|null }} [options]
 *   `englishList` reads the cached English schema: the rule reads English, and achievement names are
 *   the same in every language. `twinName` is the achievement tied to a PlayStation platinum.
 * @returns {string|null}
 */
function platinumNameOf(game, { lang = 'english', rates = new Map(), englishList = null, twinName = null } = {}) {
  const own = game && game.achievement && game.achievement.list;
  const has = (name) => Array.isArray(own) && own.some((achievement) => achievement && String(achievement.name) === name);
  if (twinName && has(String(twinName))) return String(twinName);
  // A list cached without rates borrows the ones the notifier already loaded for its rare badge.
  const withRate = (achievement) =>
    achievement && rateOf(achievement) === null && rates.has(achievement.name) ? { ...achievement, rarityPercent: rates.get(achievement.name) } : achievement;
  const list = Array.isArray(own) ? own.map(withRate) : own;
  const appid = String((game && (game.steamappid || game.appid)) || '');
  if (lang !== 'english' && /^\d+$/.test(appid) && typeof englishList === 'function') {
    const found = platinumLikeName(englishList(appid));
    if (found && has(found)) return found;
  }
  return platinumLikeName(list);
}

/*
  The unlock that brings a game to 100% may be its PlayStation platinum's PC twin, worded in a way
  the rule above leaves out: "Collect all Trophies" (God of War Ragnarok), "every trophy" (Days Gone),
  "All achievements obtained" (Horizon), or a list in another language. Read only for that last unlock.
*/
const word = (body) => new RegExp(`(^|[^\\p{L}])(?:${body})(?=$|[^\\p{L}])`, 'iu');
// "Achievements" in these words means the game's own list, so the text alone says it.
const ALL_ACHIEVEMENTS = [
  new RegExp(EVERY_ACHIEVEMENT.source.replace('(achievements?|trophies)', 'achievements?'), 'i'),
  word("(?:tous|toutes) les (?:autres )?succès|l['’]ensemble des (?:autres )?succès"),
  word('alle (?:anderen |übrigen )?errungenschaften'),
  word('todos los (?:demás |otros )?logros'),
  word('wszystkie (?:pozostałe |inne )?osiągnięcia'),
  word('все (?:остальные |другие )?достижения'),
  word('tüm (?:diğer )?başarımlar'),
  /(所有|全部)(其他|其它)?成就|(すべて|全て)の(他の)?実績|全実績|모든 (다른 )?업적/u,
];
// Trophies may be in-game ones (Valheim's "Collect all trophies."), and Italian and Portuguese
// Steam words also mean objectives and conquests: the list must also mark the platinum.
const ALL_TROPHIES = [
  word('(?:all|every) (?:the |of the )?(?:other |remaining )?troph(?:y|ies)'),
  word('(?:tous|toutes) les (?:autres )?trophées'),
  word('alle (?:anderen )?trophäen'),
  word('todos los (?:demás )?trofeos'),
  word('tutti (?:i|gli) (?:altri )?(?:trofei|obiettivi)'),
  word('tod[oa]s (?:os|as) (?:outr[oa]s )?(?:troféus|conquistas)'),
  word('wszystkie (?:pozostałe )?trofea'),
  word('все (?:остальные )?трофеи'),
  /所有(其他)?(奖杯|獎盃)|(すべて|全て)の(他の)?トロフィー|모든 트로피/u,
];
const NOT_ALL = /[0-9]|following|new map|trophy animal|weapon|find all|win all (the )?trophies|(achievements?|trophies) for (any|each|every|a|an) /i;
// PlayStation numbers the platinum 000 and its PC ports keep it first, or name it in the id.
const PLATINUM_ID = /platinum/i;

function collectAllWording(achievement) {
  const texts = [achievement && achievement.description, achievement && achievement.displayName].map((text) => String(text || ''));
  const says = (patterns) => texts.some((text) => !NOT_ALL.test(text) && patterns.some((pattern) => pattern.test(text)));
  if (says(ALL_ACHIEVEMENTS)) return 'achievements';
  return says(ALL_TROPHIES) ? 'trophies' : null;
}

/**
 * Whether the unlock that brings the game to 100% is its own collect-all achievement.
 * @param {{ name: string, displayName?: string, description?: string }} achievement the unlock
 * @param {object[]} list the game's list in schema order
 * @param {{ completesGame: boolean, english?: object|null }} context `completesGame` is the caller's
 *   own 100% decision; `english` is the same achievement in the cached English list, when there is one.
 * @returns {boolean}
 */
function isFinalCollectAll(achievement, list, { completesGame, english = null } = {}) {
  if (!completesGame || !achievement || achievement.name == null) return false;
  const wordings = [achievement, english].filter(Boolean).map(collectAllWording);
  if (wordings.includes('achievements')) return true;
  if (!wordings.includes('trophies')) return false;
  const first = (Array.isArray(list) ? list : []).find((entry) => entry && entry.name != null);
  return PLATINUM_ID.test(String(achievement.name)) || Boolean(first && String(first.name) === String(achievement.name));
}

module.exports = { looksLikePlatinum, platinumLikeName, platinumNameOf, isFinalCollectAll };
