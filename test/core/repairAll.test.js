'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { nextRepair, run } = require('../../app/util/repairAll.js');
const gameHealth = require('../../app/util/gameHealth.js');
const collections = require('../../app/util/collections.js');

const { ACTION } = gameHealth;
const appDir = path.join(__dirname, '..', '..', 'app');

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

/*
  Repair game data in the real ui/collections.js, with app.js's own report functions, on a library whose
  background reports have not run yet: the scan's guess says ready, the full report would not.
*/
function openLibrary({ games, reports, excluded = [], filters = {} }) {
  const read = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');
  const appSource = read('app.js');
  const take = (name) => appSource.match(new RegExp(`^(?:async )?function ${name}\\([\\s\\S]*?^}`, 'm'))[0];
  const storage = new Map([['collectionFilter', collections.ATTENTION_ID], ...Object.entries(filters)]);
  const empty = new Proxy({ length: 0 }, { get: (target, key) => (key in target ? target[key] : () => empty) });
  const passes = [];
  const inspected = [];
  const context = {
    gameList: games,
    gameHealth: {
      ...gameHealth,
      deriveHealth: (signals) => signals,
    },
    healthStateByAppid: new Map(),
    statusBadgeFor: (game) => {
      const state = gameHealth.dotState(game, context.healthStateByAppid.get(String(game.appid)));
      return state ? { kind: 'health', state } : { kind: 'none' };
    },
    collectGameHealthSignals: async (appid) => {
      inspected.push(appid);
      if (reports[appid] instanceof Error) throw reports[appid];
      return { state: reports[appid] };
    },
    repaintStatusBadge: (game) => context.awCollections.healthChanged(game),
    formatErr: String,
    debug: { log() {} },
    repairAllSafely: async (list) => passes.push(list.map((game) => game.appid)),
    updateInstalledEmptyState() {},
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: (key) => storage.delete(key) },
    document: { querySelector: () => null, getElementById: () => null },
    process: { argv: ['--userDataPath=unused'] },
    setTimeout,
    require: (id) => {
      if (id === 'electron') return { ipcRenderer: {} };
      if (id === '../locale/t.js') return { t: (key, english) => english };
      if (id === '../util/collectionStore.js') return { createCollectionStore: () => ({ read: () => ({ ...collections.emptyState(), hidden: excluded }) }) };
      return id.startsWith('../') ? require(path.join(appDir, id.slice(3))) : require(id);
    },
  };
  context.window = context;
  context.jQuery = (arg) => (typeof arg === 'function' ? undefined : empty);
  vm.createContext(context);
  vm.runInContext(['gameNeedsAttention', 'rememberGameHealthState', 'healthReportPending', 'settleHealthReports'].map(take).join('\n'), context);
  vm.runInContext(read('ui/collections.js'), context);
  context.awCollections.refresh();
  context.awCollections.settle();
  return { context, passes, inspected };
}
const installed = (appid, unlocked = 0) => ({ appid, installed: true, hasSteamApiDll: true, achievement: { total: 10, unlocked, list: [] } });

test('Repair game data covers the games whose health report had not been collected yet', async () => {
  const games = ['listed', 'unsettled', 'healthy', 'hidden', 'unreadable'].map((appid) => installed(appid));
  games[0].unconfigured = true;
  const reports = { listed: 'attention', unsettled: 'attention', healthy: 'ready', hidden: 'attention', unreadable: new Error('locked') };
  const { context, passes, inspected } = openLibrary({ games, reports, excluded: ['hidden'] });
  context.healthStateByAppid.set('listed', 'attention');

  await context.awCollections.repairAttentionGames();
  assert.deepEqual(inspected, ['unsettled', 'healthy', 'unreadable'], 'only the missing reports, never a hidden game');
  assert.deepEqual(passes, [['listed', 'unsettled']], 'the count asked about holds only games that need it');
});

test('Repair game data ignores the library filters, and asks nothing once every guess proves fine', async () => {
  const games = [installed('started', 5), installed('untouched')];
  const filtered = openLibrary({ games, reports: { started: 'attention', untouched: 'attention' }, filters: { libraryProgressFilter: 'in-progress' } });
  await filtered.context.awCollections.repairAttentionGames();
  assert.deepEqual(filtered.passes, [['started', 'untouched']]);

  const guessed = { ...installed('guess'), unconfigured: true };
  const fine = openLibrary({ games: [guessed, installed('other')], reports: { guess: 'ready', other: 'ready' } });
  await fine.context.awCollections.repairAttentionGames();
  assert.deepEqual(fine.passes, []);
});

test('Repair game data waits for the scan that is still filling the library', async () => {
  const { context, passes } = openLibrary({ games: [], reports: { late: 'attention' } });
  context.app = {
    listLoadPromise: Promise.resolve().then(() => {
      context.gameList = [installed('late')];
    }),
  };
  await context.awCollections.repairAttentionGames();
  assert.deepEqual(passes, [['late']]);
});
