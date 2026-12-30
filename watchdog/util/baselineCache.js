'use strict';

const fs = require('fs');
const path = require('path');
const { userDataDir } = require('./userData.js');
const { sharedAppModulePath } = require('./sharedAppModule.js');
const { writeFileAtomicSync } = require(sharedAppModulePath('util/replaceFile.js'));
const { consoleBaselineDir, baselineFileName } = require(sharedAppModulePath('util/dataLayout.js'));

/*
  The unlock baseline each live watcher diffs against, in one place.

  Seven watchers - ShadPS4, RPCS3, Xenia, XLiveLessNess, EA, GOG and Ubisoft - each carried their own
  copy of the same three functions: name a file after the game, read the list of ids already seen,
  write it back. The copies were identical apart from a filename prefix and a log tag, which is how
  the same fix ends up in one of them and not the other six.

  The write is atomic here, which none of the copies were: a baseline truncated by a crash or a full
  disk reads back as "this game has nothing unlocked yet", and every achievement already earned is
  then announced again.
*/
const CACHE_DIR = consoleBaselineDir(userDataDir());

/*
  `prefix` keeps one watcher's files apart from another's in the shared folder. ShadPS4 passes none,
  because its files were written without one before this existed and are still read.
*/
function createBaselineCache({ prefix = '', tag = prefix || 'watch', dir = CACHE_DIR, debug } = {}) {
  const fileFor = (key) => path.join(dir, baselineFileName(prefix, key));

  // null means "never seen", which is what tells a first sight from a game with nothing unlocked.
  const load = (key) => {
    try {
      return JSON.parse(fs.readFileSync(fileFor(key), 'utf8'));
    } catch {
      return null;
    }
  };

  const write = (key, data) => {
    try {
      writeFileAtomicSync(fileFor(key), JSON.stringify(data));
    } catch (err) {
      debug?.warn?.(`[${tag}] cache save failed for ${key}: ${err}`);
    }
  };

  const hasCopy = (cache, copy) => Array.isArray(cache?.copies?.[copy]);
  // Copies that sit beside another: one whose seed failed must not take that one's list for its own.
  const beside = new Set();
  const lookedAt = new Set();

  return {
    file: fileFor,
    load,

    // True once per process: unlocks earned while AW Next was closed are taken in silently then,
    // or the next one would announce them all. A settings reload is not a first look.
    firstLook(key, copy = '') {
      const id = `${key}|${copy}`;
      if (lookedAt.has(id)) return false;
      lookedAt.add(id);
      return true;
    },

    // Adds to a baseline and never removes: a file read halfway must not make its unlocks new again.
    takeIn(key, unlocked, copy = null) {
      const known = (copy === null ? load(key) : this.loadCopy(key, copy))?.unlocked;
      const all = Array.isArray(known) ? [...known] : [];
      const seen = new Set(all.map(String));
      for (const id of unlocked) if (!seen.has(String(id))) all.push(id);
      if (copy === null) this.save(key, all);
      else this.saveCopy(key, copy, all);
    },

    save: (key, unlocked) => write(key, { unlocked: Array.from(unlocked || []) }),

    // A game held by several installs or accounts keeps one list each. `unlocked` stays their union,
    // because reset and relock only edit that field. `appeared`: this copy came while watching.
    loadCopy(key, copy, appeared = false) {
      const cache = load(key);
      if (!cache || !Array.isArray(cache.unlocked)) return cache;
      if (!hasCopy(cache, copy)) return beside.has(`${key}|${copy}`) || (appeared && cache.copies) ? null : cache;
      const allowed = new Set(cache.unlocked.map(String));
      return { ...cache, unlocked: cache.copies[copy].filter((id) => allowed.has(String(id))) };
    },

    saveCopy(key, copy, unlocked) {
      const cache = load(key);
      const allowed = new Set((Array.isArray(cache?.unlocked) ? cache.unlocked : []).map(String));
      const copies = {};
      for (const [other, ids] of Object.entries(cache?.copies || {})) copies[other] = ids.filter((id) => allowed.has(String(id)));
      copies[copy] = Array.from(unlocked || []);
      write(key, { unlocked: [...new Set(Object.values(copies).flat())], copies });
    },

    // A lone copy with no list of its own inherits the stored one; beside another, it seeds its own.
    needsSeed(key, copy, shared) {
      const cache = load(key);
      if (shared) beside.add(`${key}|${copy}`);
      else beside.delete(`${key}|${copy}`);
      return !cache || (shared && !hasCopy(cache, copy));
    },
  };
}

module.exports = { createBaselineCache, CACHE_DIR };
