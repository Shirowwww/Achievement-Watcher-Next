'use strict';

// The cover and icon pickers, with the real page script in Chromium: what is selected, what "Use" does, how they close.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sharedBrowser } = require('../helpers/chromium');

const inContext = sharedBrowser();
const appDir = path.join(__dirname, '..', '..', 'app');
const read = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');
const script = (text) => `<script>${text.replace(/<\/script/gi, '<\\/script')}</script>`;
const picture = (color) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="${color}"/></svg>`)}`;
const PICTURES = { current: picture('red'), first: picture('green'), second: picture('blue') };

const harness = `<!doctype html><html><head><meta charset="utf-8"></head><body>
  <button id="opener">open</button><div class="game-box"><div id="game-header-7" style="width:172px;height:258px"></div></div>
  ${script(read('ui/lib/jquery-3.7.1.min.js'))}
  <script>
    const PICTURES = ${JSON.stringify(PICTURES)};
    const applied = [];
    const answers = { online: true };
    const app = { config: { achievement: { thumbnailPortrait: true } } };
    const path = { isAbsolute: () => false };
    const pathToFileURL = (file) => ({ href: 'file://' + file });
    const debug = { log() {}, warn(line) { applied.push(['warned', line]); } };
    const t = (key, english, french, values = {}) => english.replace(/{(\\w+)}/g, (all, name) => values[name] ?? all);
    const cssUrl = (url) => 'url("' + url + '")';
    const cssUrlValue = () => '';
    const imageDisplayUrl = (url) => String(url || '').trim();
    const formatPercentValue = (value) => value + '%';
    const steamHeroBackground = async () => null;
    const resolveGameIcon = async () => null;
    const artSearchTitle = (game) => game.name;
    const steamAppidOf = () => '';
    const getUserDataPath = () => '';
    const coverOverrideFor = () => PICTURES.current;
    const coverFitFor = () => 'fill';
    const coverFit = { FITS: ['fill', 'contain', 'stretch'], set: (...choice) => applied.push(['fit', choice[2]]) };
    const coverStore = { persist: (appid, url) => (applied.push(['cover', url]), url) };
    const gameIconStore = { persist: (appid, url) => (applied.push(['icon', url]), url), remove() {} };
    const gameIconOverrideFor = () => PICTURES.current;
    const headerIconSourcesFor = () => [];
    const localGameIconUrls = () => [];
    const reloadCoverFits = () => {}, reloadCoverOverrides = () => {}, reloadGameIconOverrides = () => {};
    const applyCoverBackground = () => {}, applyCoverFit = () => {}, paintGameHeaderIcon = () => {};
    const ipcRenderer = {
      invoke: async (channel) => {
        if (channel === 'fetch-icon') return PICTURES.first;
        if (channel === 'resolve-square-logo') return '';
        if (!answers.online) return { networkError: true };
        return { steam: [PICTURES.first, PICTURES.second], grids: [] };
      },
    };
    // The dialog closes with an animation, so what counts is the one not on its way out.
    const dialog = () => document.querySelector('.aw-cover-picker-overlay:not(.is-closing)');
    const shown = () => ({
      sections: [...dialog().querySelectorAll('.aw-cover-group:not([hidden])')].map((group) => [group.querySelector('h3').textContent, group.querySelectorAll('.aw-cover-picker-tile').length]),
      labels: [...dialog().querySelectorAll('.aw-cover-picker-tile:not(.is-pending)')].map((tile) => tile.getAttribute('aria-label')),
      picked: [...dialog().querySelectorAll('[aria-pressed="true"]')].map((tile) => tile.getAttribute('aria-label')),
      stops: [...dialog().querySelectorAll('.aw-cover-picker-tile')].filter((tile) => tile.tabIndex === 0).length,
      canUse: !dialog().querySelector('.aw-prompt-button.primary').disabled,
      status: dialog().querySelector('.aw-cover-picker-status span')?.textContent ?? null,
      retry: Boolean(dialog().querySelector('.aw-cover-picker-retry:not([hidden])')),
      focused: document.activeElement.textContent,
    });
    const settle = async (done) => { for (let i = 0; i < 400 && !done(); i++) await new Promise((resolve) => setTimeout(resolve, 5)); };
    const tile = (label) => dialog().querySelector('[aria-label="' + label + '"]');
    const press = (target, key) => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    const game = { name: 'Some Game', img: {} };
    const open = async (picker) => {
      applied.length = 0;
      document.getElementById('opener').focus();
      if (picker === 'cover') openCoverPicker(game, '7', '7'); else openIconPicker(game, '7', '7', '');
      const focused = shown().focused;
      await settle(() => !answers.online ? shown().retry : shown().labels.length === 3);
      return { ...shown(), focused };
    };
  </script>
  ${script(read('ui/artworkPicker.js'))}
</body></html>`;

const inPage = (t, run) =>
  inContext(t, async (context) => {
    const page = await context.newPage();
    await page.setContent(harness);
    await run(page);
  });

for (const picker of ['cover', 'icon']) {
  test(`the ${picker} picker opens on the current picture, and "Use" waits for another one`, { timeout: 180000 }, (t) =>
    inPage(t, async (page) => {
      assert.deepEqual(await page.evaluate((name) => open(name), picker), {
        sections: [['In your library', 1], ['Steam', 2]],
        labels: ['Current', 'Steam 1', 'Steam 2'],
        picked: ['Current'],
        stops: 1,
        canUse: false,
        status: null,
        retry: false,
        focused: 'Cancel',
      });
      const picked = await page.evaluate(() => {
        tile('Steam 2').click();
        return shown();
      });
      assert.deepEqual([picked.picked, picked.canUse, picked.stops], [['Steam 2'], true, 1]);
      const after = await page.evaluate(async () => {
        dialog().querySelector('.aw-prompt-button.primary').click();
        await settle(() => applied.some(([what]) => what === 'cover' || what === 'icon'));
        return { applied: applied.filter(([what]) => what !== 'fit'), open: Boolean(dialog()), focused: document.activeElement.id };
      });
      assert.deepEqual(after, { applied: [[picker, PICTURES.second]], open: false, focused: 'opener' });
    }));

  test(`the ${picker} picker works from the keyboard, and Escape, Cancel and a click outside change nothing`, { timeout: 180000 }, (t) =>
    inPage(t, async (page) => {
      const closed = await page.evaluate(async (name) => {
        const ways = {
          escape: () => press(document, 'Escape'),
          cancel: () => [...dialog().querySelectorAll('button')].find((button) => button.textContent === 'Cancel').click(),
          outside: () => dialog().dispatchEvent(new MouseEvent('mousedown', { bubbles: true })),
        };
        const seen = {};
        for (const [way, close] of Object.entries(ways)) {
          await open(name);
          tile('Steam 1').click();
          close();
          seen[way] = { open: Boolean(dialog()), applied: applied.length };
        }
        return seen;
      }, picker);
      const nothing = { open: false, applied: 0 };
      assert.deepEqual(closed, { escape: nothing, cancel: nothing, outside: nothing });
      const used = await page.evaluate(async (name) => {
        await open(name);
        press(tile('Current'), 'End');
        const moved = document.activeElement.getAttribute('aria-label');
        press(document.activeElement, ' ');
        const picked = shown().picked;
        press(document.activeElement, 'Enter');
        const stored = () => applied.find(([what]) => what === name);
        await settle(stored);
        const byKey = stored();
        await open(name);
        tile('Steam 1').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        await settle(stored);
        return { moved, picked, byKey, byDoubleClick: stored() };
      }, picker);
      assert.deepEqual(used, { moved: 'Steam 2', picked: ['Steam 2'], byKey: [picker, PICTURES.second], byDoubleClick: [picker, PICTURES.first] });
    }));

  test(`the ${picker} picker says when nothing answered, and asks again`, { timeout: 180000 }, (t) =>
    inPage(t, async (page) => {
      await page.evaluate(() => (answers.online = false));
      if (picker === 'icon') await page.evaluate(() => (PICTURES.current = ''));
      const offline = await page.evaluate((name) => open(name), picker);
      assert.match(offline.status, /^Could not fetch alternative/);
      const online = await page.evaluate(async () => {
        answers.online = true;
        dialog().querySelector('.aw-cover-picker-retry').click();
        await settle(() => shown().labels.includes('Steam 2'));
        return shown();
      });
      assert.deepEqual([online.status, online.labels.slice(-2)], [null, ['Steam 1', 'Steam 2']]);
    }));
}

test('the fit alone is a change worth saving, for the cover already in place', { timeout: 180000 }, (t) =>
  inPage(t, async (page) => {
    await page.evaluate(() => open('cover'));
    const result = await page.evaluate(async () => {
      [...dialog().querySelectorAll('[role="radio"]')].find((button) => button.textContent === 'Whole').click();
      const { canUse, picked } = shown();
      dialog().querySelector('.aw-prompt-button.primary').click();
      await settle(() => applied.length);
      return { canUse, picked, applied };
    });
    assert.deepEqual(result, { canUse: true, picked: ['Current'], applied: [['fit', 'contain']] });
  }));
