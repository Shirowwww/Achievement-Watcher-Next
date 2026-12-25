'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { nextRepair, run } = require('../../app/util/repairAll.js');
const { ACTION } = require('../../app/util/gameHealth.js');

const report = (actions, codes = [], state = 'attention') => ({ state, actions, technical: { goldberg: { issues: codes.map((code) => ({ code })) } } });

test('only the data and settings repairs run, each once', () => {
  const both = report([ACTION.CHOOSE_EXE, ACTION.WRITE_CONFIG, ACTION.REPAIR_DATA]);
  assert.equal(nextRepair(both), ACTION.REPAIR_DATA);
  assert.equal(nextRepair(both, [ACTION.REPAIR_DATA]), ACTION.WRITE_CONFIG);
  assert.equal(nextRepair(both, [ACTION.REPAIR_DATA, ACTION.WRITE_CONFIG]), '');
});

test('a game whose emulator, crack file or id is the problem is left alone', () => {
  assert.equal(nextRepair(report([ACTION.REPAIR_DATA, ACTION.FIX_APPID])), '');
  assert.equal(nextRepair(report([ACTION.REPAIR_DATA, ACTION.INSTALL_RUNTIME])), '');
  assert.equal(nextRepair(report([ACTION.REPAIR_DATA, ACTION.SWITCH_RUNTIME])), '');
  assert.equal(nextRepair(report([ACTION.REPAIR_DATA], ['RUNTIME_DLL_NOT_EMULATOR'])), '');
  assert.equal(nextRepair({ actions: [ACTION.REPAIR_UPLAY], technical: { goldberg: null } }), '');
});

test('a pass repairs what it can and goes on after a failure', async () => {
  const state = { broken: report([ACTION.REPAIR_DATA]), throws: report([ACTION.REPAIR_DATA]), crack: report([ACTION.SWITCH_RUNTIME]) };
  const repaired = [];
  const result = await run({
    games: Object.keys(state).map((appid) => ({ appid })),
    inspect: async (game) => state[game.appid],
    repair: async (game, action) => {
      if (game.appid === 'throws') throw new Error('locked');
      repaired.push([game.appid, action]);
      state[game.appid] = report([], [], 'ready');
    },
    needsAttention: (entry) => entry.state !== 'ready',
  });
  assert.deepEqual(repaired, [['broken', ACTION.REPAIR_DATA]]);
  assert.deepEqual(result, { fixed: 1, left: 2 });
});
