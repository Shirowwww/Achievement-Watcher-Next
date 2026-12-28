'use strict';

/*
  The achievement texts the PlayStation release of a game has in the player's language, for those the
  game's own store left in another one. A trophy only lends its text when its English version asks
  for the same thing: ports share a name for a harder or a different task now and then.
*/

const mt = require('../util/machineTranslation.js');
const { normalizedName } = require('./psnLibrary.js');

// Share of the shorter text's words the other one holds too ("Reached level 5." / "Reach level 5.").
const MIN_SHARED_WORDS = 0.5;
const MIN_WORD_LENGTH = 3;

const textOf = (value) => (typeof value === 'string' ? value.trim() : '');
const numbersIn = (text) => (text.match(/\d+/g) || []).map(Number).sort((a, b) => a - b).join(' ');
const wordsIn = (text) => new Set(normalizedName(text).split(' ').filter((word) => word.length >= MIN_WORD_LENGTH));
const isLatin = (text) => /\p{Script=Latin}/u.test(text);

function sameTask(own, english) {
  if (normalizedName(own) === normalizedName(english)) return true;
  if (numbersIn(own) !== numbersIn(english)) return false;
  // Texts in two alphabets share no word: the numbers and the trophy's own match are all there is.
  if (!isLatin(own)) return true;
  const [mine, theirs] = [wordsIn(own), wordsIn(english)];
  const shared = [...mine].filter((word) => theirs.has(word)).length;
  return shared > 0 && shared / Math.min(mine.size, theirs.size) >= MIN_SHARED_WORDS;
}

const sameTitle = (own, english) => normalizedName(own) === normalizedName(english) || !isLatin(own);

/**
 * @param achievements  the game's own list, in its own texts
 * @param matched       Map of achievement name -> its trophy in `lang`
 * @param englishTrophies  the same trophies in English, null when `lang` is English
 * @returns {Object<string, string>|null} text to show by the text it replaces; null when the
 *   English trophies are missing, which leaves nothing to check the texts against
 */
function officialTexts({ achievements, matched, englishTrophies, english = null, lang }) {
  if (lang !== 'english' && !Array.isArray(englishTrophies)) return null;
  const foreign = new Set(mt.textsToTranslate(achievements, { lang, english, names: true }).map(({ text }) => text));
  const englishById = new Map((englishTrophies || []).map((trophy) => [trophy.trophyId, trophy]));
  const found = new Map();
  const add = (source, text) => {
    if (!found.has(source)) found.set(source, new Set());
    found.get(source).add(text);
  };
  for (const achievement of achievements) {
    const trophy = achievement && matched.get(achievement.name);
    // English is its own reference: what the trophy says is then the text to show.
    const reference = trophy && (lang === 'english' ? trophy : englishById.get(trophy.trophyId));
    for (const [field, key, agrees] of [
      ['description', 'trophyDetail', sameTask],
      ['displayName', 'trophyName', sameTitle],
    ]) {
      const source = textOf(achievement && achievement[field]);
      if (!foreign.has(source)) continue;
      const text = textOf(trophy && trophy[key]);
      const original = textOf(reference && reference[key]);
      // A list without this language answers in English: that is no translation.
      const translated = text && (lang === 'english' || text !== original);
      add(source, translated && agrees(source, original) ? text : '');
    }
  }
  // One text several achievements share, for different trophies, has no single translation.
  return Object.fromEntries([...found].filter(([source, texts]) => texts.size === 1 && !texts.has('') && !texts.has(source)).map(([source, texts]) => [source, [...texts][0]]));
}

module.exports = { officialTexts, sameTask };
