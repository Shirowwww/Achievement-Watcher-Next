'use strict';

// The update window in a real browser (skipped with none), its bridge to the main process replaced.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const { sharedBrowser } = require('../helpers/chromium');

const inContext = sharedBrowser();
const viewDir = path.join(__dirname, '..', '..', 'app', 'view');
const read = (file) => fs.readFileSync(path.join(viewDir, file), 'utf8');

function page() {
  const html = read('update.html').replace(/<script src[^>]*><\/script>/, '').replace(/<meta http-equiv[^>]*>/, '');
  const bridge = 'window.acts = []; window.awUpdate = { act: (id) => acts.push(id), onView: (draw) => (window.draw = draw), ready() {} };';
  return html.replace('</body>', () => `<script>${bridge}</script><script>${read('update.js')}</script></body>`);
}

const downloading = (percent) => ({
  phase: 'downloading',
  title: 'Downloading',
  close: 'Close',
  progress: { percent, percentText: `${percent}%`, detail: '' },
  actions: [
    { id: 'cancel', label: 'Cancel', kind: 'link' },
    { id: 'background', label: 'Background', kind: 'ghost' },
  ],
});

test('a button keeps the focus and takes its click while the download advances', (t) =>
  inContext(t, async (context) => {
    const tab = await context.newPage();
    await tab.setContent(page());
    await tab.evaluate((view) => draw(view), downloading(10));
    await tab.focus('#actions button');
    await tab.evaluate((view) => draw(view), downloading(11));
    assert.equal(await tab.evaluate(() => document.activeElement.textContent), 'Cancel');

    const box = await (await tab.$('#actions button')).boundingBox();
    await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await tab.mouse.down();
    await tab.evaluate((view) => draw(view), downloading(12));
    await tab.mouse.up();
    assert.deepEqual(await tab.evaluate(() => acts), ['cancel']);
  }));

test('the buttons follow the step, and Enter answers with its main one', (t) =>
  inContext(t, async (context) => {
    const tab = await context.newPage();
    await tab.setContent(page());
    await tab.evaluate((view) => draw(view), downloading(99));
    const ready = { ...downloading(100), phase: 'ready', actions: [{ id: 'install', label: 'Restart', kind: 'primary' }] };
    await tab.evaluate((view) => draw(view), ready);
    await tab.evaluate((view) => draw(view), ready);
    assert.deepEqual(await tab.$$eval('#actions button', (buttons) => buttons.map((button) => button.textContent)), ['Restart']);
    await tab.keyboard.press('Enter');
    assert.deepEqual(await tab.evaluate(() => acts), ['install']);
  }));
