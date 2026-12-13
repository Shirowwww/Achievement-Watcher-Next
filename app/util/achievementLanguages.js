'use strict';

/*
  The languages achievement texts are kept in: English always (every source's fallback), the
  interface's own, then the extra ones listed under [achievement] languages, as Steam language api
  names ("french, german"). Unknown names are dropped rather than guessed.
*/

const { dataOption } = require('./dataOptions.js');

const STEAM_LANGUAGES = new Set([
  'english', 'arabic', 'bulgarian', 'schinese', 'tchinese', 'czech', 'danish', 'dutch', 'finnish', 'french',
  'german', 'greek', 'hungarian', 'indonesian', 'italian', 'japanese', 'koreana', 'norwegian', 'polish',
  'portuguese', 'brazilian', 'romanian', 'russian', 'spanish', 'latam', 'swedish', 'thai', 'turkish',
  'ukrainian', 'vietnamese',
]);
const MAX_LANGUAGES = 8;

const languageKey = (value) => String(value || '').trim().toLowerCase();

/**
 * @param {string} [primary] the interface's achievement language
 * @param {string} [configured] the option's text, read from options.ini when not given
 * @returns {string[]} English first, then the others, known names only and each once
 */
function requestedLanguages(primary = 'english', configured = dataOption('achievement.languages')) {
  const extra = String(configured || '').split(/[\s,;]+/);
  const known = ['english', primary, ...extra].map(languageKey).filter((lang) => STEAM_LANGUAGES.has(lang));
  return [...new Set(known)].slice(0, MAX_LANGUAGES);
}

/**
 * The Settings field's text, cleaned for options.ini: known names once each, English left out
 * (always kept), and the names it could not read, for the field to show.
 * @param {string} text
 * @returns {{ value: string, unknown: string[] }}
 */
function parseLanguageList(text) {
  const names = String(text || '').split(/[\s,;]+/).map(languageKey).filter(Boolean);
  const known = [...new Set(names.filter((lang) => STEAM_LANGUAGES.has(lang) && lang !== 'english'))].slice(0, MAX_LANGUAGES - 1);
  const unknown = [...new Set(names.filter((lang) => !STEAM_LANGUAGES.has(lang)))];
  return { value: known.join(', '), unknown };
}

const textOf = (value) => String(value ?? '').trim();

/*
  A source asked for a language can answer in English without saying so. An entry whose new text is
  the English one keeps the translation saved before; one whose text really changed takes the new.
*/
function keepSavedTranslations(fresh, saved, english) {
  if (!Array.isArray(fresh) || !Array.isArray(saved) || !Array.isArray(english)) return fresh;
  const byName = (list) => new Map(list.filter((entry) => entry && entry.name !== undefined).map((entry) => [String(entry.name), entry]));
  const before = byName(saved);
  const reference = byName(english);
  return fresh.map((entry) => {
    const old = entry && before.get(String(entry.name));
    const base = entry && reference.get(String(entry.name));
    if (!old || !base) return entry;
    const kept = {};
    for (const field of ['displayName', 'description']) {
      const now = textOf(entry[field]);
      const was = textOf(old[field]);
      if (was && now === textOf(base[field]) && was !== textOf(base[field])) kept[field] = old[field];
    }
    return Object.keys(kept).length ? { ...entry, ...kept } : entry;
  });
}

module.exports = { requestedLanguages, parseLanguageList, keepSavedTranslations, STEAM_LANGUAGES };
