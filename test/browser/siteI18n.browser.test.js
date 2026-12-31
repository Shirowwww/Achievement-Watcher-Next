'use strict';

// Switching the website's language in a real browser (skipped with no Chromium browser present).
// The overlay used to reload the page; it now edits the live document, which puts three promises
// on docs/assets/js/i18n.js only a DOM can check: no reload, every key actually translated, and
// going back to English restores exactly the markup that was served.

const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');

const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');
const { serveOnOpenPort } = require('../helpers/openPort');
const { start } = require(path.join(__dirname, '..', '..', 'tools', 'site', 'serve.js'));

// Every [data-i18n] node as key plus the markup inside it. Equality of two signatures is the
// strongest statement available about "the page came back to English".
const SIGNATURE = () =>
  Array.prototype.map.call(document.querySelectorAll('[data-i18n]'), (node) => [node.getAttribute('data-i18n'), node.innerHTML]);

async function ready(page) {
  await page.waitForFunction(() => window.awI18n && document.querySelector('.lang-picker .site-select'), { timeout: 15000 });
  // The release line is written from data/release.json and drops out of the overlay when it is;
  // capturing the page before that lands would compare two different sets of nodes.
  await page
    .waitForFunction(() => {
      const line = document.querySelector('[data-release-line]');
      return !line || !line.hasAttribute('data-i18n');
    }, { timeout: 5000 })
    .catch(() => {
      /* no release data published: the static wording stays, and stays translatable */
    });
  await page.evaluate(() => {
    window.__awReloaded = false;
    window.__awApplied = 0;
    document.addEventListener('aw-i18n-applied', () => {
      window.__awApplied += 1;
    });
  });
}

async function switchTo(page, code) {
  await page.evaluate((wanted) => {
    var picker = document.querySelector('.lang-picker .site-select');
    picker.value = wanted;
    picker.dispatchEvent(new Event('change'));
  }, code);
  await page.waitForFunction((wanted) => document.documentElement.lang === wanted, { timeout: 15000 }, code);
}

// Every key the language file carries has to be on the page. This is what proves a switch is
// applied over the English markup and not over whatever the previous language left behind.
async function untranslated(page, code, prefix) {
  return page.evaluate(
    async (args) => {
      const dictionary = await (await fetch(args.prefix + 'assets/i18n/' + args.code + '.json')).json();
      const missed = [];
      document.querySelectorAll('[data-i18n]').forEach((node) => {
        const key = node.getAttribute('data-i18n');
        const wanted = dictionary[key];
        if (typeof wanted !== 'string' || !wanted) return;
        // The page script points a link to a guide at the copy in the page's language
        // (linux.html -> fr/linux.html); the dictionary text is written with the English address.
        // Reading the markup back spells a no-break space out.
        const markup = node.innerHTML.split('href="' + args.code + '/').join('href="').split('&nbsp;').join('\u00a0');
        const got = wanted.indexOf('<') > -1 ? markup : node.textContent;
        if (got !== wanted) missed.push(key);
      });
      return missed;
    },
    { code, prefix: prefix || '' }
  );
}

test('the website changes language without reloading', { concurrency: 1, timeout: 180000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser();
  if (!browser) {
    t.skip(skipReason(failures));
    return;
  }

  const site = await serveOnOpenPort(start, { port: 0 });

  try {
    const page = await browser.newPage();
    // The language is picked from the browser when nothing else says otherwise; ?lang=en pins the
    // starting point so the run does not depend on the machine's locale.
    await page.goto(site.url + '/index.html?lang=en', { waitUntil: 'load' });
    await ready(page);

    const english = await page.evaluate(SIGNATURE);
    assert.ok(english.length > 100, 'the home page should be translatable, not partly hard coded');
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');

    await switchTo(page, 'fr');

    assert.equal(await page.evaluate(() => window.__awReloaded), false, 'changing language reloaded the page');
    assert.equal(await page.evaluate(() => window.__awApplied), 1, 'aw-i18n-applied is what redraws the version line and the cards');
    assert.deepEqual(await untranslated(page, 'fr'), [], 'French keys that never reached the page');

    const french = await page.evaluate(SIGNATURE);
    const changed = french.filter((entry, index) => english[index][1] !== entry[1]);
    assert.ok(changed.length > 80, `only ${changed.length} strings changed, so the overlay barely applied`);

    // The picker follows the document, and translated attributes move with the text.
    assert.equal(await page.evaluate(() => document.querySelector('.lang-picker .site-select').value), 'fr');
    assert.equal(
      await page.evaluate(() => document.querySelector('.site-nav').getAttribute('aria-label')),
      'Principale',
      'data-i18n-attr values are part of the overlay'
    );

    // A second language goes over the English, never over the French.
    await switchTo(page, 'de');
    assert.deepEqual(await untranslated(page, 'de'), [], 'German landed on a page still holding French');

    await switchTo(page, 'en');
    assert.deepEqual(await page.evaluate(SIGNATURE), english, 'English must be the markup that was served, byte for byte');
    assert.equal(await page.evaluate(() => document.querySelector('.site-nav').getAttribute('aria-label')), 'Primary');
    assert.equal(await page.evaluate(() => window.__awReloaded), false);

    // ?lang= still selects a language on load, and the picker still stores the choice.
    const gallery = await browser.newPage();
    await gallery.goto(site.url + '/gallery/index.html?lang=ru', { waitUntil: 'load' });
    await ready(gallery);
    assert.equal(await gallery.evaluate(() => document.documentElement.lang), 'ru');
    assert.deepEqual(await untranslated(gallery, 'ru', '../'), [], 'Russian keys that never reached the gallery');

    const russian = await gallery.evaluate(SIGNATURE);
    await switchTo(gallery, 'en');
    const backToEnglish = await gallery.evaluate(SIGNATURE);
    assert.notDeepEqual(russian, backToEnglish, 'the gallery was never actually translated');
    assert.ok(
      backToEnglish.every((entry) => !/[Ѐ-ӿ]/.test(entry[1])),
      'a Cyrillic string left behind means a key was restored from the wrong snapshot'
    );
    assert.equal(
      await gallery.evaluate(() => window.localStorage.getItem('aw-lang')),
      'en',
      'the picker stores the choice, which is what the next page load reads'
    );
  } finally {
    await site.close();
    await closeBrowser(browser, userDataDir);
  }
});

test('a language that cannot be loaded leaves the picker on the one shown', { concurrency: 1, timeout: 180000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser();
  if (!browser) return t.skip(skipReason(failures));
  const site = await serveOnOpenPort(start, { port: 0 });
  try {
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on('request', (request) => (request.url().endsWith('/i18n/fr.json') ? request.abort('failed') : request.continue()));
    await page.goto(site.url + '/index.html?lang=en', { waitUntil: 'load' });
    await ready(page);
    const shown = await page.evaluate(async () => {
      const picker = document.querySelector('.lang-picker .site-select');
      picker.value = 'fr';
      picker.dispatchEvent(new Event('change'));
      await new Promise((resolve) => setTimeout(resolve, 500));
      return { picker: picker.value, page: document.documentElement.lang };
    });
    assert.deepEqual(shown, { picker: 'en', page: 'en' });
  } finally {
    site.close();
    await closeBrowser(browser, userDataDir);
  }
});

test('no page scrolls sideways on the narrowest phone, in any language', { concurrency: 1, timeout: 180000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser();
  if (!browser) {
    t.skip(skipReason(failures));
    return;
  }
  const site = await serveOnOpenPort(start, { port: 0 });
  try {
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on('request', (request) => (/^(?:data|blob):/.test(request.url()) || request.url().startsWith(site.url) ? request.continue() : request.abort('failed')));
    await page.setViewport({ width: 320, height: 700 });
    for (const address of ['/', '/gallery/', '/gallery/themes/', '/gallery/steps/']) {
      await page.goto(`${site.url}${address}?lang=en`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.awI18n && document.querySelector('.lang-picker .site-select'), { timeout: 15000 });
      if (/(?:gallery|themes)\/$/.test(address)) await page.waitForSelector('.preset-card', { timeout: 15000 });
      const codes = await page.$$eval('.lang-picker option', (options) => options.map((option) => option.value));
      for (const code of codes) {
        const width = await page.evaluate(async (wanted) => {
          await window.awI18n.set(wanted);
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          return document.documentElement.scrollWidth;
        }, code);
        assert.ok(width <= 320, `${address} in ${code} is ${width}px wide`);
      }
    }
  } finally {
    site.close();
    await closeBrowser(browser, userDataDir);
  }
});
