'use strict';

/*
  Steps > Share these steps and the Browse dialog's gallery button (ui/stepsGalleryPicker.js), run
  in Chromium over the shipped stylesheet and the English locale: the form, the busy state, and one
  result for each answer the main process can give.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { sharedBrowser } = require('../helpers/chromium');

const appDir = path.join(__dirname, '..', '..', 'app');
const css = fs.readFileSync(path.join(appDir, 'resources', 'css', 'app.css'), 'utf8').replace(/<\/style/gi, '<\\/style');
const readScript = (name) => fs.readFileSync(path.join(appDir, 'ui', name), 'utf8').replace(/<\/script/gi, '<\\/script');
const dialogSource = readScript('galleryShareDialog.js');
const source = readScript('stepsGalleryPicker.js');
const dialogs = require(path.join(appDir, 'locale', 'lang', 'english.json')).dialogs;
const { SUBMIT_LIMITS } = require(path.join(appDir, 'util', 'stepsGallery.js'));

const harness = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>
<script>
  const DIALOGS = ${JSON.stringify(dialogs).replace(/</g, '\\u003c')};
  const t = (key, en, fr, vars) => String(DIALOGS[key] || en).replace(/\\{(\\w+)\\}/g, (m, k) => (vars && k in vars ? vars[k] : m));
  const shared = { exports: {} };
  (function (require, module) {
    ${dialogSource}
  })(() => ({ t }), shared);
  const module = { exports: {} };
  (function (require, module) {
    ${source}
  })((id) => (id.includes('galleryShareDialog') ? shared.exports : { t }), module);
  window.steps = module.exports;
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

// Opens the share dialog; window.release(answer) settles the pending submit, window.sent holds what it got.
function share(page, options = {}) {
  return page.evaluate((opts) => {
    window.sent = [];
    window.saved = 0;
    window.result = 'open';
    window.steps
      .shareSteps({
        gameName: "Knight's Honor",
        counts: opts.counts === undefined ? { achievements: 2, steps: 7 } : opts.counts,
        problem: opts.problem || '',
        limits: window.LIMITS,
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
const publish = (page) => page.$$eval('.aw-prompt-actions button', (buttons) => buttons.map((b) => ({ text: b.textContent, disabled: b.disabled })));

test('the form is prefilled with the game, bounded like the service, and needs a name to publish', (t) =>
  inContext(t, async (context) => {
    const page = await open(context);
    await share(page);

    assert.equal(await text(page, '.aw-band-title'), dialogs['steps-share-title']);
    assert.equal(await text(page, '.aw-gallery-share-summary'), '2 achievement(s), 7 step(s)');
    const inputs = await page.$$eval('.aw-gallery-share-field input', (list) => list.map((input) => ({ value: input.value, max: input.maxLength })));
    assert.deepEqual(inputs, [
      { value: "Knight's Honor", max: SUBMIT_LIMITS.name },
      { value: '', max: SUBMIT_LIMITS.description },
      { value: '', max: SUBMIT_LIMITS.by },
    ]);
    assert.equal(await page.evaluate(() => document.activeElement.value), "Knight's Honor");
    assert.deepEqual(await publish(page), [
      { text: 'Cancel', disabled: false },
      { text: 'Publish', disabled: false },
    ]);

    await page.keyboard.press('Backspace');
    assert.equal((await publish(page))[1].disabled, true);
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => window.sent.length), 0, 'nothing is sent without a name');

    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.result !== 'open');
    assert.equal(await page.evaluate(() => window.result), null);
  }));

test('publishing sends the typed fields, holds the dialog while sending, then says it was sent', (t) =>
  inContext(t, async (context) => {
    const page = await open(context);
    await share(page);
    await page.focus('.aw-gallery-share-field:nth-of-type(2) input');
    await page.keyboard.type('  Every weapon  ');
    await page.click('.aw-prompt-actions .primary');

    assert.deepEqual(await page.evaluate(() => window.sent), [{ name: "Knight's Honor", description: 'Every weapon', by: '' }]);
    assert.deepEqual(await publish(page), [
      { text: 'Cancel', disabled: true },
      { text: dialogs['steps-share-sending'], disabled: true },
    ]);
    assert.equal(await page.$$eval('.aw-gallery-share-field input:disabled', (list) => list.length), 3);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => window.result), 'open', 'Escape does not close while sending');

    await page.evaluate(() => window.release({ ok: true, status: 'sent' }));
    await page.waitForSelector('.aw-gallery-share-result');
    assert.equal(await text(page, '.aw-gallery-share-message'), dialogs['steps-share-sent']);
    assert.equal(await page.$eval('.aw-gallery-share-result', (el) => el.className), 'aw-gallery-share-result is-good');
    assert.deepEqual(await publish(page), [{ text: 'Close', disabled: false }]);
    await page.click('.aw-prompt-actions button');
    await page.waitForFunction(() => window.result !== 'open');
    assert.deepEqual(await page.evaluate(() => window.result), { ok: true, status: 'sent' });
  }));

test('each answer of the gallery reads as its own state', (t) =>
  inContext(t, async (context) => {
    const cases = [
      [{ ok: true, status: 'pending' }, 'steps-share-pending', 'is-info', ''],
      [{ ok: true, status: 'published' }, 'steps-share-published', 'is-info', ''],
      [{ ok: true, status: 'rejected' }, 'steps-share-rejected', 'is-info', ''],
      [{ ok: false, error: 'busy' }, 'steps-share-busy', 'is-bad', ''],
      [{ ok: false, error: 'refused', message: 'The moderation queue is full. Try again in a day or two.' }, 'steps-share-refused', 'is-bad', 'The moderation queue is full. Try again in a day or two.'],
    ];
    for (const [answer, key, tone, reason] of cases) {
      const page = await open(context);
      await share(page);
      await page.click('.aw-prompt-actions .primary');
      await page.evaluate((value) => window.release(value), answer);
      await page.waitForSelector('.aw-gallery-share-result');
      assert.equal(await text(page, '.aw-gallery-share-message'), dialogs[key], key);
      assert.ok((await page.$eval('.aw-gallery-share-result', (el) => el.className)).includes(tone), key);
      assert.equal(await page.$eval('.aw-gallery-share-result-text', (el) => (el.querySelector('.aw-gallery-share-reason') || {}).textContent || ''), reason, key);
      assert.deepEqual(await publish(page), [{ text: 'Close', disabled: false }], key);
      await page.close();
    }
  }));

test('offline, or when the submit itself fails, the dialog offers to save the file instead', (t) =>
  inContext(t, async (context) => {
    const page = await open(context);
    await share(page);
    await page.click('.aw-prompt-actions .primary');
    await page.evaluate(() => window.release(Promise.reject(new Error('ipc gone'))));
    await page.waitForSelector('.aw-gallery-share-result');

    assert.equal(await text(page, '.aw-gallery-share-message'), dialogs['steps-share-offline']);
    assert.deepEqual(await publish(page), [
      { text: 'Close', disabled: false },
      { text: dialogs['steps-share-save'], disabled: false },
    ]);
    await page.click('.aw-prompt-actions .primary');
    await page.waitForFunction(() => window.result !== 'open');
    assert.equal(await page.evaluate(() => window.saved), 1);
  }));

test('steps the gallery would refuse open straight on the reason, with nothing to publish', (t) =>
  inContext(t, async (context) => {
    const page = await open(context);
    await share(page, { counts: null, problem: 'The file does not carry a usable game id.' });

    assert.equal(await page.$('.aw-gallery-share-field'), null);
    assert.equal(await text(page, '.aw-gallery-share-message'), dialogs['steps-share-refused']);
    assert.equal(await text(page, '.aw-gallery-share-reason'), 'The file does not carry a usable game id.');
    assert.deepEqual(await publish(page), [{ text: 'Close', disabled: false }]);
  }));

test('the Browse dialog shows Open the gallery only when given a way to open it', (t) =>
  inContext(t, async (context) => {
    const page = await open(context);
    const buttons = (openGallery) =>
      page.evaluate(async (withGallery) => {
        document.querySelectorAll('.aw-prompt-overlay').forEach((el) => el.remove());
        window.steps.browseSharedSteps({
          gameName: 'Spacewar',
          list: () => Promise.resolve({ ok: true, source: 'service', sets: [] }),
          importSet: () => Promise.resolve(true),
          share: () => {},
          openGallery: withGallery ? () => {} : null,
        });
        return [...document.querySelectorAll('.aw-prompt-actions button')].map((b) => b.textContent);
      }, openGallery);

    assert.deepEqual(await buttons(false), ['Close']);
    assert.deepEqual(await buttons(true), [dialogs['steps-gallery-open'], 'Close']);
  }));
