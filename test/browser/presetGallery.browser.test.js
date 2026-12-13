'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');

/*
  A preset menu given to the gallery must open the gallery, never its own list, and picking a card
  must leave the menu holding that preset with a change event, which is what Settings saves.
*/

const appDir = path.join(__dirname, '..', '..', 'app');

// The page has no require(): the gallery's one dependency (ui/domEl.js) is inlined as a module.
function gallerySource() {
  const domEl = fs.readFileSync(path.join(appDir, 'ui', 'domEl.js'), 'utf8');
  const gallery = fs.readFileSync(path.join(appDir, 'ui', 'presetGallery.js'), 'utf8');
  return `const require = () => { const module = { exports: {} }; ${domEl}\n return module.exports; };\n${gallery}`;
}

function buildHarness() {
  return `<!doctype html><html><head><meta charset="utf-8"></head><body>
    <select id="preset"><option value="">Same as main</option><option value="Mine">Mine</option><option value="AW Next">AW Next</option></select>
    <script>
      const module = { exports: {} };
      ${gallerySource()}
      window.gallery = module.exports.createPresetGallery({ label: (key) => key, snapshot: () => Promise.resolve(null) });
      window.changes = [];
      const select = document.getElementById('preset');
      select.addEventListener('change', () => window.changes.push(select.value));
      window.gallery.attach(select, {
        groups: (names) => [{ title: 'mine', names: names.filter((n) => n === 'Mine') }, { title: 'bundled', names: names.filter((n) => n !== 'Mine') }],
      });
    </script>
  </body></html>`;
}

test('a preset menu opens the gallery and takes the picked preset', { concurrency: 1, timeout: 120000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser();
  if (!browser) {
    t.skip(skipReason(failures));
    return;
  }
  const harness = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gallery-')), 'harness.html');
  fs.writeFileSync(harness, buildHarness());

  try {
    const page = await browser.newPage();
    await page.goto('file://' + harness.replace(/\\/g, '/'));

    await page.click('#preset');
    const opened = await page.evaluate(() => ({
      open: window.gallery.isOpen(),
      groups: [...document.querySelectorAll('.pg-group-title')].map((h) => h.firstChild.textContent),
      tiles: [...document.querySelectorAll('.pg-tile')].map((tile) => tile.dataset.name),
      choices: [...document.querySelectorAll('.pg-choice')].map((c) => c.textContent),
      current: document.querySelector('.pg-choice.is-on') && document.querySelector('.pg-choice.is-on').textContent,
    }));
    assert.deepStrictEqual(opened, {
      open: true,
      groups: ['mine', 'bundled'],
      tiles: ['Mine', 'AW Next'],
      choices: ['Same as main'],
      current: 'Same as main',
    });

    await page.click('.pg-tile[data-name="AW Next"]');
    assert.strictEqual(await page.evaluate(() => window.gallery.isOpen()), false, 'picking closes the gallery');
    assert.strictEqual(await page.$eval('#preset', (s) => s.value), 'AW Next');
    assert.deepStrictEqual(await page.evaluate(() => window.changes), ['AW Next'], 'one change event, for the save');

    // The keyboard opens it too, and the empty choice goes back to "Same as main".
    await page.focus('#preset');
    await page.keyboard.press('Enter');
    assert.strictEqual(await page.evaluate(() => window.gallery.isOpen()), true, 'Enter opens the gallery');
    await page.click('.pg-choice');
    assert.strictEqual(await page.$eval('#preset', (s) => s.value), '');

    // A disabled menu (the game panel while it loads) opens nothing.
    await page.evaluate(() => {
      document.getElementById('preset').disabled = true;
    });
    await page.evaluate(() => document.getElementById('preset').dispatchEvent(new MouseEvent('mousedown', { button: 0 })));
    assert.strictEqual(await page.evaluate(() => window.gallery.isOpen()), false);
  } finally {
    await closeBrowser(browser, userDataDir);
  }
});

// The main process answers a bundled preset with its shipped stand-in, then draws the user's own.
function buildWarmHarness() {
  return `<!doctype html><html><head><meta charset="utf-8"></head><body>
    <script>
      const module = { exports: {} };
      ${gallerySource()}
      window.asks = [];
      let release;
      window.held = new Promise((resolve) => (release = resolve));
      window.release = release;
      const snapshot = (name, state, { ahead, standIn }) => {
        window.asks.push({ name, ahead, standIn });
        const shot = standIn && name === 'AW Next' ? { image: 'data:image/png;base64,c3RhbmQ=', standIn: true } : { image: 'data:image/png;base64,b3du' };
        return window.held.then(() => shot);
      };
      window.gallery = module.exports.createPresetGallery({ label: (key) => key, snapshot });
    </script>
  </body></html>`;
}

test('warm asks for every picture at once, and a stand-in gives way to the own picture', { concurrency: 1, timeout: 120000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser();
  if (!browser) {
    t.skip(skipReason(failures));
    return;
  }
  const harness = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gallery-')), 'harness.html');
  fs.writeFileSync(harness, buildWarmHarness());
  try {
    const page = await browser.newPage();
    await page.goto('file://' + harness.replace(/\\/g, '/'));
    await page.evaluate(() => {
      window.warmed = window.gallery.warm(['AW Next', 'Mine']);
    });
    // Both asked before either came back: the main process, not this page, limits the renders.
    assert.deepStrictEqual(await page.evaluate(() => window.asks), [
      { name: 'AW Next', ahead: true, standIn: true },
      { name: 'Mine', ahead: true, standIn: true },
    ]);
    await page.evaluate(() => (window.release(), window.warmed));

    await page.evaluate(() => window.gallery.show({ groups: [{ title: '', names: ['AW Next', 'Mine'] }], current: 'Mine', onPick: () => {} }));
    await page.waitForFunction(() => {
      const img = document.querySelector('.pg-tile[data-name="AW Next"] img');
      return img && img.src.endsWith('b3du');
    });
    const asks = await page.evaluate(() => window.asks.slice(2));
    // The stand-in was not kept from warm(): the open gallery asked again, then for the own picture.
    assert.deepStrictEqual(asks, [
      { name: 'AW Next', ahead: false, standIn: true },
      { name: 'AW Next', ahead: true, standIn: false },
    ]);
  } finally {
    await closeBrowser(browser, userDataDir);
  }
});

test('the gallery sorts presets into tabs and keeps the starred ones as favorites', { concurrency: 1, timeout: 120000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser();
  if (!browser) {
    t.skip(skipReason(failures));
    return;
  }
  const harness = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gallery-')), 'harness.html');
  fs.writeFileSync(harness, buildHarness());
  try {
    const page = await browser.newPage();
    await page.goto('file://' + harness.replace(/\\/g, '/'));
    await page.evaluate(() => localStorage.removeItem('aw.presetFavorites'));
    const shown = () =>
      page.evaluate(() => ({
        tiles: [...document.querySelectorAll('.pg-tile')].filter((tile) => !tile.closest('[hidden]')).map((tile) => tile.dataset.name),
        choices: [...document.querySelectorAll('.pg-choice')].filter((c) => !c.closest('[hidden]')).length,
        empty: [...document.querySelectorAll('.pg-empty')].filter((p) => !p.hidden).map((p) => p.textContent),
        count: document.querySelector('.pg-fav-count').textContent,
      }));

    await page.click('#preset');
    const tabs = await page.$$eval('.pg-tab', (buttons) => buttons.map((b) => b.dataset.tab));
    assert.deepStrictEqual(tabs, ['all', '0', '1', 'fav']);

    await page.click('.pg-tab[data-tab="1"]');
    assert.deepStrictEqual(await shown(), { tiles: ['AW Next'], choices: 0, empty: [], count: '0' });

    await page.click('.pg-tab[data-tab="fav"]');
    assert.deepStrictEqual(await shown(), { tiles: [], choices: 0, empty: ['noFavorites'], count: '0' });

    await page.click('.pg-tab[data-tab="all"]');
    await page.hover('.pg-tile[data-name="Mine"]');
    await page.click('.pg-fav[data-name="Mine"]');
    assert.strictEqual(await page.$eval('.pg-fav[data-name="Mine"]', (b) => b.getAttribute('aria-pressed')), 'true');
    assert.strictEqual(await page.evaluate(() => window.gallery.isOpen()), true, 'a star does not pick the preset');
    assert.deepStrictEqual(await page.evaluate(() => window.changes), []);

    await page.click('.pg-tab[data-tab="fav"]');
    assert.deepStrictEqual(await shown(), { tiles: ['Mine'], choices: 0, empty: [], count: '1' });

    // Another gallery of the same window (another menu) reads the same favorites.
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      const other = module.exports.createPresetGallery({ label: (key) => key, snapshot: () => Promise.resolve(null) });
      other.show({ groups: [{ title: 'all', names: ['Mine', 'AW Next'] }], current: 'Mine', onPick: () => {} });
      window.other = other;
    });
    assert.deepStrictEqual(await page.evaluate(() => window.other.favorites()), ['Mine']);
    await page.click('.pg-tab[data-tab="fav"]');
    assert.deepStrictEqual(await shown(), { tiles: ['Mine'], choices: 0, empty: [], count: '1' });
  } finally {
    await closeBrowser(browser, userDataDir);
  }
});
