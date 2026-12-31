'use strict';

/*
  The two online translators of util/machineTranslation.js, each with the user's own key. Both take
  ({ key, game, lang, from, items, fetchImpl }) and answer the translations in the order of `items`;
  a failure carries a `code`: 'quota' (nothing more today), 'key' (refused), 'busy' (try later), and
  `answered` when the service works but gave no translation of this list.
*/

const { LANGUAGES } = require('./machineTranslation.js');

const TIMEOUT_MS = 45000;
const DEEPL_BATCH = 50;
const GEMINI_BATCH = 80;
// The best model first; the lighter one has its own daily quota and takes over when that runs out.
const GEMINI_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite'];
const GEMINI_API = 'https://generativelanguage.googleapis.com/v1beta/models';

const failure = (code, detail) => Object.assign(new Error(`${code}: ${detail}`), { code });
const deeplHost = (key) => (key.endsWith(':fx') ? 'https://api-free.deepl.com' : 'https://api.deepl.com');

function chunksOf(items, size) {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
}

// Never the answer's own words: they can repeat the request, the key included.
function codeOfStatus(status) {
  if (status === 456) return 'quota';
  if (status === 401 || status === 403) return 'key';
  return 'busy';
}

// Google answers 400 to a bad key as to a bad request; only its reason tells them apart.
async function geminiFailure(res, label) {
  if (res.status === 429 || res.status === 402) return failure('quota', `${label} HTTP ${res.status}`);
  const badKey = res.status === 400 && /API_KEY_INVALID/.test(await res.text().catch(() => ''));
  return failure(badKey ? 'key' : codeOfStatus(res.status), `${label} HTTP ${res.status}`);
}

async function ask(fetchImpl, url, init) {
  try {
    return await fetchImpl(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    throw failure('busy', (err && err.name) || 'network');
  }
}

async function deepl({ key, game, lang, from, items, fetchImpl = fetch }) {
  const done = new Map();
  // `context` steers the words chosen and is not counted: "body parts" in a car game are car parts.
  for (const field of ['description', 'displayName']) {
    for (const batch of chunksOf(items.filter((item) => item.field === field), DEEPL_BATCH)) {
      const res = await ask(fetchImpl, `${deeplHost(key)}/v2/translate`, {
        method: 'POST',
        headers: { Authorization: `DeepL-Auth-Key ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: batch.map((item) => item.text),
          source_lang: LANGUAGES[from].deepl.slice(0, 2),
          target_lang: LANGUAGES[lang].deepl,
          context: `${field === 'displayName' ? 'Title' : 'Description'} of an achievement in the video game "${game}".`,
        }),
      });
      if (!res.ok) throw failure(codeOfStatus(res.status), `DeepL HTTP ${res.status}`);
      const { translations } = await res.json();
      if (!Array.isArray(translations) || translations.length !== batch.length) throw failure('busy', 'DeepL answered another number of texts');
      batch.forEach((item, i) => done.set(item, String(translations[i].text || '')));
    }
  }
  return items.map((item) => done.get(item) || '');
}

function geminiPrompt({ game, lang, from, items }) {
  const texts = items.map((item) => ({
    type: item.field === 'displayName' ? 'title' : 'description',
    text: item.text,
    ...(item.field === 'description' && item.title ? { title: item.title } : {}),
  }));
  return (
    `Translate these achievement texts of the video game ${JSON.stringify(game)} from ${LANGUAGES[from].name} to ${LANGUAGES[lang].name}, ` +
    'as the official localization of the game would. Keep the names the game leaves untranslated. "title" beside a description is for context only. ' +
    `Answer with a JSON array of ${items.length} strings, in the same order.\n${JSON.stringify(texts)}`
  );
}

async function askGemini(model, { key, fetchImpl, count, prompt }) {
  const res = await ask(fetchImpl, `${GEMINI_API}/${model}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'minimal' } },
    }),
  });
  // 402: a project whose prepaid credits ran out.
  if (!res.ok) throw await geminiFailure(res, model);
  try {
    const answer = await res.json();
    const texts = JSON.parse(answer.candidates[0].content.parts.filter((part) => !part.thought).map((part) => part.text).join(''));
    if (Array.isArray(texts) && texts.length === count) return texts.map((text) => (typeof text === 'string' ? text : ''));
  } catch {
    /* Cut short or not JSON: the same as a wrong count. */
  }
  throw Object.assign(failure('busy', `${model} answered something else than the list`), { answered: true });
}

async function gemini({ key, game, lang, from, items, fetchImpl = fetch }) {
  const out = [];
  for (const batch of chunksOf(items, GEMINI_BATCH)) {
    const request = { key, fetchImpl, count: batch.length, prompt: geminiPrompt({ game, lang, from, items: batch }) };
    let texts = null;
    let failed = null;
    for (const model of GEMINI_MODELS) {
      try {
        texts = await askGemini(model, request);
        break;
      } catch (err) {
        if (err.code === 'key') throw err;
        failed = err;
      }
    }
    if (!texts) throw failed;
    out.push(...texts);
  }
  return out;
}

/**
 * Whether a key works, for the line under its field.
 * @returns {Promise<{ ok: boolean, code?: string, left?: number }>} `left`: DeepL characters left
 */
async function checkKey(provider, key, { fetchImpl = fetch } = {}) {
  try {
    const res =
      provider === 'deepl'
        ? await ask(fetchImpl, `${deeplHost(key)}/v2/usage`, { headers: { Authorization: `DeepL-Auth-Key ${key}` } })
        : await ask(fetchImpl, `${GEMINI_API}/${GEMINI_MODELS[0]}`, { headers: { 'x-goog-api-key': key } });
    if (!res.ok) return { ok: false, code: provider === 'gemini' ? (await geminiFailure(res, provider)).code : codeOfStatus(res.status) };
    if (provider !== 'deepl') return { ok: true };
    const usage = await res.json();
    return { ok: true, left: Math.max(0, Number(usage.character_limit) - Number(usage.character_count)) || 0 };
  } catch (err) {
    return { ok: false, code: err.code || 'busy' };
  }
}

module.exports = { deepl, gemini, checkKey, GEMINI_MODELS };
