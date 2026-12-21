'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { applyCustomGameIcon, applyCustomCover } = require('../util/steamArtwork.js');

// A data folder holding cfg/gameIcons.db the way app/util/gameIconStore.js writes it.
function profileWith(icons) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-custom-icon-'));
  fs.mkdirSync(path.join(root, 'cfg'));
  const picture = path.join(root, 'picked.png');
  fs.writeFileSync(picture, 'png');
  const map = {};
  for (const appid of icons) map[appid] = pathToFileURL(picture).href;
  fs.writeFileSync(path.join(root, 'cfg', 'gameIcons.db'), JSON.stringify(map));
  return { root, picture };
}

test('a playtime card takes the icon the user picked for the game (#159)', () => {
  const { root, picture } = profileWith(['3486530']);
  const message = { notificationType: 'playtime', appid: '3486530', icon: 'https://cdn/logo.png', gameIcon: 'https://cdn/logo.png' };

  applyCustomGameIcon(message, { userDataRoot: root });

  assert.equal(message.gameIcon, picture);
  assert.equal(message.icon, picture);
});

test('an unlock keeps its achievement icon and only its game slot changes', () => {
  const { root, picture } = profileWith(['CUSA00001']);
  const message = { appid: 'CUSA00001', icon: 'C:/trophy.png', gameIcon: 'C:/schema-icon.png' };

  applyCustomGameIcon(message, { userDataRoot: root });

  assert.equal(message.icon, 'C:/trophy.png');
  assert.equal(message.gameIcon, picture);
});

test('a game with no picked icon keeps the artwork its source resolved', () => {
  const { root } = profileWith(['480']);
  const message = { notificationType: 'playtime', appid: '220', icon: 'a', gameIcon: 'b' };

  applyCustomGameIcon(message, { userDataRoot: root });

  assert.deepEqual(message, { notificationType: 'playtime', appid: '220', icon: 'a', gameIcon: 'b' });
});

test('the Steam id of a manual entry finds an icon picked under it', () => {
  const { root, picture } = profileWith(['3486530']);
  const message = { appid: 'manual-abc', steamappid: '3486530', icon: 'a', gameIcon: 'b' };

  applyCustomGameIcon(message, { userDataRoot: root });

  assert.equal(message.gameIcon, picture);
});

// cfg/covers.db the way app/util/coverStore.js writes it: one pick per tile shape, or an older plain value.
function coversWith(entries) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-custom-cover-'));
  fs.mkdirSync(path.join(root, 'cfg'));
  const files = {};
  for (const name of ['wide.png', 'tall.png']) {
    files[name] = path.join(root, name);
    fs.writeFileSync(files[name], 'png');
  }
  const url = (name) => pathToFileURL(files[name]).href;
  const map = {};
  for (const [appid, entry] of Object.entries(entries)) {
    map[appid] = typeof entry === 'string' ? url(entry) : Object.fromEntries(Object.entries(entry).map(([shape, name]) => [shape, url(name)]));
  }
  fs.writeFileSync(path.join(root, 'cfg', 'covers.db'), JSON.stringify(map));
  return { root, files };
}

test('a notification shows the cover picked in the library as its game art, the wide one first', () => {
  const { root, files } = coversWith({ 480: { portrait: 'tall.png', landscape: 'wide.png' }, 620: { portrait: 'tall.png' }, 730: 'wide.png' });
  const art = (appid) => applyCustomCover({ appid, image: 'https://cdn/header.jpg' }, { userDataRoot: root }).image;

  assert.equal(art('480'), files['wide.png']);
  assert.equal(art('620'), files['tall.png'], 'a tall pick is still the user choice');
  assert.equal(art('730'), files['wide.png'], 'an older single pick counts for both shapes');
  assert.equal(art('10'), 'https://cdn/header.jpg', 'no pick keeps the artwork the source resolved');
});

test('a picked cover whose file is gone leaves the resolved artwork', () => {
  const { root, files } = coversWith({ 480: { landscape: 'wide.png' } });
  fs.rmSync(files['wide.png']);
  const message = applyCustomCover({ appid: '480', image: 'https://cdn/header.jpg' }, { userDataRoot: root });
  assert.equal(message.image, 'https://cdn/header.jpg');
});
