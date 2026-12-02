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

test('the library crosses from the main process as plain data and comes back whole', () => {
  const library = {
    owned: ['440'],
    family: ['730'],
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

test('Steam failing never replaces an existing cache with an empty one, and is logged', async () => {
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

  assert.deepEqual(library.owned, []);
  assert.deepEqual(JSON.parse(fs.readFileSync(cacheFile, 'utf8')).owned, ['440']);
  assert.ok(lines.some((line) => /owned library unavailable: steam-library-unavailable/.test(line)), JSON.stringify(lines));
});
