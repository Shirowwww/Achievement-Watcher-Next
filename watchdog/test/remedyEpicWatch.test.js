'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// The baseline and the log both live under the user-data folder: keep them in a sandbox.
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-remedyepicwatch-'));
process.env.AW_USER_DATA = temp;
fs.mkdirSync(path.join(temp, 'logs'), { recursive: true });

const watcher = require('../console/remedyEpicWatch.js');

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
function writeChunk(file, earnedPositions, count = 3) {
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

test('Remedy live watcher seeds the first observation without fresh unlocks', () => {
  const result = watcher._internal.diffUnlocked(null, {
    11: { Achieved: true, UnlockTime: 0 },
  });
  assert.equal(result.firstObservation, true);
  assert.deepEqual(result.fresh, []);
  assert.deepEqual(result.unlocked, ['11']);
});

test('Remedy live watcher reports only IDs absent from the prior baseline', () => {
  const result = watcher._internal.diffUnlocked(
    { unlocked: ['3', '11'] },
    {
      3: { Achieved: true, UnlockTime: 0 },
      11: { Achieved: true, UnlockTime: 0 },
      66: { Achieved: true, UnlockTime: 0 },
    }
  );
  assert.equal(result.firstObservation, false);
  assert.deepEqual(result.unlocked, ['3', '11', '66']);
  assert.deepEqual(result.fresh, ['66']);
});

// Compared one by one against one baseline, each account's file undid the other's and its unlocks
// were announced again at every write.
test('two Remedy accounts are read together, so neither announces the other again', async () => {
  const root = path.join(temp, 'Remedy', 'AlanWake2');
  const first = path.join(root, 'account-a', 'achievements', 'data.chunk');
  const second = path.join(root, 'account-b', 'achievements', 'data.chunk');
  writeChunk(first, [1]);
  writeChunk(second, []);
  const sent = [];
  const ctx = { options, notify: async (unlock) => sent.push(unlock.achievementName) };
  watcher._internal.primeSchema([
    { name: '1', displayName: 'One' },
    { name: '2', displayName: 'Two' },
    { name: '3', displayName: 'Three' },
  ]);

  await watcher._internal.handleChange(ctx, [first, second]);
  assert.deepEqual(sent, [], 'the first read is the baseline');

  writeChunk(first, [1, 2]);
  await watcher._internal.handleChange(ctx, [first, second]);
  writeChunk(second, [3]);
  await watcher._internal.handleChange(ctx, [first, second]);
  await watcher._internal.handleChange(ctx, [first, second]);
  assert.deepEqual(sent, ['2', '3']);
});

test('an unlock the Epic schema cannot name yet is announced once the schema loads', async () => {
  const file = path.join(temp, 'Remedy', 'AlanWake2', 'account-c', 'achievements', 'data.chunk');
  const sent = [];
  const ctx = { options, notify: async (unlock) => sent.push(unlock.achievementName) };
  writeChunk(file, [1, 2, 3], 4);
  watcher._internal.primeSchema(['1', '2', '3'].map((name) => ({ name, displayName: name })));
  await watcher._internal.handleChange(ctx, [file]);
  sent.length = 0;

  writeChunk(file, [1, 2, 3, 4], 4);
  watcher._internal.primeSchema([]);
  await watcher._internal.handleChange(ctx, [file]);
  assert.deepEqual(sent, [], 'nothing to name it with');

  watcher._internal.primeSchema(['1', '2', '3', '4'].map((name) => ({ name, displayName: name })));
  await watcher._internal.handleChange(ctx, [file]);
  assert.deepEqual(sent, ['4']);
});

test('the watch follows the switch that lists RUNE Epic installs, and waits for a missing folder', async () => {
  const root = path.join(temp, 'Later', 'Remedy', 'AlanWake2');
  fs.mkdirSync(path.join(temp, 'Later'), { recursive: true });
  const notify = async () => {};

  await watcher.start({ options: { ...options, achievement_source: { steamEmu: false } }, notify }, [root]);
  assert.equal(watcher._internal.watchCount(), 0, 'off with the Steam emulators switch');

  await watcher.start({ options, notify }, [root]);
  assert.equal(watcher._internal.watchCount(), 1, 'one wait on the nearest existing folder');
  watcher.stop();
  assert.equal(watcher._internal.watchCount(), 0);
});
