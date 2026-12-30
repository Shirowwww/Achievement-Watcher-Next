'use strict';

// A search that finds no achievement says so on the game page. Runs ui/sort.js and ui/game.js in Chromium.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sharedBrowser } = require('../helpers/chromium');

const inContext = sharedBrowser();
const appDir = path.join(__dirname, '..', '..', 'app');
const source = (file) => fs.readFileSync(path.join(appDir, file), 'utf8').replace(/<\/script/gi, '<\\/script');
// The app's own modules, loaded when asked for; anything else (Electron, Node) is an empty stand-in.
const MODULES = ['stripTags.js', 'librarySortState.js', 'libraryEmptyState.js', 'foldState.js', 'completionPercent.js', 'intlFormat.js', 'rarityTiers.js', 'overlayUi.js', 'pressable.js'];
const sources = JSON.stringify(Object.fromEntries(MODULES.filter((name) => fs.existsSync(path.join(appDir, 'util', name))).map((name) => [name, source(`util/${name}`)])));
const markup = fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8');
const search = markup.slice(markup.indexOf('<div id="achievement-search">'), markup.indexOf('<div id="unlock" class="achievement-list active">'));
const list = (id, name) => `<div id="${id}" class="achievement-list active"><ul><li><div class="achievement" data-name="${name}"><div class="content"><div class="title">${name}</div><div class="description"></div></div></div></li></ul></div>`;

const harness = `<!doctype html><html><head><meta charset="utf-8"></head><body>
  <section id="achievement"><div class="achievements">${search}${list('unlock', 'First blood')}${list('lock', 'Long way home')}</div></section>
  <script>
    const sources = ${sources}, loaded = {};
    window.require = (request) => {
      const name = request.split('/').pop();
      if (loaded[name]) return loaded[name].exports;
      const module = (loaded[name] = { exports: {} });
      if (sources[name]) new Function('module', 'exports', 'require', sources[name])(module, module.exports, window.require);
      else if (name === 't.js') module.exports = { t: (key, text) => text };
      return module.exports;
    };
  </script>
  <script>${source('ui/lib/jquery-3.7.1.min.js')}</script>
  <script>${source('ui/sort.js')}</script>
  <script>${source('ui/game.js')}</script>
</body></html>`;

test('a search or a filter that leaves no achievement shows a message', { timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const page = await context.newPage();
    // A real origin, for localStorage.
    await page.setRequestInterception(true);
    page.on('request', (request) => request.respond({ contentType: 'text/html; charset=utf-8', body: harness }));
    await page.goto('https://app.test/');
    const seen = await page.evaluate(() => {
      const shown = () => !document.querySelector('#achievement-search-empty').hidden;
      const type = (text) => ($('#achievement-search-input').val(text).trigger('input'), shown());
      const press = (filter) => ($(`#achievement-filters [data-filter="${filter}"]`).trigger('click'), shown());
      return { start: shown(), nothing: type('zzz'), one: type('blood'), locked: press('locked'), all: press('all'), cleared: type('') };
    });
    assert.deepEqual(seen, { start: false, nothing: true, one: false, locked: true, all: false, cleared: false });
  });
});
