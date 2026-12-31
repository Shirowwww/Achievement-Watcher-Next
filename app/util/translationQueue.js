'use strict';

/*
  The queue behind electron/translations.js, apart from Electron so it can be tested: which games
  need a translation, with which translator, and what happens when a daily quota runs out.
*/

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mt = require('./machineTranslation.js');
const online = require('./onlineTranslators.js');
const { createLocalTranslator } = require('./localTranslator.js');
const { mapOfficialAchievements } = require('./steamSchemaFetch.js');

const QUOTA_PAUSE_MS = 60 * 60 * 1000;
const ENGLISH_TIMEOUT_MS = 15000;
// A list the service answers without translating it is not worth another request the same day.
const UNANSWERED_PAUSE_MS = 24 * 60 * 60 * 1000;
// Raised when the choice of the texts to translate changes: each game is then looked at once more.
const CHOICE_VERSION = 2;
// Three failures in a row (no network, a service down): the rest waits for the next library scan.
const MAX_FAILURES = 3;
const PART = 80;

function createTranslationQueue({ userDataPath, getConfig, onTranslated = () => {}, log = () => {}, officialReady = async () => {}, fetchImpl = fetch, local = createLocalTranslator({ userDataPath, fetchImpl, log }), now = Date.now }) {
  const waiting = new Map();
  const pausedUntil = { deepl: 0, gemini: 0 };
  const leftAlone = new Map();
  let refusedKey = '';
  let running = null;

  async function englishListOf(steamId) {
    try {
      const saved = JSON.parse(await fs.promises.readFile(path.join(userDataPath, 'steam_cache', 'schema', 'english', `${steamId}.db`), 'utf8'));
      if (saved.achievement.list.length > 0) return saved.achievement.list;
    } catch {
      /* Not cached: Steam is asked. */
    }
    const res = await fetchImpl(`https://api.steampowered.com/IPlayerService/GetGameAchievements/v1/?appid=${steamId}&language=english`, { signal: AbortSignal.timeout(ENGLISH_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`Steam HTTP ${res.status}`);
    const answer = await res.json();
    if (!answer || typeof answer.response !== 'object' || answer.response === null) throw new Error('Steam gave no list');
    return mapOfficialAchievements(answer.response, steamId);
  }

  // The translator that can work now: the chosen one, else this computer's while its quota is spent.
  function translatorFor(settings, lang) {
    const { provider } = settings;
    if (provider === 'local' || provider === 'off') return mt.supports(provider, lang) ? provider : 'off';
    const key = provider === 'deepl' ? settings.deeplKey : settings.geminiKey;
    if (!key || refusedKey === `${provider}:${key}`) return 'off';
    if (now() >= pausedUntil[provider]) return provider;
    return mt.supports('local', lang) ? 'local' : 'off';
  }

  async function translateItems(translator, { settings, game, lang, items }) {
    const out = new Map();
    for (const from of new Set(items.map((item) => item.from))) {
      const group = items.filter((item) => item.from === from);
      const request = { game: game.name || 'unknown', lang, from, items: group, fetchImpl };
      const texts =
        translator === 'local'
          ? await local.translate(request)
          : await online[translator]({ ...request, key: translator === 'deepl' ? settings.deeplKey : settings.geminiKey });
      group.forEach((item, i) => out.set(item.text, texts[i]));
    }
    return out;
  }

  // Asks the translator, and once more this computer when the online quota has just run out.
  async function translateWithFallback(translator, request) {
    try {
      return { by: translator, texts: await translateItems(translator, request) };
    } catch (err) {
      if (err.code === 'key') refusedKey = `${translator}:${translator === 'deepl' ? request.settings.deeplKey : request.settings.geminiKey}`;
      if (err.code !== 'quota') throw err;
      pausedUntil[translator] = now() + QUOTA_PAUSE_MS;
      log(`${translator}: quota used up, this computer translates for now`);
      if (!mt.supports('local', request.lang)) throw err;
      return { by: 'local', texts: await translateItems('local', request) };
    }
  }

  // Translations made of texts that were in the player's language all along: the game's own come back.
  function dropUnneeded(texts, list, { lang, english }) {
    const foreign = new Set(mt.textsToTranslate(list, { lang, english, names: true }).map((item) => item.text));
    const own = list.filter(Boolean).map(mt.sourceTextsOf).flatMap((entry) => [entry.displayName, entry.description]);
    const unneeded = new Set(own.map((text) => String(text || '').trim()).filter((text) => Object.hasOwn(texts, text) && !foreign.has(text)));
    for (const text of unneeded) delete texts[text];
    return unneeded.size;
  }

  async function translateGame(game, settings, lang) {
    const translator = translatorFor(settings, lang);
    if (translator === 'off') return;
    const record = mt.readRecord(userDataPath, lang, game.appid);
    const checked = crypto.createHash('sha1').update(JSON.stringify([CHOICE_VERSION, game.list, settings.names, translator])).digest('hex');
    if (record.checked === checked || now() < (leftAlone.get(`${game.appid}:${checked}`) || 0)) return;
    const english = game.steamId && mt.mayBeEnglish(game.list, lang) ? await englishListOf(game.steamId) : null;
    const foreign = mt.textsToTranslate(game.list, { lang, english, names: settings.names });
    const dropped = dropUnneeded(record.texts, game.list, { lang, english });
    // What this computer translated while a quota was spent is made again by the chosen translator.
    const missing = foreign.filter(({ text }) => !mt.translationOf(record.texts, text) || (translator !== 'local' && record.texts[text].by === 'local'));
    // The PlayStation release may have the official texts: they come first, and cost no quota.
    if (missing.length > 0) await officialReady();
    const { official } = mt.readRecord(userDataPath, lang, game.appid);
    const items = missing.filter(({ text }) => !Object.hasOwn(official, text));
    const file = mt.cacheFile(userDataPath, lang, game.appid);
    // A list with nothing to translate leaves no file unless one saves asking Steam again.
    if (!file || (!english && foreign.length === 0 && dropped === 0)) return;
    const save = (done) => {
      mt.writeRecord(userDataPath, lang, game.appid, { checked: done ? checked : '', texts: record.texts });
    };
    // The Watchdog announces a GOG or Epic game under its Steam id: its popups read that record.
    const shareWithSteamId = () => {
      if (!game.steamId || String(game.steamId) === String(game.appid)) return;
      const own = mt.readRecord(userDataPath, lang, game.steamId);
      mt.writeRecord(userDataPath, lang, game.steamId, { texts: { ...own.texts, ...record.texts } });
    };
    let added = 0;
    let settled = true;
    try {
      // Kept part by part: a failure in the middle of a long list must not cost its quota twice.
      for (let i = 0; i < items.length; i += PART) {
        const current = translatorFor(settings, lang);
        const { by, texts } = await translateWithFallback(current, { settings, game, lang, items: items.slice(i, i + PART) });
        for (const [source, text] of texts) {
          if (!String(text || '').trim()) continue;
          record.texts[source] = { text: String(text).trim(), by };
          added += 1;
        }
        if (by !== translator) settled = false;
        save(false);
      }
      save(settled);
    } catch (err) {
      if (err.answered) leftAlone.set(`${game.appid}:${checked}`, now() + UNANSWERED_PAUSE_MS);
      throw err;
    } finally {
      if (added > 0) shareWithSteamId();
      if (added + dropped > 0) {
        log(`${game.appid}: ${added} text(s) translated into ${lang}`);
        onTranslated(game.appid);
      }
    }
  }

  async function run() {
    let failures = 0;
    while (waiting.size > 0 && failures < MAX_FAILURES) {
      const [appid, game] = waiting.entries().next().value;
      waiting.delete(appid);
      const config = getConfig();
      const lang = (config && config.achievement && config.achievement.lang) || 'english';
      // A list read before the language changed would be taken for foreign: the rescan sends it again.
      if (game.lang && game.lang !== lang) continue;
      try {
        await translateGame(game, mt.settingsOf(config), lang);
        failures = 0;
      } catch (err) {
        if (err.code === 'unsupported') continue;
        if (!err.answered) failures += 1;
        log(`${appid}: not translated (${err.message || err})`);
      }
    }
    waiting.clear();
  }

  function add(games, { first = false } = {}) {
    const later = first ? [...waiting] : [];
    if (first) waiting.clear();
    for (const game of games) waiting.set(game.appid, game);
    for (const [appid, game] of later) if (!waiting.has(appid)) waiting.set(appid, game);
    if (!running && waiting.size > 0) {
      running = run().finally(() => {
        running = null;
        // Games added while the last one was being cleared.
        if (waiting.size > 0) add([]);
      });
    }
    return running;
  }

  return { add };
}

module.exports = { createTranslationQueue };
