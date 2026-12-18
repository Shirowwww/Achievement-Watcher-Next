'use strict';

// The steps gallery game by game: sets grouped under their game, achievements merged across
// authors with one version each, and what the moderator's announcement says is new.
const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..', '..');
const { listGames, gameDetail, coverageOf, gameFileKey } = require(path.join(root, 'tools', 'gallery', 'steps-games.js'));

const COVER = 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/367520/library_600x900.jpg';

function item(slug, { by = '', downloads = 0, added = '2026-12-01', appid = '367520', name = 'Hollow Knight', cover, count, achievements }) {
  const steps = achievements.reduce((sum, entry) => sum + entry.steps.length, 0);
  return {
    entry: { slug, name: `${slug} notes`, by, downloads, added, game: { name, appid }, achievements: achievements.filter((a) => a.steps.length).length, steps, file: { path: `https://g.invalid/api/steps/${slug}.steps.json` } },
    set: { format: 'aw-next-achievement-steps', version: 2, game: { name, appid, ...(cover ? { cover } : {}), ...(count ? { achievementCount: count } : {}) }, achievements },
  };
}

const grubs = (steps, extra = {}) => ({ name: 'GRUBS', displayName: 'Metamorphosis', steps, ...extra });

const items = [
  item('oldfox-hk', { by: 'oldfox', downloads: 800, cover: COVER, count: 63, achievements: [grubs(['a', 'b'], { icon: 'https://cdn.cloudflare.steamstatic.com/i.jpg', rarity: 25.9 }), { name: 'BARE', displayName: 'Bare', steps: [] }] }),
  item('mira-hk', { by: 'Mira', downloads: 300, achievements: [grubs(['c']), { name: 'HUNTER', displayName: 'True Hunter', steps: ['d'] }] }),
  item('oldfox-hk-old', { by: 'OldFox', downloads: 5, achievements: [grubs(['old'])] }),
  // The same game read from GOG: another id, the same title.
  item('gog-hk', { by: 'lantern', downloads: 40, appid: 'gog-1308320804', name: 'HOLLOW KNIGHT', achievements: [{ name: 'gog_grubs', displayName: 'Metamorphosis', steps: ['e'] }] }),
  item('er', { by: 'Tarnished', downloads: 10, appid: '1245620', name: 'ELDEN RING', achievements: [{ name: 'ACH00', displayName: 'Elden Ring', steps: ['x'] }] }),
];

test('sets are grouped by game, under its Steam id, the most downloaded game first', () => {
  const games = listGames(items);
  assert.deepEqual(
    games.map((game) => [game.appid, game.name, game.sets, game.authors]),
    [
      ['367520', 'Hollow Knight', 4, 3],
      ['1245620', 'ELDEN RING', 1, 1],
    ]
  );
  const [hk] = games;
  assert.equal(hk.cover, COVER);
  assert.equal(hk.achievements, 63, 'the total the file states wins over the ones listed');
  assert.equal(hk.withSteps, 2);
  assert.equal(hk.downloads, 1145);
  assert.deepEqual(hk.ids.sort(), ['367520', 'gog-1308320804']);
});

test('a game page merges the authors, one version each, the most downloaded first', () => {
  const detail = gameDetail(items, 'gog-1308320804');
  assert.equal(detail.game.appid, '367520', 'any of its ids finds the game');
  const metamorphosis = detail.achievements.find((achievement) => achievement.name === 'GRUBS');
  assert.deepEqual(
    metamorphosis.versions.map((version) => [version.by, version.slug, version.steps.length]),
    [
      ['oldfox', 'oldfox-hk', 2],
      ['Mira', 'mira-hk', 1],
      ['lantern', 'gog-hk', 1],
    ],
    "OldFox's older set is the same author and gives way; the GOG id is matched by name"
  );
  assert.equal(metamorphosis.rarity, 25.9);
  assert.equal(metamorphosis.versions[0].achievement, 'GRUBS');
  assert.equal(detail.achievements.find((achievement) => achievement.name === 'BARE').versions.length, 0, 'achievements without steps are listed too');
  assert.equal(detail.files.length, 4);
  assert.equal(gameDetail(items, 'nope'), null);
  assert.equal(gameDetail(items, ''), null);
});

test('what the gallery holds for a game tells a new achievement from a covered one', () => {
  const known = coverageOf(items, { name: 'Hollow Knight', appid: '367520' });
  assert.equal(known.authors, 3);
  assert.ok(known.covered.has('GRUBS'));
  assert.ok(known.covered.has('true hunter'));
  assert.ok(!known.covered.has('BARE'));
  assert.equal(coverageOf(items, { name: 'Silksong', appid: '1030300' }), null);
});

test('broken items are skipped and an id becomes a safe file name', () => {
  assert.deepEqual(listGames([null, { entry: {}, set: null }, ...items.slice(4)]).length, 1);
  assert.equal(gameFileKey('uplay:12.3/..'), 'uplay_12_3___');
});
