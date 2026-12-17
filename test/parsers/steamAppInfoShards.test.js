'use strict';

/*
  Since November 2026 the Steam client (stable branch included) replaces appcache/appinfo.vdf with
  256 shard files appcache/appinfo/appinfo_XX.vdf (magic 0x0756442A, v42), each with its own string
  table. The reader only knew the single file, so on those clients load() found nothing and every
  caller fell back to running without Steam's catalogue. The fixtures in steam-appinfo-v42/ are
  records cut from real shards: one app each, the shard's real string table, PICS token zeroed.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { makeTempDir } = require('../helpers/tempDir');

const originalLoad = Module._load;
Module._load = function patchedLoad(request) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  return originalLoad.apply(this, arguments);
};
const steam = require('../../app/parser/steam.js');
const appInfo = require('../../app/parser/steamAppInfo.js');
Module._load = originalLoad;

const REAL_SHARDS = path.join(__dirname, '..', 'fixtures', 'steam-appinfo-v42');
const FF14 = '39210';
const PROTON = '1493710';
const NUKA_WORLD = '490650'; // Fallout 4 DLC

const SYNTHETIC = [
  { appid: 1671210, name: 'DELTARUNE', type: 'Game' },
  { appid: 3081410, name: 'Battlefield 6 Open Beta', type: 'Beta' },
  { appid: 250820, name: 'SteamVR', type: 'Tool' },
  { appid: 22465, name: 'Fallout New Vegas ClassicPack', type: 'DLC' },
  { appid: 431960, name: 'Wallpaper Engine', type: 'Application' },
];

// Steam's appid -> shard rule: low byte of the MurmurHash3 finalizer.
function shardOf(appid) {
  let h = appid >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h & 0xff;
}

const cstr = (value) => Buffer.concat([Buffer.from(String(value), 'utf8'), Buffer.from([0])]);
const u32 = (value) => {
  const buf = Buffer.alloc(4);
  buf.writeUInt32LE(value);
  return buf;
};

// One v42 shard: 44-byte header, 80-byte index entries, count-less string table, sha1-prefixed KV.
function buildShard(apps, index) {
  const strings = [];
  const key = (name) => {
    if (!strings.includes(name)) strings.push(name);
    return u32(strings.indexOf(name));
  };
  const blobs = apps.map(({ name, type }) => {
    const common = Buffer.concat([Buffer.from([0x00]), key('common'), Buffer.from([0x01]), key('name'), cstr(name), Buffer.from([0x01]), key('type'), cstr(type), Buffer.from([0x08])]);
    return Buffer.concat([Buffer.alloc(20), Buffer.from([0x00]), key('appinfo'), common, Buffer.from([0x08, 0x08])]);
  });
  let offset = 0;
  const entries = apps.map(({ appid }, i) => {
    const entry = Buffer.alloc(80);
    entry.writeUInt32LE(appid, 0);
    entry.writeUInt32LE(offset, 4);
    entry.writeUInt32LE(blobs[i].length, 8);
    entry.writeUInt32LE(64, 12);
    offset += blobs[i].length;
    return entry;
  });
  const table = Buffer.concat(strings.map(cstr));
  const header = Buffer.alloc(44);
  [0x0756442a, 1, index, 256, apps.length, entries.length * 80, strings.length, table.length, offset].forEach((v, i) => header.writeUInt32LE(v, i * 4));
  return Buffer.concat([header, ...entries, table, ...blobs]);
}

function shardFolder(root) {
  const dir = path.join(root, 'appcache', 'appinfo');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// A Steam folder with every shard written, as the client leaves it (most of them empty).
function steamWithShards({ synthetic = SYNTHETIC, real = true } = {}) {
  const root = makeTempDir('aw-appinfo-v42-');
  const dir = shardFolder(root);
  for (let index = 0; index < 256; index++) {
    const name = `appinfo_${index.toString(16).padStart(2, '0')}.vdf`;
    fs.writeFileSync(path.join(dir, name), buildShard(synthetic.filter((app) => shardOf(app.appid) === index), index));
  }
  if (real) for (const name of fs.readdirSync(REAL_SHARDS)) fs.copyFileSync(path.join(REAL_SHARDS, name), path.join(dir, name));
  return root;
}

function captureLog() {
  const lines = [];
  appInfo.initDebug({ logger: { log: (line) => lines.push(line), warn() {}, error() {} } });
  return lines;
}

test.afterEach(() => appInfo.releaseCache());

test('records cut from real v42 shards read back with their Steam name, type and parent', () => {
  const read = (name) => appInfo.parseAppInfo(fs.readFileSync(path.join(REAL_SHARDS, name)));
  assert.deepEqual(read('appinfo_f7.vdf').get(FF14), { appid: FF14, name: 'FINAL FANTASY XIV Online', type: 'game', parent: 0 });
  assert.equal(read('appinfo_7a.vdf').get(PROTON).type, 'tool');
  const dlc = read('appinfo_00.vdf').get(NUKA_WORLD);
  assert.equal(dlc.type, 'dlc');
  assert.equal(dlc.parent, 377160, 'a DLC keeps its base game');
});

test('the real fixtures sit in the shard Steam itself would pick for them', () => {
  for (const appid of [FF14, PROTON, NUKA_WORLD]) {
    const name = `appinfo_${shardOf(Number(appid)).toString(16).padStart(2, '0')}.vdf`;
    assert.ok(appInfo.parseAppInfo(fs.readFileSync(path.join(REAL_SHARDS, name))).has(appid), `${appid} belongs in ${name}`);
  }
});

test('a Steam folder with only the shard folder is a full catalogue', () => {
  const lines = captureLog();
  const root = steamWithShards();

  const catalogue = appInfo.load(root);

  assert.equal(catalogue.size, SYNTHETIC.length + 3);
  assert.equal(appInfo.isLibraryGame(root, FF14), true);
  assert.equal(appInfo.isLibraryGame(root, PROTON), false);
  assert.equal(appInfo.isLibraryGame(root, '3081410'), true, 'a beta branch is the game');
  assert.equal(appInfo.nameOf(root, '1671210'), 'DELTARUNE');
  assert.equal(appInfo.isLibraryGame(root, '999999999'), null, 'an appid in no shard is unknown, not "not a game"');
  assert.equal(appInfo.hasCatalogue(root), true);
  assert.ok(lines.some((line) => /^\[steam-appinfo\] read 8 app record\(s\) from 256 local Steam cache shard\(s\) in \d+ms$/.test(line)), lines.join('\n'));
});

test('the single appinfo.vdf wins when both layouts are present', () => {
  const root = steamWithShards();
  // An unreadable single file proves which one was chosen: the shards would have answered.
  fs.writeFileSync(path.join(root, 'appcache', 'appinfo.vdf'), Buffer.from([0x29, 0x44, 0x56, 0x99, 1, 0, 0, 0]));

  const catalogue = appInfo.load(root);

  assert.equal(catalogue.size, 0);
});

test('no single file and no shard is no catalogue at all', () => {
  const root = makeTempDir('aw-appinfo-none-');
  assert.equal(appInfo.load(root), null);
  assert.equal(appInfo.hasCatalogue(root), false);

  const dir = shardFolder(root);
  fs.writeFileSync(path.join(dir, 'appinfo_00.vdf.tmp'), '');
  assert.equal(appInfo.load(root), null, 'an empty or half-written shard folder is not a catalogue');
  assert.equal(appInfo.hasCatalogue(root), false);
});

test('a future shard format fails soft, with the failure logged', () => {
  const lines = captureLog();
  const root = steamWithShards({ real: false });
  const dir = path.join(root, 'appcache', 'appinfo');
  for (const name of fs.readdirSync(dir)) {
    const buf = fs.readFileSync(path.join(dir, name));
    buf.writeUInt32LE(0x0756442b, 0);
    fs.writeFileSync(path.join(dir, name), buf);
  }

  const catalogue = appInfo.load(root);

  assert.equal(catalogue.size, 0);
  assert.equal(appInfo.isLibraryGame(root, '1671210'), null);
  assert.ok(lines.some((line) => line.startsWith('[steam-appinfo] could not read the local Steam app cache: appinfo_00.vdf: unknown appinfo magic 0x756442b')), lines.join('\n'));
});

test('one broken shard costs only the apps it holds', () => {
  const lines = captureLog();
  const root = steamWithShards();
  fs.writeFileSync(path.join(root, 'appcache', 'appinfo', 'appinfo_7a.vdf'), Buffer.from('*DV\x07 truncated'));

  const catalogue = appInfo.load(root);

  assert.equal(catalogue.has(PROTON), false);
  assert.equal(catalogue.get(FF14).type, 'game');
  assert.ok(lines.some((line) => line.startsWith('[steam-appinfo] read 7 app record(s) from 256 local Steam cache shard(s), 1 unreadable (appinfo_7a.vdf: ')), lines.join('\n'));
});

test('the shards are parsed once, and again only after Steam rewrites one', (t) => {
  const root = steamWithShards({ real: false });
  const dir = path.join(root, 'appcache', 'appinfo');
  let now = 1_000_000;
  t.mock.method(Date, 'now', () => now);
  const realRead = fs.readFileSync;
  let reads = 0;
  t.mock.method(fs, 'readFileSync', function (file, ...rest) {
    if (String(file).startsWith(dir)) reads++;
    return realRead.call(this, file, ...rest);
  });

  const first = appInfo.load(root);
  for (const app of SYNTHETIC) appInfo.typeOf(root, app.appid);
  now += 60_000;
  assert.equal(appInfo.load(root), first, 'an unchanged folder keeps the parsed catalogue');
  assert.equal(reads, 256);

  const shard = path.join(dir, `appinfo_${shardOf(1671210).toString(16).padStart(2, '0')}.vdf`);
  fs.writeFileSync(shard, buildShard([{ appid: 1671210, name: 'DELTARUNE Chapter 5', type: 'Game' }], shardOf(1671210)));
  fs.utimesSync(shard, new Date(), new Date(Date.UTC(2030, 0, 1)));
  now += 60_000;
  assert.equal(appInfo.nameOf(root, '1671210'), 'DELTARUNE Chapter 5');
  assert.equal(reads, 512);
});

test('a shard Steam held locked during the read is read again on the next check', (t) => {
  const root = steamWithShards({ real: false });
  const dir = path.join(root, 'appcache', 'appinfo');
  const locked = path.join(dir, `appinfo_${shardOf(1671210).toString(16).padStart(2, '0')}.vdf`);
  let now = 1_000_000;
  t.mock.method(Date, 'now', () => now);
  const realRead = fs.readFileSync;
  let busy = true;
  t.mock.method(fs, 'readFileSync', function (file, ...rest) {
    if (busy && String(file) === locked) throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' });
    return realRead.call(this, file, ...rest);
  });

  assert.equal(appInfo.nameOf(root, '1671210'), '', 'the locked shard is missing from this read');
  busy = false;
  now += 60_000;
  assert.equal(appInfo.nameOf(root, '1671210'), 'DELTARUNE', 'an unchanged folder must not keep a catalogue missing a locked shard');
});

test('legit Steam discovery reads a shard-only client: FF14 kept, a tool and an owned-only DLC rejected', async () => {
  const root = steamWithShards();
  fs.mkdirSync(path.join(root, 'logs'), { recursive: true });
  steam.initDebug({ isDev: false, userDataPath: root });
  const stats = [{ userID: '11111111', appID: '440' }];

  const list = await steam._internal.addLocallyKnownSteamApps(stats, {
    steamPath: root,
    listingType: 2,
    stats,
    readInstalls: async () =>
      new Map([
        [FF14, { name: 'FINAL FANTASY XIV Online', gameDir: 'C:/games/ffxiv' }],
        [PROTON, { name: 'Proton Experimental', gameDir: 'C:/games/proton' }],
      ]),
    readOwnedRegistry: () => [NUKA_WORLD, '1671210'],
  });

  assert.deepEqual(
    list.map((entry) => String(entry.appID)).sort(),
    ['1671210', FF14, '440'].sort(),
    'the owned-only game comes in because the shards prove its type; Proton and the DLC stay out'
  );
});
