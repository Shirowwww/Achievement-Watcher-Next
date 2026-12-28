'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createOverlayLoad } = require('../../app/util/overlayLoad.js');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const never = () => new Promise(() => {});

function deferred() {
  let resolve;
  const promise = new Promise((done) => (resolve = done));
  return { promise, resolve };
}

function recorder() {
  const updates = [];
  return { updates, update: (game, { done }) => updates.push([game && game.name, done]) };
}

test('the overlay opens on the copy on disk while the network never answers', async () => {
  const load = createOverlayLoad({ loadSaved: async () => ({ name: 'Saved' }), loadFresh: never });
  assert.deepEqual(await load.open('1', () => {}), { game: { name: 'Saved' } });
});

test('it opens within a moment even when the disk read itself waits on something', async () => {
  const load = createOverlayLoad({ loadSaved: never, loadFresh: never, waitMs: 20 });
  const started = Date.now();
  assert.deepEqual(await load.open('1', () => {}), { game: null });
  assert.ok(Date.now() - started < 1000);
});

test('what was read behind the window reaches the open overlay', async () => {
  const seen = recorder();
  const load = createOverlayLoad({ loadSaved: async () => null, loadFresh: async () => ({ name: 'Found' }) });
  assert.deepEqual(await load.open('1', seen.update), { game: null });
  await wait(10);
  assert.deepEqual(seen.updates, [['Found', true]]);
});

test('an unchanged answer does not redraw the overlay, even once the first one was dressed', async () => {
  const seen = recorder();
  const load = createOverlayLoad({ loadSaved: async () => ({ name: 'Same' }), loadFresh: async () => ({ name: 'Same' }) });
  const { game } = await load.open('1', seen.update);
  game.pins = ['A'];
  await wait(10);
  assert.deepEqual(seen.updates, []);
});

test('a game with nothing anywhere ends on "none", and one shown is never blanked by a failure', async () => {
  const none = recorder();
  await createOverlayLoad({ loadSaved: async () => null, loadFresh: async () => undefined }).open('1', none.update);
  const kept = recorder();
  const failing = async () => {
    throw new Error('offline');
  };
  await createOverlayLoad({ loadSaved: async () => ({ name: 'Saved' }), loadFresh: failing }).open('1', kept.update);
  await wait(10);
  assert.deepEqual(none.updates, [[null, true]]);
  assert.deepEqual(kept.updates, []);
});

test('a late answer never replaces another game opened meanwhile', async () => {
  const slow = deferred();
  const first = recorder();
  const second = recorder();
  const load = createOverlayLoad({ loadSaved: async (appid) => ({ name: `saved ${appid}` }), loadFresh: (appid) => (appid === '1' ? slow.promise : null) });
  await load.open('1', first.update);
  await load.open('2', second.update);
  slow.resolve({ name: 'late 1' });
  await wait(10);
  assert.deepEqual([first.updates, second.updates], [[], []]);
});

test('closing the overlay silences the answer still on its way, before or after it showed', async () => {
  const slow = deferred();
  const seen = recorder();
  const load = createOverlayLoad({ loadSaved: async () => null, loadFresh: () => slow.promise });
  await load.open('1', seen.update);
  load.cancel();
  slow.resolve({ name: 'late' });
  await wait(10);
  assert.deepEqual(seen.updates, []);

  const opening = createOverlayLoad({ loadSaved: never, loadFresh: never, waitMs: 20 });
  const pending = opening.open('1', seen.update);
  opening.cancel();
  assert.equal(await pending, null, 'an overlay closed before it showed stays closed');
});
