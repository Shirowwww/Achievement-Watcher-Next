'use strict';

// The settings panel of an imported SAN theme, in a real browser (skipped with none).

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const { sharedBrowser } = require('../helpers/chromium');

const inContext = sharedBrowser();
const appDir = path.join(__dirname, '..', '..', 'app');
const read = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');

function page() {
  return `<!doctype html><body><div id="root"></div><script>
  const load = (source, needs) => { const module = { exports: {} }; new Function('module', 'require', source)(module, (name) => needs[name]); return module.exports; };
  const domEl = load(${JSON.stringify(read('ui/domEl.js')).replace(/</g, '\\u003c')}, {});
  const { createSanLookPanel } = load(${JSON.stringify(read('ui/sanLookPanel.js')).replace(/</g, '\\u003c')}, {
    '../util/sanEngine/engine.js': { layoutOf: () => 'default' },
    '../util/sanTheme.js': { SAN_MOVABLE: ['title', 'decoration'], PART_SHIFT: { max: 600 }, partShift: Number },
    './domEl.js': domEl,
    '../locale/t.js': { interpolate: (text) => text },
  });
  const nothing = () => {};
  const view = () => ({ type: 'main', state: 'normal', stateLabel: 'Normal', shared: [], sources: [], from: '', perTier: false });
  window.saved = [];
  window.show = (fields, values) => {
    let look = { types: ['main'], edited: false, fields, values: { main: values } };
    const panel = (window.panel = createSanLookPanel({
      root: document.getElementById('root'), label: (key) => key, onPreview: nothing, onRestore: nothing, onDrawnBy: nothing, onTierPictures: nothing,
      // As the designer does once the main process has saved.
      onChange: async (type, changes) => {
        saved.push(changes);
        if (look.edited) return;
        look = { ...look, edited: true };
        panel.render(look, view());
      },
    }));
    panel.render(look, view());
    for (const group of document.querySelectorAll('.pd-group')) group.classList.add('is-open');
  };
  </script></body>`;
}

async function open(tab, fields, values) {
  await tab.setContent(page());
  await tab.evaluate((args) => show(...args), [fields, values]);
}

test('typing goes on after the first save of a theme, which then offers the way back', (t) =>
  inContext(t, async (context) => {
    const tab = await context.newPage();
    await open(tab, { usecustomtext: { kind: 'bool' }, customtexttitle: { kind: 'text', max: 200 } }, { usecustomtext: true, customtexttitle: '' });
    await tab.focus('#pd-sl-customtexttitle');
    await tab.keyboard.type('Hello ');
    await tab.waitForFunction(() => saved.length === 1);
    await tab.waitForSelector('.pd-san-restore');
    await tab.keyboard.type('world');
    await tab.waitForFunction(() => saved.length === 2);
    assert.deepEqual(await tab.evaluate(() => saved), [{ customtexttitle: 'Hello ' }, { customtexttitle: 'Hello world' }]);
  }));

test('every way a theme writes a colour is shown as that colour', (t) =>
  inContext(t, async (context) => {
    const tab = await context.newPage();
    const colours = { '#f80': '#ff8800', '#F80C': '#ff8800', 'rgb(255, 136, 0)': '#ff8800', 'rgba(255,136,0,.5)': '#ff8800', orange: '#ffa500', '#12345678': '#123456', '': '#000000' };
    const shown = {};
    for (const colour of Object.keys(colours)) {
      await open(tab, { bgstyle: { kind: 'enum', values: ['solid'] }, primarycolor: { kind: 'color' } }, { bgstyle: 'solid', primarycolor: colour });
      shown[colour] = await tab.$eval('#pd-sl-primarycolor', (input) => input.value);
    }
    assert.deepEqual(shown, colours);
  }));

test('the transparency of a colour is kept when only its tint is changed', (t) =>
  inContext(t, async (context) => {
    const tab = await context.newPage();
    await open(tab, { bgstyle: { kind: 'enum', values: ['solid'] }, primarycolor: { kind: 'color' } }, { bgstyle: 'solid', primarycolor: 'rgba(255, 136, 0, 0.5)' });
    await tab.$eval('#pd-sl-primarycolor', (input) => {
      input.value = '#00ff00';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await tab.waitForFunction(() => saved.length === 1);
    assert.deepEqual(await tab.evaluate(() => saved), [{ primarycolor: '#00ff0080' }]);
  }));

test('the small trophy picked on the card is resized beside its place, a line of text is not', (t) =>
  inContext(t, async (context) => {
    const tab = await context.newPage();
    await open(tab, { scale: { kind: 'num', min: 0, max: 1000 }, decorationscale: { kind: 'num', min: 0, max: 1000 } }, { scale: 100, decorationscale: 100 });
    assert.equal(await tab.$('#pd-sl-decorationscale'), null, 'offered only once it is picked');
    await tab.evaluate(() => panel.reveal('title'));
    assert.equal(await tab.$('#pd-sl-decorationscale'), null);
    await tab.evaluate(() => panel.reveal('decoration'));
    await tab.$eval('.pd-san-place #pd-sl-decorationscale', (input) => {
      input.value = '150';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await tab.waitForFunction(() => saved.length === 1);
    assert.deepEqual(await tab.evaluate(() => saved), [{ decorationscale: 150 }]);
    assert.equal(await tab.$eval('.pd-san-place [data-san-key] span', (name) => name.textContent.trim().startsWith('field.scale')), true);
  }));
