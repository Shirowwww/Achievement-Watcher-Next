'use strict';

// Settings and the game configuration as a keyboard user meets them: the panel is a named dialog,
// its tabs can be focused, and focus that lands behind it is sent back inside.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sharedBrowser } = require('../helpers/chromium');

const inContext = sharedBrowser(['--allow-file-access-from-files']);
const { openStaticApp, showPanel, appDir } = require('../helpers/staticApp');

// What Settings actually lets keep focus over it, read from its source so the two cannot drift.
const EXEMPT = /exempt: '([^']+)'/.exec(fs.readFileSync(path.join(appDir, 'ui', 'settings.js'), 'utf8'))[1];

test('the panels are named dialogs and every Settings tab can take focus', (t) =>
  inContext(t, async (context) => {
    const page = await openStaticApp(context);
    const result = await page.evaluate(() => {
      const named = (box) => {
        const dialog = document.querySelector(box);
        const label = document.getElementById(dialog.getAttribute('aria-labelledby'));
        return { role: dialog.getAttribute('role'), modal: dialog.getAttribute('aria-modal'), labelled: label !== null };
      };
      return {
        settings: named('#settings .box'),
        gameConfig: named('#game-config .box'),
        tabs: [...document.querySelectorAll('#settingNav li[data-view]')].map((item) => [item.getAttribute('role'), item.tabIndex]),
        groups: [...document.querySelectorAll('#settingNav li.nav-group')].map((item) => item.tabIndex),
      };
    });
    const dialog = { role: 'dialog', modal: 'true', labelled: true };
    assert.deepEqual(result.settings, dialog);
    assert.deepEqual(result.gameConfig, dialog);
    // Fifteen since Captures left Notification for a tab of its own.
    assert.equal(result.tabs.length, 15);
    assert.deepEqual([...new Set(result.tabs.map((tab) => tab.join()))], ['button,0'], 'each tab is a focusable button');
    assert.deepEqual([...new Set(result.groups)], [-1], 'the group captions are not tab stops');
  }));

test('focus that lands behind an open panel is sent back inside it', (t) =>
  inContext(t, async (context) => {
    const page = await openStaticApp(context);
    // panelFocus.js is a CommonJS module; the page has no `module`, so give it one to write to.
    await page.evaluate(() => {
      window.module = { exports: {} };
    });
    await page.addScriptTag({ path: path.join(appDir, 'util', 'panelFocus.js') });
    await page.evaluate(() => {
      window.focusTrapTarget = module.exports.focusTrapTarget;
    });
    await page.addStyleTag({ content: '#home { display: block !important; }' });
    await showPanel(page, '#settings');
    await page.evaluate(() => {
      document.querySelector('#home').style.display = 'block';
      document.querySelector('#settingNav li[data-view="general"]').classList.add('active');
    });

    const outcome = await page.evaluate((exempt) => {
      const panel = document.querySelector('#settings .box');
      const ask = (landed, preferred) => {
        const target = window.focusTrapTarget({ panel, landed, exempt, preferred });
        return target ? target.id || target.dataset.view || target.className || target.tagName : null;
      };
      const behind = document.querySelector('#add-game-manually');
      const inside = document.querySelector('#option_lang');
      const stray = document.createElement('button');
      stray.className = 'aw-prompt-button';
      const prompt = document.createElement('div');
      prompt.className = 'aw-prompt-overlay';
      prompt.append(stray);
      document.body.append(prompt);
      // The preset editor's tour and the preset gallery sit over Settings, outside its box.
      const over = (className) => {
        const layer = document.createElement('div');
        layer.className = className;
        const control = document.createElement('button');
        layer.append(control);
        document.body.append(layer);
        return control;
      };
      return {
        tour: ask(over('pd-cv-tour'), '#settingNav li.active'),
        gallery: ask(over('pg-backdrop'), '#settingNav li.active'),
        behind: ask(behind, '#settingNav li.active'),
        behindNoPreference: ask(behind),
        inside: ask(inside, '#settingNav li.active'),
        prompt: ask(stray, '#settingNav li.active'),
        titleBar: ask(document.createElement('title-bar'), '#settingNav li.active'),
        hiddenPreference: ask(behind, '#settingNav li[data-view="advanced"].nope'),
        noPanel: window.focusTrapTarget({ panel: null, landed: behind, exempt }),
      };
    }, EXEMPT);

    assert.equal(outcome.behind, 'general', 'lands on the open tab');
    assert.ok(outcome.behindNoPreference, 'with no preference it takes the first control in the panel');
    assert.equal(outcome.inside, null, 'focus already inside stays put');
    assert.equal(outcome.prompt, null, 'a prompt above the panel keeps focus');
    assert.equal(outcome.titleBar, null, 'so does the title bar');
    assert.equal(outcome.tour, null, 'so does the preset editor tour');
    assert.equal(outcome.gallery, null, 'so does the preset gallery');
    assert.ok(outcome.hiddenPreference, 'a preference that does not exist falls back to the first control');
    assert.equal(outcome.noPanel, null, 'with no panel open nothing is redirected');
  }));

// The dialog cards and the colour picker, with the two document listeners ui/settings.js binds.
async function openDialogs(context) {
  const page = await openStaticApp(context);
  const settings = fs.readFileSync(path.join(appDir, 'ui', 'settings.js'), 'utf8');
  const from = settings.indexOf("$(document).on('keydown.panelEscape'");
  const listeners = settings.slice(from, settings.indexOf('// The open tab is a CSS class', from));
  const source = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');
  const module = (file) => `(() => { const module = { exports: {} }; ${source(file)}; return module.exports; })()`;
  await page.addScriptTag({
    content: `window.require = (id) => id === 'path' ? { join: (...parts) => parts.join('/') }
      : id === '@electron/remote' ? { app: { getAppPath: () => 'APP' } }
      : id.endsWith('localDateTime.js') ? ${module('util/localDateTime.js')} : { t: (key, text) => text };`,
  });
  await page.addScriptTag({ content: source('ui/dateTimePrompt.js') });
  await page.addScriptTag({ content: source('ui/colorPicker.js') });
  await page.addScriptTag({
    content: `{ const { focusTrapTarget, openModal, openPrompt, strayEscapeTarget } = ${module('util/panelFocus.js')};
      const { panelToClose } = ${module('util/panelEscape.js')};
      const shortcutFields = { isRecording: () => false };
      const closeThemePreview = () => {};
      ${listeners} }`,
  });
  return page;
}

test('Escape still closes a dialog after a click on its empty space, and Tab stays in it', (t) =>
  inContext(t, async (context) => {
    const page = await openDialogs(context);
    await page.evaluate(() => {
      window.answer = 'waiting';
      window.DateTimePrompt.open({ title: 'Unlock date' }).then((value) => (window.answer = value));
    });
    await page.click('.aw-datetime-note');
    assert.equal(await page.evaluate(() => document.activeElement === document.body), true);
    for (let i = 0; i < 12; i += 1) await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => !!document.activeElement.closest('.aw-prompt') || document.activeElement === document.body), true);
    await page.click('.aw-datetime-note');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => window.answer), null, 'cancelled');
  }));

for (const id of ['manual-game', 'profile-stats']) {
  test(`Tab stays inside #${id}, not in the library behind it`, (t) =>
    inContext(t, async (context) => {
      const page = await openDialogs(context);
      await page.evaluate((dialog) => {
        document.querySelector('#home').style.display = 'block';
        for (const part of document.querySelectorAll('#home [inert]')) part.inert = false; // as once the library is loaded
        const section = document.getElementById(dialog);
        section.setAttribute('aria-hidden', 'false');
        section.style.display = 'block';
        section.querySelector('.box').style.display = 'block';
        section.querySelector('.box button:not([hidden])').focus();
      }, id);
      const left = [];
      for (let i = 0; i < 40; i += 1) {
        await page.keyboard.press('Tab');
        const outside = await page.evaluate((dialog) => {
          const at = document.activeElement;
          return at === document.body || at.closest(`#${dialog}, title-bar`) ? null : at.id || at.className || at.tagName;
        }, id);
        if (outside) left.push(outside);
      }
      assert.deepEqual(left, []);
    }));
}

test('Escape after a click inside the colour picker closes the picker, not Settings', (t) =>
  inContext(t, async (context) => {
    const page = await openDialogs(context);
    await showPanel(page, '#settings');
    await page.evaluate(() => {
      window.cancelled = 0;
      $('#btn-settings-cancel').on('click', () => (window.cancelled += 1));
      window.awColorPicker.open(document.querySelector('#settingNav li[data-view="general"]'), { value: '#336699' });
    });
    await page.click('.aw-color-preview');
    await page.keyboard.press('Escape');
    assert.deepEqual(await page.evaluate(() => ({ picker: !!document.querySelector('.aw-color-popover:not(.is-closing)'), cancelled: window.cancelled })), { picker: false, cancelled: 0 });
  }));
