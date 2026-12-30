'use strict';

// The light theme drops text shadows, which only blur dark letters on a pale surface.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');
const { openStaticApp } = require('../helpers/staticApp');

const TEXTS = {
  'a cover that could not load': '<div id="game-list"><div class="game-box"><div class="header artwork-error"><div class="library-artwork-feedback"><span class="library-artwork-feedback-message target">x</span></div></div></div></div>',
  'a busy tile': '<div id="game-list"><div class="game-box"><div class="loading-overlay"><div class="content"><div class="status target">x</div></div></div></div></div>',
  'the game page title': '<h1 class="game-overview-name target">x</h1>',
};

test('no text of the library or the game page is blurred by a shadow in the light theme', { timeout: 120000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  try {
    const page = await openStaticApp(browser);
    const shadows = await page.evaluate((texts) => {
      const visible = (theme, html) => {
        document.documentElement.setAttribute('data-theme', theme);
        const holder = document.createElement('div');
        holder.innerHTML = html;
        document.body.replaceChildren(holder);
        const shadow = getComputedStyle(holder.querySelector('.target')).textShadow;
        return shadow !== 'none' && !shadow.startsWith('rgba(0, 0, 0, 0)');
      };
      return Object.fromEntries(Object.entries(texts).map(([name, html]) => [name, { light: visible('light', html), dark: visible('oled', html) }]));
    }, TEXTS);
    for (const [name, shadow] of Object.entries(shadows)) assert.deepEqual(shadow, { light: false, dark: true }, name);
  } finally {
    await closeBrowser(browser, userDataDir);
  }
});
