'use strict';

const fs = require('fs');
const path = require('path');
const { fileURLToPath } = require('url');

/*
  Steam's UI cannot read a file of this machine, so a local icon crosses the bridge as a data URI.
  This process has no image library: a file is sent as it is, if it is small enough.
*/

const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const MAX_FILE_BYTES = 192 * 1024;
const MAX_ENTRIES = 256;

function localFile(value) {
  if (/^file:\/\//i.test(value)) {
    try {
      return fileURLToPath(value);
    } catch {
      return '';
    }
  }
  return path.isAbsolute(value) ? value : '';
}

function createThumbnails({ maxBytes = MAX_FILE_BYTES, maxEntries = MAX_ENTRIES } = {}) {
  const cache = new Map();

  function dataUri(file) {
    const type = TYPES[path.extname(file).toLowerCase()];
    if (!type) return '';
    let stat;
    try {
      stat = fs.statSync(file);
    } catch {
      return '';
    }
    if (!stat.isFile() || stat.size > maxBytes) return '';
    const signature = `${stat.size}:${stat.mtimeMs}`;
    const known = cache.get(file);
    if (known && known.signature === signature) {
      cache.delete(file);
      cache.set(file, known);
      return known.value;
    }
    let value = '';
    try {
      value = `data:${type};base64,${fs.readFileSync(file).toString('base64')}`;
    } catch {}
    cache.set(file, { signature, value });
    while (cache.size > maxEntries) cache.delete(cache.keys().next().value);
    return value;
  }

  // A web address passes as it is; a local picture becomes a data URI; anything else, nothing.
  function iconFor(value) {
    const raw = typeof value === 'string' ? value.trim() : '';
    if (!raw) return '';
    if (/^https:\/\//i.test(raw)) return raw;
    const file = localFile(raw);
    return file ? dataUri(file) : '';
  }

  return { iconFor };
}

module.exports = { createThumbnails, MAX_FILE_BYTES };
