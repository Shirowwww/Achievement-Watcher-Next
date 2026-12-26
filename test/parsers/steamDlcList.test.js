'use strict';

/*
  The DLC list the Goldberg/GBE fix writes. The store page shows only the DLC on sale (2 of
  Borderlands 3's 24), so product info is read too, and a one-sided answer is never kept as complete.
*/

const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

let productInfo = async () => null;
let store = async () => null;
let storeCalls = 0;

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') {
    return {
      ipcRenderer: {
        sendSync: () => false,
        invoke: async (channel, { appid, names }) => {
          if (channel !== 'get-steam-dlc') return null;
          return names ? fetchProductNames(names, productInfo) : fetchProductDlcIds(appid, productInfo);
        },
      },
    };
  }
  if (request === 'request-zero') {
    return {
      getJson: async (url) => {
        storeCalls += 1;
        return store(new URL(url).searchParams.get('appids'));
      },
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};

const { fetchProductDlcIds, fetchProductNames, dlcIdsFromAppInfo } = require('../../app/util/steamDlc.js');
const steam = require('../../app/parser/steam.js');
const goldberg = require('../../app/parser/goldberg.js');

const userData = makeTempDir('aw-dlc-list-');
steam.initDebug({ isDev: false, userDataPath: userData });
const cacheFile = (appid) => path.join(userData, 'steam_cache', 'dlc', `${appid}.json`);

const BL3 = 397540;
const BL3_STORE = [1233062, 1396474];
const BL3_DLC = [
  1232240, 1232250, 1232251, 1232252, 1232253, 1232254, 1232255, 1232256, 1232257, 1233060, 1233061, 1233062, 1256890, 1361830, 1361831,
  1396470, 1396471, 1396472, 1396473, 1396474, 1537990, 1537991, 1537992, 1537993,
];

const storePage = (dlc) => async (appids) => ({ [appids]: { success: true, data: { name: `Store ${appids}`, dlc } } });
// steam-user's answer: the game's own record, then its DLC's names.
const product = (appid, appinfo) => async (ids) => ({
  apps: Object.fromEntries(ids.map((id) => [id, { appinfo: id === appid ? appinfo : { common: { name: `Name ${id}` } } }])),
  unknownApps: [],
});
const idsOf = (list) => list.map((dlc) => dlc.appid).sort((a, b) => a - b);

function settingsDir(t, appIni) {
  const dir = makeTempDir('aw-dlc-settings-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  if (appIni) fs.writeFileSync(path.join(dir, 'configs.app.ini'), appIni);
  return dir;
}
const writtenIds = (dir) => [...fs.readFileSync(path.join(dir, 'configs.app.ini'), 'utf8').matchAll(/^(\d+)=/gm)].map((m) => Number(m[1])).sort((a, b) => a - b);

test('configs.app.ini gets every DLC of a game whose store page shows two', async (t) => {
  store = storePage(BL3_STORE);
  productInfo = product(BL3, { extended: { listofdlc: BL3_DLC.join(',') }, depots: { 1: { dlcappid: '1361830' } } });
  // The short list an earlier version cached must not be served.
  fs.mkdirSync(path.dirname(cacheFile(BL3)), { recursive: true });
  fs.writeFileSync(cacheFile(BL3), JSON.stringify({ time: Date.now(), dlcs: BL3_STORE.map((appid) => ({ appid, name: 'old' })) }));

  const dlcs = await steam.getDLCList(BL3);
  const dir = settingsDir(t);
  goldberg.writeDlcConfig({ steamSettings: dir, dlcs });

  assert.deepEqual(writtenIds(dir), BL3_DLC);
  assert.match(fs.readFileSync(path.join(dir, 'configs.app.ini'), 'utf8'), /^1232240=Name 1232240$/m);

  const calls = storeCalls;
  assert.deepEqual(await steam.getDLCList(BL3), dlcs, 'a complete list is served from the cache');
  assert.equal(storeCalls, calls);
});

test('a hand-curated list gains only what the store shows', async (t) => {
  store = storePage([11]);
  productInfo = product(10, { extended: { listofdlc: '11,12' }, depots: { 1: { dlcappid: '13' } } });
  const dlcs = await steam.getDLCList(10);

  const curated = settingsDir(t, '[app::dlcs]\nunlock_all=0\n9=Mine\n');
  goldberg.writeDlcConfig({ steamSettings: curated, dlcs });
  assert.deepEqual(writtenIds(curated), [9, 11]);
  assert.match(fs.readFileSync(path.join(curated, 'configs.app.ini'), 'utf8'), /^unlock_all=0$/m);

  const unlocked = settingsDir(t, '[app::dlcs]\nunlock_all=1\n11=Old\n');
  goldberg.writeDlcConfig({ steamSettings: unlocked, dlcs });
  assert.deepEqual(writtenIds(unlocked), [11, 12, 13], 'a short unlock_all=1 list is completed');
});

test('a one-sided answer is used but not cached', async () => {
  store = storePage([21]);
  productInfo = async () => null;
  assert.deepEqual(await steam.getDLCList(20), [{ appid: 21, name: 'Store 21' }], 'Steam unreachable: the store list, as before');
  assert.equal(fs.existsSync(cacheFile(20)), false);

  // A throttled store answers a literal null.
  store = async () => null;
  productInfo = product(20, { extended: { listofdlc: '21,22' } });
  assert.deepEqual(idsOf(await steam.getDLCList(20)), [21, 22]);
  assert.equal(fs.existsSync(cacheFile(20)), false);

  store = storePage([21]);
  await steam.getDLCList(20);
  assert.equal(fs.existsSync(cacheFile(20)), true, 'both answered');
});

test('no DLC is an empty list, and only a real answer is remembered', async () => {
  store = storePage(undefined);
  productInfo = product(30, { common: { name: 'Plain game' } });
  assert.deepEqual(await steam.getDLCList(30), []);
  assert.equal(fs.existsSync(cacheFile(30)), true);

  store = async () => null;
  productInfo = async () => null;
  assert.deepEqual(await steam.getDLCList(31), []);
  assert.equal(fs.existsSync(cacheFile(31)), false);
});

test('ids are distinct positive integers without the game itself', () => {
  const appinfo = { extended: { listofdlc: '41, 42,,0,-3,x,40,41' }, depots: { 1: { dlcappid: '43' }, 2: { dlcappid: 42 }, branches: {}, overridescddb: '1' } };
  assert.deepEqual(dlcIdsFromAppInfo(40, appinfo), [41, 42, 43]);
  assert.deepEqual(dlcIdsFromAppInfo(40, undefined), []);
});

test('product info that never names the DLC still gives the ids', async () => {
  store = storePage([]);
  const answers = [{ apps: { 50: { appinfo: { extended: { listofdlc: '51' } } } }, unknownApps: [] }];
  productInfo = async () => answers.shift() || null;
  assert.deepEqual(await steam.getDLCList(50), [{ appid: 51, name: 'DLC 51', unlisted: true }]);
});

test('product info without its token is no answer, an unknown appid is an answer', async () => {
  assert.equal(await fetchProductDlcIds(60, async () => ({ apps: { 60: { missingToken: true, appinfo: {} } }, unknownApps: [] })), null);
  assert.deepEqual(await fetchProductDlcIds(60, async () => ({ apps: {}, unknownApps: [60] })), []);
});

test('an unreachable Steam costs one bounded wait, not a hang', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  store = storePage([71]);
  productInfo = () => new Promise(() => {});
  const pending = steam.getDLCList(70);
  t.mock.timers.tick(25000);
  assert.deepEqual(idsOf(await pending), [71]);
});

test('the closed-window repair pass can ask for the list too', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'init.js'), 'utf8');
  assert.match(source, /ipcMain\.handle\('get-steam-dlc', /);
  assert.match(source, /if \(channel === 'get-steam-dlc'\) return getSteamDlc\(args\[0\]\);/);
  // A game installed while the window is closed gets its name and its list from the same scan.
  assert.match(source, /if \(channel === 'get-steam-data'\) return answerSteamData\(args\[0\]\);/);
});
