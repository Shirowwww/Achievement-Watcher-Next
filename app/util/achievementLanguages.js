'use strict';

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

module.exports = { keepSavedTranslations };
