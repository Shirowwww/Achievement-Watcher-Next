'use strict';

// What the overlay tells the app when it closes, what it does with it when it opens again, and the
// points and tags its rows show. Real overlay.html and overlay.js.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');
const { appDir, withoutScripts } = require('../helpers/staticApp');

const GAME = {
  appid: '400',
  name: 'Portal',
  tagsShown: 'all',
  levelTotal: { earned: 1245, total: 3480 },
  achievement: {
    list: Array.from({ length: 40 }, (_, i) => ({
      name: `A${i}`,
      displayName: `Achievement ${i}`,
      description: 'Text',
      Achieved: i % 2 === 0,
      levelPoints: i === 1 ? 127 : undefined,
      shownRole: i === 1 ? 'missable' : '',
    })),
  },
};

test('the overlay comes back to the filter and the place it was left at', async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-overlay-reopen-'));
  try {
    const html = withoutScripts(fs.readFileSync(path.join(appDir, 'view', 'overlay.html'), 'utf8')).replace(
      '<head>',
      `<head><base href="file:///${path.join(appDir, 'view').replace(/\\/g, '/')}/">`
    );
    const file = path.join(directory, 'overlay.html');
    fs.writeFileSync(file, html);
    const page = await browser.newPage();
    await page.setViewport({ width: 460, height: 600 });
    await page.goto('file:///' + file.replace(/\\/g, '/'));
    await page.evaluate(() => {
      window.__left = [];
      const known = { onOverlay: (callback) => (window.__showGame = callback), rememberView: (view) => window.__left.push(view) };
      window.api = new Proxy(known, { get: (target, key) => target[key] || (() => Promise.resolve(null)) });
      window.customApi = { closeOverlay() {} };
    });
    for (const script of ['util/intlFormat.js', 'util/rarityTiers.js', 'util/completionPercent.js', 'util/overlayUi.js', 'util/counterUnit.js', 'util/controllerLabels.js', 'view/overlay.js']) {
      await page.addScriptTag({ path: path.join(appDir, script) });
    }
    const seen = await page.evaluate((game) => {
      const state = () => ({
        filter: document.querySelector('.filter-pill.active').dataset.filter,
        rows: document.querySelectorAll('#overlayRows .overlay-row').length,
        scroll: document.getElementById('overlayBody').scrollTop,
      });
      const sorted = () => [...document.querySelectorAll('.sort-btn.active')].map((button) => [button.id, button.getAttribute('aria-sort')]);
      window.__showGame(game);
      const badges = [...document.querySelector('[data-name="A1"] .overlay-badges').children].map((badge) => badge.textContent);
      const points = document.querySelector('#overlay-stats-label .stats-points').textContent;
      document.querySelector('.filter-pill[data-filter="locked"]').click();
      const date = document.getElementById('overlay-th-date');
      date.click();
      date.click();
      document.getElementById('overlayBody').scrollTop = 300;
      const before = state();
      window.__showGame(null);
      const [view] = window.__left;
      window.__showGame({ ...game, view });
      const after = state();
      window.__showGame(null);
      window.__showGame({ ...game, view: null });
      const fresh = state();
      const freshSort = sorted();
      const search = document.getElementById('overlay-search');
      search.value = 'Achievement 1';
      search.dispatchEvent(new Event('input'));
      document.getElementById('overlayBody').scrollTop = 100;
      window.__showGame(null);
      const searched = window.__left[2].scroll;
      return { searched, freshSort, stored: { ...localStorage }, badges, points, before, after, fresh, left: window.__left.length, appid: view.appid };
    }, GAME);
    assert.deepEqual(seen.badges, ['127 pts', 'Missable']);
    assert.equal(seen.points, '1,245 / 3,480 points');
    assert.deepEqual(seen.before, { filter: 'locked', rows: 20, scroll: 300 });
    assert.deepEqual(seen.after, seen.before);
    assert.deepEqual(seen.fresh, { filter: 'all', rows: 40, scroll: 0 });
    assert.deepEqual(seen.freshSort, [['overlay-th-date', 'descending']], 'the sort picked holds for the next session');
    assert.deepEqual(JSON.parse(seen.stored['aw-overlay-sort-v1']), { status: null, achievement: null, rarity: null, time: -1 });
    assert.equal(seen.appid, '400');
    assert.equal(seen.left, 3);
    assert.equal(seen.searched, 0, 'the search is not kept, nor its place');
  } finally {
    await closeBrowser(browser, userDataDir);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
