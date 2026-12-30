'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const manualUnlock = require('../../app/parser/manualUnlock.js');
const { createOverlayAchievementActions, MAX_NAMES } = require('../../app/electron/overlayAchievementActions.js');

function setup({ running = false, forwarded = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-overlay-actions-'));
  manualUnlock.setUserDataPath(dir);
  const game = {
    appid: '480',
    source: 'Goldberg',
    achievement: {
      list: [
        { name: 'ACH_A', Achieved: false, UnlockTime: 0 },
        { name: 'ACH_B', Achieved: false, UnlockTime: 0 },
        { name: 'ACH_C', Achieved: true, UnlockTime: 1700000000 },
      ],
    },
  };
  const calls = { notified: [], forwarded: [] };
  const actions = createOverlayAchievementActions({
    manualUnlock,
    getGame: () => game,
    refreshPoints: (changed) => (changed.levelTotal = { earned: changed.achievement.list.filter((a) => a.Achieved).length, total: 3 }),
    isGameRunning: () => running,
    notifyMainWindow: (appid) => calls.notified.push(appid),
    forwardRelock: (appid, names) => {
      calls.forwarded.push([appid, names]);
      return forwarded;
    },
  });
  return { dir, game, actions, calls };
}

test('marking achievements unlocked with a picked date writes the sidecar and tells the main window', () => {
  const { game, actions, calls } = setup();
  const at = 1600000000;
  const result = actions.setManualState({ appid: '480', names: ['ACH_A', 'ACH_B'], action: 'mark-unlocked', at });
  assert.equal(result.changed, true);
  assert.deepEqual(result.levelTotal, { earned: 3, total: 3 }, 'the game points follow the change');
  const a = result.achievements.find((entry) => entry.name === 'ACH_A');
  assert.equal(a.Achieved, true);
  assert.equal(a.UnlockTime, at);
  assert.equal(a.manual, true);
  assert.deepEqual(calls.notified, ['480']);
  const stored = manualUnlock.readMap(manualUnlock.sidecarFile());
  assert.equal(Object.keys(Object.values(stored)[0]).length, 2);
  assert.equal(game.achievement.list[1].Achieved, true);
});

test('clearing a manual unlock puts the achievement back and leaves real ones alone', () => {
  const { actions } = setup();
  actions.setManualState({ appid: '480', names: ['ACH_A'], action: 'mark-unlocked' });
  const result = actions.setManualState({ appid: '480', names: ['ACH_A', 'ACH_C'], action: 'clear-manual' });
  assert.equal(result.changed, true);
  const map = manualUnlock.readMap(manualUnlock.sidecarFile());
  assert.deepEqual(map, {});
});

test('a request for another game, an unknown action, a future date or unknown names changes nothing', () => {
  const { actions, calls } = setup();
  assert.deepEqual(actions.setManualState({ appid: '999', names: ['ACH_A'], action: 'mark-unlocked' }), { changed: false });
  assert.deepEqual(actions.setManualState({ appid: '480', names: ['ACH_A'], action: 'delete-save' }), { changed: false });
  const future = Math.floor(Date.now() / 1000) + 86400;
  assert.deepEqual(actions.setManualState({ appid: '480', names: ['ACH_A'], action: 'mark-unlocked', at: future }), { changed: false });
  assert.deepEqual(actions.setManualState({ appid: '480', names: ['NOPE'], action: 'mark-unlocked' }), { changed: false });
  assert.deepEqual(actions.setManualState({ appid: '480', names: Array.from({ length: MAX_NAMES + 1 }, () => 'ACH_A'), action: 'mark-unlocked' }), { changed: false });
  assert.deepEqual(actions.setManualState({ appid: '480', names: ['ACH_A'], action: 'clear-manual', at: 1600000000 }), { changed: false });
  assert.deepEqual(calls.notified, []);
});

test('a re-lock is refused while a game runs, or when that cannot be told', () => {
  assert.deepEqual(setup({ running: true }).actions.relock({ appid: '480', names: ['ACH_C'] }), { refusal: 'running' });
  assert.deepEqual(setup({ running: null }).actions.relock({ appid: '480', names: ['ACH_C'] }), { refusal: 'running-unknown' });
  assert.deepEqual(setup().actions.relock({ appid: '480', names: ['NOPE'] }), { refusal: 'invalid' });
});

test('a re-lock with no game running is handed to the main window with the known names only', () => {
  const { actions, calls } = setup();
  assert.deepEqual(actions.relock({ appid: '480', names: ['ACH_C', 'NOPE', 'ACH_C'] }), { forwarded: true });
  assert.deepEqual(calls.forwarded, [['480', ['ACH_C']]]);
  assert.deepEqual(setup({ forwarded: false }).actions.relock({ appid: '480', names: ['ACH_C'] }), { opened: true });
});
