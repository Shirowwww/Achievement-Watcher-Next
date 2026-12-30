'use strict';

/*
  The GOG account's library: the games it owns and each one's achievements, unlock dates and rarity
  from GOG's gameplay service. The import runs in the main process (electron/gogAccount.js) and
  writes one cache file; a scan reads that file and never goes online. Every request is handed in
  (`client`): nothing here holds a token.

  A game's achievements are asked first under its product id with the account's token, as Heroic
  does, then under the game's own Galaxy client (its id and secret from its build manifest) with a
  token minted for that client, as GOG Galaxy and comet do.
*/

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { writeFileAtomicSync, readFileRetrySync } = require('../util/replaceFile.js');
const { ipcInvoke } = require('../util/ipcInvoke.js');
const cacheFreshness = require('../util/cacheFreshness.js');
const { CLIENT_ID_RE, CLIENT_SECRET_RE, USER_ID_RE } = require('../util/gogAuth.js');
// AW's language names to BCP 47 locales; GOG answers in English for one it lacks.
const { localeFor } = require('./ubisoftAccount.js');

const SOURCE_LABEL = 'GOG Galaxy';
const CACHE_VERSION = 1;
const PRODUCT_ID_RE = /^\d{1,20}$/;
const MAX_GAMES = 5000;
const MAX_ACHIEVEMENTS = 2000;
const MAX_PAGES = 20;
const MAX_TEXT = 1024;
const MAX_URL = 2048;
const MAX_MANIFEST_BYTES = 16 * 1024 * 1024;
const CONCURRENCY = 4;
// A product with no achievements (DLC, a game without Galaxy features) is asked again after a week.
const NO_ACHIEVEMENTS_RECHECK_MS = 7 * 24 * 60 * 60 * 1000;

const libraryUrl = (userId, page) => `https://galaxy-library.gog.com/users/${userId}/releases${page ? `?page_token=${encodeURIComponent(page)}` : ''}`;
const OWNED_URL = 'https://embed.gog.com/user/data/games';
const buildsUrl = (productId) => `https://content-system.gog.com/products/${productId}/os/windows/builds?generation=2`;
const achievementsUrl = (clientId, userId, page) =>
  `https://gameplay.gog.com/clients/${clientId}/users/${userId}/achievements${page ? `?page_token=${encodeURIComponent(page)}` : ''}`;
const productUrl = (productId) => `https://api.gog.com/products/${productId}`;

let userDataPath = '';
const setUserDataPath = (p) => {
  userDataPath = p;
};

const libraryDir = (root) => path.join(String(root || ''), 'cache', 'gogAccount');
const libraryFile = (root) => path.join(libraryDir(root), 'library.json');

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

// A manifest link is fetched without a token, from GOG's own CDN only.
function gogCdnUrl(value) {
  const url = httpsUrl(value);
  try {
    return url && /(^|\.)gog\.com$/i.test(new URL(url).hostname) ? url : '';
  } catch {
    return '';
  }
}

// GOG writes `2026-01-02T03:04:05+0000`; Date.parse wants the colon in the offset. Seconds, or 0.
function gogDateSeconds(value) {
  const raw = String(value || '').trim();
  if (!raw) return 0;
  const ms = Date.parse(raw.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
}

function rarityOf(value) {
  const n = Number(value);
  return value != null && Number.isFinite(n) && n >= 0 && n <= 100 ? Number(n.toFixed(4)) : null;
}

// The owned games out of galaxy-library's answer: GOG releases only, { ids, next }.
function parseGalaxyLibrary(body) {
  const items = body && Array.isArray(body.items) ? body.items : [];
  const ids = items
    .filter((item) => item && item.platform_id === 'gog' && PRODUCT_ID_RE.test(String(item.external_id)))
    .map((item) => String(item.external_id));
  const next = typeof body?.next_page_token === 'string' && body.next_page_token.length < 512 ? body.next_page_token : '';
  return { ids, next };
}

const parseOwned = (body) => (body && Array.isArray(body.owned) ? body.owned.map(String).filter((id) => PRODUCT_ID_RE.test(id)) : []);

const reconnectError = () => Object.assign(new Error('gog-reconnect'), { code: 'gog-reconnect' });

// The account's games, from galaxy-library (what Heroic reads), else embed's owned list.
async function listOwned(client, userId) {
  const ids = [];
  let page = '';
  for (let n = 0; n < 50; n += 1) {
    const res = await client.get(libraryUrl(userId, page), { auth: 'galaxy' });
    if (!res.ok) {
      if (res.error === 'gog-reconnect') throw reconnectError();
      ids.length = 0;
      break;
    }
    const parsed = parseGalaxyLibrary(res.body);
    ids.push(...parsed.ids);
    if (!parsed.next || parsed.next === page) break;
    page = parsed.next;
  }
  let list = ids;
  if (list.length === 0) {
    const res = await client.get(OWNED_URL, { auth: 'galaxy' });
    if (!res.ok) throw Object.assign(new Error(res.error), { code: res.error });
    list = parseOwned(res.body);
  }
  return [...new Set(list)].slice(0, MAX_GAMES).map((productId) => ({ productId, title: '' }));
}

// The game's Galaxy client from a build manifest (JSON, zlib-compressed by GOG): { clientId, clientSecret, title } or null.
function parseManifestClient(manifest, productId) {
  if (!manifest || typeof manifest !== 'object') return null;
  const clientId = String(manifest.clientId || '');
  const clientSecret = String(manifest.clientSecret || '');
  if (!CLIENT_ID_RE.test(clientId) || !CLIENT_SECRET_RE.test(clientSecret)) return null;
  const products = Array.isArray(manifest.products) ? manifest.products : [];
  const own = products.find((p) => p && String(p.productId) === String(productId));
  return { clientId, clientSecret, title: text(own && own.name).slice(0, 256) };
}

function decodeManifest(bytes) {
  try {
    const raw = bytes[0] === 0x7b ? bytes : zlib.inflateSync(bytes, { maxOutputLength: MAX_MANIFEST_BYTES });
    return JSON.parse(raw.toString('utf8'));
  } catch {
    return null;
  }
}

// { clientId, clientSecret, title }, null when the game has no Galaxy client, { error } when GOG did not answer.
async function readGameClient(client, productId) {
  const builds = await client.get(buildsUrl(productId), { auth: 'none' });
  if (!builds.ok) return builds.error === 'gog-not-found' ? null : { error: builds.error };
  const link = gogCdnUrl(builds.body && Array.isArray(builds.body.items) && builds.body.items[0] && builds.body.items[0].link);
  if (!link) return null;
  const raw = await client.getBytes(link);
  if (!raw.ok) return { error: raw.error };
  return parseManifestClient(decodeManifest(raw.bytes), productId);
}

// One gameplay answer's achievements: { mode, total, next, achievements }.
function parseAchievementsPage(body) {
  const items = body && Array.isArray(body.items) ? body.items : [];
  const achievements = [];
  for (const item of items.slice(0, MAX_ACHIEVEMENTS)) {
    if (!item || typeof item !== 'object') continue;
    const key = text(item.achievement_key || item.achievement_id).slice(0, 256);
    if (!key) continue;
    achievements.push({
      key,
      name: text(item.name),
      description: text(item.description),
      visible: item.visible !== false,
      icon: httpsUrl(item.image_url_unlocked),
      iconLocked: httpsUrl(item.image_url_locked),
      rarity: rarityOf(item.rarity),
      unlockedAt: item.date_unlocked ? gogDateSeconds(item.date_unlocked) || 1 : 0,
    });
  }
  const next = typeof body?.page_token === 'string' && body.page_token !== '0' && body.page_token.length < 512 ? body.page_token : '';
  return { mode: text(body && body.achievements_mode).slice(0, 64), total: Number(body && body.total_count) || 0, next, achievements };
}

// Every page of one game's achievements. `auth` is 'galaxy' or a game token.
async function fetchAchievements(client, clientId, userId, auth, locale) {
  const all = [];
  const seen = new Set();
  let mode = '';
  let page = '';
  for (let n = 0; n < MAX_PAGES; n += 1) {
    const res = await client.get(achievementsUrl(clientId, userId, page), { auth, locale });
    if (!res.ok) return res;
    const parsed = parseAchievementsPage(res.body);
    mode = mode || parsed.mode;
    for (const a of parsed.achievements) {
      if (seen.has(a.key) || all.length >= MAX_ACHIEVEMENTS) continue;
      seen.add(a.key);
      all.push(a);
    }
    if (!parsed.next || parsed.next === page || (parsed.total > 0 && all.length >= parsed.total)) break;
    page = parsed.next;
  }
  return { ok: true, mode, achievements: all };
}

/*
  One product: { game } with its achievements, { skipUntil } when it has none, { keep } when GOG
  could not be asked (the previous copy stays), { refused } when its client refused the account.
  `gameClient` is carried along so the manifest is read once per product.
*/
async function importGame(client, entry, ctx) {
  const { productId } = entry;
  const known = ctx.clients[productId] || null;
  if (Number(ctx.skip[productId]) > ctx.now) return { skipUntil: ctx.skip[productId], gameClient: known };
  if (client.hasGalaxyToken) {
    const direct = await fetchAchievements(client, productId, ctx.userId, 'galaxy', ctx.locale);
    if (direct.ok && direct.achievements.length) return { game: { ...direct, clientId: known ? known.clientId : '' }, gameClient: known };
    if (!direct.ok && direct.error === 'gog-unreachable') return { keep: true, gameClient: known };
  }
  const gameClient = known || (await readGameClient(client, productId));
  if (!gameClient) return { skipUntil: ctx.now + NO_ACHIEVEMENTS_RECHECK_MS };
  if (gameClient.error) return { keep: true };
  const token = await client.gameToken(gameClient.clientId, gameClient.clientSecret);
  if (!token.ok) return token.error === 'gog-game-refused' ? { refused: true, gameClient } : { keep: true, gameClient };
  const res = await fetchAchievements(client, gameClient.clientId, ctx.userId, token.accessToken, ctx.locale);
  if (!res.ok) return res.error === 'gog-not-found' ? { skipUntil: ctx.now + NO_ACHIEVEMENTS_RECHECK_MS, gameClient, minted: true } : { keep: true, gameClient, minted: true };
  if (!res.achievements.length) return { skipUntil: ctx.now + NO_ACHIEVEMENTS_RECHECK_MS, gameClient, minted: true };
  return { game: { ...res, clientId: gameClient.clientId }, gameClient, minted: true };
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

// What the previous import of the same account may lend this one. A game in the old language beats no game.
function priorState(previous, userId) {
  const same = previous && previous.userId === String(userId);
  return {
    games: new Map((same ? previous.games : []).map((g) => [g.productId, g])),
    clients: (same && previous.clients) || {},
    skip: (same && previous.skip) || {},
  };
}

async function titleFor(client, entry, result, prior) {
  const known = entry.title || (result.gameClient && result.gameClient.title) || (prior.games.get(entry.productId) || {}).name;
  if (known) return known;
  const res = await client.get(productUrl(entry.productId), { auth: 'none' });
  return res.ok ? text(res.body && res.body.title).slice(0, 256) : '';
}

/*
  The whole library through `client` ({ get, getBytes, gameToken, hasGalaxyToken }). `owned` is the
  list Heroic already holds, else the account's own. A refused session stops everything; a game GOG
  could not be asked about keeps its previous copy.
*/
async function importLibrary({ client, userId, owned = null, lang, previous = null, now = Date.now(), onProgress = () => {} }) {
  if (!USER_ID_RE.test(String(userId || ''))) throw reconnectError();
  const locale = localeFor(lang);
  const list = Array.isArray(owned) && owned.length ? owned.slice(0, MAX_GAMES) : await listOwned(client, userId);
  const prior = priorState(previous, userId);
  const ctx = { userId: String(userId), locale, now, clients: prior.clients, skip: prior.skip };
  let done = 0;
  const results = await mapLimit(list, CONCURRENCY, async (entry) => {
    const result = await importGame(client, entry, ctx);
    onProgress({ current: ++done, total: list.length });
    return result;
  });
  const refused = results.filter((r) => r.refused).length;
  if (refused > 0 && !results.some((r) => r.minted || r.game)) throw reconnectError();
  const library = { version: CACHE_VERSION, userId: String(userId), locale, fetchedAt: now, owned: list.length, games: [], clients: {}, skip: {} };
  for (const [index, result] of results.entries()) {
    const entry = list[index];
    if (result.gameClient && !result.gameClient.error) library.clients[entry.productId] = result.gameClient;
    if (result.skipUntil) library.skip[entry.productId] = result.skipUntil;
    const kept = prior.games.get(entry.productId);
    if (result.game) {
      library.games.push({ productId: entry.productId, clientId: result.game.clientId, name: await titleFor(client, entry, result, prior), mode: result.game.mode, achievements: result.game.achievements });
    } else if ((result.keep || result.refused) && kept) library.games.push(kept);
  }
  return library;
}

// What a change of the library looks like: the games, their lists and their unlocks.
function libraryDigest(library) {
  if (!library || !Array.isArray(library.games)) return '';
  return JSON.stringify(library.games.map((g) => [g.productId, g.name, g.achievements.map((a) => [a.key, a.name, a.unlockedAt])]));
}

function writeLibrary(root, library) {
  fs.mkdirSync(libraryDir(root), { recursive: true });
  writeFileAtomicSync(libraryFile(root), JSON.stringify(library));
}

function clearLibrary(root) {
  fs.rmSync(libraryDir(root), { recursive: true, force: true });
}

function cleanAchievement(a) {
  if (!a || typeof a !== 'object' || !text(a.key)) return null;
  return {
    key: text(a.key).slice(0, 256),
    name: text(a.name),
    description: text(a.description),
    visible: a.visible !== false,
    icon: httpsUrl(a.icon),
    iconLocked: httpsUrl(a.iconLocked),
    rarity: rarityOf(a.rarity),
    unlockedAt: Math.max(0, Math.floor(Number(a.unlockedAt) || 0)),
  };
}

function cleanGame(g) {
  if (!g || !PRODUCT_ID_RE.test(String(g.productId)) || !Array.isArray(g.achievements)) return null;
  const achievements = g.achievements.slice(0, MAX_ACHIEVEMENTS).map(cleanAchievement).filter(Boolean);
  if (!achievements.length) return null;
  const clientId = CLIENT_ID_RE.test(String(g.clientId || '')) ? String(g.clientId) : '';
  return { productId: String(g.productId), clientId, name: text(g.name).slice(0, 256), mode: text(g.mode).slice(0, 64), achievements };
}

// The cached library, shape-checked again since it is read back from disk; null when absent or damaged.
let memo = { file: '', mtimeMs: -1, library: null };
function readLibrary(root) {
  const file = libraryFile(root);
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
    if (raw && raw.version === CACHE_VERSION && Array.isArray(raw.games) && USER_ID_RE.test(String(raw.userId))) {
      library = { ...raw, games: raw.games.slice(0, MAX_GAMES).map(cleanGame).filter(Boolean) };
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

/*
  Discovery: one record per game of the cached library, under its bare product id like GOG Galaxy's
  own records, so a game both sources know is one tile (achievements.js keeps Galaxy's record as the
  merge target). A game Heroic installed carries its folder. Asks the main process to renew the cache
  in the background; the scan itself reads the file as it is.
*/
function scan({ root = userDataPath, installed = null } = {}) {
  ipcInvoke('gog:account-refresh', { keepExpired: cacheFreshness.keepsExpired() });
  const library = readLibrary(root);
  if (!library) return [];
  const installs = installed || require('../util/heroicGog.js').installedGames();
  return library.games.map((game) => {
    const install = installs.get(game.productId);
    const gameDir = install && fs.existsSync(install.installPath) ? install.installPath : null;
    const exe = gameDir && install.executable && fs.existsSync(install.executable) ? install.executable : null;
    return {
      appid: game.productId,
      name: game.name,
      source: SOURCE_LABEL,
      data: { type: 'gogAccount', productId: game.productId, title: game.name, path: libraryDir(root), gameDir, exe },
    };
  });
}

const productIdOf = (record) => String((record && record.data && record.data.productId) || (record && record.appid) || '');

// The achievement list, as gogOfficial builds Galaxy's: "all visible" games show every description.
async function getGameData(record, { root = userDataPath, images = null } = {}) {
  const productId = productIdOf(record);
  const game = gameOf(readLibrary(root), productId);
  if (!game) throw `No GOG account achievements cached for ${productId}`;
  const allVisible = game.mode === 'all_visible';
  const list = game.achievements.map((a) => ({
    name: a.key,
    hidden: allVisible || a.visible ? 0 : 1,
    displayName: a.name || a.key,
    description: a.description,
    icon: a.icon || a.iconLocked,
    icongray: a.iconLocked || a.icon,
  }));
  const rarity = game.achievements.filter((a) => a.rarity != null).map((a) => ({ name: a.key, percent: a.rarity }));
  if (rarity.length) require('../util/rarity.js').writeRarityCache(productId, rarity, 'gog');
  const img = images ? await images(productId) : {};
  return {
    name: game.name || (record.data && record.data.title) || `GOG ${productId}`,
    appid: record.appid,
    img: { header: img.header || null, background: img.background || null, portrait: img.portrait || null, icon: img.icon || null },
    achievement: { total: list.length, list },
  };
}

// The account's unlocks for one product, shaped like gogOfficial's: { key: { earned, earned_time } }.
function getAchievements(record, root = userDataPath) {
  const out = {};
  const game = gameOf(readLibrary(root), productIdOf(record));
  for (const a of game ? game.achievements : []) if (a.unlockedAt > 0) out[a.key] = { earned: true, earned_time: a.unlockedAt };
  return out;
}

module.exports = {
  SOURCE_LABEL,
  clearLibrary,
  decodeManifest,
  fetchAchievements,
  gameOf,
  getAchievements,
  getGameData,
  gogDateSeconds,
  importLibrary,
  libraryDigest,
  libraryDir,
  libraryFile,
  listOwned,
  localeFor,
  parseAchievementsPage,
  parseGalaxyLibrary,
  parseManifestClient,
  readLibrary,
  scan,
  setUserDataPath,
  writeLibrary,
};
