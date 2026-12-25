'use strict';

/*
  The solo platinum (hugo's idea): per game, the platinum leaves out what needs other people. The tags
  come from the game's Steam release whatever store the copy comes from, and the user can correct them.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');
const { taggedList, tagsForList, needsOthers } = require('../../app/util/achievementTags.js');
const { platinumFilter } = require('../../app/util/platinumScope.js');
const { platinumEarnedAt, calculateTrophyStats } = require('../../app/util/trophyStats.js');
const soloPlatinum = require('../../app/parser/soloPlatinum.js');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-solo-'));
after(() => fs.rmSync(temp, { recursive: true, force: true }));
soloPlatinum.setUserDataPath(temp);

const HUNTERS = [
  { apiName: 'ACH_1', name: 'First Blood', description: 'Win a duel.', tagIds: [3] },
  { apiName: 'ACH_2', name: 'Explorer', description: 'See the map.', tagIds: [] },
  { apiName: 'ACH_3', name: 'Better Together', description: 'Finish a mission with a friend.', tagIds: [2, 10] },
  { apiName: 'ACH_4', name: 'Connected', description: 'Share a photo.', tagIds: [10] },
  { apiName: 'ACH_5', name: 'The End', description: 'Finish the story.', tagIds: [28] },
];
const online = (tags) => [...tags].filter(([, own]) => needsOthers(own)).map(([name]) => name);

test('a list named as Steam names it takes its tags by name', () => {
  const list = [{ name: 'ACH_3', displayName: 'Ensemble' }, { name: 'ACH_9' }];
  assert.deepEqual(online(tagsForList(list, taggedList(HUNTERS), { sameNames: true })), ['ACH_3']);
});

test('the copy of another store is matched on its titles, in English or in its own language', () => {
  const tagged = taggedList(HUNTERS);
  const ubisoft = HUNTERS.map((entry, at) => ({ name: String(at + 1), displayName: entry.name, description: entry.description }));
  assert.deepEqual(online(tagsForList(ubisoft, tagged)), ['3', '4']);

  const french = ['Premier sang', 'Explorateur', 'Mieux à deux', 'Connecté', 'La fin'];
  const steamInFrench = HUNTERS.map((entry, at) => ({ name: entry.apiName, displayName: french[at] }));
  const epic = french.map((displayName, at) => ({ name: `epic-${at}`, displayName }));
  assert.deepEqual(online(tagsForList(epic, tagged)), [], 'nothing to match the French titles on');
  assert.deepEqual(online(tagsForList(epic, tagged, { localizedList: steamInFrench })), ['epic-2', 'epic-3']);
});

test('another game sharing a title or two, and a game nobody tagged, get no tag', () => {
  const other = [{ name: 'a', displayName: 'Better Together' }, { name: 'b', displayName: 'Only here' }, { name: 'c', displayName: 'Here too' }];
  assert.equal(tagsForList(other, taggedList(HUNTERS)).size, 0);
  assert.equal(taggedList([{ apiName: 'X', name: 'X', tagIds: [] }]), null);
  assert.equal(tagsForList(other, null).size, 0);
});

const list = [
  { name: 'A', Achieved: 1, UnlockTime: 10 },
  { name: 'B', Achieved: 1, UnlockTime: 30 },
  { name: 'PVP', Achieved: 0 },
  { name: 'DLC', category: 'Episode 1', Achieved: 0 },
];
const aside = new Set(['PVP']);
const kept = (filter) => list.filter(filter).map((entry) => entry.name);

test('the solo platinum leaves the online achievements out, on top of the DLC choice', () => {
  assert.deepEqual(kept(platinumFilter(list, { aside })), ['A', 'B']);
  assert.deepEqual(kept(platinumFilter(list, { aside, scope: 'all' })), ['A', 'B', 'DLC']);
  assert.equal(platinumFilter(list.slice(0, 2), { aside }), null, 'nothing online in the list');
  assert.equal(platinumFilter([{ name: 'PVP' }], { aside }), null, 'a game played only with others keeps its platinum');
});

test('the profile counts a solo platinum, even when the game has a platinum trophy still out of reach', () => {
  const game = { appid: '1', installed: true, achievement: { total: 5, unlocked: 2, list: [...list, { name: 'PLAT', type: 'P', Achieved: 0 }] } };
  const out = new Set(['PVP', 'PLAT']);
  assert.equal(platinumEarnedAt(game), null);
  assert.equal(platinumEarnedAt(game, null, undefined, out), 30);
  assert.equal(calculateTrophyStats([game]).platinum, 0);
  assert.equal(calculateTrophyStats([game], { asideOf: () => out }).platinum, 1);
});

test('the choice holds per game, for the Steam id the Watchdog may use too, and keeps the corrections', () => {
  soloPlatinum.turnOn('GOG7', { steamappid: '700', online: ['Pvp', 'Photo'], own: ['ALL'] });
  soloPlatinum.setUserDataPath(temp);
  assert.equal(soloPlatinum.asideFor('OTHER'), null);
  for (const read of [soloPlatinum.asideFor('GOG7'), soloPlatinum.asideFor('700'), soloPlatinum.asideFor('manual-1', '700')]) {
    assert.deepEqual(['PVP', 'ALL', 'A'].map(read.has), [true, true, false]);
  }

  soloPlatinum.mark('GOG7', 'Photo', false);
  soloPlatinum.mark('GOG7', 'A', true);
  assert.equal(soloPlatinum.refresh('GOG7', { steamappid: '700', online: ['Photo', 'Pvp'], own: ['ALL'] }), false);
  assert.equal(soloPlatinum.refresh('GOG7', { steamappid: '700', online: ['Pvp', 'Photo', 'New'], own: ['ALL'] }), true);
  const corrected = soloPlatinum.asideFor('GOG7');
  assert.deepEqual(['Pvp', 'New', 'A', 'Photo'].map(corrected.has), [true, true, true, false]);

  soloPlatinum.turnOff('GOG7');
  assert.equal(soloPlatinum.asideFor('GOG7'), null);
  assert.equal(soloPlatinum.asideFor('700'), null);
  assert.equal(soloPlatinum.refresh('GOG7', { online: ['Pvp'] }), false, 'an off game stays off');
});

test('on a game nobody tagged, the first correction turns the choice on and removing it forgets the game', () => {
  soloPlatinum.mark('PS1', 'COOP', true, { own: ['PLAT'] });
  assert.equal(soloPlatinum.isOn('PS1'), true);
  assert.equal(soloPlatinum.asideFor('PS1').has('COOP'), true);
  soloPlatinum.mark('PS1', 'COOP', false);
  assert.equal(soloPlatinum.hasRecord('PS1'), false);
});

test('a lookup that finds nothing, offline for one, keeps the online names already known', () => {
  soloPlatinum.turnOn('UBI1', { steamappid: '900', online: ['Pvp'], own: [] });
  assert.equal(soloPlatinum.refresh('UBI1', { steamappid: '900', online: [], own: [] }), false);
  assert.equal(soloPlatinum.asideFor('UBI1')?.has('Pvp'), true);

  soloPlatinum.mark('UBI1', 'Coop', true);
  soloPlatinum.turnOff('UBI1');
  soloPlatinum.turnOn('UBI1', { online: [], own: [] });
  assert.deepEqual(['Pvp', 'Coop'].map(soloPlatinum.asideFor('UBI1').has), [true, true]);
  assert.equal(soloPlatinum.asideFor('900')?.has('Pvp'), true);
});
