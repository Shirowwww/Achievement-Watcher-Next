'use strict';

// An on/off setting is a switch, not a list to step through. The real markup and stylesheet, with
// the arrow handler settings.js installs, so the switch is checked against what it drives.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { sharedBrowser } = require('../helpers/chromium');

const inContext = sharedBrowser(['--allow-file-access-from-files']);
const { openStaticApp, showPanel, appDir } = require('../helpers/staticApp');

const BINARY = '#option_autoApplyNewGames';
const MULTI = '#option_libraryLayout';
// A true/false row worded as a choice between two things, like Oldest / Newest.
const CHOICE = '#option_stampIdentity';

async function openSettingsWithSwitches(context) {
  const page = await openStaticApp(context);
  await showPanel(page, '#settings');
  await page.evaluate((binary, choice) => {
    // The locale words almost every true/false row Enabled / Disabled.
    for (const select of document.querySelectorAll('#settings .arrow-list select')) {
      const on = select.querySelector('option[value="true"]');
      const off = select.querySelector('option[value="false"]');
      if (on && off) [on.textContent, off.textContent] = ['Enabled', 'Disabled'];
    }
    document.querySelector(choice).querySelector('option[value="true"]').textContent = 'Newest';
    document.querySelector(choice).querySelector('option[value="false"]').textContent = 'Oldest';
    const select = document.querySelector(binary);
    select.closest('section.content').style.display = 'block';
    select.closest('li').querySelector('.left span').textContent = 'Apply to new games';
    select.value = 'false';
    window.changes = 0;
    select.addEventListener('change', () => window.changes++);
    // The same stepping settings.js binds to every arrow.
    $('#settings .arrow-list .next').click(function () {
      const sel = $(this).parent('.right').find('select')[0];
      sel.options[(sel.selectedIndex + 1) % sel.options.length].selected = true;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }, BINARY, CHOICE);
  await page.addScriptTag({ path: path.join(appDir, 'ui', 'settingsSwitch.js') });
  return page;
}

test('a true/false setting shows a named switch in place of the stepper', (t) => inContext(t, async (context) => {
  const page = await openSettingsWithSwitches(context);
  const result = await page.evaluate((binary, multi, choice) => {
    const right = document.querySelector(binary).closest('.right');
    const button = right.querySelector('.setting-switch');
    const shown = (el) => getComputedStyle(el).display !== 'none';
    return {
      role: button && button.getAttribute('role'),
      checked: button && button.getAttribute('aria-checked'),
      name: button && button.getAttribute('aria-label'),
      state: button && button.textContent.trim(),
      stepperHidden: !shown(right.querySelector('.next')) && !shown(right.querySelector('.previous')) && !shown(right.querySelector('select')),
      multiUntouched: !document.querySelector(multi).closest('.right').querySelector('.setting-switch'),
      choiceUntouched: !document.querySelector(choice).closest('.right').querySelector('.setting-switch'),
    };
  }, BINARY, MULTI, CHOICE);
  assert.deepEqual(result, {
    role: 'switch',
    checked: 'false',
    name: 'Apply to new games',
    state: 'Disabled',
    stepperHidden: true,
    multiUntouched: true,
    choiceUntouched: true,
  });
}));

test('the switch flips the setting through the same arrow, once per press', (t) => inContext(t, async (context) => {
  const page = await openSettingsWithSwitches(context);
  const result = await page.evaluate(async (binary) => {
    const select = document.querySelector(binary);
    const button = select.closest('.right').querySelector('.setting-switch');
    button.click();
    const afterClick = { value: select.value, checked: button.getAttribute('aria-checked'), changes: window.changes };
    // A value loaded from options.ini arrives without a change event.
    select.value = 'false';
    document.querySelector('#settings').click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    return { afterClick, afterLoad: button.getAttribute('aria-checked') };
  }, BINARY);
  assert.deepEqual(result.afterClick, { value: 'true', checked: 'true', changes: 1 });
  assert.equal(result.afterLoad, 'false', 'a value set from code repaints the switch');
}));

// Showing Settings changes its style and class several times, and each change painted every row again.
test('showing Settings paints its switches once', (t) => inContext(t, async (context) => {
  const page = await openSettingsWithSwitches(context);
  const passes = await page.evaluate(async (binary) => {
    const switches = document.querySelectorAll('.setting-switch').length;
    const button = document.querySelector(binary).closest('.right').querySelector('.setting-switch');
    await new Promise((resolve) => setTimeout(resolve, 20));
    let painted = 0;
    const setAttribute = button.setAttribute;
    button.setAttribute = function (name, value) {
      if (name === 'aria-checked') painted += 1;
      return setAttribute.call(this, name, value);
    };
    const settings = document.querySelector('#settings');
    for (let change = 0; change < 5; change += 1) {
      settings.classList.toggle('is-opening');
      await Promise.resolve();
      settings.dispatchEvent(new Event('change', { bubbles: true }));
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
    return { several: switches > 10, painted };
  }, BINARY);
  assert.deepEqual(passes, { several: true, painted: 1 });
}));
