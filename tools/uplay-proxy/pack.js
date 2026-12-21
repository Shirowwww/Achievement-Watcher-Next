'use strict';

/*
  Packs the built proxy into aw-uplay-proxy.zip, byte-identical from identical inputs: entries in a
  fixed order, stored (no compressor version to vary), a fixed 1980-01-01 timestamp, no extra fields.
  Usage: node pack.js <outDir>   (reads the DLLs and SHA256SUMS there, LICENSE and README.txt here)
*/

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const ZIP_NAME = 'aw-uplay-proxy.zip';
const DLLS = ['uplay_r1_proxy32.dll', 'uplay_r1_proxy64.dll', 'uplay_r2_proxy32.dll', 'uplay_r2_proxy64.dll'];
const DOS_DATE = (0 << 9) | (1 << 5) | 1; // 1980-01-01, the earliest a zip can say
const DOS_TIME = 0;

function entries(outDir) {
  const here = __dirname;
  return [
    ...DLLS.map((name) => [name, path.join(outDir, name)]),
    ['SHA256SUMS', path.join(outDir, 'SHA256SUMS')],
    ['LICENSE', path.join(here, 'LICENSE')],
    ['README.txt', path.join(here, 'README.txt')],
  ].map(([name, file]) => ({ name, data: fs.readFileSync(file) }));
}

function localHeader(entry, crc) {
  const name = Buffer.from(entry.name, 'latin1');
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(10, 4); // version needed: stored
  header.writeUInt16LE(0, 6);
  header.writeUInt16LE(0, 8); // method: stored
  header.writeUInt16LE(DOS_TIME, 10);
  header.writeUInt16LE(DOS_DATE, 12);
  header.writeUInt32LE(crc, 14);
  header.writeUInt32LE(entry.data.length, 18);
  header.writeUInt32LE(entry.data.length, 22);
  header.writeUInt16LE(name.length, 26);
  header.writeUInt16LE(0, 28);
  return Buffer.concat([header, name]);
}

function centralHeader(entry, crc, offset) {
  const name = Buffer.from(entry.name, 'latin1');
  const header = Buffer.alloc(46);
  header.writeUInt32LE(0x02014b50, 0);
  header.writeUInt16LE(20, 4); // made by: MS-DOS, spec 2.0
  header.writeUInt16LE(10, 6);
  header.writeUInt16LE(0, 8);
  header.writeUInt16LE(0, 10);
  header.writeUInt16LE(DOS_TIME, 12);
  header.writeUInt16LE(DOS_DATE, 14);
  header.writeUInt32LE(crc, 16);
  header.writeUInt32LE(entry.data.length, 20);
  header.writeUInt32LE(entry.data.length, 24);
  header.writeUInt16LE(name.length, 28);
  header.writeUInt32LE(0, 38); // no external attributes
  header.writeUInt32LE(offset, 42);
  return Buffer.concat([header, name]);
}

// A stored zip of [{ name, data }], in the order given.
function zipBuffer(list) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const entry of list) {
    const crc = zlib.crc32(entry.data);
    const local = localHeader(entry, crc);
    central.push(centralHeader(entry, crc, offset));
    parts.push(local, entry.data);
    offset += local.length + entry.data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length, 8);
  end.writeUInt16LE(central.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}

function pack(outDir) {
  const zip = path.join(outDir, ZIP_NAME);
  fs.writeFileSync(zip, zipBuffer(entries(outDir)));
  return zip;
}

if (require.main === module) {
  if (!process.argv[2]) {
    process.stderr.write('usage: node pack.js <outDir>\n');
    process.exit(2);
  }
  process.stdout.write(`${pack(path.resolve(process.argv[2]))}\n`);
}

module.exports = { ZIP_NAME, DLLS, pack, zipBuffer };
