'use strict';

/*
  The game's logo and cover, for a preset that draws them (the "Game picture" item of the layout
  editor, an imported SAN theme that shows the logo). Nothing is looked up for any other preset.
  Shared by the popup (electron/notificationArtwork.js) and the Watchdog's OBS page.
*/

const fs = require('fs');
const path = require('path');
const { iconCacheDir, iconCacheRoot } = require('./dataLayout.js');
const { STEAM_CDN, PLAYSTATION_OF, gameOf } = require('./wideArtwork.js');
const { canvasPictures } = require('./presetSchema.js');

// Steam's file for each, and SteamGridDB's name for it. The banner and the icon reach every popup already.
const PICTURES = {
  logo: { file: 'logo.png', asset: 'logo' },
  cover: { file: 'library_600x900.jpg', asset: 'portrait' },
};
const NAMES = Object.keys(PICTURES);
// How many games a preview asks for a logo before doing without, and the game it shows to someone
// whose library has no Steam cover yet.
const SAMPLE_TRIES = 3;
const SAMPLE_GAME = '620';

// `name` can come from a web address.
const known = (name) => NAMES.includes(name);
const steamUrl = (name, steamId) => `${STEAM_CDN}/${steamId}/${PICTURES[name].file}`;

/*
  Which of them the preset in this folder draws. A page carries its items' markup, whoever made it;
  `layer` is the changes saved over a bundled one (util/presetLayer.js), whose page has none.
*/
function wantedPictures(presetDir, layer = null) {
  if (layer) return layer.sections.includes('canvas') ? canvasPictures(layer.options.canvas).filter((name) => NAMES.includes(name)) : [];
  let html = '';
  try {
    html = fs.readFileSync(path.join(presetDir, 'index.html'), 'utf8');
  } catch {
    return [];
  }
  const sanLogo = /"gameicontype":\s*"logo"|"sanLayouts":/.test(html);
  return NAMES.filter((name) => html.includes(`data-pic="${name}"`) || (name === 'logo' && sanLogo));
}

function pickedCover(appid) {
  const store = require('./coverStore.js');
  const picked = store.get(String(appid), 'portrait');
  return picked && store.isUsable(picked) ? picked : '';
}

// The cover the library shows for a game Steam knows nothing of, unless it is only its banner.
const libraryCover = ({ portrait, header }) => (portrait && portrait !== header ? portrait : '');

/*
  Where to look for one, best first, each as { url, appid } for fetchIcon or a function that finds
  one. `searchImages` is the host's SteamGridDB lookup.
*/
function pictureSources(name, { appid, name: title = '', platform = '' }, { searchImages } = {}) {
  const id = String(appid || '');
  if (!id || !known(name)) return [];
  const game = gameOf(id);
  const sources = [];
  const own = name === 'cover' ? pickedCover(id) : '';
  if (own) sources.push({ url: own, appid: id });
  if (game.steamId) sources.push({ url: steamUrl(name, game.steamId), appid: game.steamId });
  if (name === 'cover' && libraryCover(game)) sources.push({ url: libraryCover(game), appid: id });
  const wanted = String(title || game.name);
  if (searchImages && wanted) {
    sources.push(async () => {
      const images = await searchImages({ name: wanted, platform: PLAYSTATION_OF[platform] || 'PC', gameId: game.steamId || id });
      const url = images && images[PICTURES[name].asset];
      return url ? { url, appid: game.steamId || id } : null;
    });
  }
  return sources;
}

// For the OBS page, which never downloads: { file } already on disk or { url } to try, else null.
function readyPicture(userData, appid, name) {
  const id = String(appid || '');
  if (!id || !known(name)) return null;
  const at = (value) => (/^https?:/i.test(value) ? { url: value } : { file: value });
  const own = name === 'cover' ? pickedCover(id) : '';
  if (own) return at(own);
  const game = gameOf(id);
  if (game.steamId) {
    const cached = path.join(iconCacheDir(userData, game.steamId), PICTURES[name].file);
    return fs.existsSync(cached) ? { file: cached } : { url: steamUrl(name, game.steamId) };
  }
  const shown = name === 'cover' ? libraryCover(game) : '';
  return /^(?:https?|file):|^[a-z]:|^\//i.test(shown) ? at(shown) : null;
}

/*
  The pictures of one game, for a preview: a game with both on disk, else one whose cover is, its
  logo then fetched. `fetchPicture(url, appid)` answers with a file.
*/
async function samplePictures(userData, fetchPicture) {
  const root = iconCacheRoot(userData);
  const held = (id, name) => path.join(root, id, PICTURES[name].file);
  let ids = [];
  try {
    ids = fs.readdirSync(root).filter((id) => /^\d+$/.test(id) && fs.existsSync(held(id, 'cover'))).sort((a, b) => a - b);
  } catch {
    /* nothing cached yet */
  }
  const ready = ids.find((id) => fs.existsSync(held(id, 'logo')));
  if (ready) return { logo: held(ready, 'logo'), cover: held(ready, 'cover') };
  const fetched = (id, name) => fetchPicture(steamUrl(name, id), id).catch(() => '');
  for (const id of ids.slice(0, SAMPLE_TRIES)) {
    const logo = await fetched(id, 'logo');
    if (logo) return { logo, cover: held(id, 'cover') };
  }
  if (ids.length) return { logo: '', cover: held(ids[0], 'cover') };
  const [logo, cover] = await Promise.all([fetched(SAMPLE_GAME, 'logo'), fetched(SAMPLE_GAME, 'cover')]);
  return { logo, cover };
}

module.exports = { PICTURES, wantedPictures, pictureSources, readyPicture, samplePictures };
