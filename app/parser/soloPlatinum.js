'use strict';

/*
  The games whose platinum leaves out what needs other people (<userData>/cfg/soloPlatinum.json).
  The game page turns it on and stores the names found there, so the Watchdog awards the same platinum
  without asking anything online: { appid: { on, steamappid, online, own, marks: { name: leftOut } } }.
  `own` is the game's own platinum, out of reach alone; `marks` are the user's corrections.
*/

const fs = require('fs');
const path = require('path');
const { writeFileAtomicSync, readStoreSync } = require('../util/replaceFile.js');

const CACHE_MS = 2000;

let cfgDir = null;
let cache = { at: 0, games: {} };

function setUserDataPath(dir) {
  if (!dir) return;
  cfgDir = path.join(dir, 'cfg');
  cache = { at: 0, games: {} };
}

const file = () => path.join(cfgDir || '', 'soloPlatinum.json');
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const names = (list) => (Array.isArray(list) ? list.map(String) : []);
const keyOf = (name) => String(name).toLowerCase();

// `strict` is for a read followed by a write: a locked file must not be saved back without its other games.
function read({ strict = false } = {}) {
  try {
    const saved = JSON.parse(readStoreSync(file(), 'utf8'));
    return isObject(saved) ? saved : {};
  } catch (err) {
    if (strict && !(err instanceof SyntaxError) && err.code !== 'ENOENT') throw err;
    return {};
  }
}

function games() {
  if (Date.now() - cache.at > CACHE_MS) cache = { at: Date.now(), games: read() };
  return cache.games;
}

function write(appid, record) {
  const all = read({ strict: true });
  if (record) all[String(appid)] = record;
  else delete all[String(appid)];
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  writeFileAtomicSync(file(), JSON.stringify(all));
  cache = { at: Date.now(), games: all };
}

function recordOf(appid) {
  const all = games();
  const id = String(appid);
  return Object.prototype.hasOwnProperty.call(all, id) && isObject(all[id]) ? all[id] : null;
}

/**
 * The achievements the game's platinum does not wait for, or null when it waits for everyone's.
 * @param {string} appid the game's id
 * @param {string} [steamappid] the Watchdog may follow a card under its Steam id, or the other way round
 * @returns {{ has: (name: string) => boolean }|null}
 */
function asideFor(appid, steamappid = '') {
  const alias = (id) => (id ? Object.values(games()).find((record) => isObject(record) && record.on && String(record.steamappid || '') === String(id)) : null);
  const record = recordOf(appid) || (steamappid && recordOf(steamappid)) || alias(steamappid) || alias(appid);
  if (!record || !record.on) return null;
  const aside = new Set([...names(record.online), ...names(record.own)].map(keyOf));
  for (const [name, leftOut] of Object.entries(isObject(record.marks) ? record.marks : {})) {
    if (leftOut) aside.add(keyOf(name));
    else aside.delete(keyOf(name));
  }
  return aside.size > 0 ? { has: (name) => aside.has(keyOf(name)) } : null;
}

const isOn = (appid) => recordOf(appid)?.on === true;

// `known` is what the page found: { steamappid, online, own }. The user's marks are kept, and so are the
// stored names when it found none: the tags may not be there yet, or offline.
function turnOn(appid, known) {
  const { marks = {}, ...stored } = recordOf(appid) || {};
  const found = names(known.online).length > 0 ? known : { ...known, online: stored.online, steamappid: stored.steamappid || known.steamappid };
  write(appid, { on: true, steamappid: String(found.steamappid || ''), online: names(found.online), own: names(found.own), marks });
}

function turnOff(appid) {
  const record = recordOf(appid);
  if (!record) return;
  write(appid, Object.keys(record.marks || {}).length ? { ...record, on: false } : null);
}

// Takes what the page found this time, for a game already on. Returns whether the names changed.
function refresh(appid, known) {
  const record = recordOf(appid);
  if (!record || !record.on || names(known.online).length === 0) return false;
  const same = (a, b) => JSON.stringify([...new Set(names(a))].sort()) === JSON.stringify([...new Set(names(b))].sort());
  if (same(record.online, known.online) && same(record.own, known.own) && String(record.steamappid || '') === String(known.steamappid || '')) return false;
  turnOn(appid, known);
  return true;
}

// The user's word on one achievement. On a game nothing was known of, the first one turns the choice on.
function mark(appid, name, leftOut, known = {}) {
  if (!isOn(appid)) turnOn(appid, known);
  const record = recordOf(appid);
  const marks = Object.fromEntries(Object.entries(record.marks || {}).filter(([marked]) => keyOf(marked) !== keyOf(name)));
  if (names(record.online).some((online) => keyOf(online) === keyOf(name)) !== leftOut) marks[String(name)] = leftOut;
  write(appid, names(record.online).length || Object.keys(marks).length ? { ...record, marks } : null);
}

module.exports = { setUserDataPath, asideFor, isOn, hasRecord: (appid) => recordOf(appid) !== null, turnOn, turnOff, refresh, mark };
