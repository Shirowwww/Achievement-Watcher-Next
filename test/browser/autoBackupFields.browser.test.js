'use strict';

// The automatic backup rows of Settings: a field left empty changes nothing. It used to be read as 1,
// and the next backup then deleted all the older ones.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sharedBrowser } = require('../helpers/chromium');

const inContext = sharedBrowser();
const appDir = path.join(__dirname, '..', '..', 'app');
const read = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');

const ROWS = `<ul><li><select id="auto-backup-frequency"><option value="interval">i</option></select></li>
  <li><input type="number" id="auto-backup-hours" min="1" max="168"></li>
  <li><input type="time" id="auto-backup-time"></li>
  <li><input type="number" id="auto-backup-keep" min="1" max="365"></li></ul>
  <div id="auto-backup-status"></div><button id="elsewhere">x</button>`;

// Stands for the main process: it stores a patch and answers with the new state.
function fakeApp() {
  window.sent = [];
  const config = { frequency: 'interval', time: '03:00', weekday: 1, intervalHours: 24, folder: 'D:/', keep: 7 };
  const invoke = async (channel, patch) => {
    if (channel === 'profile-backup:schedule-get') return { config: { ...config } };
    if (channel !== 'profile-backup:schedule-set') return null;
    window.sent.push(patch);
    Object.assign(config, patch);
    return { ok: true, status: { config: { ...config } } };
  };
  const modules = {
    electron: { ipcRenderer: { on() {}, invoke } },
    '@electron/remote': { app: { getAppPath: () => '' } },
    path: { join: (...parts) => parts.join('/') },
  };
  window.require = (name) => {
    if (modules[name]) return modules[name];
    if (name.endsWith('/t.js')) return { t: (key, english) => english || key, localeText: () => '' };
    if (name.endsWith('/storeAccounts.js')) return { STORE_ACCOUNTS: [] };
    return { formatDate: () => '', formatDateTime: () => '' };
  };
}

test('a backup number left empty comes back as it was, and a typed one is saved', (t) =>
  inContext(t, async (context) => {
    const page = await context.newPage();
    await page.setContent(ROWS);
    await page.addScriptTag({ content: read('ui/lib/jquery-3.7.1.min.js') });
    await page.evaluate(fakeApp);
    await page.addScriptTag({ content: read('ui/profileBackup.js') });
    await page.waitForFunction(() => document.querySelector('#auto-backup-keep').value === '7');
    const type = async (selector, text) => {
      await page.$eval(selector, (field) => (field.focus(), field.select()));
      await page.keyboard.press('Backspace');
      if (text) await page.keyboard.type(text);
      await page.click('#elsewhere');
      return page.$eval(selector, (field) => field.value);
    };

    assert.equal(await type('#auto-backup-keep', ''), '7');
    assert.equal(await type('#auto-backup-hours', ''), '24');
    assert.deepEqual(await page.evaluate(() => window.sent), []);
    assert.equal(await type('#auto-backup-keep', '12'), '12');
    assert.deepEqual(await page.evaluate(() => window.sent), [{ keep: '12' }]);
  }));
