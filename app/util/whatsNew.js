'use strict';

/*
  The What's new page (Settings > What's new): the notes of every stable version, and what the
  nightlies carry so far, so an update installed on its own can still be read about afterwards.

  The stable notes are the site's docs/data/notes/<locale>.json, the same translated files the update
  window reads (see localizedNotes.js), English first and the reader's language over it. The nightly
  notes are the Unreleased section of the changelog on dev, in English. Both come from the network
  and are not covered by any signature, so they are reduced to { kind, text } blocks the page sets
  as text, never as markup.
*/

const semver = require('semver');
const links = require('./links.js');

const NOTES_TIMEOUT_MS = 6000;
const MAX_BYTES = 1024 * 1024;
const MAX_VERSIONS = 30;
const MAX_TEXT = 2000;
const LOCALE_ID = /^[a-z]{2,16}$/;
const KINDS = new Set(['heading', 'item', 'text']);
const CHANGELOG_URL = links.devChangelogRaw;

function notesUrl(locale) {
  return LOCALE_ID.test(String(locale || '')) ? `${links.SITE}/data/notes/${locale}.json` : null;
}

// Markdown emphasis, code and links reduced to their words.
function plain(text) {
  return String(text)
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|__|`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// "**Title.** Body. More." reads as "Title. Body.": the page lists many entries, the changelog
// on GitHub keeps the full text.
function shortEntry(entry) {
  const flat = entry.replace(/\s+/g, ' ').trim();
  const bold = /^\*\*(.+?)\*\*\s*(.*)$/.exec(flat);
  if (!bold) return plain(flat);
  const first = bold[2].split(/(?<=[.!?])\s/)[0] || '';
  return plain(`${bold[1]} ${first}`);
}

/** @param {string} markdown CHANGELOG.md @returns {{ kind: 'heading' | 'item', text: string }[]} */
function unreleasedBlocks(markdown) {
  const parts = String(markdown || '').split(/^## Unreleased[ \t]*$/m);
  if (parts.length < 2) return [];
  const section = parts[1].split(/^## /m)[0];
  const blocks = [];
  for (const group of section.split(/^### /m).slice(1)) {
    const [heading, ...rest] = group.split('\n');
    const items = rest
      .join('\n')
      .split(/^- /m)
      .slice(1)
      .map(shortEntry)
      .filter(Boolean);
    if (!items.length) continue;
    blocks.push({ kind: 'heading', text: plain(heading) });
    for (const text of items) blocks.push({ kind: 'item', text });
  }
  return blocks;
}

// The blocks of one version exactly as the notes files write them, or null for anything else.
function validBlocks(list) {
  if (!Array.isArray(list) || !list.length) return null;
  const ok = list.every((block) => block && KINDS.has(block.kind) && typeof block.text === 'string' && block.text.trim());
  if (!ok) return null;
  return list.map((block) => ({ kind: block.kind, text: block.text.length > MAX_TEXT ? `${block.text.slice(0, MAX_TEXT - 1)}…` : block.text }));
}

const ownEntry = (map, key) => (map && typeof map === 'object' && Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined);

/**
 * @param {Record<string, unknown> | null} english the English notes file
 * @param {Record<string, unknown> | null} localized the reader's notes file
 * @returns {{ version: string, blocks: { kind: string, text: string }[] }[]} newest first
 */
function stableVersions(english, localized) {
  const keys = new Set([...Object.keys(english && typeof english === 'object' ? english : {}), ...Object.keys(localized && typeof localized === 'object' ? localized : {})]);
  return [...keys]
    .filter((version) => semver.valid(version) && !semver.prerelease(version))
    .map((version) => ({ version, blocks: validBlocks(ownEntry(localized, version)) || validBlocks(ownEntry(english, version)) }))
    .filter((entry) => entry.blocks)
    .sort((a, b) => semver.rcompare(a.version, b.version))
    .slice(0, MAX_VERSIONS);
}

/** The stable versions newer than the last one the page was shown for; none when it never was. */
function versionsSince(versions, seen) {
  const last = semver.valid(seen);
  return last ? versions.filter((entry) => semver.gt(entry.version, last)) : [];
}

/*
  What a start does with the page. A stable version newer than the last one recorded opens it once
  (unless the user turned that off) and becomes the new mark. A first install has nothing to catch
  up on and only records its version; a profile from before this page existed sees it once. A
  nightly opens nothing: a build a day would make it a nag, the page is one click away.
*/
/**
 * @param {{ current: string, seen: string, enabled: boolean, onboarded: boolean }} state
 * @returns {{ open: boolean, seen: string }}
 */
function afterStart({ current, seen, enabled, onboarded }) {
  const installed = semver.valid(current);
  const last = semver.valid(seen) || '';
  if (!installed || semver.prerelease(installed)) return { open: false, seen: last };
  if (!last) return { open: Boolean(onboarded && enabled), seen: installed };
  if (semver.gt(installed, last)) return { open: Boolean(enabled), seen: installed };
  return { open: false, seen: last };
}

async function fetchText(url, fetchImpl) {
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(NOTES_TIMEOUT_MS) });
  if (!response || !response.ok) return null;
  const text = await response.text();
  return text.length > MAX_BYTES ? null : text;
}

async function fetchJson(url, fetchImpl) {
  if (!url) return null;
  try {
    const text = await fetchText(url, fetchImpl);
    const data = text === null ? null : JSON.parse(text);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

async function fetchChangelog(fetchImpl) {
  try {
    return await fetchText(CHANGELOG_URL, fetchImpl);
  } catch {
    return null;
  }
}

/**
 * @param {{ locale: string, nightly: boolean, fetchImpl?: typeof fetch }} options
 * @returns {Promise<{ failed: boolean, versions: { version: string, blocks: object[] }[], nightly: { blocks: object[] } | null }>}
 */
async function load({ locale, nightly, fetchImpl = globalThis.fetch }) {
  const reader = locale && locale !== 'english' ? notesUrl(locale) : null;
  const [english, localized, changelog] = await Promise.all([
    fetchJson(notesUrl('english'), fetchImpl),
    reader ? fetchJson(reader, fetchImpl) : null,
    nightly ? fetchChangelog(fetchImpl) : null,
  ]);
  const versions = stableVersions(english, localized);
  const blocks = changelog ? unreleasedBlocks(changelog) : [];
  // Without the English file the page has nothing to stand on: say so rather than show a stub.
  if (!versions.length) return { failed: true, versions: [], nightly: null };
  return { failed: false, versions, nightly: blocks.length ? { blocks } : null };
}

module.exports = { CHANGELOG_URL, afterStart, load, notesUrl, stableVersions, unreleasedBlocks, versionsSince };
