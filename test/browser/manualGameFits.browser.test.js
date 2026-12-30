'use strict';

// "Add game manually" in the smallest window: its buttons used to sit under the bottom edge.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');
const { openStaticApp, showPanel } = require('../helpers/staticApp');

test('Cancel and Add stay in the window at its smallest size, note included', { timeout: 120000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  try {
    const page = await openStaticApp(browser, { width: 900, height: 600 });
    await showPanel(page, '#manual-game');
    const seen = await page.evaluate(() => {
      document.querySelector('#manual-game > .box').style.display = '';
      document.querySelector('.manual-exe-action').textContent = 'Drop the executable here';
      document.querySelector('#manual-game-exe-path').textContent = 'C:\\Games';
      for (const part of document.querySelectorAll('#manual-game-checks small, #manual-game-checks b')) part.textContent = 'To detect';
      document.querySelector('#manual-game-note').textContent = 'A note about this game that takes a good two lines in the footer. '.repeat(2);
      for (const id of ['manual-game-cancel', 'manual-game-save']) document.getElementById(id).textContent = 'Add';
      const reached = (id) => {
        const element = document.getElementById(id);
        const box = element.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.bottom - 2);
        return element.contains(hit);
      };
      const buttons = { cancel: reached('manual-game-cancel'), save: reached('manual-game-save') };
      document.getElementById('manual-game-appid').scrollIntoView();
      return { ...buttons, lastField: reached('manual-game-appid') };
    });
    assert.deepEqual(seen, { cancel: true, save: true, lastField: true });
  } finally {
    await closeBrowser(browser, userDataDir);
  }
});
