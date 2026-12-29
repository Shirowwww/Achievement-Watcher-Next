'use strict';

// The library's sorts and filters when the browser storage is full or refused: they work until the app closes.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sharedBrowser } = require('../helpers/chromium');
const { pageLocaleScript } = require('../helpers/pageLocale');

const inContext = sharedBrowser();
const app = path.join(__dirname, '..', '..', 'app');
const SCRIPTS = ['ui/lib/jquery-3.7.1.min.js', 'util/intlFormat.js', 'util/rarityTiers.js', 'util/completionPercent.js', 'util/overlayUi.js', 'util/librarySortState.js', 'util/libraryEmptyState.js', 'ui/sort.js'];
const PAGE = `<!doctype html><body>
  <div id="sort-box"><button type="button" id="sort-menu-button"><i class="sort-menu-icon"></i><i class="sort-menu-dir"></i></button></div>
  <div id="game-list"><ul id="games"></ul><div class="isEmpty"></div></div>
  <div id="unlock" class="achievement-list"><div class="header"><span class="title"><i></i><span></span></span><span class="sort-ach">
    <button type="button" class="one-list-toggle"></button><div class="time sort" role="button"></div></span></div><ul></ul></div>
  <div id="lock" class="achievement-list"><div class="header"><span class="sort-ach"></span></div><ul></ul></div>
</body>`;

// Full: reads answer, writes throw. Refused: touching localStorage at all throws.
const STORAGE = {
  full: () => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    const kept = window.localStorage;
    const storage = new Proxy(kept, {
      get: (target, key) => (typeof target[key] === 'function' ? target[key].bind(target) : target[key]),
      set: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
    });
    Object.defineProperty(window, 'localStorage', { get: () => storage });
  },
  refused: () => {
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('denied', 'SecurityError');
      },
    });
  },
};

for (const [name, breakStorage] of Object.entries(STORAGE)) {
  test(`sorts and filters still work with the storage ${name}`, async (t) => {
    await inContext(t, async (context) => {
      const page = await context.newPage();
      await page.setRequestInterception(true);
      page.on('request', (request) => request.respond({ contentType: 'text/html', body: PAGE }));
      await page.goto('https://app.test/');
      await page.evaluate(breakStorage);
      await page.addScriptTag({ content: pageLocaleScript() });
      for (const file of SCRIPTS) await page.addScriptTag({ content: fs.readFileSync(path.join(app, file), 'utf8') });
      const result = await page.evaluate(async () => {
        const attempt = (run) => {
          try {
            return run();
          } catch (err) {
            return err.name;
          }
        };
        await new Promise((resolve) => $(resolve));
        $('#sort-menu-button').trigger('click');
        attempt(() => $('.sort-menu [data-mode="played"]').trigger('click'));
        const sorted = attempt(() => activeSortMode());
        const installed = attempt(() => (toggleInstalledOnly(), installedOnlyEnabled()));
        const stale = attempt(() => (setHideStale(false), hideStaleEnabled()));
        const button = $('#unlock .time.sort');
        attempt(() => button.trigger('click'));
        const pressable = button.css('pointer-events') !== 'none';
        attempt(() => $('#unlock .one-list-toggle').trigger('click'));
        return { sorted, installed, stale, pressable, oneList: $('#unlock').hasClass('one-list') };
      });
      assert.deepEqual(result, { sorted: 'played', installed: true, stale: false, pressable: true, oneList: true });
    });
  });
}
