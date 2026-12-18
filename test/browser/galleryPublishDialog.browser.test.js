'use strict';

/*
  Publish to the gallery for presets and themes (ui/galleryShareDialog.js), and the preset picker's
  link to the online gallery (ui/presetGallery.js), run in Chromium over the shipped stylesheet and
  the English locale.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { sharedBrowser } = require('../helpers/chromium');

const appDir = path.join(__dirname, '..', '..', 'app');
const css = fs.readFileSync(path.join(appDir, 'resources', 'css', 'app.css'), 'utf8').replace(/<\/style/gi, '<\\/style');
const readScript = (...parts) => fs.readFileSync(path.join(appDir, ...parts), 'utf8').replace(/<\/script/gi, '<\\/script');
const english = require(path.join(appDir, 'locale', 'lang', 'english.json'));
const dialogs = english.dialogs;
const pickerWords = english.settings.notification.option.designer.gallery;
const { SUBMIT_LIMITS } = require(path.join(appDir, 'util', 'gallerySubmit.js'));

const harness = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>
<script>
  const DIALOGS = ${JSON.stringify(dialogs).replace(/</g, '\\u003c')};
  const WORDS = ${JSON.stringify(pickerWords).replace(/</g, '\\u003c')};
  const t = (key, en, fr, vars) => String(DIALOGS[key] || en).replace(/\\{(\\w+)\\}/g, (m, k) => (vars && k in vars ? vars[k] : m));
  const shared = { exports: {} };
  (function (require, module) {
    ${readScript('ui', 'galleryShareDialog.js')}
  })(() => ({ t }), shared);
  window.share = shared.exports;
  const domEl = { exports: {} };
  (function (module) {
    ${readScript('ui', 'domEl.js')}
  })(domEl);
  const picker = { exports: {} };
  (function (require, module) {
    ${readScript('ui', 'presetGallery.js')}
  })(() => domEl.exports, picker);
  window.picker = picker.exports;
  window.WORDS = WORDS;
  window.LIMITS = ${JSON.stringify(SUBMIT_LIMITS)};
</script>
</body></html>`;

const inContext = sharedBrowser();

async function open(context) {
  const page = await context.newPage();
  await page.setViewport({ width: 1000, height: 760 });
  await page.setContent(harness, { waitUntil: 'load' });
  return page;
}

// Opens the theme publish dialog the way settings.js does; window.release(answer) settles the submit.
function publishTheme(page, options = {}) {
  return page.evaluate((opts) => {
    window.sent = [];
    window.saved = 0;
    window.result = 'open';
    const texts = window.share.publishTexts();
    window.share
      .shareDialog({
        title: 'Publish this theme',
        subtitle: 'Midnight Ink',
        icon: 'fas fa-cloud-upload-alt',
        intro: texts.intro,
        summary: { icon: 'fas fa-palette', swatches: ['#282a36', '#bd93f9', '#ff79c6'], text: '2 image(s)' },
        prefill: { name: 'Midnight Ink', description: 'Dark, with pink', by: 'Ulrike' },
        limits: window.LIMITS,
        texts,
        refusal: opts.refusal === undefined ? null : opts.refusal,
        submit: (fields) => {
          window.sent.push(fields);
          return new Promise((resolve) => (window.release = resolve));
        },
        saveFile: () => window.saved++,
      })
      .then((answer) => (window.result = answer));
  }, options);
}

const text = (page, selector) => page.$eval(selector, (el) => el.textContent);
const actions = (page) => page.$$eval('.aw-prompt-actions button', (buttons) => buttons.map((b) => ({ text: b.textContent, disabled: b.disabled })));

test('the theme form is prefilled from the package and shows its colours', (t) =>
  inContext(t, async (context) => {
    const page = await open(context);
    await publishTheme(page);

    assert.equal(await text(page, '.aw-band-title'), 'Publish this theme');
    assert.equal(await text(page, '.aw-band-subtitle'), 'Midnight Ink');
    assert.equal(await text(page, '.aw-prompt-description'), dialogs['gallery-publish-intro']);
    assert.equal(await text(page, '.aw-gallery-share-summary'), '2 image(s)');
    const swatches = await page.$$eval('.aw-gallery-share-swatch', (list) => list.map((dot) => getComputedStyle(dot).backgroundColor));
    assert.deepEqual(swatches, ['rgb(40, 42, 54)', 'rgb(189, 147, 249)', 'rgb(255, 121, 198)']);
    const inputs = await page.$$eval('.aw-gallery-share-field input', (list) => list.map((input) => ({ value: input.value, max: input.maxLength })));
    assert.deepEqual(inputs, [
      { value: 'Midnight Ink', max: SUBMIT_LIMITS.name },
      { value: 'Dark, with pink', max: SUBMIT_LIMITS.description },
      { value: 'Ulrike', max: SUBMIT_LIMITS.by },
    ]);
    assert.deepEqual(await actions(page), [
      { text: 'Cancel', disabled: false },
      { text: 'Publish', disabled: false },
    ]);
  }));

test('publishing sends the typed fields, then each answer reads with the shared sentences', (t) =>
  inContext(t, async (context) => {
    const cases = [
      [{ ok: true, status: 'sent' }, 'gallery-publish-sent', 'is-good', ''],
      [{ ok: true, status: 'pending' }, 'gallery-publish-pending', 'is-info', ''],
      [{ ok: true, status: 'published' }, 'gallery-publish-published', 'is-info', ''],
      [{ ok: true, status: 'rejected' }, 'gallery-publish-rejected', 'is-info', ''],
      [{ ok: false, error: 'busy' }, 'steps-share-busy', 'is-bad', ''],
      [{ ok: false, error: 'refused', message: 'The preview could not be rendered.' }, 'gallery-publish-refused', 'is-bad', 'The preview could not be rendered.'],
    ];
    for (const [answer, key, tone, reason] of cases) {
      const page = await open(context);
      await publishTheme(page);
      await page.click('.aw-prompt-actions .primary');
      assert.deepEqual(await page.evaluate(() => window.sent), [{ name: 'Midnight Ink', description: 'Dark, with pink', by: 'Ulrike' }], key);
      await page.evaluate((value) => window.release(value), answer);
      await page.waitForSelector('.aw-gallery-share-result');
      assert.equal(await text(page, '.aw-gallery-share-message'), dialogs[key], key);
      assert.ok((await page.$eval('.aw-gallery-share-result', (el) => el.className)).includes(tone), key);
      assert.equal(await page.$eval('.aw-gallery-share-result-text', (el) => (el.querySelector('.aw-gallery-share-reason') || {}).textContent || ''), reason, key);
      assert.deepEqual(await actions(page), [{ text: 'Close', disabled: false }], key);
      await page.close();
    }
  }));

test('offline, the dialog offers Save as a file, which runs Export', (t) =>
  inContext(t, async (context) => {
    const page = await open(context);
    await publishTheme(page);
    await page.click('.aw-prompt-actions .primary');
    await page.evaluate(() => window.release({ ok: false, error: 'offline' }));
    await page.waitForSelector('.aw-gallery-share-result');

    assert.equal(await text(page, '.aw-gallery-share-message'), dialogs['gallery-publish-offline']);
    assert.deepEqual(await actions(page), [
      { text: 'Close', disabled: false },
      { text: dialogs['steps-share-save'], disabled: false },
    ]);
    await page.click('.aw-prompt-actions .primary');
    await page.waitForFunction(() => window.result !== 'open');
    assert.equal(await page.evaluate(() => window.saved), 1);
  }));

test('a package the reader refused opens on the reason, with nothing to publish', (t) =>
  inContext(t, async (context) => {
    const page = await open(context);
    await publishTheme(page, { refusal: "The app's own reader refused this package: missing-asset" });

    assert.equal(await page.$('.aw-gallery-share-field'), null);
    assert.equal(await text(page, '.aw-gallery-share-message'), dialogs['gallery-publish-refused']);
    assert.equal(await text(page, '.aw-gallery-share-reason'), "The app's own reader refused this package: missing-asset");
    assert.deepEqual(await actions(page), [{ text: 'Close', disabled: false }]);
  }));

test('the preset picker links to the online gallery only when given a way to open it', (t) =>
  inContext(t, async (context) => {
    const page = await open(context);
    const heading = (withOnline) =>
      page.evaluate((online) => {
        document.querySelectorAll('.pg-backdrop').forEach((el) => el.remove());
        window.opened = 0;
        const gallery = window.picker.createPresetGallery({
          label: (key) => window.WORDS[key] || key,
          snapshot: () => Promise.resolve(null),
          favorites: { read: () => [], write: () => {} },
          openOnline: online ? () => window.opened++ : null,
        });
        gallery.show({ groups: [{ title: 'Mine', names: ['Neon'] }], current: 'Neon', onPick: () => {} });
        return [...document.querySelectorAll('.pg-head button')].map((b) => b.getAttribute('aria-label'));
      }, withOnline);

    assert.deepEqual(await heading(false), [pickerWords.close]);
    assert.deepEqual(await heading(true), [pickerWords.online, pickerWords.close]);
    await page.click('.pg-online');
    assert.equal(await page.evaluate(() => window.opened), 1);
  }));
