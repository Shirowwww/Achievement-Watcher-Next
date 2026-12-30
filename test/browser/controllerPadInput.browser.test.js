'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');

const appDir = path.join(__dirname, '..', '..', 'app');

// The real poll loop with a scripted navigator.getGamepads and document.hasFocus, and one button
// that counts the A presses it receives.
function buildHarness(markup = '') {
  const controller = fs.readFileSync(path.join(appDir, 'ui', 'controller.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
  return `<!doctype html><html><head><meta charset="utf-8"></head><body>
    <button id="target" type="button" style="width:80px;height:40px">go</button>
    ${markup}
    <script>
      window.clicks = 0;
      document.getElementById('target').addEventListener('click', () => window.clicks++);
      const blank = () => Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
      window.pads = [];
      window.setPad = (index, mapping, down, button = 0) => {
        const buttons = blank();
        buttons[button] = { pressed: down, value: down ? 1 : 0 };
        window.pads[index] = { index, id: 'pad ' + index, mapping, connected: true, buttons, axes: [0, 0, 0, 0] };
      };
      window.setPad(0, 'standard', false);
      Object.defineProperty(navigator, 'getGamepads', { value: () => window.pads });
      window.focused = true;
      document.hasFocus = () => window.focused;
      window.module = { exports: {} };
      window.require = () => ({
        ipcRenderer: { on(channel, handler) { if (channel === 'main-window-visibility') window.showWindow = handler; } },
        webFrame: { clearCache() {} },
      });
    </script>
    <script>${controller}</script>
  </body></html>`;
}

test('controller input ignores wheels and buttons still held when focus comes back', { concurrency: 1, timeout: 180000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser();
  if (!browser) {
    t.skip(skipReason(failures));
    return;
  }

  const harnessDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-controller-pad-harness-'));
  const harness = path.join(harnessDir, 'pad.html');
  fs.writeFileSync(harness, buildHarness());

  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(harness).href);

    const result = await page.evaluate(async () => {
      const frames = (n) => new Promise((resolve) => {
        const step = () => (n-- <= 0 ? resolve() : requestAnimationFrame(step));
        step();
      });
      const counts = {};
      window.showWindow(null, true);
      await frames(5);

      // Pressed then released: one click.
      window.setPad(0, 'standard', true);
      await frames(5);
      window.setPad(0, 'standard', false);
      await frames(5);
      counts.press = window.clicks;

      // Focus leaves, A goes down elsewhere and is still held when focus comes back.
      window.focused = false;
      window.setPad(0, 'standard', true);
      await frames(5);
      window.focused = true;
      await frames(10);
      counts.heldOnReturn = window.clicks;
      window.setPad(0, 'standard', false);
      await frames(5);

      // A wheel listed first presses its button 0: never an A press.
      window.pads = [];
      window.setPad(0, '', true);
      window.setPad(1, 'standard', false);
      await frames(10);
      counts.wheel = window.clicks;

      // The real pad still works next to it.
      window.setPad(1, 'standard', true);
      await frames(5);
      window.setPad(1, 'standard', false);
      await frames(5);
      counts.realPad = window.clicks;
      return counts;
    });

    assert.equal(result.press, 1, 'a fresh press of A activates the selection');
    assert.equal(result.heldOnReturn, 1, 'a button held when focus comes back does nothing');
    assert.equal(result.wheel, 1, 'a wheel is never read as a gamepad');
    assert.equal(result.realPad, 2, 'the standard pad next to the wheel still works');
  } finally {
    await closeBrowser(browser, userDataDir);
    fs.rmSync(harnessDir, { recursive: true, force: true });
  }
});

const TILE = `<div id="home"><div id="game-list"><div class="game-box" tabindex="0" style="width:100px;height:100px">
  <button class="play-button" style="opacity:0">play</button><button class="config-button">tools</button></div></div></div>`;

test('the triggers press the selected tile controls, and nothing is read while the window is hidden', { concurrency: 1, timeout: 180000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser();
  if (!browser) {
    t.skip(skipReason(failures));
    return;
  }

  const harnessDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-controller-tile-harness-'));
  const harness = path.join(harnessDir, 'pad.html');
  fs.writeFileSync(harness, buildHarness(TILE));

  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(harness).href);

    const result = await page.evaluate(async () => {
      const frames = (n) => new Promise((resolve) => {
        const step = () => (n-- <= 0 ? resolve() : requestAnimationFrame(step));
        step();
      });
      const counts = { play: 0, config: 0 };
      for (const name of ['play', 'config']) document.querySelector(`.${name}-button`).addEventListener('click', () => counts[name]++);
      const press = async (button) => {
        window.setPad(0, 'standard', true, button);
        await frames(5);
        window.setPad(0, 'standard', false, button);
        await frames(5);
      };
      window.showWindow(null, true);
      await frames(5);

      // A trigger with nothing selected yet selects the tile and acts on it.
      await press(7);
      await press(6);
      const shown = { ...counts };

      window.showWindow(null, false);
      await press(7);
      await press(6);
      const hidden = { ...counts };

      window.showWindow(null, true);
      await frames(5);
      await press(7);
      return { shown, hidden, back: { ...counts } };
    });

    assert.equal(result.shown.play, 1, 'RT presses the hover-only play button');
    assert.equal(result.shown.config, 1, 'LT presses the tools button');
    assert.deepEqual(result.hidden, result.shown, 'a window in the tray reads no pad');
    assert.equal(result.back.play, result.shown.play + 1, 'and reads it again once shown');
  } finally {
    await closeBrowser(browser, userDataDir);
    fs.rmSync(harnessDir, { recursive: true, force: true });
  }
});
