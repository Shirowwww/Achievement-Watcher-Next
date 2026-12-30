'use strict';

// The window is built before the language file lands: a label written then is English, and has to
// be written again once the strings exist.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');
const { openStaticApp, appDir } = require('../helpers/staticApp');
const { functionSource } = require('../helpers/liftSource');

const source = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');
const app = source('app.js');
const settings = source('ui/settings.js');
const between = (text, from, to) => {
  assert.ok(from > 0 && to > from, 'the lifted block moved');
  return text.slice(from, to);
};
const manualLabels = between(app, app.indexOf('const addManualGameLabel ='), app.indexOf('const setManualBandImage ='));
const blacklistEnd = settings.indexOf('// Resolve missing numeric blacklist names');
const blacklistLabels = between(settings, settings.lastIndexOf('\n\n', settings.lastIndexOf("$('#blacklist-add-input').attr", blacklistEnd)), blacklistEnd);

test('"Add game manually" and the blacklist field follow the language once it has loaded', { timeout: 120000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser(['--allow-file-access-from-files']);
  if (!browser) return t.skip(skipReason(failures));
  try {
    const page = await openStaticApp(browser);
    await page.addScriptTag({
      content: `{ const module = {}; ${source('locale/t.js')}
        const escapeHtml = (text) => text;
        ${functionSource(settings, 'registerLocaleRefresh')}
        { ${manualLabels} }
        { ${blacklistLabels} } }`,
    });
    const russian = JSON.parse(source('locale/lang/russian.json'));
    const labels = await page.evaluate((locale) => {
      window.appLocale = locale;
      document.dispatchEvent(new Event('locale-labels-changed'));
      const text = (id) => document.getElementById(id).textContent.trim();
      return {
        'add-game-manually': document.getElementById('add-game-manually').title,
        'manual-game-name': text('manual-game-name-label'),
        'choose-the-game-executable': text('manual-game-exe-label'),
        'manual-game-platform': text('manual-game-platform-label'),
        'manual-game-appid-optional': text('manual-game-appid-label'),
        cancel: text('manual-game-cancel'),
        'blacklist-add-placeholder': document.getElementById('blacklist-add-input').placeholder,
        'blacklist-add-button': text('blacklist-add-btn'),
      };
    }, russian);
    assert.deepEqual(labels, Object.fromEntries(Object.keys(labels).map((key) => [key, russian.dialogs[key]])));
  } finally {
    await closeBrowser(browser, userDataDir);
  }
});
