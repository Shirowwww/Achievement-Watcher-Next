'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const xboxPc = require('../../app/parser/xboxPcCore.js');
const { makeTempDir } = require('../../test/helpers/tempDir');

test('normalize helpers accept decimal and hex ids', () => {
  assert.equal(xboxPc.normalizeTitleId('2476'), '2476');
  assert.equal(xboxPc.normalizeTitleId('0x9AC'), '2476');
  assert.equal(xboxPc.normalizeXuid('1234567890123456'), '1234567890123456');
  assert.equal(xboxPc.normalizeXuid('nope'), '');
});

test('buildSnapshot maps achievements to {id: state}', () => {
  const snapshot = xboxPc.buildSnapshot([
    // The real API answers with an ISO 8601 string here, not an epoch.
    { id: 'a', progression: { state: 'Achieved', timeUnlocked: '2023-11-14T22:13:20.0000000Z' } },
    { id: 'b', progression: { state: 'NotStarted' }, rarity: { currentPercentage: 4.2 } },
  ]);
  // Same shape the library import writes: the counters are always present, 0 when Xbox sends none.
  assert.deepEqual(snapshot.a, { earned: true, earned_time: 1700000000, progress: 0, max_progress: 0 });
  assert.deepEqual(snapshot.b, { earned: false, progress: 0, max_progress: 0 });
});

test('diffSnapshots reports only new unlocks and change flags', () => {
  const prev = { a: { earned: true, earned_time: 1 }, b: { earned: false } };
  const next = { a: { earned: true, earned_time: 1 }, b: { earned: true, earned_time: 2 }, c: { earned: true, earned_time: 3 } };
  const diff = xboxPc.diffSnapshots(prev, next);
  assert.deepEqual(diff.newUnlocked.sort(), ['b', 'c']);
  assert.equal(diff.changed, true);
  assert.deepEqual(xboxPc.diffSnapshots(prev, prev).newUnlocked, []);
  assert.equal(xboxPc.diffSnapshots(prev, prev).changed, false);
});

test('auth file round-trips through the shared AES cipher', () => {
  const dir = makeTempDir('aw-xauth-');
  const auth = { xuid: '123', uhs: 'u', xstsToken: 't', clientId: 'c', refreshToken: 'r' };
  const original = process.env['APPDATA'];
  process.env['APPDATA'] = dir;
  try {
    xboxPc.saveAuth(auth);
    const loaded = xboxPc.loadAuth();
    assert.equal(loaded.xuid, '123');
    assert.equal(loaded.xstsToken, 't');
  } finally {
    if (original === undefined) delete process.env['APPDATA'];
    else process.env['APPDATA'] = original;
  }
});

// Xbox can answer with stale state while a title syncs: an unlock seen once stays, and is announced once.
test('a stale poll reply keeps an unlock already seen, so it is never announced twice', () => {
  const achieved = { id: '1', progressState: 'Achieved', progression: { timeUnlocked: '2026-09-01T10:00:00Z' } };
  const first = xboxPc.nextSnapshot({}, [achieved]);
  assert.deepEqual(first.newUnlocked, ['1']);

  const stale = xboxPc.nextSnapshot(first.snapshot, [{ id: '1', progressState: 'NotStarted' }]);
  assert.equal(stale.snapshot['1'].earned, true);
  assert.deepEqual(stale.newUnlocked, []);

  assert.deepEqual(xboxPc.nextSnapshot(stale.snapshot, [achieved]).newUnlocked, []);
});

test('writing the poll state keeps an unlock the library import stored', () => {
  const dir = makeTempDir('aw-xstate-merge-');
  const original = process.env['APPDATA'];
  process.env['APPDATA'] = dir;
  try {
    xboxPc.writeState('2477', { a: { earned: true, earned_time: 1788256800 } });
    xboxPc.writeState('2477', { a: { earned: false }, b: { earned: false } });
    assert.deepEqual(xboxPc.readState('2477'), { a: { earned: true, earned_time: 1788256800 }, b: { earned: false } });
  } finally {
    if (original === undefined) delete process.env['APPDATA'];
    else process.env['APPDATA'] = original;
  }
});

test('Retry-After is read as seconds or as a date, and nothing else', () => {
  const now = Date.parse('2026-11-25T15:00:00Z');
  assert.equal(xboxPc.retryAfterToMs('120', now), 120000);
  assert.equal(xboxPc.retryAfterToMs('Wed, 25 Nov 2026 15:05:00 GMT', now), 300000);
  assert.equal(xboxPc.retryAfterToMs('Wed, 25 Nov 2026 14:00:00 GMT', now), 0);
  assert.equal(xboxPc.retryAfterToMs('', now), 0);
  assert.equal(xboxPc.retryAfterToMs(null, now), 0);
  assert.equal(xboxPc.retryAfterToMs('soon', now), 0);
});

test('the imported titles and their names are listed for the Watchdog', () => {
  const dir = makeTempDir('aw-xtitles-');
  const original = process.env['APPDATA'];
  process.env['APPDATA'] = dir;
  try {
    xboxPc.writeJson(xboxPc.schemaCacheFile('2079757188'), { name: 'Forza Horizon 6 ', achievement: { list: [] } });
    xboxPc.writeState('1717113201', {});
    assert.deepEqual(xboxPc.listCachedTitles(), ['2079757188'], 'a title without its schema is not listed');
    assert.equal(xboxPc.cachedTitleName('2079757188'), 'Forza Horizon 6');
    assert.equal(xboxPc.cachedTitleName('nope'), '');
  } finally {
    if (original === undefined) delete process.env['APPDATA'];
    else process.env['APPDATA'] = original;
  }
});

test('state cache read/write round-trips', () => {
  const dir = makeTempDir('aw-xstate-');
  const original = process.env['APPDATA'];
  process.env['APPDATA'] = dir;
  try {
    xboxPc.writeState('2476', { a: { earned: true } });
    assert.deepEqual(xboxPc.readState('2476'), { a: { earned: true } });
    assert.deepEqual(xboxPc.readState('missing'), {});
  } finally {
    if (original === undefined) delete process.env['APPDATA'];
    else process.env['APPDATA'] = original;
  }
});

const reported = (id, requirements, progressState = 'InProgress') => ({ id, progressState, progression: { requirements } });

test('a counter is read from the requirement Xbox reports, or from how many of several are met', () => {
  const snapshot = xboxPc.buildSnapshot([
    reported('percent', [{ id: 'r', current: '45', target: '100', operationType: 'Sum', valueType: 'Integer' }]),
    reported('untouched', [{ id: 'r', current: null, target: '100' }]),
    reported('single', [{ id: 'r', current: '0', target: '1' }]),
    reported('steps', [{ id: 'a', current: '1', target: '1' }, { id: 'b', current: '3', target: '10' }, { id: 'c', current: null, target: '5' }]),
  ]);
  assert.deepEqual(
    Object.entries(snapshot).map(([id, { progress, max_progress: max }]) => [id, progress, max]),
    [
      ['percent', 45, 100],
      ['untouched', 0, 100],
      ['single', 0, 0],
      ['steps', 1, 3],
    ]
  );
});

test('a poll tells which counters went up, and stays quiet about one it never had', () => {
  const at = (current, state) => [reported('kills', [{ id: 'r', current: String(current), target: '100' }], state)];
  const first = xboxPc.nextSnapshot({ kills: { earned: false, progress: 0, max_progress: 0 } }, at(20));
  assert.deepEqual(first.progressed, [], 'a state saved before counters were read is no movement');

  const second = xboxPc.nextSnapshot(first.snapshot, at(35));
  assert.deepEqual(second.progressed, [{ id: 'kills', previous: 20, current: 35, max: 100 }]);
  assert.deepEqual(second.newUnlocked, []);
  assert.deepEqual(xboxPc.nextSnapshot(second.snapshot, at(35)).progressed, []);

  const done = xboxPc.nextSnapshot(second.snapshot, at(100, 'Achieved'));
  assert.deepEqual([done.newUnlocked, done.progressed], [['kills'], []], 'the unlock has its own popup');
});
