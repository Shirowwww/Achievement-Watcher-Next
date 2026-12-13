'use strict';

/*
  Which platinum to trust when a game has several verified trophy lists (regional editions, a PS4
  and a PS5 copy, a trophy-less edition). Lists with no platinum never outvote one that has it; when
  every verified list lacks one, that is an answer of its own. Several platinums are the same one
  when their texts and picture agree (the picture's URL, else its bytes), or when each points at the
  same single achievement of the game; anything else is ambiguous and nothing is picked.
  Lists are in Exophase's item shape: { grade, titles, descriptions, icon_url, rarityPct }.
*/

const crypto = require('crypto');

const english = (value) => (typeof value === 'string' ? value : String((value && value.english) || ''));
const text = (value) =>
  String(value || '')
    .replace(/[‘’ʼ＇]/g, "'")
    .replace(/[™®©]/g, '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const platinumsOf = (list) => (Array.isArray(list.items) ? list.items : []).filter((item) => item && item.grade === 'P');
const byUrl = (a, b) => String(a.url).localeCompare(String(b.url));

// The local achievement a platinum stands for, by its exact title (and text when titles repeat).
function localTwin(achievements, platinum) {
  const title = text(english(platinum.titles));
  if (!title) return null;
  const sameTitle = achievements.filter((entry) => entry && text(english(entry.displayName)) === title);
  if (sameTitle.length === 1) return String(sameTitle[0].name);
  const description = text(english(platinum.descriptions));
  const both = sameTitle.filter((entry) => description && text(english(entry.description)) === description);
  return both.length === 1 ? String(both[0].name) : null;
}

async function sameIcon(platinums, hashImage) {
  const urls = [...new Set(platinums.map((item) => String(item.icon_url || '')))];
  if (urls.some((url) => !url.startsWith('https://'))) return false;
  if (urls.length === 1) return true;
  if (typeof hashImage !== 'function') return false;
  try {
    const hashes = [];
    for (const url of urls) hashes.push(await hashImage(url));
    return hashes.every((hash) => hash && hash === hashes[0]);
  } catch {
    return false;
  }
}

/**
 * @param {{ url: string, items: object[] }[]} lists verified lists only
 * @param {{ achievements?: object[], hashImage?: (url: string) => Promise<string|null> }} [options]
 * @returns {Promise<{ list: object, platinum: object } | { noPlatinum: true } | { ambiguous: true } | null>}
 *   null when no list was given
 */
async function selectPlatinum(lists, { achievements = [], hashImage = null } = {}) {
  const verified = (Array.isArray(lists) ? lists : []).filter((list) => list && Array.isArray(list.items) && list.items.length);
  if (!verified.length) return null;
  const single = verified.filter((list) => platinumsOf(list).length === 1);
  if (!single.length) return verified.some((list) => platinumsOf(list).length > 1) ? { ambiguous: true } : { noPlatinum: true };
  const picked = (list) => ({ list, platinum: platinumsOf(list)[0] });
  if (single.length === 1) return picked(single[0]);
  const ordered = [...single].sort(byUrl);
  const platinums = ordered.map((list) => platinumsOf(list)[0]);
  const rates = new Set(platinums.map((item) => item.rarityPct));
  const texts = new Set(platinums.map((item) => `${text(english(item.titles))}|${text(english(item.descriptions))}`));
  if (texts.size === 1 && (rates.size === 1 || (await sameIcon(platinums, hashImage)))) return picked(ordered[0]);
  const twins = platinums.map((item) => localTwin(achievements, item));
  if (twins[0] && twins.every((twin) => twin === twins[0])) return picked(ordered[0]);
  return { ambiguous: true };
}

// A picture's identity for selectPlatinum: the SHA-256 of its bytes, null when it cannot be read.
function imageHasher(fetchImpl = fetch, { timeoutMs = 10000, maxBytes = 4 * 1024 * 1024 } = {}) {
  return async (url) => {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res || !res.ok || !/^image\//i.test((res.headers && res.headers.get && res.headers.get('content-type')) || '')) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    return bytes.length && bytes.length <= maxBytes ? crypto.createHash('sha256').update(bytes).digest('hex') : null;
  };
}

module.exports = { selectPlatinum, imageHasher, localTwin };
