'use strict';

// PocketPSN after Exophase: its markup read, a list verified by console, title and the game's own
// achievements, Sony's rates taken, and the opt-out honoured. Synthetic pages in the site's shape.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Every cache the lookups write (rarity, platinum rates) lands in this folder, never a real profile.
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-pocketpsn-'));
process.env.APPDATA = temp;
process.env.XDG_CONFIG_HOME = temp;
require('../../app/util/userDataPath.js').resetCache();

const pocketpsn = require('../../app/parser/pocketpsn.js');
const dataOptions = require('../../app/util/dataOptions.js');
const optionsFile = path.join(temp, 'options.ini');
test.after(() => {
  dataOptions.setOptionsFile(null);
  fs.rmSync(temp, { recursive: true, force: true });
});

function useOptions(text) {
  fs.writeFileSync(optionsFile, text);
  dataOptions.setOptionsFile(optionsFile);
  pocketpsn.resetPocketPsn();
}

function row(id, type, title, description, rate = null) {
  const rarity = rate === null ? '--' : `${rate}%`;
  return `
      <div class="title-list-item content-item flex">
        <a class="shrink-0" href="/trophy/1-x/${id}"><img class="game-trophy-art h-[68px]" src="https://img.pocketpsn.com/game_images/ab/trophies/${id}.png" alt=""></a>
        <span class="min-w-0 flex-1">
          <a class="block truncate text-sm" href="/trophy/1-x/${id}">${title}</a>
          <span class="muted-content-link mt-0.5 block">${description}</span>
          <span><a class="trophy-pill" data-trophy-id="${id}">0 Comments</a></span>
        </span>
        <span class="title-list-right">
          <span class="title-list-stat-rarity-state title-list-stat-rarity-state-primary">
            <span class="title-list-stat-value title-list-stat-value-rarity"><span class="rarity-pyramid"></span>${rarity}</span>
            <span class="title-list-stat-label"><span>Rare</span><span class="title-list-stat-label-rarity-source">PSN</span></span>
          </span>
          <span class="title-list-stat-rarity-state title-list-stat-rarity-state-secondary"><span class="title-list-stat-value">99.9%</span>
            <span class="title-list-stat-label-rarity-source">Pocket</span></span>
          <span class="title-list-trophy-type-column"><img src="/assets/img/${type}.png" alt="${type[0].toUpperCase()}${type.slice(1)} trophy"></span>
        </span>
      </div>`;
}

const group = (title) => `<div class="game-trophy-group-header"><span class="min-w-0"><span class="block truncate text-sm font-bold">${title}</span></span></div>`;

function listHtml(rows, { groups = null, total = rows.length } = {}) {
  const body = groups ? groups.map(([title, part]) => group(title) + part.join('')).join('') : group('Base') + rows.join('');
  return `<div class="games-results-summary"><span>${total} trophies</span></div><div class="space-y-0">${body}</div>`;
}

const pageHtml = ({ id = '1276', npwr = 'NPWR05818_00', platform = 'PS4' } = {}) => `<html><body data-lazy-request-nonce="abc123">
  <span class="platform-pill platform-${platform.toLowerCase()}">${platform}</span>
  <form id="gameTrophyFilters"><input name="game" value="${id}"><input name="communication_id" value="${npwr}">
  <select name="lang"><option value="en"></option><option value="de"></option></select></form></body></html>`;

const ROWS = [
  row(0, 'platinum', 'Bloodborne', 'All trophies obtained', 6.9),
  row(1, 'bronze', 'Yharnam Sunrise', 'You survived the night', 30.2),
  row(2, 'gold', 'Paleblood Hunt', 'You hunted the paleblood', 40.1),
  row(3, 'silver', 'Hunter', 'Defeat Father Gascoigne', 70),
];

function site({ search = [{ label: 'Bloodborne', url: '/game/1276-bloodborne', subtitle: 'PS4' }], page = pageHtml(), list = listHtml(ROWS), german = null } = {}) {
  const asked = [];
  const fetchImpl = async (url, options = {}) => {
    asked.push(String(url));
    const reply = (status, body) => ({ status, ok: status === 200, headers: new Headers({ 'set-cookie': 'session=1; Path=/' }), text: async () => body });
    if (String(url).startsWith('https://pocketpsn.com/search?')) return reply(200, JSON.stringify(search));
    if (String(url) === 'https://pocketpsn.com/game/1276-bloodborne') return reply(200, page);
    if (String(url).includes('game_trophies_list.php')) {
      assert.equal(options.headers['X-PocketPSN-Nonce'], 'abc123');
      return reply(200, new URL(url).searchParams.get('lang') === 'de' && german ? german : list);
    }
    return reply(404, '');
  };
  return { asked, fetchImpl };
}

test('a trophy row gives its id, type, texts, icon and Sony rate; an incomplete list is refused', () => {
  const parsed = pocketpsn.parseList(listHtml(ROWS));
  assert.equal(parsed.items.length, 4);
  assert.deepEqual(parsed.items[0], {
    trophyId: 0, index: 1, title: 'Bloodborne', description: 'All trophies obtained', type: 'platinum', grade: 'P',
    icon_url: 'https://img.pocketpsn.com/game_images/ab/trophies/0.png', rarityPct: 6.9, group: 0,
  });
  assert.throws(() => pocketpsn.parseList(listHtml(ROWS, { total: 40 })), /incomplete/);
  const grouped = pocketpsn.parseList(listHtml(ROWS, { groups: [['Base', ROWS.slice(0, 3)], ['The Old Hunters', ROWS.slice(3)]] }));
  assert.deepEqual(grouped.groups.map((entry) => [entry.title, entry.trophyIds]), [['Base', [0, 1, 2]], ['The Old Hunters', [3]]]);
});

test('a game page names its list, consoles and nonce, and must be the page asked for', () => {
  const page = pocketpsn.parsePage(pageHtml(), 'https://pocketpsn.com/game/1276-bloodborne');
  assert.equal(page.npwr, 'NPWR05818_00');
  assert.deepEqual(page.platforms, ['ps4']);
  assert.throws(() => pocketpsn.parsePage(pageHtml({ id: '99' }), 'https://pocketpsn.com/game/1276-bloodborne'), /identity/);
  assert.equal(pocketpsn.pageUrl('https://evil.example/game/1-x'), '');
});

test('nothing reaches the site without a profile, or with the switch off', async () => {
  dataOptions.setOptionsFile(null);
  const net = site();
  assert.equal(await pocketpsn.findTrophyList({ title: 'Bloodborne', platform: 'ps4', fetchImpl: net.fetchImpl }), null);
  useOptions('[achievement_source]\npocketpsn=false\n');
  assert.equal(await pocketpsn.findTrophyList({ title: 'Bloodborne', platform: 'ps4', fetchImpl: net.fetchImpl }), null);
  assert.deepEqual(net.asked, []);
});

test('a list is taken only on the console asked, under the game title, agreeing with the game', async () => {
  useOptions('[achievement_source]\npocketpsn=true\n');
  const found = await pocketpsn.findTrophyList({ title: 'BLOODBORNE™', platform: 'shadps4', fetchImpl: site().fetchImpl });
  assert.equal(found.npwr, 'NPWR05818_00');
  assert.equal(found.awards[0].grade, 'P');

  pocketpsn.resetPocketPsn();
  assert.equal(await pocketpsn.findTrophyList({ title: 'Bloodborne', platform: 'ps5', fetchImpl: site().fetchImpl }), null, 'another console');
  pocketpsn.resetPocketPsn();
  assert.equal(await pocketpsn.findTrophyList({ title: 'Bloodborne II', platform: 'ps4', fetchImpl: site().fetchImpl }), null, 'another title');
  pocketpsn.resetPocketPsn();
  assert.equal(await pocketpsn.findTrophyList({ title: 'Bloodborne', platform: 'ps4', agrees: () => false, fetchImpl: site().fetchImpl }), null, 'another game');
  pocketpsn.resetPocketPsn();
  assert.equal(await pocketpsn.findTrophyList({ title: 'Bloodborne', platform: 'ps4', npwr: 'NPWR00001_00', fetchImpl: site().fetchImpl }), null, 'another list id');
});

test('rarity falls back to PocketPSN when Exophase has no page, mapped onto the game ids', async (t) => {
  useOptions('[achievement_source]\npocketpsn=true\n');
  const exophase = require('../../app/parser/exophase.js');
  const rarity = require('../../app/util/rarity.js');
  const real = { byName: exophase.fetchExophaseRarity, search: exophase.searchExophaseTrophyLists };
  exophase.fetchExophaseRarity = async () => [];
  exophase.searchExophaseTrophyLists = async () => [];
  t.after(() => {
    exophase.fetchExophaseRarity = real.byName;
    exophase.searchExophaseTrophyLists = real.search;
  });
  const achievements = [
    { name: 0, type: 'P', displayName: 'Bloodborne', description: 'All trophies obtained' },
    { name: 1, type: 'B', displayName: 'Yharnam Sunrise', description: 'You survived the night' },
    { name: 2, type: 'G', displayName: 'Paleblood Hunt', description: 'You hunted the paleblood' },
    { name: 3, type: 'S', displayName: 'Hunter', description: 'Defeat Father Gascoigne' },
  ];
  const entries = await rarity.getRarityEntries('CUSA-pocket-1', 'shadps4', { gameName: 'Bloodborne', achievements, forceRefresh: true, fetchImpl: site().fetchImpl });
  assert.deepEqual(entries.map((entry) => [entry.name, entry.percent]), [['0', 6.9], ['1', 30.2], ['2', 40.1], ['3', 70]]);
});

test("a translation the site serves in English is left out, a real one kept beside English", async () => {
  useOptions('[achievement_source]\npocketpsn=true\n');
  const same = site({ german: listHtml(ROWS) });
  const found = await pocketpsn.findTrophyList({ title: 'Bloodborne', platform: 'ps4', fetchImpl: same.fetchImpl });
  assert.equal((await pocketpsn.withLanguage(found, 'german', same.fetchImpl))[1].titles.german, undefined);
  pocketpsn.resetPocketPsn();
  const german = site({ german: listHtml([row(0, 'platinum', 'Bloodborne', 'Alle'), row(1, 'bronze', 'Sonnenaufgang', 'Nacht'), row(2, 'gold', 'Jagd', 'Blut'), row(3, 'silver', 'Jäger', 'Gascoigne')]) });
  const again = await pocketpsn.findTrophyList({ title: 'Bloodborne', platform: 'ps4', fetchImpl: german.fetchImpl });
  const awards = await pocketpsn.withLanguage(again, 'german', german.fetchImpl);
  assert.deepEqual(awards[1].titles, { english: 'Yharnam Sunrise', german: 'Sonnenaufgang' });
});

test("a linked platinum Exophase cannot rate takes PocketPSN's Sony rate, pinned to the link's list", async (t) => {
  useOptions('[achievement_source]\npocketpsn=true\n');
  const lib = require('../../app/parser/psnLibrary.js');
  lib.setUserDataPath(path.join(temp, 'userData'));
  t.after(() => lib.setUserDataPath(''));
  const pub = require('../../app/parser/psnPublicLink.js');
  const noExophase = { searchExophaseTrophyLists: async () => [], fetchExophaseAchievementsMultiLang: async () => ({ items: [] }), exophasePageAgrees: () => true };
  const net = site();
  assert.equal(await pub.exophasePlatinumRate({ listId: 'NPWR05818_00', service: 'trophy' }, 'Bloodborne', { exophase: noExophase, fetchImpl: net.fetchImpl }), 6.9);
  assert.equal(pub.platinumRateSource({ listId: 'NPWR05818_00' }), 'pocketpsn', 'the page names PocketPSN, not Exophase');
  assert.equal(pub.platinumRateSource({ listId: 'NPWR09999_00' }), 'exophase', 'an unknown list keeps the default name');
  pocketpsn.resetPocketPsn();
  assert.equal(await pub.exophasePlatinumRate({ listId: 'NPWR00002_00', service: 'trophy' }, 'Bloodborne', { exophase: noExophase, fetchImpl: site().fetchImpl }), null, 'another list id is not this link');
});
