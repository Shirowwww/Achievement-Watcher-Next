'use strict';

const zlib = require('zlib');

/*
  Whether a PNG is a cut-out: a picture that stands on its own, with no square behind it. A tile with
  rounded corners also has transparent pixels, so what counts is its outline: at least half of it
  must be see-through. Anything this cannot read is not a cut-out.
*/
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PALETTE = 3;
// Channels per pixel for the colour types that can carry transparency: palette, grey + alpha, RGBA.
const CHANNELS = { [PALETTE]: 1, 4: 2, 6: 4 };
const MAX_SIDE = 2048;
const OPAQUE_FROM = 128;
const MIN_CLEAR_SHARE = 0.5;
// The outline is read a little inside the edge: a soft one-pixel margin says nothing about the tile.
const INSET_DIVISOR = 40;

function readChunks(png) {
  const found = { header: null, transparency: null, data: [] };
  for (let at = SIGNATURE.length; at + 12 <= png.length; ) {
    const length = png.readUInt32BE(at);
    const type = png.toString('latin1', at + 4, at + 8);
    const body = png.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') found.header = body;
    else if (type === 'tRNS') found.transparency = body;
    else if (type === 'IDAT') found.data.push(body);
    else if (type === 'IEND') break;
    at += 12 + length;
  }
  return found;
}

function paeth(left, up, corner) {
  const guess = left + up - corner;
  const [a, b, c] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
  if (a <= b && a <= c) return left;
  return b <= c ? up : corner;
}

// Undoes the row filters in place; each row keeps its leading filter byte.
function unfilter(raw, height, rowBytes, pixelBytes) {
  const stride = rowBytes + 1;
  for (let y = 0; y < height; y++) {
    const start = y * stride + 1;
    const filter = raw[start - 1];
    for (let x = 0; filter && x < rowBytes; x++) {
      const at = start + x;
      const left = x >= pixelBytes ? raw[at - pixelBytes] : 0;
      const up = y ? raw[at - stride] : 0;
      const corner = y && x >= pixelBytes ? raw[at - stride - pixelBytes] : 0;
      const predicted = [0, left, up, (left + up) >> 1, filter === 4 ? paeth(left, up, corner) : 0][filter] || 0;
      raw[at] = (raw[at] + predicted) & 0xff;
    }
  }
}

function alphaReader(raw, { width, depth, type, rowBytes }, transparency) {
  const stride = rowBytes + 1;
  if (type === PALETTE) {
    const mask = (1 << depth) - 1;
    return (x, y) => {
      const bit = x * depth;
      const index = (raw[y * stride + 1 + (bit >> 3)] >> (8 - depth - (bit & 7))) & mask;
      return index < transparency.length ? transparency[index] : 255;
    };
  }
  // A 16-bit sample is judged on its high byte.
  const pixelBytes = rowBytes / width;
  const alphaAt = pixelBytes - depth / 8;
  return (x, y) => raw[y * stride + 1 + x * pixelBytes + alphaAt];
}

function clearShareOfOutline(alpha, width, height) {
  const inset = Math.max(1, Math.floor(width / INSET_DIVISOR));
  let clear = 0;
  for (let x = 0; x < width; x++) clear += (alpha(x, inset) < OPAQUE_FROM) + (alpha(x, height - 1 - inset) < OPAQUE_FROM);
  for (let y = 0; y < height; y++) clear += (alpha(inset, y) < OPAQUE_FROM) + (alpha(width - 1 - inset, y) < OPAQUE_FROM);
  return clear / (2 * (width + height));
}

function isCutoutPng(png) {
  if (!Buffer.isBuffer(png) || !png.subarray(0, SIGNATURE.length).equals(SIGNATURE)) return false;
  try {
    const { header, transparency, data } = readChunks(png);
    const [width, height, depth, type, interlaced] = [header.readUInt32BE(0), header.readUInt32BE(4), header[8], header[9], header[12]];
    const channels = CHANNELS[type];
    if (!channels || interlaced || (type === PALETTE ? !transparency || depth > 8 : depth < 8)) return false;
    if (width < 4 || height < 4 || width > MAX_SIDE || height > MAX_SIDE) return false;
    const rowBytes = Math.ceil((width * channels * depth) / 8);
    const size = height * (rowBytes + 1);
    const raw = zlib.inflateSync(Buffer.concat(data), { maxOutputLength: size });
    if (raw.length !== size) return false;
    unfilter(raw, height, rowBytes, Math.max(1, (channels * depth) >> 3));
    return clearShareOfOutline(alphaReader(raw, { width, depth, type, rowBytes }, transparency), width, height) >= MIN_CLEAR_SHARE;
  } catch {
    return false; // a damaged file
  }
}

module.exports = { isCutoutPng };
