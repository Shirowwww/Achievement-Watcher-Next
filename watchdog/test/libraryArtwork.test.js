'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { applyLibraryArt, wideArtOf } = require('../util/libraryArtwork.js');

const ICON = 'file:///C:/AW/steam_cache/icon/47780/0.png';
const HERO = 'https://cdn2.steamgriddb.com/hero/game.png';

function libraryWith(t, games) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-library-art-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = path.join(root, 'cache', 'library_snapshot', 'library.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ format: 2, games }));
  return { userDataRoot: root };
}

test('an achievement icon standing in the header slot is not taken as game art', () => {
  const list = [{ name: 'A', icon: ICON, icongray: ICON }];
  assert.equal(wideArtOf({ img: { header: ICON }, achievement: { list } }), '');
  assert.equal(wideArtOf({ img: { header: ICON, portrait: HERO }, achievement: { list } }), HERO);
  assert.equal(wideArtOf({ img: { header: HERO, background: 'x' }, achievement: { list } }), HERO);
});

test('a source without its own art gets the library header, background or cover', (t) => {
  const options = libraryWith(t, [{ appid: 'rpcs3-NPUB30001', source: 'RPCS3 Emulator', img: { background: HERO }, achievement: { list: [] } }]);
  const message = applyLibraryArt({ appid: 'rpcs3-NPUB30001', source: 'RPCS3 Emulator' }, options);
  assert.equal(message.image, HERO);
});

test('art the source sent is kept', (t) => {
  const options = libraryWith(t, [{ appid: 'g1', source: 'Manual', img: { header: HERO }, achievement: { list: [] } }]);
  assert.equal(applyLibraryArt({ appid: 'g1', image: 'https://example.invalid/own.jpg' }, options).image, 'https://example.invalid/own.jpg');
});

test('a Ubisoft id finds the library game listed under its namespaced id', (t) => {
  const options = libraryWith(t, [
    { appid: '635', source: 'Steam (me)', img: { header: 'https://example.invalid/steam635.jpg' }, achievement: { list: [] } },
    { appid: 'uplay-635', source: 'Ubisoft Connect', img: { header: HERO }, achievement: { list: [] } },
  ]);
  assert.equal(applyLibraryArt({ appid: '635', source: 'Ubisoft Connect' }, options).image, HERO);
});

test('a bare number from one source never borrows the art of another source using that number', (t) => {
  const options = libraryWith(t, [{ appid: '635', source: 'Steam (me)', img: { header: HERO }, achievement: { list: [] } }]);
  assert.equal(applyLibraryArt({ appid: '635', source: 'Ubisoft Connect' }, options).image, undefined);
});

test('with no art in the library, a known Steam appid gives the Steam header', (t) => {
  const options = libraryWith(t, [{ appid: 'markerpatch-47780', source: 'MarkerPatch', img: { header: ICON }, achievement: { list: [{ name: 'A', icon: ICON }] } }]);
  const message = applyLibraryArt({ appid: 'markerpatch-47780', source: 'MarkerPatch', steamappid: '47780' }, options);
  assert.match(message.image, /\/47780\/header\.jpg$/);
});

test('no library and no Steam appid leaves the message as it was', () => {
  const options = { userDataRoot: path.join(os.tmpdir(), 'aw-library-art-missing') };
  assert.deepEqual(applyLibraryArt({ appid: 'manual-abc' }, options), { appid: 'manual-abc' });
});
