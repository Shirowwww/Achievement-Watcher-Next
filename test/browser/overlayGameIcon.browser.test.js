'use strict';

// The picture of an achievement its game gives none: the game's icon, as on the game page, else the trophy.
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
      fetchIcon: async (icon) => (icon && window.__pictures[icon]) || null,
    };
    window.api = new Proxy(known, { get: (target, key) => target[key] || (() => Promise.resolve(null)) });
    window.customApi = { closeOverlay() {} };
  });
  for (const script of SCRIPTS) await page.addScriptTag({ path: path.join(appDir, script) });
  return page;
}

test('a row without a picture of its own shows the icon of the game', async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-overlay-icon-'));
  try {
    const page = await openOverlayPage(browser, directory);
    const icons = (img, extra = {}) =>
      page.evaluate(
        async (game) => {
          window.__pictures = { game: '../resources/img/avatar.png', own: '../resources/img/loading.gif' };
          window.__show(game);
          await new Promise((resolve) => setTimeout(resolve, 200));
          return [...document.querySelectorAll('#overlayRows .overlay-row img')].map((node) => node.src.split('/').pop());
        },
        { appid: '7', name: 'Quiet Game', img, achievement: { list: [{ ...achievement('A'), ...extra }] } }
      );

    assert.deepEqual(await icons({ icon: 'game' }), ['avatar.png']);
    assert.deepEqual(await icons({ icon: 'game' }, { Achieved: true, icon: 'own', icongray: 'own' }), ['loading.gif']);
    assert.deepEqual(await icons({}), ['achievement.svg']);
    assert.deepEqual(await icons({ icon: 'gone' }), ['achievement.svg'], 'a game icon that cannot be read leaves the trophy');
  } finally {
    await closeBrowser(browser, userDataDir);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
