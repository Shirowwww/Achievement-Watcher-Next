'use strict';

/*
  While the library loads, the panel shows its placeholders and no empty state, and the header
  counters show placeholder bars instead of 0. jQuery's show() writes an inline display, so only a
  real engine can say the stylesheet still wins over it. Runs in Chromium against app.css.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');

const appDir = path.join(__dirname, '..', '..', 'app');
const css = fs.readFileSync(path.join(appDir, 'resources', 'css', 'app.css'), 'utf8').replace(/<\/style/gi, '<\\/style');

const harness = `<!doctype html><html data-theme="oled"><head><meta charset="utf-8"><style>${css}</style></head><body>
<main id="main"><section id="home" class="library-pending">
  <div id="user-info"><div class="info"><div class="stats"><ul>
    <li><i class="fas fa-trophy"></i> <span class="data">0</span> <span></span></li>
  </ul></div></div></div>
  <div id="game-list"><ul></ul>
    <div class="isEmpty is-filtered" style="display: block"><p class="empty-filtered">No game matches these filters.</p></div>
  </div>
</section></main>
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

const emptyShown = (page) => page.evaluate(() => getComputedStyle(document.querySelector('#game-list .isEmpty')).display !== 'none');

test('no empty state while the library is pending, even after show(); it returns once delivered', async (t) => {
  const page = await open(t);
  if (!page) return;
  assert.equal(await emptyShown(page), false);
  await page.evaluate(() => document.getElementById('home').classList.remove('library-pending'));
  assert.equal(await emptyShown(page), true);
  await page.close();
});

test('a pending counter shows a placeholder bar, not a readable 0', async (t) => {
  const page = await open(t);
  if (!page) return;
  const pending = await page.evaluate(() => {
    const data = getComputedStyle(document.querySelector('#user-info .stats li > .data'));
    return { color: data.color, background: data.backgroundColor };
  });
  assert.equal(pending.color, 'rgba(0, 0, 0, 0)');
  assert.notEqual(pending.background, 'rgba(0, 0, 0, 0)');
  await page.evaluate(() => document.getElementById('home').classList.remove('library-pending'));
  const color = await page.evaluate(() => getComputedStyle(document.querySelector('#user-info .stats li > .data')).color);
  assert.notEqual(color, 'rgba(0, 0, 0, 0)');
  await page.close();
});
