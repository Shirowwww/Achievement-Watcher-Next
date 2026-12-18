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
  assert.deepEqual(result.game, { name: 'DARK SOULS: REMASTERED', appid: '570940' });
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
  assert.equal(result.achievements, 1, 'an entry with no name or no step is dropped');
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
