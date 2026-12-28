'use strict';

/*
  The connected account's library, read the way the Steam store reads it since Steam stopped giving
  web pages a Web API token (2026-12-02): protobuf calls to the store's /um/ services, signed in by
  the sign-in window's cookies. `call` stands in for those calls here.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const steamAccount = require('../../app/parser/steamAccount.js');
const steamProto = require('../../app/util/steamProto.js');
const { makeTempDir } = require('../helpers/tempDir');

const STEAMID = '76561198235048344';
const cacheDir = makeTempDir('aw-steam-lib-');

// Writes the replies Steam sends: varints, text, fixed 64-bit ids and nested messages.
function varint(value) {
  let n = BigInt(value);
  const out = [];
  while (n > 127n) {
    out.push(Number(n & 127n) | 128);
    n >>= 7n;
  }
  out.push(Number(n));
  return out;
}
const key = (no, wire) => varint((BigInt(no) << 3n) | BigInt(wire));
const num = (no, value) => [...key(no, 0), ...varint(value)];
const nested = (no, bytes) => [...key(no, 2), ...varint(bytes.length), ...bytes];
const text = (no, value) => nested(no, [...Buffer.from(value)]);
const fixed64 = (no, value) => [...key(no, 1), ...[...Array(8)].map((_, i) => Number((BigInt(value) >> BigInt(8 * i)) & 255n))];

function ownedReply(games) {
  const entries = games.flatMap((game) =>
    nested(2, [
      ...num(1, game.appid),
      ...(game.name ? text(2, game.name) : []),
      ...(game.minutes ? num(4, game.minutes) : []),
      ...(game.lastPlayed ? num(11, game.lastPlayed) : []),
    ])
  );
  return Uint8Array.from([...num(1, games.length), ...entries]);
}
const familyReply = (groupId) => Uint8Array.from(groupId ? num(1, groupId) : num(2, 1));
const sharedReply = (apps) =>
  Uint8Array.from(apps.flatMap((app) => nested(1, [...num(1, app.appid), ...app.owners.flatMap((owner) => fixed64(2, owner)), ...(app.name ? text(6, app.name) : [])])));

// Answers each method from `replies`, records what was asked, and refuses anything else as Steam does.
function fakeSite(replies, asked = []) {
  return async (method, request) => {
    asked.push({ method, request, fields: steamProto.decode(request) });
    const reply = replies[method];
    if (reply instanceof Error) throw reply;
    if (!reply) throw new Error('steam-site-eresult-2');
    return reply;
  };
}

test('the owned-games request names the account and asks for names and free games', async () => {
  const asked = [];
  const call = fakeSite({ 'Player/GetOwnedGames': ownedReply([{ appid: 440, name: 'Team Fortress 2' }]), 'FamilyGroups/GetFamilyGroupForUser': familyReply(0) }, asked);

  const library = await steamAccount.fetchLibraryFromSite({ call, steamid: STEAMID });

  assert.deepEqual(library.owned, ['440']);
  const owned = asked.find((entry) => entry.method === 'Player/GetOwnedGames').fields;
  assert.equal(steamProto.id(owned, 1), STEAMID);
  assert.equal(steamProto.number(owned, 2), 1, 'include_appinfo, or no names');
  assert.equal(steamProto.number(owned, 3), 1, 'include_played_free_games');
});

test('with no steamid, Steam is not asked at all', async () => {
  const asked = [];
  const library = await steamAccount.fetchLibraryFromSite({ call: fakeSite({}, asked), steamid: '' });
  assert.equal(asked.length, 0);
  assert.deepEqual(library.owned, []);
});

test('Steam refusing the owned list is thrown, so the session can be renewed and asked again', async () => {
  const call = fakeSite({ 'Player/GetOwnedGames': new Error('steam-site-eresult-21') });
  await assert.rejects(() => steamAccount.fetchLibraryFromSite({ call, steamid: STEAMID }), /steam-site-eresult-21/);
});

test('owned games, their names and the playtime Steam knows are read together', async () => {
  const call = fakeSite({
    'Player/GetOwnedGames': ownedReply([
      { appid: 440, name: 'Team Fortress 2', minutes: 125, lastPlayed: 1700000000 },
      { appid: 570, name: 'Dota 2' },
    ]),
    'FamilyGroups/GetFamilyGroupForUser': familyReply(0),
  });

  const library = await steamAccount.fetchLibraryFromSite({ call, steamid: STEAMID });

  assert.deepEqual(library.owned, ['440', '570']);
  assert.deepEqual(library.family, []);
  assert.equal(library.names.get('570'), 'Dota 2');
  // Steam counts in minutes, the local counter in seconds.
  assert.deepEqual(library.playtime.get('440'), { seconds: 125 * 60, lastPlayed: 1700000000 });
  // A game never launched does not deserve an entry: it teaches the local counter nothing.
  assert.equal(library.playtime.has('570'), false);
});

test('the Family library is read when a group exists, its id sent as Steam requires', async () => {
  const asked = [];
  const call = fakeSite(
    {
      'Player/GetOwnedGames': ownedReply([{ appid: 440, name: 'Team Fortress 2' }]),
      'FamilyGroups/GetFamilyGroupForUser': familyReply('12345678'),
      'FamilyGroups/GetSharedLibraryApps': sharedReply([{ appid: 730, name: 'CS2', owners: ['76561198000000001', '76561198000000002'] }]),
    },
    asked
  );

  const library = await steamAccount.fetchLibraryFromSite({ call, steamid: STEAMID });

  assert.deepEqual(library.family, ['730']);
  assert.equal(library.names.get('730'), 'CS2');
  assert.deepEqual(library.owners.get('730'), ['76561198000000001', '76561198000000002']);
  const shared = asked.find((entry) => entry.method === 'FamilyGroups/GetSharedLibraryApps');
  assert.equal(steamProto.id(shared.fields, 1), '12345678');
  assert.equal(steamProto.number(shared.fields, 2), 0, 'include_own off: the owned list already has those');
  // Steam answers a varint family id with a failure, so it has to go out as a fixed 64-bit field.
  assert.equal(shared.request[0], (1 << 3) | 1, 'field 1, wire type 1 (fixed 64-bit)');
});

test('a Family read that fails keeps the owned list, and says why', async () => {
  const lines = [];
  const call = fakeSite({
    'Player/GetOwnedGames': ownedReply([{ appid: 440 }]),
    'FamilyGroups/GetFamilyGroupForUser': familyReply('12345678'),
    'FamilyGroups/GetSharedLibraryApps': new Error('steam-site-http-503'),
  });

  const library = await steamAccount.fetchLibraryFromSite({ call, steamid: STEAMID, log: (line) => lines.push(line) });

  assert.deepEqual(library.owned, ['440']);
  assert.deepEqual(library.family, []);
  assert.ok(lines.some((line) => /family library unavailable: steam-site-http-503/.test(line)), JSON.stringify(lines));
});

const playedReply = (games) => Uint8Array.from(games.flatMap((game) => nested(1, [...num(1, game.appid), ...num(2, game.lastPlayed || 0), ...num(4, game.minutes || 0)])));
const unlocksReply = (states) => Uint8Array.from([...states.flatMap((unlocked, i) => nested(1, [...num(1, i), ...num(2, unlocked)])), ...num(2, 1)]);

// A library of one owned and one family game, and what the account played; `unlocks` answers per appid.
function playedSite(played, unlocks, replies = {}) {
  const site = fakeSite({
    'Player/GetOwnedGames': ownedReply([{ appid: 440 }]),
    'FamilyGroups/GetFamilyGroupForUser': familyReply('12345678'),
    'FamilyGroups/GetSharedLibraryApps': sharedReply([{ appid: 730, owners: ['76561198000000001'] }]),
    'Player/ClientGetLastPlayedTimes': playedReply(played),
    ...replies,
  });
  const askedFor = [];
  const call = async (method, request) => {
    if (method !== 'Player/GetUserAchievements') return site(method, request);
    const fields = steamProto.decode(request);
    assert.equal(steamProto.id(fields, 1), STEAMID);
    askedFor.push(steamProto.id(fields, 2));
    return unlocks(steamProto.id(fields, 2));
  };
  return { call, askedFor };
}

test('a game played but no longer held is listed when the account unlocked something in it (#311)', async () => {
  const states = { 352400: [1, 0], 837470: [0, 0], 1000: [] };
  const { call, askedFor } = playedSite(
    [{ appid: 440, minutes: 9 }, { appid: 730, minutes: 9 }, { appid: 352400, minutes: 60, lastPlayed: 1700000000 }, { appid: 837470, minutes: 5 }, { appid: 1000 }],
    async (appid) => unlocksReply(states[appid])
  );

  const library = await steamAccount.fetchLibraryFromSite({ call, steamid: STEAMID });

  assert.deepEqual(library.played, ['352400'], 'nothing unlocked, no card');
  assert.deepEqual(askedFor.sort(), ['1000', '352400', '837470'], 'owned and family games are not asked about');
  assert.deepEqual(library.playtime.get('352400'), { seconds: 3600, lastPlayed: 1700000000 });
  assert.equal(library.playedPartial, false);
  assert.deepEqual([...library.unlocks.keys()], ['352400'], 'its unlocks came with the answer');
  assert.deepEqual(library.owned, ['440']);
});

// A profile that hides its game details refuses the keyless call, so the signed answer is the only one.
test('the unlocks of a game no longer held are read from the signed answer, without asking the profile again', async () => {
  const fixed32 = (no, value) => [...key(no, 5), ...[0, 8, 16, 24].map((shift) => (value >>> shift) & 255)];
  const reply = Uint8Array.from([...nested(1, [...num(1, 0), ...num(2, 1), ...fixed32(3, 1700000000)]), ...nested(1, [...num(1, 1), ...num(4, 7)]), ...num(3, 99)]);
  const { call } = playedSite([{ appid: 352400 }], async () => reply);
  const crossed = steamAccount.libraryFromPlain(JSON.parse(JSON.stringify(steamAccount.libraryToPlain(await steamAccount.fetchLibraryFromSite({ call, steamid: STEAMID })))));

  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(url);
    return { ok: true, status: 200, json: async () => ({ response: { achievements: [{ internal_name: 'A', internal_key: 0 }, { internal_name: 'B', internal_key: 1, max_progress_int: 10 }] } }) };
  };
  const unlocks = await steamAccount.fetchPlayerAchievements({ steamid: STEAMID, appid: '352400', answer: crossed.unlocks.get('352400'), fetchImpl });

  assert.deepEqual(unlocks, [
    { apiname: 'A', achieved: 1, unlocktime: 1700000000 },
    { apiname: 'B', achieved: 0, unlocktime: 0, progress: 7, max_progress: 10 },
  ]);
  assert.ok(urls.every((url) => url.includes('/GetGameAchievements/')), 'only the public schema is asked for');
});

test('a played game Steam did not answer for marks the list as partial, and the rest stands', async () => {
  const refused = playedSite([{ appid: 352400 }, { appid: 837470 }], async (appid) => {
    if (appid === '837470') throw new Error('steam-site-http-429');
    return unlocksReply([1]);
  });
  const library = await steamAccount.fetchLibraryFromSite({ call: refused.call, steamid: STEAMID });
  assert.deepEqual(library.played, ['352400']);
  assert.equal(library.playedPartial, true);

  const silent = playedSite([{ appid: 352400 }], () => new Promise(() => {}));
  const keepAlive = setTimeout(() => {}, 5000);
  const late = await steamAccount.fetchLibraryFromSite({ call: silent.call, steamid: STEAMID, playedBudgetMs: 50 });
  clearTimeout(keepAlive);
  assert.deepEqual([late.owned, late.family, late.played, late.playedPartial], [['440'], ['730'], [], true]);
});

test('with the family list unread, its games do not pass for games no longer held', async () => {
  const { call, askedFor } = playedSite([{ appid: 730 }], async () => unlocksReply([1]), { 'FamilyGroups/GetSharedLibraryApps': new Error('steam-site-http-503') });
  const library = await steamAccount.fetchLibraryFromSite({ call, steamid: STEAMID });
  assert.deepEqual([library.played, library.playedPartial, askedFor], [[], true, []]);
});

test('a partial answer keeps the played games of the last one, a whole answer replaces them', async () => {
  const cacheFile = path.join(cacheDir, 'played.json');
  const read = (now, extra) => steamAccount.loadLibrary({ cacheFile, steamid: STEAMID, fetchLibrary: async () => plainLibrary(['440'], extra), now, ttlMs: 10 });

  assert.deepEqual((await read(1000, { played: ['352400', '837470'], unlocks: { 352400: { schema_hash: 5, groups: [], achievements: [] } } })).played, ['352400', '837470']);
  const partial = await read(2000, { played: ['837470'], playedPartial: true });
  assert.deepEqual(partial.played, ['837470', '352400']);
  assert.equal(partial.unlocks.get('352400').schema_hash, 5, 'with the unlocks it had');
  assert.deepEqual((await read(3000, { played: ['837470'] })).played, ['837470']);
});

test('a game held again does not keep the unlocks it had while it was gone', async () => {
  const cacheFile = path.join(cacheDir, 'rebought.json');
  const read = (now, owned, extra) => steamAccount.loadLibrary({ cacheFile, steamid: STEAMID, fetchLibrary: async () => plainLibrary(owned, extra), now, ttlMs: 10 });
  await read(1000, ['440'], { played: ['352400'], unlocks: { 352400: { schema_hash: 5, groups: [], achievements: [] } } });

  const library = await read(2000, ['440', '352400'], { playedPartial: true });

  assert.deepEqual([library.played, library.unlocks.has('352400')], [[], false], 'an owned game is asked about again');
});

test('a slow Steam leaves no time to the played games, and the library is not late for them', async () => {
  const { call, askedFor } = playedSite([{ appid: 352400 }], async () => unlocksReply([1]));
  let clock = 0;
  const slow = async (method, request) => {
    clock += 5000;
    return call(method, request);
  };
  const library = await steamAccount.fetchLibraryFromSite({ call: slow, steamid: STEAMID, now: () => clock });
  assert.deepEqual([library.owned, library.family, library.played, library.playedPartial, askedFor], [['440'], ['730'], [], true, []]);
});

test('the library crosses from the main process as plain data and comes back whole', () => {
  const library = {
    owned: ['440'],
    family: ['730'],
    played: ['352400'],
    playedPartial: true,
    unlocks: new Map([['352400', { schema_hash: 7, groups: [], achievements: [{ internal_key: 0, unlocked: true, unlock_time: 1700000000 }] }]]),
    names: new Map([['440', 'TF2']]),
    owners: new Map([['730', ['76561198000000001']]]),
    playtime: new Map([['440', { seconds: 60, lastPlayed: 1 }]]),
  };

  const back = steamAccount.libraryFromPlain(JSON.parse(JSON.stringify(steamAccount.libraryToPlain(library))));

  assert.deepEqual(back, library);
  assert.deepEqual(steamAccount.libraryFromPlain(null).owned, [], 'no answer is an empty library, not a crash');
});

const plainLibrary = (owned, extra = {}) => steamAccount.libraryFromPlain({ owned, family: [], names: {}, owners: {}, playtime: {}, ...extra });

test('playtime survives the disk cache', async () => {
  const cacheFile = path.join(cacheDir, 'playtime.json');
  await steamAccount.loadLibrary({
    cacheFile,
    fetchLibrary: async () => plainLibrary(['440'], { playtime: { 440: { seconds: 1800, lastPlayed: 1700000000 } } }),
    now: 1000,
    ttlMs: 10000,
  });

  let called = false;
  const reread = await steamAccount.loadLibrary({
    cacheFile,
    fetchLibrary: async () => {
      called = true;
      throw new Error('must not be called');
    },
    now: 2000,
    ttlMs: 10000,
  });
  assert.equal(called, false);
  assert.deepEqual(reread.playtime.get('440'), { seconds: 1800, lastPlayed: 1700000000 });
});

/*
  A cache written by an earlier version is fresh and yet incomplete: it is missing fields added
  since. Serving it as-is returned an empty playtime Map with no signal, and playtime stayed absent
  until the cache expired. The shape is therefore versioned: a cache from another version is ignored
  as if it did not exist.
*/
test('a cache written by an earlier version is ignored, not served incomplete', async () => {
  const cacheFile = path.join(cacheDir, 'older-version.json');
  fs.writeFileSync(cacheFile, JSON.stringify({ savedAt: 1000, owned: ['440'], family: [], names: {}, owners: {} }), 'utf8');

  const library = await steamAccount.loadLibrary({
    cacheFile,
    fetchLibrary: async () => plainLibrary(['4000'], { playtime: { 4000: { seconds: 36000, lastPlayed: 1700000000 } } }),
    now: 1500,
    ttlMs: 10000,
  });

  assert.deepEqual(library.owned, ['4000']);
  assert.deepEqual(library.playtime.get('4000'), { seconds: 36000, lastPlayed: 1700000000 });
  // And the rewritten file carries the current version, so the next read accepts it.
  assert.equal(JSON.parse(fs.readFileSync(cacheFile, 'utf8')).version, steamAccount.LIBRARY_CACHE_VERSION);
});

test('a fresh cache is served without asking Steam', async () => {
  const cacheFile = path.join(cacheDir, 'fresh.json');
  fs.writeFileSync(
    cacheFile,
    JSON.stringify({ version: steamAccount.LIBRARY_CACHE_VERSION, savedAt: 1000, owned: ['440'], family: ['730'], names: { 440: 'TF2' }, owners: { 730: ['76561198000000001'] } }),
    'utf8'
  );

  let called = false;
  const library = await steamAccount.loadLibrary({
    cacheFile,
    fetchLibrary: async () => {
      called = true;
      throw new Error('must not be called');
    },
    now: 2000,
    ttlMs: 10000,
  });

  assert.equal(called, false);
  assert.deepEqual(library.owned, ['440']);
  assert.deepEqual(library.family, ['730']);
  assert.equal(library.names.get('440'), 'TF2');
  assert.deepEqual(library.owners.get('730'), ['76561198000000001']);
});

test('a stale cache asks Steam again and is rewritten', async () => {
  const cacheFile = path.join(cacheDir, 'stale.json');
  fs.writeFileSync(cacheFile, JSON.stringify({ version: steamAccount.LIBRARY_CACHE_VERSION, savedAt: 1000, owned: ['440'], family: [], names: {}, owners: {} }), 'utf8');

  const library = await steamAccount.loadLibrary({ cacheFile, fetchLibrary: async () => plainLibrary(['570']), now: 999999, ttlMs: 10000 });

  assert.deepEqual(library.owned, ['570']);
  assert.deepEqual(JSON.parse(fs.readFileSync(cacheFile, 'utf8')).owned, ['570']);
});

test('Steam failing leaves out the unlocks of the last answer, so each game is asked for its own', async () => {
  const cacheFile = path.join(cacheDir, 'old-unlocks.json');
  const plain = { version: steamAccount.LIBRARY_CACHE_VERSION, savedAt: 1000, owned: ['440'], unlocks: { 440: [{ apiname: 'OLD', achieved: 1 }] } };
  fs.writeFileSync(cacheFile, JSON.stringify(plain), 'utf8');
  const load = (now) => steamAccount.loadLibrary({ cacheFile, now, ttlMs: 10000, fetchLibrary: async () => Promise.reject(new Error('expired')) });

  assert.deepEqual([...(await load(2000)).unlocks.keys()], ['440'], 'a fresh answer still holds them');
  const late = await load(99999999);
  assert.deepEqual([late.owned, late.unlocks.size], [['440'], 0]);
});

test('Steam failing never calls a game bought since the last answer gone from the library', async () => {
  const cacheFile = path.join(cacheDir, 'bought-since.json');
  fs.writeFileSync(cacheFile, JSON.stringify({ version: steamAccount.LIBRARY_CACHE_VERSION, savedAt: 1000, owned: ['440'], family: ['730'] }), 'utf8');
  const listed = ['440', '730', '570'];
  const states = async (fetchLibrary) => {
    const library = await steamAccount.loadLibrary({ cacheFile, now: 99999999, ttlMs: 10000, fetchLibrary });
    return [...steamAccount.classify({ ...library, listed }).values()];
  };

  assert.deepEqual(await states(async () => Promise.reject(new Error('expired'))), ['owned', 'family', 'owned']);
  assert.deepEqual(await states(async () => steamAccount.libraryFromPlain({ owned: ['440'], family: ['730'] })), ['owned', 'family', 'stale']);
});

test('a game the last answer already called gone stays gone while Steam fails', () => {
  const old = { owned: ['440'], family: [], played: ['620'], outdated: true };
  assert.deepEqual([...steamAccount.classify({ ...old, listed: ['440', '620', '570'] }).values()], ['owned', 'stale', 'owned']);
});

test('Steam failing gives the library of the last answer, kept on disk as it was, and is logged', async () => {
  const cacheFile = path.join(cacheDir, 'keep.json');
  fs.writeFileSync(cacheFile, JSON.stringify({ version: steamAccount.LIBRARY_CACHE_VERSION, savedAt: 1000, owned: ['440'], family: [], names: {}, owners: {} }), 'utf8');
  const lines = [];

  const library = await steamAccount.loadLibrary({
    cacheFile,
    fetchLibrary: async () => {
      throw new Error('steam-library-unavailable');
    },
    log: (line) => lines.push(line),
    now: 999999,
    ttlMs: 10000,
  });

  assert.deepEqual(library.owned, ['440']);
  const kept = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  assert.deepEqual([kept.owned, kept.savedAt], [['440'], 1000], 'so the next scan asks Steam again');
  assert.ok(lines.some((line) => /owned library unavailable: steam-library-unavailable/.test(line)), JSON.stringify(lines));
});
