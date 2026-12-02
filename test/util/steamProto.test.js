'use strict';

// The protobuf wire rules the Steam store's /um/ calls need, since Steam stopped giving web pages
// a Web API token (2026-12-02) and the account library is read the way the store reads it.

const assert = require('node:assert/strict');
const test = require('node:test');

const steamProto = require('../../app/util/steamProto.js');

test('a steamid survives as a varint, past what a JavaScript number holds', () => {
  const steamid = '76561198235048344';

  const fields = steamProto.decode(steamProto.encode([{ no: 1, varint: steamid }, { no: 2, bool: true }, { no: 3, bool: false }]));

  assert.equal(steamProto.id(fields, 1), steamid);
  assert.equal(steamProto.number(fields, 2), 1);
  assert.equal(steamProto.number(fields, 3), 0);
});

test('a fixed 64-bit field is eight little-endian bytes, as GetSharedLibraryApps wants the family id', () => {
  const bytes = steamProto.encode([{ no: 1, fixed64: '12345' }]);

  assert.deepEqual([...bytes], [9, 57, 48, 0, 0, 0, 0, 0, 0]);
  assert.equal(steamProto.id(steamProto.decode(bytes), 1), '12345');
});

test('a request shaped like the store page\'s own decodes to the same fields', () => {
  // GetFamilyGroupForUser as store.steampowered.com sends it (a public example account here):
  // the steamid, then field 2 set to 0.
  const fields = steamProto.decode(Buffer.from('CLqtgYCQgICIARAA', 'base64'));

  assert.equal(steamProto.id(fields, 1), '76561197960287930');
  assert.equal(steamProto.number(fields, 2), 0);
});

test('nested messages, text and repeated fields come back in order', () => {
  // { 2: { 1: 440, 2: "Team Fortress 2" }, 2: { 1: 570 } }: two games of an owned-games reply.
  const game = (bytes) => [0x12, bytes.length, ...bytes];
  const name = [...Buffer.from('Team Fortress 2')];
  const reply = Uint8Array.from([...game([0x08, 0xb8, 0x03, 0x12, name.length, ...name]), ...game([0x08, 0xba, 0x04])]);

  const games = steamProto.all(steamProto.decode(reply), 2).map((entry) => steamProto.decode(entry));

  assert.deepEqual(games.map((entry) => steamProto.id(entry, 1)), ['440', '570']);
  assert.equal(steamProto.text(games[0], 2), 'Team Fortress 2');
  assert.equal(steamProto.text(games[1], 2), '', 'an absent field reads as empty, not as an error');
});

test('a reply cut short is an error, never a silently shorter list', () => {
  assert.throws(() => steamProto.decode(Uint8Array.from([0x12, 0x05, 0x08])), /steam-proto-truncated/);
  assert.throws(() => steamProto.decode(Uint8Array.from([0x08, 0xff])), /steam-proto-truncated/);
  assert.throws(() => steamProto.decode(Uint8Array.from([0x0b])), /steam-proto-wire-3/);
});
