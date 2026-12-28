'use strict';

// Steam builds every one of these from the appid alone, so a game with no metadata still gets its
// real artwork. Written out in three places before, each with its own subset of the fields.
const BASE = 'https://cdn.akamai.steamstatic.com/steam/apps';

function steamCdnImages(appid) {
  const id = String(appid == null ? '' : appid).trim();
  if (!/^[0-9]+$/.test(id)) return { header: '', background: '', portrait: '', icon: '' };
  return {
    header: `${BASE}/${id}/header.jpg`,
    background: `${BASE}/${id}/page_bg_generated_v6b.jpg`,
    portrait: `${BASE}/${id}/library_600x900.jpg`,
    icon: `${BASE}/${id}/capsule_231x87.jpg`,
  };
}

// Every place Steam has kept a picture under its appid and its plain name, most likely first.
const FLAT_ART_ROOTS = [
  BASE,
  'https://cdn.cloudflare.steamstatic.com/steam/apps',
  'https://media.steampowered.com/steam/apps',
  'https://steamcdn-a.akamaihd.net/steam/apps',
  'https://shared.fastly.steamstatic.com/steam/apps',
  'https://shared.fastly.steamstatic.com/community_assets/images/apps',
  'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps',
  'https://steampipe.akamaized.net/steam/apps',
  'https://google2.cdn.steampipe.steamcontent.com/steam/apps',
];

// The addresses to try for a picture named without its extension: a legacy link, or a bare name.
const flatArtUrls = (appid, basename) => ['.jpg', '.png'].flatMap((ext) => FLAT_ART_ROOTS.map((root) => `${root}/${appid}/${basename}${ext}`));

module.exports = { steamCdnImages, flatArtUrls, STEAM_CDN_BASE: BASE };
