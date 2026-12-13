'use strict';

// A .san carrying a SAN custom runtime (the Xbox Series X adapter, its stylesheet and laurels in
// customfiles/), imported, then drawn by the preset page the import wrote: the plate fits its text,
// keeps to its screen edge, and a rare unlock gets its laurel.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');

const appDir = path.join(__dirname, '..', '..', 'app');
const AdmZip = require(path.join(appDir, 'node_modules', 'adm-zip'));
const sanImport = require(path.join(appDir, 'util', 'sanImport.js'));
const COMPAT = path.join(appDir, 'util', 'sanEngine', 'compat', 'xbox-series-x');

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function bridge() {
  window.__aw = { ready: 0, show: null };
  window.api = {
    onNotification: (callback) => {
      window.__aw.show = callback;
    },
    notificationRenderReady: () => {
      window.__aw.ready += 1;
    },
    closeNotificationWindow: () => {},
  };
}

function importRuntimeTheme(root) {
  const zip = new AdmZip();
  const theme = { label: 'Plate', usecustomfiles: true, customisation: { preset: 'xboxone', bgstyle: 'solid', displaytime: 8, primarycolor: '#1d1d1d', secondarycolor: '#107c10' } };
  zip.addFile('usertheme.json', Buffer.from(JSON.stringify(theme)));
  const manifest = {
    version: 1,
    preset: 'xboxone',
    adapter: 'xbox-series-x-v1',
    styles: 'customfiles/styles.css',
    assets: { rareLaurel: 'customfiles/rare.gif' },
    dimensions: { width: 420, height: 50, offset: 20 },
    paintPadding: 80,
  };
  zip.addFile('san-runtime.json', Buffer.from(JSON.stringify(manifest)));
  zip.addFile('customfiles/styles.css', fs.readFileSync(path.join(COMPAT, 'styles.css')));
  zip.addFile('customfiles/rare.gif', fs.readFileSync(path.join(COMPAT, 'xbox_laurel_rare.gif')));
  const file = path.join(root, 'plate.san');
  zip.writeZip(file);
  const out = sanImport.installSanTheme({ file, presetsDir: path.join(root, 'presets'), soundsDir: path.join(root, 'sounds'), sanImagesDir: '' });
  assert.equal(out.ok, true, out.error);
  return path.join(root, 'presets', out.name);
}

test('an imported custom runtime draws its fitted plate and its laurel', { timeout: 60000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-san-runtime-page-'));
  t.after(async () => {
    await closeBrowser(browser, userDataDir);
    fs.rmSync(root, { recursive: true, force: true });
  });
  const dir = importRuntimeTheme(root);

  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error.message || error)));
  await page.setViewport({ width: 580, height: 210 });
  await page.evaluateOnNewDocument(bridge);
  await page.goto(pathToFileURL(path.join(dir, 'index.html')).href, { waitUntil: 'load' });
  await page.evaluate(
    (icon) =>
      window.__aw.show({ displayName: 'Ace', description: 'Win', iconPath: icon, unlockRate: 3, rarityTier: 'gold', rarityMode: 'rare', position: 'bottom-right', fallback: {} }),
    PNG
  );
  await page.waitForFunction(() => window.__aw.ready > 0, { timeout: 10000 });
  await page.waitForFunction(() => document.querySelector('#laurel.show'), { timeout: 8000 });

  const drawn = await page.evaluate(() => ({
    runtime: document.body.getAttribute('data-san-custom-runtime'),
    preparing: document.body.hasAttribute('data-san-preparing'),
    width: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--notifywidth')),
    right: document.body.getBoundingClientRect().right,
    laurel: new URL(document.getElementById('laurel').src).pathname.split('/').pop(),
    tint: Boolean(document.getElementById('san-xbox-tint')),
  }));
  assert.deepEqual(errors, []);
  assert.equal(drawn.runtime, 'xbox-series-x-v1');
  assert.equal(drawn.preparing, false, 'the card plays once its fonts are in');
  assert.ok(drawn.width >= 50 && drawn.width <= 380, `plate width ${drawn.width}`);
  assert.equal(Math.round(drawn.right), 580 - 80, 'a bottom-right card keeps to the right edge, inside its paint room');
  assert.equal(drawn.laurel, 'san-runtime-rareLaurel.gif');
  assert.ok(drawn.tint, 'the laurel tint filter is in the page');
});
