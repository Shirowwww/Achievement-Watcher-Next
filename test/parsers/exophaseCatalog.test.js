'use strict';

// Exophase lookups made sturdier: one shape for apostrophes, pages shared between lookups, the
// catalogue as a last resort checked against the game, and a platinum picked between lists.
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const exophase = require('../../app/parser/exophase.js');
const { selectPlatinum } = require('../../app/util/platinumSelection.js');

beforeEach(() => {
  exophase.resetExophasePause();
  exophase.resetExophasePageCache();
});

const award = (title, description) => `<li class="award"><div class="award-details"><div class="award-title"><a>${title}</a></div><div class="award-description"><p>${description}</p></div></div></li>`;
const page = (awards) => `<html><body><h1>Game</h1><ul>${awards.map(([title, description]) => award(title, description)).join('')}</ul></body></html>`;
const AWARDS = [
  ['Lantern Lit', 'Light the first lantern'],
  ['Deep Waters', 'Reach the lake'],
  ['Night Owl', 'Play after dark'],
  ['Finale', 'See the end'],
];
const achievements = AWARDS.map(([displayName, description], at) => ({ name: `A${at}`, displayName, description }));

test('typographic apostrophes search and build slugs like the plain one', () => {
  assert.equal(exophase.cleanExophaseTitle('Assassin’s Creed™'), "Assassin's Creed");
  assert.equal(exophase.buildExophaseSlug('Assassinʼs Creed'), exophase.buildExophaseSlug("Assassin's Creed"));
  assert.ok(exophase.buildExophaseSlugVariants('Ratchet ＇n Clank').includes(exophase.buildExophaseSlug("Ratchet 'n Clank")));
});

test('a page read for one lookup is reused by the next, a block never is', async () => {
  let asked = 0;
  const requestImpl = async () => (asked++, { code: 200, body: page(AWARDS) });
  const one = await exophase.fetchExophaseAchievementsMultiLang({ slug: 'lantern', platform: 'steam', langKeys: ['english'], requestImpl });
  const two = await exophase.fetchExophaseAchievementsMultiLang({ slug: 'lantern', platform: 'steam', langKeys: ['english'], requestImpl });
  assert.equal(one.items.length, 4);
  assert.deepEqual(two.items, one.items);
  assert.equal(asked, 1);

  exophase.resetExophasePageCache();
  let missing = 0;
  const notFound = async () => (missing++, Promise.reject({ code: 404 }));
  await assert.rejects(exophase.fetchExophaseAchievementsMultiLang({ slug: 'gone', platform: 'steam', langKeys: ['english'], requestImpl: notFound }));
  const firstRound = missing;
  await assert.rejects(exophase.fetchExophaseAchievementsMultiLang({ slug: 'gone', platform: 'steam', langKeys: ['english'], requestImpl: notFound }));
  assert.ok(firstRound >= 1);
  assert.equal(missing, firstRound, 'a missing address is remembered for a while');
});

test('a catalogue title ranks exact, close (an edition left out), or not at all', () => {
  assert.equal(exophase.catalogTitleRank('The Lantern & Lake', 'Lantern and Lake'), 2);
  assert.equal(exophase.catalogTitleRank('Lantern Saga II', 'Lantern Saga 2'), 1);
  assert.equal(exophase.catalogTitleRank('Lantern Two', 'Lantern II'), 1);
  assert.equal(exophase.catalogTitleRank('Lantern Saga Deluxe Edition', 'Lantern Saga Deluxe'), 1);
  assert.equal(exophase.catalogTitleRank('Lantern', 'Lantern Saga Returns'), 0);
  const games = [
    { title: 'Lantern Saga', environment_slug: 'psn', platforms: [{ slug: 'ps4' }], endpoint_awards: 'https://www.exophase.com/game/lantern-saga-psn/trophies/', total_awards: 12 },
    { title: 'Lantern Saga', environment_slug: 'psn', platforms: [{ slug: 'ps5' }], endpoint_awards: 'https://www.exophase.com/game/lantern-saga-ps5/trophies/', total_awards: 12 },
    { title: 'Lantern Saga', environment_slug: 'psn', platforms: [{ slug: 'ps4' }], endpoint_awards: 'https://evil.example/game/x/trophies/', total_awards: 12 },
    { title: 'Lantern Saga', environment_slug: 'psn', platforms: [{ slug: 'ps4' }], endpoint_awards: 'https://www.exophase.com/game/empty-psn/trophies/', total_awards: 0 },
  ];
  assert.deepEqual(exophase.rankCatalogCandidates(games, 'Lantern Saga', 'ps4').map((entry) => entry.baseUrl), ['https://www.exophase.com/game/lantern-saga-psn/trophies/']);
});

test('the catalogue answers when no guessed address does, only with a page that agrees with the game', async () => {
  const catalogue = { games: { list: [{ title: 'Lantern: Saga', environment_slug: 'steam', platforms: [{ slug: 'steam' }], endpoint_awards: 'https://www.exophase.com/game/lantern-odd-slug-steam/achievements/', total_awards: 4 }] } };
  const serve = (awards) => async (url) => {
    if (String(url).startsWith('https://api.exophase.com/public/archive/games?')) return { code: 200, body: catalogue };
    if (String(url).includes('/game/lantern-odd-slug-steam/')) return { code: 200, body: page(awards) };
    return Promise.reject({ code: 404 });
  };
  const rates = await exophase.fetchExophaseRarity({ gameName: 'Lantern Saga', platform: 'steam', achievements, requestImpl: serve(AWARDS) });
  assert.equal(rates.length, 0, 'the fixture carries no rates, but the page was accepted');
  exophase.resetExophasePageCache();
  const other = [['Sword', 'Hit'], ['Shield', 'Block'], ['Bow', 'Shoot'], ['Crown', 'Win']];
  await assert.rejects(exophase.fetchExophaseRarity({ gameName: 'Lantern Saga', platform: 'steam', achievements, requestImpl: serve(other) }));
});

const plat = (title, rarityPct, icon = 'https://m.exophase.com/p.png') => ({ grade: 'P', titles: { english: title }, descriptions: { english: 'All trophies' }, icon_url: icon, rarityPct });
const bronze = { grade: 'B', titles: { english: 'Step' }, descriptions: { english: '' }, icon_url: '', rarityPct: 50 };

test('a platinum is picked between regional lists only when they agree', async () => {
  const eu = { url: 'b-eu', items: [plat('Master', 5), bronze] };
  const us = { url: 'a-us', items: [plat('Master', 7), bronze] };
  const none = { url: 'c-jp', items: [bronze] };
  assert.equal((await selectPlatinum([none, eu])).platinum.rarityPct, 5, 'a list without platinum never outvotes');
  assert.deepEqual(await selectPlatinum([none]), { noPlatinum: true });
  assert.equal((await selectPlatinum([eu, us])).list.url, 'a-us', 'same texts and picture: the same platinum');
  const otherIcon = { url: 'a-us', items: [plat('Master', 7, 'https://m.exophase.com/q.png'), bronze] };
  assert.deepEqual(await selectPlatinum([eu, otherIcon]), { ambiguous: true });
  assert.equal((await selectPlatinum([eu, otherIcon], { hashImage: async () => 'same' })).list.url, 'a-us', 'the same picture bytes');
  const renamed = { url: 'a-us', items: [plat('Grand Master', 7, 'https://m.exophase.com/q.png'), bronze] };
  const local = [{ name: 'P1', displayName: 'Master', description: 'All trophies' }];
  assert.deepEqual(await selectPlatinum([eu, renamed], { achievements: local }), { ambiguous: true });
  assert.equal(await selectPlatinum([]), null);
});
