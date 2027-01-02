'use strict';

/*
  A game's wide art, with no title on it, for a preset that asks for it: the picture chosen for the
  game's page, then Steam's library hero, then SteamGridDB's, as the page itself does. Shared by the
  popup (electron/notificationArtwork.js) and the Watchdog's OBS page.
*/

const fs = require('fs');
const path = require('path');
const { iconCacheDir, iconCacheRoot } = require('./dataLayout.js');

const HERO_FILE = 'library_hero.jpg';
const STEAM_CDN = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps';
// A PlayStation list shares its name with older games: the console keeps them apart on SteamGridDB.
const PLAYSTATION_OF = { rpcs3: 'PS3', shadps4: 'PS4', kytyps5: 'PS5' };

const isSteamId = (value) => /^\d+$/.test(String(value || ''));

// Whether the preset in this folder paints the game's art and asked for the wide one.
function presetWantsWideArtwork(presetDir, optionsFile = 'aw-preset.json') {
  if (!presetDir) return false;
  try {
    const options = JSON.parse(fs.readFileSync(path.join(presetDir, optionsFile), 'utf8'));
    return Boolean(options) && options.bgMode === 'artwork' && options.artworkSource === 'wide';
  } catch {
    return false;
  }
}

// The game behind a notification's id: a Ubisoft or Epic game carries its Steam id in the index.
function gameOf(appid) {
  const entry = require('../parser/gameIndex.js').get(String(appid)) || {};
  const steamId = [entry.steamappid, appid].map((id) => String(id || '')).find(isSteamId) || '';
  return { steamId, name: String(entry.name || ''), portrait: String(entry.portraitUrl || ''), header: String(entry.headerUrl || '') };
}

function pickedBackground(appid) {
  const store = require('./backgroundStore.js');
  const picked = store.get(String(appid));
  return picked && store.isUsable(picked) ? picked : '';
}

/*
  Where to look, best first, each as { url, appid } for fetchIcon or a function that finds one.
  `searchImages` is the host's SteamGridDB lookup.
*/
function wideArtworkSources({ appid, name = '', platform = '' }, { searchImages } = {}) {
  const id = String(appid || '');
  if (!id) return [];
  const game = gameOf(id);
  const sources = [];
  const picked = pickedBackground(id);
  if (picked) sources.push({ url: picked, appid: id });
  if (game.steamId) sources.push({ url: HERO_FILE, appid: game.steamId });
  const title = String(name || game.name);
  if (searchImages && title) {
    sources.push(async () => {
      const images = await searchImages({ name: title, platform: PLAYSTATION_OF[platform] || 'PC', gameId: game.steamId || id });
      return images && images.background ? { url: images.background, appid: game.steamId || id } : null;
    });
  }
  return sources;
}

/*
  For the OBS page, which never downloads: the file already on disk, or else the address of Steam's
  hero, which the page tries itself. { file } or { url }, or null for a game with neither.
*/
function readyWideArtwork(userData, appid) {
  const id = String(appid || '');
  if (!id) return null;
  const picked = pickedBackground(id);
  if (picked) return /^https?:/i.test(picked) ? { url: picked } : { file: picked };
  const { steamId } = gameOf(id);
  if (!steamId) return null;
  const cached = path.join(iconCacheDir(userData, steamId), HERO_FILE);
  return fs.existsSync(cached) ? { file: cached } : { url: `${STEAM_CDN}/${steamId}/${HERO_FILE}` };
}

// Every library hero on disk, in a steady order.
function cachedHeroes(userData) {
  const root = iconCacheRoot(userData);
  try {
    return fs
      .readdirSync(root)
      .sort()
      .map((dir) => path.join(root, dir, HERO_FILE))
      .filter((file) => fs.existsSync(file));
  } catch {
    return [];
  }
}

// One of them for the picture of a preset, always the same so a kept picture stays valid.
let sample = '';
function sampleWideArtwork(userData) {
  if (!sample || !fs.existsSync(sample)) sample = cachedHeroes(userData)[0] || '';
  return sample;
}

module.exports = { HERO_FILE, STEAM_CDN, PLAYSTATION_OF, gameOf, presetWantsWideArtwork, wideArtworkSources, readyWideArtwork, cachedHeroes, sampleWideArtwork };
