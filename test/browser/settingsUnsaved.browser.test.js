'use strict';

/*
  Closing Settings with edits not saved: the listener of ui/settings.js and the dialog it opens
  (ui/unsavedSettingsDialog.js), over the real page.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sharedBrowser } = require('../helpers/chromium');

const inContext = sharedBrowser(['--allow-file-access-from-files']);
const { openStaticApp, showPanel, appDir } = require('../helpers/staticApp');

const source = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');

async function openSettings(context, { dirty }) {
  const page = await openStaticApp(context);
  const settings = source('ui/settings.js');
  const from = settings.indexOf('let askingUnsaved = false;');
  const listener = settings.slice(from, settings.indexOf("$('#btn-settings-cancel, #settings .overlay').click", from));
  assert.ok(from > 0 && listener.includes('askUnsavedSettings()'), 'the listener is where the test looks for it');
  const { dialogs } = JSON.parse(source('locale/lang/english.json'));
  await page.addScriptTag({
    content: `{
      const DIALOGS = ${JSON.stringify(dialogs)};
      const t = (key, text) => DIALOGS[key] || text;
      const load = (code, requires) => { const module = { exports: {} }; new Function('require', 'module', code)(requires, module); return module.exports; };
      const share = load(${JSON.stringify(source('ui/galleryShareDialog.js'))}, () => ({ t }));
      const { askUnsavedSettings } = load(${JSON.stringify(source('ui/unsavedSettingsDialog.js'))}, (id) => (id.includes('galleryShareDialog') ? share : { t }));
      let settingsDirty = ${dirty};
      let settingsSaving = false;
      window.closedBy = [];
      ${listener}
      $('#settings .overlay').on('click', () => window.closedBy.push('beside'));
      $('#btn-settings-save').on('click', () => window.closedBy.push('save'));
      $('#btn-settings-cancel').on('click', () => window.closedBy.push('cancel'));
    }`,
  });
  await showPanel(page, '#settings');
  return page;
}

const clickBeside = (page) => page.evaluate(() => $('#settings .overlay').trigger('click'));
const answers = (page) => page.evaluate(() => [...document.querySelectorAll('.aw-unsaved-settings .aw-prompt-button')].map((item) => item.textContent.trim()));
const closedBy = (page) => page.evaluate(() => window.closedBy);

test('a click beside Settings closes it at once when nothing changed', (t) =>
  inContext(t, async (context) => {
    const page = await openSettings(context, { dirty: false });
    await clickBeside(page);
    assert.deepEqual(await closedBy(page), ['beside']);
    assert.deepEqual(await answers(page), []);
  }));

for (const [label, expected] of [["Don't save", ['cancel']], ['Cancel', []], ['Save', ['save']]]) {
  test(`with edits waiting it asks once, and "${label}" does what it says`, (t) =>
    inContext(t, async (context) => {
      const page = await openSettings(context, { dirty: true });
      await clickBeside(page);
      await clickBeside(page);
      assert.deepEqual(await answers(page), ["Don't save", 'Cancel', 'Save'], 'one question, however many clicks');
      assert.deepEqual(await closedBy(page), [], 'nothing closes before the answer');
      await page.evaluate((text) => [...document.querySelectorAll('.aw-unsaved-settings .aw-prompt-button')].find((item) => item.textContent.trim() === text).click(), label);
      await page.waitForFunction(() => !document.querySelector('.aw-unsaved-settings'));
      assert.deepEqual(await closedBy(page), expected);
    }));
}

test('only what waits for Save marks Settings as changed, not a button that acts or saves at once', (t) =>
  inContext(t, async (context) => {
    const page = await openStaticApp(context);
    const settings = source('ui/settings.js');
    const from = settings.indexOf('const AUTOSAVE_VIEWS = [');
    const constants = settings.slice(from, settings.indexOf('let settingsDirty = false;', from));
    const start = settings.indexOf('function markSettingsDirty(event)', from);
    const tracking = settings.slice(start, settings.indexOf('window.flashSettingsSaved', start));
    assert.ok(from > 0 && start > from && tracking.includes("'click.dirty'"), 'the tracking is where the test looks for it');
    await page.addScriptTag({
      content: `{
        ${constants}
        const settingsReady = true;
        let settingsDirty = false;
        const renderSaveState = () => {};
        ${tracking}
        window.marks = (selector, event) => {
          settingsDirty = false;
          const target = $(selector).first();
          if (!target.length) throw new Error('no ' + selector);
          target.trigger(event);
          return settingsDirty;
        };
      }`,
    });
    const marks = (selector, event = 'click') => page.evaluate((target, name) => window.marks(target, name), selector, event);
    for (const selector of ['#smartFind', '#open-logs', '#clear-update-cache', '#steam-connect-btn', '#psn-ftp-btn']) assert.equal(await marks(selector), false, selector);
    for (const selector of ['#addCustomDir', '#addLibraryDir', '#emulator-identity-steamid-random', '#theme-customizer-reset']) assert.equal(await marks(selector), true, selector);
    assert.equal(await marks('#option_theme', 'change'), true);
  }));
