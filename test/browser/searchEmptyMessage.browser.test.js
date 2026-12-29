'use strict';

// "No game matches these filters." follows the search box. Runs ui/search.js and ui/sort.js in Chromium.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sharedBrowser } = require('../helpers/chromium');

const inContext = sharedBrowser();
const appDir = path.join(__dirname, '..', '..', 'app');
const source = (file) => fs.readFileSync(path.join(appDir, file), 'utf8').replace(/<\/script/gi, '<\\/script');
const asModule = (file) => `<script>{ const module = { exports: {} }; ${source(file)}; window.modules['${path.basename(file)}'] = module.exports; }</script>`;

const harness = `<!doctype html><html><head><meta charset="utf-8"><base href="https://app.test/"><style>.search-hidden { display: none; }</style></head><body>
  <section id="home"><div id="search-bar"><input type="search"></div>
  <div id="game-list"><ul>${['Hades', 'Celeste'].map((name, i) => `<li><div class="game-box" data-appid="${i}"><div class="info"><div class="title">${name}</div></div></div></li>`).join('')}</ul><div class="isEmpty" style="display:none"></div></div></section>
  <script>window.modules = { 't.js': { t: (key, text) => text } };</script>
  ${['util/stripTags.js', 'util/librarySearch.js', 'util/librarySortState.js', 'util/libraryEmptyState.js', 'util/foldState.js', 'util/completionPercent.js', 'util/overlayUi.js'].map(asModule).join('\n')}
  <script>window.require = (request) => window.modules[request.split('/').pop()];</script>
  <script>${source('ui/lib/jquery-3.7.1.min.js')}</script>
  <script>${source('ui/sort.js')}</script>
  <script>${source('ui/search.js')}</script>
</body></html>`;

test('the "no game matches" message comes and goes with the search text', { timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const page = await context.newPage();
    // A real origin, for localStorage.
    await page.setRequestInterception(true);
    page.on('request', (request) => request.respond({ contentType: 'text/html; charset=utf-8', body: harness }));
    await page.goto('https://app.test/');
    const result = await page.evaluate(() => {
      const type = (text) => {
        $('#search-bar input').val(text).trigger('input');
        return $('#game-list .isEmpty').css('display') !== 'none';
      };
      const nothing = type('zzz');
      updateInstalledEmptyState(); // what the end of a background scan calls
      return { nothing, cleared: type(''), one: type('had') };
    });
    assert.deepEqual(result, { nothing: true, cleared: false, one: false });
  });
});
