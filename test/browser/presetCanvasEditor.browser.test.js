'use strict';

// The preset editor's canvas in a real browser (skipped with none): the real editor over the real
// markup and card, the rest of the designer standing still behind it.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const { sharedBrowser } = require('../helpers/chromium');

const inContext = sharedBrowser();
const appDir = path.join(__dirname, '..', '..', 'app');
const customPreset = require(path.join(appDir, 'util', 'customPreset.js'));
const read = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');

const ADDRESS = 'http://editor.test/';
const MODULES = ['util/presetSchema.js', 'util/intlFormat.js', 'ui/domEl.js', 'ui/presetEditorHelp.js', 'ui/presetTimeline.js', 'ui/presetCanvasTiers.js', 'ui/presetCanvasEditor.js'];

function designerMarkup() {
  const html = read('view/app.html');
  const start = html.indexOf('<section class="content" data-view="presets">');
  return html.slice(start, html.indexOf('\n            </section>', start)).replace(/style="display: none"/g, '');
}

function page() {
  const { CANVAS_EDIT_ROOM, CANVAS_PART_SELECTORS, CANVAS_STYLE_SELECTORS } = customPreset;
  const modules = MODULES.map((file) => `defs[${JSON.stringify(path.basename(file))}] = function (module, exports, require) {${read(file)}\n};`).join('\n');
  return `<!doctype html><html><head><meta charset="utf-8"><style>${read('resources/css/app.css')}</style>
<style>
  #settings { display: block !important; position: fixed; inset: 0; overflow: auto; }
  #settings .content { display: block !important; }
  #pd-stage { width: 700px; height: 350px; }
  #pd-frame { width: 500px; height: 200px; border: 0; }
</style></head><body><section id="settings"><div class="content-host">${designerMarkup()}</div></section>
<script>
  const defs = {};
  const loaded = { 'customPreset.js': { ...${JSON.stringify({ CANVAS_EDIT_ROOM, CANVAS_PART_SELECTORS, CANVAS_STYLE_SELECTORS })}, canvasIconMask: () => '' } };
  function load(name) {
    const key = name.split('/').pop();
    if (!loaded[key]) {
      const module = { exports: {} };
      defs[key](module, module.exports, load);
      loaded[key] = module.exports;
    }
    return loaded[key];
  }
  ${modules}
  localStorage.setItem('aw-pd-tour-seen', '1');
  window.boot = (card, layer) => new Promise((resolve) => {
    const frame = Object.assign(document.createElement('iframe'), { id: 'pd-frame', srcdoc: card });
    frame.onload = () => {
      window.editor = load('presetCanvasEditor.js').createCanvasEditor({
        root: document.getElementById('options-notify-designer'), stage: document.getElementById('pd-stage'), input: document.getElementById('pd-canvas'),
        frame: () => frame, enabled: () => window.editor.isFull(), active: () => true, isLayer: () => layer, apply() {}, status() {}, resizeCard() {},
        assetUrl: () => '', markPseudo: () => '', importImage: async () => null, importFont: async () => null,
      });
      resolve();
    };
    document.getElementById('pd-frame-wrap').replaceChildren(frame);
  });
  window.show = (layout) => { document.getElementById('pd-canvas').value = JSON.stringify(layout); window.editor.refresh(); };
  window.layout = () => JSON.parse(document.getElementById('pd-canvas').value || '{}');
</script></body></html>`;
}

const shape = (x, y) => ({ kind: 'shape', shape: 'rect', x, y, w: 60, h: 30 });
const words = (text, x, y) => ({ kind: 'text', text, x, y, w: 100, size: 16 });

// The editor open on `items`, with what a test does by hand.
async function openEditor(context, items, { layer = false } = {}) {
  const tab = await context.newPage();
  await tab.setViewport({ width: 1400, height: 900 });
  await tab.setRequestInterception(true);
  tab.on('request', (request) => (request.url() === ADDRESS ? request.respond({ contentType: 'text/html; charset=utf-8', body: page() }) : request.abort()));
  await tab.goto(ADDRESS);
  await tab.evaluate((card, isLayer) => window.boot(card, isLayer), customPreset.buildPresetPreviewHtml({}, { editing: true, entrances: false, assetUrl: () => '' }), layer);
  const show = (list) => tab.evaluate((shown) => window.show(shown), { move: {}, items: list });
  await show(items);
  await tab.evaluate(() => window.editor.setFull(true));
  await tab.waitForSelector('.pd-cv-overlay [data-id="i:0"]');
  const centre = (id) =>
    tab.evaluate((wanted) => {
      const box = document.querySelector(`.pd-cv-overlay [data-id="${wanted}"]`).getBoundingClientRect();
      return [box.x + box.width / 2, box.y + box.height / 2];
    }, id);
  return {
    tab,
    show,
    centre,
    click: async (id) => tab.mouse.click(...(await centre(id))),
    items: () => tab.evaluate(() => window.layout().items),
    selectAll: async () => {
      await tab.keyboard.down('Control');
      await tab.keyboard.press('a');
      await tab.keyboard.up('Control');
    },
  };
}

test('Delete after the editor is closed leaves the preset shown next alone', (t) =>
  inContext(t, async (context) => {
    const { tab, show, items, selectAll } = await openEditor(context, [shape(20, 20), shape(200, 60)]);
    await selectAll();
    await tab.click('#pd-cv-close');
    await show([shape(5, 5), words('Another preset', 100, 40)]);
    await tab.keyboard.press('Delete');
    assert.equal((await items()).length, 2);
    assert.deepEqual(await tab.evaluate(() => window.layout().hidden || []), []);
  }));

test('a click on another element takes the panel to it, even from a field', (t) =>
  inContext(t, async (context) => {
    const { tab, click, items } = await openEditor(context, [words('First', 20, 20), words('Second', 200, 60)]);
    await click('i:0');
    await tab.click('#pd-cv-props [data-prop="text"]');
    await click('i:1');
    assert.equal(await tab.$eval('#pd-cv-props [data-prop="text"]', (field) => field.value), 'Second');
    await tab.keyboard.press('Delete');
    assert.deepEqual((await items()).map((item) => item.text), ['First'], 'and the keys act on it');
  }));

test('Delete while an element is dragged does not send another one flying', (t) =>
  inContext(t, async (context) => {
    const { tab, centre, items } = await openEditor(context, [shape(20, 20), shape(200, 60)]);
    const [x, y] = await centre('i:0');
    await tab.mouse.move(x, y);
    await tab.mouse.down();
    await tab.mouse.move(x + 10, y + 10);
    await tab.keyboard.press('Delete');
    await tab.mouse.move(x + 40, y + 40);
    await tab.mouse.up();
    const { x: left, y: top } = (await items()).at(-1);
    assert.deepEqual([left, top], [200, 60]);
  }));

test('the card of a bundled preset, whose size is its own, offers no handle to stretch it', (t) =>
  inContext(t, async (context) => {
    for (const layer of [false, true]) {
      const { tab } = await openEditor(context, [shape(20, 20)], { layer });
      await tab.$eval('.pd-cv-layer-row [data-id="card"]', (row) => row.click());
      await tab.waitForSelector('.pd-cv-sel.is-card', { timeout: 5000 });
      assert.equal((await tab.$$('.pd-cv-sel.is-card .pd-cv-h')).length > 0, !layer);
      await tab.close();
    }
  }));

const TIER_ONLY = '.pd-cv-tier-choice button:last-child';
const onlyThisTier = (tab, host = '#pd-cv-props') => tab.$eval(`${host} ${TIER_ONLY}`, (button) => button.getAttribute('aria-pressed') === 'true');

test('editing one state alone holds from one element to the next, until All is picked', (t) =>
  inContext(t, async (context) => {
    const { tab, click, items } = await openEditor(context, [words('First', 20, 20), words('Second', 200, 60)]);
    await click('i:0');
    await tab.click(`#pd-cv-props ${TIER_ONLY}`);
    await click('i:1');
    assert.equal(await onlyThisTier(tab), true);
    await tab.keyboard.press('ArrowRight');
    const [, second] = await items();
    assert.equal(second.x, 200, 'the other states keep their place');
    assert.ok(second.tiers.normal.x > 200);
    await tab.click('#pd-cv-props .pd-cv-tier-choice button:first-child');
    await click('i:0');
    assert.equal(await onlyThisTier(tab), false);
  }));

test('with nothing picked, the layers say that they act on one state alone', (t) =>
  inContext(t, async (context) => {
    const { tab, click } = await openEditor(context, [shape(20, 20)]);
    const told = () => tab.$eval('#pd-cv-layer-tier', (host) => !host.hidden && host.childElementCount > 0);
    await click('i:0');
    await tab.click(`#pd-cv-props ${TIER_ONLY}`);
    assert.equal(await told(), false, 'the element panel says it already');
    await tab.keyboard.press('Escape');
    assert.equal(await told(), true);
    await tab.click('#pd-cv-layer-tier .pd-cv-tier-choice button:first-child');
    assert.equal(await told(), false);
  }));

test('editing one state alone goes on with the state shown next', (t) =>
  inContext(t, async (context) => {
    const { tab, click, items } = await openEditor(context, [shape(20, 20)]);
    await click('i:0');
    await tab.click(`#pd-cv-props ${TIER_ONLY}`);
    await tab.evaluate(() => {
      for (const button of document.querySelectorAll('#pd-state [data-state]')) button.classList.toggle('is-on', button.dataset.state === 'gold');
      document.querySelector('#pd-state').click();
    });
    assert.equal(await onlyThisTier(tab), true);
    await tab.keyboard.press('ArrowRight');
    const [item] = await items();
    assert.equal(item.x, 20, 'the other states keep their place');
    assert.deepEqual(Object.keys(item.tiers), ['gold']);
  }));

test('another preset or closing the editor goes back to editing every state', (t) =>
  inContext(t, async (context) => {
    const { tab, click } = await openEditor(context, [shape(20, 20)]);
    const leave = {
      preset: () => tab.evaluate(() => window.editor.editAll()),
      close: () => tab.evaluate(() => (window.editor.setFull(false), window.editor.setFull(true))),
    };
    for (const [name, go] of Object.entries(leave)) {
      await click('i:0');
      await tab.click(`#pd-cv-props ${TIER_ONLY}`);
      assert.equal(await onlyThisTier(tab), true, name);
      await go();
      await tab.keyboard.press('Escape');
      await tab.evaluate(() => window.editor.setFull(true));
      await tab.waitForSelector('.pd-cv-overlay [data-id="i:0"]');
      await click('i:0');
      assert.equal(await onlyThisTier(tab), false, name);
    }
  }));

test('a click on one element of a group picks it alone, so the arrows move nothing else', (t) =>
  inContext(t, async (context) => {
    const { tab, click, items, selectAll } = await openEditor(context, [words('First', 20, 20), shape(200, 60), shape(320, 60)]);
    await selectAll();
    await click('i:0');
    await tab.keyboard.press('ArrowUp');
    assert.deepEqual((await items()).map((item) => item.y), [19, 60, 60]);
  }));

test('a group is still dragged as one', (t) =>
  inContext(t, async (context) => {
    const { tab, centre, items, selectAll } = await openEditor(context, [shape(20, 20), shape(200, 60)]);
    await selectAll();
    const [x, y] = await centre('i:0');
    await tab.mouse.move(x, y);
    await tab.mouse.down();
    await tab.mouse.move(x + 20, y + 20, { steps: 4 });
    await tab.mouse.up();
    const [first, second] = await items();
    assert.ok(first.x > 20 && second.x > 200, 'both moved');
  }));

test('the arrows move the element clicked, whatever control was used before', (t) =>
  inContext(t, async (context) => {
    const { tab, click, items } = await openEditor(context, [shape(20, 20)]);
    for (const control of ['.pd-controls input[type="range"]', '.pd-controls select', '#pd-width']) {
      await tab.$eval(control, (node) => node.focus());
      const [{ y }] = await items();
      await click('i:0');
      await tab.keyboard.press('ArrowUp');
      assert.equal((await items())[0].y, y - 1, control);
    }
    await tab.$eval('#pd-cv-props input[type="checkbox"]', (node) => node.focus());
    const [{ y }] = await items();
    await tab.keyboard.press('ArrowUp');
    assert.equal((await items())[0].y, y - 1, 'a switch has no use for the arrows');
  }));

test('a light fitted on a smaller card keeps the size it shows once it is moved or turned', (t) =>
  inContext(t, async (context) => {
    const { tab, show, click, items } = await openEditor(context, [shape(20, 20)]);
    const inner = await tab.evaluate(() => {
      const card = document.getElementById('pd-frame').contentDocument.querySelector('.ach');
      return [card.clientWidth, card.clientHeight];
    });
    const light = { ...shape(-2, -2), fillMode: 'none', w: inner[0] + 4, h: inner[1] - 26, card: [inner[0], inner[1] - 30] };
    const full = { w: inner[0] + 4, h: inner[1] + 4 };
    const size = async () => (({ w, h }) => ({ w, h }))((await items())[0]);

    await show([light]);
    await click('i:0');
    await tab.keyboard.down('Shift');
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.up('Shift');
    assert.deepEqual(await size(), full, 'moved off the edge');

    await show([light]);
    await click('i:0');
    await tab.evaluate(() => {
      const row = [...document.querySelectorAll('#pd-cv-props input[type="number"]')].find((node) => node.min === '-180');
      row.value = '10';
      row.dispatchEvent(new Event('input', { bubbles: true }));
      row.dispatchEvent(new Event('change', { bubbles: true }));
    });
    assert.deepEqual(await size(), full, 'turned');
  }));
