'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const manualUnlock = require('../../app/parser/manualUnlock.js');
const { makeTempDir } = require('../helpers/tempDir');

function makeGame(list) {
  return {
    appid: '123',
    source: 'steamEmu',
    achievement: {
      total: list.length,
      unlocked: list.filter((a) => a.Achieved).length,
      list,
    },
  };
}

test('manual unlock marks a locked achievement and updates counters', () => {
  const game = makeGame([
    { name: 'ach_a', Achieved: false },
    { name: 'ach_b', Achieved: true, UnlockTime: 111 },
  ]);
  const map = {};
  const { map: next, changed } = manualUnlock.update(map, '123', 'steamEmu', 'ach_a', 'mark-unlocked', 222);
  assert.equal(changed, true);
  assert.equal(next['123::steamEmu'].ach_a.manual, true);

  const applied = manualUnlock.applyToGame(game, next, '123', 'steamEmu');
  assert.ok(applied >= 1);
  assert.equal(game.achievement.list[0].Achieved, true);
  assert.equal(game.achievement.list[0].UnlockTime, 222);
  assert.equal(game.achievement.list[0].manual, true);
  assert.equal(game.achievement.unlocked, 2);
  // A real unlock keeps its own timestamp and is not downgraded.
  assert.equal(game.achievement.list[1].UnlockTime, 111);
});

test('clear manual unlock only removes the override, keeping real save unlocks', () => {
  const game = makeGame([
    { name: 'ach_a', Achieved: true, UnlockTime: 222, manual: true },
    { name: 'ach_b', Achieved: true, UnlockTime: 111 },
  ]);
  let map = { '123::steamEmu': { ach_a: { earned_time: 222, manual: true } } };

  const { map: cleared, changed } = manualUnlock.update(map, '123', 'steamEmu', 'ach_a', 'clear-manual');
  assert.equal(changed, true);
  assert.equal(cleared['123::steamEmu'], undefined);

  map = cleared;
  const applied = manualUnlock.applyToGame(game, map, '123', 'steamEmu');
  assert.equal(applied, 1); // the stale manual marker is removed, one cleanup change
  assert.equal(game.achievement.list[0].Achieved, true); // underlying save unlock survives
  assert.equal(game.achievement.list[0].manual, undefined);
  assert.equal(game.achievement.unlocked, 2);
});

test('sidecar persists across mark and read', () => {
  const dir = makeTempDir('aw-manual-');
  const file = path.join(dir, 'cfg/manual-unlocks.json');
  const map = {};
  const { map: next } = manualUnlock.update(map, '456', 'gog', 'x', 'mark-unlocked', 333);
  manualUnlock.writeMap(file, next);
  const loaded = manualUnlock.readMap(file);
  assert.equal(loaded['456::gog'].x.earned_time, 333);
});

test('a persisted manual unlock rehydrates a freshly scanned game after restart', () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-manual-restart-'));
  try {
    manualUnlock.setUserDataPath(userData);
    assert.equal(manualUnlock.saveUpdate('123', 'steamEmu', 'ach_a', 'mark-unlocked').changed, true);

    // This is the new object a library scan creates after the renderer/app has restarted.
    const freshGame = makeGame([
      { name: 'ach_a', Achieved: false },
      { name: 'ach_b', Achieved: false },
    ]);
    manualUnlock.loadAndApplyToGame(freshGame, freshGame.appid, freshGame.source);

    assert.equal(freshGame.achievement.unlocked, 1);
    assert.equal(Math.round((100 * freshGame.achievement.unlocked) / freshGame.achievement.total), 50);
    assert.equal(freshGame.achievement.list[0].manual, true);
  } finally {
    manualUnlock.setUserDataPath(null);
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test('unknown action or empty name is a no-op', () => {
  const map = {};
  assert.equal(manualUnlock.update(map, '1', 's', '', 'mark-unlocked').changed, false);
  assert.equal(manualUnlock.update(map, '1', 's', 'x', 'bogus').changed, false);
  assert.deepEqual(map, {});
});

/*
  Clearing a manual unlock has to take the unlock back, or the library keeps counting it. applyToGame
  used to only drop the `manual` marker and leave Achieved true, so the achievement stayed counted
  until the next full rescan - and it must still never undo a real unlock the save itself reported.
*/
test('clearing a manual unlock lowers the count, but never undoes a real unlock', () => {
  const game = {
    achievement: {
      total: 4,
      unlocked: 1,
      list: [
        { name: 'REAL', Achieved: true },
        { name: 'FORCED', Achieved: false },
        { name: 'OTHER', Achieved: false },
        { name: 'LOCKED', Achieved: false },
      ],
    },
  };

  let map = {};
  map = manualUnlock.update(map, '123', 'steamEmu', 'FORCED', 'mark-unlocked').map;
  map = manualUnlock.update(map, '123', 'steamEmu', 'OTHER', 'mark-unlocked').map;
  manualUnlock.applyToGame(game, map, '123', 'steamEmu');
  assert.equal(game.achievement.unlocked, 3, 'two manual unlocks on top of one real one');

  map = manualUnlock.update(map, '123', 'steamEmu', 'FORCED', 'clear-manual').map;
  manualUnlock.applyToGame(game, map, '123', 'steamEmu');
  assert.equal(game.achievement.unlocked, 2, 'clearing a forced unlock lowers the count');
  assert.equal(game.achievement.list[1].Achieved, false, 'the forced achievement is locked again');
  assert.equal(game.achievement.list[1].manual, undefined, 'and loses its manual marker');

  // Marking, then clearing, an achievement the save already reported must leave it unlocked.
  map = manualUnlock.update(map, '123', 'steamEmu', 'REAL', 'mark-unlocked').map;
  manualUnlock.applyToGame(game, map, '123', 'steamEmu');
  map = manualUnlock.update(map, '123', 'steamEmu', 'REAL', 'clear-manual').map;
  manualUnlock.applyToGame(game, map, '123', 'steamEmu');
  assert.equal(game.achievement.list[0].Achieved, true, 'a real unlock survives clearing its override');
  assert.equal(game.achievement.unlocked, 2, 'and the count is unchanged by that round trip');
});

test('a corrupt manual-unlock file is kept aside, not overwritten by the next mark', () => {
  manualUnlock.setUserDataPath(makeTempDir('aw-manual-unlock-corrupt-'));
  const file = manualUnlock.sidecarFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '{"123::steamEmu": {"ach_a": {"manual": tr', 'utf8');

  manualUnlock.saveUpdate('123', 'steamEmu', 'ach_b', 'mark-unlocked');

  const kept = fs.readdirSync(path.dirname(file)).filter((name) => name.startsWith('manual-unlocks.json.corrupt-'));
  assert.equal(kept.length, 1);
  assert.match(fs.readFileSync(path.join(path.dirname(file), kept[0]), 'utf8'), /ach_a/);
});

test('a chosen date dates a new manual unlock and re-dates an existing one', () => {
  const game = makeGame([{ name: 'ach_a', Achieved: false }]);
  let { map } = manualUnlock.update({}, '123', 'steamEmu', 'ach_a', 'mark-unlocked', 1700000000);
  manualUnlock.applyToGame(game, map, '123', 'steamEmu');
  assert.equal(game.achievement.list[0].UnlockTime, 1700000000);

  const redated = manualUnlock.update(map, '123', 'steamEmu', 'ach_a', 'mark-unlocked', 1600000000);
  assert.equal(redated.changed, true);
  manualUnlock.applyToGame(game, redated.map, '123', 'steamEmu');
  assert.equal(game.achievement.list[0].UnlockTime, 1600000000, 'the game object already rendered shows the new date');

  // Without a chosen date an existing manual unlock keeps its date.
  const again = manualUnlock.update(redated.map, '123', 'steamEmu', 'ach_a', 'mark-unlocked');
  assert.equal(again.changed, false);
  assert.equal(again.map['123::steamEmu'].ach_a.earned_time, 1600000000);
});

test('a manual date never overrides the date the real save recorded', () => {
  const game = makeGame([{ name: 'ach_a', Achieved: true, UnlockTime: 1500000000 }]);
  const { map } = manualUnlock.update({}, '123', 'steamEmu', 'ach_a', 'mark-unlocked', 1700000000);
  manualUnlock.applyToGame(game, map, '123', 'steamEmu');
  assert.equal(game.achievement.list[0].UnlockTime, 1500000000);
});

test('invalid unlock dates are refused and change nothing', () => {
  const future = Math.floor(Date.now() / 1000) + 3600;
  for (const at of [future, 0, -5, 1.5, NaN, '1700000000']) {
    const result = manualUnlock.update({}, '123', 'steamEmu', 'ach_a', 'mark-unlocked', at);
    assert.equal(result.changed, false, `refused ${String(at)}`);
    assert.deepEqual(result.map, {});
  }
  assert.equal(manualUnlock.validUnlockTime(Math.floor(Date.now() / 1000)), true);
});
