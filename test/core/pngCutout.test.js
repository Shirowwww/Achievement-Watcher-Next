'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');

const { isCutoutPng } = require('../../app/util/pngCutout.js');

const SIDE = 40;
const chunk = (type, body) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(body.length);
  return Buffer.concat([length, Buffer.from(type, 'latin1'), body, Buffer.alloc(4)]);
};

function png({ type, depth = 8, rows, extra = [], interlaced = 0 }) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(SIDE, 0);
  header.writeUInt32BE(SIDE, 4);
  header.set([depth, type, 0, 0, interlaced], 8);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, chunk('IHDR', header), ...extra, chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}

// RGBA rows with the "up" filter: only the first carries the values, as real encoders do.
const rgba = (alphaAt) =>
  Array.from({ length: SIDE }, (_, y) => {
    const row = Buffer.alloc(1 + SIDE * 4);
    row[0] = 2;
    for (let x = 0; x < SIDE; x++) row[1 + x * 4 + 3] = (alphaAt(x, y) - (y ? alphaAt(x, y - 1) : 0)) & 0xff;
    return row;
  });

const disc = (x, y) => (Math.hypot(x - SIDE / 2, y - SIDE / 2) < 15 ? 255 : 0);
const roundedTile = (x, y) => (Math.min(x, SIDE - 1 - x) + Math.min(y, SIDE - 1 - y) < 5 ? 0 : 255);

test('a picture with nothing around it is a cut-out, a tile is not, rounded corners included', () => {
  assert.equal(isCutoutPng(png({ type: 6, rows: rgba(disc) })), true);
  assert.equal(isCutoutPng(png({ type: 6, rows: rgba(roundedTile) })), false);
  assert.equal(isCutoutPng(png({ type: 6, rows: rgba(() => 255) })), false);
});

test('a palette picture is judged on its transparent colour', () => {
  const rows = Array.from({ length: SIDE }, (_, y) => {
    const row = Buffer.alloc(1 + SIDE / 8);
    for (let x = 0; x < SIDE; x++) if (disc(x, y)) row[1 + (x >> 3)] |= 0x80 >> (x & 7);
    return row;
  });
  const palette = chunk('PLTE', Buffer.from([0, 0, 0, 255, 255, 255]));
  assert.equal(isCutoutPng(png({ type: 3, depth: 1, rows, extra: [palette, chunk('tRNS', Buffer.from([0]))] })), true);
  assert.equal(isCutoutPng(png({ type: 3, depth: 1, rows, extra: [palette] })), false);
});

test('a file that is damaged, interlaced or no PNG is never a cut-out', () => {
  const whole = png({ type: 6, rows: rgba(disc) });
  assert.equal(isCutoutPng(whole.subarray(0, 60)), false);
  assert.equal(isCutoutPng(png({ type: 6, rows: rgba(disc), interlaced: 1 })), false);
  assert.equal(isCutoutPng(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), false);
  assert.equal(isCutoutPng(null), false);
});
