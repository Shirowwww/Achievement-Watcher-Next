'use strict';

// A preset can ask for the game's wide art, without the title, in place of the store banner: the
// picks follow the game's page, and a game with no wide art keeps its banner.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { pathToFileURL } = require('node:url');
const { makeTempDir } = require('../helpers/tempDir');

const userData = makeTempDir('aw-wide-art-');
const before = process.env.AW_USER_DATA;
process.env.AW_USER_DATA = userData;
test.after(() => {
  if (before === undefined) delete process.env.AW_USER_DATA;
  else process.env.AW_USER_DATA = before;
});

const artwork = require('../../app/electron/notificationArtwork.js');
const backgroundStore = require('../../app/util/backgroundStore.js');
const { buildCustomPresetCss } = require('../../app/util/customPreset.js');
const { iconCacheDir, gameIndexFile } = require('../../app/util/dataLayout.js');
const wideArtwork = require('../../app/util/wideArtwork.js');

const write = (file, text = 'x') => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
};
const picture = (name) => write(path.join(userData, 'pictures', name));
write(gameIndexFile(userData), JSON.stringify([{ appid: 'UPLAY57', name: 'Far Cry 5', binary: 'FarCry5.exe', steamappid: '552520' }]));

// A fetchIcon that answers like the real one: a file for what it has, the URL back for what it has not.
const fetcher = (known) => async (url, appid) => known[`${appid}:${url}`] || url;
const load = (game, { known = {}, searchImages } = {}) =>
  artwork.loadArtwork({ image: 'header.jpg', wide: wideArtwork.wideArtworkSources(game, { searchImages }) }, game.appid, { fetchIcon: fetcher(known), fastWaitMs: 500 });

test('only a preset that paints the game art and asks for the wide one gets it', () => {
  const preset = path.join(userData, 'preset');
  const wants = (options) => {
    write(path.join(preset, 'aw-preset.json'), JSON.stringify(options));
    return wideArtwork.presetWantsWideArtwork(preset);
  };
  assert.equal(wants({ bgMode: 'artwork', artworkSource: 'wide' }), true);
  assert.equal(wants({ bgMode: 'artwork' }), false, 'a preset made before the choice keeps the banner');
  assert.equal(wants({ bgMode: 'image', artworkSource: 'wide' }), false);
  assert.equal(wideArtwork.presetWantsWideArtwork(path.join(userData, 'nowhere')), false);
  assert.equal(buildCustomPresetCss({ bgMode: 'artwork', artworkSource: 'wide' }), buildCustomPresetCss({ bgMode: 'artwork' }), 'only the picture changes');
});

test('the wide art is the library hero, found by the Steam id of a game that has another', async () => {
  const hero = picture('hero.jpg');
  const header = picture('header.jpg');
  const known = { '620:library_hero.jpg': hero, '620:header.jpg': header, '552520:library_hero.jpg': hero };
  assert.equal((await load({ appid: '620', name: 'Portal 2' }, { known })).imagePath, hero);
  assert.equal((await load({ appid: 'UPLAY57' }, { known })).imagePath, hero);
});

test('without a Steam hero, SteamGridDB is asked, then the banner stays', async () => {
  const community = picture('community.png');
  const header = picture('banner.jpg');
  const asked = [];
  const searchImages = async (request) => {
    asked.push(request);
    return request.name === 'Bloodborne' ? { background: 'https://cdn.example.invalid/hero.png' } : null;
  };
  const known = { 'CUSA00207:https://cdn.example.invalid/hero.png': community, 'CUSA00900:header.jpg': header };
  assert.equal((await load({ appid: 'CUSA00207', name: 'Bloodborne', platform: 'shadps4' }, { known, searchImages })).imagePath, community);
  assert.deepEqual(asked, [{ name: 'Bloodborne', platform: 'PS4', gameId: 'CUSA00207' }]);
  assert.equal((await load({ appid: 'CUSA00900', name: 'Other', platform: 'shadps4' }, { known, searchImages })).imagePath, header);
  const offline = async () => { throw new Error('offline'); };
  assert.equal((await load({ appid: 'CUSA00900', name: 'Other' }, { known, searchImages: offline })).imagePath, header);
});

test('the background picked for the game page comes first', async () => {
  const mine = picture('mine.jpg');
  const stored = backgroundStore.persist('730', pathToFileURL(mine).href, userData);
  const art = await load({ appid: '730', name: 'CS' }, { known: { '730:library_hero.jpg': picture('hero2.jpg') } });
  assert.equal(pathToFileURL(art.imagePath).href, stored);
});

test('a wide art still on its way is put in later, even for a game with no banner', async () => {
  const hero = picture('late.jpg');
  let land;
  const slow = new Promise((resolve) => (land = () => resolve(hero)));
  const wide = wideArtwork.wideArtworkSources({ appid: '620', name: 'Portal 2' });
  const art = await artwork.loadArtwork({ wide }, '620', { fetchIcon: () => slow, fastWaitMs: 20 });
  assert.equal(art.imagePath, '');
  land();
  assert.equal(await art.lateImage.promise, hero);
});

test('the OBS page gets the file on disk, else the address of the Steam hero', () => {
  const cached = write(path.join(iconCacheDir(userData, '440'), 'library_hero.jpg'));
  assert.deepEqual(wideArtwork.readyWideArtwork(userData, '440'), { file: cached });
  assert.match(wideArtwork.readyWideArtwork(userData, 'UPLAY57').url, /\/552520\/library_hero\.jpg$/);
  assert.equal(wideArtwork.readyWideArtwork(userData, 'CUSA00207'), null);
  assert.equal(wideArtwork.sampleWideArtwork(userData), cached);
});
