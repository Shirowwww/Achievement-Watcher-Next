'use strict';

// The row of notification test buttons, laid out with the app's real stylesheet and every bundled
// locale's real labels. It should read as one row of peers - equal shares, one gap, nothing
// spilling - which a later `#settings` override broke by turning it back into content-width flex
// items. Labels differ by more than twice in length between languages, so every locale is checked.

const { test } = require('node:test');
const { BUNDLED_LOCALE_COUNT } = require('../helpers/locales.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');

const appDir = path.join(__dirname, '..', '..', 'app');

// The eight buttons, in the order app.html lists them; the tiers take the trophy names of the library.
const TEST_KEYS = ['achievement', 'bronze', 'silver', 'gold', 'platinum', 'rare', 'progress', 'playtime'];
const TEST_ICONS = ['trophy', 'trophy', 'trophy', 'trophy', 'medal', 'gem', 'tachometer-alt', 'stopwatch'];
const labelOf = (locale, key) => locale.settings.notification.test[key] || locale.dialogs[`trophy-${key}`];

const localeDir = path.join(appDir, 'locale', 'lang');
const locales = fs
  .readdirSync(localeDir)
  .filter((file) => file.endsWith('.json'))
  .map((file) => ({
    name: path.basename(file, '.json'),
    labels: TEST_KEYS.map((key) => labelOf(JSON.parse(fs.readFileSync(path.join(localeDir, file), 'utf8')), key)),
  }));

// The row as the panel really nests it, with the panel's own stylesheet.
function harness(labels, width) {
  const css = fs.readFileSync(path.join(appDir, 'resources', 'css', 'app.css'), 'utf8').replace(/<\/style/gi, '<\\/style');
  const buttons = labels
    .map((label, index) => `<li><div class="btn"><i class="fas fa-${TEST_ICONS[index]}"></i> <span>${label}</span></div></li>`)
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8">
    <link rel="stylesheet" href="${new URL('file:///' + path.join(appDir, 'resources', 'css', 'fontawesome.css').replace(/\\/g, '/')).href}">
    <style>${css}</style>
    <style>
      body { margin: 0; }
      /* The settings panel is a modal that is hidden until it is opened. */
      #settings, #settings .box, #settings .container, #settings section.content {
        display: block !important; opacity: 1 !important; visibility: visible !important; position: static !important; transform: none !important;
      }
      #stage { width: ${width}px; }
    </style>
  </head><body>
    <div id="settings"><div class="box"><div class="container">
      <section class="content active" data-view="notification"><div id="stage">
        <div class="arrow-list"><div class="title"><span>TEST</span></div>
          <ul id="options-notify-test">${buttons}</ul>
        </div>
      </div></section>
    </div></div></div>
  </body></html>`;
}

async function measureRow(page, labels, width) {
  await page.setViewport({ width: width + 60, height: 400 });
  await page.setContent(harness(labels, width), { waitUntil: 'load' });
  return page.evaluate(() => {
    const list = document.querySelector('#options-notify-test');
    const items = [...list.querySelectorAll('li')];
    const boxes = items.map((li) => li.getBoundingClientRect());

    // Group by the line each button landed on: wrapping is allowed, a ragged line is not.
    const byLine = new Map();
    boxes.forEach((box) => {
      const key = Math.round(box.top);
      if (!byLine.has(key)) byLine.set(key, []);
      byLine.get(key).push(box);
    });

    return {
      listWidth: Math.round(list.getBoundingClientRect().width),
      lines: [...byLine.values()].map((line) => ({
        widths: line.map((box) => Math.round(box.width)),
        gaps: line.slice(1).map((box, index) => Math.round(box.left - line[index].right)),
        used: Math.round(line[line.length - 1].right - line[0].left),
      })),
      overflowing: items.filter((li) => {
        const button = li.querySelector('.btn');
        return button.scrollWidth > button.clientWidth + 1;
      }).length,
    };
  });
}

test('the notification test buttons share the line evenly, in every locale', { concurrency: 1, timeout: 300000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) {
    t.skip(skipReason(failures));
    return;
  }

  try {
    const page = await browser.newPage();
    assert.equal(locales.length, BUNDLED_LOCALE_COUNT);

    // The width the row gets in the panel at the app's default window size.
    for (const { name, labels } of locales) {
      const row = await measureRow(page, labels, 720);
      assert.equal(row.lines.length, 2, `${name}: the eight buttons should take two lines at the normal panel width`);
      for (const line of row.lines) {
        assert.equal(new Set(line.widths).size, 1, `${name}: the buttons are not equal shares - ${line.widths.join(', ')}`);
        assert.equal(new Set(line.gaps).size, 1, `${name}: the gaps between the buttons differ - ${line.gaps.join(', ')}`);
        assert.ok(Math.abs(line.used - row.listWidth) <= 1, `${name}: a line leaves ${row.listWidth - line.used}px unused`);
      }
      assert.equal(row.overflowing, 0, `${name}: a label is clipped by its button`);
    }

    /*
      Cramped: at the app's minimum window the row has to wrap. Every line it wraps into must still
      fill itself in equal shares - the failure this guards against is a last line holding one button
      at its natural width, which is what the row looked like before.
    */
    for (const { name, labels } of locales) {
      const row = await measureRow(page, labels, 460);
      assert.ok(row.lines.length >= 1);
      for (const line of row.lines) {
        assert.equal(new Set(line.widths).size, 1, `${name}: a wrapped line is not in equal shares`);
        assert.ok(Math.abs(line.used - row.listWidth) <= 1, `${name}: a wrapped line does not fill the row`);
      }
      assert.equal(row.overflowing, 0, `${name}: a label is clipped when the panel is narrow`);
    }
  } finally {
    await closeBrowser(browser, userDataDir);
  }
});
