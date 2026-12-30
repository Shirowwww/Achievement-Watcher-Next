'use strict';

/*
  Steam's local appcache/appinfo.vdf answers two things offline that used to need the network and
  got them wrong when it was busy: whether an appid is a game (the remote bogus list is dead, leaving
  five hardcoded ids as the only filter) and what it is called (GetAppList is retired, so a name
  depended on a rate-limited store request). These tests build the binary format by hand.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const appInfo = require('../../app/parser/steamAppInfo.js');
const { whileLocked } = require('../helpers/failingFile.js');

// Minimal appinfo.vdf writer (v29: u32 key indexes into a trailing string table).

function buildAppInfo(apps, { magic = 0x07564429 } = {}) {
  const strings = [];
  const indexOf = (value) => {
    const at = strings.indexOf(value);
    if (at !== -1) return at;
    strings.push(value);
    return strings.length - 1;
  };
  const cstr = (value) => Buffer.concat([Buffer.from(String(value), 'utf8'), Buffer.from([0])]);
  const key = (name) => {
    const buf = Buffer.alloc(4);
    buf.writeUInt32LE(indexOf(name));
    return buf;
  };

  const bodies = apps.map(({ appid, name, type, extra = {}, localized = null }) => {
    const fields = [Buffer.from([0x01]), key('name'), cstr(name), Buffer.from([0x01]), key('type'), cstr(type)];
    for (const [k, v] of Object.entries(extra)) {
      const value = Buffer.alloc(4);
      value.writeInt32LE(v);
      fields.push(Buffer.from([0x02]), key(k), value);
    }
    if (localized) {
      fields.push(Buffer.from([0x00]), key('name_localized'));
      for (const [lang, title] of Object.entries(localized)) fields.push(Buffer.from([0x01]), key(lang), cstr(title));
      fields.push(Buffer.from([0x08]));
    }
    const common = Buffer.concat([Buffer.from([0x00]), key('common'), ...fields, Buffer.from([0x08])]);
    const kv = Buffer.concat([Buffer.from([0x00]), key('appinfo'), common, Buffer.from([0x08]), Buffer.from([0x08])]);
    const meta = Buffer.alloc(4 + 4 + 8 + 20 + 4 + 20); // infoState, lastUpdated, token, sha1, change, sha1
    const head = Buffer.alloc(8);
    head.writeUInt32LE(appid, 0);
    head.writeUInt32LE(meta.length + kv.length, 4);
    return Buffer.concat([head, meta, kv]);
  });

  const terminator = Buffer.alloc(4); // appid 0
  const header = Buffer.alloc(magic === 0x07564429 ? 16 : 8);
  header.writeUInt32LE(magic, 0);
  header.writeUInt32LE(1, 4); // universe

  const tableCount = Buffer.alloc(4);
  tableCount.writeUInt32LE(strings.length);
  const table = Buffer.concat([tableCount, ...strings.map(cstr)]);
  const body = Buffer.concat([...bodies, terminator]);
  if (magic === 0x07564429) header.writeBigInt64LE(BigInt(header.length + body.length), 8);
  return Buffer.concat([header, body, table]);
}

const CATALOGUE = [
  { appid: 1671210, name: 'DELTARUNE', type: 'Game' },
  { appid: 578080, name: 'PUBG: BATTLEGROUNDS', type: 'game' },
  { appid: 3081410, name: 'Battlefield™ 6 Open Beta', type: 'Beta' },
  { appid: 250820, name: 'SteamVR', type: 'Tool' },
  { appid: 228980, name: 'Steamworks Common Redistributables', type: 'Tool' },
  { appid: 22465, name: 'Fallout New Vegas ClassicPack', type: 'DLC', extra: { parent: 22380 } },
  { appid: 431960, name: 'Wallpaper Engine', type: 'Application' },
  { appid: 241100, name: 'Steam Input Configs', type: 'Config' },
  { appid: 2494960, name: 'Bopl Battle Demo', type: 'Demo' },
];

test('every app record is read back with its name and Steam type', () => {
  const parsed = appInfo.parseAppInfo(buildAppInfo(CATALOGUE));
  assert.equal(parsed.size, CATALOGUE.length);
  assert.deepEqual(
    { ...parsed.get('1671210'), parent: undefined },
    { appid: '1671210', name: 'DELTARUNE', type: 'game', parent: undefined },
    'the type is normalized to lower case so callers never have to guess the casing Steam used'
  );
  assert.equal(parsed.get('22465').name, 'Fallout New Vegas ClassicPack');
  assert.equal(parsed.get('22465').type, 'dlc');
});

test('only the types a player would call a game are library types', () => {
  const parsed = appInfo.parseAppInfo(buildAppInfo(CATALOGUE));
  const included = [...parsed.values()].filter((entry) => appInfo.LIBRARY_TYPES.has(entry.type)).map((entry) => entry.appid);
  assert.deepEqual(included.sort(), ['1671210', '3081410', '578080'].sort(), 'a beta branch IS the game; a demo is not');
  for (const junk of ['250820', '228980', '22465', '431960', '241100', '2494960']) {
    assert.ok(!appInfo.LIBRARY_TYPES.has(parsed.get(junk).type), `${junk} (${parsed.get(junk).type}) must not reach the library`);
  }
});

test("Steam's translated titles are kept, and an app without any has none", () => {
  const parsed = appInfo.parseAppInfo(
    buildAppInfo([
      { appid: 1687950, name: 'Persona 5 Royal', type: 'game', localized: { japanese: 'ペルソナ５ ザ・ロイヤル', koreana: '페르소나 5 더 로열' } },
      ...CATALOGUE.slice(0, 1),
    ])
  );
  assert.deepEqual(parsed.get('1687950').nameLocalized, { japanese: 'ペルソナ５ ザ・ロイヤル', koreana: '페르소나 5 더 로열' });
  assert.equal(parsed.get('1687950').name, 'Persona 5 Royal', 'the English name stays the name');
  assert.equal(parsed.get('1671210').nameLocalized, undefined);
});

test('the pre-v29 layout, whose keys are inline strings, is read too', () => {
  const parsed = appInfo.parseAppInfo(buildAppInfoLegacy(CATALOGUE.slice(0, 2)));
  assert.equal(parsed.get('1671210').name, 'DELTARUNE');
  assert.equal(parsed.get('578080').type, 'game');
});

// v27/v28 write the key as a C string in place of the 4-byte table index, and v27 has no second sha1.
function buildAppInfoLegacy(apps) {
  const cstr = (value) => Buffer.concat([Buffer.from(String(value), 'utf8'), Buffer.from([0])]);
  const bodies = apps.map(({ appid, name, type }) => {
    const common = Buffer.concat([
      Buffer.from([0x00]),
      cstr('common'),
      Buffer.from([0x01]),
      cstr('name'),
      cstr(name),
      Buffer.from([0x01]),
      cstr('type'),
      cstr(type),
      Buffer.from([0x08]),
    ]);
    const kv = Buffer.concat([Buffer.from([0x00]), cstr('appinfo'), common, Buffer.from([0x08]), Buffer.from([0x08])]);
    const meta = Buffer.alloc(4 + 4 + 8 + 20 + 4 + 20);
    const head = Buffer.alloc(8);
    head.writeUInt32LE(appid, 0);
    head.writeUInt32LE(meta.length + kv.length, 4);
    return Buffer.concat([head, meta, kv]);
  });
  const header = Buffer.alloc(8);
  header.writeUInt32LE(0x07564428, 0);
  header.writeUInt32LE(1, 4);
  return Buffer.concat([header, ...bodies, Buffer.alloc(4)]);
}

test('a record the parser cannot read costs only that record', () => {
  const buf = buildAppInfo(CATALOGUE);
  // Corrupt the first app's KV payload; its declared size still says where the next record starts.
  buf[8 + 8 + 8 + 4 + 4 + 8 + 20 + 4 + 20] = 0x7f;
  const parsed = appInfo.parseAppInfo(buf);
  assert.ok(parsed.size >= CATALOGUE.length - 1, 'the rest of a 4 MB catalogue must survive one bad entry');
  assert.equal(parsed.get('578080').name, 'PUBG: BATTLEGROUNDS');
});

test('an unrecognised file is refused rather than misread', () => {
  const buf = buildAppInfo(CATALOGUE);
  buf.writeUInt32LE(0x12345678, 0);
  assert.throws(() => appInfo.parseAppInfo(buf), /unknown appinfo magic/);
});

test('an appid the client has never seen is unknown, not "not a game"', () => {
  assert.equal(appInfo.isLibraryGame('C:/nowhere-at-all', 730), null, 'an absent catalogue must never be read as a verdict');
  assert.equal(appInfo.nameOf('C:/nowhere-at-all', 730), '');
  assert.equal(appInfo.typeOf('C:/nowhere-at-all', 730), '');
});

test('a verdict from an entry in hand matches the one read from the file', (t) => {
  const steamDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-appinfo-'));
  t.after(() => {
    appInfo.releaseCache();
    fs.rmSync(steamDir, { recursive: true, force: true });
  });
  fs.mkdirSync(path.join(steamDir, 'appcache'));
  fs.writeFileSync(path.join(steamDir, 'appcache', 'appinfo.vdf'), buildAppInfo(CATALOGUE));

  const byAppid = appInfo.load(steamDir);
  for (const appid of [...CATALOGUE.map((entry) => String(entry.appid)), '999999999']) {
    assert.equal(appInfo.libraryVerdict(byAppid.get(appid)), appInfo.isLibraryGame(steamDir, appid), `verdicts differ for ${appid}`);
  }
  assert.equal(appInfo.libraryVerdict(null), null, 'no entry is unknown, never "not a game"');
  assert.equal(appInfo.libraryVerdict({ appid: '1', type: '' }), null, 'an entry without a type is unknown too');
});

test('a catalogue held by another program is read again once it is free', () => {
  const steamPath = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-appinfo-held-'));
  const file = path.join(steamPath, 'appcache', 'appinfo.vdf');
  try {
    fs.mkdirSync(path.dirname(file));
    fs.writeFileSync(file, buildAppInfo(CATALOGUE));
    assert.equal(whileLocked(file, () => appInfo.load(steamPath)).size, 0);
    assert.equal(appInfo.load(steamPath).get('1671210')?.name, 'DELTARUNE');
  } finally {
    fs.rmSync(steamPath, { recursive: true, force: true });
  }
});

test('a damaged catalogue is parsed once, not again for every game asked', () => {
  const steamPath = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-appinfo-damaged-'));
  const file = path.join(steamPath, 'appcache', 'appinfo.vdf');
  try {
    fs.mkdirSync(path.dirname(file));
    fs.writeFileSync(file, buildAppInfo(CATALOGUE).subarray(0, 60));
    assert.equal(appInfo.load(steamPath), appInfo.load(steamPath));
  } finally {
    fs.rmSync(steamPath, { recursive: true, force: true });
  }
});
