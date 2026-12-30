'use strict';

/*
  Trophy links without a PlayStation account. A game's list is found by name in the site's index of
  the public trophy archive (tools/psn/build-index.js) and read from that archive; a game it does not
  hold (PS5, newer PS4) is looked up on Exophase. The link file is the one psnTrophyLink.js writes.
*/

const path = require('path');
const lib = require('./psnLibrary.js');
const links = require('./psnTrophyLink.js');
const cacheFreshness = require('../util/cacheFreshness.js');
const { numbersAsDigits, keysByNumber } = require('../util/titleNumbers.js');
const { SITE } = require('../util/links.js');
const { selectPlatinum, imageHasher } = require('../util/platinumSelection.js');
const { youngerThan } = require('../util/cacheFreshness.js');

const INDEX_URL = `${SITE}/data/psn-index.json`;
const INDEX_VERSION = 1;
const INDEX_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const INDEX_TIMEOUT_MS = 20000;
const DAY_MS = 24 * 60 * 60 * 1000;
// A list read from the archive costs one or two GitHub requests; an Exophase lookup a search and up
// to two pages, a browser when Cloudflare steps in. Games left over wait for the next pass or day.
const ARCHIVE_LISTS_PER_PASS = 60;
const ARCHIVE_LISTS_PER_DAY = 200;
const EXOPHASE_LOOKUPS_PER_PASS = 5;
const EXOPHASE_LOOKUPS_PER_DAY = 15;
const EXOPHASE_PAGES_PER_GAME = 2;
const GRADE_TYPE = { P: 'platinum', G: 'gold', S: 'silver', B: 'bronze' };

// A platinum's Exophase rate moves slowly; a game with none may get a page any day.
const EXOPHASE_RATE_MAX_AGE_MS = 7 * DAY_MS;
const EXOPHASE_MISS_MAX_AGE_MS = DAY_MS;

const indexFile = () => path.join(lib.cacheRoot(), 'public-index.json');
const platinumRatesFile = () => path.join(lib.cacheRoot(), 'exophase-platinum.json');
const quotaFile = () => path.join(lib.cacheRoot(), 'public-lookups.json');
const validNames = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// The index cached for a week; a failed download keeps the copy already there.
async function loadIndex(ctx, now = Date.now()) {
  const cached = await lib.readJsonAsync(indexFile());
  const usable = cached && cached.version === INDEX_VERSION && validNames(cached.names);
  if (usable && cacheFreshness.isFresh(now - Number(cached.fetchedAt || 0), INDEX_MAX_AGE_MS)) return cached.names;
  try {
    const res = await ctx.fetchImpl(INDEX_URL, { signal: AbortSignal.timeout(INDEX_TIMEOUT_MS) });
    const body = res && res.ok ? await res.json() : null;
    if (body && body.version === INDEX_VERSION && validNames(body.names)) {
      lib.writeJson(indexFile(), { version: INDEX_VERSION, fetchedAt: now, names: body.names });
      return body.names;
    }
  } catch {
    // offline or a bad answer: the cached copy, or no index, serves this pass
  }
  return usable ? cached.names : {};
}

// The index's own keys under one spelling of their numbers, worked out once per index.
const numberedKeys = new WeakMap();
function numberedKeysOf(names) {
  if (!numberedKeys.has(names)) numberedKeys.set(names, keysByNumber(Object.keys(names)));
  return numberedKeys.get(names);
}

// Under its exact name, then without its edition, then the same with its numbers written another way.
function listsInIndex(names, name) {
  const lookup = (key) => (key && Object.prototype.hasOwnProperty.call(names, key) && Array.isArray(names[key]) ? names[key] : []);
  const wanted = [lib.normalizedName(lib.cleanTitleName(name)), links.bareName(name)];
  const found = wanted.map(lookup).find((lists) => lists.length) || wanted.map((key) => (numberedKeysOf(names).get(numbersAsDigits(key)) || []).flatMap(lookup)).find((lists) => lists.length);
  return (found || [])
    .map((entry) => ({ id: lib.normalizeListId(entry && entry.id), platform: String((entry && entry.platform) || ''), service: entry && entry.service === 'trophy2' ? 'trophy2' : 'trophy' }))
    .filter((entry) => entry.id)
    .slice(0, links.MAX_CANDIDATES);
}

// Reads lists from the archive; `state.failed` tells an unreachable archive from a real miss.
function archiveLoader(ctx, englishCtx, state) {
  return (candidate) => ({
    definitions: async () => {
      const list = await lib.fetchArchivedList(ctx, candidate.id);
      if (!list) state.failed = true;
      return { definitions: list, groups: list };
    },
    english: englishCtx ? () => lib.fetchArchivedList(englishCtx, candidate.id) : null,
  });
}

/*
  Exophase awards in the shape of Sony's trophies; null for a page with no trophy grades. The page
  lists them in the console's order but counts from 1 (the platinum of God of War Ragnarok is 1,
  Sony's 0), so a trophy's id is its place in that order.
*/
function exophaseTrophies(items, langKey) {
  if (!Array.isArray(items) || !items.some((item) => item && GRADE_TYPE[item.grade])) return null;
  return [...items].sort((a, b) => Number(a && a.index) - Number(b && b.index)).map((item, position) => ({
    trophyId: position,
    trophyType: GRADE_TYPE[item.grade] || 'bronze',
    trophyName: (item.titles && (item.titles[langKey] || item.titles.english)) || '',
    trophyDetail: (item.descriptions && (item.descriptions[langKey] || item.descriptions.english)) || '',
    // The page shows 64px icons; the same picture exists at 240px, Sony's own size.
    trophyIconUrl: String(item.icon_url || '').replace('://m.exophase.com/psn/awards/s/', '://m.exophase.com/psn/awards/l/'),
    trophyGroupId: 'default',
  }));
}

function exophaseLoader(exophase, lang, state) {
  return (candidate) => {
    let page = null;
    const items = async () => {
      if (!page) {
        page = await exophase
          .fetchExophaseAchievementsMultiLang({ slug: candidate.slug, platform: candidate.exophasePlatform, baseUrl: candidate.baseUrl, langKeys: [...new Set(['english', lang])] })
          .catch(() => {
            state.failed = true;
            return { items: [] };
          });
      }
      return page.items;
    };
    return {
      definitions: async () => {
        const trophies = exophaseTrophies(await items(), lang);
        return { definitions: trophies ? { trophies } : null, groups: null };
      },
      english: lang === 'english' ? null : async () => ({ trophies: exophaseTrophies(await items(), 'english') || [] }),
    };
  };
}

const pagesNamed = (hits, name) => {
  const wanted = new Set([lib.normalizedName(name), links.bareName(name)].map(numbersAsDigits));
  return hits
    .filter((hit) => wanted.has(numbersAsDigits(lib.normalizedName(hit.title))))
    .sort((a, b) => Number(b.platform === 'ps5') - Number(a.platform === 'ps5'))
    .map((hit) => ({ id: `exophase:${hit.slug}`, platform: hit.platform.toUpperCase(), service: hit.platform === 'ps5' ? 'trophy2' : 'trophy', slug: hit.slug, exophasePlatform: hit.platform, baseUrl: hit.baseUrl }));
};

/*
  Exophase pages filed under the game's name, the PS5 list first, and in `loose` those under its name
  without the subtitle, within the same page budget. No NPWR id: `exophase:<slug>`.
*/
async function exophaseCandidates(exophase, name, state) {
  const hits = await exophase.searchExophaseTrophyLists(name).catch(() => {
    state.failed = true;
    return [];
  });
  const exact = pagesNamed(hits, name).slice(0, EXOPHASE_PAGES_PER_GAME);
  const short = links.withoutSubtitle(name);
  const loose = short ? pagesNamed(hits, short).filter((page) => !exact.some((other) => other.id === page.id)) : [];
  return { exact, loose: loose.slice(0, EXOPHASE_PAGES_PER_GAME - exact.length) };
}

/*
  A linked platinum's rate among Exophase's own members, for a list no account at hand has: not
  Sony's figure (hunters weigh in, so it runs higher), which the caller must say. The link's own
  Exophase page, else the pages named like the game, the link's console first; null when none says.
*/
// Read again at the write: another game's page may have saved its rate while this one waited.
function rememberPlatinumRate(listId, record) {
  const stored = lib.readJson(platinumRatesFile());
  lib.writeJson(platinumRatesFile(), { ...(validNames(stored) ? stored : {}), [listId]: record });
}

const validRate = (value) => value !== null && value !== undefined && Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 100;

// The verified Exophase lists of `candidates`, each with the candidate that found it.
async function loadExophaseLists(exophase, candidates, achievements, state) {
  const lists = [];
  for (const candidate of candidates.slice(0, EXOPHASE_PAGES_PER_GAME)) {
    const page = await exophase.fetchExophaseAchievementsMultiLang({ slug: candidate.slug, platform: candidate.exophasePlatform, baseUrl: candidate.baseUrl, langKeys: ['english'] }).catch(() => {
      state.failed = true;
      return null;
    });
    const items = (page && page.items) || [];
    if (items.length && (!achievements.length || exophase.exophasePageAgrees(achievements, items))) lists.push({ url: page.baseUrl || candidate.baseUrl || candidate.slug, items, candidate });
  }
  return lists;
}

/*
  The platinum of the game's PocketPSN list (parser/pocketpsn.js), pinned to the link's own NPWR id
  when it has one; Sony's rate, which that site shows.
*/
async function pocketPlatinumRate(link, name, achievements, { pocketpsn, exophase, fetchImpl }) {
  if (!pocketpsn.enabled()) return { percent: null };
  const npwr = lib.normalizeListId(link.listId);
  const found = await pocketpsn.findTrophyList({
    title: lib.cleanTitleName(name),
    platform: link.service === 'trophy2' ? 'ps5' : String(link.platform || '').toLowerCase() || 'ps4',
    npwr,
    agrees: achievements.length ? (awards) => exophase.exophasePageAgrees(achievements, awards) : null,
    fetchImpl,
  });
  const choice = found ? await selectPlatinum([{ url: found.url, items: found.awards }], { achievements }) : null;
  if (choice && choice.noPlatinum) return { percent: null, noPlatinum: true, rateSource: 'pocketpsn' };
  const percent = choice && choice.platinum ? choice.platinum.rarityPct : null;
  return validRate(percent) ? { percent: Number(percent), rateSource: 'pocketpsn', pocketUrl: found.url } : { percent: null };
}

// Which site gave the remembered platinum rate of a list: 'pocketpsn' or 'exophase'.
function platinumRateSource(link) {
  const stored = lib.readJson(platinumRatesFile());
  const record = validNames(stored) && validNames(stored[String((link && link.listId) || '')]) ? stored[String(link.listId)] : null;
  return record && record.rateSource === 'pocketpsn' ? 'pocketpsn' : 'exophase';
}

/*
  `achievements`, the game's own list, lets a page be checked against it and settles a tie between
  regional lists (util/platinumSelection.js). A list set with no platinum at all is remembered as such.
*/
async function exophasePlatinumRate(link, name, { exophase = require('./exophase.js'), pocketpsn = require('./pocketpsn.js'), achievements = [], fetchImpl = fetch, now = Date.now() } = {}) {
  const listId = String((link && link.listId) || '');
  if (!listId) return null;
  const stored = lib.readJson(platinumRatesFile());
  const rates = validNames(stored) ? stored : {};
  const known = validNames(rates[listId]) ? rates[listId] : null;
  const age = known ? now - Number(known.at) : Infinity;
  if (known && age >= 0 && cacheFreshness.isFresh(age, known.percent == null ? EXOPHASE_MISS_MAX_AGE_MS : EXOPHASE_RATE_MAX_AGE_MS)) return known.percent ?? null;

  const console_ = link.service === 'trophy2' ? 'ps5' : 'ps4';
  const own = Array.isArray(achievements) ? achievements : [];
  const state = {};
  const remembered = known && known.slug ? [{ slug: known.slug, exophasePlatform: known.exophasePlatform, baseUrl: known.baseUrl }] : [];
  // The page found last time, then (only when it no longer answers) a search by name.
  const searched = async () =>
    listId.startsWith('exophase:')
      ? [{ slug: listId.slice('exophase:'.length), exophasePlatform: console_ }]
      : (await exophaseCandidates(exophase, name, state)).exact.sort((a, b) => Number(b.exophasePlatform === console_) - Number(a.exophasePlatform === console_));
  let noPlatinum = false;
  for (const candidates of [remembered, null]) {
    const all = candidates || (await searched());
    // The link's own console first: a PS5 list's rate is not the PS4 one's.
    const sameConsole = all.filter((candidate) => candidate.exophasePlatform === console_);
    for (const group of [sameConsole, all.filter((candidate) => !sameConsole.includes(candidate))]) {
      const lists = await loadExophaseLists(exophase, group, own, state);
      const choice = await selectPlatinum(lists, { achievements: own, hashImage: imageHasher(fetchImpl) });
      if (choice && choice.platinum && validRate(choice.platinum.rarityPct)) {
        const { candidate } = choice.list;
        const percent = Number(choice.platinum.rarityPct);
        rememberPlatinumRate(listId, { at: now, percent, slug: candidate.slug, exophasePlatform: candidate.exophasePlatform, baseUrl: candidate.baseUrl });
        return percent;
      }
      noPlatinum = noPlatinum || Boolean(choice && choice.noPlatinum);
    }
  }
  const pocket = await pocketPlatinumRate(link, name, own, { pocketpsn, exophase, fetchImpl }).catch(() => {
    state.failed = true;
    return { percent: null };
  });
  if (validRate(pocket.percent)) {
    rememberPlatinumRate(listId, { at: now, percent: pocket.percent, rateSource: pocket.rateSource, pocketUrl: pocket.pocketUrl });
    return pocket.percent;
  }
  // An unreachable or blocked Exophase is no answer: the last known rate stays, and only a page
  // that says nothing is remembered as a miss.
  if (state.failed) return known ? (known.percent ?? null) : null;
  rememberPlatinumRate(listId, { at: now, percent: null, ...(noPlatinum || pocket.noPlatinum ? { noPlatinum: true } : {}) });
  return null;
}

/*
  One game: the archive lists named like it, then Exophase, each by the game's name and then by its
  name without the subtitle. Returns the link, or null when nothing matched or the game waits for
  budget or a reachable host (then nothing is written).
*/
// A PocketPSN list in the shape of Sony's trophies, its groups numbered as Sony does.
function pocketDefinitions(found, awards, langKey) {
  const groupId = (index) => (index === 0 ? 'default' : String(index).padStart(3, '0'));
  const trophies = awards.map((item) => ({
    trophyId: item.trophyId,
    trophyType: item.type,
    trophyName: item.titles[langKey] || item.titles.english,
    trophyDetail: item.descriptions[langKey] || item.descriptions.english,
    trophyIconUrl: item.icon_url,
    trophyGroupId: groupId(item.group),
  }));
  return { definitions: { trophies }, groups: { trophyGroups: found.list.groups.map((group, index) => ({ trophyGroupId: groupId(index), trophyGroupName: group.title })) } };
}

/*
  The game's list on PocketPSN when Exophase had none: the PS5 list first, as for Exophase. Its id is
  the real NPWR one, so a PlayStation account connected later reads the same link.
*/
async function pocketCandidate(game, { pocketpsn, lang, english, state, fetchImpl }) {
  if (!pocketpsn.enabled()) return null;
  for (const platform of ['ps5', 'ps4', 'ps3']) {
    let found = null;
    try {
      found = await pocketpsn.findTrophyList({ title: lib.cleanTitleName(game.name), platform, fetchImpl });
    } catch {
      state.failed = true;
      return null;
    }
    if (!found) continue;
    const awards = await pocketpsn.withLanguage(found, lang, fetchImpl);
    const candidate = { id: found.npwr, platform: platform.toUpperCase(), service: platform === 'ps5' ? 'trophy2' : 'trophy' };
    const load = () => ({
      definitions: async () => pocketDefinitions(found, awards, lang),
      english: lang === 'english' ? null : async () => pocketDefinitions(found, found.awards, 'english').definitions,
    });
    const best = await links.bestCandidate(game, [candidate], load, english);
    if (best) return best;
  }
  return null;
}

async function linkGame(ctx, game, { englishCtx = null, english = null, names = {}, budget, exophase, pocketpsn = require('./pocketpsn.js'), lang = 'english' }) {
  const state = { failed: false };
  const exact = listsInIndex(names, game.name);
  const short = links.withoutSubtitle(game.name);
  const loose = short ? listsInIndex(names, short).filter((list) => !exact.some((other) => other.id === list.id)) : [];
  // Both names or none: a list read now and the second name left for lack of budget is read again.
  if (budget.archive < exact.length + loose.length) return null;
  const archive = archiveLoader(ctx, englishCtx, state);
  let best = null;
  for (const [lists, rule] of [
    [exact, undefined],
    [loose, links.LOOSE_MATCH],
  ]) {
    if (best || !lists.length) continue;
    budget.archive -= lists.length;
    best = await links.bestCandidate(game, lists, archive, english, rule);
  }
  if (!best) {
    if (budget.exophase <= 0) return null;
    budget.exophase -= 1;
    const pages = await exophaseCandidates(exophase, game.name, state);
    const load = exophaseLoader(exophase, lang, state);
    best = (await links.bestCandidate(game, pages.exact, load, english)) || (await links.bestCandidate(game, pages.loose, load, english, links.LOOSE_MATCH));
    if (!best) best = await pocketCandidate(game, { pocketpsn, lang, english, state, fetchImpl: ctx.fetchImpl });
  }
  if (!best && state.failed) return null;
  return links.saveFound(ctx, game, best, english);
}

// Lookups spent today, per source.
function dailyQuota(saved, now) {
  const sameDay = saved && youngerThan(now - Number(saved.since), DAY_MS);
  return { since: sameDay ? Number(saved.since) : now, archive: sameDay ? Number(saved.archive) || 0 : 0, exophase: sameDay ? Number(saved.exophase) || 0 : 0 };
}

/*
  A pass over the library's games, for an install with no PlayStation account. `english(appid)`
  gives a game's English achievements, `exophase` the parser module (injected by the tests),
  `textsOnly` keeps to the games with texts in another language, `onTexts(appid)` hears of new ones.
*/
async function linkGames(games, { lang = 'english', fetchImpl = fetch, exophase = require('./exophase.js'), english = () => null, pictures = false, textsOnly = false, onTexts = () => {}, now = Date.now() } = {}) {
  const ctx = { ...lib.publicContext({ lang, fetchImpl }), onTexts };
  const englishCtx = String(ctx.locale).startsWith('en') ? null : lib.publicContext({ locale: 'en-US', fetchImpl });
  const quota = dailyQuota(await lib.readJsonAsync(quotaFile()), now);
  const allowed = {
    archive: Math.max(0, Math.min(ARCHIVE_LISTS_PER_PASS, ARCHIVE_LISTS_PER_DAY - quota.archive)),
    exophase: Math.max(0, Math.min(EXOPHASE_LOOKUPS_PER_PASS, EXOPHASE_LOOKUPS_PER_DAY - quota.exophase)),
  };
  const budget = { ...allowed };
  let linked = 0;
  try {
    const names = await loadIndex(ctx, now);
    for (const asked of games) {
      if (budget.archive <= 0 && budget.exophase <= 0) break;
      const game = await links.withTextsLang(asked, lang, english);
      if (textsOnly && !game.textsLang) continue;
      if (await links.isFresh(game.appid, ctx.locale, { pictures, textsLang: game.textsLang })) continue;
      if (await linkGame(ctx, game, { englishCtx, english: await english(game.appid), names, budget, exophase, lang })) linked += 1;
    }
  } finally {
    lib.writeJson(quotaFile(), { since: quota.since, archive: quota.archive + allowed.archive - budget.archive, exophase: quota.exophase + allowed.exophase - budget.exophase });
  }
  return linked;
}

module.exports = { INDEX_URL, loadIndex, listsInIndex, exophaseTrophies, exophasePlatinumRate, platinumRateSource, linkGame, linkGames, ARCHIVE_LISTS_PER_PASS, EXOPHASE_LOOKUPS_PER_PASS, EXOPHASE_LOOKUPS_PER_DAY };
