'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const userData = require('../util/userData.js');
const prefetch = require('../notification/prefetch.js');

// Just enough of a PNG to pass for a whole one, with `text` inside to tell it apart.
const png = (text) => Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from(text), Buffer.from('IEND0000')]);

function tempDir(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-prefetch-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

// A server whose pictures end in the address they were asked for, and the folder they are kept in.
async function pictureServer(t) {
  const root = tempDir(t);
  t.mock.method(userData, 'userDataDir', () => root);
  const asked = [];
  const server = http.createServer((req, res) => {
    asked.push(`${req.method} ${req.url}`);
    const body = png(req.url);
    res.writeHead(200, { 'content-type': 'image/png', 'content-length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close(() => {}) && server.closeAllConnections());
  return { root, asked, url: (route) => `http://127.0.0.1:${server.address().port}${route}` };
}

test('prefetch preserves existing local emulator icons', async (t) => {
  const icon = path.join(tempDir(t), 'achievement.png');
  fs.writeFileSync(icon, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  assert.equal(await prefetch(icon, 'TEST'), icon);
  assert.equal(await prefetch(pathToFileURL(icon).href, 'TEST'), icon);
});

test('two pictures told apart by their query only are two files', async (t) => {
  const { url } = await pictureServer(t);
  const routes = ['/image?url=first&format=png', '/image?url=second&format=png'];
  for (const route of routes) assert.deepEqual(fs.readFileSync(await prefetch(url(route), 'xbox-1')), png(route));
});

test('the art of another app does not take the place of the game own art', async (t) => {
  const { url } = await pictureServer(t);
  const routes = ['/steam/apps/999/header.png', '/steam/apps/10/header.png'];
  for (const route of routes) assert.deepEqual(fs.readFileSync(await prefetch(url(route), '10')), png(route));
});

test('a picture the library already fetched is not downloaded again', async (t) => {
  const { root, url, asked } = await pictureServer(t);
  const { iconCacheFilename } = require('../../app/parser/steam.js');
  const address = url('/image?url=known');
  const kept = path.join(root, 'steam_cache', 'icon', 'xbox-1', iconCacheFilename(address, 'xbox-1'));
  fs.mkdirSync(path.dirname(kept), { recursive: true });
  fs.writeFileSync(kept, png('known'));
  assert.equal(await prefetch(address, 'xbox-1'), kept);
  assert.deepEqual(asked, []);
});

// Both processes fetch the same picture when an achievement unlocks, and each clears a half-written one.
test('a picture still on its way is not deleted by the app looking for it', async (t) => {
  t.mock.method(userData, 'userDataDir', () => root);
  const root = tempDir(t);
  const { usableCachedImage } = require('../../app/util/imageSniff.js');
  const { iconCacheFilename } = require('../../app/parser/steam.js');
  const body = png('x'.repeat(4000));
  let halfSent;
  const half = new Promise((resolve) => (halfSent = resolve));
  let finish;
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'image/png', 'content-length': body.length });
    if (req.method === 'HEAD') return res.end();
    res.write(body.subarray(0, 2000), halfSent);
    finish = () => res.end(body.subarray(2000));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close(() => {}) && server.closeAllConnections());
  const address = `http://127.0.0.1:${server.address().port}/ach.png`;
  const kept = path.join(root, 'steam_cache', 'icon', '10', iconCacheFilename(address, '10'));

  const download = prefetch(address, '10');
  await half;
  while (!fs.existsSync(path.dirname(kept)) || fs.readdirSync(path.dirname(kept)).length === 0) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(usableCachedImage(kept), false, 'nothing to show yet');
  finish();
  assert.equal(await download, kept);
  assert.deepEqual(fs.readFileSync(kept), body);
  assert.deepEqual(fs.readdirSync(path.dirname(kept)), [path.basename(kept)], 'no half file is left behind');
});
