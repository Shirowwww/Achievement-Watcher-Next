'use strict';

/*
  #256: a game added before its Steam release (Dawn of War IV, 2272360, RUNE crack) cached an empty
  schema and stamped "Steam publishes none"; once the game shipped with 43 achievements AW kept the
  verdict for a week. Replayed with a fake Steam host: the empty entry checked two days ago, then the
  same entry after Steam started listing the achievements.
*/

const Module = require('node:module');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

// What the fake Steam host answers, by request type; switched on once "release day" comes.
const host = { achievements: [], calls: [] };
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') {
    if (host.noIpc) return {};
    return {
      ipcRenderer: {
        sendSync: () => false,
        invoke: async (channel, arg) => {
          if (channel !== 'get-steam-data') return null;
          host.calls.push(arg.type);
          if (arg.type === 'common') return { name: 'Warhammer 40,000: Dawn of War IV', header: 'h', background: 'b', portrait: 'p', icon: 'i' };
          if (arg.type === 'steamhunters') return { achievements: host.achievements };
          return null;
        },
      },
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};

const steam = require('../../app/parser/steam.js');

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const APPID = '2272360';

const achievementsOnRelease = () =>
  Array.from({ length: 43 }, (_, i) => ({ name: `ACH_${i + 1}`, displayName: `Achievement ${i + 1}`, description: 'd', hidden: 0, icon: 'i', icongray: 'g' }));

function setup(extra) {
  const temp = makeTempDir('aw-prerelease-');
  fs.mkdirSync(path.join(temp, 'logs'), { recursive: true });
  steam.initDebug({ isDev: false, userDataPath: temp });
  const file = path.join(temp, 'steam_cache', 'schema', 'english', `${APPID}.db`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const record = { name: 'Warhammer 40,000: Dawn of War IV', appid: APPID, binary: null, img: { header: 'h', background: 'b', portrait: 'p', icon: 'i' }, achievement: { total: 0, list: [] }, ...extra };
  fs.writeFileSync(file, JSON.stringify(record));
  host.calls.length = 0;
  return { file, record, read: () => JSON.parse(fs.readFileSync(file, 'utf8')) };
}

// Every outbound request fails the way an outage makes it fail (no ipc channel: direct endpoint).
async function offline(run) {
  const http = require('node:http');
  const https = require('node:https');
  const dns = require('node:dns');
  const err = () => Object.assign(new Error('getaddrinfo ENOTFOUND (simulated)'), { code: 'ENOTFOUND' });
  const saved = [
    [http, 'request', http.request],
    [http, 'get', http.get],
    [https, 'request', https.request],
    [https, 'get', https.get],
    [dns, 'lookup', dns.lookup],
  ];
  for (const [mod, name, real] of saved) {
    if (name === 'lookup') mod[name] = (h, o, cb) => process.nextTick(() => (typeof o === 'function' ? o : cb)(err()));
    else {
      mod[name] = (...args) => {
        const req = real.apply(mod, args);
        process.nextTick(() => req.destroy(err()));
        return req;
      };
    }
  }
  host.noIpc = true;
  try {
    return await run();
  } finally {
    host.noIpc = false;
    for (const [mod, name, real] of saved) mod[name] = real;
  }
}

test('the reported entry (empty, checked two days ago) is stale: no week-long verdict', () => {
  const entry = { name: 'x', achievement: { total: 0, list: [] }, emptyCheckedAt: Date.now() - 2 * DAY };
  assert.equal(steam.isStaleEmptySchema(entry), true);
});

test('the interval backs off as the empty verdict ages, and never trusts a future stamp', () => {
  const now = Date.now();
  const entry = (since, checked) => ({ name: 'x', achievement: { total: 0, list: [] }, emptySince: now - since, emptyCheckedAt: now - checked });
  assert.equal(steam.isStaleEmptySchema(entry(DAY, 6 * HOUR), now), false);
  assert.equal(steam.isStaleEmptySchema(entry(DAY, 13 * HOUR), now), true);
  assert.equal(steam.isStaleEmptySchema(entry(10 * DAY, 13 * HOUR), now), false);
  assert.equal(steam.isStaleEmptySchema(entry(10 * DAY, 3 * DAY), now), true);
  assert.equal(steam.isStaleEmptySchema(entry(90 * DAY, 3 * DAY), now), false);
  assert.equal(steam.isStaleEmptySchema(entry(90 * DAY, 8 * DAY), now), true);
  assert.equal(steam.isStaleEmptySchema({ name: 'x', achievement: { total: 0, list: [] }, emptySince: now, emptyCheckedAt: now + DAY }, now), true);
});

test('release day: the stale empty schema is re-fetched and the 43 achievements replace it', async () => {
  const { read } = setup({ emptyCheckedAt: Date.now() - 2 * DAY });
  host.achievements = achievementsOnRelease();

  const game = await steam.getGameData({ appID: APPID, lang: 'english' });

  assert.equal(game.achievement.list.length, 43);
  const onDisk = read();
  assert.equal(onDisk.achievement.list.length, 43);
  assert.equal(onDisk.achievement.total, 43);
  assert.equal(onDisk.emptyCheckedAt, undefined, 'the "publishes none" verdict must not survive');
  assert.equal(onDisk.emptySince, undefined);
});

test('still nothing on Steam: the verdict is kept, dated, and not asked again within the interval', async () => {
  const { read } = setup({ emptyCheckedAt: Date.now() - 2 * DAY });
  host.achievements = [];

  const first = await steam.getGameData({ appID: APPID, lang: 'english' });
  assert.equal(first.achievement.list.length, 0);
  const stamped = read();
  assert.ok(stamped.emptyCheckedAt > Date.now() - 60 * 1000);
  assert.ok(stamped.emptySince > 0, 'the verdict now knows how old it is');

  host.calls.length = 0;
  await steam.getGameData({ appID: APPID, lang: 'english' });
  assert.equal(host.calls.length, 0, 'a second scan right after must not touch the network');
});

test('a failed official request stamps no empty verdict and keeps a populated cache', async () => {
  // A record old enough for the 3-day description pass, whose fetch then fails.
  const empty = setup({ emptyCheckedAt: Date.now() - 20 * HOUR, emptySince: Date.now() - 3 * DAY });
  await offline(() => steam.getGameData({ appID: APPID, lang: 'english', forceRecheck: true }));
  const after = empty.read();
  assert.equal(after.emptyCheckedAt, empty.record.emptyCheckedAt, 'a failed request is not a verdict');
  assert.equal(after.emptySince, empty.record.emptySince);

  const list = [{ name: 'ACH_1', displayName: 'One', description: 'd', hidden: 0 }];
  const full = setup({ achievement: { total: 1, list } });
  await offline(() => steam.getGameData({ appID: APPID, lang: 'english', forceRecheck: true }));
  const kept = full.read();
  assert.equal(kept.achievement.list.length, 1);
  assert.equal(kept.emptyCheckedAt, undefined);
});

test('the main-process chain asks the fallbacks when the official endpoint lists nothing, and an unreadable answer is no answer', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'init.js'), 'utf8');
  const chainAt = src.indexOf('async function getAchievementsKeyless(');
  const webAt = src.indexOf('async function getSchemaFromWebAPI(');
  assert.ok(chainAt !== -1 && webAt !== -1);
  const chain = src.slice(chainAt, src.indexOf('\n}\n', chainAt));
  assert.match(chain, /Array\.isArray\(official\) && official\.length > 0/, 'only a non-empty official list ends the chain');
  assert.match(chain, /fetchSteamCommunityAchievements/);
  assert.match(chain, /fetchSteamHuntersJson/);
  assert.match(chain, /source: officialEmpty \? 'official' : 'none'/);
  const web = src.slice(webAt, src.indexOf('\n}\n', webAt));
  assert.match(web, /typeof json\.response !== 'object'[\s\S]*return null/);
});
