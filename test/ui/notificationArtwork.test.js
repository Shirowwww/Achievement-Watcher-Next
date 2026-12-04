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
  const fetchIcon = (url) => (url === 'icon' ? later(150, icon) : Promise.resolve(file('game.png')));
  const started = Date.now();
  const art = await artwork.loadArtwork({ icon: 'icon', gameIcon: 'game' }, '1', { fetchIcon, fastWaitMs: 30 });
  assert.ok(Date.now() - started < 120, 'the popup is released at the fast wait, not when the icon lands');
  assert.equal(art.iconPath, '');
  assert.ok(art.gameIconPath.endsWith('game.png'));
  assert.ok(art.lateIcon, 'the pending icon is still followed');
  assert.equal(await art.lateIcon.promise, icon);
  assert.equal(art.lateIcon.value, icon, 'a popup that waited in the queue can read it without waiting');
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
  assert.equal(artwork.withArrivedIcon({ iconPath: 'stand-in', lateIcon: art.lateIcon }).iconPath, 'stand-in', 'not there yet');
  await art.lateIcon.promise;
  const data = artwork.withArrivedIcon({ iconPath: 'stand-in', lateIcon: art.lateIcon });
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
  return run(document, getComputedStyle, setTimeout);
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

test('the main process shows the popup first and fetches nothing past the short wait', () => {
  const init = mainProcessSource();
  assert.doesNotMatch(init, /NOTIFICATION_ART_WAIT_MS/, 'the 4 s wait on artwork is gone');
  assert.match(init, /notificationArtwork\.loadArtwork\(/);
  assert.match(init, /data = notificationArtwork\.withIconFallback\(data\)/, 'every path ends on a paintable icon');
  assert.match(init, /notificationArtwork\.withArrivedIcon\(notifQueue\.shift\(\)\)/);
  const shown = init.indexOf("notif.webContents.send('show-notification'");
  const swap = init.indexOf('notificationArtwork.applyLateIcon(notif');
  assert.ok(shown > 0 && swap > shown, 'the swap is armed after the popup is on screen, not before');
});

test('a late achievement icon never replaces the library art of a playtime popup', () => {
  const init = mainProcessSource();
  assert.match(init, /lateIcon: notificationType === 'playtime' \? null : lateIcon/);
});
