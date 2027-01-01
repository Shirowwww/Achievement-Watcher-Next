'use strict';

// A popup must never show an empty icon box, and must not wait on a slow download to appear: the
// pictures come from files on disk, the achievement icon swaps in when it is late.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { pathToFileURL } = require('node:url');

const artwork = require('../../app/electron/notificationArtwork.js');
const { mainProcessSource } = require('../helpers/mainProcessSource.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-notif-art-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const file = (name) => {
  const target = path.join(dir, name);
  fs.writeFileSync(target, 'x');
  return target;
};
const later = (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), ms));

test('a download that is slow does not hold the popup, and its icon is handed over later', async () => {
  const icon = file('icon.jpg');
  let land;
  const slow = new Promise((resolve) => (land = () => resolve(icon)));
  const fetchIcon = (url) => (url === 'icon' ? slow : Promise.resolve(file('game.png')));
  const art = await artwork.loadArtwork({ icon: 'icon', gameIcon: 'game' }, '1', { fetchIcon, fastWaitMs: 30 });
  assert.equal(art.iconPath, '', 'the popup is released before the icon lands');
  assert.ok(art.gameIconPath.endsWith('game.png'));
  assert.ok(art.lateIcon, 'the pending icon is still followed');
  land();
  assert.equal(await art.lateIcon.promise, icon);
  assert.equal(art.lateIcon.value, icon, 'a popup that waited in the queue can read it without waiting');
});

test('a popup whose pictures are cached does not overtake the one raised before it', async () => {
  const shown = [];
  const fetchIcon = (url) => (url === 'slow' ? later(60, file('slow.jpg')) : Promise.resolve(file('fast.jpg')));
  const raise = (name, icon) => artwork.loadArtwork({ icon }, '1', { fetchIcon, fastWaitMs: 500 }).then(() => shown.push(name));
  await Promise.all([raise('last achievement', 'slow'), raise('platinum', 'fast')]);
  assert.deepEqual(shown, ['last achievement', 'platinum']);
});

test('a cached icon is there at once and nothing is left pending', async () => {
  const icon = file('cached.jpg');
  const art = await artwork.loadArtwork({ icon: 'a' }, '1', { fetchIcon: async () => icon, fastWaitMs: 500 });
  assert.equal(art.iconPath, icon);
  assert.equal(art.lateIcon, null);
});

test('a failed download is not a picture: its URL never reaches the preset', async () => {
  const url = 'https://cdn.example.invalid/apps/1/gone.jpg';
  const art = await artwork.loadArtwork({ icon: url, gameIcon: url, image: url }, '1', { fetchIcon: async (value) => value, fastWaitMs: 50 });
  assert.deepEqual([art.iconPath, art.gameIconPath, art.imagePath], ['', '', '']);
  assert.equal(art.lateIcon, null, 'an answered failure is final, only an unanswered download is awaited');
  const thrown = await artwork.loadArtwork({ icon: url }, '1', { fetchIcon: async () => { throw new Error('offline'); }, fastWaitMs: 50 });
  assert.equal(thrown.iconPath, '');
});

test('a file that was deleted behind the cache is not a picture either', async () => {
  const gone = path.join(dir, 'gone.png');
  const art = await artwork.loadArtwork({ icon: 'a' }, '1', { fetchIcon: async () => gone, fastWaitMs: 50 });
  assert.equal(art.iconPath, '');
  assert.equal(artwork.localFile(pathToFileURL(file('own.png')).href), path.join(dir, 'own.png'), 'a file URL is read as its file');
});

test('the icon falls back to the game icon, then to the trophy, never to nothing', () => {
  const own = file('own-icon.png');
  const game = file('game-icon.png');
  assert.equal(artwork.withIconFallback({ iconPath: own, gameIconPath: game }).iconPath, own, 'a real icon is left alone');
  const remote = artwork.withIconFallback({ iconPath: 'https://x.invalid/a.jpg', gameIconPath: game });
  assert.equal(remote.iconPath, game);
  assert.equal(remote.icon, game);
  const trophy = artwork.withIconFallback({ iconPath: path.join(dir, 'missing.png'), gameIconPath: '' });
  assert.equal(trophy.iconPath, artwork.TROPHY_ICON);
  assert.ok(fs.existsSync(artwork.TROPHY_ICON), 'the trophy ships with the app');
  assert.equal(artwork.withIconFallback(undefined).iconPath, artwork.TROPHY_ICON);
});

test('an icon that arrived while the popup waited in the queue is used directly', async () => {
  const icon = file('arrived.jpg');
  const art = await artwork.loadArtwork({ icon: 'a' }, '1', { fetchIcon: () => later(40, icon), fastWaitMs: 5 });
  assert.equal(artwork.withArrivedPictures({ iconPath: 'stand-in', lateIcon: art.lateIcon }).iconPath, 'stand-in', 'not there yet');
  await art.lateIcon.promise;
  const data = artwork.withArrivedPictures({ iconPath: 'stand-in', lateIcon: art.lateIcon });
  assert.equal(data.iconPath, icon);
  assert.equal(data.achievementIconPath, icon);
  assert.equal(data.lateIcon, undefined);
});

// The page script, run against a stand-in for the few DOM calls it makes.
function pageWith({ images = [], backgrounds = [] }) {
  const document = {
    images,
    querySelectorAll: () => backgrounds,
  };
  const getComputedStyle = (element) => ({ backgroundImage: element.background || 'none' });
  const run = new Function('document', 'getComputedStyle', 'setTimeout', `return ${artwork.swapSource('stand-in.png', 'file:///C:/art/real%20icon.jpg')}`);
  // The page polls with timers; their delays are not under test.
  return run(document, getComputedStyle, (callback) => setImmediate(callback));
}

test('the late icon replaces the stand-in wherever the preset drew it', async () => {
  const img = { getAttribute: () => 'file:///C:/Users/x%20y/stand-in.png', src: '' };
  const other = { getAttribute: () => 'file:///C:/art/cover.jpg', src: 'kept' };
  const styled = { background: 'url("file:///C:/Users/x%20y/stand-in.png") center / cover', style: { values: {}, setProperty(k, v) { this.values[k] = v; } } };
  const count = await pageWith({ images: [img, other], backgrounds: [styled] });
  assert.equal(count, 2);
  assert.equal(img.src, 'file:///C:/art/real%20icon.jpg');
  assert.equal(other.src, 'kept');
  assert.match(styled.style.values['background-image'], /^url\("file:\/\/\/C:\/art\/real%20icon\.jpg"\) center \/ cover$/);
});

test('the swap waits for a preset that has not drawn its stand-in yet, then gives up', async () => {
  let reads = 0;
  const img = { getAttribute: () => (++reads < 3 ? '' : 'stand-in.png'), src: '' };
  assert.equal(await pageWith({ images: [img] }), 1);
  assert.equal(reads, 3);
  const never = { getAttribute: () => 'nothing.png', src: '' };
  assert.equal(await pageWith({ images: [never] }), 0);
});

test('the popup asks the page to swap only once the late icon exists and the window is alive', async () => {
  const icon = file('late.jpg');
  const sent = [];
  const win = { isDestroyed: () => false, webContents: { executeJavaScript: async (source) => (sent.push(source), 1) } };
  const late = { value: '', promise: later(10, icon) };
  assert.equal(await artwork.applyLateIcon(win, path.join(dir, 'stand-in.png'), late), 1);
  assert.equal(sent.length, 1);
  assert.match(sent[0], /stand-in\.png/);
  assert.equal(await artwork.applyLateIcon(win, '', late), 0, 'with no stand-in there is nothing to replace');
  assert.equal(await artwork.applyLateIcon({ ...win, isDestroyed: () => true }, 'x.png', { promise: later(1, icon) }), 0);
  assert.equal(await artwork.applyLateIcon(win, 'x.png', { promise: later(1, '') }), 0, 'an icon that never came changes nothing');
  assert.equal(sent.length, 1);
});

test('the main process shows the popup first and swaps the late icon in afterwards', () => {
  const init = mainProcessSource();
  assert.match(init, /data = notificationArtwork\.withIconFallback\(data\)/, 'every path ends on a paintable icon');
  assert.match(init, /notificationArtwork\.withArrivedPictures\(notifQueue\.shift\(\)\)/);
  const shown = init.indexOf("notif.webContents.send('show-notification'");
  const swap = init.indexOf('notificationArtwork.applyLateIcon(notif');
  assert.ok(shown > 0 && swap > shown, 'the swap is armed after the popup is on screen');
});

test('a late achievement icon never replaces the library art of a playtime popup', () => {
  const init = mainProcessSource();
  assert.match(init, /lateIcon: notificationType === 'playtime' \? null : lateIcon/);
});

test('game artwork that is slow to download is put in once it arrives, on screen or in the queue', async () => {
  const image = file('header one.jpg');
  const art = await artwork.loadArtwork({ image: 'h' }, '1', { fetchIcon: () => later(30, image), fastWaitMs: 5 });
  assert.equal(art.imagePath, '');
  const sent = [];
  const win = { isDestroyed: () => false, webContents: { executeJavaScript: async (source) => (sent.push(source), 1) } };
  assert.equal(await artwork.applyLateImage(win, art.lateImage), 1);
  assert.match(sent[0], /header%20one\.jpg/);
  assert.equal(artwork.withArrivedPictures({ imagePath: '', lateImage: art.lateImage }).imagePath, image);
  assert.equal(await artwork.applyLateImage(win, null), 0, 'artwork that was there from the start needs nothing');
});
