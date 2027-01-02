'use strict';

// The game's logo and cover, got only for a preset that draws them: where each is looked for, and
// what a game without one gives.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

const userData = makeTempDir('aw-game-pictures-');
const before = process.env.AW_USER_DATA;
process.env.AW_USER_DATA = userData;
test.after(() => {
  if (before === undefined) delete process.env.AW_USER_DATA;
  else process.env.AW_USER_DATA = before;
});

const artwork = require('../../app/electron/notificationArtwork.js');
const { canvasMarkup } = require('../../app/util/customPreset.js');
const { iconCacheDir, gameIndexFile } = require('../../app/util/dataLayout.js');
const gamePictures = require('../../app/util/gamePictures.js');

const write = (file, text = 'x') => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
};
const picture = (name) => write(path.join(userData, 'pictures', name));
write(
  gameIndexFile(userData),
  JSON.stringify([
    { appid: 'UPLAY57', name: 'Far Cry 5', binary: 'FarCry5.exe', steamappid: '552520' },
    { appid: 'CUSA00207', name: 'Bloodborne', binary: 'x.exe', portraitUrl: 'https://cdn.example.invalid/cover.jpg', headerUrl: 'https://cdn.example.invalid/banner.jpg' },
  ])
);

const urls = (sources) => sources.filter((source) => typeof source !== 'function').map((source) => source.url);

test('a preset is given only the pictures it draws', () => {
  const preset = path.join(userData, 'preset');
  const page = (html) => write(path.join(preset, 'index.html'), html);
  page(canvasMarkup({ items: [{ kind: 'art', pic: 'cover' }, { kind: 'art', pic: 'banner' }] }));
  assert.deepEqual(gamePictures.wantedPictures(preset), ['cover'], 'the banner reaches every popup already');
  page('<div>plain</div>');
  assert.deepEqual(gamePictures.wantedPictures(preset), []);
  const layer = (sections) => ({ sections, options: { canvas: { items: [{ kind: 'art', pic: 'logo' }] } } });
  assert.deepEqual(gamePictures.wantedPictures(preset, layer(['canvas'])), ['logo'], 'drawn over a bundled preset');
  assert.deepEqual(gamePictures.wantedPictures(preset, layer(['colors'])), []);
  assert.deepEqual(gamePictures.wantedPictures(path.join(userData, 'nowhere')), []);
});

test('a game is looked for under its Steam id, then by name', async () => {
  const asked = [];
  const searchImages = async (request) => {
    asked.push(request);
    return { logo: 'https://cdn.example.invalid/logo.png' };
  };
  const sources = gamePictures.pictureSources('logo', { appid: 'UPLAY57' }, { searchImages });
  assert.match(urls(sources)[0], /\/552520\/logo\.png$/);
  assert.deepEqual(await sources.at(-1)(), { url: 'https://cdn.example.invalid/logo.png', appid: '552520' });
  assert.deepEqual(asked, [{ name: 'Far Cry 5', platform: 'PC', gameId: '552520' }]);
  assert.deepEqual(urls(gamePictures.pictureSources('cover', { appid: 'CUSA00207', platform: 'shadps4' })), ['https://cdn.example.invalid/cover.jpg']);
  assert.deepEqual(gamePictures.pictureSources('constructor', { appid: '620' }), []);
});

test('a picture that is late is put in once it lands, one that does not exist is left out', async () => {
  const cover = picture('cover.jpg');
  let land;
  const slow = new Promise((resolve) => (land = () => resolve(cover)));
  const own = { cover: gamePictures.pictureSources('cover', { appid: '620' }), logo: gamePictures.pictureSources('logo', { appid: '620' }) };
  const art = await artwork.loadArtwork({ own }, '620', { fetchIcon: (url) => (url.endsWith('logo.png') ? Promise.resolve(url) : slow), fastWaitMs: 20 });
  assert.equal(art.pictures, null);
  land();
  assert.equal(await art.latePictures.cover.promise, cover);
  assert.ok(!(await art.latePictures.logo?.promise));
});

test('the OBS page is answered with the file on disk, or with where Steam keeps it', () => {
  const held = write(path.join(iconCacheDir(userData, '620'), 'logo.png'));
  assert.deepEqual(gamePictures.readyPicture(userData, '620', 'logo'), { file: held });
  assert.match(gamePictures.readyPicture(userData, '620', 'cover').url, /\/620\/library_600x900\.jpg$/);
  assert.deepEqual(gamePictures.readyPicture(userData, 'CUSA00207', 'cover'), { url: 'https://cdn.example.invalid/cover.jpg' });
  assert.equal(gamePictures.readyPicture(userData, 'CUSA00207', 'logo'), null);
  for (const name of ['', '__proto__', '../logo']) assert.equal(gamePictures.readyPicture(userData, '620', name), null, name);
});

test('a preview shows a game already on this machine, and one of its own on a new install', async () => {
  const cover = write(path.join(iconCacheDir(userData, '620'), 'library_600x900.jpg'));
  assert.deepEqual(await gamePictures.samplePictures(userData, async () => assert.fail('nothing to fetch')), { logo: path.join(iconCacheDir(userData, '620'), 'logo.png'), cover });
  const fetched = await gamePictures.samplePictures(makeTempDir('aw-no-pictures-'), async (url, appid) => `${appid}/${path.posix.basename(url)}`);
  assert.deepEqual(fetched, { logo: '620/logo.png', cover: '620/library_600x900.jpg' });
  assert.deepEqual(await gamePictures.samplePictures(makeTempDir('aw-no-pictures-'), async () => Promise.reject(new Error('offline'))), { logo: '', cover: '' });
});
