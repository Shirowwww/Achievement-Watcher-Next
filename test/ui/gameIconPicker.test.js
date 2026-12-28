'use strict';

/*
  Local and user-chosen game icons (issue #38).

  The reporter's two screenshots were the same failure twice: a page of achievement rows stuck on
  their spinner, and a notification card with a broken thumbnail, on a machine that cannot reach
  Steam's CDN - while the game's own achievement_images folder held every picture. So there are two
  contracts here. Local artwork must be preferred wherever it exists, and a user must be able to
  choose an icon by hand, through the same gallery the cover picker uses, with that choice reaching
  every surface rather than just the page it was made on.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..', '..');
const { rendererSource } = require('../helpers/rendererSource.js');
// app.js and the ui/*.js scripts share one global scope, so the renderer's source is all of them.
const appSource = rendererSource();
const init = fs.readFileSync(path.join(root, 'app', 'electron', 'init.js'), 'utf8');
const watchdog = fs.readFileSync(path.join(root, 'watchdog', 'watchdog.js'), 'utf8');

function sliceFunction(source, signature, end = '\n}') {
  const start = source.indexOf(signature);
  assert.notEqual(start, -1, `${signature} must exist`);
  const body = source.slice(start);
  return body.slice(0, body.indexOf(end));
}

test('achievement rows try the game\'s own images before asking the CDN for them', () => {
  // Search the end marker forward from the start one: ui/sort.js and ui/game.js load before app.js
  // and mention restoreAchievementSorts too, so a plain indexOf would end the slice before it began.
  const preloadStart = appSource.indexOf('const localIconIndex = localIcons.readIndex(game);');
  const preload = appSource.slice(preloadStart, appSource.indexOf('restoreAchievementSorts();', preloadStart));
  assert.notEqual(preload.length, 0, 'the icon preload pass must build a local index');
  const localFirst = preload.indexOf('if (local && (await setAchievementImage(selector, [local]))) return;');
  const download = preload.indexOf("cachedIcon(hash)");
  assert.ok(localFirst !== -1 && download !== -1, 'both paths must exist');
  assert.ok(localFirst < download, 'a local image must short-circuit the download, not follow it');
  // And when the download is what answers, the local file is still the fallback behind it.
  assert.match(preload, /setAchievementImage\(selector, \[downloaded, local\]\)/);
});

test('a row is left on its placeholder rather than painted with an image that did not decode', async () => {
  const start = appSource.indexOf('function setAchievementImage(selector, candidates) {');
  assert.notEqual(start, -1);
  const source = appSource.slice(start, appSource.indexOf('\n      }\n', start) + 8);
  const painted = [];
  class FakeImage {
    set src(url) {
      queueMicrotask(() => (url.startsWith('ok') ? this.onload() : this.onerror()));
    }
  }
  const $ = (selector) => ({ attr: () => '480', css: (name, value) => painted.push([selector, value]) });
  const load = new Function('imageDisplayUrl', 'Image', '$', 'cssUrl', 'game', `${source}; return setAchievementImage;`);
  const setImage = load((url) => url, FakeImage, $, (url) => url, { appid: 480 });
  assert.equal(await setImage('#a', ['broken', 'ok-local']), true, 'a broken candidate falls through to the next');
  assert.equal(await setImage('#b', ['broken', '']), false, 'the caller can tell nothing was painted');
  assert.deepEqual(painted, [['#a', 'ok-local']]);
});

test('the icon picker offers the game folder before the network sources', () => {
  // Painted first, so the gallery is usable offline (#38).
  const fn = sliceFunction(appSource, 'function openIconPicker(game, appid, iconCacheAppid, exePath) {', '\n}\n');
  const local = fn.indexOf('localGameIconUrls(game)');
  const remote = fn.indexOf("invoke('get-icon-options'");
  assert.ok(local !== -1 && remote !== -1 && local < remote);
});

test('a SteamDB cache holding covers alone is scraped again for the icons', () => {
  const assets = sliceFunction(init, 'async function fetchSteamDbAssets(appid, ');
  assert.match(assets, /!needIcons \|\| Array\.isArray\(cached\.icons\)/);
});

test('the executable tile is the icon inside the PE, or no tile at all', () => {
  // app.getFileIcon() answers with a generic glyph for a file that has no icon.
  const fn = sliceFunction(init, 'async function fetchExecutableIcon(exePath, appid) {');
  assert.doesNotMatch(fn, /getFileIcon/);
});

test('the executable icon is the default logo, ahead of any artwork that has to be cut', () => {
  const fn = sliceFunction(init, 'async function resolveSquareGameLogo(appid, gameName, candidates, ');
  const highRes = fn.indexOf('const highResExecutableIcon =');
  const community = fn.indexOf('fetchSteamGridDbIcon(gameName, appid, platform)');
  const executable = fn.indexOf('const usableExecutableIcon =');
  const artwork = fn.indexOf('let firstPaintable');
  assert.ok(highRes !== -1 && community !== -1 && executable !== -1 && artwork !== -1, 'all four links must exist');
  // At 256px the exe is carrying the picture Windows paints for the game; nothing looked up beats it.
  assert.ok(highRes < community, 'a real 256px game icon wins outright');
  assert.ok(community < executable, 'a legacy stamp does not, so the icon set still gets its go first');
  assert.ok(executable < artwork, 'but a header cut into a square never does');
  // A 32x32 entry blown up into a 68px slot is the blurry stamp this whole resolver exists to avoid.
  assert.match(fn, /executableIconAtLeast\(MIN_EXECUTABLE_ICON_SIDE\)/);
  assert.match(fn, /executableIconAtLeast\(PREFERRED_EXECUTABLE_ICON_SIDE\)/);

  // The Watchdog paints Windows toasts on its own and must order its chain the same way.
  assert.match(
    watchdog,
    /highResExecutableIcon\(id\)[\s\S]*?steamSquareLogo\(id, game\.name\) \|\|\s*executableIcon\(id\)[\s\S]*?steamLibraryImage\(id\)/
  );
  // It has no PE reader, so it reads the file the app extracted when the game started.
  assert.match(init, /if \(executable\) await fetchExecutableIcon\(executable, appid\);/);
});

test('a schema token is stored as the file it resolved to, never as the token itself', () => {
  const fn = sliceFunction(appSource, 'function openIconPicker(game, appid, iconCacheAppid, exePath) {', '\n}\n');
  // "library_600x900.jpg" and a bare content hash mean nothing outside fetch-icon; storing one
  // would leave the header painting a path that resolves to nothing.
  assert.match(fn, /const applyValue = \/\^https\?:\/i\.test\(key\) \? key : preview;/);
});

test('a chosen icon is resolved for every surface, not only the page it was chosen on', () => {
  const fn = sliceFunction(init, 'async function resolveSquareGameLogo(appid, gameName, candidates, ');
  const override = fn.indexOf("require('../util/gameIconStore.js')");
  const community = fn.indexOf('fetchSteamGridDbIcon(gameName, appid, platform)');
  assert.ok(override !== -1 && community !== -1, 'both sources must be present');
  assert.ok(override < community, 'a decision outranks a lookup');
  // The Watchdog paints Windows toasts without going through that resolver, so it reads the same
  // file itself rather than being left with the artwork chain alone.
  assert.match(watchdog, /customGameIcon\(game\.appid\) \|\|/);
});

test('the Watchdog reads the icon picks from the file the app store writes', (t) => {
  const store = require(path.join(root, 'app', 'util', 'gameIconStore.js'));
  const { customGameIcon } = require(path.join(root, 'watchdog', 'util', 'steamArtwork.js'));
  const profile = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'aw-icon-file-'));
  t.after(() => fs.rmSync(profile, { recursive: true, force: true }));
  store.setStoreFile(store.gameIconsFile(profile));
  t.after(() => store.setStoreFile(null));
  store.writeAll({ 480: 'https://cdn.example/icon.png' });
  assert.equal(customGameIcon('480', { userDataRoot: profile }), 'https://cdn.example/icon.png');
});

test('notification cards fall back to the game folder when nothing else answers', () => {
  const fn = sliceFunction(init, 'async function resolveSquareGameLogo(appid, gameName, candidates, ');
  assert.match(fn, /localIcons\.gameIconCandidates\(\{ binary: configuredExecutable\(appid, libraryAppid\) \}\)/);
  const watchdogIcon = sliceFunction(watchdog, 'function notificationAchievementIcon(game, achievement, achieved) {');
  assert.match(watchdogIcon, /localIcons\.achievementIconFor\(/);
  assert.match(watchdog, /icon: notificationAchievementIcon\(game, ach, true\)/);
  assert.match(watchdog, /icon: notificationAchievementIcon\(game, ach, false\)/);
});

test('the Watchdog reaches the shared module the packaged way', () => {
  assert.match(watchdog, /require\(sharedAppModulePath\('util\/localIcons\.js'\)\)/);
});

test('Re-download forgets both halves of what was cached about a logo', () => {
  const handler = sliceFunction(init, "ipcMain.handle('forget-square-logo'", '\n});');
  assert.match(handler, /steamgriddbIconsDir/, 'a cached SteamGridDB miss lasts 30 days and must go too');
  assert.match(handler, /-logo\\\.png\$/, 'and so must the squares already cut from local artwork');
});
