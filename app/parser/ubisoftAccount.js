'use strict';

/*
  The Ubisoft account's library: the games it owns (entitlements) and each one's achievements with
  unlock dates (the Ubisoft Connect client's own GraphQL query). The import runs in the main process
  (electron/ubisoftAccount.js) and writes one cache file; ubisoftOfficial.js reads that file during a
  scan, so the scan itself never goes online. Every request is handed in: nothing here holds a ticket.
*/

const fs = require('fs');
const path = require('path');
const { writeFileAtomicSync, readFileRetrySync } = require('../util/replaceFile.js');

const ENTITLEMENTS_URL = 'https://api-ubiservices.ubi.com/v1/profiles/me/global/ubiconnect/entitlement/api/entitlements';
const GRAPHQL_URL = 'https://public-ubiservices.ubi.com/v1/profiles/me/uplay/graphql';
const ACHIEVEMENTS_QUERY = `query GetAchievements($spaceId: String!, $productId: Int) {
  game(spaceId: $spaceId) {
    id
    name
    viewer { meta { id achievements(productId: $productId) {
      totalCount
      completedCount
      nodes { id achievementId title description icon viewer { meta { id completionDate isCompleted } } }
    } } }
  }
}`;

const CACHE_VERSION = 1;
const PRODUCT_ID_RE = /^[1-9]\d{0,9}$/;
const SPACE_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_GAMES = 600;
const MAX_ACHIEVEMENTS = 2000;
const MAX_TEXT = 1024;
const MAX_URL = 2048;
const CONCURRENCY = 4;

// AW's language names to Ubisoft's locale codes; Ubisoft answers in English for one it lacks.
const LOCALES = {
  english: 'en-US', french: 'fr-FR', german: 'de-DE', spanish: 'es-ES', latam: 'es-MX', italian: 'it-IT',
  brazilian: 'pt-BR', portuguese: 'pt-PT', russian: 'ru-RU', polish: 'pl-PL', japanese: 'ja-JP', koreana: 'ko-KR',
  schinese: 'zh-CN', tchinese: 'zh-TW', dutch: 'nl-NL', czech: 'cs-CZ', swedish: 'sv-SE', danish: 'da-DK',
  finnish: 'fi-FI', norwegian: 'nb-NO', turkish: 'tr-TR', hungarian: 'hu-HU', thai: 'th-TH', ukrainian: 'uk-UA',
  greek: 'el-GR', slovak: 'sk-SK', indonesian: 'id-ID', vietnamese: 'vi-VN',
};
const localeFor = (lang) => LOCALES[String(lang || '').toLowerCase()] || 'en-US';

const libraryDir = (userDataDir) => path.join(String(userDataDir || ''), 'cache', 'ubisoftAccount');
const libraryFile = (userDataDir) => path.join(libraryDir(userDataDir), 'library.json');

const text = (value) => String(value == null ? '' : value).trim().slice(0, MAX_TEXT);

function httpsUrl(value) {
  const raw = String(value || '').trim();
  if (!raw || raw.length > MAX_URL) return '';
  try {
    return new URL(raw).protocol === 'https:' ? raw : '';
  } catch {
    return '';
  }
}

// ubiservices dates carry no zone marker and are UTC. Seconds, or 0.
function utcSeconds(value) {
  const raw = String(value || '').trim();
  if (!raw) return 0;
  const zoned = /(Z|[+-]\d\d:?\d\d)$/i.test(raw) ? raw : `${raw}Z`;
  const ms = Date.parse(zoned);
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
}

// The entitlements answer to [{ productId, spaceId }]: games only (add-ons carry no space id), first entry per product.
function indexGameSpaces(body) {
  const out = [];
  const seen = new Set();
  const list = body && Array.isArray(body.entitlements) ? body.entitlements : [];
  for (const entry of list) {
    if (!entry || String(entry.type || '').toLowerCase() !== 'game') continue;
    const productId = String(entry.productId == null ? '' : entry.productId);
    const spaceId = String(entry.spaceId || '');
    if (!PRODUCT_ID_RE.test(productId) || !SPACE_ID_RE.test(spaceId) || seen.has(productId)) continue;
    seen.add(productId);
    out.push({ productId, spaceId: spaceId.toLowerCase() });
    if (out.length >= MAX_GAMES) break;
  }
  return out;
}

/*
  One GraphQL answer to { name, total, achievements: [{ id, title, description, icon, unlockedAt }] }.
  null when Ubisoft has no achievement service for that game (NOT_FOUND); throws on any other error.
*/
function parseAchievements(body) {
  const errors = body && Array.isArray(body.errors) ? body.errors.filter(Boolean) : [];
  if (errors.length) {
    if (errors.every((e) => String(e.extensions && e.extensions.code).toUpperCase() === 'NOT_FOUND')) return null;
    throw Object.assign(new Error('ubisoft-graphql-error'), { code: 'ubisoft-graphql-error' });
  }
  const game = body && body.data && body.data.game;
  if (!game) return null;
  const connection = game.viewer && game.viewer.meta && game.viewer.meta.achievements;
  const nodes = connection && Array.isArray(connection.nodes) ? connection.nodes : [];
  const achievements = [];
  const seen = new Set();
  for (const node of nodes.slice(0, MAX_ACHIEVEMENTS)) {
    const id = String(node && node.achievementId != null ? node.achievementId : '');
    if (!PRODUCT_ID_RE.test(id) || seen.has(id)) continue;
    seen.add(id);
    const meta = node.viewer && node.viewer.meta;
    const unlocked = !!(meta && meta.isCompleted === true);
    achievements.push({
      id,
      title: text(node.title),
      description: text(node.description),
      icon: httpsUrl(node.icon),
      unlockedAt: unlocked ? utcSeconds(meta.completionDate) || 1 : 0,
    });
  }
  return { name: text(game.name), total: achievements.length, achievements };
}

async function mapLimit(items, limit, fn) {
  const results = Array.from({ length: items.length });
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/*
  The whole library through `call(url, { method, body, locale })`, which answers like
  ubisoftAuth.apiRequest. A refused session stops everything (the caller asks for a new sign-in);
  a game whose achievements could not be read keeps its copy from `previous`, in another language if need be.
*/
async function importLibrary({ call, userId, lang, previous = null, now = Date.now(), onProgress = () => {} }) {
  const locale = localeFor(lang);
  const owned = await call(ENTITLEMENTS_URL, { method: 'GET', locale });
  if (!owned.ok) throw Object.assign(new Error(owned.error), { code: owned.error });
  const spaces = indexGameSpaces(owned.body);
  const kept = new Map((previous ? previous.games : []).map((g) => [g.productId, g]));
  let done = 0;
  let refused = false;
  const games = await mapLimit(spaces, CONCURRENCY, async ({ productId, spaceId }) => {
    if (refused) return null;
    const res = await call(GRAPHQL_URL, {
      method: 'POST',
      locale,
      body: JSON.stringify({ operationName: 'GetAchievements', query: ACHIEVEMENTS_QUERY, variables: { spaceId, productId: Number(productId) } }),
    });
    onProgress({ current: ++done, total: spaces.length });
    if (!res.ok) {
      if (res.error === 'ubisoft-reconnect') refused = true;
      return kept.get(productId) || null;
    }
    let parsed;
    try {
      parsed = parseAchievements(res.body);
    } catch {
      return kept.get(productId) || null;
    }
    return parsed && parsed.total > 0 ? { productId, spaceId, ...parsed } : null;
  });
  if (refused) throw Object.assign(new Error('ubisoft-reconnect'), { code: 'ubisoft-reconnect' });
  return { version: CACHE_VERSION, userId: String(userId || '').toLowerCase(), locale, fetchedAt: now, owned: spaces.length, games: games.filter(Boolean) };
}

// What a change of the library looks like: the games, their lists and their unlocks.
function libraryDigest(library) {
  if (!library || !Array.isArray(library.games)) return '';
  return JSON.stringify(library.games.map((g) => [g.productId, g.name, g.achievements.map((a) => [a.id, a.title, a.unlockedAt])]));
}

function writeLibrary(userDataDir, library) {
  fs.mkdirSync(libraryDir(userDataDir), { recursive: true });
  writeFileAtomicSync(libraryFile(userDataDir), JSON.stringify(library));
}

function clearLibrary(userDataDir) {
  fs.rmSync(libraryDir(userDataDir), { recursive: true, force: true });
}

// The cached library, shape-checked again since it is read back from disk; null when absent or damaged.
let memo = { file: '', mtimeMs: -1, library: null };
function readLibrary(userDataDir) {
  const file = libraryFile(userDataDir);
  let mtimeMs;
  try {
    mtimeMs = fs.statSync(file).mtimeMs;
  } catch {
    return null;
  }
  if (memo.file === file && memo.mtimeMs === mtimeMs) return memo.library;
  let library = null;
  try {
    const raw = JSON.parse(readFileRetrySync(file, 'utf8'));
    if (raw && raw.version === CACHE_VERSION && Array.isArray(raw.games)) {
      const games = raw.games
        .filter((g) => g && PRODUCT_ID_RE.test(String(g.productId)) && Array.isArray(g.achievements))
        .map((g) => ({
          productId: String(g.productId),
          spaceId: String(g.spaceId || ''),
          name: text(g.name),
          achievements: g.achievements
            .filter((a) => a && PRODUCT_ID_RE.test(String(a.id)))
            .map((a) => ({ id: String(a.id), title: text(a.title), description: text(a.description), icon: httpsUrl(a.icon), unlockedAt: Math.max(0, Number(a.unlockedAt) || 0) })),
        }))
        .filter((g) => g.achievements.length > 0);
      library = { ...raw, games };
    }
  } catch (err) {
    // Held by another program: nothing for now, and read again next time.
    if (!(err instanceof SyntaxError)) return null;
  }
  memo = { file, mtimeMs, library };
  return library;
}

function gameOf(library, productId) {
  return (library && library.games.find((g) => g.productId === String(productId))) || null;
}

// The account's unlocks for one product, shaped like ubisoftOfficial's spool snapshot.
function unlocksFor(library, productId) {
  const out = {};
  const game = gameOf(library, productId);
  for (const a of game ? game.achievements : []) {
    if (a.unlockedAt > 0) out[a.id] = { earned: true, earned_time: a.unlockedAt };
  }
  return out;
}

module.exports = {
  ACHIEVEMENTS_QUERY,
  ENTITLEMENTS_URL,
  GRAPHQL_URL,
  clearLibrary,
  gameOf,
  importLibrary,
  indexGameSpaces,
  libraryDigest,
  libraryDir,
  libraryFile,
  localeFor,
  parseAchievements,
  readLibrary,
  unlocksFor,
  utcSeconds,
  writeLibrary,
};
