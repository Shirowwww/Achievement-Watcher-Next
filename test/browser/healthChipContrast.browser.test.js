'use strict';

// The state chip in the Game health band, in every built-in theme: the light one wrote its dark
// state colours on a near-black pill.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');
const { openStaticApp, showPanel, appDir } = require('../helpers/staticApp');

const { BUILTIN_COLORS } = require(path.join(appDir, 'util', 'themeLayers.js'));
const MIN_CONTRAST = 4;

test('the Game health state reads on its chip in every built-in theme', { timeout: 120000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  try {
    const page = await openStaticApp(browser);
    await showPanel(page, '#game-config');
    const weak = await page.evaluate(
      (themes, limit) => {
        const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const luminance = (...layers) => {
          context.clearRect(0, 0, 1, 1);
          for (const layer of layers) {
            context.fillStyle = layer;
            context.fillRect(0, 0, 1, 1);
          }
          const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((value) => {
            const c = value / 255;
            return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const chip = document.getElementById('game-config-state');
        const found = [];
        for (const theme of themes) {
          if (theme === 'default') document.documentElement.removeAttribute('data-theme');
          else document.documentElement.setAttribute('data-theme', theme);
          for (const state of ['ready', 'attention', 'not-tracking', 'playtime-only']) {
            chip.className = 'gh-state';
            chip.dataset.state = state;
            const style = getComputedStyle(chip);
            const ground = getComputedStyle(document.documentElement).getPropertyValue('--bg-base').trim();
            const back = luminance(ground, style.backgroundColor);
            const text = luminance(ground, style.backgroundColor, style.color);
            const ratio = (Math.max(back, text) + 0.05) / (Math.min(back, text) + 0.05);
            if (ratio < limit) found.push(`${theme} ${state}: ${ratio.toFixed(2)}`);
          }
        }
        return found;
      },
      Object.keys(BUILTIN_COLORS),
      MIN_CONTRAST
    );
    assert.deepEqual(weak, []);
  } finally {
    await closeBrowser(browser, userDataDir);
  }
});
