'use strict';

/*
  The steps gallery seen from the app: the sets shared for one game, the text of one of them, and
  sending the game's own. Runs in the main process, only on Browse or Publish; nothing here polls.
  The gallery service answers first; when it cannot be reached, the listing published with the site
  stands in, so a stopped service only costs the newest sets.
*/

const semver = require('semver');
const links = require('./links.js');
const { APPID_RE, GALLERY_LIMITS, readStepsPackage, setsForGame } = require('./stepsPackage.js');
const { submitPackage, textOf, SUBMIT_LIMITS } = require('./gallerySubmit.js');

const SERVICE = links.community.galleryService;
const SITE_DIR = `${links.SITE}/gallery/steps/`;
const EXTENSION = '.steps.json';
const TIMEOUT_MS = 8000;
// The first stable release whose website carries the steps gallery page; GitHub Pages builds from main only.
const PAGE_SINCE = '3.13.2';
const MAX_LISTING_BYTES = 4 * 1024 * 1024;
const MAX_SETS = 100;
const MAX_NAMES = 4;
const NAME_LENGTH = 200;
// The gallery's own slug rule (tools/gallery/build.js NAME_RE): a slug is the only part of an address taken from an answer.
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,46}[a-z0-9]$/;
const SOURCES = new Set(['service', 'site']);
const TEXT_LIMITS = { name: 80, summary: 200, by: 60, gameName: GALLERY_LIMITS.gameName };

const countOf = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : 0);

// The game a request is about, from untrusted renderer input: an id the gallery accepts and a few titles.
function gameQuery(request) {
  const source = request && typeof request === 'object' ? request : {};
  const appid = typeof source.appid === 'string' && APPID_RE.test(source.appid) ? source.appid : '';
  const names = [...new Set((Array.isArray(source.names) ? source.names : []).map((name) => textOf(name, NAME_LENGTH)).filter(Boolean))].slice(0, MAX_NAMES);
  return { appid, names };
}

async function readBody(url, maxBytes, { fetchImpl, timeoutMs }) {
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs), redirect: 'error', headers: { accept: 'application/json' } });
  if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
  if (Number(response.headers.get('content-length')) > maxBytes) throw new Error('answer too large');
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > maxBytes) throw new Error('answer too large');
  return buffer;
}

// Only what the dialog shows, rebuilt from scratch: a listing is data from somewhere else.
function entryOf(raw, source) {
  if (!raw || typeof raw !== 'object' || typeof raw.slug !== 'string' || !SLUG_RE.test(raw.slug)) return null;
  const game = raw.game && typeof raw.game === 'object' ? raw.game : {};
  const name = textOf(raw.name, TEXT_LIMITS.name) || textOf(game.name, TEXT_LIMITS.name);
  if (!name) return null;
  return {
    slug: raw.slug,
    source,
    name,
    summary: textOf(raw.summary, TEXT_LIMITS.summary),
    by: textOf(raw.by, TEXT_LIMITS.by),
    game: { name: textOf(game.name, TEXT_LIMITS.gameName), appid: typeof game.appid === 'string' && APPID_RE.test(game.appid) ? game.appid : '' },
    achievements: countOf(raw.achievements),
    steps: countOf(raw.steps),
    downloads: countOf(raw.downloads),
    match: raw.match === 'appid' ? 'appid' : 'name',
  };
}

function setsFrom(buffer, query, source) {
  const listing = JSON.parse(buffer.toString('utf8'));
  if (!listing || !Array.isArray(listing.sets)) throw new Error('not a listing');
  // Filtered here too, so both sources answer the same question the same way.
  return setsForGame(listing.sets, query)
    .map((entry) => entryOf(entry, source))
    .filter(Boolean)
    .slice(0, MAX_SETS);
}

/**
 * The shared sets of one game, those under its own id first.
 * @param {{ appid?: string, names?: string[] }} request
 * @returns {Promise<{ ok: true, source: string, sets: object[] } | { ok: false, error: string }>}
 */
async function listSets(request, { fetchImpl = globalThis.fetch, timeoutMs = TIMEOUT_MS } = {}) {
  const query = gameQuery(request);
  if (!query.appid && query.names.length === 0) return { ok: false, error: 'no-game' };
  const options = { fetchImpl, timeoutMs };

  const url = new URL('/api/steps', SERVICE);
  if (query.appid) url.searchParams.set('appid', query.appid);
  for (const name of query.names) url.searchParams.append('name', name);
  try {
    return { ok: true, source: 'service', sets: setsFrom(await readBody(url.href, MAX_LISTING_BYTES, options), query, 'service') };
  } catch {
    // The service is down or unreachable: the copy on the site is older, never wrong.
  }
  try {
    return { ok: true, source: 'site', sets: setsFrom(await readBody(`${SITE_DIR}index.json`, MAX_LISTING_BYTES, options), query, 'site') };
  } catch {
    return { ok: false, error: 'offline' };
  }
}

/**
 * One set's text, read by the same reader as an import from a file, ready for parseImportText.
 * @param {{ slug: string, source: string }} request
 * @returns {Promise<{ ok: true, text: string } | { ok: false, error: string }>}
 */
async function fetchSet(request, { fetchImpl = globalThis.fetch, timeoutMs = TIMEOUT_MS } = {}) {
  const slug = request && typeof request.slug === 'string' ? request.slug : '';
  const source = request && SOURCES.has(request.source) ? request.source : '';
  if (!SLUG_RE.test(slug) || !source) return { ok: false, error: 'refused' };
  const url = source === 'site' ? `${SITE_DIR}community/${slug}${EXTENSION}` : `${SERVICE}/api/steps/${slug}${EXTENSION}`;
  let buffer;
  try {
    buffer = await readBody(url, GALLERY_LIMITS.bytes, { fetchImpl, timeoutMs });
  } catch (err) {
    return { ok: false, error: err.status === 404 || err.status === 410 ? 'removed' : 'offline' };
  }
  const read = readStepsPackage(buffer);
  return read.ok ? { ok: true, text: read.text } : { ok: false, error: 'refused' };
}

/**
 * Sends the game's steps to the gallery's moderation queue. The body is the set written out again by
 * the gallery's own reader; gallerySubmit.js fixes the address and clips the typed fields.
 * @param {{ text: string, name?: string, description?: string, by?: string }} request
 * @returns {Promise<{ ok: true, status: 'sent' | 'pending' | 'published' | 'rejected' } | { ok: false, error: 'busy' | 'refused' | 'offline', message?: string }>}
 */
async function submitSet(request, options = {}) {
  const source = request && typeof request === 'object' ? request : {};
  const read = readStepsPackage(typeof source.text === 'string' ? source.text : null);
  if (!read.ok) return { ok: false, error: 'refused', message: read.error };
  return submitPackage({ route: '/api/steps', body: read.text, contentType: 'application/json', fields: source }, options);
}

/**
 * Whether the website this build links to already has the steps gallery page.
 * @param {string} version the running version
 * @returns {boolean}
 */
function pageOnline(version) {
  const valid = semver.valid(String(version || '').trim());
  return Boolean(valid) && semver.gte(valid, PAGE_SINCE);
}

module.exports = { listSets, fetchSet, submitSet, pageOnline, gameQuery, SUBMIT_LIMITS, SLUG_RE };
