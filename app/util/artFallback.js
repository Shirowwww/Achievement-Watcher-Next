'use strict';

/*
  Fills the gaps in a game's pictures from SteamGridDB's set. A source's own art always wins, except a
  header it marks `headerStandIn`: a trophy or achievement icon put up only so the card is not empty.
*/
function fillArt(img, fallback, type) {
  const { headerStandIn, ...art } = img || {};
  const ownHeader = headerStandIn ? '' : art.header;
  art.header = ownHeader || fallback.landscape || art.header || '';
  art.portrait = art.portrait || fallback.portrait || '';
  // A community hero is raw key art, not one of Steam's pre-darkened page backgrounds, so the
  // game screen has to veil it to keep the text on top readable.
  if (!art.background && fallback.background) {
    art.background = fallback.background;
    art.overlay = true;
  }
  art.logo = art.logo || fallback.logo || '';
  art.icon = art.icon || fallback.icon || fallback.logo || '';
  // A recompiled game SteamGridDB does not know still has its marketplace background.
  if (!art.header && type === 'x360recomp') art.header = art.background || '';
  return art;
}

const STEAM_PAGE_BACKGROUND = /page_bg_generated|storepagebackground/i;
const isSteamPageBackground = (url) => STEAM_PAGE_BACKGROUND.test(String(url || ''));

/*
  A background a tile may show: raw key art (`overlay`, set by the sources whose background is the
  game's own wide picture), never one of Steam's pre-darkened store page backgrounds.
*/
function rawKeyArt(img) {
  const art = img || {};
  return art.overlay === true && art.background && !isSteamPageBackground(art.background) ? art.background : '';
}

/*
  The pictures of the other shape a tile falls back to when none of its own shape exists, best first:
  a landscape tile takes the raw key art before a portrait box, a portrait tile the wide art in order.
*/
function crossShapeFallbacks(img, portrait) {
  const art = img || {};
  const list = portrait ? [art.header, art.landscape, rawKeyArt(art), art.background, art.icon] : [rawKeyArt(art), art.portrait, art.background, art.icon];
  return [...new Set(list.filter(Boolean))];
}

/*
  An emulator or port tile with no art of its shape, once SteamGridDB had none either: a landscape
  tile takes the raw key art before the portrait box; a portrait tile the wide header, then the key
  art, then a header that is only the game's icon.
*/
function localSourceFallback(img, portrait) {
  const art = img || {};
  const header = art.header && art.header !== art.icon ? art.header : '';
  return (portrait ? header || rawKeyArt(art) || art.header : rawKeyArt(art) || art.portrait || art.header) || '';
}

module.exports = { fillArt, isSteamPageBackground, rawKeyArt, crossShapeFallbacks, localSourceFallback };
