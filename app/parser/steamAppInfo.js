'use strict';

// Steam's local app catalogue: answers "is this appid a game" fully offline, since GetAppList/the store
// can be rate-limited. appcache/appinfo.vdf (magic 0x07564427/28/29), or since Nov 2026 (v42) 256
// shard files appcache/appinfo/appinfo_XX.vdf, each with its own string table.

const fs = require('fs');
const path = require('path');

let debug = { log() {}, warn() {}, error() {} };

// Logger handed in: the app logs this to parser.log, the Watchdog to its own file.
module.exports.initDebug = ({ logger }) => {
  if (logger) debug = logger;
};

const MAGIC_V27 = 0x07564427;
const MAGIC_V28 = 0x07564428;
const MAGIC_V29 = 0x07564429;
const MAGIC_V42 = 0x0756442a;

// v42 shard: header, index, string table, data. Layout: github.com/ValveResourceFormat/SteamAppInfo
const SHARD_HEADER_SIZE = 44;
const SHARD_ENTRY_FIXED_SIZE = 16; // appid, data offset, data size, size of the rest of the entry
const SHARD_DATA_SHA1_SIZE = 20; // each data entry starts with the sha1 of its binary KV
const SHARD_FILE = /^appinfo_[0-9a-f]{2}\.vdf$/i;
// Validating the shards costs 256 stats (~4 ms), and callers look appids up one by one.
const SHARD_RECHECK_MS = 2000;

/*
  The binary KV reader below looks like the one in parser/steamOfficial.js, but the two read
  different documents - this one needs the v29 string table and a per-record bound, the other needs
  repeated keys folded into an array and each value's on-disk type.
*/
function readCString(buf, off) {
  let i = off;
  while (i < buf.length && buf[i] !== 0x00) i++;
  return { value: buf.toString('utf8', off, i), next: i + 1 };
}

function readStringTable(buf, offset) {
  const start = Number(offset);
  if (!Number.isFinite(start) || start < 0 || start + 4 > buf.length) throw new Error('string table offset outside the file');
  const count = buf.readUInt32LE(start);
  // The count comes out of the file, so a truncated or corrupt one can announce billions of entries.
  // Each entry is at least a terminator, so the remaining bytes are the real ceiling; allocating on
  // the announced figure alone hung the process before any catch could run.
  if (count > buf.length - start - 4) throw new Error(`string table announces ${count} entries, more than the file holds`);
  const table = Array.from({ length: count });
  let off = start + 4;
  for (let i = 0; i < count; i++) {
    const read = readCString(buf, off);
    table[i] = read.value;
    off = read.next;
  }
  return table;
}

// One app's KV payload. `table` is null before v29, where keys are inline C strings instead.
function parseNode(buf, offset, table, limit) {
  const obj = {};
  let off = offset;
  while (off < limit) {
    const type = buf.readUInt8(off);
    off += 1;
    if (type === 0x08) return { obj, next: off };
    let key;
    if (table) {
      key = table[buf.readUInt32LE(off)];
      off += 4;
    } else {
      const read = readCString(buf, off);
      key = read.value;
      off = read.next;
    }
    switch (type) {
      case 0x00: {
        const child = parseNode(buf, off, table, limit);
        obj[key] = child.obj;
        off = child.next;
        break;
      }
      case 0x01: {
        const read = readCString(buf, off);
        obj[key] = read.value;
        off = read.next;
        break;
      }
      case 0x02:
        obj[key] = buf.readInt32LE(off);
        off += 4;
        break;
      case 0x03:
        obj[key] = buf.readFloatLE(off);
        off += 4;
        break;
      case 0x06:
        obj[key] = buf.readInt32LE(off); // colour/pointer, unused here
        off += 4;
        break;
      case 0x07:
        obj[key] = buf.readBigUInt64LE(off).toString();
        off += 8;
        break;
      default:
        throw new Error(`unsupported KV type 0x${type.toString(16)} at ${off - 1}`);
    }
  }
  return { obj, next: off };
}

// Only the fields this module promises; the full parsed KV (4 MB of app records) is never cached.
function summarize(appid, kv) {
  const common = (kv && kv.appinfo && kv.appinfo.common) || (kv && kv.common) || null;
  if (!common) return null;
  const name = typeof common.name === 'string' ? common.name.trim() : '';
  const type = String(common.type || '').toLowerCase();
  const parent = Number((kv.appinfo && kv.appinfo.common && kv.appinfo.common.parent) || common.parent || 0) || 0;
  const summary = { appid: String(appid), name, type, parent };
  // Steam's own translations of the title, keyed by Steam language; absent for most apps.
  if (common.name_localized && typeof common.name_localized === 'object') summary.nameLocalized = { ...common.name_localized };
  return summary;
}

function readShardStrings(buf, start, end, count) {
  if (count > end - start) throw new Error(`string table announces ${count} entries, more than the shard holds`);
  const table = Array.from({ length: count });
  let off = start;
  for (let i = 0; i < count; i++) {
    const read = readCString(buf, off);
    if (read.next > end) throw new Error('string table runs past its declared size');
    table[i] = read.value;
    off = read.next;
  }
  return table;
}

function parseAppInfoShard(buf) {
  if (buf.length < SHARD_HEADER_SIZE) throw new Error('appinfo shard shorter than its header');
  const field = (index) => buf.readUInt32LE(index * 4);
  const [appCount, indexSize, stringCount, stringSize, dataSize] = [field(4), field(5), field(6), field(7), field(8)];
  const stringStart = SHARD_HEADER_SIZE + indexSize;
  const dataStart = stringStart + stringSize;
  const dataEnd = dataStart + dataSize;
  if (dataEnd > buf.length) throw new Error('appinfo shard sections run past the end of the file');
  const table = readShardStrings(buf, stringStart, dataStart, stringCount);
  const byAppid = new Map();
  let off = SHARD_HEADER_SIZE;
  for (let i = 0; i < appCount && off + SHARD_ENTRY_FIXED_SIZE <= stringStart; i++) {
    const appid = buf.readUInt32LE(off);
    const start = dataStart + buf.readUInt32LE(off + 4);
    const end = Math.min(start + buf.readUInt32LE(off + 8), dataEnd);
    off += SHARD_ENTRY_FIXED_SIZE + buf.readUInt32LE(off + 12);
    try {
      const summary = summarize(appid, parseNode(buf, start + SHARD_DATA_SHA1_SIZE, table, end).obj);
      if (summary) byAppid.set(summary.appid, summary);
    } catch {
      // One unreadable record must not cost the rest of the shard.
    }
  }
  return byAppid;
}

function parseAppInfo(buf) {
  const magic = buf.readUInt32LE(0);
  if (magic === MAGIC_V42) return parseAppInfoShard(buf);
  if (magic !== MAGIC_V27 && magic !== MAGIC_V28 && magic !== MAGIC_V29) {
    throw new Error(`unknown appinfo magic 0x${magic.toString(16)}`);
  }
  let off = 8; // magic + universe
  let table = null;
  if (magic === MAGIC_V29) {
    table = readStringTable(buf, buf.readBigInt64LE(off));
    off += 8;
  }
  const byAppid = new Map();
  while (off + 4 <= buf.length) {
    const appid = buf.readUInt32LE(off);
    off += 4;
    if (appid === 0) break;
    const size = buf.readUInt32LE(off);
    off += 4;
    const end = off + size;
    // Metadata between size and the KV payload is unused, so it is skipped by width rather than parsed.
    let kvStart = off + 4 + 4 + 8 + 20 + 4; // infoState, lastUpdated, picsToken, sha1 text, changeNumber
    if (magic !== MAGIC_V27) kvStart += 20; // sha1 of the binary section
    try {
      const summary = summarize(appid, parseNode(buf, kvStart, table, Math.min(end, buf.length)).obj);
      if (summary) byAppid.set(summary.appid, summary);
    } catch {
      // One unreadable record must not cost the whole catalogue: skip to the next by its size.
    }
    off = end;
  }
  return byAppid;
}

// Re-read only when Steam has rewritten the file; the ~4 MB parse is otherwise once per session.
let cache = { file: '', mtimeMs: 0, size: 0, byAppid: null };

// The shard files present, or null when there are none. Throws only if one vanishes mid-listing.
function listShards(dir) {
  let names;
  try {
    names = fs.readdirSync(dir).filter((name) => SHARD_FILE.test(name));
  } catch {
    return null;
  }
  if (names.length === 0) return null;
  return names.sort().map((name) => {
    const file = path.join(dir, name);
    const { mtimeMs, size } = fs.statSync(file);
    return { file, mtimeMs, size };
  });
}

function readShards(shards) {
  const byAppid = new Map();
  const failures = [];
  let locked = false;
  for (const shard of shards) {
    try {
      for (const [appid, summary] of parseAppInfo(fs.readFileSync(shard.file))) byAppid.set(appid, summary);
    } catch (err) {
      failures.push(`${path.basename(shard.file)}: ${err.message || err}`);
      if (err.code) locked = true; // a read error, not a bad format: worth another try
    }
  }
  return { byAppid, failures, locked };
}

function loadShards(dir) {
  const now = Date.now();
  if (cache.byAppid && cache.file === dir && now - cache.checkedAt < SHARD_RECHECK_MS) return cache.byAppid;
  let shards;
  try {
    shards = listShards(dir);
  } catch {
    return null; // Steam is rewriting the folder; the next call reads it
  }
  if (!shards) return null;
  const mtimeMs = Math.max(...shards.map((shard) => shard.mtimeMs));
  const size = shards.reduce((sum, shard) => sum + shard.size, 0);
  const fresh = { file: dir, mtimeMs, size, count: shards.length, checkedAt: now };
  if (cache.byAppid && cache.file === dir && cache.mtimeMs === mtimeMs && cache.size === size && cache.count === shards.length) {
    cache = { ...fresh, byAppid: cache.byAppid };
    return cache.byAppid;
  }
  const { byAppid, failures, locked } = readShards(shards);
  // A shard Steam held open must not stay missing until it next rewrites it.
  cache = { ...fresh, ...(locked ? { mtimeMs: -1 } : {}), byAppid };
  if (failures.length === shards.length) {
    debug.log(`[steam-appinfo] could not read the local Steam app cache: ${failures[0]}`);
  } else {
    const unreadable = failures.length > 0 ? `, ${failures.length} unreadable (${failures[0]})` : '';
    debug.log(`[steam-appinfo] read ${byAppid.size} app record(s) from ${shards.length} local Steam cache shard(s)${unreadable} in ${Date.now() - now}ms`);
  }
  return byAppid;
}

// The single appinfo.vdf when present (Steam deletes it once it has written the shards), else the shards.
function load(steamPath) {
  const appcache = path.join(String(steamPath || ''), 'appcache');
  const file = path.join(appcache, 'appinfo.vdf');
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return loadShards(path.join(appcache, 'appinfo'));
  }
  if (cache.byAppid && cache.file === file && cache.mtimeMs === stat.mtimeMs && cache.size === stat.size) return cache.byAppid;
  const started = Date.now();
  let buffer;
  try {
    buffer = fs.readFileSync(file);
  } catch (err) {
    // Asked again by the next call: a file held for a moment must not stay empty until Steam rewrites it.
    if (cache.unreadable !== file) debug.log(`[steam-appinfo] could not read the local Steam app cache: ${err.message || err}`);
    cache = { unreadable: file };
    return new Map();
  }
  try {
    const byAppid = parseAppInfo(buffer);
    cache = { file, mtimeMs: stat.mtimeMs, size: stat.size, byAppid };
    debug.log(`[steam-appinfo] read ${byAppid.size} app record(s) from the local Steam cache in ${Date.now() - started}ms`);
    return byAppid;
  } catch (err) {
    // A format Steam changed under us is not a reason to fail a scan - every caller has a fallback.
    debug.log(`[steam-appinfo] could not read the local Steam app cache: ${err.message || err}`);
    cache = { file, mtimeMs: stat.mtimeMs, size: stat.size, byAppid: new Map() };
    return cache.byAppid;
  }
}

// Drop the parsed catalogue: worth keeping during a scan, but the Watchdog only asks per-appid
// and would otherwise hold the memory all session.
module.exports.releaseCache = () => {
  cache = {};
};

module.exports.load = load;
module.exports.parseAppInfo = parseAppInfo;

// Whether this Steam folder holds a catalogue in either layout, without parsing it.
module.exports.hasCatalogue = (steamPath) => {
  const appcache = path.join(String(steamPath || ''), 'appcache');
  if (fs.existsSync(path.join(appcache, 'appinfo.vdf'))) return true;
  try {
    return fs.readdirSync(path.join(appcache, 'appinfo')).some((name) => SHARD_FILE.test(name));
  } catch {
    return false;
  }
};

module.exports.lookup = (steamPath, appid) => {
  const byAppid = load(steamPath);
  return (byAppid && byAppid.get(String(appid))) || null;
};

// Steam's own type ('game'|'dlc'|'demo'|...), or '' when the appid is not in the local cache.
// Callers must treat '' as "unknown", never as "not a game".
module.exports.typeOf = (steamPath, appid) => {
  const entry = module.exports.lookup(steamPath, appid);
  return entry ? entry.type : '';
};

// { <steam language>: title } from the local catalogue, or null when Steam keeps no translation.
module.exports.localizedNamesOf = (steamPath, appid) => {
  const entry = module.exports.lookup(steamPath, appid);
  return entry && entry.nameLocalized ? { ...entry.nameLocalized } : null;
};

module.exports.nameOf = (steamPath, appid) => {
  const entry = module.exports.lookup(steamPath, appid);
  return entry && entry.name ? entry.name : '';
};

// Playable types a user expects in their library. 'beta' counts (e.g. a beta-branch app is the
// game); demos, DLC, soundtracks and tools do not.
const LIBRARY_TYPES = new Set(['game', 'beta']);
module.exports.LIBRARY_TYPES = LIBRARY_TYPES;

// The same verdict for an entry already in hand, so a caller judging many appids parses once.
function libraryVerdict(entry) {
  const type = entry ? entry.type : '';
  if (!type) return null; // unknown: let the caller decide, do not claim it is not a game
  return LIBRARY_TYPES.has(type);
}
module.exports.libraryVerdict = libraryVerdict;

module.exports.isLibraryGame = (steamPath, appid) => libraryVerdict(module.exports.lookup(steamPath, appid));
