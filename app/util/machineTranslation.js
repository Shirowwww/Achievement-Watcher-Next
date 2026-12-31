'use strict';

/*
  Machine translation of the achievement texts a game has in no official translation
  (Settings > General > Automatic translation). The translations live apart from the lists, in
  cache/translations/<language>/<appid>.json, keyed by the text they translate: a list is only
  dressed with them when it is shown, so an official translation that arrives later simply no longer
  matches and wins. The Watchdog reads the same files for its popups.
  The same file holds the official texts of the game's PlayStation release (parser/psnOfficialTexts.js),
  shown whatever the option says and before any translation.
*/

const fs = require('fs');
const path = require('path');
const { readJsonMap } = require('./jsonMap.js');
const { writeFileAtomicSync } = require('./replaceFile.js');

const PROVIDERS = ['off', 'local', 'deepl', 'gemini'];
const MAX_TEXT_LENGTH = 600;
const FIELDS = ['displayName', 'description'];
const OFFICIAL = 'playstation';

// Steam api name -> the code each translator takes ('' = that translator does not have it).
const LANGUAGES = {
  english: { name: 'English', deepl: 'EN-US', local: 'en' },
  arabic: { name: 'Arabic', deepl: 'AR', local: 'ar' },
  bulgarian: { name: 'Bulgarian', deepl: 'BG', local: 'bg' },
  schinese: { name: 'Simplified Chinese', deepl: 'ZH-HANS', local: 'zh' },
  tchinese: { name: 'Traditional Chinese', deepl: 'ZH-HANT', local: '' },
  czech: { name: 'Czech', deepl: 'CS', local: 'cs' },
  danish: { name: 'Danish', deepl: 'DA', local: 'da' },
  dutch: { name: 'Dutch', deepl: 'NL', local: 'nl' },
  finnish: { name: 'Finnish', deepl: 'FI', local: 'fi' },
  french: { name: 'French', deepl: 'FR', local: 'fr' },
  german: { name: 'German', deepl: 'DE', local: 'de' },
  greek: { name: 'Greek', deepl: 'EL', local: 'el' },
  hungarian: { name: 'Hungarian', deepl: 'HU', local: 'hu' },
  indonesian: { name: 'Indonesian', deepl: 'ID', local: 'id' },
  italian: { name: 'Italian', deepl: 'IT', local: 'it' },
  japanese: { name: 'Japanese', deepl: 'JA', local: 'ja' },
  koreana: { name: 'Korean', deepl: 'KO', local: 'ko' },
  norwegian: { name: 'Norwegian', deepl: 'NB', local: 'nb' },
  polish: { name: 'Polish', deepl: 'PL', local: 'pl' },
  portuguese: { name: 'European Portuguese', deepl: 'PT-PT', local: 'pt' },
  brazilian: { name: 'Brazilian Portuguese', deepl: 'PT-BR', local: 'pt' },
  romanian: { name: 'Romanian', deepl: 'RO', local: 'ro' },
  russian: { name: 'Russian', deepl: 'RU', local: 'ru' },
  slovak: { name: 'Slovak', deepl: 'SK', local: 'sk' },
  spanish: { name: 'Spanish (Spain)', deepl: 'ES', local: 'es' },
  latam: { name: 'Latin American Spanish', deepl: 'ES-419', local: 'es' },
  swedish: { name: 'Swedish', deepl: 'SV', local: 'sv' },
  thai: { name: 'Thai', deepl: 'TH', local: 'th' },
  turkish: { name: 'Turkish', deepl: 'TR', local: 'tr' },
  ukrainian: { name: 'Ukrainian', deepl: 'UK', local: 'uk' },
  vietnamese: { name: 'Vietnamese', deepl: 'VI', local: 'vi' },
};

// `weight`: one ideograph or syllable says about as much as three letters. The middle dot and the long
// vowel mark are left out of kana: Chinese and Korean texts write foreign names with them.
const SCRIPTS = {
  kana: { letter: /[\u3041-\u3096\u30a1-\u30fa]/g, weight: 3 },
  hangul: { letter: /[\uac00-\ud7af]/g, weight: 3 },
  han: { letter: /[\u4e00-\u9fff]/g, weight: 3 },
  cyrillic: { letter: /[\u0400-\u04ff]/g, weight: 1 },
  greek: { letter: /[\u0370-\u03ff]/g, weight: 1 },
  arabic: { letter: /[\u0600-\u06ff]/g, weight: 1 },
  thai: { letter: /[\u0e00-\u0e7f]/g, weight: 1 },
  latin: { letter: /\p{Script=Latin}/gu, weight: 1 },
};
// Chinese texts borrow this one as an ornament.
const BORROWED_KANA = /\u306e/g;
// What a text only quotes: a name kept in its own script says nothing about the language around it.
const QUOTED = /\u300c[^\u300d]*\u300d|\u300e[^\u300f]*\u300f|\u300a[^\u300b]*\u300b|\u00ab[^\u00bb]*\u00bb|\u201c[^\u201d]*\u201d|\u201e[^\u201c\u201d]*[\u201c\u201d]|"[^"]*"|\([^)]*\)|\uff08[^\uff09]*\uff09/g;
// The scripts a language is written in; a language missing here uses the Latin alphabet.
const WRITTEN_IN = {
  japanese: ['kana', 'han'],
  koreana: ['hangul'],
  schinese: ['han'],
  tchinese: ['han'],
  russian: ['cyrillic'],
  ukrainian: ['cyrillic'],
  bulgarian: ['cyrillic'],
  greek: ['greek'],
  arabic: ['arabic'],
  thai: ['thai'],
};
const SOURCE_OF_SCRIPT = { kana: 'japanese', hangul: 'koreana', han: 'schinese', cyrillic: 'russian', greek: 'greek', arabic: 'arabic', thai: 'thai' };
// Words English texts are full of. One that the player's language has too says nothing there.
const ENGLISH_WORDS = 'the your with you and every without from through defeat collect reach play kill finish unlock this that of for all earn find build'.split(' ');
// The same for each Latin-script language: a text showing one is in that language, whatever English
// name it quotes ("Atteignez le niveau 55 (The Curse of the Pharaohs)").
const IBERIAN = 'el la los las un una de del con sin por para todos todas todo que o os as um uma do da dos das no na em com sem';
const SCANDINAVIAN = 'og och en et ett i på med for alle alla fra från til till av af uten uden utan den det de som ett';
const WORD_TESTS = Object.fromEntries(
  Object.entries({
    czech: 've na se do všechny všech hru hře bez pomocí nebo za jako když získej poraz dokonči',
    danish: SCANDINAVIAN,
    dutch: 'de het een van met zonder alle voor en op naar je bij uit niet of',
    finnish: 'ja kaikki pelin peli ilman kun tai saavuta voita suorita kerää tapa pelaa löydä olet',
    french: "le la les l d un une des du de et en avec sans dans sur pour tous toutes tout au aux vous votre vos qu que par contre ne pas est terminer vaincre obtenir gagner battre \\p{L}{2,}ez",
    german: 'der das dem den ein eine einen einem einer und mit ohne von zu im alle für auf du aus als hast',
    hungarian: 'a az egy és meg minden nélkül el le össze játék vagy szerezz teljesítsd győzd',
    indonesian: 'dan di dengan tanpa semua dari ke untuk yang kali dalam musuh kalahkan selesaikan',
    italian: "il lo la gli le l un una uno di del della dei delle con senza tutti tutte tutto e per da in nel nella che",
    norwegian: SCANDINAVIAN,
    polish: 'w z i na do się bez wszystkie wszystkich grę lub za jako ukończ zdobądź pokonaj przez',
    portuguese: IBERIAN,
    brazilian: IBERIAN,
    romanian: 'și si un o de la cu fără toate toți pentru în din pe ai unui unei al',
    slovak: 'vo na sa do všetky všetkých hru bez pomocou alebo za ako keď získaj poraz dokonči',
    spanish: IBERIAN,
    latam: IBERIAN,
    swedish: SCANDINAVIAN,
    turkish: 've bir ile tüm bütün için olmadan de da kez oyunu bölümü tamamla kazan öldür',
    vietnamese: 'và của các một với trong không tất cả cho được trò chơi',
  }).map(([lang, list]) => {
    const words = list.split(' ');
    const shared = ['a', 'i', 'in', 'no', 'as', 'do', 'den', ...ENGLISH_WORDS];
    return [lang, { own: wordTest(words.filter((word) => !shared.includes(word))), english: wordTest(ENGLISH_WORDS.filter((word) => !words.includes(word))) }];
  })
);

// Whole words, accents included: \b would cut "réussi" in two.
function wordTest(words) {
  return new RegExp(`(?<!\\p{L})(?:${words.join('|')})(?!\\p{L})`, 'iu');
}

const textOf = (value) => (typeof value === 'string' ? value.trim() : '');
const hasWords = (text) => /\p{L}{2}/u.test(text) && text.length <= MAX_TEXT_LENGTH;

// How much of a text each script writes. Japanese mixes both of its scripts: they count as one there,
// and a Chinese text with a stray kana stays Chinese.
function scriptWeights(text) {
  const unquoted = text.replace(QUOTED, ' ');
  const own = /\p{L}/u.test(unquoted) ? unquoted : text;
  const count = (letter) => (own.match(letter) || []).length;
  const weights = Object.fromEntries(Object.entries(SCRIPTS).map(([name, { letter, weight }]) => [name, count(letter) * weight]));
  const kana = weights.kana - count(BORROWED_KANA) * SCRIPTS.kana.weight;
  const japanese = kana > 0 && kana * 3 >= weights.han;
  return { ...weights, kana: japanese ? weights.kana + weights.han : 0, han: japanese ? 0 : weights.han };
}

// The script most of a text is written in; between equals, not the Latin one.
function scriptOf(text) {
  const weights = scriptWeights(text);
  return Object.keys(SCRIPTS).reduce((best, name) => (weights[name] > weights[best] ? name : best));
}

function settingsOf(options) {
  const saved = (options && options.translation) || {};
  const provider = PROVIDERS.includes(saved.provider) ? saved.provider : 'off';
  return { provider, names: saved.names === true, deeplKey: textOf(saved.deeplKey), geminiKey: textOf(saved.geminiKey) };
}

const supports = (provider, lang) => Boolean(LANGUAGES[lang]) && (provider !== 'local' || Boolean(LANGUAGES[lang].local));

function cacheFile(userDataPath, lang, appid) {
  const id = String(appid || '').replace(/[^\w.-]/g, '_');
  if (!userDataPath || !LANGUAGES[lang] || !/\w/.test(id)) return '';
  return path.join(userDataPath, 'cache', 'translations', lang, `${id}.json`);
}

// { checked, texts: { <source text>: { text, by } }, official: { <source text>: text } }
function readRecord(userDataPath, lang, appid) {
  try {
    const saved = JSON.parse(fs.readFileSync(cacheFile(userDataPath, lang, appid), 'utf8'));
    if (saved && saved.texts && typeof saved.texts === 'object') return { checked: textOf(saved.checked), texts: saved.texts, official: saved.official && typeof saved.official === 'object' ? saved.official : {} };
  } catch {
    /* Nothing translated yet, or an unreadable file: it is made again. */
  }
  return { checked: '', texts: {}, official: {} };
}

// Each writer changes its own part: the one read back just before keeps what the other saved meanwhile.
function writeRecord(userDataPath, lang, appid, part) {
  const file = cacheFile(userDataPath, lang, appid);
  if (!file) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomicSync(file, JSON.stringify({ ...readRecord(userDataPath, lang, appid), ...part }));
}

/**
 * Keeps the official texts of a game, by the text each replaces.
 * @returns {boolean} whether the game shows something new
 */
function saveOfficial(userDataPath, lang, appid, official) {
  const known = readRecord(userDataPath, lang, appid).official;
  const sources = Object.keys(official);
  if (sources.length === Object.keys(known).length && sources.every((source) => known[source] === official[source])) return false;
  writeRecord(userDataPath, lang, appid, { official });
  return true;
}

/**
 * What a game is shown with: its official texts, over the translations when the option is on. A game
 * whose list the player set to another language keeps it as it is.
 * @returns {Object|null} { <source text>: { text, by } }
 */
function shownTexts(userDataPath, options, appid) {
  const lang = (options && options.achievement && options.achievement.lang) || 'english';
  const { texts, official } = readRecord(userDataPath, lang, appid);
  const shown = settingsOf(options).provider === 'off' ? {} : { ...texts };
  for (const [source, text] of Object.entries(official)) shown[source] = { text, by: OFFICIAL };
  if (Object.keys(shown).length === 0) return null;
  const own = readJsonMap(path.join(userDataPath, 'cfg', 'schemaLanguage.json'))[String(appid)];
  return own && own !== lang ? null : shown;
}

function translationOf(texts, source) {
  const key = textOf(source);
  const entry = key && texts && Object.hasOwn(texts, key) ? texts[key] : null;
  return entry ? textOf(entry.text) : '';
}

// Titles are translated on demand only, but an official one is the game's real title.
function titleOf(texts, source, names) {
  const text = translationOf(texts, source);
  return text && (names || texts[textOf(source)].by === OFFICIAL) ? text : '';
}

// The entry's own texts, whatever translation it is shown with now.
const sourceTextsOf = (entry) => (entry && entry.sourceText ? { ...entry, ...entry.sourceText } : entry);

/**
 * Shows a list with its translations, or with its own texts again when `texts` is null. What a
 * translation replaced stays on the entry as `sourceText`.
 */
function applyToList(list, texts, { names = false } = {}) {
  let translated = 0;
  for (const entry of Array.isArray(list) ? list : []) {
    if (!entry) continue;
    if (entry.sourceText) {
      Object.assign(entry, entry.sourceText);
      delete entry.sourceText;
    }
    if (!texts) continue;
    const replaced = {};
    for (const field of FIELDS) {
      const text = field === 'displayName' ? titleOf(texts, entry[field], names) : translationOf(texts, entry[field]);
      if (!text || text === textOf(entry[field])) continue;
      replaced[field] = entry[field];
      entry[field] = text;
    }
    if (Object.keys(replaced).length === 0) continue;
    entry.sourceText = replaced;
    translated += 1;
  }
  return translated;
}

const readsEnglish = (text, lang) => Boolean(WORD_TESTS[lang]) && WORD_TESTS[lang].english.test(text);
const readsAs = (text, lang) => Boolean(WORD_TESTS[lang]) && WORD_TESTS[lang].own.test(text);

// Whether a list may hold English texts at all, which is what the English list is asked for.
function mayBeEnglish(list, lang) {
  if (lang === 'english' || WRITTEN_IN[lang]) return false;
  const shown = list.filter(Boolean).map((entry) => textOf(entry.description) || textOf(entry.displayName));
  return shown.some((text) => readsEnglish(text, lang) && !readsAs(text, lang)) || !shown.some((text) => readsAs(text, lang));
}

/*
  Which texts of a list are not in the language asked. The alphabet settles it when the two differ;
  for a Latin language, the game's English list does (Steam answers in English without saying so),
  and without one, the words of the list. A text that reads as the language asked is never foreign.
*/
function foreignTest(list, lang, english) {
  const scripts = WRITTEN_IN[lang];
  if (scripts) {
    return (text) => {
      const { latin, ...weights } = scriptWeights(text);
      const own = scripts.reduce((sum, script) => sum + weights[script], 0);
      // The Latin words such a text keeps (names, keys) are the game's choice.
      return own === 0 || Object.keys(weights).some((script) => !scripts.includes(script) && weights[script] > own);
    };
  }
  if (lang === 'english') return (text) => scriptOf(text) !== 'latin';
  if (Array.isArray(english) && english.length > 0) {
    // Some games have their own language in Steam's English list: nothing to learn from it then.
    const reference = english.filter(Boolean).map((entry) => textOf(entry.description));
    if (reference.filter((text) => readsAs(text, lang)).length > reference.filter((text) => readsEnglish(text, lang) && !readsAs(text, lang)).length) return (text) => scriptOf(text) !== 'latin';
    // By text, not by id: a Ubisoft copy numbers the same achievements its own way.
    const englishTexts = new Set(english.filter(Boolean).flatMap((entry) => FIELDS.map((field) => textOf(entry[field]))));
    return (text) => scriptOf(text) !== 'latin' || englishTexts.has(text);
  }
  const shown = list.map((entry) => textOf(entry.description)).filter(hasWords);
  const own = shown.filter((text) => readsAs(text, lang)).length;
  const allEnglish = shown.filter((text) => readsEnglish(text, lang) && !readsAs(text, lang)).length > own;
  return (text) => scriptOf(text) !== 'latin' || (!readsAs(text, lang) && (allEnglish || readsEnglish(text, lang)));
}

/**
 * The texts of a list to translate. A title goes with its description: one that reads the same in
 * both languages beside a translated description was left that way by the game.
 * @returns {{ field: string, text: string, title: string, from: string }[]} each text once
 */
function textsToTranslate(list, { lang, english = null, names = false }) {
  if (!Array.isArray(list) || !LANGUAGES[lang]) return [];
  const own = list.filter(Boolean).map(sourceTextsOf);
  const isForeign = foreignTest(own, lang, english);
  const found = new Map();
  for (const entry of own) {
    const description = textOf(entry.description);
    const title = textOf(entry.displayName);
    const foreignDescription = hasWords(description) && isForeign(description);
    const wanted = [];
    if (foreignDescription) wanted.push(['description', description]);
    if (names && hasWords(title) && (foreignDescription || !description) && isForeign(title)) wanted.push(['displayName', title]);
    for (const [field, text] of wanted) {
      if (!found.has(text)) found.set(text, { field, text, title, from: SOURCE_OF_SCRIPT[scriptOf(text)] || 'english' });
    }
  }
  return [...found.values()];
}

module.exports = {
  PROVIDERS,
  LANGUAGES,
  settingsOf,
  supports,
  cacheFile,
  readRecord,
  writeRecord,
  saveOfficial,
  shownTexts,
  titleOf,
  translationOf,
  sourceTextsOf,
  applyToList,
  mayBeEnglish,
  textsToTranslate,
};
