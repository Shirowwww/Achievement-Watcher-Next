'use strict';

// The preset designer's button rows in the smallest window and in every language: the last label used
// to run past the edge of its control, its pane or the window.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');
const { openStaticApp, showPanel, appDir } = require('../helpers/staticApp');

const langDir = path.join(appDir, 'locale', 'lang');

test('every backdrop button under the preset preview shows its whole label', { timeout: 120000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  try {
    const page = await openStaticApp(browser, { width: 900, height: 600 });
    await showPanel(page, '#settings');
    const cut = [];
    for (const file of fs.readdirSync(langDir)) {
      const locale = JSON.parse(fs.readFileSync(path.join(langDir, file), 'utf8'));
      const labels = await page.evaluate((texts) => {
        for (const view of document.querySelectorAll('#settings .content')) view.classList.toggle('active', view.dataset.view === 'presets');
        for (const node of document.querySelectorAll('.pd-foot [data-lang]')) {
          const text = node.dataset.lang.split('.').reduce((value, key) => value && value[key], texts);
          if (typeof text === 'string') node.textContent = text;
        }
        const seg = document.getElementById('pd-backdrop');
        const edge = seg.getBoundingClientRect().right;
        return [...seg.children].filter((button) => {
          const range = document.createRange();
          range.selectNodeContents(button);
          return !edge || range.getBoundingClientRect().right > edge;
        }).map((button) => button.textContent);
      }, locale);
      if (labels.length) cut.push(`${file}: ${labels.join(', ')}`);
    }
    assert.deepEqual(cut, []);
  } finally {
    await closeBrowser(browser, userDataDir);
  }
});

test('in the full editor, every preview state button stays inside the preview pane', { timeout: 120000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  try {
    const page = await openStaticApp(browser, { width: 900, height: 600 });
    await showPanel(page, '#settings');
    await page.evaluate(() => {
      for (const view of document.querySelectorAll('#settings .content')) view.classList.toggle('active', view.dataset.view === 'presets');
      document.querySelector('.pd-preview').classList.add('is-cv-full');
    });
    const outside = [];
    for (const file of fs.readdirSync(langDir)) {
      const labels = await page.evaluate((texts) => {
        const buttons = [...document.querySelectorAll('#pd-state button')];
        for (const button of buttons) button.textContent = button.dataset.lang.split('.').reduce((value, key) => value[key], texts);
        const edge = document.querySelector('.pd-preview .pd-toolbar').getBoundingClientRect().right;
        return buttons.filter((button) => button.getBoundingClientRect().right > edge).map((button) => button.textContent);
      }, JSON.parse(fs.readFileSync(path.join(langDir, file), 'utf8')));
      if (labels.length) outside.push(`${file}: ${labels.join(', ')}`);
    }
    assert.deepEqual(outside, []);
  } finally {
    await closeBrowser(browser, userDataDir);
  }
});

test('in the full editor, Save and Done stay inside the top bar', { timeout: 120000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  try {
    const page = await openStaticApp(browser, { width: 900, height: 600 });
    await showPanel(page, '#settings');
    await page.evaluate(() => {
      for (const view of document.querySelectorAll('#settings .content')) view.classList.toggle('active', view.dataset.view === 'presets');
      document.querySelector('.pd-preview').classList.add('is-cv-full');
    });
    const outside = [];
    for (const file of fs.readdirSync(langDir)) {
      const over = await page.evaluate((texts) => {
        const bar = document.querySelector('.pd-cv-bar');
        for (const node of bar.querySelectorAll('[data-lang]')) node.textContent = node.dataset.lang.split('.').reduce((value, key) => value[key], texts);
        return Math.round(bar.querySelector('.pd-cv-end').getBoundingClientRect().right - bar.getBoundingClientRect().right);
      }, JSON.parse(fs.readFileSync(path.join(langDir, file), 'utf8')));
      if (over > 0) outside.push(`${file}: ${over}px`);
    }
    assert.deepEqual(outside, []);
  } finally {
    await closeBrowser(browser, userDataDir);
  }
});
