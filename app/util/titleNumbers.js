'use strict';

/*
  Stores write a sequel's number their own way: "Season Two", "Season 2", "Part II". One spelling
  for all of them, to compare names that are the same but for that.
*/

const NUMERALS = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi', 'xvii', 'xviii', 'xix', 'xx'];
const WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

const byRank = (list) => new Map(list.map((text, index) => [text, String(index + 1)]));
const ROMAN_NUMERALS = byRank(NUMERALS);
const NUMBER_WORDS = byRank(WORDS);

// `text` in lower case, its words separated by spaces. "i" stays: it is also the English pronoun.
function numbersAsDigits(text) {
  return String(text || '')
    .split(' ')
    .map((word) => NUMBER_WORDS.get(word) || (word !== 'i' && ROMAN_NUMERALS.get(word)) || word)
    .join(' ');
}

// Names grouped by that one spelling.
function keysByNumber(names) {
  const groups = new Map();
  for (const name of names) {
    const key = numbersAsDigits(name);
    groups.set(key, [...(groups.get(key) || []), name]);
  }
  return groups;
}

module.exports = { ROMAN_NUMERALS, numbersAsDigits, keysByNumber };
