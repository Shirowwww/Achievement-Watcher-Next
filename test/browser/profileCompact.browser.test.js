'use strict';

/*
  Issue #123: used as a launcher with a one-row collection, the profile band took about a third of a
  600px window. The compact profile folds it into one row; this lays out the real header markup from
  app.html with the shipped app.css and measures it.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');

const appDir = path.join(__dirname, '..', '..', 'app');
const css = fs.readFileSync(path.join(appDir, 'resources', 'css', 'app.css'), 'utf8').replace(/<\/style/gi, '<\\/style');
const html = fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8');
const header = html.slice(html.indexOf('<div id="home-header">'), html.indexOf('<div id="game-list">'));

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>
  <main id="main"><section id="home">${header}</section></main>
</body></html>`;

// The toolbar in the order the compact row shows it, left to right.
const TOOLBAR = ['#search-bar .wrapper', '#add-game-manually', '#sort-box .collection-filter', '#sort-box .installed-filter', '#search-bar .library-layout-control', '#sort-menu-button'];

let shared = null;
before(async () => {
  const { browser, userDataDir, failures } = await launchBrowser();
  shared = { browser, userDataDir, failures };
});
after(async () => {
  if (shared && shared.browser) await closeBrowser(shared.browser, shared.userDataDir);
  shared = null;
});

async function measure(width, compact) {
  const page = await shared.browser.newPage();
  await page.setViewport({ width, height: 600 });
  await page.setContent(PAGE, { waitUntil: 'load' });
  const result = await page.evaluate((isCompact, toolbar) => {
    document.querySelector('#home').classList.toggle('profile-compact', isCompact);
    document.querySelector('#user-info .name').textContent = 'Shirow';
    // The French labels, among the longer ones, as the locale loader fills them.
    const pills = [['449', 'Succès'], ['67', 'Jeux'], ['21', 'Moyenne des succès']];
    document.querySelectorAll('#user-info .stats li').forEach((li, index) => {
      li.querySelector('.data').textContent = pills[index][0];
      li.querySelector('.data + span').textContent = pills[index][1];
    });
    const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
    const middle = (selector) => Math.round(rect(selector).top + rect(selector).height / 2);
    const name = document.querySelector('#user-info .name');
    return {
      header: rect('#home-header').height,
      // The controls themselves: in compact their two groups are display: contents and have no box.
      tops: ['#search-bar .wrapper', '#user-info', '#sort-box .sort-menu-button'].map((selector) => rect(selector).top),
      middles: ['#user-info > user-avatar', ...toolbar].map(middle),
      toolbarOrder: toolbar.map((selector) => Math.round(rect(selector).left)),
      profileRight: rect('#profile-compact-toggle').right,
      toolbarLeft: Math.min(...toolbar.map((selector) => rect(selector).left)),
      toolbarRight: Math.max(...toolbar.map((selector) => rect(selector).right)),
      headerRight: rect('#home-header').right,
      chipWords: [...document.querySelectorAll('#user-info .stats li > span:not(.data)')].map((span) => span.getBoundingClientRect().width),
      nameClipped: name.scrollWidth > name.clientWidth + 1,
      statsButton: rect('#profile-stats-open').width,
      toggle: rect('#profile-compact-toggle').width,
      rowMiddles: ['#user-info .stats li', '#profile-compact-toggle', '#profile-stats-open'].map(middle),
      buttonBeforeToggle: rect('#profile-stats-open').right <= rect('#profile-compact-toggle').left,
    };
  }, compact, TOOLBAR);
  await page.close();
  return result;
}

test('the compact profile is one slim row on a wide window', async (t) => {
  if (!shared || !shared.browser) return t.skip(skipReason(shared ? shared.failures : []));
  const full = await measure(1440, false);
  const compact = await measure(1440, true);
  assert.ok(full.header > 120, `the full band is the tall one (${full.header})`);
  assert.ok(compact.header <= 60, `the compact band is one slim row (${compact.header})`);
  assert.ok(Math.max(...compact.tops) - Math.min(...compact.tops) < 24, `controls and profile share the row (${compact.tops.join(', ')})`);
  assert.equal(compact.nameClipped, false, 'the user name is not cut');
  assert.equal(compact.statsButton, 28, 'the stats button keeps its size');
  assert.equal(compact.toggle, 28, 'so does the fold control');
});

test('a narrow window keeps the compact band on one row, well under half the full one', async (t) => {
  if (!shared || !shared.browser) return t.skip(skipReason(shared ? shared.failures : []));
  const full = await measure(904, false);
  const compact = await measure(904, true);
  assert.ok(compact.header <= full.header * 0.5, `compact ${compact.header} against full ${full.header}`);
  assert.equal(compact.nameClipped, false, 'the user name is not cut');
});

// Compact layout: profile left, the whole toolbar right on the same row, down to the 760px minimum.
test('compact puts the toolbar on the profile row, right-aligned and in order', async (t) => {
  if (!shared || !shared.browser) return t.skip(skipReason(shared ? shared.failures : []));
  for (const width of [760, 1200, 1440]) {
    const compact = await measure(width, true);
    const spread = Math.max(...compact.middles) - Math.min(...compact.middles);
    assert.ok(spread <= 2, `${width}px: avatar and every control share one row (${compact.middles.join(', ')})`);
    const sorted = [...compact.toolbarOrder].sort((a, b) => a - b);
    assert.deepEqual(compact.toolbarOrder, sorted, `${width}px: search, add, collections, installed, view, sort`);
    assert.ok(compact.profileRight < compact.toolbarLeft, `${width}px: the profile ends before the toolbar starts`);
    assert.ok(compact.headerRight - compact.toolbarRight < 0.05 * width, `${width}px: the toolbar closes the row on the right`);
    assert.ok(compact.chipWords.every((w) => w <= 1), `${width}px: the pills show no words (${compact.chipWords.join(', ')})`);
  }
});

test('the full band keeps its worded pills and its own toolbar row', async (t) => {
  if (!shared || !shared.browser) return t.skip(skipReason(shared ? shared.failures : []));
  for (const width of [760, 1200]) {
    const full = await measure(width, false);
    assert.ok(full.chipWords.every((w) => w > 20), `${width}px: every pill keeps its word (${full.chipWords.join(', ')})`);
    assert.ok(Math.min(...full.middles.slice(1)) > full.middles[0], `${width}px: the toolbar sits under the profile`);
  }
});

test('the fold control stays on the stats row, right of the stats button, while the band has room', async (t) => {
  if (!shared || !shared.browser) return t.skip(skipReason(shared ? shared.failures : []));
  for (const width of [800, 1440]) {
    const full = await measure(width, false);
    const spread = Math.max(...full.rowMiddles) - Math.min(...full.rowMiddles);
    assert.ok(spread <= 2, `${width}px: pills, fold control and stats button share a row (${full.rowMiddles.join(', ')})`);
    assert.equal(full.buttonBeforeToggle, true, `${width}px: the stats button comes first`);
  }
});
