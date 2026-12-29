'use strict';

// A Social Club metadata.dat (app/parser/rockstarMetadata.js) with one table of achievement names, in order.
function metadataBytes(names) {
  const strings = names.flatMap((name) => [name, 'earned', 'locked']);
  const pool = Buffer.from(strings.join(''), 'utf8');
  const header = Buffer.alloc(36);
  Buffer.from([1, 0, 2, 0]).copy(header, 0);
  [7, 99, 1, strings.length, strings.length, 0, strings.length * 2, pool.length].forEach((v, i) => header.writeUInt32BE(v, 4 + i * 4));
  const offsets = Buffer.alloc(strings.length * 2);
  let end = 0;
  strings.forEach((s, i) => offsets.writeUInt16BE((end += Buffer.byteLength(s)), i * 2));
  return Buffer.concat([header, offsets, pool]);
}

module.exports = { metadataBytes };
