'use strict';

/*
  The PlayStation release of a game played elsewhere, found by name in the catalog, its achievements
  tied to trophies by name or description: the trophy mode then shows real grades and the platinum
  instead of grades worked out from unlock rates. One file per game, also read by the Watchdog.
*/

const crypto = require('crypto');
const path = require('path');
const lib = require('./psnLibrary.js');
const catalog = require('./psnCatalog.js');
const read = require('./psnTrophyLinkRead.js');
const cacheFreshness = require('../util/cacheFreshness.js');
const mt = require('../util/machineTranslation.js');
const { officialTexts } = require('./psnOfficialTexts.js');

// A grade never changes once found; a game with no PlayStation release is looked at again later.
const LINK_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const MISS_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
const MAX_CANDIDATES = 3;
const MIN_MATCHED = 3;
// Raised when a link is built differently: older links are made again on the next pass.
const LINK_VERSION = 3;
// Below half of the smaller list, a list with the same name is another game.
const MIN_SHARE = 0.5;
// "Definitive Edition" on one store is often the plain name on the other.
const EDITION_SUFFIX = /\s*[-:]?\s*(game of the year|goty|definitive|complete|deluxe|remastered|enhanced|ultimate|gold|director s cut)( edition)?$/;
const SUBTITLE_SEPARATORS = [':', ' - ', ' \u2013 ', ' \u2014 ', ' ('];
// A list found under the name without its subtitle: a game of the same series shares a few names.
const LOOSE_MATCH = { share: 0.8 };

const linkFile = (appid) => read.linkFile(appid, lib.cacheRoot());

const readRawLink = (appid) => (read.safeKey(appid) ? lib.readJsonAsync(linkFile(appid)) : null);

const readLink = (appid) => read.readLink(appid, lib.cacheRoot());

// Asked for every game after every scan, in the main process: read without holding it.
// `pictures`: a link made before it kept the trophies' pictures is made again to get them, and so is
// one never asked for its texts in `textsLang`.
async function isFresh(appid, locale, { pictures = false, textsLang = '' } = {}) {
  const link = await readRawLink(appid);
  if (!link || link.locale !== locale || link.version !== LINK_VERSION) return false;
  if (pictures && link.listId && !link.pictures && !cacheFreshness.keepsExpired()) return false;
  if (textsLang && link.listId && link.textsLang !== textsLang && !cacheFreshness.keepsExpired()) return false;
  return cacheFreshness.isFresh(Date.now() - Number(link.checkedAt || 0), link.listId ? LINK_MAX_AGE_MS : MISS_MAX_AGE_MS);
}

// The newest console first: its list is the one the PC release usually copies.
const newestFirst = (lists) => [...lists].sort((a, b) => Number(b.service === 'trophy2') - Number(a.service === 'trophy2')).slice(0, MAX_CANDIDATES);

const firstNonEmpty = (lookup, names) => names.map((name) => lookup(name)).find((lists) => lists.length > 0);

// Under its exact name, then without its edition, then the same with its numbers written another way.
function candidatesFor(name) {
  return newestFirst(firstNonEmpty(catalog.listsNamed, [name, bareName(name)]) || firstNonEmpty(catalog.listsNumbered, [name, bareName(name)]) || []);
}

const bareName = (name) => lib.normalizedName(name).replace(EDITION_SUFFIX, '');

/*
  The name before its last subtitle or qualifier, for a second try: "Sea of Thieves: 2026 Edition",
  "Grand Theft Auto V Enhanced (PC)". Empty when that changes nothing the first try did not.
*/
function withoutSubtitle(name) {
  const cleaned = lib.cleanTitleName(name);
  const at = Math.max(...SUBTITLE_SEPARATORS.map((separator) => cleaned.lastIndexOf(separator)));
  const cut = at > 0 ? cleaned.slice(0, at).trim() : '';
  return cut && bareName(cut) && bareName(cut) !== bareName(cleaned) ? cut : '';
}

// The cut part may be a real subtitle (Hollow Knight: Silksong), so most achievements must tie.
function looseCandidates(name, tried) {
  const short = withoutSubtitle(name);
  const seen = new Set(tried.map((list) => list.id));
  return short ? candidatesFor(short).filter((list) => !seen.has(list.id)) : [];
}

/*
  The catalog first, then the store for a game no public hunter played. `budget.store` caps the store
  lookups of one pass; a game left over is not marked as missing, so the next pass takes it.
*/
async function findCandidates(ctx, name, budget) {
  const known = candidatesFor(name);
  if (known.length || !budget) return { lists: known, settled: true };
  if (budget.store <= 0) return { lists: [], settled: false };
  budget.store -= 1;
  let lists = await catalog.listsFromStore(ctx, name);
  const base = bareName(name);
  if (!lists.length && base !== lib.normalizedName(name)) lists = await catalog.listsFromStore(ctx, base);
  return { lists: newestFirst(lists), settled: true };
}

// Ties each achievement to one trophy: the same name first, then the same description.
function matchTrophies(achievements, trophies) {
  const nonPlatinum = trophies.filter((trophy) => trophy.trophyType !== 'platinum');
  const used = new Set();
  const byKey = (key) => {
    const index = new Map();
    for (const trophy of nonPlatinum) {
      const value = lib.normalizedName(trophy[key]);
      if (value && !index.has(value)) index.set(value, trophy);
    }
    return index;
  };
  const byName = byKey('trophyName');
  const byDetail = byKey('trophyDetail');
  const matched = new Map();
  for (const [index, field] of [
    [byName, 'displayName'],
    [byDetail, 'description'],
  ]) {
    for (const achievement of achievements) {
      if (!achievement || matched.has(achievement.name)) continue;
      const trophy = index.get(lib.normalizedName(achievement[field]));
      if (trophy && !used.has(trophy.trophyId)) {
        used.add(trophy.trophyId);
        matched.set(achievement.name, trophy);
      }
    }
  }
  // A game's own "everything unlocked" achievement often bears the platinum's name: it is that trophy.
  const platinum = trophies.find((trophy) => trophy.trophyType === 'platinum');
  const platinumName = platinum && lib.normalizedName(platinum.trophyName);
  const twin = platinumName && achievements.find((achievement) => achievement && !matched.has(achievement.name) && lib.normalizedName(achievement.displayName) === platinumName);
  if (twin) matched.set(twin.name, platinum);
  return { matched, size: nonPlatinum.length };
}

const httpsUrl = (value) => (String(value || '').startsWith('https://') ? value : '');

function buildLink(candidate, definitions, groups, matched, locale) {
  const groupNames = new Map(((groups && groups.trophyGroups) || []).filter((group) => group.trophyGroupId !== 'default').map((group) => [String(group.trophyGroupId), String(group.trophyGroupName || '')]));
  const trophies = {};
  for (const [name, trophy] of matched) {
    const group = groupNames.get(String(trophy.trophyGroupId || 'default'));
    const icon = httpsUrl(trophy.trophyIconUrl);
    trophies[name] = { type: lib.TYPE_LETTER[trophy.trophyType] || 'B', ...(group ? { group } : {}), ...(icon ? { icon } : {}) };
  }
  const platinum = definitions.trophies.find((trophy) => trophy.trophyType === 'platinum');
  return {
    version: LINK_VERSION,
    checkedAt: Date.now(),
    locale,
    pictures: true,
    listId: candidate.id,
    platform: candidate.platform,
    service: candidate.service === 'trophy2' ? 'trophy2' : 'trophy',
    trophies,
    platinum: platinum
      ? { id: String(platinum.trophyId), name: String(platinum.trophyName || ''), description: String(platinum.trophyDetail || ''), icon: httpsUrl(platinum.trophyIconUrl) }
      : null,
  };
}

/*
  `game` is { appid, name, achievements: [{ name, displayName, description }] } in the app language;
  `english` the same achievements in English when the store gave them, a second chance to match.
  Without that copy the game's own texts are tried against the English trophies: a store with no
  translation (LEGO Batman: Legacy of the Dark Knight) answers in English whatever was asked.
*/
const sonyLoader = (ctx, englishCtx) => (candidate) => {
  const title = { npCommunicationId: candidate.id, npServiceName: candidate.service };
  return {
    definitions: () => lib.fetchDefinitions(ctx, title, { withGroups: true }),
    english: englishCtx ? async () => (await lib.fetchDefinitions(englishCtx, title, { withGroups: false })).definitions : null,
  };
};

// The archive answers in English for a list it does not hold in the language asked.
function isTranslated(trophies, englishTrophies) {
  const english = new Map((englishTrophies || []).map((trophy) => [trophy.trophyId, trophy.trophyDetail]));
  return trophies.some((trophy) => trophy.trophyDetail && english.has(trophy.trophyId) && english.get(trophy.trophyId) !== trophy.trophyDetail);
}

/*
  The candidate list whose trophies match the most achievements, above MIN_MATCHED and `share` of the
  smaller list, or null. `load(candidate)` gives { definitions(), english() }: the list in the link's
  language, and the same trophies in English (same trophyId) for a second chance, or no `english`.
  A game that wants its texts (`textsLang`) takes, of two lists that match as well, a translated one.
*/
async function bestCandidate(game, lists, load, english, { share = MIN_SHARE } = {}) {
  const englishTexts = Array.isArray(english) ? english : game.achievements;
  let best = null;
  for (const candidate of lists) {
    const source = load(candidate);
    const { definitions, groups } = await source.definitions();
    const trophies = (definitions && definitions.trophies) || [];
    const { matched, size } = matchTrophies(game.achievements, trophies);
    const comparable = Math.min(game.achievements.length, size);
    let englishTrophies = null;
    if (source.english && (matched.size < comparable || game.textsLang)) {
      const englishDefs = await source.english();
      englishTrophies = (englishDefs && englishDefs.trophies) || null;
      const byId = new Map(trophies.map((trophy) => [trophy.trophyId, trophy]));
      const englishMatched = matchTrophies(englishTexts, englishTrophies || []).matched;
      for (const [name, trophy] of englishMatched) if (!matched.has(name) && byId.has(trophy.trophyId)) matched.set(name, byId.get(trophy.trophyId));
    }
    const needed = Math.max(MIN_MATCHED, Math.ceil(share * comparable));
    const translated = Boolean(game.textsLang) && isTranslated(trophies, englishTrophies);
    const better = !best || matched.size > best.matched.size || (matched.size === best.matched.size && translated && !best.translated);
    if (matched.size >= needed && better) best = { candidate, definitions, groups, matched, englishTrophies, translated };
  }
  return best;
}

/*
  A link made again, that no list answers this time, stays as it was: its grades and platinum still
  hold. One made again for its pictures is left until it ages out, an aged one as long as a miss.
*/
function keepWorkingLink(appid, locale, textsLang) {
  const known = readLink(appid);
  if (!known || known.version !== LINK_VERSION || known.locale !== locale) return false;
  const checkedAt = Math.max(Number(known.checkedAt) || 0, Date.now() - LINK_MAX_AGE_MS + MISS_MAX_AGE_MS);
  lib.writeJson(linkFile(appid), { ...known, checkedAt, pictures: true, ...(textsLang ? { textsLang } : {}) });
  return true;
}

/*
  Keeps the official texts of `game`, under its Steam id too: the Watchdog announces a GOG or Epic
  copy under that one. Without the English trophies, or when the translated list did not answer, they
  are asked for again in days, not a month.
*/
function saveTexts(game, best, english, onTexts) {
  if (!game.textsLang) return {};
  const unanswered = Boolean(best.definitions && best.definitions.unanswered);
  const texts = unanswered ? null : officialTexts({ achievements: game.achievements, matched: best.matched, englishTrophies: best.englishTrophies, english, lang: game.textsLang });
  if (!texts) return { textsLang: game.textsLang, checkedAt: Date.now() - LINK_MAX_AGE_MS + MISS_MAX_AGE_MS };
  const root = lib.getUserDataPath();
  if (mt.saveOfficial(root, game.textsLang, game.appid, texts)) onTexts(game.appid);
  if (game.steamId && game.steamId !== game.appid) {
    const own = mt.readRecord(root, game.textsLang, game.steamId).official;
    mt.saveOfficial(root, game.textsLang, game.steamId, { ...own, ...texts });
  }
  return { textsLang: game.textsLang };
}

// The lists already looked at, so a scan that changed nothing reads none of them again.
const askedLists = new Map();
// The game with `textsLang` set when some of its texts are not in `lang`.
async function withTextsLang(game, lang, english) {
  if (game.lang !== lang) return game;
  const key = `${lang}:${game.appid}`;
  const list = crypto.createHash('sha1').update(JSON.stringify(game.achievements)).digest('hex');
  if (!askedLists.has(key) || askedLists.get(key).list !== list) {
    const reference = mt.mayBeEnglish(game.achievements, lang) ? await english(game.appid) : null;
    askedLists.set(key, { list, foreign: mt.textsToTranslate(game.achievements, { lang, english: reference, names: true }).length > 0 });
  }
  return askedLists.get(key).foreign ? { ...game, textsLang: lang } : game;
}

// Whether an opened game still owes a look for its texts, told before anything is set up for it.
async function owesTexts(asked, lang, english) {
  const game = await withTextsLang(asked, lang, english);
  return Boolean(game.textsLang) && !(await isFresh(game.appid, lib.publicContext({ lang }).locale, { textsLang: lang }));
}

// The link of `best`, or a miss remembered for MISS_MAX_AGE_MS; null when nothing matched.
function saveLink(appid, best, locale, texts = {}) {
  if (!best && keepWorkingLink(appid, locale, texts.textsLang)) return null;
  const link = best ? { ...buildLink(best.candidate, best.definitions, best.groups, best.matched, locale), ...texts } : { version: LINK_VERSION, checkedAt: Date.now(), locale, listId: null };
  lib.writeJson(linkFile(appid), link);
  return link.listId ? link : null;
}

// The link of a game looked for, with its official texts when it wants them.
function saveFound(ctx, game, best, english) {
  const texts = best ? saveTexts(game, best, english, ctx.onTexts || (() => {})) : { textsLang: game.textsLang };
  return saveLink(game.appid, best, ctx.locale, texts);
}

// `onMiss(game)` takes a game no list matched instead of remembering the miss, for another source.
async function linkGame(ctx, game, { englishCtx = null, english = null, budget = null, onMiss = null } = {}) {
  const { lists, settled } = await findCandidates(ctx, game.name, budget);
  if (!settled) return null;
  const load = sonyLoader(ctx, englishCtx);
  const best = (await bestCandidate(game, lists, load, english)) || (await bestCandidate(game, looseCandidates(game.name, lists), load, english, LOOSE_MATCH));
  if (!best && onMiss) {
    onMiss(game);
    return null;
  }
  return saveFound(ctx, game, best, english);
}

/*
  The game's achievements in English, from the Steam schema cache (`<appid>.db`, JSON inside), for
  the second chance against English trophies. Only Steam appids have one.
*/
async function englishAchievementsOf(userDataDir, appid) {
  if (!/^\d+$/.test(String(appid || ''))) return null;
  const schema = await lib.readJsonAsync(path.join(userDataDir, 'steam_cache', 'schema', 'english', `${appid}.db`));
  const list = schema && schema.achievement && schema.achievement.list;
  if (!Array.isArray(list)) return null;
  return list.map((entry) => ({ name: String((entry && entry.name) || ''), displayName: String((entry && entry.displayName) || ''), description: String((entry && entry.description) || '') }));
}

module.exports = { readLink, isFresh, candidatesFor, bareName, withoutSubtitle, matchTrophies, bestCandidate, saveLink, saveFound, withTextsLang, owesTexts, linkGame, linkFile, englishAchievementsOf, MAX_CANDIDATES, LOOSE_MATCH };
