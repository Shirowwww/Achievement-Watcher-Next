'use strict';

// SteamStub runs first because the exe's entry point, or in some variants a TLS callback, points into
// its ".bind" section. An exe unpacked with the section kept (Steamless' "keep bind section", scene
// releases that unpack their own way) has the entry point back in the game's code: nothing is left
// to remove, and asking about it confused the user on a RUNE release that started fine.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const pe = require('../../app/util/pe.js');

const SECTION_SIZE = 0x1000;
const IMAGE_BASE_64 = 0x140000000n;
const IMAGE_BASE_32 = 0x400000;

/*
  A PE image with one 0x1000 section per name at RVA 0x1000, 0x2000, ... and raw data at
  0x400, 0x1400, ... The entry point lands at the start of `entry`; `tlsCallbackIn` puts a TLS
  directory in the first section with one callback pointing into the named section.
*/
function buildPe({ sections, entry, tlsCallbackIn = null, is64 = true }) {
  const peOff = 0x80;
  const sizeOpt = is64 ? 0xf0 : 0xe0;
  const rawStart = 0x400;
  const buf = Buffer.alloc(rawStart + sections.length * SECTION_SIZE, 0);
  const rvaOf = (name) => SECTION_SIZE * (sections.indexOf(name) + 1);
  buf.write('MZ', 0, 'ascii');
  buf.writeUInt32LE(peOff, 0x3c);
  buf.writeUInt32LE(0x00004550, peOff);
  buf.writeUInt16LE(is64 ? 0x8664 : 0x014c, peOff + 4);
  buf.writeUInt16LE(sections.length, peOff + 6);
  buf.writeUInt16LE(sizeOpt, peOff + 20);
  const opt = peOff + 24;
  buf.writeUInt16LE(is64 ? 0x20b : 0x10b, opt);
  buf.writeUInt32LE(rvaOf(entry) + 0x10, opt + 16);
  if (is64) buf.writeBigUInt64LE(IMAGE_BASE_64, opt + 24);
  else buf.writeUInt32LE(IMAGE_BASE_32, opt + 28);
  const table = opt + sizeOpt;
  sections.forEach((name, i) => {
    const at = table + i * 40;
    buf.write(name, at, 8, 'latin1');
    buf.writeUInt32LE(SECTION_SIZE, at + 8);
    buf.writeUInt32LE(SECTION_SIZE * (i + 1), at + 12);
    buf.writeUInt32LE(SECTION_SIZE, at + 16);
    buf.writeUInt32LE(rawStart + SECTION_SIZE * i, at + 20);
  });
  if (tlsCallbackIn) {
    // TLS directory at the start of the first section, its callback array right after it.
    const tlsRva = SECTION_SIZE;
    const arrayRva = tlsRva + 0x40;
    const dirs = opt + (is64 ? 112 : 96);
    buf.writeUInt32LE(tlsRva, dirs + 9 * 8);
    buf.writeUInt32LE(is64 ? 40 : 24, dirs + 9 * 8 + 4);
    const tlsFile = rawStart;
    const arrayFile = rawStart + 0x40;
    const callbackRva = rvaOf(tlsCallbackIn) + 0x20;
    if (is64) {
      buf.writeBigUInt64LE(IMAGE_BASE_64 + BigInt(arrayRva), tlsFile + 24);
      buf.writeBigUInt64LE(IMAGE_BASE_64 + BigInt(callbackRva), arrayFile);
    } else {
      buf.writeUInt32LE(IMAGE_BASE_32 + arrayRva, tlsFile + 12);
      buf.writeUInt32LE(IMAGE_BASE_32 + callbackRva, arrayFile);
    }
  }
  return buf;
}

function withExe(t, image) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-stub-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'game.exe');
  fs.writeFileSync(file, image);
  return file;
}

test('an exe whose entry point runs in .bind is protected', (t) => {
  const exe = withExe(t, buildPe({ sections: ['.text', '.rdata', '.bind'], entry: '.bind' }));
  assert.equal(pe.detectSteamStub(exe), true);
});

test('a 32-bit exe whose entry point runs in .bind is protected', (t) => {
  const exe = withExe(t, buildPe({ sections: ['.text', '.bind'], entry: '.bind', is64: false }));
  assert.equal(pe.detectSteamStub(exe), true);
});

test('an unpacked exe that kept its .bind section but starts in its own code is not protected', (t) => {
  const exe = withExe(t, buildPe({ sections: ['.text', '.rdata', '.bind'], entry: '.text' }));
  assert.equal(pe.detectSteamStub(exe), false);
});

test('a stub started from a TLS callback is protected even with the entry point in the code', (t) => {
  const exe64 = withExe(t, buildPe({ sections: ['.text', '.bind'], entry: '.text', tlsCallbackIn: '.bind' }));
  assert.equal(pe.detectSteamStub(exe64), true);
  const exe32 = withExe(t, buildPe({ sections: ['.text', '.bind'], entry: '.text', tlsCallbackIn: '.bind', is64: false }));
  assert.equal(pe.detectSteamStub(exe32), true);
});

test('TLS callbacks in the game code do not make an exe protected', (t) => {
  const exe = withExe(t, buildPe({ sections: ['.text', '.bind'], entry: '.text', tlsCallbackIn: '.text' }));
  assert.equal(pe.detectSteamStub(exe), false);
});

test('an exe with no .bind section is not protected', (t) => {
  const exe = withExe(t, buildPe({ sections: ['.text', '.rdata', '.data'], entry: '.text' }));
  assert.equal(pe.detectSteamStub(exe), false);
});
