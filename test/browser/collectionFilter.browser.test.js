'use strict';

/*
  The collection filter hides tiles with a class, and that class has to compose with the search
  filter and the view modes under the shipped stylesheet. Only a real engine can say whether
  display:none wins over the view-list layout, so this runs in Chromium against app.css.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');

const appDir = path.join(__dirname, '..', '..', 'app');
const css = fs.readFileSync(path.join(appDir, 'resources', 'css', 'app.css'), 'utf8').replace(/<\/style/gi, '<\\/style');
const filterSource = fs.readFileSync(path.join(appDir, 'util', 'collectionFilter.js'), 'utf8');

const tiles = ['10', 'gog-10', '11', 'uplay-11']
  .map((id) => `<li><div class="game-box" data-appid="${id}"><div class="info"><div class="title">Game ${id}</div></div></div></li>`)
  .join('');
const harness = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>
<div id="game-list" class="view-list"><ul>${tiles}</ul></div>
<script>const module = { exports: {} }; ${filterSource.replace(/<\/script/gi, '<\\/script')}; window.collectionFilter = module.exports;</script>
</body></html>`;

let shared = null;

before(async () => {
  shared = await launchBrowser();
});

after(async () => {
  if (shared && shared.browser) await closeBrowser(shared.browser, shared.userDataDir);
  shared = null;
});

async function open(t, html = harness) {
  if (!shared || !shared.browser) {
    t.skip(skipReason(shared ? shared.failures : []));
    return null;
  }
  const page = await shared.browser.newPage();
  await page.setViewport({ width: 1200, height: 800 });
  await page.setContent(html, { waitUntil: 'load' });
  return page;
}

const visibleIds = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('#game-list li')].filter((li) => getComputedStyle(li).display !== 'none').map((li) => li.querySelector('.game-box').dataset.appid)
  );

test('a collection hides every other tile, in list view too, and "all" brings them back', async (t) => {
  const page = await open(t);
  if (!page) return;
  await page.evaluate(() => window.collectionFilter.applyToList(document.querySelector('#game-list ul'), new Set(['10', 'uplay-11'])));
  assert.deepEqual(await visibleIds(page), ['10', 'uplay-11']);
  await page.evaluate(() => window.collectionFilter.applyToList(document.querySelector('#game-list ul'), null));
  assert.equal((await visibleIds(page)).length, 4);
  await page.close();
});

test('the collection filter composes with the search filter', async (t) => {
  const page = await open(t);
  if (!page) return;
  await page.evaluate(() => {
    window.collectionFilter.applyToList(document.querySelector('#game-list ul'), new Set(['10', 'gog-10', '11']));
    document.querySelector('[data-appid="gog-10"]').closest('li').classList.add('search-hidden');
  });
  assert.deepEqual(await visibleIds(page), ['10', '11']);
  await page.evaluate(() => window.collectionFilter.applyToList(document.querySelector('#game-list ul'), null));
  assert.deepEqual(await visibleIds(page), ['10', '11', 'uplay-11']);
  await page.close();
});

// The toolbar menu and its dialogs: the real ui/collections.js over a store kept in memory.
const script = (file) => fs.readFileSync(path.join(appDir, file), 'utf8').replace(/<\/script/gi, '<\\/script');
const asModule = (file) =>
  `<script>{ const module = { exports: {} }; const require = window.require; ${script(file)}; window.modules['${path.basename(file)}'] = module.exports; }</script>`;
const menuHarness = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>
<div id="sort-box" style="pointer-events: auto"><div class="collection-filter" role="button" tabindex="0" aria-haspopup="menu" aria-expanded="false"></div></div>
<p id="elsewhere">Elsewhere</p>
<script>
  window.modules = { 't.js': { t: (key, text) => text }, url: { pathToFileURL: (file) => ({ href: 'file:///' + file }) }, electron: { ipcRenderer: { sendSync: () => '' } } };
  window.require = (request) => window.modules[request.split('/').pop()];
  window.process = { argv: [] };
  var gameList = [];
  var installedOnlyEnabled = () => false;
  var updateInstalledEmptyState = () => {};
</script>
${['util/achievementGroups.js', 'util/collections.js', 'util/collectionFilter.js', 'util/libraryFilter.js', 'util/interfaceMode.js'].map(asModule).join('\n')}
<script>
  {
    const rules = window.modules['collections.js'];
    window.saved = rules.emptyState();
    const keep = (state) => (window.saved = state);
    window.modules['collectionStore.js'] = { createCollectionStore: () => ({
      read: () => window.saved,
      create: (fields) => {
        const made = rules.createCollection(window.saved, { ...fields, id: crypto.randomUUID?.() || '00000000-0000-4000-8000-00000000000' + window.saved.collections.length });
        return { collection: made.collection, state: keep(made.state) };
      },
      remove: (id) => keep(rules.removeCollection(window.saved, id)),
      setImage: () => { throw new Error('image type not accepted'); },
      imagePath: () => '',
    }) };
    window.picked = ['C:/pictures/renamed.png'];
    window.modules.remote = { dialog: { showOpenDialogSync: () => window.picked, showMessageBoxSync: () => 0 } };
  }
</script>
<script>${script('ui/lib/jquery-3.7.1.min.js')}</script>
<script>${script('ui/collections.js')}</script>
</body></html>`;

test('the collections menu says it is open, and closes on Escape or on a click elsewhere', async (t) => {
  const page = await open(t, menuHarness);
  if (!page) return;
  const button = '#sort-box .collection-filter';
  const state = () =>
    page.evaluate((selector) => {
      const element = document.querySelector(selector);
      return { expanded: element.getAttribute('aria-expanded'), menu: !!document.querySelector('.collection-menu:not(.is-closing)'), focused: document.activeElement === element };
    }, button);

  await page.focus(button);
  await page.keyboard.press('Enter');
  assert.deepEqual(await state(), { expanded: 'true', menu: true, focused: false }, 'the keyboard moves into the menu');
  await page.keyboard.press('Escape');
  assert.deepEqual(await state(), { expanded: 'false', menu: false, focused: true });

  await page.click(button);
  assert.equal((await state()).menu, true);
  await page.click('#elsewhere');
  const closed = await state();
  assert.deepEqual([closed.expanded, closed.menu], ['false', false]);
  await page.close();
});

test('a new collection whose picture is refused is created once, on the next try', async (t) => {
  const page = await open(t, menuHarness);
  if (!page) return;
  const made = await page.evaluate(() => {
    window.modules.remote.getCurrentWindow = () => null;
    $('#sort-box .collection-filter').trigger('click');
    $('.collection-menu-row[role="menuitem"]').trigger('click');
    const box = document.querySelector('.aw-collection-editor');
    box.querySelector('.aw-prompt-input').value = 'Finished';
    box.querySelector('.aw-collection-drop').click();
    box.querySelector('.aw-prompt-button.primary').click();
    const refused = { saved: window.saved.collections.length, open: !box.closest('.is-closing') };
    box.querySelector('.aw-collection-drop-clear').click();
    box.querySelector('.aw-prompt-button.primary').click();
    return { refused, saved: window.saved.collections.map((collection) => collection.name) };
  });
  assert.deepEqual(made, { refused: { saved: 0, open: true }, saved: ['Finished'] });
  await page.close();
});

test('pressing Enter twice in the new collection dialog creates it once', async (t) => {
  const page = await open(t, menuHarness);
  if (!page) return;
  await page.evaluate(() => {
    window.modules.remote.getCurrentWindow = () => null;
    $('#sort-box .collection-filter').trigger('click');
    $('.collection-menu-row[role="menuitem"]').trigger('click');
    const input = document.querySelector('.aw-collection-editor .aw-prompt-input');
    input.value = 'Finished';
    // Both land while the dialog is still fading out.
    for (let press = 0; press < 2; press += 1) input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  });
  assert.deepEqual(await page.evaluate(() => window.saved.collections.map((collection) => collection.name)), ['Finished']);
  await page.close();
});
