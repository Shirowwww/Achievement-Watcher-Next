'use strict';

/*
  The SteamGridDB key is shared by every install and gets throttled. A 429 reads like "nothing found",
  and it was cached as such: no logo or cover for that game for up to thirty days.
*/

const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { mainProcessSource, electronDir } = require('../helpers/mainProcessSource.js');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-sgdb-throttled-'));
after(() => fs.rmSync(root, { recursive: true, force: true }));

const API = 'https://www.steamgriddb.com/api/v2';
const json = (status, body) => ({ ok: status === 200, status, json: async () => body });
const THROTTLED = json(429, { success: false, errors: ['Too many requests'] });

const CUT = { ok: true, status: 200, json: async () => { throw new TypeError('terminated'); } };

let throttled = () => true;
let cutShort = () => false;
let known = true;
let odd = false;
let asked = [];
// What SteamGridDB holds for the one game these tests ask about.
function answer(url) {
  const route = url.slice(API.length);
  asked.push(route);
  if (throttled(route)) return THROTTLED;
  if (cutShort(route)) return CUT;
  if (!known) return route.startsWith('/search/') ? json(200, { success: true, data: [] }) : json(404, { success: false });
  if (route.startsWith('/games/steam/')) return json(200, { success: true, data: { id: 7, name: 'Synthetic' } });
  if (route.startsWith('/search/')) return json(200, { success: true, data: [{ id: 7, name: 'Synthetic' }] });
  if (route.startsWith('/icons/')) return json(200, { success: true, data: [{ url: 'https://cdn/icon.png', width: 256, height: 256, mime: 'image/png' }] });
  if (odd && route.includes('dimensions=')) return json(200, { success: true, data: [] });
  if (route.startsWith('/grids/')) return json(200, { success: true, data: [{ url: 'https://cdn/grid.png', width: 600, height: 900 }] });
  return json(200, { success: true, data: [] });
}

function load(userData) {
  const source = mainProcessSource();
  const cut = (from, to) => {
    const start = source.indexOf(from);
    const end = source.indexOf(to, start);
    assert.ok(start > 0 && end > start, `the slice from "${from}" was found`);
    return source.slice(start, end);
  };
  const body = [
    "const { youngerThan } = require('../util/cacheFreshness.js');",
    cut("const BASE_URL = 'https://www.steamgriddb.com", 'const startupArgs = '),
    'const getSteamGridDbApiKey = () => DEFAULT_API_KEY; let artworkCacheGeneration = 0;',
    cut('const SGDB_EDITION_TAIL', "ipcMain.handle('get-images-for-game'"),
    cut('const steamgriddbCoversDir', 'function resetArtworkLookupCaches'),
    cut('const steamgriddbIconsDir', '/* The executable'),
    'return { fetchSteamGridDbIcon, fetchSteamGridDbIcons, fetchSteamGridDbCovers, resolveImagesForGame };',
  ].join('\n');
  const mainRequire = (id) => require(id.startsWith('.') ? path.join(electronDir, id) : id);
  return new Function('require', 'fs', 'path', 'userData', 'debug', 'fetch', 'createNetworkCircuit', 'isSteamTransportFailure', 'sgdbAssetCache', body)(
    mainRequire,
    fs,
    path,
    userData,
    { log() {} },
    async (url) => answer(url),
    require('../../app/util/networkCircuit.js').createNetworkCircuit,
    () => true,
    require('../../app/util/sgdbAssetCache.js')
  );
}

let sgdb;
let runs = 0;
beforeEach(() => {
  runs += 1;
  sgdb = load(path.join(root, String(runs)));
  throttled = () => true;
  cutShort = () => false;
  known = true;
  odd = false;
  asked = [];
});

test('a throttled icon lookup is asked again', async () => {
  assert.equal(await sgdb.fetchSteamGridDbIcon('Synthetic', '480'), null);
  throttled = (route) => route.startsWith('/icons/');
  assert.equal(await sgdb.fetchSteamGridDbIcon('Synthetic', '480'), null);
  throttled = () => false;
  assert.equal((await sgdb.fetchSteamGridDbIcon('Synthetic', '480')).url, 'https://cdn/icon.png');
});

test('a throttled appid lookup is not kept as "SteamGridDB does not know this game"', async () => {
  throttled = (route) => route.startsWith('/games/steam/');
  await sgdb.fetchSteamGridDbCovers('A Name It Files Otherwise', 1, 'portrait', '480', { withStatus: true });
  throttled = () => false;
  const { covers } = await sgdb.fetchSteamGridDbCovers('A Name It Files Otherwise', 1, 'portrait', '480', { withStatus: true });
  assert.deepEqual(covers.map((cover) => cover.url), ['https://cdn/grid.png']);
});

test('a throttled cover list says it failed, so the library does not record a missing cover', async () => {
  for (const route of ['/search/', '/grids/']) {
    throttled = (asked) => asked.startsWith(route);
    assert.deepEqual(await sgdb.fetchSteamGridDbCovers('Synthetic', 1, 'portrait', '', { withStatus: true }), { covers: [], networkError: true }, route);
  }
});

test('artwork whose lists were throttled is not kept without them', async () => {
  throttled = (route) => route.startsWith('/grids/');
  assert.equal((await sgdb.resolveImagesForGame({ name: 'Synthetic' })).portrait, undefined);
  throttled = () => false;
  assert.equal((await sgdb.resolveImagesForGame({ name: 'Synthetic' })).portrait, 'https://cdn/grid.png');
});

test('a game SteamGridDB really does not know is still remembered', async () => {
  throttled = () => false;
  known = false;
  assert.equal(await sgdb.fetchSteamGridDbIcon('Synthetic', '480'), null);
  assert.equal(asked.length, 2);
  assert.equal(await sgdb.fetchSteamGridDbIcon('Synthetic', '480'), null);
  assert.equal(asked.length, 2);
});

test('an icon picker refused by SteamGridDB says so instead of showing no icon', async () => {
  throttled = (route) => route.startsWith('/icons/');
  assert.deepEqual(await sgdb.fetchSteamGridDbIcons('Synthetic', '480'), { icons: [], networkError: true });
});

test('a refused last look for a cover of any size is not "no cover"', async () => {
  odd = true;
  throttled = (route) => /^\/grids\/game\/7$/.test(route);
  const { covers, networkError } = await sgdb.fetchSteamGridDbCovers('Synthetic', 1, 'portrait', '480', { withStatus: true });
  assert.deepEqual({ covers, networkError }, { covers: [], networkError: true });
});

test('a refused second search is not kept as "SteamGridDB has no such game"', async () => {
  known = false;
  let searches = 0;
  throttled = (route) => route.startsWith('/search/') && ++searches > 1;
  assert.equal(await sgdb.resolveImagesForGame({ name: 'Synthetic' }), null);
  known = true;
  throttled = () => false;
  assert.equal((await sgdb.resolveImagesForGame({ name: 'Synthetic' })).title, 'Synthetic');
});

test('an answer cut on its way is asked again, whichever it was', async () => {
  throttled = () => false;
  for (const route of ['/games/steam/', '/search/', '/grids/', '/icons/']) {
    sgdb = load(path.join(root, `cut${route.replaceAll('/', '-')}`));
    cutShort = (url) => url.startsWith(route);
    // A name nothing matches, so that only the Steam id finds the game.
    const name = route === '/games/steam/' ? 'A Name It Files Otherwise' : 'Synthetic';
    const appid = route === '/search/' ? '' : '480';
    await sgdb.fetchSteamGridDbIcon(name, appid);
    const covers = await sgdb.fetchSteamGridDbCovers(name, 1, 'portrait', appid, { withStatus: true });
    if (route !== '/icons/') assert.deepEqual(covers, { covers: [], networkError: true }, route);
    cutShort = () => false;
    assert.equal((await sgdb.fetchSteamGridDbIcon(name, appid)).url, 'https://cdn/icon.png', route);
  }
});

test('replies that are no JSON stop the questions, as a dead network does', async () => {
  throttled = () => false;
  cutShort = () => true;
  for (let game = 1; game <= 10; game += 1) await sgdb.fetchSteamGridDbIcon(`Game ${game}`, String(game));
  assert.equal(asked.length, 3);
});

test('one good answer starts the count again, and a paused SteamGridDB is a network error, not "no cover"', async () => {
  throttled = () => false;
  const ask = async (appid, unreadable) => {
    cutShort = () => unreadable;
    return sgdb.fetchSteamGridDbIcon('', String(appid)); // no name: one question, not two
  };
  await ask(1, true);
  await ask(2, true);
  assert.equal((await ask(3, false)).url, 'https://cdn/icon.png');
  await ask(4, true);
  await ask(5, true);
  assert.equal((await ask(6, false)).url, 'https://cdn/icon.png', 'two failures since the good answer: still asked');

  for (const appid of [7, 8, 9]) await ask(appid, true);
  const before = asked.length;
  cutShort = () => false;
  assert.deepEqual(await sgdb.fetchSteamGridDbCovers('Synthetic', 1, 'portrait', '480', { withStatus: true }), { covers: [], networkError: true });
  assert.equal(asked.length, before, 'paused: nothing is asked');
});
