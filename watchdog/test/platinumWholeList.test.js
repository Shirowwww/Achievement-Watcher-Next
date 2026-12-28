'use strict';

/*
  "Platinum requires: DLC included" in the popups: an own "all original achievements" one earned at 86
  of 88 pops as an ordinary unlock, and the real 100% gives one platinum popup, live or from a save.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, test } = require('node:test');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-wd-wholelist-'));
process.env.AW_USER_DATA = temp;
after(() => fs.rmSync(temp, { recursive: true, force: true }));
require('../util/userData.js').resetCache();

const index = require('../util/achievementIndex.js');
const { completionOf } = require('../util/completionPopup.js');
const { createUnlockNotify } = require('../notification/notifyOptions.js');
const { platinumLikeForGame, finalCollectAllName } = require('../util/platinumLike.js');
const platinumScope = require('../../app/util/platinumScope.js');
const psnTrophyLink = require('../../app/parser/psnTrophyLinkRead.js');
const soloPlatinum = require('../../app/parser/soloPlatinum.js');
soloPlatinum.setUserDataPath(temp);

const OWN = 'Virtuoso';
const list = [
  ...Array.from({ length: 57 }, (_, i) => ({ name: `BASE_${i}`, displayName: `Base ${i}`, description: 'Score a goal' })),
  { name: OWN, displayName: OWN, description: 'Unlock All Original Achievements' },
  ...Array.from({ length: 30 }, (_, i) => ({ name: `DLC_${i}`, displayName: `Extra ${i}`, description: 'Win a match', category: i < 15 ? 'Set A' : 'Set B' })),
];
const names = list.map((entry) => entry.name);
const without = (...left) => names.filter((name) => !left.includes(name));
const optionsFor = (scope) => ({
  achievement: { lang: 'english', rarityMode: 'trophy' },
  notification: { platinumScope: scope },
});

const linksDir = path.join(temp, 'steam_cache', 'psn', 'links');
fs.mkdirSync(linksDir, { recursive: true });
const TWIN = 'BASE_3';
for (const appid of ['twin-live', 'twin-both', 'twin-save']) {
  const link = { listId: 'NPWR00001_00', trophies: { [TWIN]: { type: 'P' }, DLC_1: { type: 'G' } }, platinum: { name: 'Real', description: 'All' } };
  fs.writeFileSync(path.join(linksDir, `${appid}.json`), JSON.stringify(link));
}

function live(appid, options) {
  const sent = [];
  const notify = createUnlockNotify(async (payload) => void sent.push(payload), { getOptions: () => options, report: () => {} });
  const unlock = (name, earned) => notify({ source: 'epic-official', appid, gameDisplayName: 'Game', achievementName: name, achievementDisplayName: name, completion: completionOf(list, earned) }, {});
  return { unlock, shown: () => sent.map((p) => [p.achievementDisplayName, p.notificationType]), sent };
}

test('live, "DLC included": ordinary at 86 of 88, one platinum at 88', async () => {
  const { unlock, shown } = live('rl', optionsFor('all'));
  await unlock(OWN, without('DLC_1', 'DLC_2'));
  await unlock('DLC_1', without('DLC_2'));
  await unlock('DLC_2', names);
  assert.deepEqual(shown(), [[OWN, undefined], ['DLC_1', undefined], ['DLC_2', undefined], ['Game', 'platinum']]);
});

test('live, the default scope pops it as the platinum, and nothing at 88', async () => {
  const { unlock, shown } = live('rl', optionsFor('base'));
  await unlock(OWN, without('DLC_1', 'DLC_2'));
  await unlock('DLC_2', names);
  assert.deepEqual(shown(), [[OWN, 'platinum'], ['DLC_2', undefined]]);
});

test('live, unlocked together with the last one: one platinum in either order', async () => {
  for (const [order, expected] of [[[OWN, 'DLC_2'], OWN], [['DLC_2', OWN], 'Game']]) {
    const { unlock, shown } = live('rl', optionsFor('all'));
    for (const name of order) await unlock(name, names);
    assert.deepEqual(shown().filter(([, type]) => type === 'platinum'), [[expected, 'platinum']]);
  }
});

test('live, the twin of a PlayStation platinum waits the same way and loses its grade meanwhile', async () => {
  const { unlock, shown, sent } = live('twin-live', optionsFor('all'));
  await unlock(TWIN, without('DLC_1'));
  assert.deepEqual([sent[0].notificationType, sent[0].realPlatinum, sent[0].trophyGrade], [undefined, undefined, undefined]);
  await unlock('DLC_1', names);
  assert.deepEqual(shown(), [[TWIN, undefined], ['DLC_1', undefined], ['Real', 'platinum']]);
  assert.equal(sent[1].trophyGrade, 'gold', 'other grades stay');

  const both = live('twin-both', optionsFor('all'));
  await both.unlock('DLC_1', names);
  await both.unlock(TWIN, names);
  assert.equal(both.sent.filter((p) => p.notificationType === 'platinum' || p.trophyGrade === 'platinum').length, 1);

  const base = live('twin-live', optionsFor('base'));
  await base.unlock(TWIN, without('DLC_1'));
  assert.deepEqual([base.sent[0].notificationType, base.sent[0].trophyGrade], ['platinum', 'platinum']);
});

test('live, a watcher that tells no list (RecompLauncher, RetroAchievements) keeps the twin as the platinum', async () => {
  const sent = [];
  const notify = createUnlockNotify(async (payload) => void sent.push(payload), { getOptions: () => optionsFor('all'), report: () => {} });
  await notify({ source: 'RecompLauncher', appid: 'twin-live', gameDisplayName: 'Game', achievementName: TWIN }, {});
  assert.deepEqual(sent.map((p) => [p.notificationType, p.trophyGrade]), [['platinum', 'platinum']]);
});

test('live, a console trophy without a link keeps its platinum', async () => {
  const sent = [];
  const notify = createUnlockNotify(async (payload) => void sent.push(payload), { getOptions: () => optionsFor('all'), report: () => {} });
  await notify({ appid: 'NPWR9', achievementName: '0', notificationType: 'platinum', realPlatinum: true, trophyGrade: 'platinum' }, {});
  assert.deepEqual([sent[0].notificationType, sent[0].trophyGrade], ['platinum', 'platinum']);
});

test('live, a solo platinum still comes once the rest is done, its own one earned before', async () => {
  soloPlatinum.turnOn('solo', { online: ['DLC_1'], own: [OWN] });
  const { unlock, shown } = live('solo', optionsFor('all'));
  await unlock(OWN, without('DLC_1', 'DLC_2'));
  await unlock('DLC_2', without('DLC_1'));
  assert.deepEqual(shown(), [[OWN, undefined], ['DLC_2', undefined], ['Game', 'platinum']]);
});

// The save-file decisions sit inline in watchdog.js: its own lines run here on real lists.
const source = fs.readFileSync(path.join(__dirname, '..', 'watchdog.js'), 'utf8');
const decide = source.slice(source.indexOf('const psnLink = psnTrophyLink.readLink(game.appid);'), source.indexOf('let platinumLikeShown = false;'));
const finalStart = source.indexOf('const platinumNowUnlocked =');
const finalIf = source.slice(finalStart, source.indexOf('debug.log(`Platinum (100%)', finalStart));

function saveRead(before, now, options, appid = 'save') {
  const scope = {
    self: { options },
    game: { appid, achievement: { list } },
    achievements: names.map((name) => ({ name, Achieved: now.includes(name) })),
    cache: names.map((name) => ({ name, Achieved: before.includes(name) })),
    rarityMap: new Map(),
    ratesComplete: true,
    schemaIndex: index.buildSchemaIndex(list),
    platinumScope, psnTrophyLink, soloPlatinum, platinumLikeForGame, finalCollectAllName,
    requiredCount: index.requiredCount,
    requiredUnlockedCount: index.requiredUnlockedCount,
    freshRequiredUnlocks: index.freshRequiredUnlocks,
  };
  scope.previousIndex = index.buildPreviousAchievementIndex(scope.cache);
  const body = `${decide}
    const fresh = achievements.filter((a) => a.Achieved && !previousIndex.get(a.name).Achieved).map((a) => a.name);
    const own = fresh.filter((name) => [platinumLike, platinumTwin, platinumFinal].includes(name));
    const platinumLikeShown = own.length > 0;
    platinumNewUnlock = fresh.length > 0;
    let whole = false;
    ${finalIf} whole = true; }
    return { own, whole, gradeOf };`;
  return new Function(...Object.keys(scope), body)(...Object.values(scope));
}

test('from a save, "DLC included": ordinary at 86 of 88, one platinum at 88', () => {
  assert.ok(decide.length > 0 && finalIf.length > 0);
  const options = optionsFor('all');
  const early = saveRead(without(OWN, 'DLC_1', 'DLC_2'), without('DLC_1', 'DLC_2'), options);
  assert.deepEqual([early.own, early.whole], [[], false]);
  const last = saveRead(without('DLC_2'), names, options);
  assert.deepEqual([last.own, last.whole], [[], true]);
  const together = saveRead(without(OWN, 'DLC_2'), names, options);
  assert.deepEqual([together.own, together.whole], [[OWN], false]);
});

test('from a save, the default scope is unchanged', () => {
  const options = optionsFor('base');
  const early = saveRead(without(OWN, 'DLC_1', 'DLC_2'), without('DLC_1', 'DLC_2'), options);
  assert.deepEqual([early.own, early.whole], [[OWN], false]);
  const last = saveRead(without('DLC_2'), names, options);
  assert.deepEqual([last.own, last.whole], [[], false]);
});

test('from a save, the twin of a PlayStation platinum loses its grade until the list is done', () => {
  const early = saveRead(without(TWIN, 'DLC_1'), without('DLC_1'), optionsFor('all'), 'twin-save');
  assert.deepEqual([early.own, early.whole, early.gradeOf(TWIN), early.gradeOf('DLC_1')], [[], false, undefined, 'gold']);
  assert.equal(saveRead(without('DLC_1'), names, optionsFor('all'), 'twin-save').whole, true);
  const base = saveRead(without(TWIN, 'DLC_1'), without('DLC_1'), optionsFor('base'), 'twin-save');
  assert.deepEqual([base.own.includes(TWIN), base.gradeOf(TWIN)], [true, 'platinum']);
});
