'use strict';

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-wd-completion-'));
process.env.AW_USER_DATA = temp;
after(() => fs.rmSync(temp, { recursive: true, force: true }));

const { resetCache } = require('../util/userData.js');
resetCache();
const { completionRate, platinumPopup, withCompletionPopup } = require('../util/completionPopup.js');

const linksDir = path.join(temp, 'steam_cache', 'psn', 'links');
fs.mkdirSync(linksDir, { recursive: true });
const writeLink = (appid, link) => fs.writeFileSync(path.join(linksDir, `${appid}.json`), JSON.stringify(link));

const options = { achievement: { lang: 'english' }, notification: {} };
const unlock = (appid, completion, extra = {}) => ({
  source: 'Xenia Emulator',
  appid,
  gameDisplayName: 'Game',
  achievementName: '1',
  achievementDisplayName: 'First',
  icon: 'icon.png',
  time: 100,
  completion,
  ...extra,
});

function wrapped(opts = options) {
  const sent = [];
  const notify = withCompletionPopup(async (payload) => void sent.push(payload), () => opts);
  return { sent, notify };
}

test('the platinum popup follows the unlock that completes the game, once per game', async () => {
  const { sent, notify } = wrapped();
  await notify(unlock('G1', { unlocked: 2, total: 3 }));
  assert.equal(sent.length, 1, 'nothing below 100%');

  await notify(unlock('G1', { unlocked: 3, total: 3 }));
  assert.equal(sent.length, 3);
  assert.equal(sent[2].notificationType, 'platinum');
  assert.equal(sent[2].appid, 'G1');
  assert.equal(sent[2].achievementDisplayName, 'Game');

  await notify(unlock('G1', { unlocked: 3, total: 3 }));
  assert.equal(sent.length, 4, 'a second unlock of the same finished game adds no second popup');

  await notify(unlock('G2', { unlocked: 1, total: 1 }));
  assert.equal(sent.length, 6, 'another game gets its own');
});

test('a 100% platinum shows the game icon, not the icon of the last unlock (#204)', async () => {
  const sent = [];
  const notify = withCompletionPopup(async (payload) => void sent.push(payload), () => options);
  await notify(unlock('G7', { unlocked: 1, total: 1 }, { gameIcon: 'game.png' }));
  assert.equal(sent[1].notificationType, 'platinum');
  assert.equal(sent[1].icon, 'game.png');
  await notify(unlock('G8', { unlocked: 1, total: 1 }));
  assert.equal(sent[3].icon, 'icon.png', 'without a game icon the unlock icon still fills the popup');
});

test('the platinum popup keeps the screenshot souvenir options of the unlock (#204)', async () => {
  const calls = [];
  const notify = withCompletionPopup(async (payload, opts) => void calls.push(opts), () => options);
  const souvenir = { screenshot: true, dir: 'shots' };
  await notify(unlock('G9', { unlocked: 1, total: 1 }), { toast: {}, souvenir });
  assert.equal(calls[1].souvenir, souvenir);
});

test('a payload without completion, or with an empty list, never pops', async () => {
  const { sent, notify } = wrapped();
  await notify(unlock('G3', undefined));
  await notify(unlock('G3', { unlocked: 0, total: 0 }));
  assert.equal(sent.length, 2);
});

test('the popup is off when the platinum option is false', async () => {
  const { sent, notify } = wrapped({ ...options, notification: { platinum: false } });
  await notify(unlock('G4', { unlocked: 2, total: 2 }));
  assert.equal(sent.length, 1);
  assert.equal(platinumPopup({ notification: { platinum: false } }, unlock('G4', { unlocked: 2, total: 2 })), null);
});

test('the completion field of an unlock is not forwarded to notify', async () => {
  const { sent, notify } = wrapped();
  await notify(unlock('G5', { unlocked: 1, total: 2 }));
  await notify(unlock('G5', { unlocked: 2, total: 2 }));
  for (const payload of sent) assert.equal('completion' in payload, false);
});

test('a linked PlayStation platinum gives its real name, description and icon', async () => {
  writeLink('G6', { listId: 'NPWR00006_00', trophies: { 1: { type: 'G' } }, platinum: { name: 'Roi', description: 'Tout fait', icon: 'https://img/p.png' } });
  const { sent, notify } = wrapped();
  await notify(unlock('G6', { unlocked: 2, total: 2 }));
  assert.equal(sent.length, 2);
  assert.equal(sent[1].notificationType, 'platinum');
  assert.equal(sent[1].achievementDisplayName, 'Roi');
  assert.equal(sent[1].achievementDescription, 'Tout fait');
  assert.equal(sent[1].icon, 'https://img/p.png');
  // A theme that draws its own 100% picture steps aside for the real trophy.
  assert.equal(sent[1].realPlatinum, true);
});

test('a completion with no PlayStation list is not marked as a real platinum', async () => {
  const { sent, notify } = wrapped();
  await notify(unlock('G8', { unlocked: 1, total: 1 }));
  assert.equal(sent[1].notificationType, 'platinum');
  assert.equal(sent[1].realPlatinum, false);
});

test('a list whose own trophy is the platinum gives no second popup', async () => {
  writeLink('G7', { listId: 'NPWR00007_00', trophies: { 1: { type: 'G' }, 9: { type: 'P' } }, platinum: { name: 'Roi', description: 'Tout' } });
  const { sent, notify } = wrapped();
  await notify(unlock('G7', { unlocked: 2, total: 2 }));
  assert.equal(sent.length, 1);
});

// The live sources follow the rules a save-file game follows (util/platinumLike.js, platinumScope.js).
const { completionOf } = require('../util/completionPopup.js');
const gogList = [
  { name: 'A', displayName: 'First steps', description: 'Finish the tutorial' },
  { name: 'B', displayName: 'Hero', description: 'Beat the game' },
  { name: 'ALL', displayName: 'Completionist', description: 'Unlock all other achievements' },
];

test("a game's own platinum achievement pops as the platinum, and no 100% popup follows", async () => {
  const { sent, notify } = wrapped();
  await notify(unlock('G9', completionOf(gogList, ['A', 'B', 'ALL']), { achievementName: 'ALL', achievementDisplayName: 'Completionist' }));
  assert.equal(sent.length, 1, 'one popup, not the unlock plus a 100% one');
  assert.equal(sent[0].notificationType, 'platinum');
  assert.equal(sent[0].achievementDisplayName, 'Completionist');
  // The last ordinary unlock of a game that has its own platinum pops nothing more either.
  await notify(unlock('G10', completionOf(gogList, ['A', 'B', 'ALL']), { achievementName: 'B' }));
  assert.equal(sent.length, 2);
  assert.equal(sent[1].notificationType, undefined);
});

test('with the platinum popup off, the own platinum is an ordinary unlock', async () => {
  const { sent, notify } = wrapped({ ...options, notification: { platinum: false } });
  await notify(unlock('G11', completionOf(gogList, ['A', 'B', 'ALL']), { achievementName: 'ALL' }));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].notificationType, undefined);
});

test('the platinum waits for the base game by default, and for everything when asked', async () => {
  const list = [{ name: 'A' }, { name: 'B' }, { name: 'DLC', category: 'Episode 1' }];
  const base = wrapped();
  await base.notify(unlock('G12', completionOf(list, ['A', 'B']), { achievementName: 'B' }));
  assert.equal(base.sent.length, 2, 'the base game is done: platinum');
  assert.equal(base.sent[1].notificationType, 'platinum');
  // A later DLC unlock is no platinum, even in a new session.
  const later = wrapped();
  await later.notify(unlock('G12', completionOf(list, ['A', 'B', 'DLC']), { achievementName: 'DLC' }));
  assert.equal(later.sent.length, 1);

  const all = wrapped({ ...options, notification: { platinumScope: 'all' } });
  await all.notify(unlock('G13', completionOf(list, ['A', 'B']), { achievementName: 'B' }));
  assert.equal(all.sent.length, 1, 'DLC included: not yet');
  await all.notify(unlock('G13', completionOf(list, ['A', 'B', 'DLC']), { achievementName: 'DLC' }));
  assert.equal(all.sent.length, 3);
});

test('an unlock of a DLC tells its name and how far that DLC is', async () => {
  const { sent, notify } = wrapped();
  const list = [
    { name: 'A', category: '' },
    { name: 'B', category: 'Night City' },
    { name: 'C', category: 'Night City' },
    { name: 'D', category: 'Night City', removed: true },
    { name: 'E', category: 'Arena' },
  ];
  await notify(unlock('G14', completionOf(list, ['A', 'B']), { achievementName: 'B' }));
  await notify(unlock('G15', completionOf(list, ['A']), { achievementName: 'A' }));
  assert.deepEqual(sent[0].dlcSet, { name: 'Night City', unlocked: 1, total: 2 });
  assert.equal('dlcSet' in sent[1], false, 'the base game');
});

test('completionOf counts what the list knows and keeps each entry', () => {
  const completion = completionOf([{ name: 1 }, { name: 'B' }, null], ['1', 'X']);
  assert.equal(completion.unlocked, 1);
  assert.equal(completion.total, 2);
  assert.deepEqual(completion.achievements.map((a) => [a.name, a.earned]), [['1', true], ['B', false]]);
});

test('every live unlock carries the game progress the enlarged popup draws, counted like the platinum', async () => {
  const { sent, notify } = wrapped();
  const list = [
    { name: '1', earned: true },
    { name: '2', earned: false },
    { name: 'dlc', earned: true, category: 'dlc' },
  ];
  await notify(unlock('G9', { unlocked: 2, total: 3, achievements: list }));
  assert.deepEqual(sent[0].gameProgress, { unlocked: 1, total: 2 }, 'the base game, as the platinum waits for it');
  assert.equal('completion' in sent[0], false);

  await notify(unlock('G10', { unlocked: 4, total: 9 }));
  assert.deepEqual(sent[1].gameProgress, { unlocked: 4, total: 9 }, 'a watcher that only counts');

  await notify(unlock('G11', { unlocked: 1, total: 1 }));
  assert.deepEqual(
    sent.slice(2).map((payload) => [payload.notificationType || 'unlock', payload.gameProgress]),
    [
      ['unlock', { unlocked: 1, total: 1 }],
      ['platinum', { unlocked: 1, total: 1 }],
    ]
  );

  await notify(unlock('G12', { unlocked: 0, total: 0 }));
  assert.equal(sent[4].gameProgress, undefined, 'no bar for a game without a list');
  await notify(unlock('G13', { unlocked: 1, total: 4 }, { gameProgress: { unlocked: 3, total: 5 } }));
  assert.deepEqual(sent[5].gameProgress, { unlocked: 3, total: 5 }, 'a watcher that tells its own keeps it');
});

// A PlayStation port's "collect all" achievement, worded so only its place as the last unlock tells.
const portList = [
  { name: 'NEW_ACHIEVEMENT_1_0', displayName: 'The Bear and the Wolf', description: 'Collect all Trophies' },
  { name: 'NEW_ACHIEVEMENT_1_2', displayName: 'The Librarian', description: 'Collect all of the Books' },
  { name: 'NEW_ACHIEVEMENT_1_3', displayName: 'The Curator', description: 'Collect all of the Artifacts' },
];

test('a collect-all achievement that completes the game pops alone, as the platinum', async () => {
  const { sent, notify } = wrapped();
  const platinum = { achievementName: 'NEW_ACHIEVEMENT_1_0', achievementDisplayName: 'The Bear and the Wolf', icon: 'bear.png' };
  await notify(unlock('P1', completionOf(portList, ['NEW_ACHIEVEMENT_1_0', 'NEW_ACHIEVEMENT_1_2']), platinum));
  assert.equal(sent[0].notificationType, undefined, 'earned before the rest: an ordinary unlock');

  const done = wrapped();
  await done.notify(unlock('P2', completionOf(portList, portList.map((a) => a.name)), platinum));
  assert.equal(done.sent.length, 1);
  assert.equal(done.sent[0].notificationType, 'platinum');
  assert.equal(done.sent[0].realPlatinum, true);
  assert.equal(done.sent[0].achievementDisplayName, 'The Bear and the Wolf');
  assert.equal(done.sent[0].icon, 'bear.png');
  // Another unlock of the same read adds no 100% popup.
  await done.notify(unlock('P2', completionOf(portList, portList.map((a) => a.name)), { achievementName: 'NEW_ACHIEVEMENT_1_3' }));
  assert.deepEqual(done.sent.map((p) => p.notificationType), ['platinum', undefined]);

  const off = wrapped({ ...options, notification: { platinum: false } });
  await off.notify(unlock('P3', completionOf(portList, portList.map((a) => a.name)), platinum));
  assert.deepEqual(off.sent.map((p) => p.notificationType), [undefined], 'platinum popup off: the plain unlock, as before');
});

test('the last unlock of a game whose final one is a collection keeps the 100% popup', async () => {
  const { sent, notify } = wrapped();
  const list = [{ name: 'A', description: 'Beat the game' }, { name: 'L', displayName: 'Tourist', description: 'Collect all Landmark collectibles' }];
  await notify(unlock('P4', completionOf(list, ['A', 'L']), { achievementName: 'L', achievementDisplayName: 'Tourist' }));
  assert.deepEqual(sent.map((p) => [p.notificationType, p.achievementDisplayName]), [[undefined, 'Tourist'], ['platinum', 'Game']]);
});

const soloPlatinum = require('../../app/parser/soloPlatinum.js');
soloPlatinum.setUserDataPath(temp);

test('a solo platinum pops without the online achievements, nor the one that asks for them all', async () => {
  const list = [{ name: 'A' }, { name: 'B' }, { name: 'PVP' }, { name: 'ALL', displayName: 'Completionist', description: 'Unlock all other achievements' }];
  soloPlatinum.turnOn('S1', { online: ['PVP'], own: ['ALL'] });
  const { sent, notify } = wrapped();
  await notify(unlock('S1', completionOf(list, ['A']), { achievementName: 'A' }));
  assert.deepEqual(sent.map((popup) => popup.gameProgress), [{ unlocked: 1, total: 2 }]);
  await notify(unlock('S1', completionOf(list, ['A', 'B']), { achievementName: 'B' }));
  assert.equal(sent.length, 3);
  assert.equal(sent[2].notificationType, 'platinum');
  assert.equal(sent[2].realPlatinum, false);
  assert.match(sent[2].achievementDescription, /solo/i);

  soloPlatinum.turnOff('S1');
  const back = wrapped();
  await back.notify(unlock('S1', completionOf(list, ['A', 'B']), { achievementName: 'B' }));
  assert.equal(back.sent.length, 1, 'turned off, the platinum waits for everything again');
});

const rated = (name, rarityPct, extra = {}) => ({ name, displayName: name, rarityPct, earned: true, ...extra });

test('the 100% popup tells the rate of the rarest achievement it waited for, without being a rare unlock', () => {
  const achievements = [rated('1', 40), rated('2', 3.26), rated('3', null), rated('DLC', 0.4, { category: 'DLC' })];
  const popup = platinumPopup(options, unlock('R1', { unlocked: 4, total: 4, achievements }, { achievementName: '2' }));
  assert.equal(popup.unlockRate, 3.3, 'the DLC is no part of it');
  assert.equal(popup.rarityPercent, undefined);

  const epic = [{ name: '1', rarity: 12.5, earned: true }, { name: '2', rarity: 61, earned: true }];
  assert.equal(platinumPopup(options, unlock('R2', { unlocked: 2, total: 2, achievements: epic })).unlockRate, 12.5);
});

test('a game whose rates are unknown tells none', () => {
  const achievements = [{ name: '1', earned: true }, rated('2', '')];
  assert.equal(platinumPopup(options, unlock('R3', { unlocked: 2, total: 2, achievements })).unlockRate, null);
  assert.equal(platinumPopup(options, unlock('R4', { unlocked: 2, total: 2 })).unlockRate, null);
});

test('a real PlayStation platinum tells the rate its achievement page shows', () => {
  const { derivedPlatinumRate } = require('../../app/util/platinumRate.js');
  const link = { listId: 'NPWR1', trophies: { 1: { type: 'B' }, 2: { type: 'G' }, 3: { type: 'B', group: 'DLC' } }, platinum: { name: 'Platinum' } };
  const rates = new Map([['1', 30], ['2', 2.5], ['3', 0.9]]);
  const list = [...rates.keys()].map((name) => ({ name }));
  const shown = completionRate(list, (achievement) => rates.get(achievement.name), { link, appid: 'R5' });
  const page = derivedPlatinumRate(rates, { isDlc: (name) => name === '3', seed: 'R5' });
  assert.ok(shown < 2.5);
  assert.equal(shown, Math.round(page * 10) / 10);
});
