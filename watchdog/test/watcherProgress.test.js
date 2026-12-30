'use strict';

/*
  A counter a live watcher reads: what it held at the first look is no news, a move reaches the
  library whatever the settings say, and the popup follows them (switched off, muted game, step).
*/

const assert = require('node:assert/strict');
const test = require('node:test');

const { MAX_POPUPS_PER_CHANGE, createProgressTracker, createProgressNotify } = require('../util/watcherProgress.js');

const counter = (id, current, max = 100) => ({ id, current, max });
const schema = {
  name: 'Synthetic Game',
  img: {},
  achievement: { list: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ name: id, displayName: `Name ${id}`, description: `Text ${id}` })) },
};

function setup({ notification = {}, muted = false } = {}) {
  const popups = [];
  const reports = [];
  const options = {
    achievement: { lang: 'english' },
    notification: { notify: true, notifyOnProgress: true, progressStep: 0, rumble: true, ...notification },
    notification_transport: { mode: 'toast' },
    notification_toast: { customToastAudio: '1' },
  };
  const tell = createProgressNotify(async (payload, opts) => popups.push({ payload, opts }), {
    getOptions: () => options,
    getToastId: () => 'toast',
    report: (game, id, current, max) => reports.push([game.appid, id, current, max]),
    isMuted: () => muted,
  });
  const tracker = createProgressTracker();
  const look = (counters) => tell({ appid: 'game-1', source: 'Test' }, tracker.moved('game-1', counters), async () => schema);
  return { popups, reports, look };
}

const shown = (popups) => popups.map(({ payload }) => [payload.achievementName, payload.progress.current, payload.progress.max]);

test('the first look says nothing, the next move is reported and shown with the words of the list', async () => {
  const { popups, reports, look } = setup();
  await look([counter('a', 3), counter('b', 1)]);
  assert.deepEqual([popups, reports], [[], []]);
  await look([counter('a', 5.33333), counter('b', 1)]);
  assert.deepEqual(reports, [['game-1', 'a', 5.33333, 100]]);
  assert.equal(popups.length, 1);
  const { payload, opts } = popups[0];
  assert.deepEqual(
    [payload.appid, payload.source, payload.gameDisplayName, payload.achievementName, payload.achievementDisplayName, payload.achievementDescription],
    ['game-1', 'Test', 'Synthetic Game', 'a', 'Name a', 'Text a']
  );
  assert.deepEqual(payload.progress, { current: 5.33, max: 100 });
  assert.deepEqual([opts.toast.customAudio, opts.rumble, opts.toast.attribution], ['0', false, 'Synthetic Game'], 'no unlock sound, no rumble');
});

test('a counter that goes down, appears or changes goal is no move, and one that went down tells again past its best', async () => {
  const { reports, look } = setup();
  await look([counter('a', 8), counter('b', 2, 10)]);
  await look([counter('a', 1), counter('b', 5, 50), counter('c', 9)]);
  assert.deepEqual(reports, []);
  await look([counter('a', 2), counter('b', 6, 50), counter('c', 9)]);
  assert.deepEqual(reports.map(([, id]) => id), ['b']);
  await look([counter('a', 9), counter('b', 6, 50), counter('c', 9)]);
  assert.deepEqual(reports.map(([, id]) => id), ['b', 'a']);
});

test('popups switched off or muted for the game still move the library', async () => {
  for (const setting of [{ notification: { notifyOnProgress: false } }, { muted: true }]) {
    const { popups, reports, look } = setup(setting);
    await look([counter('a', 1)]);
    await look([counter('a', 2)]);
    assert.deepEqual([popups.length, reports.length], [0, 1], JSON.stringify(setting));
  }
});

test('the milestone step holds a popup back until the next one is crossed', async () => {
  const { popups, look } = setup({ notification: { progressStep: 25 } });
  for (const current of [20, 24, 26, 49, 51]) await look([counter('a', current)]);
  assert.deepEqual(shown(popups), [['a', 26, 100], ['a', 51, 100]]);
});

test('one save that moves many counters shows the closest to their goal, one per stat', async () => {
  const { popups, reports, look } = setup();
  const at = (step) => [counter('a', 10 + step), counter('b', 20 + step), counter('c', 30 + step), counter('d', 40 + step), counter('e', 40 + step, 50)];
  await look(at(0));
  await look(at(1));
  assert.equal(reports.length, 5);
  assert.equal(popups.length, MAX_POPUPS_PER_CHANGE);
  assert.deepEqual(shown(popups), [['e', 41, 50], ['c', 31, 100], ['b', 21, 100]]);
});

test('a save read in part tells nothing again once it is read whole', () => {
  const tracker = createProgressTracker();
  tracker.moved('game-1', [counter('a', 12), counter('b', 4)]);
  assert.deepEqual(tracker.moved('game-1', [counter('a', 0)]), []);
  assert.deepEqual(tracker.moved('game-1', [counter('a', 12), counter('b', 5)]), [{ ...counter('b', 5), previous: 4 }]);
});
