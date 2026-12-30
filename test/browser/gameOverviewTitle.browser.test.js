'use strict';

// The game page's title in the real stylesheet: one line cut at the right must not also cut the
// bottom of its letters.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');
const { openStaticApp } = require('../helpers/staticApp');

test('the tail of a "g" or a "y" is not cut off the game page title', { timeout: 120000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  try {
    const page = await openStaticApp(browser);
    const box = await page.evaluate(async () => {
      const heading = document.createElement('div');
      heading.innerHTML = '<h1 class="game-overview-name">Playing Gypsy Jungle</h1>';
      document.body.append(heading);
      await document.fonts.ready;
      const title = heading.firstChild;
      const style = getComputedStyle(title);
      const context = document.createElement('canvas').getContext('2d');
      context.font = style.font;
      const ink = context.measureText(title.textContent);
      // The baseline: where an empty inline-block, which has no text of its own, sits.
      const mark = document.createElement('span');
      mark.style.display = 'inline-block';
      title.append(mark);
      return { tail: mark.getBoundingClientRect().bottom + ink.actualBoundingBoxDescent, bottom: title.getBoundingClientRect().bottom };
    });
    assert.ok(box.tail <= box.bottom, `the letters end at ${box.tail.toFixed(1)}, the title is cut at ${box.bottom.toFixed(1)}`);
  } finally {
    await closeBrowser(browser, userDataDir);
  }
});
