'use strict';

// Automatic translation: only the texts that are not in the player's language reach a translator,
// an official translation always wins, and a spent quota hands over to this computer.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const util = path.join(__dirname, '..', '..', 'app', 'util');
const mt = require(path.join(util, 'machineTranslation.js'));
const online = require(path.join(util, 'onlineTranslators.js'));
const { chooseModel } = require(path.join(util, 'localTranslator.js'));
const { createTranslationQueue } = require(path.join(util, 'translationQueue.js'));

const ENGLISH = [
  { name: 'A', displayName: 'Shark Hunter', description: 'Kill 50 sharks.' },
  { name: 'B', displayName: 'Boss Rush', description: 'Defeat every boss.' },
  { name: 'C', displayName: 'New Lands', description: 'Finish the DLC.' },
];
const FRENCH = [
  { name: 'A', displayName: 'Chasseur de requins', description: 'Tuez 50 requins.' },
  { name: 'B', displayName: 'Boss Rush', description: 'Battez tous les boss.' },
  { name: 'C', displayName: 'Terres nouvelles', description: 'Finissez le DLC.' },
];
const copy = (list) => list.map((entry) => ({ ...entry }));
const textsOf = (items) => items.map((item) => item.text);

function workspace(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-translation-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function queueFor(t, { translation, lang = 'french', english = ENGLISH, answers = {}, official = null }) {
  const root = workspace(t);
  const schema = path.join(root, 'steam_cache', 'schema', 'english');
  fs.mkdirSync(schema, { recursive: true });
  fs.writeFileSync(path.join(schema, '480.db'), JSON.stringify({ achievement: { list: english } }));
  const calls = { online: [], local: [], changed: [] };
  const queue = createTranslationQueue({
    userDataPath: root,
    getConfig: () => ({ achievement: { lang }, translation }),
    onTranslated: (appid) => calls.changed.push(appid),
    officialReady: async () => official && mt.saveOfficial(root, lang, '480', official),
    fetchImpl: async (url, init) => {
      const body = JSON.parse(init.body);
      calls.online.push(body);
      if (answers.failAfter && calls.online.length >= answers.failAfter) return { ok: false, status: 503 };
      if (answers.status) return { ok: false, status: answers.status };
      if (answers.gemini) return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(answers.gemini(body.contents[0].parts[0].text)) }] } }] }) };
      return { ok: true, json: async () => ({ translations: body.text.map((text) => ({ text: `FR ${text}` })) }) };
    },
    local: {
      translate: async ({ items }) => {
        calls.local.push(textsOf(items));
        return items.map((item) => `PC ${item.text}`);
      },
    },
  });
  return { root, queue, calls };
}
const game = (list) => ({ appid: '480', steamId: '480', name: 'Test', list: copy(list) });

test('a list already in the player language gives nothing to translate', () => {
  assert.deepEqual(mt.textsToTranslate(FRENCH, { lang: 'french', english: ENGLISH, names: true }), []);
  assert.equal(mt.mayBeEnglish(FRENCH, 'french'), false, 'Steam is not even asked for the English list');
});

test('only the part left in English is translated, titles on demand', () => {
  const mixed = [FRENCH[0], FRENCH[1], ENGLISH[2]];
  assert.deepEqual(textsOf(mt.textsToTranslate(mixed, { lang: 'french', english: ENGLISH })), ['Finish the DLC.']);
  assert.deepEqual(textsOf(mt.textsToTranslate(mixed, { lang: 'french', english: ENGLISH, names: true })), ['Finish the DLC.', 'New Lands'], '"Boss Rush" beside a French description is the game\'s choice');
});

test('without an English list, an English list is told by its words and a French one is left alone', () => {
  assert.equal(mt.textsToTranslate(ENGLISH, { lang: 'french' }).length, 3);
  assert.deepEqual(mt.textsToTranslate(FRENCH, { lang: 'french' }), []);
});

test('a word English shares with the player language does not make a text theirs', () => {
  const list = ['Collect all of the relics.', 'Win 50 races for your team.', 'Reach the top of the tower.', 'Defeat the king.', 'Kill 10 bandits for sport.'];
  const entries = list.map((description, i) => ({ name: String(i), displayName: 'T', description }));
  for (const lang of ['dutch', 'danish', 'norwegian', 'swedish']) assert.deepEqual(textsOf(mt.textsToTranslate(entries, { lang })), list, lang);
  const danish = ['Vind for første gang', 'Besejr kongen og hans mænd', 'Find alle relikvier'].map((description, i) => ({ name: String(i), displayName: 'T', description }));
  assert.deepEqual(mt.textsToTranslate(danish, { lang: 'danish' }), []);
});

test('an English name quoted in a translated text does not make it English', () => {
  const list = [
    { name: 'A', displayName: 'X', description: 'Atteignez le niveau 55 (The Curse of the Pharaohs).' },
    { name: 'B', displayName: 'Y', description: 'Trouver toutes les fresques de la mission Fool on the Hill.' },
    { name: 'C', displayName: 'Z', description: 'Terminer Chrysalis' },
  ];
  assert.deepEqual(mt.textsToTranslate(list, { lang: 'french' }), []);
  assert.equal(mt.mayBeEnglish(list, 'french'), false);
  assert.deepEqual(mt.textsToTranslate(list, { lang: 'french', english: list }), [], 'Steam gives some games their own language as English');
});

test('an English list is translated whole, short texts included', () => {
  const list = ['Defeat every Hinox', 'Complete 50 shrines', 'Visit 25 caves'].map((description, i) => ({ name: String(i), displayName: 'T', description }));
  assert.equal(mt.textsToTranslate(list, { lang: 'french' }).length, 3);
});

test('the alphabet settles the languages that do not share it', () => {
  const russian = [{ name: 'A', displayName: 'Охотник', description: 'Убейте 50 акул.' }, ENGLISH[1]];
  assert.deepEqual(textsOf(mt.textsToTranslate(russian, { lang: 'russian' })), ['Defeat every boss.']);
  const japanese = [{ name: 'A', displayName: '勝利', description: 'すべての敵を倒す' }];
  assert.deepEqual(mt.textsToTranslate(japanese, { lang: 'japanese', names: true }), []);
  assert.deepEqual(mt.textsToTranslate(japanese, { lang: 'french' }).map((item) => item.from), ['japanese']);
  assert.equal(mt.textsToTranslate(japanese, { lang: 'english' }).length, 1, 'an English player gets a Japanese-only list too');
  assert.equal(mt.textsToTranslate(ENGLISH, { lang: 'english' }).length, 0);
});

test('a translation dresses the list, comes off again, and gives way to an official text', () => {
  const texts = { 'Kill 50 sharks.': { text: 'Tuez 50 requins !', by: 'deepl' }, 'Shark Hunter': { text: 'Chasseur', by: 'deepl' } };
  const list = copy(ENGLISH);
  assert.equal(mt.applyToList(list, texts), 1);
  assert.equal(list[0].description, 'Tuez 50 requins !');
  assert.equal(list[0].displayName, 'Shark Hunter', 'titles only when asked');
  mt.applyToList(list, texts, { names: true });
  assert.equal(list[0].displayName, 'Chasseur');
  mt.applyToList(list, null);
  assert.deepEqual(list, ENGLISH);
  const official = copy(FRENCH);
  assert.equal(mt.applyToList(official, texts, { names: true }), 0);
  assert.deepEqual(official, FRENCH);
});

test('a translated list never spends a request, and a game is translated once', async (t) => {
  const translation = { provider: 'deepl', deeplKey: 'k:fx' };
  const { root, queue, calls } = queueFor(t, { translation });
  await queue.add([game(FRENCH)]);
  assert.equal(calls.online.length, 0);
  assert.equal(calls.local.length, 0);
  await queue.add([game(ENGLISH)]);
  assert.equal(calls.online.length, 1);
  assert.match(calls.online[0].context, /"Test"/);
  assert.deepEqual(calls.changed, ['480']);
  assert.equal(mt.readRecord(root, 'french', '480').texts['Kill 50 sharks.'].text, 'FR Kill 50 sharks.');
  await queue.add([game(ENGLISH)]);
  assert.equal(calls.online.length, 1, 'kept on disk');
});

test('a spent quota hands over to this computer, a refused key does not', async (t) => {
  const translation = { provider: 'deepl', deeplKey: 'k:fx' };
  const spent = queueFor(t, { translation, answers: { status: 456 } });
  await spent.queue.add([game(ENGLISH), { ...game(ENGLISH), appid: '481' }]);
  assert.equal(spent.calls.online.length, 1, 'not asked again while the quota is spent');
  assert.equal(spent.calls.local.length, 2);
  assert.equal(mt.readRecord(spent.root, 'french', '480').texts['Kill 50 sharks.'].by, 'local');
  const refused = queueFor(t, { translation, answers: { status: 403 } });
  await refused.queue.add([game(ENGLISH), { ...game(ENGLISH), appid: '481' }]);
  assert.equal(refused.calls.online.length, 1);
  assert.equal(refused.calls.local.length, 0);
});

test('a long list that fails halfway keeps what it paid for', async (t) => {
  const long = Array.from({ length: 200 }, (_, i) => ({ name: String(i), displayName: 'T', description: `Kill the boss number ${i}` }));
  const { root, queue, calls } = queueFor(t, { translation: { provider: 'deepl', deeplKey: 'k:fx' }, english: long, answers: { failAfter: 3 } });
  await queue.add([game(long)]);
  assert.equal(Object.keys(mt.readRecord(root, 'french', '480').texts).length, 80);
  assert.deepEqual(calls.changed, ['480']);
  await queue.add([game(long)]);
  assert.ok(!calls.online.at(-1).text.includes('Kill the boss number 0'), 'not paid twice');
});

test('a GOG card shares its translations with the Steam id its popups come under', async (t) => {
  const { root, queue } = queueFor(t, { translation: { provider: 'local' } });
  const file = mt.cacheFile(root, 'french', '480');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ checked: 'mine', texts: { 'Own text.': { text: 'Texte.', by: 'deepl' } } }));
  await queue.add([{ ...game(ENGLISH), appid: '1207658930' }]);
  const steam = mt.readRecord(root, 'french', '480');
  assert.ok(mt.translationOf(steam.texts, 'Kill 50 sharks.'));
  assert.equal(mt.translationOf(steam.texts, 'Own text.'), 'Texte.');
  assert.equal(steam.checked, 'mine');
});

test('a list read in another language than the current one is left to the rescan', async (t) => {
  const { queue, calls } = queueFor(t, { translation: { provider: 'local' }, lang: 'russian' });
  await queue.add([{ ...game(FRENCH), lang: 'french' }]);
  assert.equal(calls.local.length, 0);
});

test('Google refusing a request is not taken for a refused key', async () => {
  const answer = (body) => async () => ({ ok: false, status: 400, text: async () => body });
  assert.equal((await online.checkKey('gemini', 'k', { fetchImpl: answer('{"reason":"API_KEY_INVALID"}') })).code, 'key');
  assert.equal((await online.checkKey('gemini', 'k', { fetchImpl: answer('INVALID_ARGUMENT') })).code, 'busy');
});

test('off, or with no key, nothing runs', async (t) => {
  for (const translation of [undefined, { provider: 'off' }, { provider: 'deepl', deeplKey: '' }]) {
    const { queue, calls } = queueFor(t, { translation });
    await queue.add([game(ENGLISH)]);
    assert.equal(calls.online.length + calls.local.length, 0);
  }
});

test('Gemini: the lighter model takes over, and a wrong count is not used', async () => {
  const asked = [];
  const answer = (texts) => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ thought: true, text: 'x' }, { text: JSON.stringify(texts) }] } }] }) });
  const request = { key: 'k', game: 'Test', lang: 'french', from: 'english', items: [{ field: 'description', text: 'Kill', title: 'T' }] };
  const fallback = async (url) => {
    asked.push(url.split('/').pop());
    return asked.length === 1 ? { ok: false, status: 429 } : answer(['Tuez']);
  };
  assert.deepEqual(await online.gemini({ ...request, fetchImpl: fallback }), ['Tuez']);
  assert.deepEqual(asked, online.GEMINI_MODELS.map((model) => `${model}:generateContent`));
  await assert.rejects(online.gemini({ ...request, fetchImpl: async () => answer(['a', 'b']) }), { code: 'busy' });
});

test('the desktop release of a Firefox model is preferred', () => {
  const models = [{ id: 1, releaseStatus: null }, { id: 2, releaseStatus: 'Release Android' }, { id: 3, releaseStatus: 'Release Desktop' }];
  assert.equal(chooseModel(models).id, 3);
  assert.equal(chooseModel([]), null);
});

test('an official text found meanwhile is not sent to the translator, and stays over its translation', async (t) => {
  const official = { 'Kill 50 sharks.': 'Tuez 50 requins.' };
  const { root, queue, calls } = queueFor(t, { translation: { provider: 'local' }, official });
  await queue.add([game(ENGLISH)]);
  assert.deepEqual(calls.local.flat(), ['Defeat every boss.', 'Finish the DLC.']);
  const texts = mt.shownTexts(root, { achievement: { lang: 'french' }, translation: { provider: 'local' } }, '480');
  assert.equal(texts['Kill 50 sharks.'].text, 'Tuez 50 requins.');
  assert.equal(texts['Finish the DLC.'].text, 'PC Finish the DLC.');
});

test('a text that only quotes a name in another script stays as it is', () => {
  const kept = {
    schinese: ['于单一任务内打倒牛头鬼・马头鬼。', '完成「隼の剑」任务'],
    tchinese: ['打敗戰士荷萊・露'],
    koreana: ['존・스미스를 쓰러뜨리세요', '모든 漢字 두루마리를 모으세요'],
    french: ['Terminez la mission « 東京 » sans mourir.', 'Obtenez toutes les médailles Ω du jeu.'],
    english: ['Reach level β in the arena', 'Achieve 神 Rank.'],
    russian: ['Победите Кадзуму (桐生) в бою'],
    greek: ['Νίκησε τον Дмитрий'],
  };
  for (const [lang, texts] of Object.entries(kept))
    for (const description of texts) assert.deepEqual(mt.textsToTranslate([{ name: 'A', displayName: '', description }], { lang }), [], `${lang}: ${description}`);
});

test('a text mostly in another script is translated from its own language', () => {
  const from = (description, lang) => mt.textsToTranslate([{ name: 'A', displayName: '', description }], { lang, english: [{ name: 'A', displayName: '', description }] }).map((item) => item.from)[0];
  assert.equal(from('「Dark Souls III: The Fire Fades」をクリア', 'english'), 'japanese');
  assert.equal(from('すべての敵を倒す', 'schinese'), 'japanese');
  assert.equal(from('击败所有敌人', 'french'), 'schinese');
  assert.equal(from('Νίκησε όλους τους εχθρούς', 'french'), 'greek');
  assert.equal(from('Achieve 神 Rank.', 'french'), 'english');
});

test('a translation once made of a text already in the player language is taken back', async (t) => {
  const own = 'Terminez la mission « 東京 » sans mourir.';
  const list = [...FRENCH, { name: 'D', displayName: 'Tokyo', description: own }];
  const { root, queue, calls } = queueFor(t, { translation: { provider: 'local' }, english: [...ENGLISH, { name: 'D', displayName: 'Tokyo', description: 'Finish the mission.' }] });
  mt.writeRecord(root, 'french', '480', { checked: 'before', texts: { [own]: { text: 'Finissez Tokyo.', by: 'local' }, 'Older text.': { text: 'Texte.', by: 'local' } } });
  await queue.add([game(list)]);
  assert.deepEqual(Object.keys(mt.readRecord(root, 'french', '480').texts), ['Older text.']);
  assert.deepEqual(calls.changed, ['480'], 'the open library shows it again');
  assert.equal(calls.local.length, 0);
});

test('lists Gemini answers without translating neither stop the others nor are asked again', async (t) => {
  const { queue, calls } = queueFor(t, { translation: { provider: 'gemini', geminiKey: 'k' }, answers: { gemini: (prompt) => (prompt.includes('Refused') ? ['only one'] : ['1', '2', '3']) } });
  const games = [...['1', '2', '3', '4'].map((appid) => ({ ...game(ENGLISH), appid, name: 'Refused' })), { ...game(ENGLISH), appid: '5' }];
  await queue.add(games);
  assert.deepEqual(calls.changed, ['5']);
  const asked = calls.online.length;
  await queue.add(games);
  assert.equal(calls.online.length, asked);
});
