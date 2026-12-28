'use strict';

// Settings > General > Automatic translation, filled and read back by the real module in the real page.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');
const { openStaticApp, appDir } = require('../helpers/staticApp');

test('the translator picked is kept while the language is one this computer cannot translate', async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  try {
    const page = await openStaticApp(browser);
    const source = fs.readFileSync(path.join(appDir, 'ui', 'translationSettings.js'), 'utf8');
    const read = await page.evaluate((code) => {
      const module = { exports: {} };
      // eslint-disable-next-line no-new-func
      new Function('module', 'require', code)(module, () => ({ localeText: (key) => key, ipcRenderer: { invoke: async () => ({ ok: true }) } }));
      const card = module.exports.createTranslationSettings(window.$, { openExternal() {}, supports: (provider, lang) => lang !== 'tchinese', formatNumber: String });
      const saved = { provider: 'local', names: true, deeplKey: '', geminiKey: '' };
      const readFor = (lang) => {
        card.fill(saved, lang);
        return card.read();
      };
      return { tchinese: readFor('tchinese'), french: readFor('french') };
    }, source);
    const kept = { provider: 'local', names: true, deeplKey: '', geminiKey: '' };
    assert.deepEqual(read, { tchinese: kept, french: kept });
  } finally {
    await closeBrowser(browser, userDataDir);
  }
});
