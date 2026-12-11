'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const libraryReuse = require('../../app/util/libraryReuse.js');

const NOW = 1_700_000_000_000;
const VERSION = '3.10.3';

function entry(overrides = {}) {
  return {
    games: [{ appid: '480', name: 'Game', img: {}, achievement: { list: [] } }],
    fingerprint: { dirs: [['C:/games', 1]], files: [] },
    appVersion: VERSION,
    discoveredAppids: ['480'],
    savedAt: NOW - 60_000,
    ...overrides,
  };
}

function reason(storedEntry, options = {}, context = {}) {
  return libraryReuse.refuseReason(storedEntry, options, {
    now: NOW,
    appVersion: VERSION,
    inputsUnchanged: () => true,
    ...context,
  });
}

test('an untouched library from this version is reused', async () => {
  assert.equal(await reason(entry()), '');
});

test('a library is never reused when the disk it was read from moved', async () => {
  assert.equal(await reason(entry(), {}, { inputsUnchanged: () => false }), 'a game folder or unlock file changed');
});

// The window asks the scan host, which answers over IPC: the answer has to be waited for, not read
// as a promise - a pending promise is truthy, and would have reused a library that had moved.
test('a sweep that answers asynchronously is waited for', async () => {
  assert.equal(await reason(entry(), {}, { inputsUnchanged: async () => false }), 'a game folder or unlock file changed');
  assert.equal(await reason(entry(), {}, { inputsUnchanged: async () => true }), '');
});

test('the user asking for a recheck always gets a real scan', async () => {
  assert.equal(await reason(entry(), { forceAchievementRecheck: true }), 'a recheck was requested');
  assert.equal(await reason(entry(), { preserveExistingOnFailure: true }), 'the caches were just cleared');
});

test('#259: a stored library that lists an emulator as a game is rescanned, a bundled one is not', async () => {
  const ryujinx = { appid: 'local-bffaee4b', name: 'Ryujinx', source: 'Unconfigured', unconfigured: true, gameDir: 'F:\\Games\\Metroid Dread\\_ryujinx' };
  const bundled = { appid: 'local-1', name: 'Bayonetta 2', source: 'Unconfigured', unconfigured: true, gameDir: 'F:\\Games\\Bayonetta 2' };
  assert.equal(await reason(entry({ games: [bundled, ryujinx] })), 'a console emulator was listed as a game');
  assert.equal(await reason(entry({ games: [bundled] })), '');
});

test('a library stored by another version is rebuilt, not trusted', async () => {
  assert.equal(await reason(entry({ appVersion: '3.10.2' })), 'stored by version 3.10.2');
  assert.equal(await reason(entry({ appVersion: '' })), 'stored by version unknown');
});

// Sources with no file behind them are renewed by the refresh pass, not by a rescan at the opening.
test('an old stored library is still reused: its age is the business of the refresh pass', async () => {
  assert.equal(await reason(entry({ savedAt: NOW - 9 * 60 * 60 * 1000 })), '');
  assert.equal(await reason(entry({ savedAt: NOW - 30 * 24 * 60 * 60 * 1000 })), '');
});

test('a clock that moved backwards refuses the reuse instead of extending it', async () => {
  assert.equal(await reason(entry({ savedAt: NOW + 60_000 })), 'the stored library is dated in the future');
});

const retryRecord = (appid) => ({ appid, source: 'Xbox 360 Recomp', data: { type: 'x360recomp', titleId: '4D5307D5' } });

// #157: one game whose list never arrived used to rebuild the whole library on every opening.
test('an undescribed game no longer rebuilds the library: it alone is loaded again', async () => {
  const undescribed = entry();
  const game = { appid: 'x360-4D5307D5', provisional: true, provisionalAt: NOW - 60_000, retry: retryRecord('x360-4D5307D5') };
  undescribed.games = [...undescribed.games, game];
  assert.equal(await reason(undescribed), '');
  assert.deepEqual(libraryReuse.gamesToReload(undescribed, NOW), [game]);
});

test('an undescribed game with nothing to load it again from still rebuilds the library', async () => {
  const undescribed = entry();
  undescribed.games = [...undescribed.games, { appid: '20', provisional: true }];
  assert.equal(await reason(undescribed), 'the last scan left entries undescribed');
});

test('a fresh confirmed-miss provisional game is retried, one past the grace period is left alone', async () => {
  const fresh = { appid: '20', provisional: true, provisionalDefinitive: true, provisionalAt: NOW - (libraryReuse.PROVISIONAL_GRACE_MS - 1000), retry: retryRecord('20') };
  const settled = { appid: '30', provisional: true, provisionalDefinitive: true, provisionalAt: NOW - (libraryReuse.PROVISIONAL_GRACE_MS + 1000) };
  const stored = entry();
  stored.games = [...stored.games, fresh, settled];
  assert.equal(await reason(stored), '');
  assert.deepEqual(libraryReuse.gamesToReload(stored, NOW), [fresh]);
});

test('a described library has nothing to load again', () => {
  assert.deepEqual(libraryReuse.gamesToReload(entry(), NOW), []);
  assert.deepEqual(libraryReuse.gamesToReload(null, NOW), []);
});

test('a library with nothing to prove it is current is rebuilt', async () => {
  assert.equal(await reason(null), 'nothing stored yet');
  assert.equal(await reason(entry({ games: [] })), 'nothing stored yet');
  assert.equal(await reason(entry({ fingerprint: null })), 'stored without a fingerprint');
  assert.equal(await reason(entry(), {}, { appVersion: '' }), 'the running version could not be read');
});

test('the filesystem sweep runs last, after every cheaper reason to refuse', async () => {
  let swept = 0;
  const context = {
    inputsUnchanged: () => {
      swept += 1;
      return true;
    },
  };
  await reason(entry({ appVersion: '3.10.2' }), {}, context);
  await reason(entry(), { forceAchievementRecheck: true }, context);
  await reason(null, {}, context);
  assert.equal(swept, 0);

  await reason(entry(), {}, context);
  assert.equal(swept, 1);
});

test('a library stored while a game was removed is rescanned once that game is restored', async () => {
  const stored = entry({ fingerprint: { dirs: [['C:/games', 1]], files: [], removed: ['480', '1245620'] } });
  assert.equal(await reason(stored, {}, { removedNow: ['480'] }), 'a removed game was restored');
  assert.equal(await reason(stored, {}, { removedNow: [] }), 'a removed game was restored');
});

test('a game removed since the library was stored needs no scan, and nor does an unchanged list', async () => {
  const stored = entry({ fingerprint: { dirs: [['C:/games', 1]], files: [], removed: ['480'] } });
  assert.equal(await reason(stored, {}, { removedNow: ['480', '1245620'] }), '');
  assert.equal(await reason(stored, {}, { removedNow: [480] }), '');
  assert.equal(await reason(entry(), {}, { removedNow: [] }), '');
  assert.equal(await reason(stored, {}, {}), '');
});
