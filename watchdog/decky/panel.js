'use strict';

const fs = require('fs');
const path = require('path');
const notifyStrings = require('../util/notifyStrings.js');
const { countsOf } = require('../steamBridge.js');

/*
  What the Decky Quick Access panel shows: one game's achievements, Unlocked then Locked, pins first
  among the locked ones, searched, filtered and cut into pages. Read-only: pins are changed by the
  app (deckyCommand over IPC), which owns cfg/achievement-pins.json.
*/

const FILTERS = ['all', 'locked', 'unlocked', 'pinned'];
const PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const MAX_SEARCH = 200;
const ICON_BUDGET_BYTES = 512 * 1024;
const MAX_GAMES = 500;

const LABELS = ['openApp', 'showOverlay', 'refresh', 'search', 'game', 'currentGame', 'all', 'locked', 'unlocked', 'pinned', 'pin', 'unpin', 'previous', 'next', 'loading', 'empty', 'noGame'];

// The panel's words in AW's language, from the `watchdog` locale section (decky* keys); English fills gaps.
function labelsFor(lang) {
  const strings = notifyStrings.forLang(String(lang || 'english'));
  const labels = {};
  for (const name of LABELS) {
    const value = strings[`decky${name[0].toUpperCase()}${name.slice(1)}`];
    if (typeof value === 'string' && value) labels[name] = value;
  }
  return labels;
}

function readPins(userData, appid) {
  try {
    const map = JSON.parse(fs.readFileSync(path.join(userData, 'cfg', 'achievement-pins.json'), 'utf8'));
    const list = map && typeof map === 'object' ? map[String(appid)] : null;
    return Array.isArray(list) ? list.filter((name) => typeof name === 'string') : [];
  } catch {
    return [];
  }
}

const identity = { urlFor: (value) => (typeof value === 'string' ? value : '') };

// Which game: the one the user picked, else the one this machine sees running, else what Steam runs.
function pickGame(library, { game, running } = {}, runningAppid) {
  if (typeof game === 'string' && game) return { game: library.game({ id: game }, identity), selection: 'chosen' };
  if (runningAppid) {
    const found = library.game({ id: String(runningAppid) }, identity);
    if (found) return { game: found, selection: 'running' };
  }
  if (running && typeof running === 'object') {
    const request = { steamAppId: running.steamAppId, name: typeof running.name === 'string' ? running.name : '' };
    const found = library.game({ request }, identity);
    if (found) return { game: found, selection: 'steam' };
  }
  return { game: null, selection: 'none' };
}

function intIn(value, min, max, fallback) {
  return Number.isSafeInteger(value) ? Math.max(min, Math.min(max, value)) : fallback;
}

function rowsOf(game, pins, { search, filter }) {
  const pinned = new Set(pins);
  const term = String(search || '').slice(0, MAX_SEARCH).toLocaleLowerCase();
  const chosen = FILTERS.includes(filter) ? filter : 'all';
  const rows = game.achievements
    // A hidden achievement keeps its description out of sight (and search) until unlocked, as in the overlay.
    .map((item) => ({ ...item, description: item.hidden && !item.unlocked ? '' : item.description, pinned: !item.unlocked && pinned.has(item.id) }))
    .filter((row) => !term || `${row.name} ${row.description}`.toLocaleLowerCase().includes(term))
    .filter((row) => chosen === 'all' || (chosen === 'locked' ? !row.unlocked : chosen === 'unlocked' ? row.unlocked : row.pinned));
  // Grouped before paging, so pages run through Unlocked, then Locked with pins first.
  return rows.sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || Number(b.pinned) - Number(a.pinned));
}

function snapshot({ library, params = {}, runningAppid = null, userData, iconFor, lang = 'english' }) {
  const labels = labelsFor(lang);
  if (!library) return { game: null, selection: 'none', achievements: [], total: 0, offset: 0, limit: PAGE_SIZE, labels };
  const { game, selection } = pickGame(library, params, runningAppid);
  if (!game) return { game: null, selection, achievements: [], total: 0, offset: 0, limit: PAGE_SIZE, labels };
  const rows = rowsOf(game, readPins(userData, game.id), params);
  const offset = intIn(params.offset, 0, rows.length, 0);
  const limit = intIn(params.limit, 1, MAX_PAGE_SIZE, PAGE_SIZE);
  let budget = ICON_BUDGET_BYTES;
  const picture = (value) => {
    const icon = iconFor(value);
    if (!icon || icon.length > budget) return '';
    budget -= icon.length;
    return icon;
  };
  const achievements = rows.slice(offset, offset + limit).map((row) => ({
    id: row.id,
    title: row.name,
    description: row.description,
    unlocked: row.unlocked,
    unlockedAt: row.unlockedAt || 0,
    pinned: row.pinned,
    rarity: row.rarity == null ? null : row.rarity,
    progress: row.progress || null,
    icon: picture(row.unlocked ? row.icon : row.iconLocked),
  }));
  return {
    game: { id: game.id, name: game.name, ...countsOf(game) },
    selection,
    achievements,
    total: rows.length,
    offset,
    limit,
    labels,
  };
}

function gameList(library) {
  if (!library) return [];
  return library
    .games()
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, MAX_GAMES);
}

module.exports = { snapshot, gameList, readPins, labelsFor, FILTERS, PAGE_SIZE, LABELS };
