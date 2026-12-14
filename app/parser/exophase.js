'use strict';

// Fetch localized achievement metadata from Exophase.
// It enriches schemas; it does not scan saves or provide unlock state.

const fs = require('fs');
const path = require('path');
const { lazyRequire } = require('../util/lazyRequire.js');
const request = lazyRequire('request-zero');
const htmlParser = require('node-html-parser');

let debug = { log() {}, warn() {}, error() {} };

module.exports.initDebug = ({ isDev, userDataPath }) => {
  debug = new (require('../util/logger'))({
    console: isDev || false,
    file: path.join(userDataPath, 'logs/parser.log'),
  });
};

const { createNetworkCircuit, isSteamTransportFailure, retryAfterToMs } = require('../util/networkCircuit.js');

const BASE_EXOPHASE_URL = 'https://www.exophase.com/game/';
const DEFAULT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121 Safari/537.36';
const STATIC_TIMEOUT_MS = 15000;
const BROWSER_WAIT_MS = 30000;
// Every slug and URL variant behind a Cloudflare block costs a 30s browser navigation; past this
// budget the lookup stops trying new pages instead of holding a scan or a click for minutes.
const LOOKUP_DEADLINE_MS = 90000;

// PS3/PS4 pages live under /trophies/ without a platform suffix requirement; everything else is
// slug-<platform>/achievements/. Upstream mapped xenia/rpcs3; shadps4 is ours (validated live).
const EXOPHASE_PLATFORM_MAP = {
  xenia: 'xbox-360',
  rpcs3: 'ps3',
  shadps4: 'ps4',
  kytyps5: 'ps5',
};

/*
  Offline, this source is the single most expensive thing a scan can do per game: a 15s static
  request, then a real browser launch and a 30s navigation, once for every title. A host that has
  just proved unreachable is not asked again for the rest of the cooldown. A Cloudflare block is
  deliberately NOT counted - that is an answer, and the browser fallback exists to handle it.
*/
const circuit = createNetworkCircuit({ failureLimit: 2, cooldownMs: 10 * 60 * 1000, shouldCount: isSteamTransportFailure });

// A 429, or a 403 the browser could not pass either, means "wait": every request waits it out.
const pauseGate = createNetworkCircuit({ shouldCount: () => false });
const PAUSE_DEFAULT_MS = { 403: 5 * 60 * 1000, 429: 60 * 1000 };
let pauseStatus = 0;

function headerOf(headers, name) {
  if (!headers) return '';
  return typeof headers.get === 'function' ? headers.get(name) : headers[name];
}

function pausedError() {
  const retryAfterMs = pauseGate.remainingMs();
  const error = new Error(`Exophase answered ${pauseStatus}; asked again in ${Math.ceil(retryAfterMs / 1000)}s`);
  return Object.assign(error, { code: 'exophase-paused', status: pauseStatus, retryAfterMs });
}

// True when the answer was a "wait", which then pauses every Exophase request.
function pauseOnRefusal(status, headers) {
  const code = Number(status);
  if (!PAUSE_DEFAULT_MS[code]) return false;
  const ms = retryAfterToMs(headerOf(headers, 'retry-after')) || PAUSE_DEFAULT_MS[code];
  pauseStatus = code;
  pauseGate.pause(ms);
  debug.warn(`exophase: answered ${code}, every Exophase request waits ${Math.round(ms / 1000)}s; known rarity and platinum rates are kept`);
  return true;
}

function assertExophaseReachable() {
  if (pauseGate.unavailable()) throw pausedError();
  if (circuit.unavailable()) throw new Error('Exophase is unreachable; not retried for the rest of the cooldown');
}

const TROPHY_PLATFORMS = new Set(['ps3', 'ps4', 'ps5']);
const EXOPHASE_RARITY_SOURCE = 'exophase';

// Exophase language path segments, keyed by the Steam API language names the whole app already
// uses (settings `lang`, steam_cache/schema/<lang>). Keep in sync with locale/steam.json.
const EXOPHASE_LANG_MAP = {
  arabic: 'ar',
  bulgarian: 'bg',
  brazilian: 'pt_BR',
  czech: 'cs',
  danish: 'dk',
  dutch: 'nl',
  english: 'us',
  finnish: 'fi',
  french: 'fr',
  german: 'de',
  greek: 'el',
  hungarian: 'hu',
  indonesian: 'in',
  italian: 'it',
  japanese: 'jp',
  koreana: 'ko',
  latam: 'es_MX',
  norwegian: 'no',
  polish: 'pl',
  portuguese: 'pt',
  romanian: 'ro',
  russian: 'ru',
  slovak: 'sk',
  spanish: 'es',
  schinese: 'zh-CN',
  tchinese: 'zh-TW',
  thai: 'th',
  turkish: 'tr',
  swedish: 'se',
  ukrainian: 'uk',
  vietnamese: 'vi',
};

const EXOPHASE_LANG_KEYS = Object.keys(EXOPHASE_LANG_MAP);

function mapExophasePlatform(platform) {
  const key = String(platform || '')
    .trim()
    .toLowerCase();
  if (!key) return '';
  return EXOPHASE_PLATFORM_MAP[key] || key;
}

/*
  A title as Exophase's catalogue searches it: its search treats typographic apostrophes ("Assassin’s",
  "Assassinʼs") apart from the ASCII one, so they are made one before searching or building a slug.
*/
function cleanExophaseTitle(value) {
  return String(value || '')
    .replace(/[‘’ʼ＇]/g, "'")
    .replace(/[™®©]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildExophaseSlug(input) {
  const raw = cleanExophaseTitle(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]s\b/g, ' s')
    .replace(/['’]/g, '')
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return raw || 'game';
}

const ROMAN_NUMERAL_MAP = {
  i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10',
  xi: '11', xii: '12', xiii: '13', xiv: '14', xv: '15', xvi: '16', xvii: '17', xviii: '18', xix: '19', xx: '20',
};

function replaceRomanNumerals(input) {
  return String(input || '').replace(/\b[ivxlcdm]+\b/g, (match) => {
    const key = match.toLowerCase();
    return ROMAN_NUMERAL_MAP[key] || match;
  });
}

function slugify(input) {
  const raw = String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return raw || 'game';
}

function buildExophaseSlugVariants(input) {
  const rawBase = cleanExophaseTitle(input);
  const cleaned = rawBase
    .replace(/\b(trophies?|trophy)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = cleaned || rawBase;
  if (!base) return ['game'];
  const normalized = base.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const lower = normalized.toLowerCase();

  const variants = new Set();
  variants.add(buildExophaseSlug(base));
  variants.add(slugify(lower.replace(/['’]s\b/g, ' s')));
  variants.add(slugify(replaceRomanNumerals(lower)));
  variants.add(slugify(replaceRomanNumerals(lower.replace(/['’]s\b/g, ' s'))));
  const noApos = lower.replace(/['’]/g, '');
  variants.add(slugify(noApos));
  variants.add(slugify(replaceRomanNumerals(noApos)));
  // Some addresses leave out the "and" (or "&") the page title keeps; only the address drops it.
  variants.add(slugify(noApos.replace(/\band\b|&/g, ' ')));

  return Array.from(variants).filter(Boolean);
}

// PlayStation suffixes aren't uniform on Exophase (hades-psn vs bloodborne-ps4), so trophy
// platforms get several base-URL candidates per slug.
function buildBaseUrlCandidates(slug, platform) {
  if (TROPHY_PLATFORMS.has(platform)) {
    return [
      `${BASE_EXOPHASE_URL}${slug}-${platform}/trophies/`,
      `${BASE_EXOPHASE_URL}${slug}-psn/trophies/`,
      `${BASE_EXOPHASE_URL}${slug}/trophies/`,
    ];
  }
  return [`${BASE_EXOPHASE_URL}${slug}-${platform}/achievements/`];
}

function ensureLangUrl(baseUrl, code) {
  let u = baseUrl;
  if (!u.endsWith('/')) u += '/';
  u = u.replace(/\/achievements\/[^/]+\/$/i, '/achievements/');
  u = u.replace(/\/trophies\/[^/]+\/$/i, '/trophies/');
  return u + encodeURIComponent(code) + '/';
}

function looksBlocked(html, status) {
  if (status === 403 || status === 429 || status === 503) return true;
  const lower = String(html || '').toLowerCase();
  if (!lower) return false;
  if (lower.includes('error 403') || lower.includes('access denied') || lower.includes('request blocked')) return true;
  if (lower.includes('attention required') && lower.includes('cloudflare')) return true;
  return false;
}

function cleanText(s) {
  return String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function absoluteUrl(u, baseUrl) {
  try {
    return new URL(u, baseUrl).toString();
  } catch {
    return u;
  }
}

function normalizeExophaseRarityPct(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Number(Math.min(100, Math.max(0, value)).toFixed(4)) : null;
  }
  if (typeof value === 'string') {
    const match = value.replace(',', '.').trim().match(/(\d+(?:\.\d+)?)/);
    if (!match) return null;
    const parsed = Number(match[1]);
    return Number.isFinite(parsed) ? Number(Math.min(100, Math.max(0, parsed)).toFixed(4)) : null;
  }
  return null;
}

function elementLooksLikeRarityNode(el) {
  const haystack = [
    el.rawTagName,
    el.getAttribute('class'),
    el.getAttribute('id'),
    el.getAttribute('title'),
    el.getAttribute('aria-label'),
    el.getAttribute('data-title'),
    el.getAttribute('data-label'),
    el.getAttribute('data-percent'),
    el.getAttribute('data-percentage'),
    el.getAttribute('data-rarity'),
  ]
    .filter(Boolean)
    .join(' ');
  return /\b(rarity|rare|percent|percentage|unlock|unlocked|earned|owners|players|completion|completed)\b/i.test(haystack);
}

function extractRarityPctFromCard(card) {
  // 1) The card's own data-average, then the ".award-average.text-center > span" summary row.
  const own = normalizeExophaseRarityPct(card.getAttribute && card.getAttribute('data-average'));
  if (own !== null) return own;
  const average = card.querySelector('.award-average.text-center > span');
  if (average) {
    const pct = normalizeExophaseRarityPct(cleanText(average.text));
    if (pct !== null) return pct;
  }
  // 2) Any element whose attributes/text look like a rarity value.
  for (const node of card.querySelectorAll('*')) {
    if (!elementLooksLikeRarityNode(node)) continue;
    const values = [
      node.getAttribute('data-percent'),
      node.getAttribute('data-percentage'),
      node.getAttribute('data-rarity'),
      node.getAttribute('title'),
      node.getAttribute('aria-label'),
      cleanText(node.text),
    ];
    for (const value of values) {
      const pct = normalizeExophaseRarityPct(value);
      if (pct !== null) return pct;
    }
  }
  // No rate on the card means none: the first number left in its text could be a count or a date.
  return null;
}

const TROPHY_GRADES = { platinum: 'P', gold: 'G', silver: 'S', bronze: 'B' };

// The grade a trophy card shows through its icon class ("exo-icon-trophy-gold"); '' off trophy pages.
function extractTrophyGradeFromCard(card) {
  const icon = card.querySelector('[class*=exo-icon-trophy-]');
  const match = String((icon && icon.getAttribute('class')) || '').match(/exo-icon-trophy-(platinum|gold|silver|bronze)\b/);
  return match ? TROPHY_GRADES[match[1]] : '';
}

// The award list markup (one <li> per achievement):
//   <li ...><img class="award-image trophy-image" src="..."/>
//     <div class="... award-details ..."><div class="... award-title ...">name</div>
//       <div class="award-description ..."><p>text</p></div></div></li>
function extractAchievementsFromHtml(html, baseUrl) {
  const root = htmlParser.parse(String(html || ''));
  const details = root.querySelectorAll('[class*=award-detail]');
  const items = [];

  details.forEach((detail, idx) => {
    const titleEl = detail.querySelector('[class*=award-title]');
    const title = cleanText(titleEl ? titleEl.text : '');
    if (!title) return;
    const descEl = detail.querySelector('[class*=award-description]');
    const description = cleanText(descEl ? descEl.text : '');

    let card = detail;
    while (card && card.tagName !== 'LI') card = card.parentNode;
    if (!card) card = detail.parentNode || detail;
    const rarityPct = extractRarityPctFromCard(card);

    let iconUrl = '';
    const img = card.querySelector('img[class*=award-image]') || card.querySelector('[class*=award-image] img');
    if (img) {
      iconUrl = absoluteUrl(img.getAttribute('src') || img.getAttribute('data-src') || '', baseUrl);
    } else {
      const imgEl = card.querySelector('[class*=award-image]');
      const style = (imgEl && imgEl.getAttribute('style')) || '';
      const m = style.match(/url\(["']?(.*?)["']?\)/i);
      if (m && m[1]) iconUrl = absoluteUrl(m[1], baseUrl);
    }

    items.push({
      index: idx + 1,
      title,
      description,
      icon_url: iconUrl,
      grade: extractTrophyGradeFromCard(card),
      rarityPct,
      raritySource: rarityPct !== null ? EXOPHASE_RARITY_SOURCE : '',
    });
  });

  return items;
}

/*
  A -psn page holds whichever list Exophase filed there, PS4 or PS5 ("hades-psn" is the PS5 list,
  "ghost-of-tsushima-psn" the PS4 one), and the two versions of a game rarely share rates. The page
  title ends "<Game> Trophies - PS4 - Exophase.com"; a title in another shape is not held against it.
*/
function pageListsPlatform(html, platform) {
  if (!TROPHY_PLATFORMS.has(platform)) return true;
  const title = String(html || '').match(/<title[^>]*>([^<]*)<\/title>/i);
  const parts = title ? title[1].split(/\s+-\s+/) : [];
  if (parts.length < 3 || !/^exophase\.com$/i.test(parts[parts.length - 1].trim())) return true;
  const platforms = parts[parts.length - 2].toUpperCase().split(/[\s,+/&]+/);
  return platforms.includes(platform.toUpperCase());
}

function extractGameTitleFromHtml(html) {
  const root = htmlParser.parse(String(html || ''));
  const h = root.querySelector('h1') || root.querySelector('h2');
  return cleanText(h ? h.text : '');
}

async function loadPageStatic(url, requestImpl = request) {
  try {
    const { code, body } = await requestImpl(url, {
      timeout: STATIC_TIMEOUT_MS,
      maxRedirect: 5,
      headers: {
        'User-Agent': DEFAULT_UA,
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    return { html: body, status: code };
  } catch (err) {
    // request-zero rejects on non-2xx. A plain 404 is just a slug miss - report it as an empty
    // page so the caller tries the next candidate instead of escalating to the browser.
    if (err && err.code === 404) return { html: '', status: 404 };
    throw err;
  }
}

// Same installed-browser preference as init.js startPuppeteer (Chrome then Edge): drive a real
// local Chromium so no browser download is ever needed. Kept private here because this module
// must work from both the renderer (steam.js) and the main process.
function findInstalledEdge() {
  if (process.platform !== 'win32') return null;
  const roots = [process.env['ProgramFiles(x86)'], process.env['ProgramFiles'], 'C:\\Program Files (x86)', 'C:\\Program Files'];
  for (const root of roots) {
    if (!root) continue;
    const p = path.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe');
    if (fs.existsSync(p)) return p;
  }
  return null;
}

async function launchBrowser() {
  // Shared with init.js: one stealth registration per process, and a profile folder of its own.
  const { getPuppeteer, launchWithProfile } = require('../util/puppeteerBrowser.js');
  const puppeteer = getPuppeteer();
  const ChromeLauncher = require('chrome-launcher');
  const installedChromePath =
    process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : ChromeLauncher.Launcher.getInstallations()[0];
  const browserPaths = [installedChromePath, findInstalledEdge()].filter(
    (browserPath, index, paths) => browserPath && fs.existsSync(browserPath) && paths.indexOf(browserPath) === index
  );
  if (browserPaths.length === 0) throw new Error('Exophase fallback requires Google Chrome or Microsoft Edge.');
  let lastError;
  for (const executablePath of browserPaths) {
    try {
      return await launchWithProfile(
        puppeteer,
        { headless: true, executablePath, args: ['--disable-blink-features=AutomationControlled', '--disable-extensions'] },
        { log: (line) => debug.log(`exophase: ${line}`) }
      );
    } catch (err) {
      lastError = err;
      debug.log(`exophase: browser launch failed for ${executablePath} (${err.message})`);
    }
  }
  throw lastError;
}

async function newBrowserPage(browser) {
  const page = await browser.newPage();
  await page.setUserAgent(DEFAULT_UA);
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const type = req.resourceType();
    let host = '';
    try {
      host = new URL(req.url()).hostname;
    } catch {}
    if (type === 'document') return req.continue();
    if (['media', 'font', 'stylesheet'].includes(type)) return req.abort();
    if (type === 'image' && host && host !== 'exophase.com' && !host.endsWith('.exophase.com')) return req.abort();
    return req.continue();
  });
  return page;
}

async function loadPageBrowser(page, url) {
  const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: BROWSER_WAIT_MS });
  await page.waitForSelector('[class*=award-detail]', { timeout: 15000 }).catch(() => {});
  const html = await page.content();
  return { html, status: resp ? resp.status() : 0, headers: resp ? resp.headers() : null };
}

// Download an achievement icon to disk (for emulator schema enrichment, where the schema must be
// fully local). Returns true on success.
async function downloadExophaseIcon(iconUrl, outPath) {
  if (!iconUrl || !outPath) return false;
  try {
    const resp = await fetch(iconUrl, { headers: { 'User-Agent': DEFAULT_UA } });
    if (!resp.ok) return false;
    const buf = Buffer.from(await resp.arrayBuffer());
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, buf);
    return true;
  } catch {
    return false;
  }
}

/*
  Pages read in the last two minutes, shared by every lookup: the DLC, rarity and platinum lookups of
  one game ask for the same pages within seconds. A missing page (404) is kept 30 s; a block, a
  failure or an oversized page never is.
*/
const PAGE_CACHE_MS = 2 * 60 * 1000;
const MISSING_PAGE_CACHE_MS = 30 * 1000;
const PAGE_CACHE_BYTES = 12 * 1024 * 1024;
const PAGE_CACHE_ENTRIES = 96;
const pageCache = new Map();

function cachedPage(url) {
  const entry = pageCache.get(url);
  if (!entry) return null;
  pageCache.delete(url);
  if (entry.until <= Date.now()) return null;
  pageCache.set(url, entry);
  return { html: entry.html, status: entry.status };
}

function keepPage(url, page) {
  const status = Number(page && page.status);
  const html = String((page && page.html) || '');
  const missing = status === 404;
  if (!missing && (status !== 200 || !html || looksBlocked(html, status))) return;
  if (Buffer.byteLength(html) > PAGE_CACHE_BYTES) return;
  pageCache.delete(url);
  pageCache.set(url, { html, status, bytes: Buffer.byteLength(html), until: Date.now() + (missing ? MISSING_PAGE_CACHE_MS : PAGE_CACHE_MS) });
  let total = [...pageCache.values()].reduce((sum, entry) => sum + entry.bytes, 0);
  for (const [key, entry] of pageCache) {
    if (pageCache.size <= PAGE_CACHE_ENTRIES && total <= PAGE_CACHE_BYTES) break;
    pageCache.delete(key);
    total -= entry.bytes;
  }
}

// Fetch achievement data in one or more languages and return a normalized list.
async function fetchExophaseAchievementsMultiLang(options = {}) {
  const platform = mapExophasePlatform(options.platform || '');
  if (!platform) throw new Error('Missing platform for Exophase');
  assertExophaseReachable();

  const slugCandidates =
    Array.isArray(options.slugCandidates) && options.slugCandidates.length
      ? options.slugCandidates
      : options.slug
        ? [options.slug]
        : buildExophaseSlugVariants(options.title || '');

  const langMap = options.langMap || EXOPHASE_LANG_MAP;
  const langKeys = (options.langKeys || EXOPHASE_LANG_KEYS).filter((k) => langMap[k]);
  if (!langKeys.includes('english')) langKeys.unshift('english');

  let browser = null;
  let browserPage = null;
  let useBrowser = false;

  // Static request first; on a block (Cloudflare/403) switch this whole fetch session over to the
  // stealth browser. `null` html with an ok status means "page loaded but no awards" (bad slug).
  const loadPage = async (url) => {
    const kept = cachedPage(url);
    if (kept) return kept;
    assertExophaseReachable();
    const page = await loadFreshPage(url);
    keepPage(url, page);
    return page;
  };
  const loadFreshPage = async (url) => {
    if (!useBrowser) {
      try {
        const { html, status } = await loadPageStatic(url, options.requestImpl);
        if (!looksBlocked(html, status)) return { html, status };
        debug.log(`exophase: static fetch blocked (${status}) - switching to stealth browser`);
      } catch (err) {
        // A rate limit is not a Cloudflare challenge: the browser would only be refused too.
        if (err && Number(err.code) === 429 && pauseOnRefusal(429, err.headers)) throw pausedError();
        debug.log(`exophase: static fetch failed (${err.code || err.message || err}) - switching to stealth browser`);
        // Only an unreachable host counts: a block is an answer, and the browser is the reply to it.
        if (circuit.recordFailure(err)) {
          debug.log(`exophase: host unreachable, skipping it for ${Math.round(circuit.cooldownMs / 60000)} min`);
          throw err;
        }
      }
      useBrowser = true;
    }
    if (!browser) {
      browser = await launchBrowser();
      browserPage = await newBrowserPage(browser);
    }
    const page = await loadPageBrowser(browserPage, url);
    if (pauseOnRefusal(page.status, page.headers)) throw pausedError();
    return page;
  };

  try {
    let baseUrl = null;
    let baseItems = [];
    let baseHtml = '';
    let firstErr = null;
    const deadline = Number(options.deadline) || Date.now() + LOOKUP_DEADLINE_MS;
    // A page found by the search is asked for as is, without guessing its address again.
    const exactPages = options.baseUrl ? [String(options.baseUrl)] : null;
    outer: for (const slug of slugCandidates) {
      for (const candidateBase of exactPages || buildBaseUrlCandidates(slug, platform)) {
        if (Date.now() >= deadline) {
          firstErr = firstErr || new Error('Exophase lookup ran out of time');
          break outer;
        }
        const testUrl = ensureLangUrl(candidateBase, langMap.english);
        try {
          const { html } = await loadPage(testUrl);
          if (!pageListsPlatform(html, platform)) {
            debug.log(`exophase: ${testUrl} is another platform's list - skipped`);
            continue;
          }
          const items = extractAchievementsFromHtml(html, testUrl);
          if (items.length) {
            baseUrl = candidateBase;
            baseItems = items;
            baseHtml = html;
            break outer;
          }
        } catch (err) {
          firstErr = firstErr || err;
          if (err && err.code === 'exophase-paused') throw err;
        }
      }
    }
    if (!baseUrl) throw firstErr || new Error('No working Exophase URL');

    const gameTitle = extractGameTitleFromHtml(baseHtml);

    const achievements = baseItems.map((it) => ({
      index: it.index,
      grade: it.grade || '',
      titles: { english: it.title },
      descriptions: { english: it.description },
      icon_url: it.icon_url || '',
      rarityPct: normalizeExophaseRarityPct(it.rarityPct),
      raritySource: normalizeExophaseRarityPct(it.rarityPct) !== null ? EXOPHASE_RARITY_SOURCE : '',
    }));

    const normalizePair = (a, b) => `${cleanText(a).toLowerCase()}|${cleanText(b).toLowerCase()}`;
    const englishSignature = baseItems.map((it) => normalizePair(it.title, it.description)).join('\n');

    for (const langKey of langKeys) {
      if (langKey === 'english') continue;
      const langUrl = ensureLangUrl(baseUrl, langMap[langKey]);
      let items = [];
      try {
        const { html } = await loadPage(langUrl);
        items = extractAchievementsFromHtml(html, langUrl);
      } catch (err) {
        debug.log(`exophase: ${langKey} load failed (${err.code || err.message || err})`);
        continue;
      }
      if (!items.length) continue;
      // Some games aren't translated: Exophase then serves the english text on every language
      // path. Skip those so callers can tell "translated" from "english fallback".
      const langSignature = items.map((it) => normalizePair(it.title, it.description)).join('\n');
      if (langSignature === englishSignature) continue;
      if (items.length !== achievements.length) {
        debug.log(`exophase: ${langKey} count mismatch (got ${items.length}, expected ${achievements.length})`);
      }
      const min = Math.min(items.length, achievements.length);
      for (let i = 0; i < min; i += 1) {
        achievements[i].titles[langKey] = items[i].title;
        achievements[i].descriptions[langKey] = items[i].description;
        if (achievements[i].rarityPct === null && normalizeExophaseRarityPct(items[i].rarityPct) !== null) {
          achievements[i].rarityPct = normalizeExophaseRarityPct(items[i].rarityPct);
          achievements[i].raritySource = EXOPHASE_RARITY_SOURCE;
        }
      }
    }

    circuit.recordSuccess();
    return {
      baseUrl,
      gameTitle,
      items: achievements,
    };
  } finally {
    if (browserPage) await browserPage.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
  }
}

function normalizeExophaseMatchText(value) {
  if (!value) return '';
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function buildExophaseMatchKey(title, description) {
  const t = normalizeExophaseMatchText(title);
  if (!t) return '';
  return `${t}|${normalizeExophaseMatchText(description)}`;
}

function getSchemaLocalizedTextForRarity(value) {
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim();
  if (value && typeof value === 'object') {
    return (
      String(value.english || '').trim() ||
      Object.values(value)
        .map((v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''))
        .find(Boolean) ||
      ''
    );
  }
  return '';
}

// Console emulators whose Exophase pages can carry a platform suffix on the slug.
const PLATFORM_SLUG_SUFFIX = { shadps4: 'ps4', kytyps5: 'ps5' };

function buildExophaseRaritySlugCandidates(title, platform) {
  const clean = String(title || '')
    .replace(/\((?:Xenia|RPCS3|PS4|PS5|shadps4|kytyps5)\)\s*$/i, '')
    .replace(/[™®©]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const variants = buildExophaseSlugVariants(clean);
  const suffix = PLATFORM_SLUG_SUFFIX[platform];
  if (suffix) return Array.from(new Set([...variants, ...variants.map((slug) => `${slug}-${suffix}`)]));
  if (platform !== 'rpcs3') return variants;
  return Array.from(
    new Set([...variants, ...variants.map((slug) => `${slug}-ps3`), ...variants.map((slug) => `${slug}-psn`)])
  );
}

// A description shorter than this ("Win a race") is too generic to identify an achievement alone.
const MIN_DESCRIPTION_MATCH_WORDS = 4;

function indexExophaseAwards(items) {
  const index = {
    keyMap: new Map(),
    keyDupes: new Set(),
    titleMap: new Map(),
    titleDupes: new Set(),
    descriptionMap: new Map(),
    descriptionDupes: new Set(),
  };
  const register = (map, dupes, key, item) => {
    if (!key) return;
    if (map.has(key) && map.get(key) !== item) dupes.add(key);
    else map.set(key, item);
  };
  for (const item of Array.isArray(items) ? items : []) {
    const titles = item?.titles || {};
    const descriptions = item?.descriptions || {};
    for (const langKey of Object.keys(titles)) {
      register(index.keyMap, index.keyDupes, buildExophaseMatchKey(titles[langKey], descriptions[langKey] || ''), item);
      register(index.titleMap, index.titleDupes, normalizeExophaseMatchText(titles[langKey]), item);
      register(index.descriptionMap, index.descriptionDupes, normalizeExophaseMatchText(descriptions[langKey]), item);
    }
  }
  return index;
}

// Schema id -> Exophase award, by title and description in any language the page was read in.
function matchAwardsByText(list, items) {
  const { keyMap, keyDupes, titleMap, titleDupes, descriptionMap, descriptionDupes } = indexExophaseAwards(items);
  const descriptionCount = new Map();
  for (const ach of list) {
    const key = normalizeExophaseMatchText(getSchemaLocalizedTextForRarity(ach && ach.description));
    if (key) descriptionCount.set(key, (descriptionCount.get(key) || 0) + 1);
  }

  const byName = new Map();
  for (const ach of list) {
    if (!ach || ach.name == null) continue;
    const title = getSchemaLocalizedTextForRarity(ach.displayName);
    const description = getSchemaLocalizedTextForRarity(ach.description);
    let match = null;
    const key = buildExophaseMatchKey(title, description);
    if (key && !keyDupes.has(key)) match = keyMap.get(key) || null;
    if (!match) {
      const titleKey = normalizeExophaseMatchText(title);
      if (titleKey && !titleDupes.has(titleKey)) match = titleMap.get(titleKey) || null;
    }
    /*
      Last, the description alone, when it is unique on both sides and says enough to be one: the
      game and Exophase can spell the same title apart ("1 down" / "One Down", "Recognize" /
      "Recognise") while describing it word for word the same.
    */
    if (!match) {
      const descriptionKey = normalizeExophaseMatchText(description);
      const specific = descriptionKey.split(' ').length >= MIN_DESCRIPTION_MATCH_WORDS;
      if (specific && descriptionCount.get(descriptionKey) === 1 && !descriptionDupes.has(descriptionKey)) {
        match = descriptionMap.get(descriptionKey) || null;
      }
    }
    if (match) byName.set(String(ach.name), match);
  }
  return byName;
}

// Titles a list uses for an award it does not show yet; they say nothing about which game it is.
const PLACEHOLDER_TITLE_RE = /^(?:(?:trophy|achievement|ach)(?: \d+)?|(?:hidden|secret|unknown|locked)(?: (?:trophy|achievement))?(?: \d+)?)$/;
const AGREEMENT_RATIO = 0.7;
const AGREEMENT_MIN_MATCHES = 3;

/*
  Whether an Exophase page lists this game's awards. A slug guessed from a name can open another
  game filed under the same words, and its rates then landed on whichever titles coincided. Most of
  the comparable awards must match by text, or the whole list by console order and grade; a list
  with no real title to compare by is not judged.
*/
function exophasePageAgrees(achievements, items) {
  const list = (Array.isArray(achievements) ? achievements : []).filter((ach) => ach && ach.name != null);
  const references = list.filter((ach) => {
    const title = normalizeExophaseMatchText(getSchemaLocalizedTextForRarity(ach.displayName));
    return title && !PLACEHOLDER_TITLE_RE.test(title);
  });
  if (references.length === 0) return true;
  const awards = Array.isArray(items) ? items : [];
  if (awards.length === 0) return false;
  if (matchByTrophyOrder(list, awards)) return true;
  const matched = matchAwardsByText(references, awards).size;
  const compared = Math.min(references.length, awards.length);
  return matched >= Math.min(AGREEMENT_MIN_MATCHES, compared) && matched / compared >= AGREEMENT_RATIO;
}

// Match fetched Exophase awards (titled items with rarityPct) against the game's achievement list
// and return [{ name, percent }] keyed by the schema's own achievement ids.
function matchExophaseRarityToAchievements(achievements, items) {
  const list = Array.isArray(achievements) ? achievements : [];
  const byName = matchAwardsByText(list, items);
  const byOrder = matchByTrophyOrder(list, items);
  const agrees = byOrder && [...byName].every(([name, item]) => byOrder.get(name) === item);
  const matches = agrees ? byOrder : byName;
  const out = [];
  for (const ach of list) {
    if (!ach || ach.name == null) continue;
    const percent = normalizeExophaseRarityPct(matches.get(String(ach.name))?.rarityPct);
    if (percent !== null) out.push({ name: String(ach.name), percent });
  }
  return out;
}

const trophyGradeOf = (type) => {
  const grade = String(type || '').trim().toUpperCase();
  return Object.values(TROPHY_GRADES).includes(grade) ? grade : '';
};

/*
  A trophy set is filed on Exophase in the console's own order, so trophy n is the n-th award on the
  page whatever language either side is in. That holds only when both lists have the same length and
  every grade agrees down the whole list; one difference means they are not the same set in order.
*/
function matchByTrophyOrder(achievements, items) {
  const list = achievements.filter((ach) => ach && /^\d+$/.test(String(ach.name ?? '')));
  const awards = Array.isArray(items) ? items : [];
  if (list.length === 0 || list.length !== achievements.length || list.length !== awards.length) return null;
  const ordered = [...list].sort((a, b) => Number(a.name) - Number(b.name));
  const sameGrades = ordered.every((ach, at) => {
    const grade = trophyGradeOf(ach.type);
    return grade !== '' && grade === awards[at]?.grade;
  });
  return sameGrades ? new Map(ordered.map((ach, at) => [String(ach.name), awards[at]])) : null;
}

// High-level emulator rarity fetch: tries every slug candidate, then matches awards to the schema.
const EXOPHASE_SEARCH_URL = 'https://api.exophase.com/public/archive/platform/';

async function searchRequest(requestImpl, url) {
  try {
    return await requestImpl(url, { timeout: STATIC_TIMEOUT_MS, headers: { 'User-Agent': DEFAULT_UA, Accept: 'application/json' } });
  } catch (err) {
    if (err && pauseOnRefusal(err.code, err.headers)) throw pausedError();
    throw err;
  }
}

// [{ title, slug }] for a name, from Exophase's archive search; the slug is the page's own.
async function searchExophaseTitles(query, platform) {
  const platformKey = mapExophasePlatform(platform);
  if (!platformKey || !String(query || '').trim() || circuit.unavailable() || pauseGate.unavailable()) return [];
  const { body } = await searchRequest(request, `${EXOPHASE_SEARCH_URL}${platformKey}?q=${encodeURIComponent(cleanExophaseTitle(query))}`);
  const parsed = typeof body === 'string' ? JSON.parse(body) : body;
  const list = (parsed && parsed.games && Array.isArray(parsed.games.list) && parsed.games.list) || [];
  const suffix = `-${platformKey}/achievements/`;
  return list
    .map((game) => {
      const url = String((game && game.endpoint_awards) || '');
      const at = url.indexOf('/game/');
      const end = url.lastIndexOf(suffix);
      return at >= 0 && end > at ? { title: String(game.title || ''), slug: url.slice(at + '/game/'.length, end) } : null;
    })
    .filter(Boolean);
}

const TROPHY_PAGE_RE = /^https:\/\/www\.exophase\.com\/game\/([a-z0-9-]+)\/trophies\/$/;

/*
  [{ title, slug, platform, baseUrl }] for a name among Exophase's PlayStation lists (PS4 and PS5
  in one search); `platform` is 'ps4' or 'ps5', `baseUrl` the trophy page found.
*/
async function searchExophaseTrophyLists(query, { requestImpl = request } = {}) {
  // An unreachable host is a failure, not an empty answer: the caller would record "no list" for days.
  assertExophaseReachable();
  if (!String(query || '').trim()) return [];
  const { body } = await searchRequest(requestImpl, `${EXOPHASE_SEARCH_URL}psn?q=${encodeURIComponent(cleanExophaseTitle(query))}`);
  const parsed = typeof body === 'string' ? JSON.parse(body) : body;
  const list = (parsed && parsed.games && Array.isArray(parsed.games.list) && parsed.games.list) || [];
  return list
    .map((game) => {
      const page = String((game && game.endpoint_awards) || '').match(TROPHY_PAGE_RE);
      const consoles = ((game && Array.isArray(game.platforms) && game.platforms) || []).map((entry) => String((entry && entry.slug) || '').toLowerCase());
      const platform = ['ps5', 'ps4'].find((name) => consoles.includes(name));
      return page && platform ? { title: String(game.title || ''), slug: page[1], platform, baseUrl: page[0] } : null;
    })
    .filter(Boolean);
}

const EXOPHASE_CATALOG_URL = 'https://api.exophase.com/public/archive/games';
const CATALOG_CANDIDATES = 3;

function catalogTitleKey(value) {
  return cleanExophaseTitle(value)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/'/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^the\s+|\s+the$/g, '');
}

/*
  2 when a catalogue title is the requested one, 1 when it is the same but for roman numerals or
  most of its words (an edition left out), 0 otherwise. A rank-1 page needs the game's own
  achievements to agree with it before it is used.
*/
function catalogTitleRank(requested, candidate) {
  const wanted = catalogTitleKey(requested);
  if (!wanted) return 0;
  const titles = String(candidate || '').split(/\s*[|｜]\s*/).map(catalogTitleKey);
  if (titles.includes(wanted)) return 2;
  const numbers = (text) => replaceRomanNumerals(text);
  if (titles.some((title) => numbers(title) === numbers(wanted))) return 1;
  const words = wanted.split(' ');
  const close = titles.some((title) => {
    const theirs = new Set(title.split(' '));
    const overlap = words.filter((word) => theirs.has(word)).length;
    return overlap >= 2 && (overlap === Math.min(words.length, theirs.size) || overlap / Math.max(words.length, theirs.size) >= 0.75);
  });
  return words.length >= 2 && close ? 1 : 0;
}

// The award page of a catalogue entry, only on Exophase's own host and of the platform's kind.
function catalogAwardsUrl(value, platform) {
  try {
    const url = new URL(value);
    const kind = TROPHY_PLATFORMS.has(platform) ? 'trophies' : 'achievements';
    const match = url.pathname.match(/^\/game\/([\w%.-]+)\/(trophies|achievements)\/$/i);
    if (url.protocol !== 'https:' || url.hostname !== 'www.exophase.com' || url.port || url.search || url.hash || !match || match[2] !== kind) return '';
    return url.toString();
  } catch {
    return '';
  }
}

// [{ title, baseUrl, rank }] of catalogue entries on `platform`, filed under the title, with awards.
function rankCatalogCandidates(games, title, platform) {
  const environment = TROPHY_PLATFORMS.has(platform) ? 'psn' : platform.startsWith('xbox') ? 'xbox' : platform;
  const seen = new Set();
  return (Array.isArray(games) ? games : [])
    .flatMap((game) => {
      if (!game || game.environment_slug !== environment || !Array.isArray(game.platforms)) return [];
      if (!game.platforms.some((entry) => entry && entry.slug === platform)) return [];
      const rank = catalogTitleRank(title, game.title);
      const baseUrl = catalogAwardsUrl(game.endpoint_awards, platform);
      if (!rank || !baseUrl || seen.has(baseUrl) || !(Number(game.total_awards) > 0)) return [];
      seen.add(baseUrl);
      return [{ title: String(game.title), baseUrl, rank }];
    })
    .sort((a, b) => b.rank - a.rank);
}

// Catalogue candidates for a title; never an identity by itself: the page is checked after.
async function searchExophaseCatalog(title, platform, { requestImpl = request } = {}) {
  const platformKey = mapExophasePlatform(platform);
  const query = cleanExophaseTitle(title);
  if (!platformKey || !query) return [];
  assertExophaseReachable();
  const { body } = await searchRequest(requestImpl, `${EXOPHASE_CATALOG_URL}?q=${encodeURIComponent(query)}&sort=updated`);
  const parsed = typeof body === 'string' ? JSON.parse(body) : body;
  if (!parsed || parsed.success === false) return [];
  const list = (parsed.games && Array.isArray(parsed.games.list) && parsed.games.list) || [];
  return rankCatalogCandidates(list, query, platformKey);
}

/*
  [{ title, baseUrl, platform }] of every catalogue entry with awards on one of `platforms`, in the
  catalogue's order and unranked: the caller proves a page by matching its awards.
*/
async function searchExophaseCatalogGames(query, platforms, { requestImpl = request } = {}) {
  const wanted = (Array.isArray(platforms) ? platforms : [platforms]).map(mapExophasePlatform).filter(Boolean);
  const text = cleanExophaseTitle(query);
  if (wanted.length === 0 || !text) return [];
  assertExophaseReachable();
  const { body } = await searchRequest(requestImpl, `${EXOPHASE_CATALOG_URL}?q=${encodeURIComponent(text)}&sort=updated`);
  const parsed = typeof body === 'string' ? JSON.parse(body) : body;
  const list = (parsed && parsed.games && Array.isArray(parsed.games.list) && parsed.games.list) || [];
  const seen = new Set();
  return list.flatMap((game) => {
    const slugs = game && Array.isArray(game.platforms) ? game.platforms.map((entry) => entry && entry.slug) : [];
    const platform = wanted.find((key) => slugs.includes(key));
    const baseUrl = platform ? catalogAwardsUrl(game.endpoint_awards, platform) : '';
    if (!baseUrl || seen.has(baseUrl) || !(Number(game.total_awards) > 0)) return [];
    seen.add(baseUrl);
    return [{ title: String(game.title || ''), baseUrl, platform }];
  });
}

// Whether a list holds titles to compare by; without them only an exact title can name its page.
const hasComparableTitles = (achievements) =>
  (Array.isArray(achievements) ? achievements : []).some((ach) => {
    const title = normalizeExophaseMatchText(getSchemaLocalizedTextForRarity(ach && ach.displayName));
    return title && !PLACEHOLDER_TITLE_RE.test(title);
  });

/*
  The catalogue's pages for the title, after the guessed addresses: an exact title with agreeing
  awards, or a close one whose awards the game's own titles confirm.
*/
async function catalogRarityPage(gameName, platformKey, achievements, deadline, requestImpl) {
  const candidates = (await searchExophaseCatalog(gameName, platformKey, { requestImpl })).slice(0, CATALOG_CANDIDATES);
  for (const candidate of candidates) {
    if (Date.now() >= deadline) break;
    const result = await fetchExophaseAchievementsMultiLang({ baseUrl: candidate.baseUrl, platform: platformKey, langKeys: ['english'], langMap: EXOPHASE_LANG_MAP, deadline, requestImpl });
    if (!result || !result.items || !result.items.length || !exophasePageAgrees(achievements, result.items)) continue;
    if (candidate.rank === 2 || hasComparableTitles(achievements)) return result;
  }
  return null;
}

// Rarity from one known page slug rather than slugs guessed from a name.
async function fetchExophaseRarityBySlug({ slug, platform, achievements = [] } = {}) {
  const exo = await fetchExophaseAchievementsMultiLang({ slug, platform: mapExophasePlatform(platform), langKeys: ['english'], langMap: EXOPHASE_LANG_MAP });
  if (!exo || !exo.items || !exo.items.length) return [];
  if (!exophasePageAgrees(achievements, exo.items)) {
    debug.log(`[exophase] ${slug}: the page lists another game's awards, not used`);
    return [];
  }
  return matchExophaseRarityToAchievements(achievements, exo.items);
}

async function fetchExophaseRarity({ gameName = '', platform = 'rpcs3', achievements = [], requestImpl = request } = {}) {
  const platformKey = mapExophasePlatform(platform);
  if (!platformKey) return [];
  const slugCandidates = buildExophaseRaritySlugCandidates(gameName, platform);
  let exo = null;
  let firstErr = null;
  // One budget for every slug: each call would otherwise start its own.
  const deadline = Date.now() + LOOKUP_DEADLINE_MS;
  for (const slug of slugCandidates) {
    if (Date.now() >= deadline) break;
    try {
      const result = await fetchExophaseAchievementsMultiLang({
        slug,
        platform: platformKey,
        langKeys: ['english'],
        langMap: EXOPHASE_LANG_MAP,
        deadline,
        requestImpl,
      });
      if (result && result.items && result.items.length && exophasePageAgrees(achievements, result.items)) {
        exo = result;
        break;
      }
      if (result && result.items && result.items.length) {
        debug.log(`[exophase] ${slug}: the page lists another game's awards, trying the next one`);
        firstErr = firstErr || new Error(`Exophase page ${slug} does not match the local achievement list`);
      }
    } catch (err) {
      firstErr = firstErr || err;
    }
  }
  if (!exo && Date.now() < deadline) {
    exo = await catalogRarityPage(gameName, platformKey, achievements, deadline, requestImpl).catch((err) => {
      firstErr = firstErr || err;
      return null;
    });
  }
  if (!exo) throw firstErr || new Error('No working Exophase URL');
  return matchExophaseRarityToAchievements(achievements, exo.items);
}

module.exports.EXOPHASE_LANG_KEYS = EXOPHASE_LANG_KEYS;
module.exports.EXOPHASE_LANG_MAP = EXOPHASE_LANG_MAP;
module.exports.EXOPHASE_RARITY_SOURCE = EXOPHASE_RARITY_SOURCE;
module.exports.mapExophasePlatform = mapExophasePlatform;
module.exports.buildExophaseSlug = buildExophaseSlug;
module.exports.buildExophaseSlugVariants = buildExophaseSlugVariants;
module.exports.extractAchievementsFromHtml = extractAchievementsFromHtml;
module.exports.pageListsPlatform = pageListsPlatform;
module.exports.fetchExophaseAchievementsMultiLang = fetchExophaseAchievementsMultiLang;
module.exports.resetExophasePause = () => pauseGate.reset();
module.exports.exophaseUnavailableReason = () => (pauseGate.unavailable() ? 'paused' : circuit.unavailable() ? 'unreachable' : '');
module.exports.resetExophasePageCache = () => pageCache.clear();
module.exports.cleanExophaseTitle = cleanExophaseTitle;
module.exports.catalogTitleRank = catalogTitleRank;
module.exports.rankCatalogCandidates = rankCatalogCandidates;
module.exports.searchExophaseCatalog = searchExophaseCatalog;
module.exports.searchExophaseCatalogGames = searchExophaseCatalogGames;
module.exports.normalizeExophaseMatchText = normalizeExophaseMatchText;
module.exports.downloadExophaseIcon = downloadExophaseIcon;
module.exports.normalizeExophaseRarityPct = normalizeExophaseRarityPct;
module.exports.buildExophaseRaritySlugCandidates = buildExophaseRaritySlugCandidates;
module.exports.matchExophaseRarityToAchievements = matchExophaseRarityToAchievements;
module.exports.exophasePageAgrees = exophasePageAgrees;
module.exports.fetchExophaseRarity = fetchExophaseRarity;
module.exports.searchExophaseTitles = searchExophaseTitles;
module.exports.searchExophaseTrophyLists = searchExophaseTrophyLists;
module.exports.fetchExophaseRarityBySlug = fetchExophaseRarityBySlug;
