'use strict';

// A game Steam has in no translation takes the texts of its PlayStation release, and only those that
// ask for the same thing.

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const lib = require('../../app/parser/psnLibrary.js');
const links = require('../../app/parser/psnTrophyLink.js');
const pub = require('../../app/parser/psnPublicLink.js');
const mt = require('../../app/util/machineTranslation.js');
const { officialTexts } = require('../../app/parser/psnOfficialTexts.js');

let root;
beforeEach(() => {
  root = makeTempDir('aw-official-texts-');
  lib.setUserDataPath(root);
});

const trophy = (trophyId, trophyName, trophyDetail, trophyType = 'bronze') => ({ trophyId, trophyType, trophyName, trophyDetail, trophyGroupId: 'default' });
const ENGLISH = [trophy(0, 'Master', 'Collect all trophies', 'platinum'), trophy(1, 'First Shot', 'Kill the first boss.'), trophy(2, 'Ghost', 'Finish the game without a sound.'), trophy(3, 'Collector', 'Find all 50 items.')];
const FRENCH = [trophy(0, 'Maître', 'Tous les trophées', 'platinum'), trophy(1, 'Premier tir', 'Tuez le premier boss.'), trophy(2, 'Fantôme', 'Finissez le jeu sans un bruit.'), trophy(3, 'Collectionneur', 'Trouvez les 50 objets.')];
const LIST = [
  { name: 'A1', displayName: 'First Shot', description: 'Killed the first boss.' },
  { name: 'A2', displayName: 'Ghost', description: 'Finish the game without a sound.' },
  { name: 'A3', displayName: 'Collector', description: 'Find all 50 items.' },
];

const textsFor = (achievements, { english = ENGLISH, translated = FRENCH, lang = 'french' } = {}) => {
  const { matched } = links.matchTrophies(achievements, english);
  const byId = new Map(translated.map((entry) => [entry.trophyId, entry]));
  return officialTexts({ achievements, matched: new Map([...matched].map(([name, entry]) => [name, byId.get(entry.trophyId)])), englishTrophies: lang === 'english' ? null : english, lang });
};

test('an English list takes the French titles and descriptions of its trophies', () => {
  assert.deepEqual(textsFor(LIST), {
    'Killed the first boss.': 'Tuez le premier boss.',
    'First Shot': 'Premier tir',
    'Finish the game without a sound.': 'Finissez le jeu sans un bruit.',
    Ghost: 'Fantôme',
    'Find all 50 items.': 'Trouvez les 50 objets.',
    Collector: 'Collectionneur',
  });
});

test('a trophy with the same name but another number or another task lends no description', () => {
  const texts = textsFor([{ ...LIST[0], description: 'Win the poker game.' }, LIST[1], { ...LIST[2], description: 'Find all 80 items.' }]);
  assert.equal(texts['Win the poker game.'], undefined);
  assert.equal(texts['Find all 80 items.'], undefined);
  assert.equal(texts['Finish the game without a sound.'], 'Finissez le jeu sans un bruit.');
});

test('a list the archive only has in English translates nothing', () => {
  assert.deepEqual(textsFor(LIST, { translated: ENGLISH }), {});
});

test('a text several achievements share for different trophies is left alone', () => {
  const shared = [
    { name: 'A1', displayName: 'First Shot', description: 'Unlock the secret.' },
    { name: 'A2', displayName: 'Ghost', description: 'Unlock the secret.' },
    LIST[2],
  ];
  const english = [ENGLISH[0], trophy(1, 'First Shot', 'Unlock the secret.'), trophy(2, 'Ghost', 'Unlock the secret.'), ENGLISH[3]];
  assert.equal(textsFor(shared, { english })['Unlock the secret.'], undefined);
});

test('a list already in the language of the player asks for nothing', () => {
  const own = FRENCH.slice(1).map((entry, i) => ({ name: `A${i + 1}`, displayName: entry.trophyName, description: entry.trophyDetail }));
  assert.deepEqual(textsFor(own), {});
});

const index = { version: 1, source: 'test', names: { 'sniper story': [{ id: 'NPWR10000_00', platform: 'PS4', service: 'trophy' }] } };
const noExophase = { searchExophaseTrophyLists: async () => [], fetchExophaseAchievementsMultiLang: async () => ({ items: [] }) };

function archive(lists) {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(String(url));
    if (String(url) === pub.INDEX_URL) return { ok: true, json: async () => index };
    const folder = (String(url).match(/\/trophies\/([\w-]+)\/NPWR/) || [])[1];
    return lists[folder] ? { ok: true, json: async () => ({ trophies: lists[folder] }) } : { ok: false, status: 404, json: async () => ({}) };
  };
  return { calls, fetchImpl };
}

const game = (extra = {}) => ({ appid: '100', steamId: '100', lang: 'french', name: 'Sniper Story', achievements: LIST, ...extra });
const link = (net, games, options = {}) => pub.linkGames(games, { lang: 'french', fetchImpl: net.fetchImpl, exophase: noExophase, ...options });
const shown = (options, appid = '100') => {
  const list = LIST.map((entry) => ({ ...entry }));
  mt.applyToList(list, mt.shownTexts(root, options, appid), { names: false });
  return list.map((entry) => entry.displayName);
};
const FRENCH_TITLES = ['Premier tir', 'Fantôme', 'Collectionneur'];

test('a linked game shows its official texts with the automatic translation off, under its Steam id too', async () => {
  const told = [];
  await link(archive({ en: ENGLISH, fr: FRENCH }), [game({ appid: 'gog-7' })], { onTexts: (appid) => told.push(appid) });
  assert.deepEqual(told, ['gog-7']);
  const options = { achievement: { lang: 'french' } };
  assert.deepEqual(shown(options, 'gog-7'), FRENCH_TITLES);
  assert.deepEqual(shown(options, '100'), FRENCH_TITLES);
  assert.deepEqual(shown({ achievement: { lang: 'german' } }, 'gog-7'), LIST.map((entry) => entry.displayName));
});

test('a game whose list was set to another language keeps it', async () => {
  await link(archive({ en: ENGLISH, fr: FRENCH }), [game()]);
  fs.mkdirSync(path.join(root, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(root, 'cfg', 'schemaLanguage.json'), JSON.stringify({ 100: 'english' }));
  assert.deepEqual(shown({ achievement: { lang: 'french' } }), LIST.map((entry) => entry.displayName));
  const net = archive({ en: ENGLISH, fr: FRENCH });
  await link(net, [game({ appid: '101', lang: 'english' })], { textsOnly: true });
  assert.equal(net.calls.some((url) => url.includes('/NPWR')), false);
});

test('a link made before the official texts is made again for them once', async () => {
  const net = archive({ en: ENGLISH, fr: FRENCH });
  await link(net, [game({ lang: undefined })]);
  assert.deepEqual(shown({ achievement: { lang: 'french' } }), LIST.map((entry) => entry.displayName));
  await link(net, [game()]);
  assert.deepEqual(shown({ achievement: { lang: 'french' } }), FRENCH_TITLES);
  const before = net.calls.length;
  await link(net, [game()]);
  assert.equal(net.calls.length, before);
});

test('Brazilian Portuguese and Japanese lists are read from the folder the archive keeps them in', async () => {
  for (const [lang, folder] of [
    ['brazilian', 'pt-br'],
    ['japanese', 'jp'],
    ['norwegian', 'no'],
  ]) {
    const list = await lib.fetchArchivedList(lib.publicContext({ lang, fetchImpl: archive({ en: ENGLISH, [folder]: FRENCH }).fetchImpl }), 'NPWR10000_00');
    assert.equal(list.trophies, FRENCH, lang);
  }
});

test('a translated list that does not answer keeps the texts already found, and is asked again in days', async () => {
  await link(archive({ en: ENGLISH, fr: FRENCH }), [game()]);
  const day = 24 * 60 * 60 * 1000;
  lib.writeJson(links.linkFile('100'), { ...links.readLink('100'), checkedAt: Date.now() - 31 * day });
  const net = archive({ en: ENGLISH });
  const down = async (url) => (String(url).includes('/fr/') ? { ok: false, status: 503 } : net.fetchImpl(url));
  await link({ fetchImpl: down }, [game()]);
  assert.deepEqual(shown({ achievement: { lang: 'french' } }), FRENCH_TITLES);
  const saved = links.readLink('100');
  lib.writeJson(links.linkFile('100'), { ...saved, checkedAt: saved.checkedAt - 4 * day });
  assert.equal(await links.isFresh('100', 'fr-FR', { textsLang: 'french' }), false);
});

test('an opened game owes a look only while its texts are foreign and not looked for', async () => {
  assert.equal(await links.owesTexts(game(), 'french', () => null), true);
  const own = FRENCH.slice(1).map((entry, i) => ({ name: `A${i + 1}`, displayName: entry.trophyName, description: entry.trophyDetail }));
  assert.equal(await links.owesTexts(game({ appid: '102', achievements: own }), 'french', () => null), false);
  await link(archive({ en: ENGLISH, fr: FRENCH }), [game()]);
  assert.equal(await links.owesTexts(game(), 'french', () => null), false);
});
