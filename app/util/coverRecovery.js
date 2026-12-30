'use strict';

/*
  The library's network cover chain (Steam CDN, SteamDB, SteamGridDB) runs for a game whose schema has
  no usable art. When every source answered "none" the answer is remembered on disk for days, so the
  next window opening paints the fallback tile at once instead of walking the chain (and launching a
  headless browser for SteamDB) again. A failure is never remembered: a timeout, a refused connection
  or a browser that would not start says nothing about the cover. One lookup per key runs at a time.
*/

const fs = require('fs');
const path = require('path');
const { youngerThan } = require('./cacheFreshness.js');

const MISS_TTL_MS = 3 * 24 * 60 * 60 * 1000;
const MISSING = Object.freeze({ path: null, source: null, reason: 'missing' });

// Same shape as the Steam negative cache (parser/steam.js): one JSON map of key -> stamp, read once.
function createCoverMissStore({ file, ttlMs = MISS_TTL_MS, now = Date.now } = {}) {
  let misses = null;
  const load = () => {
    if (misses) return misses;
    misses = new Map();
    try {
      for (const [key, at] of Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')) || {})) {
        if (youngerThan(now() - Number(at), ttlMs)) misses.set(key, Number(at));
      }
    } catch {
      /* missing or corrupt: the same as empty */
    }
    return misses;
  };
  const save = () => {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(Object.fromEntries(load())));
    } catch {
      /* the in-memory copy still serves this session */
    }
  };
  return {
    // Checked on every call: a window open for days must not serve a miss past its lifetime.
    has(key) {
      const at = load().get(key);
      if (at === undefined) return false;
      if (youngerThan(now() - at, ttlMs)) return true;
      misses.delete(key);
      return false;
    },
    add(key) {
      load().set(key, now());
      save();
    },
    forget(key) {
      if (load().delete(key)) save();
    },
    clear() {
      load().clear();
      save();
    },
  };
}

// `run` resolves { path, source, reason } and says reason 'failed' for anything that is not an answer.
function createCoverRecovery({ store }) {
  const inFlight = new Map();
  return {
    resolve(key, { force = false } = {}, run) {
      if (force) {
        inFlight.delete(key);
        store.forget(key);
      }
      if (inFlight.has(key)) return inFlight.get(key);
      if (store.has(key)) return Promise.resolve(MISSING);
      const pending = Promise.resolve().then(run);
      inFlight.set(key, pending);
      pending.then(
        (result) => {
          // A settled lookup leaves inFlight: a miss is served by the store, a find by the caller.
          if (inFlight.get(key) === pending) inFlight.delete(key);
          if (result && !result.path && result.reason === 'missing') store.add(key);
        },
        () => {
          if (inFlight.get(key) === pending) inFlight.delete(key);
        }
      );
      return pending;
    },
    clear() {
      inFlight.clear();
      store.clear();
    },
  };
}

module.exports = { createCoverRecovery, createCoverMissStore, MISS_TTL_MS };
