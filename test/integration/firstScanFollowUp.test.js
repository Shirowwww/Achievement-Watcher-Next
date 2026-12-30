'use strict';

/*
  What a first scan leaves for later: the DLC labels SteamHunters refused to give a large library all
  at once, and nothing more. The lists Steam just answered are not asked for a second time.
*/

require('../helpers/offline.js');
const Module = require('node:module');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const host = { calls: [], groups: null, list: [{ name: 'DLC_1', displayName: 'One', description: 'Finish it', hidden: 0, icon: 'i', icongray: 'g' }] };
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request !== 'electron') return originalLoad.call(this, request, parent, isMain);
  return {
    ipcRenderer: {
      sendSync: () => false,
      invoke: async (channel, arg) => {
        if (channel !== 'get-steam-data') return null;
        host.calls.push(arg);
        if (host.hold) await host.hold;
        if (host.offline) throw Object.assign(new Error('fetch failed'), { code: 'ENOTFOUND' });
        if (arg.type === 'common') return { name: `Game ${arg.appid}`, isGame: true, header: 'h', background: 'b', portrait: 'p', icon: 'i' };
        if (arg.type === 'steamhunters') return { source: 'official', achievements: structuredClone(host.list) };
        if (arg.type === 'steamgroups') return host.groups;
        return null;
      },
    },
  };
};

const steam = require('../../app/parser/steam.js');
const REFUSED = { ok: false, groups: [] };
const LABELLED = { ok: true, groups: [{ name: 'Expansion', achievementApiNames: ['DLC_1'] }] };
const asked = (type) => host.calls.filter((call) => call.type === type);

function setup() {
  const temp = makeTempDir('aw-first-scan-');
  fs.mkdirSync(path.join(temp, 'logs'), { recursive: true });
  steam.initDebug({ isDev: false, userDataPath: temp });
  host.calls = [];
  return (appid) => JSON.parse(fs.readFileSync(path.join(temp, 'steam_cache', 'schema', 'english', `${appid}.db`), 'utf8'));
}

const load = (appID, options = {}) => steam.getGameData({ appID, lang: 'english', ...options });

test('the scan after the first one does not ask Steam again for the lists it just gave', async () => {
  setup();
  host.groups = LABELLED;
  await load(1001, { fastStart: true });
  assert.equal(asked('steamhunters').length, 1);
  await load(1001);
  assert.equal(asked('steamhunters').length, 1);
  await load(1001, { forceRecheck: true });
  assert.equal(asked('steamhunters').length, 2, 'asking for a re-check still reaches Steam');
});

test('a game Steam says has no achievements is not asked about again by the next scan', async (t) => {
  setup();
  const { list } = host;
  t.after(() => (host.list = list));
  host.list = [];
  await load(1004, { fastStart: true });
  await load(1004);
  await steam._waitForBackgroundRechecks();
  assert.equal(asked('steamhunters').length, 1);
});

test('a refused DLC label is asked again in the background and saved with the game', async () => {
  const saved = setup();
  host.groups = REFUSED;
  const shown = await load(1002, { fastStart: true });
  assert.equal(shown.achievement.list[0].category, undefined, 'the game does not wait for its labels');
  await steam._waitForBackgroundRechecks();
  assert.equal(saved(1002).groupsPending, true, 'still refused: kept for the next scan');

  host.groups = LABELLED;
  await load(1002);
  await steam._waitForBackgroundRechecks();
  assert.equal(asked('steamgroups').at(-1).patient, true);
  assert.equal(saved(1002).achievement.list[0].category, 'Expansion');
  assert.equal(saved(1002).groupsPending, undefined);

  const before = asked('steamgroups').length;
  await load(1002);
  await steam._waitForBackgroundRechecks();
  assert.equal(asked('steamgroups').length, before, 'answered once is answered');
});

test('a host that keeps refusing is left alone after a few games', async () => {
  const saved = setup();
  host.groups = REFUSED;
  const ids = [1, 2, 3, 4, 5, 6].map((n) => 2000 + n);
  await Promise.all(ids.map((appid) => load(appid, { fastStart: true })));
  await steam._waitForBackgroundRechecks();
  assert.ok(asked('steamgroups').filter((call) => call.patient).length < ids.length);
  assert.ok(ids.every((appid) => saved(appid).groupsPending === true));
});

test('a blank description is looked up beside the scan, not in front of it', async (t) => {
  const saved = setup();
  const { list } = host;
  t.after(() => (host.list = list));
  host.list = [{ ...list[0], description: '' }];
  host.groups = LABELLED;
  await load(1005, { fastStart: true });
  host.list = list;
  const shown = await load(1005);
  assert.equal(shown.achievement.list[0].description, '', 'the scan hands the game over as it is');
  await steam._waitForBackgroundRechecks();
  assert.equal(saved(1005).achievement.list[0].description, 'Finish it');
  assert.ok(saved(1005).descBackfilledAt > 0);
});

test('a save naming an achievement the new list lacks does not have the list asked again the same day', async () => {
  setup();
  host.groups = LABELLED;
  const game = await load(1003, { fastStart: true });
  const gained = await steam.recheckForUnknownAchievements({ appID: 1003, lang: 'english' }, game.achievement.list);
  assert.equal(gained, 0);
  assert.equal(asked('steamhunters').length, 1);
});

test('a list received while the clock of the PC was ahead is checked again once it is right', async (t) => {
  setup();
  host.groups = LABELLED;
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 400 * 24 * 60 * 60 * 1000 });
  await load(1006, { fastStart: true });
  t.mock.timers.reset();
  await load(1006);
  assert.equal(asked('steamhunters').length, 2);
});

test('a language chosen offline shows the texts already on disk, and asks Steam once it can', async (t) => {
  setup();
  host.groups = LABELLED;
  t.after(() => (host.offline = false));
  await load(1017);
  host.offline = true;
  const shown = await load(1017, { lang: 'french' });
  assert.deepEqual([shown.name, shown.achievement.list.length], ['Game 1017', 1]);
  await assert.rejects(async () => {
    if (!(await load(1018, { lang: 'french' }))) throw new Error('nothing is known of this one');
  });
  host.offline = false;
  await load(1017, { lang: 'french' });
  assert.equal(asked('steamhunters').at(-1).lang, 'french');
});

test('blank descriptions are looked up a few games at a time, and again when nobody answered', async (t) => {
  const saved = setup();
  const { list } = host;
  t.after(() => Object.assign(host, { list, offline: false, hold: null }));
  host.list = [{ ...list[0], description: '' }];
  host.groups = LABELLED;
  const appids = Array.from({ length: 12 }, (_, i) => 1030 + i);
  for (const appid of appids) await load(appid, { fastStart: true });
  host.calls = [];
  let answer;
  host.hold = new Promise((resolve) => (answer = resolve));
  for (const appid of appids) await load(appid);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.ok(asked('steamhunters').length <= 3, `${asked('steamhunters').length} games asked for at once`);
  host.offline = true;
  answer();
  await steam._waitForBackgroundRechecks();
  assert.equal(saved(1030).descBackfilledAt, undefined, 'a failed lookup is not a verdict');
});
