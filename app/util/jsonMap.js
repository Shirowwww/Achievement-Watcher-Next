'use strict';

// The small JSON objects kept beside options.ini, one entry per game (appidOverride, schemaLanguage...).

const fs = require('fs');
const { readFileRetrySync } = require('./replaceFile.js');

// `strict` is for a read followed by a write: a store that exists but cannot be read (locked,
// EPERM) must not be replaced by a map holding a single entry. A broken one holds nothing to keep.
function readJsonMap(file, { strict = false } = {}) {
  try {
    const map = JSON.parse((strict ? readFileRetrySync : fs.readFileSync)(file, 'utf8'));
    return map && typeof map === 'object' && !Array.isArray(map) ? map : {};
  } catch (err) {
    if (strict && !(err instanceof SyntaxError) && err.code !== 'ENOENT') throw err;
    return {};
  }
}

module.exports = { readJsonMap };
