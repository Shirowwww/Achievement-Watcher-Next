'use strict';

const { sharedAppModulePath } = require('./sharedAppModule.js');
const { pathKey } = require(sharedAppModulePath('util/winHosts.js'));

/*
  Whether a reported change of a save is a write made just now. Windows reports a mere read of a file
  the same way, with its old date, so a write reported late (a game loading keeps the PC busy) counts
  once, when it was made since the watch began and no longer ago than LATE_MS.
*/
const PROMPT_MS = 1000;
const LATE_MS = 60 * 1000;

function createFreshWrites(watchedSince) {
  const handled = new Map();
  return (name, mtimeMs, seenAt) => {
    const key = pathKey(name);
    const known = handled.get(key) === mtimeMs;
    const age = seenAt - mtimeMs;
    const fresh = age <= PROMPT_MS || (!known && mtimeMs >= watchedSince && age <= LATE_MS);
    if (fresh) handled.set(key, mtimeMs);
    return fresh;
  };
}

module.exports = { createFreshWrites };
