'use strict';

/*
  A game reaching 100% through its own "collect all" achievement, replayed from the save a live
  watcher reads to the payload the toaster gets: one platinum popup, with that achievement's name,
  text and icon, not a normal popup followed by the 100% one. Every list here is synthetic.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-collectall-'));
process.env.AW_USER_DATA = temp;
fs.mkdirSync(path.join(temp, 'logs'), { recursive: true });

const { resetCache } = require('../util/userData.js');
resetCache();
const watcher = require('../console/remedyEpicWatch.js');
const { createUnlockNotify } = require('../notification/notifyOptions.js');
const { finalCollectAllName } = require('../util/platinumLike.js');

test.after(() => {
  watcher.stop();
  fs.rmSync(temp, { recursive: true, force: true });
});

const options = {
  achievement: { lang: 'english' },
  achievement_source: { steamEmu: true },
  notification: { notify: true, rumble: false },
  notification_transport: { mode: 'toast', websocket: false, winRT: true, balloon: false },
  notification_toast: { customToastAudio: '0', groupToast: false },
};

// Remedy's data.chunk: an 8-byte header, then one 16-byte record per achievement in schema order.
function writeChunk(file, earnedPositions, count) {
  const buffer = Buffer.alloc(8 + count * 16);
  buffer.writeUInt32LE(1, 0);
  buffer.writeUInt32LE(count, 4);
  for (let index = 0; index < count; index++) {
    const at = 8 + index * 16;
    buffer.writeUInt32LE(2, at);
    buffer.writeUInt32LE(100 + index, at + 4);
    buffer.writeUInt32LE(earnedPositions.includes(index + 1) ? 1 : 0, at + 8);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buffer);
}

// Worded like God of War Ragnarok's: only its place as the last unlock and first entry tells.
const list = [
  { name: '1', displayName: 'Dedicated', description: 'Collect all Trophies', icon: 'dedicated.png' },
  { name: '2', displayName: 'Tourist', description: 'Collect all Landmark collectibles', icon: 'tourist.png' },
  { name: '3', displayName: 'Hero', description: 'Beat the game', icon: 'hero.png' },
];

function replay(getOptions) {
  const sent = [];
  const notify = createUnlockNotify(async (payload) => void sent.push(payload), { getOptions, report: () => {} });
  return { sent, ctx: { options: getOptions(), notify } };
}

test('a game completed by its collect-all achievement gets one platinum popup with its name and icon', async () => {
  const file = path.join(temp, 'Remedy', 'AlanWake2', 'account-a', 'achievements', 'data.chunk');
  const { sent, ctx } = replay(() => options);
  watcher._internal.primeSchema(list);
  writeChunk(file, [], 3);
  await watcher._internal.handleChange(ctx, [file]);

  writeChunk(file, [2, 3], 3);
  await watcher._internal.handleChange(ctx, [file]);
  assert.deepEqual(sent.map((p) => [p.achievementDisplayName, p.notificationType]), [['Tourist', undefined], ['Hero', undefined]]);

  writeChunk(file, [1, 2, 3], 3);
  await watcher._internal.handleChange(ctx, [file]);
  const last = sent.slice(2);
  assert.equal(last.length, 1, 'one popup, not the unlock plus a 100% one');
  assert.equal(last[0].notificationType, 'platinum');
  assert.equal(last[0].realPlatinum, true, 'a SAN theme keeps its name and text');
  assert.equal(last[0].achievementDisplayName, 'Dedicated');
  assert.equal(last[0].achievementDescription, 'Collect all Trophies');
  assert.equal(last[0].icon, 'dedicated.png');
  assert.deepEqual(last[0].gameProgress, { unlocked: 3, total: 3 });
});

test('with the platinum popup off, the same replay shows a plain unlock and nothing more', async () => {
  const file = path.join(temp, 'Remedy', 'AlanWake2', 'account-b', 'achievements', 'data.chunk');
  const off = { ...options, notification: { ...options.notification, platinum: false } };
  const { sent, ctx } = replay(() => off);
  const longer = [...list, { name: '4', displayName: 'Completionist', description: 'Collect all Achievements' }, { name: '5', displayName: 'Five' }];
  watcher._internal.primeSchema(longer);
  writeChunk(file, [1, 2, 3, 5], 5);
  await watcher._internal.handleChange(ctx, [file]);
  sent.length = 0;
  writeChunk(file, [1, 2, 3, 4, 5], 5);
  await watcher._internal.handleChange(ctx, [file]);
  assert.deepEqual(sent.map((p) => [p.achievementDisplayName, p.notificationType]), [['Completionist', undefined]]);
});

test('a save-file game in French finds its collect-all through the cached English list', () => {
  const english = [{ name: 'PlatinumTrophy', displayName: 'Dedicated', description: 'Collect all Achievements' }, { name: 'B', description: 'Beat it' }];
  const dir = path.join(temp, 'steam_cache', 'schema', 'english');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '2651280.db'), JSON.stringify({ achievement: { list: english } }));
  const french = [{ name: 'PlatinumTrophy', displayName: 'Dévoué', description: 'Récupérez toutes les récompenses' }, { name: 'B', description: 'Finir' }];
  const game = { appid: '2651280', achievement: { list: french } };
  assert.equal(finalCollectAllName(game, [french[0]], 'french'), 'PlatinumTrophy');
  assert.equal(finalCollectAllName(game, [french[1]], 'french'), null, 'another final unlock keeps the 100% popup');
  assert.equal(finalCollectAllName({ ...game, appid: '999' }, [french[0]], 'french'), null, 'no English copy, no French cue: nothing');
});
