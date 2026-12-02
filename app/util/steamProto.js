'use strict';

/*
  The few protobuf wire rules the Steam store's /um/ calls need: varints, 64-bit fixed fields and
  length-delimited ones. Steam stopped handing web pages a Web API token on 2026-12-02 and its own
  store now speaks to these services in protobuf, signed in by its cookies; a whole protobuf library
  for three messages would weigh more than the messages.
*/

const WIRE_VARINT = 0;
const WIRE_FIXED64 = 1;
const WIRE_BYTES = 2;
const WIRE_FIXED32 = 5;

function varintBytes(value) {
  let n = BigInt(value);
  if (n < 0n) throw new Error('steam-proto-negative-varint');
  const out = [];
  while (n > 127n) {
    out.push(Number(n & 127n) | 128);
    n >>= 7n;
  }
  out.push(Number(n));
  return out;
}

const keyBytes = (no, wire) => varintBytes((BigInt(no) << 3n) | BigInt(wire));

// [{ no, varint }] | [{ no, bool }] | [{ no, fixed64 }]: the request fields, in order.
function encode(fields) {
  const out = [];
  for (const field of fields) {
    if ('fixed64' in field) {
      let n = BigInt(field.fixed64);
      out.push(...keyBytes(field.no, WIRE_FIXED64));
      for (let i = 0; i < 8; i++) {
        out.push(Number(n & 255n));
        n >>= 8n;
      }
    } else if ('bool' in field) {
      out.push(...keyBytes(field.no, WIRE_VARINT), field.bool ? 1 : 0);
    } else {
      out.push(...keyBytes(field.no, WIRE_VARINT), ...varintBytes(field.varint));
    }
  }
  return Uint8Array.from(out);
}

// Field number -> every value it carried: BigInt for numbers, Uint8Array for nested data and text.
function decode(bytes) {
  const buf = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes || []);
  const fields = new Map();
  let at = 0;
  const readVarint = () => {
    let value = 0n;
    for (let shift = 0n; ; shift += 7n) {
      if (at >= buf.length || shift > 63n) throw new Error('steam-proto-truncated');
      const byte = BigInt(buf[at++]);
      value |= (byte & 127n) << shift;
      if (byte < 128n) return value;
    }
  };
  const take = (length) => {
    if (at + length > buf.length) throw new Error('steam-proto-truncated');
    const slice = buf.subarray(at, at + length);
    at += length;
    return slice;
  };
  while (at < buf.length) {
    const key = readVarint();
    const no = Number(key >> 3n);
    const wire = Number(key & 7n);
    let value;
    if (wire === WIRE_VARINT) value = readVarint();
    else if (wire === WIRE_FIXED64) value = take(8).reduceRight((sum, byte) => (sum << 8n) | BigInt(byte), 0n);
    else if (wire === WIRE_BYTES) value = take(Number(readVarint()));
    else if (wire === WIRE_FIXED32) value = BigInt(take(4).reduceRight((sum, byte) => sum * 256 + byte, 0));
    else throw new Error(`steam-proto-wire-${wire}`);
    if (!fields.has(no)) fields.set(no, []);
    fields.get(no).push(value);
  }
  return fields;
}

const all = (fields, no) => fields.get(no) || [];
const first = (fields, no) => all(fields, no)[0];

// A number field as a JavaScript number (0 when absent), and an id field as its decimal string.
const number = (fields, no) => Number(typeof first(fields, no) === 'bigint' ? first(fields, no) : 0);
const id = (fields, no) => (typeof first(fields, no) === 'bigint' ? first(fields, no).toString() : '');
const text = (fields, no) => (first(fields, no) instanceof Uint8Array ? Buffer.from(first(fields, no)).toString('utf8') : '');

module.exports = { encode, decode, all, first, number, id, text };
