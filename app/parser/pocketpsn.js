'use strict';

/*
  PocketPSN, a public PlayStation trophy site: the fallback when Exophase has no list for a game or
  does not answer. Read-only and anonymous. A game page (/game/<id>-<slug>) names its NPWR list id,
  its consoles and a request nonce; the list itself comes from a lazy endpoint that wants that nonce
  and the page's cookies. Each trophy row carries Sony's id, type, texts, icon and Sony's own rate.

  A list is used only when the page's console is the one asked for, its title is the game's, and,
  given the game's achievements, the list agrees with them; two lists that pass and differ are
  refused, never guessed between. Opt-out: [achievement_source] pocketpsn = false (dataOptions.js).
*/

const htmlParser = require('node-html-parser');
const { createNetworkCircuit, isSteamTransportFailure, retryAfterToMs } = require('../util/networkCircuit.js');
const { dataOption, hasOptionsFile } = require('../util/dataOptions.js');

const ROOT = 'https://pocketpsn.com';
const TIMEOUT_MS = 10000;
const MAX_BODY_BYTES = 6 * 1024 * 1024;
const MAX_CANDIDATES = 3;
const PAGE_CACHE_MS = 2 * 60 * 1000;
const MAX_CACHED = 64;
const LANGUAGES = Object.freeze({ english: 'en', german: 'de', italian: 'it', japanese: 'jp', spanish: 'es', latam: 'es', brazilian: 'brpt' });
const PLATFORMS = ['ps5', 'ps4', 'ps3', 'psvita'];
const GRADES = { platinum: 'P', gold: 'G', silver: 'S', bronze: 'B' };
const PAUSE_DEFAULT_MS = { 403: 5 * 60 * 1000, 429: 60 * 1000 };

const circuit = createNetworkCircuit({ failureLimit: 2, cooldownMs: 10 * 60 * 1000, shouldCount: isSteamTransportFailure });
const cache = new Map();

// Outside the app and the Watchdog (no profile, as in tests) nothing reaches the site.
const enabled = () => hasOptionsFile() && dataOption('achievement_source.pocketpsn') !== false;
const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
const fail = (code, message) => Object.assign(new Error(message || code), { code: `pocketpsn-${code}` });

function normalizePlatform(value) {
  const key = String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^playstation/, 'ps');
  const platform = { vita: 'psvita', rpcs3: 'ps3', shadps4: 'ps4', kytyps5: 'ps5' }[key] || key;
  return PLATFORMS.includes(platform) ? platform : '';
}

function parsePlatforms(text) {
  const tokens = String(text || '').match(/\b(?:PS\s*[345]|PS\s*Vita|Vita)\b/gi) || [];
  return [...new Set(tokens.map(normalizePlatform).filter(Boolean))];
}

// A title as both sites and the store spell it: marks, apostrophes, "&" and punctuation set aside.
function titleKey(value) {
  return String(value || '')
    .replace(/[‘’ʼ＇]/g, "'")
    .replace(/[™®©]/g, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/'/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^the /, '');
}

function pageUrl(value) {
  try {
    const url = new URL(value, ROOT);
    const ok = url.origin === ROOT && !url.username && !url.password && !url.search && !url.hash && /^\/game\/[1-9]\d{0,9}-[a-z0-9-]+$/.test(url.pathname);
    return ok ? url.href : '';
  } catch {
    return '';
  }
}

function iconUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'img.pocketpsn.com' && !url.search && !url.hash ? url.href : '';
  } catch {
    return '';
  }
}

// [{ label, url, platforms }] from the search answer.
function parseSearch(rows) {
  if (!Array.isArray(rows) || rows.length > 500) throw fail('invalid-search');
  return rows
    .map((row) => ({ label: clean(row && row.label), url: pageUrl(row && row.url), platforms: parsePlatforms(`${(row && row.subtitle) || ''} ${(row && row.platformHtml) || ''}`) }))
    .filter((row) => row.label && row.url && row.platforms.length);
}

// The game page's identity: { url, id, npwr, platforms, languages, nonce }.
function parsePage(html, url) {
  const root = htmlParser.parse(String(html || ''));
  const form = root.querySelector('#gameTrophyFilters');
  const value = (name) => (form && form.querySelector(`[name="${name}"]`) ? form.querySelector(`[name="${name}"]`).getAttribute('value') : '') || '';
  const id = value('game');
  const npwr = value('communication_id');
  const body = root.querySelector('body');
  const nonce = (body && body.getAttribute('data-lazy-request-nonce')) || '';
  const expectedId = new URL(url).pathname.split('/')[2].split('-')[0];
  if (id !== expectedId || !/^NPWR\d{5}_\d{2}$/.test(npwr)) throw fail('identity', 'PocketPSN page identity differs from its address');
  if (!nonce || nonce.length > 512) throw fail('session');
  const platforms = parsePlatforms(root.querySelectorAll('.platform-pill').map((pill) => pill.text).join(' '));
  const languages = (form ? form.querySelectorAll('select[name="lang"] option') : []).map((option) => option.getAttribute('value'));
  return { url, id, npwr, platforms, languages, nonce };
}

function trophyRow(node, index) {
  const marker = node.querySelector('[data-trophy-id]');
  const trophyId = marker ? marker.getAttribute('data-trophy-id') : '';
  const titleEl = node.querySelector('a.block.truncate');
  const descEl = node.querySelector('.muted-content-link');
  const typeImg = node.querySelectorAll('img').find((img) => /^(platinum|gold|silver|bronze) trophy$/i.test(img.getAttribute('alt') || ''));
  const type = typeImg ? typeImg.getAttribute('alt').split(' ')[0].toLowerCase() : '';
  const title = clean(titleEl && titleEl.text);
  if (!/^\d{1,6}$/.test(trophyId) || !title || !type) throw fail('invalid-list', 'Incomplete PocketPSN trophy row');
  // The primary rate is Sony's ("PSN"); the secondary one counts PocketPSN's own members.
  const primary = node.querySelector('.title-list-stat-rarity-state-primary');
  const source = primary && primary.querySelector('.title-list-stat-label-rarity-source');
  const rate = primary && clean(source && source.text) === 'PSN' ? /(\d+(?:[.,]\d+)?)\s*%/.exec(primary.text) : null;
  const art = node.querySelector('img.game-trophy-art');
  return {
    trophyId: Number(trophyId),
    index,
    title,
    description: clean(descEl && descEl.text),
    type,
    grade: GRADES[type],
    icon_url: iconUrl(art ? art.getAttribute('src') : ''),
    rarityPct: rate ? Math.min(100, Number(rate[1].replace(',', '.'))) : null,
  };
}

/*
  { items, groups } of a lazy list page. The summary's count must equal the rows: a first page alone,
  or a list cut short, is never taken for the whole list.
*/
function parseList(html) {
  const root = htmlParser.parse(String(html || ''));
  const items = [];
  const groups = [];
  const seen = new Set();
  const container = root.querySelector('.space-y-0') || root;
  for (const node of container.childNodes) {
    const className = (node.getAttribute && node.getAttribute('class')) || '';
    if (/\bgame-trophy-group-header\b/.test(className)) {
      groups.push({ title: clean((node.querySelector('span.block.truncate') || {}).text), trophyIds: [] });
    } else if (/\btitle-list-item\b/.test(className)) {
      const row = trophyRow(node, items.length + 1);
      if (seen.has(row.trophyId)) throw fail('invalid-list', 'Duplicate PocketPSN trophy');
      seen.add(row.trophyId);
      if (!groups.length) groups.push({ title: '', trophyIds: [] });
      groups[groups.length - 1].trophyIds.push(row.trophyId);
      items.push({ ...row, group: groups.length - 1 });
    }
  }
  const summary = /([\d,]+)\s+troph/i.exec(clean((root.querySelector('.games-results-summary') || {}).text));
  if (!items.length || !summary || Number(summary[1].replace(/,/g, '')) !== items.length) throw fail('incomplete', 'PocketPSN trophy list is incomplete');
  return { items, groups };
}

function pauseOn(status, headers) {
  if (!PAUSE_DEFAULT_MS[status]) return false;
  circuit.pause(retryAfterToMs(headers && headers.get ? headers.get('retry-after') : '') || PAUSE_DEFAULT_MS[status]);
  return true;
}

async function request(url, { fetchImpl, headers = {} }) {
  if (circuit.unavailable()) throw fail('cooldown', 'PocketPSN is not asked again for the rest of the cooldown');
  let response;
  try {
    response = await fetchImpl(url, { headers: { 'User-Agent': 'Mozilla/5.0', ...headers }, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    circuit.recordFailure(err);
    throw err;
  }
  if (pauseOn(response.status, response.headers)) throw fail('access', `PocketPSN answered ${response.status}`);
  if (response.status !== 200) throw fail('http', `PocketPSN answered ${response.status}`);
  const text = await response.text();
  if (text.length > MAX_BODY_BYTES) throw fail('too-large');
  circuit.recordSuccess();
  return { text, headers: response.headers };
}

// One answer per key for a couple of minutes: a DLC, rarity and platinum lookup of one game share it.
async function cached(key, load) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < PAGE_CACHE_MS) return hit.promise;
  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value);
  const entry = { at: Date.now(), promise: load() };
  cache.set(key, entry);
  entry.promise.catch(() => {
    if (cache.get(key) === entry) cache.delete(key);
  });
  return entry.promise;
}

function cookiesOf(headers) {
  const list = headers && typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [];
  return list.map((cookie) => String(cookie).split(';')[0]).filter(Boolean).join('; ');
}

async function loadPage(url, fetchImpl) {
  return cached(`page:${url}`, async () => {
    const { text, headers } = await request(url, { fetchImpl });
    return { ...parsePage(text, url), cookie: cookiesOf(headers) };
  });
}

async function loadList(page, langCode, fetchImpl) {
  return cached(`list:${page.url}:${langCode}`, async () => {
    const query = new URLSearchParams({ game: page.id, communication_id: page.npwr, lang: langCode, order: 'default', page: '1' });
    const headers = { Referer: page.url, 'X-PocketPSN-Nonce': page.nonce, ...(page.cookie ? { Cookie: page.cookie } : {}) };
    const { text } = await request(`${ROOT}/includes/lazy/game_trophies_list.php?${query}`, { fetchImpl, headers });
    return parseList(text);
  });
}

async function searchGames(query, fetchImpl) {
  return cached(`search:${titleKey(query)}`, async () => {
    const { text } = await request(`${ROOT}/search?${new URLSearchParams({ category: 'games', type: 'games', q: query })}`, { fetchImpl, headers: { Accept: 'application/json' } });
    let rows;
    try {
      rows = JSON.parse(text);
    } catch {
      throw fail('invalid-search');
    }
    return parseSearch(rows);
  });
}

// Items in Exophase's shape, so its matchers serve both sites.
function asAwards(list, translated = null, langKey = '') {
  const byId = new Map(((translated && translated.items) || []).map((item) => [item.trophyId, item]));
  return list.items.map((item) => {
    const other = byId.get(item.trophyId);
    const titles = { english: item.title, ...(other ? { [langKey]: other.title } : {}) };
    const descriptions = { english: item.description, ...(other ? { [langKey]: other.description } : {}) };
    return { index: item.index, trophyId: item.trophyId, grade: item.grade, type: item.type, group: item.group, titles, descriptions, icon_url: item.icon_url, rarityPct: item.rarityPct, raritySource: item.rarityPct === null ? '' : 'pocketpsn' };
  });
}

/*
  The one PlayStation list on PocketPSN for `title` on `platform`: { npwr, platform, url, gameTitle,
  list, awards }, or null when the site has none that passes every check, or several that differ.
  `agrees(awards)` is the caller's own check against the game's achievements. `npwr` pins the list.
*/
async function findTrophyList({ title, platform, npwr = '', agrees = null, fetchImpl = fetch } = {}) {
  const console_ = normalizePlatform(platform);
  const wanted = titleKey(title);
  if (!enabled() || !wanted) return null;
  const rows = (await searchGames(clean(title), fetchImpl)).filter((row) => titleKey(row.label) === wanted && (!console_ || row.platforms.includes(console_)));
  const verified = [];
  let lastError = null;
  for (const row of rows.slice(0, MAX_CANDIDATES)) {
    try {
      const page = await loadPage(row.url, fetchImpl);
      if ((console_ && !page.platforms.includes(console_)) || (npwr && page.npwr !== npwr)) continue;
      const list = await loadList(page, LANGUAGES.english, fetchImpl);
      const awards = asAwards(list);
      if (typeof agrees === 'function' && !agrees(awards)) continue;
      verified.push({ npwr: page.npwr, platform: console_ || page.platforms[0], url: page.url, gameTitle: row.label, page, list, awards });
    } catch (err) {
      lastError = err;
      if (/^pocketpsn-(?:cooldown|access)$/.test(err.code)) throw err;
    }
  }
  const distinct = [...new Map(verified.map((entry) => [entry.npwr, entry])).values()];
  if (distinct.length === 1) return distinct[0];
  if (!distinct.length && lastError) throw lastError;
  return null;
}

/*
  The list's texts in `lang` beside the English ones; a language the site serves in English (a game
  never translated) is left out, so a saved translation is not replaced by English.
*/
async function withLanguage(found, lang, fetchImpl = fetch) {
  const code = LANGUAGES[lang];
  if (!code || lang === 'english' || !found.page.languages.includes(code)) return found.awards;
  try {
    const translated = await loadList(found.page, code, fetchImpl);
    const sameIds = translated.items.length === found.list.items.length && translated.items.every((item) => found.list.items.some((own) => own.trophyId === item.trophyId && own.type === item.type));
    const english = JSON.stringify(found.list.items.map((item) => [item.title, item.description]));
    if (!sameIds || JSON.stringify(translated.items.map((item) => [item.title, item.description])) === english) return found.awards;
    return asAwards(found.list, translated, lang);
  } catch {
    return found.awards;
  }
}

const resetPocketPsn = () => {
  circuit.reset();
  cache.clear();
};

module.exports = { LANGUAGES, normalizePlatform, parsePlatforms, titleKey, pageUrl, parseSearch, parsePage, parseList, findTrophyList, withLanguage, resetPocketPsn, enabled };
