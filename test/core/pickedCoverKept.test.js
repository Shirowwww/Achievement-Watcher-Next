'use strict';

// A cover the user picked is stored as its web address: a download that fails once (offline, a slow
// host after "Clear caches" or a restored profile) must not throw the pick away.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { rendererSource } = require('../helpers/rendererSource.js');

const PICK = 'https://cdn2.steamgriddb.com/grid/0123456789abcdef0123456789abcdef.png';

function load(t, fetchIcon) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-picked-cover-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const { createImageOverrideStore } = require('../../app/util/imageOverrideStore.js');
  const store = createImageOverrideStore({ fileName: 'covers.db', folder: 'covers', recoverPrefix: '' });
  const map = { 480: { portrait: PICK } };
  const coverStore = {
    remove: (appid, orientation) => delete map[appid][orientation],
    persist: (appid, url) => url,
  };
  const painted = [];
  const header = {
    0: { isConnected: true, style: {} },
    length: 1,
    toggleClass: () => header,
    addClass: () => header,
    removeClass: () => header,
    css: (name, value) => (painted.push(value), header),
  };
  const source = rendererSource();
  const from = source.indexOf('function scheduleLibraryCover');
  const code = source.slice(from, source.indexOf('// Read off the tile once its load is over', from));
  assert.ok(from !== -1 && code.length > 0, 'scheduleLibraryCover was not found');
  let settled;
  const done = new Promise((resolve) => (settled = resolve));
  const scope = {
    hasOwnShapeCover: () => true,
    artworkLoadGeneration: 1,
    coverOverrideFor: (appid, orientation) => store.valueForOrientation(map[appid], orientation),
    reloadCoverOverrides: () => {},
    coverStore,
    ipcRenderer: { invoke: async (channel, url) => fetchIcon(url) },
    cssUrl: (value) => `url("${value}")`,
    setLibraryArtworkFeedback: () => {},
    getUserDataPath: () => root,
    debug: { warn: () => {}, log: () => {} },
    sourceIdentity: { readsEmulatorData: () => false },
    applyCoverWithFallback: async (game, headerEl, name) => (headerEl.css('background', `url("${name}")`), { ok: true }),
    libraryLayout: { isPortrait: () => true },
    app: { config: { achievement: {} } },
    recoverLibraryCover: async () => ({ path: null }),
    artFallback: { crossShapeFallbacks: () => [] },
    libraryCoverBatch: { begin: () => settled },
    libraryArtwork: { schedule: (element, work) => work() },
    applyCoverFit: () => {},
    coverOutcome: () => 'cache',
  };
  const schedule = new Function(...Object.keys(scope), `${code}\nreturn scheduleLibraryCover;`)(...Object.values(scope));
  schedule({ appid: '480', source: 'Goldberg', img: { portrait: 'library_600x900.jpg' } }, header, true);
  return done.then(() => ({ map, painted }));
}

test('a picked cover that will not download today is kept, the game its own cover meanwhile', async (t) => {
  // What fetchIcon answers when it could not get the picture: the address it was given.
  const { map, painted } = await load(t, (url) => url);
  assert.equal(map[480].portrait, PICK);
  assert.equal(painted.at(-1), 'url("library_600x900.jpg")');
});

test('a picked cover that downloads is painted', async (t) => {
  const { map, painted } = await load(t, () => 'file:///C:/cache/pick.png');
  assert.equal(map[480].portrait, PICK);
  assert.equal(painted.at(-1), 'url("file:///C:/cache/pick.png")');
});
