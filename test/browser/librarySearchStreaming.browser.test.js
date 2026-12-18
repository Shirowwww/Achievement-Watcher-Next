'use strict';

/*
  #258: with text in the search box, games that arrive while a scan runs must stay hidden unless
  they match. Tiles are inserted one by one and tested through the same entry point app.js calls.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');

const appDir = path.join(__dirname, '..', '..', 'app');
const css = fs.readFileSync(path.join(appDir, 'resources', 'css', 'app.css'), 'utf8').replace(/<\/style/gi, '<\\/style');
const searchSource = fs.readFileSync(path.join(appDir, 'util', 'librarySearch.js'), 'utf8').replace(/<\/script/gi, '<\\/script');

const harness = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>
<div id="game-list"><ul></ul></div>
<script>const module = { exports: {} }; ${searchSource}; window.librarySearch = module.exports;
window.arrive = (id, name, original) => {
  const li = document.createElement('li');
  li.innerHTML = '<div class="game-box" data-appid="' + id + '"><div class="info"><div class="title"' +
    (original ? ' data-original-title="' + original + '"' : '') + '>' + name + '</div></div></div>';
  document.querySelector('#game-list ul').appendChild(li);
  window.librarySearch.applyToTile(li, window.activeFilter);
};
window.activeFilter = '';</script>
</body></html>`;

let shared = null;

before(async () => {
  shared = await launchBrowser();
});

after(async () => {
  if (shared && shared.browser) await closeBrowser(shared.browser, shared.userDataDir);
  shared = null;
});

async function open(t) {
  if (!shared || !shared.browser) {
    t.skip(skipReason(shared ? shared.failures : []));
    return null;
  }
  const page = await shared.browser.newPage();
  await page.setViewport({ width: 1200, height: 800 });
  await page.setContent(harness, { waitUntil: 'load' });
  return page;
}

const visibleNames = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('#game-list li')].filter((li) => getComputedStyle(li).display !== 'none').map((li) => li.querySelector('.title').textContent)
  );

test('games arriving after the search text was typed show only when they match', async (t) => {
  const page = await open(t);
  if (!page) return;
  await page.evaluate(() => {
    window.activeFilter = 'DAWN';
    window.arrive('1', 'Dawn of War 4');
    window.arrive('2', 'Hades');
    window.arrive('3', 'Dawn of Fear');
    window.arrive('4', 'Celeste');
  });
  assert.deepEqual(await visibleNames(page), ['Dawn of War 4', 'Dawn of Fear']);
  await page.close();
});

test('a game found by its original name or exact appid still arrives visible', async (t) => {
  const page = await open(t);
  if (!page) return;
  await page.evaluate(() => {
    window.activeFilter = 'DAWN';
    window.arrive('5', 'Aube de la guerre', 'Dawn of War');
    document.querySelector('#game-list ul').replaceChildren();
    window.activeFilter = '777';
    window.arrive('777', 'Seven');
    window.arrive('778', 'Eight');
  });
  assert.deepEqual(await visibleNames(page), ['Seven']);
  await page.close();
});

test('clearing the search text shows every tile again', async (t) => {
  const page = await open(t);
  if (!page) return;
  await page.evaluate(() => {
    window.activeFilter = 'DAWN';
    window.arrive('1', 'Hades');
    window.librarySearch.applyToList(document.querySelector('#game-list ul'), '');
  });
  assert.deepEqual(await visibleNames(page), ['Hades']);
  await page.close();
});

test('the tile insertion point in app.js applies the search before the collection filter', () => {
  const source = fs.readFileSync(path.join(appDir, 'app.js'), 'utf8');
  const search = source.indexOf('window.awLibrarySearch?.applyToTile(item[0])');
  const collections = source.indexOf('window.awCollections?.applyToTile(item[0], game)');
  assert.ok(search > 0 && collections > search);
});
