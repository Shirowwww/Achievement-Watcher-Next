'use strict';

/*
  Settings > Appearance > Square corners: the shipped app.css, with and without the attribute the
  setting puts on <html>. Rounded rectangles go square; circles and capsules keep their shape.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');
const cornerStyle = require('../../app/util/cornerStyle.js');

const appDir = path.join(__dirname, '..', '..', 'app');
const css = ['app.css', 'colorPicker.css', 'captureViewer.css']
  .map((file) => fs.readFileSync(path.join(appDir, 'resources', 'css', file), 'utf8'))
  .join('\n')
  .replace(/<\/style/gi, '<\\/style');

const BODY = `
  <main id="main"><section id="home">
    <div id="user-info"><div class="avatar"></div></div>
    <div id="game-list"><ul><li><div class="game-box"><div class="header"></div>
      <div class="info"><div class="progressBar"><span class="meter"></span></div></div>
      <div class="play-button"></div></div></li></ul></div>
  </section></main>
  <div id="settings"><div class="box"></div></div>
  <div class="aw-color-popover"></div>
  <div class="capture-viewer"><div class="capture-viewer-card"></div></div>`;

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${BODY}</body></html>`;

let shared = null;
before(async () => {
  shared = await launchBrowser();
});
after(async () => {
  if (shared && shared.browser) await closeBrowser(shared.browser, shared.userDataDir);
  shared = null;
});

async function corners(square) {
  const page = await shared.browser.newPage();
  await page.setContent(PAGE, { waitUntil: 'load' });
  const result = await page.evaluate(
    (attribute, on) => {
      document.documentElement.toggleAttribute(attribute, on);
      const root = getComputedStyle(document.documentElement);
      const radius = (selector) => getComputedStyle(document.querySelector(selector)).borderTopLeftRadius;
      return {
        vars: ['--radius-xs', '--radius-sm', '--radius-md', '--radius-lg', '--dialog-radius'].map((name) => root.getPropertyValue(name).trim()),
        dialog: radius('#settings .box'),
        tileArt: radius('#game-list .game-box .header'),
        colorPopover: radius('.aw-color-popover'),
        captureCard: radius('.capture-viewer-card'),
        avatar: radius('#user-info .avatar'),
        playButton: radius('.play-button'),
        progressBar: radius('#game-list .game-box .info .progressBar > .meter'),
      };
    },
    cornerStyle.ATTRIBUTE,
    square
  );
  await page.close();
  return result;
}

test('square corners zero the radius scale and the dialogs follow it', async (t) => {
  if (!shared || !shared.browser) return t.skip(skipReason(shared ? shared.failures : []));
  const square = await corners(true);
  assert.deepEqual(square.vars.slice(0, 4), ['0px', '0px', '0px', '0px']);
  assert.equal(square.dialog, '0px', 'Settings and every dialog share --dialog-radius');
  assert.equal(square.tileArt, '0px', 'the hand-written tile artwork corner too');
  assert.equal(square.colorPopover, '0px');
  assert.equal(square.captureCard, '0px', 'no 4px left over from the calc() on the radius');
});

test('without the setting the corners are rounded as before', async (t) => {
  if (!shared || !shared.browser) return t.skip(skipReason(shared ? shared.failures : []));
  const rounded = await corners(false);
  assert.deepEqual(rounded.vars.slice(0, 4), ['4px', '8px', '12px', '18px']);
  assert.notEqual(rounded.dialog, '0px');
  assert.notEqual(rounded.tileArt, '0px');
  assert.notEqual(rounded.colorPopover, '0px');
});

test('circles and capsules keep their shape with square corners', async (t) => {
  if (!shared || !shared.browser) return t.skip(skipReason(shared ? shared.failures : []));
  const square = await corners(true);
  assert.equal(square.avatar, '50%');
  assert.equal(square.playButton, '50%');
  assert.notEqual(square.progressBar, '0px', 'progress bars stay capsules');
});
