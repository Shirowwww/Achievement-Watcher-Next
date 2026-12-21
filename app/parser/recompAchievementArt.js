'use strict';

/*
  The pictures of RecompLauncher's own achievements (recompAchievements.js), kept in the app's icon
  cache, in this order per achievement: the picture its list's maker uploaded (`icon` holding
  /media/ach/<game>/<file>, docs/SPEC.md of elripalda/RecompAchievements), the original console's
  trophy from Exophase matched by title, then the game's own icon from the launcher's website.
  The launcher's built-in icon names (`trophy:blue`) are drawn by the launcher only: they fall through.

  Reading (picturesFor) is synchronous, offline and cheap, so the Watchdog and every scan use it.
  The network work (refresh) runs in the background of a scan, once per game, cached to disk:
  icon_cache/recomplauncher/<game>/art.json and one file per picture, named by a hash.
*/

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FORMAT = 1;
const TYPE = 'recomplauncher';
const ART_FILE = 'art.json';
const SITE = 'https://recompstore.com';
const API = `${SITE}/api/ach.php`;
// The two names the launcher's website answers under, both serving /media/.
const SITE_HOSTS = new Set(['recompstore.com', 'recomplauncher.com']);
const EXOPHASE_HOST = /^(?:[a-z0-9-]+\.)?exophase\.com$/;
const UPLOADED = /^\/media\/ach\/[A-Za-z0-9._-]{1,120}\/[A-Za-z0-9._-]{1,120}$/;
const SITE_MEDIA = /^\/media\/[A-Za-z0-9._/-]{1,200}$/;
const MAX_ANSWER_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_ART_BYTES = 1024 * 1024;
const FETCH_TIMEOUT_MS = 15000;
const DOWNLOADS_AT_ONCE = 6;
// The website's answer is asked again weekly (a maker can upload pictures), Exophase monthly.
const SITE_REFRESH_MS = 7 * 24 * 60 * 60 * 1000;
const EXOPHASE_REFRESH_MS = 30 * 24 * 60 * 60 * 1000;
// After a failure (offline, a block) a game waits this long before either is asked again.
const RETRY_AFTER_MS = 60 * 60 * 1000;
const LOOKUP_BUDGET_MS = 3 * 60 * 1000;
const MAX_QUERIES = 3;
const MAX_PAGES = 10;
const MIN_MATCHES = 2;
const MIN_SHARE = 0.4;
// A collection names its games in a short prefix ("U2: First Treasure").
const PREFIXED = /^([^:]{1,12}):\s+(\S.*)$/;
const MIN_PREFIX_MEMBERS = 3;
const PREFIXED_SHARE = 0.8;

// The Exophase platforms worth trying for a list's console, its own first: a remaster often keeps the trophies.
const EXOPHASE_PLATFORMS = {
  ps3: ['ps3', 'ps4'],
  ps4: ['ps4', 'ps3', 'ps5'],
  ps5: ['ps5', 'ps4'],
  x360: ['xbox-360'],
};

let debug = { log() {}, warn() {} };
const setLogger = (logger) => {
  if (logger) debug = logger;
};

// Resolved on first use and overridable: the Watchdog locates userData its own way.
let dataRootDir = '';
function dataRoot() {
  if (!dataRootDir) {
    const { userDataDir } = require(path.join(__dirname, '..', 'util', 'userDataPath.js'));
    dataRootDir = userDataDir();
  }
  return dataRootDir;
}
const setDataRoot = (dir) => {
  dataRootDir = dir ? path.resolve(String(dir)) : '';
};

const safeId = (game) => String(game || '').replace(/[^A-Za-z0-9._-]/g, '');
const cacheDir = (game) => path.join(dataRoot(), 'icon_cache', TYPE, safeId(game));
const artFile = (game) => (safeId(game) ? path.join(cacheDir(game), ART_FILE) : '');
const fileUrl = (file) => 'file:///' + file.replace(/\\/g, '/');
const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);
const hashOf = (value) => crypto.createHash('sha1').update(String(value)).digest('hex').slice(0, 16);

function isPlainFile(file) {
  try {
    const stat = fs.lstatSync(file);
    return stat.isFile() && !stat.isSymbolicLink();
  } catch {
    return false;
  }
}

function readJsonFile(file) {
  try {
    if (!file || fs.statSync(file).size > MAX_ART_BYTES) return null;
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return isObject(parsed) && parsed.format === FORMAT ? parsed : null;
  } catch {
    return null;
  }
}

const readArt = (game) => readJsonFile(artFile(game));

function writeFile(file, data) {
  const temporary = `${file}.${process.pid}.tmp`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(temporary, data);
  try {
    fs.renameSync(temporary, file);
  } catch (err) {
    fs.rmSync(temporary, { force: true });
    throw err;
  }
}

// A cached picture's file, only a bare name inside the game's own cache folder.
function cachedPicture(game, name) {
  if (typeof name !== 'string' || !/^[a-z]+-[0-9a-f]{16}\.(?:png|jpg|gif|webp|svg)$/.test(name)) return '';
  const file = path.join(cacheDir(game), name);
  return isPlainFile(file) ? fileUrl(file) : '';
}

/*
  { gameIcon, byId } as file:/// urls of what the cache holds for a game: the game's icon ('' when
  none) and achievement id -> picture. Never touches the network.
*/
function picturesFor(game) {
  const art = readArt(game);
  const byId = new Map();
  if (!art) return { gameIcon: '', byId };
  for (const [id, name] of Object.entries(isObject(art.pictures) ? art.pictures : {})) {
    const url = cachedPicture(game, name);
    if (url) byId.set(String(id), url);
  }
  return { gameIcon: cachedPicture(game, art.gameIcon), byId };
}

// ---------- untrusted input: urls and bytes ----------

// An https url on one of `hosts` with a path `pathRule` accepts, else ''.
function trustedUrl(value, base, hostRule, pathRule) {
  try {
    const url = new URL(String(value || ''), base);
    if (url.protocol !== 'https:' || url.port || url.username || url.password || !hostRule(url.hostname)) return '';
    return pathRule.test(url.pathname) ? url.toString() : '';
  } catch {
    return '';
  }
}

const siteMediaUrl = (value) => trustedUrl(value, SITE, (host) => SITE_HOSTS.has(host), SITE_MEDIA);
// Only a picture a maker uploaded: a built-in icon name is no path and so falls through.
const uploadedUrl = (value) => trustedUrl(value, SITE, (host) => SITE_HOSTS.has(host), UPLOADED);
// The page lists 64px pictures; the 150px size of the same award stays sharp on a game page, as the ports use.
const exophaseIconUrl = (value) =>
  trustedUrl(value, undefined, (host) => EXOPHASE_HOST.test(host), /^\/[A-Za-z0-9._/-]{1,200}$/).replace(/\/awards\/s\//, '/awards/m/');

const startsWith = (bytes, signature) => bytes.length >= signature.length && bytes.subarray(0, signature.length).equals(Buffer.from(signature));
const UNSAFE_SVG = /<script|<foreignobject|\son[a-z]+\s*=|javascript:|<!entity/i;

// Walked by hand: a pattern repeating "any comment" backtracks without end on a crafted file.
function opensWithSvg(text) {
  let rest = text.replace(/^<\?xml[^>]*>/i, '').trimStart();
  while (rest.startsWith('<!--')) {
    const end = rest.indexOf('-->', 4);
    if (end < 0) return false;
    rest = rest.slice(end + 3).trimStart();
  }
  return /^<svg[\s>]/i.test(rest);
}

// The extension a picture's own bytes prove, '' for anything else (an SVG with scripts included).
function imageKind(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 16 || bytes.length > MAX_IMAGE_BYTES) return '';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpg';
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return 'gif';
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && bytes.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  const text = bytes.toString('utf8').replace(/^﻿/, '').trimStart();
  if (opensWithSvg(text) && !UNSAFE_SVG.test(text)) return 'svg';
  return '';
}

// Node's own https (the renderer's fetch is held to the page's CSP): no redirect, a size cap, a timeout.
function httpsGet(url, { maxBytes = MAX_ANSWER_BYTES } = {}) {
  return new Promise((resolve, reject) => {
    const request = require('https').get(url, { headers: { 'User-Agent': 'AchievementWatcherNext', Accept: '*/*' }, timeout: FETCH_TIMEOUT_MS }, (res) => {
      const chunks = [];
      let size = 0;
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > maxBytes) request.destroy(new Error(`${url} answered more than ${maxBytes} bytes`));
        else chunks.push(chunk);
      });
      res.on('end', () => resolve({ status: res.statusCode || 0, bytes: Buffer.concat(chunks) }));
      res.on('error', reject);
    });
    request.on('timeout', () => request.destroy(new Error(`${url} timed out`)));
    request.on('error', reject);
  });
}

// What refresh reaches the network with; tests and the scratch checks swap it.
const network = { fetchBytes: httpsGet, exophase: () => require(path.join(__dirname, 'exophase.js')) };
const setNetwork = (overrides) => Object.assign(network, overrides || {});

async function fetchOk(url, maxBytes) {
  const { status, bytes } = await network.fetchBytes(url, { maxBytes });
  if (status < 200 || status >= 300) throw Object.assign(new Error(`HTTP ${status} for ${url}`), { status });
  return bytes;
}

// ---------- the website: the game's names, console and pictures ----------

function siteGameOf(answer) {
  if (!isObject(answer) || !isObject(answer.game)) return null;
  const game = answer.game;
  const text = (value) => (typeof value === 'string' ? value.trim().slice(0, 200) : '');
  const icons = {};
  for (const row of Array.isArray(answer.achievements) ? answer.achievements.slice(0, 2000) : []) {
    const url = isObject(row) ? uploadedUrl(row.icon) : '';
    if (url && Number.isInteger(Number(row.id))) icons[String(Number(row.id))] = url;
  }
  return { title: text(game.game) || text(game.label), label: text(game.label), name: text(game.name), console: text(game.console).toLowerCase(), icon: siteMediaUrl(game.icon), icons };
}

// The launcher's own copy of the a=game answer (ach.rs ach_game_web), for when the website is out of reach.
function launcherCopy(dataDir, game) {
  try {
    const file = path.join(String(dataDir || ''), 'achievements', `game-${safeId(game)}.json`);
    if (!dataDir || fs.statSync(file).size > MAX_ANSWER_BYTES) return null;
    return siteGameOf(JSON.parse(fs.readFileSync(file, 'utf8')));
  } catch {
    return null;
  }
}

async function askSite(game) {
  const bytes = await fetchOk(`${API}?a=game&game=${encodeURIComponent(safeId(game))}`, MAX_ANSWER_BYTES);
  const found = siteGameOf(JSON.parse(bytes.toString('utf8')));
  if (!found) throw new Error(`ach.php has no game '${game}'`);
  return found;
}

// ---------- Exophase: the original console's trophies, matched by title ----------

const matchKey = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/*
  The achievements in groups, one per game of a collection when most titles carry a shared short
  prefix ("U1: ", "U2: "), else one group. Each entry has the keys its title can match by.
*/
function titleGroups(entries) {
  const prefixOf = (title) => {
    const found = PREFIXED.exec(String(title || ''));
    return found ? { prefix: found[1].trim(), rest: found[2] } : null;
  };
  const counts = new Map();
  for (const entry of entries) {
    const split = prefixOf(entry.title);
    if (split) counts.set(split.prefix, (counts.get(split.prefix) || 0) + 1);
  }
  const shared = new Set([...counts].filter(([, count]) => count >= MIN_PREFIX_MEMBERS).map(([prefix]) => prefix));
  const covered = entries.filter((entry) => {
    const split = prefixOf(entry.title);
    return split && shared.has(split.prefix);
  }).length;
  const byPrefix = shared.size >= 2 && covered >= entries.length * PREFIXED_SHARE;
  const groups = new Map();
  for (const entry of entries) {
    const split = prefixOf(entry.title);
    const prefix = byPrefix && split && shared.has(split.prefix) ? split.prefix : '';
    const keys = [...new Set([matchKey(entry.title), split ? matchKey(split.rest) : ''].filter(Boolean))];
    if (!groups.has(prefix)) groups.set(prefix, []);
    groups.get(prefix).push({ id: String(entry.id), keys });
  }
  return [...groups.values()];
}

// title key -> icon url of one Exophase page.
function pageIndex(items) {
  const index = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const key = matchKey(item && item.titles && item.titles.english);
    const url = exophaseIconUrl(item && item.icon_url);
    if (key && url && !index.has(key)) index.set(key, url);
  }
  return index;
}

const matchesIn = (group, index) => group.filter((entry) => entry.keys.some((key) => index.has(key)));
const pageFits = (group, count) => count >= Math.min(MIN_MATCHES, group.length) && count >= group.length * MIN_SHARE;

/*
  achievement id -> Exophase icon url. Each group takes the page most of its titles are on, then
  the other pages that fit it for titles that page lacks: a title alone never names a page.
*/
function matchTrophies(entries, pages) {
  const found = new Map();
  for (const group of titleGroups(entries)) {
    const fitting = pages
      .map((index) => ({ index, count: matchesIn(group, index).length }))
      .filter(({ count }) => pageFits(group, count))
      .sort((a, b) => b.count - a.count);
    for (const entry of group) {
      for (const { index } of fitting) {
        const key = entry.keys.find((candidate) => index.has(candidate));
        if (key) {
          found.set(entry.id, index.get(key));
          break;
        }
      }
    }
  }
  return found;
}

const allMatched = (entries, pages) => matchTrophies(entries, pages).size === entries.length;

// The names to search the catalogue by: the game's, then the part before a subtitle ("Uncharted").
function searchNames(site, fallbackName) {
  const names = [site && site.title, site && site.label, fallbackName].map((name) => String(name || '').trim()).filter(Boolean);
  const heads = names.map((name) => name.split(/\s*:\s+|\s+-\s+/)[0].trim()).filter((head) => head.length >= 3);
  return [...new Set([...names, ...heads])].slice(0, MAX_QUERIES + 1);
}

// Catalogue pages whose title shares a searched name's first word, the list's own console first.
async function candidatePages(exophase, names, platforms) {
  const pages = [];
  for (const name of names) {
    const head = matchKey(name).split(' ')[0];
    const found = await exophase.searchExophaseCatalogGames(name, platforms);
    for (const page of found) {
      if (pages.some((known) => known.baseUrl === page.baseUrl)) continue;
      if (head && matchKey(page.title).split(' ').includes(head)) pages.push(page);
    }
  }
  return pages.sort((a, b) => platforms.indexOf(a.platform) - platforms.indexOf(b.platform)).slice(0, MAX_PAGES);
}

// achievement id -> trophy icon url, from the fewest pages that cover the list; throws when Exophase cannot be asked.
async function lookUpTrophies(entries, site, fallbackName, consoleCode) {
  const platforms = EXOPHASE_PLATFORMS[consoleCode];
  if (!platforms || entries.length === 0) return new Map();
  const exophase = network.exophase();
  const deadline = Date.now() + LOOKUP_BUDGET_MS;
  const candidates = await candidatePages(exophase, searchNames(site, fallbackName), platforms);
  const pages = [];
  for (const candidate of candidates) {
    if (Date.now() >= deadline || allMatched(entries, pages)) break;
    try {
      const result = await exophase.fetchExophaseAchievementsMultiLang({ baseUrl: candidate.baseUrl, platform: candidate.platform, langKeys: ['english'], deadline });
      pages.push(pageIndex(result && result.items));
    } catch (err) {
      if (err && err.code === 'exophase-paused') throw err;
      debug.log(`[recomplauncher] ${candidate.baseUrl} not read: ${err.message || err}`);
    }
  }
  return matchTrophies(entries, pages);
}

// ---------- refresh ----------

const CHECKS_FILE = 'checks.json';
const checksFile = (game) => path.join(cacheDir(game), CHECKS_FILE);
const signatureOf = (entries) => hashOf(entries.map((entry) => `${entry.id}\u0001${entry.title}\u0001${entry.icon || ''}`).join('\u0002'));
// A failure waits its delay whatever changed since; a success holds until the list changes or it ages.
function due(step, now, refreshMs, signature) {
  if (!isObject(step)) return true;
  if (step.failedAt) return now - step.failedAt >= RETRY_AFTER_MS;
  return step.signature !== signature || now - (step.checkedAt || 0) >= refreshMs;
}

// The picture at `url` in the game's cache, under `kind`: its file name, '' when it could not be had.
async function keepPicture(game, kind, url, known) {
  const name = known.get(url);
  if (name && isPlainFile(path.join(cacheDir(game), name))) return name;
  try {
    const bytes = await fetchOk(url, MAX_IMAGE_BYTES);
    const extension = imageKind(bytes);
    if (!extension) throw new Error('not a picture');
    const file = `${kind}-${hashOf(url)}.${extension}`;
    writeFile(path.join(cacheDir(game), file), bytes);
    return file;
  } catch (err) {
    debug.log(`[recomplauncher] ${url} not kept: ${err.message || err}`);
    return '';
  }
}

async function keepAll(game, jobs, known) {
  const names = new Map();
  for (let index = 0; index < jobs.length; index += DOWNLOADS_AT_ONCE) {
    const batch = jobs.slice(index, index + DOWNLOADS_AT_ONCE);
    const kept = await Promise.all(batch.map(({ kind, url }) => keepPicture(game, kind, url, known)));
    batch.forEach(({ url }, position) => kept[position] && names.set(url, kept[position]));
  }
  return names;
}

async function siteStep(info, previous, now) {
  try {
    return { ...(await askSite(info.game)), checkedAt: now };
  } catch (err) {
    // A game the website does not list (a developer's own list) is an answer, asked again weekly.
    if (err && err.status === 404) return { checkedAt: now };
    debug.log(`[recomplauncher] ${info.game}: the website could not be asked (${err.message || err})`);
    const copy = launcherCopy(info.dataDir, info.game) || (isObject(previous) && previous.title ? previous : null);
    return { ...copy, checkedAt: (isObject(previous) && previous.checkedAt) || 0, failedAt: now };
  }
}

async function exophaseStep(info, entries, previous, site, signature, now) {
  const consoleCode = String(info.consoleCode || site.console || '').toLowerCase();
  // An achievement with its own uploaded picture needs no trophy.
  const bare = entries.filter((entry) => !uploadedUrl(entry.icon) && !uploadedUrl(isObject(site.icons) ? site.icons[entry.id] : ''));
  if (!EXOPHASE_PLATFORMS[consoleCode] || bare.length === 0) return { signature, checkedAt: now, urls: {} };
  try {
    return { signature, checkedAt: now, urls: Object.fromEntries(await lookUpTrophies(bare, site, info.name, consoleCode)) };
  } catch (err) {
    debug.log(`[recomplauncher] ${info.game}: Exophase could not be asked (${err.message || err})`);
    // The trophies found before stay, for the achievements the list still has.
    return { ...(previous || { urls: {} }), failedAt: now };
  }
}

// The picture each achievement takes, the uploaded one before the trophy: id -> { kind, url }.
function wantedPictures(entries, site, exophase) {
  const wanted = new Map();
  for (const entry of entries) {
    const uploaded = uploadedUrl(entry.icon) || uploadedUrl(isObject(site.icons) ? site.icons[entry.id] : '');
    const trophy = exophaseIconUrl(isObject(exophase.urls) ? exophase.urls[entry.id] : '');
    if (uploaded || trophy) wanted.set(String(entry.id), uploaded ? { kind: 'ach', url: uploaded } : { kind: 'exo', url: trophy });
  }
  return wanted;
}

/*
  Downloads what is not kept yet and rewrites art.json only when what it names changed:
  { changed, missing } with `missing` the pictures that could not be had this time.
*/
async function keepPictures(game, entries, site, exophase) {
  const art = readArt(game) || {};
  const wanted = wantedPictures(entries, site, exophase);
  const gameIconUrl = siteMediaUrl(site.icon);
  const jobs = new Map([...wanted.values()].map((job) => [job.url, job]));
  if (gameIconUrl) jobs.set(gameIconUrl, { kind: 'game', url: gameIconUrl });
  const names = await keepAll(game, [...jobs.values()], new Map(Object.entries(isObject(art.urls) ? art.urls : {})));
  const pictures = {};
  for (const [id, { url }] of wanted) if (names.has(url)) pictures[id] = names.get(url);
  const next = { format: FORMAT, game, gameIcon: (gameIconUrl && names.get(gameIconUrl)) || '', pictures, urls: Object.fromEntries(names) };
  const missing = jobs.size - names.size;
  const nothingYet = !art.format && !next.gameIcon && Object.keys(pictures).length === 0;
  if (nothingYet || JSON.stringify(next) === JSON.stringify(art)) return { changed: false, missing };
  writeFile(artFile(game), JSON.stringify(next));
  return { changed: true, missing };
}

/*
  Brings one game's cache up to date when a check is due: the website's answer weekly, Exophase
  monthly or when the list changes. Answers whether art.json changed; checks.json keeps the dates,
  so a failed check offline does not rewrite the file the library's reuse test watches.
*/
async function refreshGame(info, entries, now) {
  const checks = readJsonFile(checksFile(info.game)) || {};
  const signature = signatureOf(entries);
  const previous = isObject(checks.exophase) ? checks.exophase : null;
  const siteDue = due(checks.site, now, SITE_REFRESH_MS);
  const exophaseDue = due(previous, now, EXOPHASE_REFRESH_MS, signature);
  // Pictures a check named but could not download are asked again after the same delay as a failure.
  const downloadsDue = Boolean(checks.missingAt) && now - checks.missingAt >= RETRY_AFTER_MS;
  if (!siteDue && !exophaseDue && !downloadsDue) return false;
  const site = siteDue ? await siteStep(info, checks.site, now) : checks.site;
  const exophase = exophaseDue ? await exophaseStep(info, entries, previous, site, signature, now) : previous;
  const { changed, missing } = await keepPictures(info.game, entries, site, exophase);
  writeFile(checksFile(info.game), JSON.stringify({ format: FORMAT, site, exophase, ...(missing > 0 ? { missingAt: now } : {}) }));
  return changed;
}

const inFlight = new Map();

/*
  Starts the background refresh of one game's pictures, once at a time per game; `entries` are
  { id, title, icon } as the list gives them. Never throws: offline leaves the cache as it was.
*/
function refresh(info, entries, { now = Date.now() } = {}) {
  const game = safeId(info && info.game);
  if (!game || game !== (info && info.game) || !Array.isArray(entries)) return Promise.resolve(false);
  if (inFlight.has(game)) return inFlight.get(game);
  const job = refreshGame({ ...info, game }, entries, now)
    .catch((err) => {
      debug.warn(`[recomplauncher] pictures of ${game} not refreshed: ${err.message || err}`);
      return false;
    })
    .finally(() => inFlight.delete(game));
  inFlight.set(game, job);
  return job;
}

const pending = () => inFlight.size > 0;

module.exports = {
  picturesFor,
  refresh,
  pending,
  artFile,
  setDataRoot,
  setLogger,
  setNetwork,
  _internal: { titleGroups, matchTrophies, pageIndex, imageKind, uploadedUrl, siteMediaUrl, exophaseIconUrl, searchNames, siteGameOf },
};
