'use strict';

// The in-game overlay's DLC groups fold with the main window's state, its achievements can be picked
// and changed from a menu with a date card, the held controller mode walks it, and the edge handles
// drive a resize. Real overlay.js and overlay.html, with a fake bridge.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');
const { appDir, withoutScripts } = require('../helpers/staticApp');

const GAME = {
  appid: '570940',
  name: 'Dark Souls',
  achievement: {
    list: [
      { name: 'ALPHA', displayName: 'Alpha', description: '', Achieved: false },
      { name: 'BRAVO', displayName: 'Bravo', description: '', Achieved: false },
      { name: 'DONE', displayName: 'Done', description: '', Achieved: true, UnlockTime: 1700000000 },
      { name: 'DLC_ONE', displayName: 'Artorias', description: '', Achieved: false, category: 'Artorias of the Abyss' },
    ],
  },
  pins: [],
};

const SCRIPTS = [
  'util/intlFormat.js',
  'util/rarityTiers.js',
  'util/overlayUi.js',
  'util/counterUnit.js',
  'util/controllerLabels.js',
  'util/controllerIcons.js',
  'util/achievementGroups.js',
  'util/foldState.js',
  'util/localDateTime.js',
  'view/overlayActions.js',
  'view/overlayNavigation.js',
  'view/overlayResize.js',
  'view/overlay.js',
];

async function openOverlay(browser, directory) {
  const html = withoutScripts(fs.readFileSync(path.join(appDir, 'view', 'overlay.html'), 'utf8')).replace(
    '<head>',
    `<head><base href="file:///${path.join(appDir, 'view').replace(/\\/g, '/')}/">`
  );
  const file = path.join(directory, 'overlay.html');
  fs.writeFileSync(file, html);
  const page = await browser.newPage();
  await page.setViewport({ width: 460, height: 800 });
  await page.goto('file:///' + file.replace(/\\/g, '/'));
  await page.evaluate(() => {
    window.__calls = [];
    const record = (name, value) => {
      window.__calls.push([name, value]);
    };
    const known = {
      onOverlay(callback) {
        window.__showGame = callback;
      },
      onControllerNavigation(callback) {
        window.__navigate = callback;
      },
      onControlMode(callback) {
        window.__controlMode = callback;
      },
      setManualUnlock(request) {
        record('manual', request);
        const states = window.__game.achievement.list.map((a) => {
          const hit = request.names.includes(a.name);
          const marked = hit && request.action === 'mark-unlocked';
          return { name: a.name, Achieved: marked || (a.Achieved && !(hit && request.action === 'clear-manual')), UnlockTime: marked ? request.at || 1 : a.UnlockTime || 0, manual: marked, manualForced: false };
        });
        return Promise.resolve({ changed: true, achievements: states });
      },
      relockAchievements(request) {
        record('relock', request);
        return Promise.resolve({ refusal: 'running' });
      },
      startOverlayResize(direction, scale) {
        record('resize-start', { direction, scale });
        return Promise.resolve({ token: 7, nativePointer: false });
      },
      moveOverlayResize(token) {
        record('resize-move', token);
      },
      endOverlayResize(token) {
        record('resize-end', token);
      },
    };
    window.api = new Proxy(known, { get: (target, key) => target[key] || (() => Promise.resolve(null)) });
    window.customApi = { closeOverlay() {} };
  });
  for (const script of SCRIPTS) await page.addScriptTag({ path: path.join(appDir, script) });
  await page.evaluate((game) => {
    window.__game = game;
    window.__showGame(game);
  }, GAME);
  return page;
}

const rowNames = (page) => page.evaluate(() => [...document.querySelectorAll('#overlayRows > *')].map((el) => (el.matches('.overlay-group-head') ? `#${el.dataset.group || 'base'}` : el.dataset.name)));

test('overlay DLC groups fold in the storage the main window reads', async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-overlay-groups-'));
  try {
    const page = await openOverlay(browser, directory);
    const start = await rowNames(page);
    assert.equal(start[0], '#base', 'the base game heading comes first');
    assert.ok(start.includes('#Artorias of the Abyss') && start.includes('DLC_ONE'));

    await page.click('.overlay-group-head[data-group="Artorias of the Abyss"]');
    assert.equal((await rowNames(page)).includes('DLC_ONE'), false, 'a folded group hides its rows');
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('foldedAchievementSections')));
    assert.deepEqual(stored, ['570940|onelist|Artorias of the Abyss'], 'the key is the main window one-list key');
    const expanded = await page.evaluate(() => document.querySelector('.overlay-group-head[data-group="Artorias of the Abyss"]').getAttribute('aria-expanded'));
    assert.equal(expanded, 'false');
  } finally {
    await closeBrowser(browser, userDataDir);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('picked overlay achievements are marked unlocked at a chosen date, and a re-lock in game is refused', async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-overlay-actions-'));
  try {
    const page = await openOverlay(browser, directory);
    await page.click('.overlay-row[data-name="ALPHA"]');
    await page.keyboard.down('Control');
    await page.click('.overlay-row[data-name="BRAVO"]');
    await page.keyboard.up('Control');
    assert.equal(await page.$$eval('.overlay-row.is-selected', (rows) => rows.length), 2);

    await page.click('.overlay-row[data-name="BRAVO"]', { button: 'right' });
    const items = await page.$$eval('#overlayAchievementMenu button', (buttons) => buttons.map((b) => b.dataset.action));
    assert.deepEqual(items, ['mark-unlocked']);
    await page.click('#overlayAchievementMenu [data-action="mark-unlocked"]');
    await page.waitForSelector('#overlayAchievementDialog:not([hidden]) input[type="date"]');

    // A moment in the future keeps OK disabled and says why.
    const blocked = await page.evaluate(() => {
      const date = document.querySelector('#overlayAchievementDialog input[type="date"]');
      date.value = '2999-01-01';
      date.dispatchEvent(new Event('input', { bubbles: true }));
      return {
        disabled: document.querySelector('#overlayAchievementDialog [data-action="confirm"]').disabled,
        error: document.querySelector('.overlay-datetime-error').textContent,
      };
    });
    assert.equal(blocked.disabled, true);
    assert.ok(blocked.error.length > 0);

    await page.evaluate(() => {
      const date = document.querySelector('#overlayAchievementDialog input[type="date"]');
      const time = document.querySelector('#overlayAchievementDialog input[type="time"]');
      date.value = '2024-03-05';
      time.value = '10:20:30';
      date.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.click('#overlayAchievementDialog [data-action="confirm"]');
    await page.waitForFunction(() => document.querySelectorAll('.overlay-row.is-unlocked').length === 3);
    const manual = await page.evaluate(() => window.__calls.find(([name]) => name === 'manual')[1]);
    assert.deepEqual(manual.names, ['ALPHA', 'BRAVO']);
    assert.equal(manual.action, 'mark-unlocked');
    assert.equal(manual.at, Math.floor(new Date(2024, 2, 5, 10, 20, 30).getTime() / 1000));

    await page.click('.overlay-row[data-name="DONE"]', { button: 'right' });
    await page.click('#overlayAchievementMenu [data-action="relock"]');
    await page.waitForSelector('#overlayAchievementNotice:not([hidden])');
    const notice = await page.$eval('#overlayAchievementNotice', (el) => el.textContent);
    assert.match(notice, /Close the game first/);

    await page.keyboard.press('Escape');
    assert.equal(await page.$eval('#overlayAchievementNotice', (el) => el.hidden), true, 'Escape closes the notice first');
  } finally {
    await closeBrowser(browser, userDataDir);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('the held controller mode walks the overlay, picks with A and opens the menu with X', async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-overlay-nav-'));
  try {
    const page = await openOverlay(browser, directory);
    await page.evaluate(() => window.__controlMode({ active: true }));
    const hint = await page.evaluate(() => ({
      hidden: document.getElementById('overlay-nav-hint').hidden,
      icons: document.querySelectorAll('#overlay-nav-hint .controller-icon').length,
    }));
    assert.equal(hint.hidden, false);
    assert.equal(hint.icons, 6, 'every button in the hint is a picture');

    const focused = () => page.evaluate(() => {
      const el = document.querySelector('.overlay-nav-focus');
      return el ? el.dataset.name || el.dataset.group || el.className : null;
    });
    const first = await focused();
    assert.ok(first, 'a row is highlighted once the mode is held');
    await page.evaluate(() => window.__navigate({ action: 'navigate', direction: 'down' }));
    const second = await focused();
    assert.notEqual(second, first);

    await page.evaluate(() => {
      while (!document.querySelector('.overlay-nav-focus.overlay-row[data-name="DONE"]')) window.__navigate({ action: 'navigate', direction: 'down' });
      window.__navigate({ action: 'activate' });
      window.__navigate({ action: 'context' });
    });
    assert.deepEqual(await page.$$eval('.overlay-row.is-selected', (rows) => rows.map((r) => r.dataset.name)), ['DONE']);
    assert.equal(await page.$eval('#overlayAchievementMenu', (el) => el.hidden), false, 'X opens the menu');
    await page.evaluate(() => window.__navigate({ action: 'back' }));
    assert.equal(await page.$eval('#overlayAchievementMenu', (el) => el.hidden), true, 'B closes it');

    await page.evaluate(() => window.__controlMode({ active: false }));
    assert.equal(await page.evaluate(() => document.querySelectorAll('.overlay-nav-focus').length), 0);
  } finally {
    await closeBrowser(browser, userDataDir);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('the overlay edge handles start, move and end a resize at the overlay zoom', async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-overlay-resize-'));
  try {
    const page = await openOverlay(browser, directory);
    const handles = await page.$$eval('.overlay-resize', (els) => els.map((el) => el.className.replace('overlay-resize ', '')).sort());
    assert.deepEqual(handles, ['overlay-resize-e', 'overlay-resize-n', 'overlay-resize-ne', 'overlay-resize-nw', 'overlay-resize-s', 'overlay-resize-se', 'overlay-resize-sw', 'overlay-resize-w']);
    const box = await page.$eval('.overlay-resize-se', (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.move(box.x, box.y);
    await page.mouse.down();
    await page.mouse.move(box.x - 30, box.y - 30, { steps: 3 });
    await page.mouse.up();
    await page.waitForFunction(() => window.__calls.some(([name]) => name === 'resize-end'));
    const calls = await page.evaluate(() => window.__calls.filter(([name]) => name.startsWith('resize')));
    assert.equal(calls[0][0], 'resize-start');
    assert.equal(calls[0][1].direction, 'se');
    assert.equal(typeof calls[0][1].scale, 'number');
    assert.ok(calls.some(([name, token]) => name === 'resize-move' && token === 7));
    assert.deepEqual(calls.at(-1), ['resize-end', 7]);
  } finally {
    await closeBrowser(browser, userDataDir);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
