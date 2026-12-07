'use strict';

/*
  The game picture a notification shows (an imported SAN theme's "game art", a preset's hero image, a
  toast's hero) when the source that announced the unlock sent none. Console, port and launcher
  watchers know the achievement, not the game's art; the app's library snapshot already holds it.
*/

const fs = require('fs');
const { fileStamp, sameStamp } = require('./fileStamp.js');
const { userDataDir } = require('./userData.js');
const { usableArtwork } = require('./playtimeArtwork.js');
const { steamHeaderImage } = require('./steamArtwork.js');
const { sharedAppModulePath } = require('./sharedAppModule.js');
const { snapshotFile } = require(sharedAppModulePath('util/librarySnapshot.js'));
const { rawAppId, steamAppidOf } = require(sharedAppModulePath('util/platformId.js'));

// One parsed snapshot per file, kept until the app writes a new one.
const indexes = new Map();

const lower = (value) => String(value == null ? '' : value).trim().toLowerCase();

// A source that has no art of its own puts an achievement icon in the header slot: not game art.
function achievementIcons(game) {
  const list = (game.achievement && Array.isArray(game.achievement.list) && game.achievement.list) || [];
  return new Set(list.flatMap((entry) => [entry && entry.icon, entry && entry.icongray]).filter(Boolean));
}

// The wide picture the library shows for a game, best first: its header, key art, then its cover.
function wideArtOf(game) {
  const img = game && game.img && typeof game.img === 'object' ? game.img : {};
  const icons = achievementIcons(game);
  const candidates = [img.header, img.background, img.portrait].map(usableArtwork);
  return candidates.find((value) => value && !icons.has(value)) || '';
}

function readIndex(file) {
  const stamp = fileStamp(file);
  const cached = indexes.get(file);
  if (cached && sameStamp(cached.stamp, stamp)) return cached.entries;
  let entries = [];
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const games = data && Array.isArray(data.games) ? data.games : [];
    entries = games
      .filter((game) => game && game.appid != null)
      .map((game) => ({ appid: String(game.appid), source: lower(game.source), steamappid: steamAppidOf(game), art: wideArtOf(game) }));
  } catch {
    entries = [];
  }
  indexes.set(file, { stamp, entries });
  return entries;
}

/*
  The library's entry for the game a notification names. The same source wins, and it may list the
  game under a namespaced id (`uplay-<id>`); a bare number another source also uses (a Ubisoft or EA
  id against a Steam appid) is never taken from a different source.
*/
function libraryEntryOf(message, options = {}) {
  const appid = String(message.appid == null ? '' : message.appid).trim();
  if (!appid) return null;
  const entries = readIndex(snapshotFile(options.userDataRoot || userDataDir()));
  const source = lower(message.source);
  const sameSource = entries.find((entry) => source && entry.source === source && (entry.appid === appid || rawAppId(entry.appid) === appid));
  if (sameSource) return sameSource;
  return entries.find((entry) => entry.appid === appid && (!source || !/^\d+$/.test(appid))) || null;
}

function numericId(value) {
  const id = String(value == null ? '' : value).trim();
  return /^\d+$/.test(id) ? id : '';
}

// Fills `message.image` when its source sent none: the library's art, else the game's Steam header.
function applyLibraryArt(message, options = {}) {
  if (!message || usableArtwork(message.image)) return message;
  let entry = null;
  try {
    entry = libraryEntryOf(message, options);
  } catch {
    entry = null;
  }
  const steamId = numericId(message.steamappid) || (entry && entry.steamappid) || '';
  const image = (entry && entry.art) || (steamId ? steamHeaderImage(steamId, options) : '');
  if (image) message.image = image;
  return message;
}

module.exports = { applyLibraryArt, wideArtOf };
