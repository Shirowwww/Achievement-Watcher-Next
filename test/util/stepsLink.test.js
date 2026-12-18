'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const { parseStepsLink, planLinkImport } = require(path.join(__dirname, '../../app/util/stepsLink.js'));

const SET = {
  format: 'aw-next-achievement-steps',
  version: 2,
  game: { name: 'Hollow Knight', appid: '367520' },
  achievements: [
    { name: 'ACH_01', displayName: 'Falsehood', steps: ['Reach the Forgotten Crossroads', 'Beat the False Knight'] },
    { name: 'ACH_02', displayName: 'Protected', steps: ['Find four mask shards'] },
    { name: 'ACH_03', displayName: 'Bare', steps: [] },
  ],
};
const TEXT = JSON.stringify(SET);

test('a steps link gives the set slug and the achievement, and nothing else', () => {
  assert.deepStrictEqual(parseStepsLink(['app.exe', 'achievement-watcher://steps/hollow-knight-route']), { slug: 'hollow-knight-route', achievement: '' });
  assert.deepStrictEqual(parseStepsLink(['achievement-watcher://steps/hollow-knight-route/ACH%20%C3%A902/']), { slug: 'hollow-knight-route', achievement: 'ACH é02' });
  assert.deepStrictEqual(parseStepsLink(['ACHIEVEMENT-WATCHER://steps/abc/X?y=1#z']), { slug: 'abc', achievement: 'X' });
});

test('a steps link that names an address or a bad slug is refused', () => {
  for (const value of [
    'achievement-watcher://steps/https://evil.example/set.json',
    'achievement-watcher://steps/https%3A%2F%2Fevil.example%2Fset.json',
    'achievement-watcher://steps/../etc/passwd',
    'achievement-watcher://steps/UPPER',
    'achievement-watcher://steps/-dash',
    'achievement-watcher://steps/a',
    'achievement-watcher://steps/ok-slug/a/b',
    'achievement-watcher://steps/ok-slug/%E0%A4%A',
    'achievement-watcher://steps/ok-slug/line%0Abreak',
    `achievement-watcher://steps/ok-slug/${'x'.repeat(201)}`,
    'achievement-watcher://game/367520',
    'https://example.com/steps/ok-slug',
  ]) {
    assert.strictEqual(parseStepsLink([value]), null, value);
  }
  assert.strictEqual(parseStepsLink(null), null);
});

test('a link import plans the library game, one achievement when named', () => {
  const games = [{ appid: 'other', name: 'Other' }, { appid: '367520', name: 'Hollow Knight' }];
  const whole = planLinkImport({ text: TEXT, games });
  assert.strictEqual(whole.ok, true);
  assert.strictEqual(whole.game.appid, '367520');
  assert.deepStrictEqual([whole.achievements, whole.steps], [2, 3]);
  assert.deepStrictEqual(whole.names, ['Falsehood', 'Protected']);

  const one = planLinkImport({ text: TEXT, achievement: 'ACH_02', games });
  assert.deepStrictEqual([one.achievements, one.steps, one.names], [1, 1, ['Protected']]);
  assert.deepStrictEqual(JSON.parse(one.text).achievements.map((entry) => entry.name), ['ACH_02']);
});

test('a link import finds the game under another source by its title', () => {
  const plan = planLinkImport({ text: TEXT, games: [{ appid: 'gog-1', name: 'Hollow Knight™' }] });
  assert.strictEqual(plan.ok, true);
  assert.strictEqual(plan.game.appid, 'gog-1');
});

test('a link import says why it cannot go ahead', () => {
  assert.deepStrictEqual(planLinkImport({ text: 'not json', games: [] }), { ok: false, error: 'refused' });
  assert.deepStrictEqual(planLinkImport({ text: TEXT, games: [] }), { ok: false, error: 'no-game', gameName: 'Hollow Knight' });
  assert.deepStrictEqual(planLinkImport({ text: TEXT, achievement: 'ACH_03', games: [{ appid: '367520', name: 'x' }] }), { ok: false, error: 'no-achievement', gameName: 'Hollow Knight' });
});
