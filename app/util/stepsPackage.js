'use strict';

/*
  The achievement steps file: what the game's Steps menu exports and imports, and what the steps
  gallery accepts. The gallery service is a copy of this file (aw-gallery-server, synced down), so
  it requires nothing outside Node: a set the service publishes is one the app imports.

    { format, version, game: { name, appid, cover?, hero?, achievementCount? },
      achievements: [{ name, displayName, description?, icon?, rarity?, steps: [] }] }

  Version 2 adds the pictures, descriptions and rarity a gallery page shows, and lists the game's
  achievements without steps too (steps: []). Version 1 files are still read, without any of it.
*/

const FILE_FORMAT = 'aw-next-achievement-steps';
const FILE_VERSION = 2;
const READ_VERSIONS = new Set([1, 2]);
const MAX_TEXT_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 300;
const MAX_STEPS = 500;
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_ACHIEVEMENT_COUNT = 10000;
const MAX_URL_LENGTH = 400;
const CONTROL_CHARS = /[\u0000-\u0008\u000b-\u001f\u007f]/g;

// What a set served to everybody may hold: well under a file somebody chose to open.
const GALLERY_LIMITS = Object.freeze({
  bytes: 512 * 1024,
  achievements: 3000,
  steps: 10000,
  gameName: 120,
  achievementName: 200,
});
// A Steam appid, or a namespaced native id (uplay-123, gog-1207658924, an Epic hex id).
const APPID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/;

/*
  The only hosts a picture in a steps file may come from: the stores' own image servers the app
  already reads covers and icons from. A visitor's browser and Discord load these addresses as they
  are, so anything else (another host, http, a port, a user name) is dropped, never shown.
*/
const IMAGE_HOSTS = Object.freeze(
  new Set([
    'cdn.cloudflare.steamstatic.com',
    'shared.cloudflare.steamstatic.com',
    'cdn.akamai.steamstatic.com',
    'shared.akamai.steamstatic.com',
    'cdn.fastly.steamstatic.com',
    'shared.fastly.steamstatic.com',
    'store.akamai.steamstatic.com',
    'steamcdn-a.akamaihd.net',
    'media.steampowered.com',
    'images.gog-statics.com',
    'images.gog.com',
    'store-content.ak.epicgames.com',
    'cdn1.epicgames.com',
    'cdn2.steamgriddb.com',
    'media.retroachievements.org',
  ])
);
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const refused = (message, code) => Object.assign(new Error(message), { code });

// One line of plain text: no control characters, line breaks folded, bounded.
function clip(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t]+/g, ' ').replace(CONTROL_CHARS, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

// One argument only, so it can be handed to map().
const cleanText = (value) => clip(value, MAX_TEXT_LENGTH);

// A picture address from the file: https on a known image host, nothing else, or ''.
function imageUrl(value) {
  if (typeof value !== 'string' || !value || value.length > MAX_URL_LENGTH) return '';
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    return '';
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !IMAGE_HOSTS.has(url.hostname)) return '';
  url.hash = '';
  return url.href.length <= MAX_URL_LENGTH ? url.href : '';
}

// A share of players in percent, one decimal, or null.
function rarityOf(value) {
  const number = typeof value === 'string' && value.trim() ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isFinite(number) || number < 0 || number > 100) return null;
  return Math.round(number * 10) / 10;
}

function countOf(value) {
  return Number.isSafeInteger(value) && value > 0 && value <= MAX_ACHIEVEMENT_COUNT ? value : 0;
}

function cleanGame(game) {
  if (!isObject(game)) return null;
  const name = clip(game.name, GALLERY_LIMITS.gameName);
  const appid = typeof game.appid === 'string' || typeof game.appid === 'number' ? String(game.appid).trim() : '';
  const cleaned = { name, appid: APPID_RE.test(appid) ? appid : '' };
  const cover = imageUrl(game.cover);
  const hero = imageUrl(game.hero);
  const achievementCount = countOf(game.achievementCount);
  if (cover) cleaned.cover = cover;
  if (hero) cleaned.hero = hero;
  if (achievementCount) cleaned.achievementCount = achievementCount;
  return cleaned;
}

// One achievement as read from a file; the optional fields appear only when they hold something.
function cleanEntry(entry) {
  const cleaned = {
    name: typeof entry.name === 'string' ? entry.name : '',
    displayName: cleanText(entry.displayName),
    steps: (Array.isArray(entry.steps) ? entry.steps : []).map(cleanText).filter(Boolean),
  };
  const description = clip(entry.description, MAX_DESCRIPTION_LENGTH);
  const icon = imageUrl(entry.icon);
  const rarity = rarityOf(entry.rarity);
  if (description) cleaned.description = description;
  if (icon) cleaned.icon = icon;
  if (rarity !== null) cleaned.rarity = rarity;
  return cleaned;
}

// A steps file read from disk: checked before anything in it is trusted.
function parseImportText(text) {
  if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > MAX_FILE_BYTES) throw refused('not a steps file', 'NOT_STEPS_FILE');
  let payload;
  try {
    payload = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw refused('not a steps file', 'NOT_STEPS_FILE');
  }
  if (!isObject(payload) || payload.format !== FILE_FORMAT || !READ_VERSIONS.has(payload.version) || !Array.isArray(payload.achievements))
    throw refused('not a steps file', 'NOT_STEPS_FILE');
  const achievements = payload.achievements.filter(isObject).map(cleanEntry);
  return { format: FILE_FORMAT, version: FILE_VERSION, game: cleanGame(payload.game), achievements };
}

function decoded(input) {
  if (typeof input === 'string') return input;
  if (!Buffer.isBuffer(input)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(input);
  } catch {
    return null;
  }
}

function galleryEntry(entry) {
  const name = String(entry.name).replace(CONTROL_CHARS, '').trim().slice(0, GALLERY_LIMITS.achievementName);
  const seen = new Set();
  const steps = [];
  for (const text of entry.steps) {
    const key = text.toLowerCase();
    if (seen.has(key) || steps.length >= MAX_STEPS) continue;
    seen.add(key);
    steps.push(text);
  }
  const { description, icon, rarity } = entry;
  return {
    name,
    displayName: entry.displayName || name,
    ...(description ? { description } : {}),
    ...(icon ? { icon } : {}),
    ...(rarity !== undefined ? { rarity } : {}),
    steps,
  };
}

/*
  A set offered to the gallery: the same reading as an import, then what a public listing needs on
  top - a named game with a usable id, at least one step, bounded sizes. Achievements without steps
  are kept (a page lists the whole game) but do not count. `text` is the set written out again from
  the cleaned values, always as the current version, which is what gets stored and served.
*/
function readStepsPackage(input, { maxBytes = GALLERY_LIMITS.bytes } = {}) {
  const text = decoded(input);
  if (text === null) return { ok: false, error: 'This file is not UTF-8 text.' };
  if (Buffer.byteLength(text, 'utf8') > maxBytes) return { ok: false, error: `A steps file may be at most ${Math.round(maxBytes / 1024)} KB.` };
  let parsed;
  try {
    parsed = parseImportText(text);
  } catch {
    return { ok: false, error: 'This is not an AW Next steps file.' };
  }
  if (!parsed.game || !parsed.game.name) return { ok: false, error: 'The file does not name its game.' };
  if (!parsed.game.appid) return { ok: false, error: 'The file does not carry a usable game id.' };
  const seen = new Set();
  const achievements = parsed.achievements
    .filter((entry) => entry.name.trim())
    .map(galleryEntry)
    .filter((entry) => entry.name && !seen.has(entry.name) && seen.add(entry.name));
  const withSteps = achievements.filter((entry) => entry.steps.length).length;
  if (!withSteps) return { ok: false, error: 'The file holds no step.' };
  if (achievements.length > GALLERY_LIMITS.achievements) return { ok: false, error: `A steps file may cover at most ${GALLERY_LIMITS.achievements} achievements.` };
  const steps = achievements.reduce((sum, entry) => sum + entry.steps.length, 0);
  if (steps > GALLERY_LIMITS.steps) return { ok: false, error: `A steps file may hold at most ${GALLERY_LIMITS.steps} steps.` };
  const set = { format: FILE_FORMAT, version: FILE_VERSION, game: parsed.game, achievements };
  return { ok: true, set, text: `${JSON.stringify(set, null, 2)}\n`, game: parsed.game, achievements: withSteps, steps };
}

/*
  The same set cut down to one achievement, for a page that hands out a single version. The
  name is matched exactly; null when the set does not cover it with steps.
*/
function singleAchievement(set, name) {
  const entry = set && Array.isArray(set.achievements) ? set.achievements.find((item) => item.name === name && item.steps.length) : null;
  if (!entry) return null;
  return { format: FILE_FORMAT, version: FILE_VERSION, game: set.game, achievements: [entry] };
}

// A game title as a key: case, accents, marks and punctuation do not tell two copies apart.
function gameKey(name) {
  return String(name || '')
    .replace(/[\u00a9\u00ae\u2122]/g, '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/*
  How a listed set belongs to a game: 'appid' when the ids match, 'name' when only a title does
  (the same game under another source), '' otherwise. `game` is { appid, names: [] }.
*/
function matchOf(entry, game) {
  const listed = entry && isObject(entry.game) ? entry.game : null;
  if (!listed || !game) return '';
  if (game.appid && String(listed.appid) === String(game.appid)) return 'appid';
  const key = gameKey(listed.name);
  return key && (game.names || []).some((name) => gameKey(name) === key) ? 'name' : '';
}

// The sets of one game, those sharing its id first, then the most downloaded.
function setsForGame(entries, game) {
  return (Array.isArray(entries) ? entries : [])
    .map((entry) => ({ entry, match: matchOf(entry, game) }))
    .filter((found) => found.match)
    .sort((a, b) => (a.match === b.match ? (Number(b.entry.downloads) || 0) - (Number(a.entry.downloads) || 0) : a.match === 'appid' ? -1 : 1))
    .map((found) => ({ ...found.entry, match: found.match }));
}

module.exports = {
  FILE_FORMAT,
  FILE_VERSION,
  IMAGE_HOSTS,
  MAX_TEXT_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_STEPS,
  MAX_FILE_BYTES,
  GALLERY_LIMITS,
  APPID_RE,
  cleanText,
  imageUrl,
  rarityOf,
  parseImportText,
  readStepsPackage,
  singleAchievement,
  gameKey,
  matchOf,
  setsForGame,
};
