'use strict';

// The steps file as the gallery takes it: the app's own import reading, then what a public listing
// needs on top (a named game, a usable id, bounded sizes), and how a listed set finds its game.
const test = require('node:test');
const assert = require('node:assert/strict');

const pkg = require('../../app/util/stepsPackage.js');
const steps = require('../../app/parser/achievementSteps.js');

function file(overrides = {}) {
  return {
    format: pkg.FILE_FORMAT,
    version: 1,
    game: { name: 'DARK SOULS: REMASTERED', appid: '570940' },
    achievements: [{ name: 'ACH_10', displayName: "Knight's Honor", steps: ['Chaos Blade', 'Golem Axe'] }],
    ...overrides,
  };
}

const read = (value, options) => pkg.readStepsPackage(Buffer.from(typeof value === 'string' ? value : JSON.stringify(value), 'utf8'), options);

test('what the app exports is what the gallery accepts, written out again from the cleaned values', () => {
  const game = {
    appid: '570940',
    name: 'DARK SOULS: REMASTERED',
    achievement: { list: [{ name: 'ACH_10', displayName: "Knight's Honor" }] },
  };
  let map = {};
  for (const text of ['Chaos Blade', 'Golem Axe']) map = steps.applyEdit(map, game.appid, 'ACH_10', { op: 'add', text }).map;
  const exported = JSON.stringify(steps.exportGame(map, game), null, 2);

  const result = read(exported);
  assert.equal(result.ok, true, result.error);
  assert.deepEqual(result.game, { name: 'DARK SOULS: REMASTERED', appid: '570940', achievementCount: 1 });
  assert.equal(result.achievements, 1);
  assert.equal(result.steps, 2);
  assert.deepEqual(JSON.parse(result.text), result.set);
  // The stored text is itself a file the app imports.
  assert.deepEqual(steps.parseImportText(result.text).achievements[0].steps, ['Chaos Blade', 'Golem Axe']);
});

test('the same set however it was spaced is the same text, so it is recognised when sent again', () => {
  const compact = read(JSON.stringify(file()));
  const spaced = read(`﻿${JSON.stringify(file(), null, 4)}`);
  assert.equal(compact.text, spaced.text);
});

test('text from a stranger is cleaned, deduplicated and bounded', () => {
  const result = read(
    file({
      game: { name: `  Dark\u0000 Souls\n${'x'.repeat(300)}`, appid: 570940 },
      achievements: [
        { name: 'ACH_10', displayName: '<b>Honor</b>', steps: ['Chaos\tBlade', 'chaos blade', '', 42, 'y'.repeat(400)] },
        { name: '', steps: ['orphan'] },
        { name: 'ACH_11', steps: [] },
        'not an entry',
      ],
    })
  );
  assert.equal(result.ok, true, result.error);
  assert.equal(result.game.name.length, pkg.GALLERY_LIMITS.gameName);
  assert.ok(result.game.name.startsWith('Dark Souls x'));
  assert.equal(result.game.appid, '570940', 'a numeric id is kept as text');
  assert.equal(result.achievements, 1, 'an entry with no name is dropped, one with no step does not count');
  assert.deepEqual(
    result.set.achievements.map((item) => [item.name, item.steps.length]),
    [
      ['ACH_10', 2],
      ['ACH_11', 0],
    ]
  );
  const [entry] = result.set.achievements;
  assert.deepEqual(entry.steps.slice(0, 1), ['Chaos Blade']);
  assert.equal(entry.steps.length, 2, 'the same step twice is kept once');
  assert.equal(entry.steps[1].length, pkg.MAX_TEXT_LENGTH);
  assert.equal(entry.displayName, '<b>Honor</b>', 'markup is kept as text; whoever shows it escapes it');
});

test('a file the gallery cannot list is refused with a reason', () => {
  const cases = [
    [Buffer.from([0xff, 0xfe, 0x00]), /UTF-8/],
    ['not json', /not an AW Next steps file/],
    [file({ format: 'something-else' }), /not an AW Next steps file/],
    [file({ game: undefined }), /name its game/],
    [file({ game: { name: 'Game', appid: '../../etc' } }), /game id/],
    [file({ game: { name: 'Game', appid: '' } }), /game id/],
    [file({ achievements: [{ name: 'A', steps: [] }] }), /no step/],
  ];
  for (const [value, reason] of cases) {
    const result = Buffer.isBuffer(value) ? pkg.readStepsPackage(value) : read(value);
    assert.equal(result.ok, false, `${String(value).slice(0, 40)} was accepted`);
    assert.match(result.error, reason);
  }
  assert.match(read(file(), { maxBytes: 64 }).error, /at most/);
});

test('namespaced ids from the other sources are usable ids', () => {
  for (const appid of ['uplay-4502', 'gog-1207658924', 'e5071e19d08c45a6bdda5d92fbd0a03e', 'meritline-gta6', '1938090']) {
    assert.ok(pkg.APPID_RE.test(appid), appid);
  }
  for (const appid of ['', '-x', 'a/b', 'a b', 'x'.repeat(81)]) assert.ok(!pkg.APPID_RE.test(appid), appid);
});

test('a set belongs to a game by its id first, then by its title under another source', () => {
  const listing = [
    { slug: 'by-name', game: { name: 'Dark Souls: Remastered', appid: 'gog-1' }, downloads: 50 },
    { slug: 'other', game: { name: 'Elden Ring', appid: '1245620' }, downloads: 99 },
    { slug: 'by-id-low', game: { name: 'DARK SOULS: REMASTERED', appid: '570940' }, downloads: 1 },
    { slug: 'by-id-high', game: { name: 'whatever it was called', appid: '570940' }, downloads: 7 },
    { slug: 'broken', game: null },
  ];
  const found = pkg.setsForGame(listing, { appid: '570940', names: ['DARK SOULS™: REMASTERED'] });
  assert.deepEqual(
    found.map((entry) => [entry.slug, entry.match]),
    [
      ['by-id-high', 'appid'],
      ['by-id-low', 'appid'],
      ['by-name', 'name'],
    ]
  );
  assert.deepEqual(pkg.setsForGame(listing, { appid: '', names: [] }), []);
  assert.equal(pkg.gameKey('Pokémon: Légendes'), pkg.gameKey('pokemon legendes'));
});

const STEAM_ICON = 'https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/367520/a.jpg';
const STEAM_COVER = 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/367520/library_600x900.jpg?t=1';

test('a version 2 file keeps pictures, descriptions and rarity, and the achievements without steps', () => {
  const result = read(
    file({
      version: 2,
      game: { name: 'Hollow Knight', appid: '367520', cover: STEAM_COVER, hero: 'https://steamcdn-a.akamaihd.net/steam/apps/367520/library_hero.jpg', achievementCount: 63 },
      achievements: [
        { name: 'GRUBS', displayName: 'Metamorphosis', description: 'Rescue all of the imprisoned grubs', icon: STEAM_ICON, rarity: 25.94, steps: ['Crossroads: 5'] },
        { name: 'BARE', displayName: 'Bare', description: 'Not covered yet', icon: STEAM_ICON, rarity: '3.21', steps: [] },
      ],
    })
  );
  assert.equal(result.ok, true, result.error);
  assert.equal(result.set.version, 2);
  assert.equal(result.game.cover, STEAM_COVER);
  assert.equal(result.game.achievementCount, 63);
  assert.equal(result.achievements, 1, 'only achievements with steps are counted');
  assert.deepEqual(result.set.achievements[0], {
    name: 'GRUBS',
    displayName: 'Metamorphosis',
    description: 'Rescue all of the imprisoned grubs',
    icon: STEAM_ICON,
    rarity: 25.9,
    steps: ['Crossroads: 5'],
  });
  assert.equal(result.set.achievements[1].rarity, 3.2);
  assert.deepEqual(read(result.text).set, result.set, 'the stored text reads back the same');
});

test('a picture address is kept only on a known image host over plain https', () => {
  const refusedUrls = [
    'http://cdn.cloudflare.steamstatic.com/a.jpg',
    'https://evil.example/a.jpg',
    'https://cdn.cloudflare.steamstatic.com.evil.example/a.jpg',
    'https://user:pw@cdn.cloudflare.steamstatic.com/a.jpg',
    'https://cdn.cloudflare.steamstatic.com:8443/a.jpg',
    'javascript:alert(1)',
    'data:image/png;base64,AAAA',
    '//cdn.cloudflare.steamstatic.com/a.jpg',
    `https://cdn.cloudflare.steamstatic.com/${'a'.repeat(400)}.jpg`,
    'https://127.0.0.1/a.jpg',
    42,
    { href: STEAM_ICON },
  ];
  for (const url of refusedUrls) assert.equal(pkg.imageUrl(url), '', String(url).slice(0, 60));
  assert.equal(pkg.imageUrl(`${STEAM_ICON}#x"onerror=1`), STEAM_ICON, 'a fragment is dropped');
  assert.equal(pkg.imageUrl('https://images.gog-statics.com/abc.jpg'), 'https://images.gog-statics.com/abc.jpg');
  assert.equal(pkg.imageUrl('https://cdn.cloudflare.steamstatic.com/a b".jpg'), 'https://cdn.cloudflare.steamstatic.com/a%20b%22.jpg', 'a quote never survives');

  const result = read(file({ version: 2, game: { name: 'G', appid: '1', cover: 'https://evil.example/c.jpg', achievementCount: -4 }, achievements: [{ name: 'A', icon: 'http://x/y.png', rarity: 140, description: 7, steps: ['s'] }] }));
  assert.deepEqual(result.game, { name: 'G', appid: '1' }, 'a refused address leaves no field behind');
  assert.deepEqual(result.set.achievements[0], { name: 'A', displayName: 'A', steps: ['s'] });
});

test('descriptions and counts are bounded', () => {
  const result = read(file({ version: 2, game: { name: 'G', appid: '1', achievementCount: 1e9 }, achievements: [{ name: 'A', description: `a\n${'d'.repeat(900)}`, steps: ['s'] }] }));
  assert.equal(result.game.achievementCount, undefined);
  assert.equal(result.set.achievements[0].description.length, pkg.MAX_DESCRIPTION_LENGTH);
  assert.ok(!/\n/.test(result.set.achievements[0].description));
  const many = Array.from({ length: pkg.GALLERY_LIMITS.achievements + 1 }, (_, i) => ({ name: `A${i}`, steps: i ? [] : ['s'] }));
  assert.match(read(file({ version: 2, achievements: many })).error, /at most/);
});

test('a version 1 file is still read, and an unknown version is not', () => {
  const v1 = read(file());
  assert.equal(v1.ok, true);
  assert.equal(v1.set.version, 2, 'stored as the current version');
  assert.equal(v1.set.game.cover, undefined);
  assert.equal(read(file({ version: 3 })).ok, false);
  assert.equal(steps.parseImportText(JSON.stringify(file())).achievements.length, 1);
});

test('a set cut down to one achievement is still a set the app imports', () => {
  const { set } = read(file({ achievements: [{ name: 'A', steps: ['one'] }, { name: 'B', steps: ['two'] }, { name: 'C', steps: [] }] }));
  const single = pkg.singleAchievement(set, 'B');
  assert.deepEqual(single.achievements.map((entry) => entry.name), ['B']);
  assert.equal(read(JSON.stringify(single)).ok, true);
  assert.equal(pkg.singleAchievement(set, 'C'), null, 'no steps, nothing to hand out');
  assert.equal(pkg.singleAchievement(set, 'missing'), null);
});

test('the app exports every achievement with its picture, description and rarity', () => {
  const game = {
    appid: '367520',
    name: 'Hollow Knight',
    img: { portrait: STEAM_COVER, background: 'file:///C:/cache/bg.jpg', header: 'https://cdn.akamai.steamstatic.com/steam/apps/367520/header.jpg' },
    achievement: {
      list: [
        { name: 'GRUBS', displayName: 'Metamorphosis', description: 'Rescue all of the imprisoned grubs', icon: STEAM_ICON },
        { name: 'BARE', displayName: 'Bare', description: '', icon: 'C:\\cache\\icon.png' },
      ],
    },
  };
  const map = steps.applyEdit({}, game.appid, 'GRUBS', { op: 'add', text: 'Crossroads: 5' }).map;
  const exported = steps.exportGame(map, game, { rarity: { GRUBS: 25.94 } });
  assert.equal(exported.version, 2);
  assert.deepEqual(exported.game, { name: 'Hollow Knight', appid: '367520', cover: STEAM_COVER, hero: game.img.header, achievementCount: 2 });
  assert.deepEqual(exported.achievements[1], { name: 'BARE', displayName: 'Bare', steps: [] }, 'a local path is never exported');
  assert.equal(exported.achievements[0].rarity, 25.9);
  assert.equal(steps.exportGame({}, game), null, 'no steps at all, nothing to share');
  assert.equal(read(JSON.stringify(exported)).ok, true);
});
