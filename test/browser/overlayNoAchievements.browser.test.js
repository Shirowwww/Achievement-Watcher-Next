'use strict';

// What the in-game overlay says when it has no list to show: still loading, or none for this game.
// Real overlay.js and overlay.html.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');
const { appDir, withoutScripts } = require('../helpers/staticApp');

const SCRIPTS = ['util/intlFormat.js', 'util/rarityTiers.js', 'util/completionPercent.js', 'util/overlayUi.js', 'util/counterUnit.js', 'util/controllerLabels.js', 'view/overlay.js'];
const achievement = (name) => ({ name, displayName: name, description: '', Achieved: false });

async function openOverlayPage(browser, directory) {
  const base = `<head><base href="file:///${path.join(appDir, 'view').replace(/\\/g, '/')}/">`;
  const file = path.join(directory, 'overlay.html');
  fs.writeFileSync(file, withoutScripts(fs.readFileSync(path.join(appDir, 'view', 'overlay.html'), 'utf8')).replace('<head>', base));
  const page = await browser.newPage();
  await page.goto('file:///' + file.replace(/\\/g, '/'));
  await page.evaluate(() => {
    const known = {
      onOverlay: (callback) => (window.__show = callback),
      onOverlayNotice: (callback) => (window.__notice = callback),
    };
    window.api = new Proxy(known, { get: (target, key) => target[key] || (() => Promise.resolve(null)) });
    window.customApi = { closeOverlay() {} };
  });
  for (const script of SCRIPTS) await page.addScriptTag({ path: path.join(appDir, script) });
  return page;
}

const shown = (page) =>
  page.evaluate(() => ({
    visible: document.getElementById('overlay-empty').classList.contains('visible'),
    game: document.getElementById('overlay-empty-game').textContent,
    text: document.getElementById('overlay-empty-text').textContent,
    rows: document.querySelectorAll('#overlayRows .overlay-row').length,
    search: document.getElementById('overlay-search').value,
  }));

test('the overlay says it is loading, then that the game has no achievements', async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-overlay-none-'));
  try {
    const page = await openOverlayPage(browser, directory);
    const send = (kind, name) =>
      page.evaluate((data) => {
        window.__show(null);
        window.__notice(data);
      }, { kind, name });
    const show = (list) => page.evaluate((game) => window.__show(game), { appid: '7', name: 'Quiet Game', achievement: { list } });

    await send('loading', 'Quiet Game');
    assert.deepEqual(await shown(page), { visible: true, game: 'Quiet Game', text: 'Loading achievements…', rows: 0, search: '' });
    await send('noAchievements', '');
    assert.deepEqual(await shown(page), { visible: true, game: '', text: 'No achievements for this game', rows: 0, search: '' });
    await show([]);
    assert.deepEqual(await shown(page), { visible: true, game: 'Quiet Game', text: 'No achievements for this game', rows: 0, search: '' });

    await show([achievement('Alpha'), achievement('Bravo')]);
    assert.equal((await shown(page)).rows, 2);
    await page.type('#overlay-search', 'alp');
    await show([achievement('Alpha'), achievement('Alpine'), achievement('Bravo')]);
    const refreshed = await shown(page);
    assert.deepEqual([refreshed.rows, refreshed.search], [2, 'alp'], 'data read behind the overlay keeps the search');
    await page.evaluate(() => (document.getElementById('overlay-search').value = ''));
    await page.type('#overlay-search', 'zzz');
    assert.equal((await shown(page)).text, 'No achievements match your search.', 'an empty search is not an empty game');
  } finally {
    await closeBrowser(browser, userDataDir);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
